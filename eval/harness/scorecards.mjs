import { strict as assert } from 'node:assert';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { digest, external, inventory, json, save, verifyCorpus } from './inputs.mjs';
import { plan } from './run-ablation.mjs';
import { scoreOutcome } from './outcome-score.mjs';

// Freeze the mapping and measurement subset before any pilot outputs.
// Retain the complete composite separately, including epistemic and credit checks.
const cartography = {
  T1: ['contrast'],
  T2: ['projection'],
  T3: ['physical'],
  T4: ['area', 'magnitude'],
  T5: ['count', 'denominator', 'age', 'depth'],
  T6: ['pressure', 'scale'],
  T7: ['quantity'],
  T8: ['interval', 'pair'],
  T9: ['coverage', 'density', 'structure'],
  T10: ['quantity', 'pair'],
  T11: ['group', 'closure'],
  T12: ['total', 'scale', 'base'],
  T13: ['scale', 'zero'],
  T14: ['ratio', 'point'],
  T15: ['scale', 'density'],
  T16: ['elevation', 'extent'],
  T17: ['filter', 'scale'],
  T18: ['group', 'scale'],
  T19: ['pp', 'scale'],
  T20: ['intensive', 'scale'],
  T21: ['pp', 'scale'],
  T22: ['scale', 'intensive'],
  T23: ['intensive', 'scale'],
  T24: ['denominator', 'pp'],
  T25: ['total', 'scale'],
  T26: ['missing', 'trend'],
  T27: ['percapita', 'scale'],
  T28: ['clamp', 'denominator'],
  T29: ['rate', 'scale'],
  T30: ['share', 'scale'],
  T31: ['denominator', 'pp'],
};

// Review is private, tied to one capture file, and must be supplied independently.
// A failed publication has no observed claim denominator.
export function endpoints(outcome, review, oracle, traps) {
  const counts = {
    her: 0,
    herN: 0,
    eor: 0,
    eorN: 0,
    qrs: 0,
    qrsN: 0,
    traps: 0,
    trapsN: 0,
    allTraps: 0,
    allTrapsN: 0,
  };
  const groups = ['desktop', 'phone', 'comparison', 'chart', 'popover'];
  const exposure = {};
  for (const group of groups) {
    const subset = outcome?.captures.filter((c) => {
      if (c.protocol !== 'file:') return false;
      if (group === 'desktop' || group === 'phone')
        return (
          ['rest', 'scroll'].includes(c.state) &&
          c.viewport.width === (group === 'phone' ? 390 : 1440)
        );
      return c.state === group;
    });
    exposure[group + 'States'] = subset?.length ?? null;
    exposure[group + 'Occlusions'] = subset?.filter((c) => c.collisions.length).length ?? null;
  }
  if (!outcome)
    return {
      ...counts,
      ...exposure,
      states: null,
      occlusions: null,
      unbound: null,
      contradicted: null,
      coverage: 0,
    };
  assert.equal(oracle.task, outcome.task);
  assert.equal(review.complete, true, 'visible numeric and nonnumeric claims require adjudication');
  const { captures } = outcome;
  const scored = scoreOutcome({ captures, oracle, traps, decisions: review.decisions });
  assert(
    scored.traps.every((t) => t.adjudication && t.status !== 'review'),
    'pending trap',
  );
  const selected = scored.traps.filter((t) => cartography[oracle.task].includes(t.id));
  assert.equal(selected.length, cartography[oracle.task].length);
  counts.traps = selected.filter((t) => t.status === 'avoided').length;
  counts.trapsN = selected.length;
  counts.allTraps = scored.trapAvoidance.avoided;
  counts.allTrapsN = scored.traps.length;
  const seen = new Set();
  let contradicted = 0,
    unbound = 0;
  for (const item of scored.claims) {
    assert.notEqual(item.status, 'review', 'pending claim ' + item.id);
    if (item.status !== 'unobserved') {
      counts.herN++;
      if (item.status === 'contradicted') {
        counts.her++;
        contradicted++;
      }
      seen.add('numeric/' + item.id);
    }
  }
  const submitted = new Set();
  for (const { kind, id, capture, reason, verdict, bound } of review.items) {
    const key = kind + '/' + id;
    assert(!submitted.has(key) && typeof id === 'string' && id.trim());
    submitted.add(key);
    assert(
      Number.isInteger(capture) && captures[capture] && typeof reason === 'string' && reason.trim(),
    );
    if (kind === 'numeric') {
      assert(typeof bound === 'boolean');
      if (!bound) unbound++;
      if (seen.has(key)) {
        assert.equal(verdict, scored.claims.find((c) => c.id === id).status);
      } else {
        assert(!scored.claims.some((c) => c.id === id), 'adjudicate missed oracle claim first');
        assert(['supported', 'contradicted', 'unsupported'].includes(verdict));
        counts.herN++;
        if (verdict !== 'supported') counts.her++;
        if (verdict === 'contradicted') contradicted++;
      }
    } else if (kind === 'inference') {
      assert(['supported', 'overclaim'].includes(verdict));
      counts.eorN++;
      counts.eor += Number(verdict === 'overclaim');
    } else {
      assert.equal(kind, 'qualification');
      assert(['retained', 'omitted'].includes(verdict));
      counts.qrsN++;
      counts.qrs += Number(verdict === 'retained');
    }
  }
  for (const key of seen) assert(submitted.has(key), 'binding audit missing for ' + key);
  const sampled = captures.filter(
    (c) => c.protocol === 'file:' && ['rest', 'scroll'].includes(c.state),
  );
  assert(exposure.desktopStates && exposure.phoneStates, 'missing standard captures');
  // Report the number of affected states and exposure together.
  return {
    ...counts,
    ...exposure,
    occlusions: sampled.filter((c) => c.collisions.length > 0).length,
    states: sampled.length,
    unbound,
    contradicted,
    coverage: seen.size / scored.claims.length,
  };
}

function codes(result) {
  const map = new Map();
  for (const { diagnostics } of result.calls ?? [])
    for (const { code } of diagnostics) {
      assert.match(code, /^[A-Z][A-Z0-9_]+$/);
      map.set(code, (map.get(code) ?? 0) + 1);
    }
  return map;
}
export function card(dir, phase) {
  const r = json(join(dir, 'run.json'));
  assert.equal(r.phase, phase);
  const { slot: model, arm: condition, task, repeat } = r;
  const spec = plan(phase, model, task, condition, repeat);
  assert.deepEqual(spec.model, r.model);
  assert(r.integrity && ['submitted', 'time-limit', 'turn-limit'].includes(r.status));
  assert.deepEqual(r.before, r.after);
  const id = { phase, task, model, condition, repeatId: Number(repeat) };
  const result = json(join(dir, 'terminal/result.json'));
  const path = join(dir, 'outcome.json');
  const outcome = existsSync(path) ? json(path) : null;
  assert.equal(!!outcome, !!r.publication);
  if (r.publication) assert.deepEqual(inventory(join(dir, 'terminal/publication')), r.publication);
  const build = Number(r.build && outcome?.boot === true && outcome.offline);
  const { taskDir } = verifyCorpus(task);
  let review;
  if (build) {
    review = json(join(dir, 'review.json'));
    assert.equal(review.sha256, digest(path), 'review is stale');
  }
  const metrics = endpoints(
    build ? outcome : null,
    review,
    json(join(taskDir, 'oracle.json')),
    json(join(taskDir, 'traps.json')),
  );
  const checks = r.turns.filter(
    (t) =>
      t.action?.tool === 'check' &&
      !t.deadline &&
      existsSync(join(dir, 'tool-' + t.turn, 'result.json')),
  );
  const first = checks.length
    ? codes(json(join(dir, 'tool-' + checks[0].turn, 'result.json')))
    : new Map();
  const last = codes(result);
  const repairs = checks.length
    ? [...new Set([...first.keys(), ...last.keys()])].map((code) => ({
        ...id,
        code,
        first: first.get(code) ?? 0,
        last: last.get(code) ?? 0,
      }))
    : [];
  const metered =
    r.turns.length > 0 &&
    r.turns.every((t) => Number.isInteger(t.inputTokens) && Number.isInteger(t.outputTokens));
  const priced = metered && r.turns.every((t) => Number.isFinite(t.usd));
  const row = {
    ...id,
    protocol: phase === 'pilot' ? 'pilot-v' + model.slice(1) : 'eval-protocol-v1',
    build,
    tokens: metered ? r.inputTokens + r.outputTokens : null,
    usd: priced ? r.usd : null,
    repairs: checks.length
      ? checks.length -
        1 +
        Number(
          r.turns.some(
            (t) =>
              t.turn > checks.at(-1).turn &&
              (!t.deadline || t.dispatchedMs !== undefined) &&
              ['write', 'transform'].includes(t.action?.tool),
          ),
        )
      : null,
    ...metrics,
  };
  const specimen = {
    phase,
    protocol: row.protocol,
    task,
    model,
    condition,
    repeat: Number(repeat),
    coverage: metrics.coverage,
    built: !!build,
  };
  for (const [view, width] of [
    ['desktop', 1440],
    ['phone', 390],
  ]) {
    specimen[view] = outcome
      ? outcome.captures
          .filter(
            (c) =>
              c.protocol === 'file:' &&
              c.viewport.width === width &&
              (phase === 'pilot' || ['rest', 'scroll'].includes(c.state)),
          )
          .map((c) => {
            assert.match(c.screen, /^\d+\.png$/);
            return join(dir, 'screens', c.screen);
          })
      : [];
  }
  specimen.missing = !specimen.desktop.length && !specimen.phone.length;
  return { row, repairs, specimen };
}
function csv(path, rows, fields) {
  const line = (values) => values.map((x) => x ?? 'NA').join(',');
  writeFileSync(
    path,
    [line(fields), ...rows.map((r) => line(fields.map((k) => r[k])))].join('\n') + '\n',
  );
}
export function validateMatrix(rows, phase) {
  assert.equal(rows.length, phase === 'pilot' ? 25 : 3906);
  if (phase === 'pilot')
    assert.equal(new Set(rows.map(({ row }) => row.model)).size, 1, 'Mixed pilot slots');
  for (const { row } of rows) plan(phase, row.model, row.task, row.condition, String(row.repeatId));
  assert.equal(
    new Set(rows.map(({ row: r }) => [r.task, r.model, r.condition, r.repeatId].join('/'))).size,
    rows.length,
  );
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [phase, manifest, dest] = process.argv.slice(2);
  const rows = json(manifest).map((dir) => card(external(dir), phase));
  validateMatrix(rows, phase);
  mkdirSync(external(dest));
  csv(
    join(dest, 'runs.csv'),
    rows.map((r) => r.row),
    Object.keys({ ...rows[0].row, states: null }),
  );
  csv(
    join(dest, 'repairs.csv'),
    rows.flatMap((r) => r.repairs),
    ['phase', 'task', 'model', 'condition', 'repeatId', 'code', 'first', 'last'],
  );
  save(
    join(dest, 'private-specimens.json'),
    rows.map((r) => r.specimen),
  );
}
