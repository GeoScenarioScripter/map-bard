import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import process from 'node:process';
import console from 'node:console';
import { repo, project, exercise, check } from './projects.mjs';
import { seeds } from './specimens.mjs';
import { score, table } from './score.mjs';
import { visual } from './visual.mjs';

// Resolve the CLI's public schema dependency even with pnpm's strict isolation.
const cli = createRequire(import.meta.resolve('mapbard'));
const { DiagnosticSchema } = await import(pathToFileURL(cli.resolve('@mapbard/schema')));
const codes = DiagnosticSchema.shape.code.options;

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
for (const { kind, code, id, original, mutate } of seeds) {
  const p = project(kind);
  const control = digest(p);
  const clean = await exercise(p);
  mutate(p);
  if (!p.afterLock) {
    const changed = digest(p);
    assert.notEqual(control, changed, id);
    assert(!fingerprints.has(changed), 'Duplicate specimen ' + id);
    fingerprints.add(changed);
  }
  const mutant = await exercise(p);
  pairs.push({ id, kind, code, original, clean, mutant });
}

const { pairs: captures, browser, captures: frames } = await visual();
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
const strict = score(
  pairs.map((p) => {
    const valid = (d) => {
      const parsed = DiagnosticSchema.safeParse(d);
      if (!parsed.success) malformed.push({ id: p.id, code: d.code, issues: parsed.error.issues });
      return parsed.success;
    };
    return { ...p, clean: p.clean.filter(valid), mutant: p.mutant.filter(valid) };
  }),
  codes,
);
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
if (malformed.length) console.error('Diagnostic contract violations', JSON.stringify(malformed));
for (const p of pairs)
  if (p.clean.length || (p.code && !p.mutant.some((d) => d.code === p.code)))
    console.error(p.id, p.clean, p.mutant);
if (process.argv.includes('--record')) {
  const out = join(repo, 'eval/validator-bench/out');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'table-3.md'), table(result) + '\n');
  writeFileSync(join(out, 'schema-valid.md'), table(strict) + '\n');
  // Compact audit trail without temporary paths or machine-specific exception text.
  const evidence = (rows) =>
    rows.map(({ code, severity, path, ids }) => ({ code, severity, path, ids }));
  writeFileSync(
    join(out, 'observations.json'),
    JSON.stringify(
      {
        node: process.version,
        browser,
        frames,
        platform: process.platform,
        originalStatic: summary(initial),
        summary: summary(result),
        schemaValid: summary(strict),
        malformed,
        ci: Object.fromEntries(Object.entries(ci).map(([k, v]) => [k, evidence(v)])),
        cases: pairs.map((p) => ({ ...p, clean: evidence(p.clean), mutant: evidence(p.mutant) })),
      },
      null,
      2,
    ) + '\n',
  );
}

assert.equal(new Set(pairs.map((p) => p.id)).size, pairs.length);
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
assert(result.pairs >= 100);
assert.equal(result.cleanFpr, 0);
assert.equal(result.recall, 1);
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

if (process.argv.includes('--strict-diagnostics')) assert.deepEqual(malformed, []);
