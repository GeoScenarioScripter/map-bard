import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL, URL } from 'node:url';
import process from 'node:process';
import console from 'node:console';
import { repo, project, exercise, check } from './projects.mjs';
import { seeds, coupled } from './specimens.mjs';
import { boundaries } from './metadata.mjs';
import { score, table } from './score.mjs';
import { visual } from './visual.mjs';

// Resolve the CLI's public schema dependency even with pnpm's strict isolation.
const cli = createRequire(import.meta.resolve('mapbard'));
const { DiagnosticSchema } = await import(pathToFileURL(cli.resolve('@mapbard/schema')));
const codes = DiagnosticSchema.shape.code.options;
const { version } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.resolve('mapbard'))),
);

function digest(p) {
  const hash = createHash('sha256');
  const { files, ...docs } = p;
  hash.update(JSON.stringify(docs));
  for (const path of Object.keys(files).sort()) {
    hash.update(path);
    const data = files[path];
    hash.update(data instanceof Uint8Array ? data : JSON.stringify(data));
  }
  return hash.digest('hex');
}
const fingerprints = new Set();
const pairs = [];
const interactions = [];
for (const { kind, code, id, original, prepare, mutate } of [...seeds, ...boundaries]) {
  const p = project(kind);
  if (coupled.has(id) && kind === 'views')
    p.manifest.formatVersion = p.story.formatVersion = '0.2.0';
  prepare?.(p);
  const formatVersion = p.manifest.formatVersion ?? p.manifest.projectVersion;
  const control = digest(p);
  const clean = await exercise(p);
  mutate(p);
  if (!p.afterLock && !p.beforeWrite) {
    const changed = digest(p);
    assert.notEqual(control, changed, id);
    assert(!fingerprints.has(changed), 'Duplicate specimen ' + id);
    fingerprints.add(changed);
  }
  const mutant = await exercise(p);
  (coupled.has(id) ? interactions : pairs).push({
    id,
    kind,
    formatVersion,
    code,
    original,
    clean,
    mutant,
  });
}

const { pairs: captures, browser, captures: frames } = await visual(version);
for (const p of captures)
  pairs.push({
    ...p,
    kind: p.code === 'VISUAL_GOLDEN_MISMATCH' ? 'golden' : 'visual',
    original: p.code,
  });
const ci = {};
for (const path of [
  ...['potomac', 'potomac-night', 'migration-flows', 'allegheny-front'].map(
    (id) => 'examples/projects/' + id,
  ),
  ...['maplibre', 'deck', 'three', 'comparison', 'chapter'].map(
    (id) => 'fixtures/visual/gallery-' + id,
  ),
])
  ci[path] = await check(join(repo, path));

const result = score(pairs, codes);
const malformed = [];
function valid(id) {
  return (d) => {
    const parsed = DiagnosticSchema.safeParse(d);
    if (!parsed.success) malformed.push({ id, code: d.code, issues: parsed.error.issues });
    return parsed.success;
  };
}
const conforming = (rows) =>
  rows.map((p) => ({
    ...p,
    clean: p.clean.filter(valid(p.id)),
    mutant: p.mutant.filter(valid(p.id)),
  }));
const strictPairs = conforming(pairs);
const strict = score(strictPairs, codes);
const current = score(
  strictPairs.filter((p) => p.formatVersion === '0.3.0'),
  codes,
);
const extra = score(conforming(interactions), codes);
const all = [...pairs, ...interactions];
const pooled = score(all, codes);
for (const [path, findings] of Object.entries(ci)) findings.forEach(valid(path));
const initial = score(
  pairs.filter((p) => p.kind !== 'golden' && p.kind !== 'visual'),
  codes,
  'original',
);
const summary = ({ cleanFpr, tp, fp, fn, precision, recall, f1 }) => ({
  cleanFpr,
  tp,
  fp,
  fn,
  precision,
  recall,
  f1,
});
console.log('Original static expectations', summary(initial));
console.log(
  'Paired results',
  result.pairs,
  summary(result),
  'Chromium',
  browser,
  frames,
  'control captures',
);
console.log(table(result));
console.log('Schema-valid detections', summary(strict));
console.log('Schema-valid 0.3.0 controls', summary(current));
console.log('Historical interactions', summary(extra));
console.log('All scored pairs including historical interactions', summary(pooled));
if (malformed.length) console.error('Diagnostic contract violations', JSON.stringify(malformed));
for (const p of pairs)
  if (p.clean.length || (p.code && !p.mutant.length) || p.mutant.some((d) => d.code !== p.code))
    console.error(p.id, p.clean, p.mutant);
if (process.argv.includes('--record')) {
  const out = join(repo, 'eval/validator-bench/out');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'table-3.md'), table(result) + '\n');
  writeFileSync(join(out, 'schema-valid.md'), table(strict) + '\n');
  writeFileSync(join(out, 'combined.md'), table(pooled) + '\n');
  // Compact audit trail without temporary paths or machine-specific exception text.
  const evidence = (rows) =>
    rows.map(({ code, severity, artifact, path, ids }) => ({
      code,
      severity,
      artifact,
      path,
      ids,
    }));
  const record = (p) => ({ ...p, clean: evidence(p.clean), mutant: evidence(p.mutant) });
  writeFileSync(
    join(out, 'observations.json'),
    JSON.stringify(
      {
        mapbard: version,
        node: process.version,
        browser,
        frames,
        platform: process.platform,
        originalStatic: summary(initial),
        summary: summary(result),
        schemaValid: summary(strict),
        schemaValidV3: summary(current),
        interactions: { schemaValid: summary(extra), cases: interactions.map(record) },
        combined: summary(pooled),
        malformed,
        ci: Object.fromEntries(Object.entries(ci).map(([k, v]) => [k, evidence(v)])),
        cases: pairs.map(record),
      },
      null,
      2,
    ) + '\n',
  );
}

assert.equal(new Set(all.map((p) => p.id)).size, all.length);
assert.equal(codes.length, 44);
assert.deepEqual(new Set(pairs.map((p) => p.code).filter(Boolean)), new Set(codes));
assert(pairs.every((p) => [...p.clean, ...p.mutant].every((d) => codes.includes(d.code))));
assert(
  pairs
    .find((p) => p.id === 'phone-card')
    .mutant.some(
      (d) =>
        d.code === 'VISUAL_OCCLUSION' &&
        d.message.includes('phone') &&
        d.message.includes('scene-card'),
    ),
);
assert(result.pairs >= 120);
assert.equal(result.cleanFpr, 0);
assert.equal(result.recall, 1);
assert.equal(result.fp, 0);
assert.equal(interactions.length, 5);
for (const p of interactions) {
  assert.deepEqual(p.clean, []);
  assert.deepEqual(
    new Set(p.mutant.map((d) => d.code)),
    new Set([p.code, coupled.get(p.id)]),
    p.id,
  );
}
for (const { id } of boundaries) {
  const p = pairs.find((p) => p.id === id);
  assert(p.mutant.length > 0, id);
  for (const d of p.mutant) {
    assert.deepEqual(d.path, ['scenes', 0, 'title'], id);
    assert.equal(d.severity, p.code === 'CLAIM_NUMBER_UNBOUND' ? 'warning' : 'error', id);
  }
}
assert(pairs.filter((p) => !p.code).every((p) => !p.clean.length && !p.mutant.length));
assert(
  Object.values(ci)
    .flat()
    .every((d) => d.severity === 'warning' && d.code === 'TEXT_OVERFLOW_LIKELY'),
);
for (const viewport of ['phone', 'desktop']) {
  const dialog = pairs.find((p) => p.id === viewport + '-dialog');
  assert(
    dialog.mutant.some(
      (d) =>
        d.code === 'VISUAL_OCCLUSION' &&
        d.message.includes(viewport) &&
        d.message.includes('evidence dialog'),
    ),
  );
}
assert(
  pairs
    .find((p) => p.id === 'hidden-chips')
    .mutant.some((d) => d.message.includes('No visible evidence chip')),
);

assert(
  pairs
    .find((p) => p.id === 'blocked-escape')
    .mutant.some((d) => d.message.includes('Escape did not dismiss')),
);
if (process.argv.includes('--strict-diagnostics')) {
  assert.deepEqual(malformed, []);
  assert(current.tp >= 120);
  for (const row of current.rows) assert(row.tp >= 2, row.code);
  assert.equal(strict.tp, result.pairs);
}
