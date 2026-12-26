// Private, retrospective source review. Read only archived JSON, never run a publication.
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { digest, external, hash, json, read } from '../../harness/inputs.mjs';
import { summarize } from './summarize.mjs';

const arms = ['C2.5', 'C3', 'C4'];
const tasks = ['T4', 'T5', 'T7', 'T8'];
const unbound = 'CLAIM_NUMBER_UNBOUND';
const contradicted = 'CLAIM_NUMBER_CONTRADICTED';

// Mirror the slot's frozen lexer in evidence/lint.ts. Keep authored UTF-16 offsets:
// mask entire bindings (including precision digits), dates, station IDs and
// superscript exponents. Retain literal candidates even if exempted by lint.
const numbers =
  /(?<![\w.])[+−-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?(?!\d)/gu;
const dates = /\b\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?)?\b/g;
const stationIds = /\b[A-Za-z]\w*-(?:\w+-)*\d\w*\b/g;
const stationIds061 = /\b(?!under-)[A-Za-z]\w*-(?:\w+-)*\d\w*\b/gi;
const blank = (text) => ' '.repeat(text.length);

function scan(project, story, lock, slot) {
  const items = [];
  function inspect(text, path, surface) {
    function add(kind, token, start, value, binding) {
      const end = start + token.length;
      const key = hash(JSON.stringify([project, surface, start, end, value]));
      items.push({ key, project, surface, start, end, value, kind, path, text, token, binding });
    }
    const literal = text
      .replace(/\{\{bind:([^{}]+)\}\}/gu, (token, body, start) => {
        const [calculationId, ...parts] = body.split('|');
        const field = parts.find((s) => s.startsWith('field='))?.slice(6) ?? 'value';
        assert(Object.hasOwn(lock.calculations, calculationId), 'missing calculation');
        const result = lock.calculations[calculationId];
        assert(Number.isFinite(result[field]), 'missing bound value');
        add('binding', token, start, result[field], { calculationId, field });
        return blank(token);
      })
      .replace(dates, blank)
      .replace(slot === 'P7' ? stationIds061 : stationIds, blank)
      .replace(/\^[+-]?\d+/g, blank);
    for (const match of literal.matchAll(numbers)) {
      const token = match[0];
      const value = Number(token.replace('−', '-').replaceAll(',', ''));
      add('literal', token, match.index, Number.isFinite(value) ? value : token);
    }
  }
  story.scenes.forEach((scene, i) => {
    for (const name of ['title', 'narration'])
      inspect(scene[name], ['scenes', i, name], [name, scene.id]);
    scene.annotations.forEach((a, j) =>
      inspect(a.text, ['scenes', i, 'annotations', j, 'text'], ['annotation', scene.id, a.id]),
    );
  });
  story.sharedScales.forEach((scale, i) => {
    if (scale.title) inspect(scale.title, ['sharedScales', i, 'title'], ['legend', scale.id]);
  });
  return items;
}

// Frozen diagnostics have paths but no offsets. Repeated tokens on one surface
// can be ambiguous, e.g. a feature count followed by a measurement of that size.
// Only pair by occurrence when the entire group is flagged in emitted order.
function align(items, alerts) {
  const signature = (path, id, literal) => JSON.stringify([path, id, literal]);
  const keyOf = (d) =>
    signature(d.path, d.ids?.calculationId, /^Literal (\S+) /.exec(d.message)?.[1]);
  const groups = new Map(alerts.map((d) => [keyOf(d), { candidates: [], count: 0, next: 0 }]));
  for (const alert of alerts) groups.get(keyOf(alert)).count++;
  for (const item of items) {
    const key = signature(
      item.path,
      item.binding?.calculationId,
      item.binding ? undefined : item.token,
    );
    groups.get(key)?.candidates.push(item.key);
  }
  return alerts.map((diagnostic) => {
    const group = groups.get(keyOf(diagnostic));
    const { candidates } = group;
    const opportunity = group.count === candidates.length ? candidates[group.next++] : null;
    return { diagnostic, opportunity, ...(!opportunity && { candidates }) };
  });
}

export function inspectAttempt(root, project, target, snapshot, slot) {
  const resultPath = join(root, project, target, 'result.json');
  const base = { project, target, snapshot, reached: false, alerts: [] };
  if (!existsSync(resultPath)) return { ...base, reason: 'missing-result' };
  const result = json(resultPath);
  base.resultSha256 = digest(resultPath);
  const check = result.calls.find((c) => c.command === 'check');
  if (!check) return { ...base, reason: result.calls.length ? 'lock-rejected' : 'invalid-project' };
  assert.equal(check.cliVersion, slot === 'P7' ? '0.6.1' : '0.6.0');
  base.truncated = check.truncated;
  base.checkOk = check.ok;
  const flags = check.diagnostics.filter((d) => d.code === unbound || d.code === contradicted);
  const compiled = Number.isInteger(check.result?.scenes);
  if (!compiled && !flags.length) return { ...base, reason: 'lint-unconfirmed' };
  const dir = join(root, project, snapshot);
  const lockPath = join(root, project, target, 'mapbard.lock.json');
  const lock = json(lockPath);
  assert.equal(lock.lockVersion, '0.3.0');
  if (slot === 'P7' && lock.creditsSha256 !== undefined) {
    assert.match(lock.creditsSha256, /^sha256:[a-f0-9]{64}$/);
    base.creditsSha256 = lock.creditsSha256;
  }
  assert.equal(lock.inputs.storySha256, 'sha256:' + digest(join(dir, 'story.json')));
  assert.equal(lock.inputs.manifestSha256, 'sha256:' + digest(join(dir, 'mapbard.json')));
  const story = json(join(dir, 'story.json'));
  assert.equal(story.formatVersion, '0.3.0');
  if (compiled) assert.equal(check.result.scenes, story.scenes.length);
  const items = scan(project, story, lock, slot);
  return {
    ...base,
    reached: true,
    reason: compiled ? 'compiled' : 'number-diagnostic',
    lockSha256: digest(lockPath),
    inputs: lock.inputs,
    alerts: align(items, flags),
    items,
  };
}

function counts(attempts) {
  const items = attempts.flatMap((a) => a.items ?? []);
  const alerts = attempts.flatMap((a) => a.alerts);
  const reached = attempts.filter((a) => a.reached);
  function count(rows, key) {
    const keys = rows.map((r) => r[key]);
    return { raw: keys.length, unique: keys.includes(null) ? null : new Set(keys).size };
  }
  return {
    attempts: attempts.length,
    reached: reached.length,
    projectsReached: [...new Set(reached.map((a) => a.project))],
    missing: attempts.filter((a) => a.reason === 'missing-result').length,
    truncated: attempts.filter((a) => a.truncated).length,
    opportunities: count(items, 'key'),
    literals: count(
      items.filter((i) => i.kind === 'literal'),
      'key',
    ),
    bindings: count(
      items.filter((i) => i.kind === 'binding'),
      'key',
    ),
    alerts: count(alerts, 'opportunity'),
    unbound: count(
      alerts.filter((a) => a.diagnostic.code === unbound),
      'opportunity',
    ),
    contradicted: count(
      alerts.filter((a) => a.diagnostic.code === contradicted),
      'opportunity',
    ),
    unmapped: alerts.filter((a) => !a.opportunity).length,
  };
}

export function lintInventory(base) {
  const root = external(base);
  const matrixPath = join(root, 'matrix.json');
  const raw = read(matrixPath);
  const matrix = JSON.parse(raw);
  assert.equal(matrix.phase, 'pilot');
  assert.match(matrix.slot, /^P[2-7]$/);
  if (matrix.slot === 'P6' || matrix.slot === 'P7') {
    const summary = summarize(root, process.env.MAPBARD_ARCHIVES);
    assert.equal(summary.matrixSha256, hash(raw));
  }
  const attempts = [];
  const projects = new Set();
  for (const { cells } of matrix.periods)
    for (const cell of cells) {
      const { task, arm } = cell;
      if (!tasks.includes(task) || !arms.includes(arm)) continue;
      const project = task + '-' + arm;
      assert(!projects.has(project), 'duplicate project');
      projects.add(project);
      const path = join(root, project, 'run.json');
      assert.equal(digest(path), cell.recordSha256);
      const r = json(path);
      assert.equal(r.qualification, matrix.qualificationSha256);
      assert.deepEqual([r.phase, r.slot, r.task, r.arm], ['pilot', matrix.slot, task, arm]);
      for (const turn of r.turns) {
        if (turn.action?.tool !== 'check' || turn.snapshot === undefined) continue;
        assert(Number.isSafeInteger(turn.turn) && Number.isSafeInteger(turn.snapshot));
        attempts.push(
          inspectAttempt(
            root,
            project,
            'tool-' + turn.turn,
            'snapshot-' + turn.snapshot,
            matrix.slot,
          ),
        );
      }
      attempts.push(inspectAttempt(root, project, 'terminal', 'final', matrix.slot));
    }
  if (matrix.status === 'complete') assert.equal(projects.size, tasks.length * arms.length);
  const opportunities = new Map();
  for (const attempt of attempts) {
    for (const item of attempt.items ?? []) {
      const { key, project, surface, start, end, value, ...context } = item;
      if (!opportunities.has(key))
        opportunities.set(key, { key, project, surface, start, end, value, occurrences: [] });
      const flags = attempt.alerts
        .filter((a) => a.opportunity === key)
        .map((a) => a.diagnostic.code);
      const ambiguous = attempt.alerts.some((a) => a.candidates?.includes(key));
      opportunities.get(key).occurrences.push({
        target: attempt.target,
        snapshot: attempt.snapshot,
        ...context,
        flags,
        ambiguous,
      });
    }
  }
  const totals = counts(attempts);
  const byArm = Object.fromEntries(
    arms.map((arm) => [arm, counts(attempts.filter((a) => a.project.endsWith('-' + arm)))]),
  );
  return {
    slot: matrix.slot,
    matrixSha256: hash(raw),
    matrixStatus: matrix.status,
    review:
      'Review each occurrence against the snapshot raw/ sources, manifest and target lock. Offsets are half-open UTF-16 spans in authored text. Binding values are unrounded. Literal candidates include exemptions. All verdicts remain open.',
    totals,
    byArm,
    attempts: attempts.map(({ items, ...attempt }) => ({
      ...attempt,
      opportunities: items?.length ?? null,
    })),
    opportunities: [...opportunities.values()],
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = lintInventory(process.argv[2]);
  writeFileSync(external(process.argv[3]), JSON.stringify(report, null, 2) + '\n', {
    flag: 'wx',
    mode: 0o600,
  });
  process.stdout.write(
    JSON.stringify({ slot: report.slot, totals: report.totals, byArm: report.byArm }) + '\n',
  );
}
