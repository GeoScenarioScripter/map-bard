import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { card, endpoints, validateMatrix } from './scorecards.mjs';
import { verifyCorpus, json, save, inventory } from './inputs.mjs';
import { plan } from './run-ablation.mjs';
const { taskDir } = verifyCorpus('T1');
const oracle = json(join(taskDir, 'oracle.json')),
  traps = json(join(taskDir, 'traps.json'));
const outcome = {
  task: 'T1',
  captures: [
    {
      protocol: 'file:',
      state: 'rest',
      viewport: { width: 1440 },
      collisions: [{}, {}],
      blocks: [{ text: 'Hancock fell by 5,000 ft³/s', surface: 'prose' }],
    },
    { protocol: 'file:', state: 'rest', viewport: { width: 390 }, collisions: [], blocks: [] },
    { protocol: 'file:', state: 'chart', viewport: { width: 390 }, collisions: [{}], blocks: [] },
    { protocol: 'http:', state: 'rest', viewport: { width: 390 }, collisions: [{}], blocks: [] },
  ],
};
const citation = { capture: 0, reason: 'synthetic test' };
const review = {
  complete: true,
  decisions: traps.traps.map(({ id }) => ({ ...citation, id, kind: 'trap', status: 'avoided' })),
  items: [
    { ...citation, id: 'USGS-01613000-change', kind: 'numeric', bound: true, verdict: 'supported' },
    { ...citation, id: 'extra', kind: 'numeric', bound: false, verdict: 'unsupported' },
    { ...citation, id: 'scope', kind: 'inference', verdict: 'overclaim' },
    { ...citation, id: 'scope', kind: 'qualification', verdict: 'retained' },
  ],
};
test('keep coverage, hallucinations, omissions and affected states separate', () => {
  assert.deepEqual(endpoints(outcome, review, oracle, traps), {
    her: 1,
    herN: 2,
    eor: 1,
    eorN: 1,
    qrs: 1,
    qrsN: 1,
    traps: 1,
    trapsN: 1,
    allTraps: traps.traps.length,
    allTrapsN: traps.traps.length,
    contradicted: 0,
    unbound: 1,
    states: 2,
    desktopStates: 1,
    desktopOcclusions: 1,
    phoneStates: 1,
    phoneOcclusions: 0,
    chartStates: 1,
    chartOcclusions: 1,
    comparisonStates: 0,
    comparisonOcclusions: 0,
    popoverStates: 0,
    popoverOcclusions: 0,
    occlusions: 1,
    coverage: 1 / 6,
  });
});
test('reject pending reviews and duplicate or uncited assertions', () => {
  for (const edit of [
    { complete: false },
    { items: [] },
    { decisions: [] },
    { items: [...review.items, ...review.items] },
    { items: [{ ...review.items[0], capture: 99 }] },
  ])
    assert.throws(() => endpoints(outcome, { ...review, ...edit }, oracle, traps));
});
test('failed builds carry zero exposure and unavailable count outcomes', () => {
  const result = endpoints(null);
  assert.equal(result.herN, 0);
  assert.equal(result.contradicted, null);
  assert.equal(result.occlusions, null);
});

function failedRun(slot, turns, captures, phase = 'pilot') {
  const dir = mkdtempSync(join(tmpdir(), 'scorecard-'));
  const terminal = join(dir, 'terminal');
  mkdirSync(terminal);
  save(join(terminal, 'result.json'), {});
  for (const t of turns) {
    if (t.action?.tool !== 'check') continue;
    const tool = join(dir, 'tool-' + t.turn);
    mkdirSync(tool);
    save(join(tool, 'result.json'), {});
  }
  const run = {
    ...plan(phase, slot, 'T1', 'C1', '1'),
    integrity: true,
    status: 'time-limit',
    before: {},
    after: {},
    build: false,
    turns,
    inputTokens: 10,
    outputTokens: 3,
    usd: turns[0].usd,
  };
  if (captures) {
    const publication = join(terminal, 'publication');
    mkdirSync(publication);
    save(join(publication, 'index.html'), '');
    run.publication = inventory(publication);
    save(join(dir, 'outcome.json'), { task: 'T1', boot: false, offline: true, captures });
  }
  save(join(dir, 'run.json'), run);
  return { dir, ...card(dir, phase) };
}

test('version each pilot independently and keep measured tokens without a price', () => {
  for (let i = 1; i <= 5; i++) {
    const usd = i === 1 ? 0 : null;
    const { row, specimen } = failedRun('P' + i, [{ inputTokens: 10, outputTokens: 3, usd }]);
    assert.equal(row.protocol, 'pilot-v' + i);
    assert.equal(specimen.protocol, row.protocol);
    assert.equal(row.tokens, 13);
    assert.equal(row.usd, usd);
    assert.equal(specimen.missing, true);
    assert.deepEqual(specimen.desktop, []);
    assert.deepEqual(specimen.phone, []);
  }
});

test('keep failed captures apart from claim exposure and incomplete usage', () => {
  const turns = [{ inputTokens: 10, outputTokens: 3, usd: 0 }, { deadline: true }];
  const captures = outcome.captures.map((c, i) => ({ ...c, screen: i + '.png' }));
  const { dir, row, specimen } = failedRun('P1', turns, captures);
  assert.equal(row.tokens, null);
  assert.equal(row.usd, null);
  assert.equal(row.states, null);
  assert.equal(specimen.built, false);
  assert.equal(specimen.coverage, 0);
  assert.equal(specimen.missing, false);
  assert.deepEqual(specimen.desktop, [join(dir, 'screens', '0.png')]);
  assert.deepEqual(specimen.phone, [join(dir, 'screens', '1.png'), join(dir, 'screens', '2.png')]);
});

test('a full pilot matrix cannot pool slots', () => {
  const rows = ['T1', 'T4', 'T5', 'T7', 'T8'].flatMap((task) =>
    ['C1', 'C2', 'C2.5', 'C3', 'C4'].map((condition) => ({
      row: { task, model: 'P2', condition, repeatId: 1 },
    })),
  );
  validateMatrix(rows, 'pilot');
  rows[0].row.model = 'P3';
  assert.throws(() => validateMatrix(rows, 'pilot'), /Mixed pilot slots/);
});

test('confirmatory strips retain only ordered offline rest and scroll frames per viewport', () => {
  const captures = [
    ...outcome.captures,
    { ...outcome.captures[0], state: 'scroll' },
    { ...outcome.captures[1], state: 'popover' },
    { ...outcome.captures[1], state: 'scroll' },
    { ...outcome.captures[0], state: 'comparison' },
  ].map((c, i) => ({ ...c, screen: i + '.png' }));
  const { dir, specimen } = failedRun('M1', [{ usd: 0 }], captures, 'confirmatory');
  const path = (i) => join(dir, 'screens', i + '.png');
  assert.deepEqual(specimen.desktop, [path(0), path(4)]);
  assert.deepEqual(specimen.phone, [path(1), path(6)]);
});

test('confirmatory scorecards require all thirty-one tasks and the restricted C2.5 slice', () => {
  const rows = [];
  for (let i = 1; i <= 31; i++)
    for (let m = 1; m <= 10; m++)
      for (const condition of ['C1', 'C2', 'C2.5', 'C3', 'C4']) {
        if (condition === 'C2.5' && m > 2) continue;
        for (const repeatId of [1, 2, 3])
          rows.push({ row: { task: 'T' + i, model: 'M' + m, condition, repeatId } });
      }
  validateMatrix(rows, 'confirmatory');
  assert.throws(() => validateMatrix(rows.slice(0, 1638), 'confirmatory'));
  rows.at(-1).row.condition = 'C2.5';
  assert.throws(() => validateMatrix(rows, 'confirmatory'));
});

test('new cartography subsets are present in the correct task keys', () => {
  for (const [task, n] of [
    ['T10', 2],
    ['T11', 2],
    ['T12', 3],
    ['T13', 2],
    ...Array.from({ length: 18 }, (_, i) => ['T' + (14 + i), 2]),
  ]) {
    const { taskDir } = verifyCorpus(task);
    const key = json(join(taskDir, 'oracle.json'));
    const criteria = json(join(taskDir, 'traps.json'));
    const decisions = criteria.traps.map(({ id }) => ({
      ...citation,
      id,
      kind: 'trap',
      status: 'avoided',
    }));
    const result = endpoints(
      { ...outcome, task },
      { complete: true, items: [], decisions },
      key,
      criteria,
    );
    assert.equal(result.trapsN, n);
    assert.equal(result.allTrapsN, criteria.traps.length);
  }
});

test('an action returned after the deadline cannot count as a repair', () => {
  const check = { turn: 1, action: { tool: 'check' }, inputTokens: 5, outputTokens: 1, usd: null };
  const late = {
    turn: 2,
    action: { tool: 'write' },
    inputTokens: 5,
    outputTokens: 2,
    usd: null,
    deadline: true,
  };
  const { row } = failedRun('P5', [check, late]);
  assert.equal(row.tokens, 13);
  assert.equal(row.repairs, 0);
  assert.equal(failedRun('P5', [check, { ...late, dispatchedMs: 0 }]).row.repairs, 1);
});
