import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { digest, json, save } from '../../harness/inputs.mjs';
import { inspectAttempt, lintInventory } from './lint.mjs';

const contradicted = 'CLAIM_NUMBER_CONTRADICTED';
const unbound = 'CLAIM_NUMBER_UNBOUND';
const scene = {
  id: 'track',
  title: '🌊 {{bind:speed|precision=2}} km',
  narration: 'Station AB-032 on 2026-01-01T12:30Z reached −2,050.5e-1 m^3/s.',
  annotations: [{ id: 'point', text: 'Observed .5 km' }],
};
const story = {
  formatVersion: '0.3.0',
  scenes: [scene],
  sharedScales: [{ id: 'legend', title: '2 sites' }],
};
const flag = (code, field, message, ids = {}) => ({
  code,
  path: ['scenes', 0, field],
  message,
  ids,
});
const rejected = {
  ok: false,
  diagnostics: [
    flag(contradicted, 'title', 'Text next to the binding changes its number or unit.', {
      calculationId: 'speed',
    }),
    flag(unbound, 'narration', 'Literal −2,050.5e-1 matches an observation but is unbound.'),
  ],
};

function fixture(checks, content = story) {
  const root = mkdtempSync(join(tmpdir(), 'lint-'));
  const project = join(root, 'T4-C3');
  mkdirSync(project);
  const turns = [];
  for (const [i, check] of checks.entries()) {
    const last = i === checks.length - 1;
    const snapshot = join(project, last ? 'final' : 'snapshot-' + i);
    const target = join(project, last ? 'terminal' : 'tool-' + (i + 1));
    mkdirSync(snapshot);
    save(join(snapshot, 'story.json'), content);
    save(join(snapshot, 'mapbard.json'), { formatVersion: '0.3.0' });
    if (!last) turns.push({ turn: i + 1, action: { tool: 'check' }, snapshot: i });
    if (check === undefined) continue;
    mkdirSync(target);
    const calls = [{ command: 'lock', ok: !!check, diagnostics: [] }];
    if (check) calls.push({ cliVersion: '0.6.0', command: 'check', truncated: false, ...check });
    save(join(target, 'result.json'), { calls, ok: check?.ok ?? false });
    save(join(target, 'mapbard.lock.json'), {
      lockVersion: '0.3.0',
      calculations: { speed: { value: 1.245 } },
      inputs: {
        manifestSha256: 'sha256:' + digest(join(snapshot, 'mapbard.json')),
        storySha256: 'sha256:' + digest(join(snapshot, 'story.json')),
      },
    });
  }
  turns.push({ turn: checks.length, action: { tool: 'explain', path: 'speed' } });
  const run = { phase: 'pilot', slot: 'P5', task: 'T4', arm: 'C3', qualification: 'same', turns };
  save(join(project, 'run.json'), run);
  const cells = [
    { task: 'T1', arm: 'C4' },
    { task: 'T5', arm: 'C2' },
    { task: run.task, arm: run.arm, recordSha256: digest(join(project, 'run.json')) },
  ];
  save(join(root, 'matrix.json'), {
    phase: 'pilot',
    slot: run.slot,
    status: 'halted',
    qualificationSha256: run.qualification,
    periods: [{ cells }],
  });
  return root;
}

test('rejected and terminal checks keep both alert types and all four authored surfaces', () => {
  const root = fixture([rejected, rejected]);
  const { totals, opportunities, byArm, attempts } = lintInventory(root);
  assert.equal(totals.reached, 2);
  assert.deepEqual(totals.projectsReached, ['T4-C3']);
  assert.deepEqual(totals.opportunities, { raw: 8, unique: 4 });
  assert.deepEqual(totals.unbound, { raw: 2, unique: 1 });
  assert.deepEqual(totals.contradicted, { raw: 2, unique: 1 });
  assert.deepEqual(totals.bindings, { raw: 2, unique: 1 });
  assert.equal(byArm.C4.reached, 0);
  assert.equal(attempts[1].snapshot, 'final');
  const [bound, literal, annotation, legend] = opportunities;
  assert.equal(bound.start, 3);
  assert.equal(bound.value, 1.245);
  assert.deepEqual(bound.occurrences[1].flags, [contradicted]);
  assert.equal(literal.value, -205.05);
  assert.deepEqual(literal.occurrences[0].flags, [unbound]);
  assert.equal(annotation.value, 0.5);
  assert.equal(legend.value, 2);
  for (const item of opportunities) {
    for (const context of item.occurrences)
      assert.equal(context.text.slice(item.start, item.end), context.token);
  }
  save(join(root, 'T4-C3/snapshot-0/story.json'), {});
  assert.throws(() => lintInventory(root));
});

test('P7 retains under-5 literals without changing historical station ID masking', () => {
  const narration = 'At AB-032, Under-5 and under-5.';
  const check = { ok: true, diagnostics: [], result: { scenes: 1 } };
  const root = fixture([check, { ...check, cliVersion: '0.6.1' }], {
    ...story,
    scenes: [{ ...scene, narration }],
  });
  const offsets = (attempt) =>
    attempt.items.filter((i) => i.path.at(-1) === 'narration').map((i) => [i.start, i.token]);
  assert.deepEqual(offsets(inspectAttempt(root, 'T4-C3', 'tool-1', 'snapshot-0', 'P6')), []);
  assert.deepEqual(offsets(inspectAttempt(root, 'T4-C3', 'terminal', 'final', 'P7')), [
    [narration.indexOf('5'), '5'],
    [narration.lastIndexOf('5'), '5'],
  ]);
});

test('P7 accepts 0.6.1 checks and preserves optional top-level lock credits separately', () => {
  const root = fixture([rejected, { ...rejected, cliVersion: '0.6.1' }]);
  const inspect = (slot) => inspectAttempt(root, 'T4-C3', 'terminal', 'final', slot);
  assert.equal(inspect('P7').reached, true);
  assert.throws(() => inspect('P6'));
  assert.throws(() => inspectAttempt(root, 'T4-C3', 'tool-1', 'snapshot-0', 'P7'));
  const path = join(root, 'T4-C3/terminal/mapbard.lock.json');
  const lock = json(path);
  const creditsSha256 = 'sha256:' + 'a'.repeat(64);
  save(path, { ...lock, creditsSha256 });
  const attempt = inspect('P7');
  assert.equal(attempt.creditsSha256, creditsSha256);
  assert.deepEqual(attempt.inputs, lock.inputs);
  assert.equal(attempt.alerts.length, 2);
  save(path, { ...lock, creditsSha256: 'invalid' });
  assert.throws(() => inspect('P7'));
});

test('exclude missing, lock-only and unconfirmed checks but keep compiled visual rejections', () => {
  const root = fixture([
    undefined,
    null,
    { ok: false, diagnostics: [{ code: 'VALUE_INVALID' }] },
    { ok: false, result: { scenes: 1 }, diagnostics: [{ code: 'VISUAL_RUNTIME' }] },
    { ok: true, result: { scenes: 1 }, diagnostics: [] },
  ]);
  const { attempts, totals } = lintInventory(root);
  assert.deepEqual(
    attempts.map((a) => a.reason),
    ['missing-result', 'lock-rejected', 'lint-unconfirmed', 'compiled', 'compiled'],
  );
  assert.equal(totals.reached, 2);
  assert.deepEqual(totals.alerts, { raw: 0, unique: 0 });
  assert.deepEqual(totals.opportunities, { raw: 8, unique: 4 });
});

test('ambiguous or truncated findings are preserved without guessing a span', () => {
  const root = fixture(
    [
      {
        ok: false,
        truncated: true,
        diagnostics: [
          flag(contradicted, 'title', 'Literal 2 has no matching measurement in the evidence.'),
        ],
      },
    ],
    { ...story, scenes: [{ ...scene, title: '2 sites in 2 km' }] },
  );
  const { attempts, totals } = lintInventory(root);
  assert.equal(totals.truncated, 1);
  assert.equal(totals.unmapped, 1);
  assert.deepEqual(totals.alerts, { raw: 1, unique: null });
  assert.equal(attempts[0].alerts[0].candidates.length, 2);
});
