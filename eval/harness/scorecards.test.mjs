import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { endpoints } from './scorecards.mjs';
import { verifyCorpus, json } from './inputs.mjs';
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
