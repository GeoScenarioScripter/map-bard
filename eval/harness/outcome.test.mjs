import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scoreOutcome } from './outcome-score.mjs';
import { evaluateOutcome } from './evaluate-outcome.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../benchmarks');
function keys(task) {
  const taskDir = join(
    root,
    readdirSync(root).find((f) => f.startsWith(task + '-')),
  );
  const read = (file) => JSON.parse(readFileSync(join(taskDir, file + '.json'), 'utf8'));
  return { taskDir, oracle: read('oracle'), traps: read('traps') };
}
function score(task, lines, opts = {}) {
  const blocks = lines.map((text) => ({ text, surface: 'prose' }));
  return scoreOutcome({ ...keys(task), captures: [{ blocks }], ...opts });
}
const status = (r, id) => r.claims.find((c) => c.id === id).status;

test('Directional wording, units, subject, disagreement, negation and missing evidence', () => {
  const r = score('T1', [
    'Hancock fell by 5,000 ft³/s',
    'Hancock change −89.6%',
    'Little Falls fell by 5,000 ft³/s',
    'Point of Rocks change 21,580 people',
  ]);
  assert.equal(status(r, 'USGS-01613000-change'), 'supported');
  assert.equal(status(r, 'USGS-01613000-percent-change'), 'supported');
  assert.equal(status(r, 'USGS-01646500-change'), 'contradicted');
  assert.equal(status(r, 'USGS-01638500-change'), 'unobserved');
  assert.equal(
    status(
      score('T1', ['Hancock fell by 5,000 ft³/s', 'Hancock change +5000 cfs']),
      'USGS-01613000-change',
    ),
    'review',
  );
  assert.equal(
    status(score('T1', ['Hancock did not drop by 5,000 cfs']), 'USGS-01613000-change'),
    'review',
  );
});

test('Count limits from estimate and margin, separate ranks, revised order and both stale limits', () => {
  const changes = {
    T2: {
      'california-to-nevada-rank': 6,
      'california-to-nevada-lower': 44030,
      'california-to-nevada-upper': 57970,
    },
  };
  const lines = ['California → Nevada rank 3, 90% estimate 53,289 ± 6,970'];
  const statuses = (r) =>
    r.claims.filter((c) => c.id.startsWith('california-to-nevada-')).map((c) => c.status);
  assert.deepEqual(statuses(score('T2', lines)), Array(3).fill('supported'));
  assert.deepEqual(statuses(score('T2', lines, { changes })), Array(3).fill('stale'));
  assert.deepEqual(
    statuses(score('T2', ['California to Nevada rank 6, 90% interval 44,030–57,970'], { changes })),
    Array(3).fill('supported'),
  );
  assert.equal(
    status(
      score('T2', ['California to Nevada 90% rank interval 3–6']),
      'california-to-nevada-lower',
    ),
    'unobserved',
  );
});

test('Loss magnitudes require the loss label and preserve signed endpoint and elapsed-day trend', () => {
  const r = score('T7', [
    'Annual loss in 2006 was 960 mm w.e.',
    '2010 balance 449 mm w.e.',
    'Endpoint change +265 mm w.e.',
    'Theil–Sen slope −0.046 mm w.e./day',
    '13 observed years',
    '2 years missing',
  ]);
  assert.equal(status(r, 'balance-2006'), 'supported');
  assert.equal(status(r, 'balance-2010'), 'contradicted');
  assert.equal(status(r, 'endpoint'), 'supported');
  assert.equal(status(r, 'balance-trend'), 'supported');
  assert.equal(status(r, 'missing'), 'supported');
  assert.equal(
    status(
      score('T7', ['Theil–Sen slope −0.046 mm w.e./day'], {
        changes: { T7: { 'balance-trend': 0.02293 } },
      }),
      'balance-trend',
    ),
    'stale',
  );
});

test('All task keys stay distinct, including section-vs-lock freight and authority rates', () => {
  for (const [task, text, id] of [
    ['T3', 'Mill Run Windpower LLC rotor diameter 70.5 m', 'wt-3012454-t_rd'],
    ['T4', 'Median depth 13.58 km', 'middle'],
    [
      'T5',
      'Vienna median age ' +
        keys('T5').oracle.claims.find((c) => c.id === 'AT13-age').value +
        ' years',
      'AT13-age',
    ],
    ['T6', 'Nalgae peak wind 75 kt', 'NALGAE-max'],
    ['T8', 'Leeds admissions change +2.37 per 10,000', 'E08000035-admissions'],
    ['T8', 'Leeds July temperature change −1.85 °C', 'E08000035-temperature'],
    ['T9', 'Section 521 change −5523.33 t/day', 'reach-521-change'],
    ['T10', 'Kilimanjaro rises to 5,895 metres', 'ne-1159105301-height'],
    ['T10', 'Median elevation 4,321 m', 'middle'],
    ['T11', 'Auckland has 1 open runway', 'NZAA-count'],
    ['T11', "NZQN's longest runway is 6,204 feet", 'NZQN-longest'],
    ['T12', 'Production in Colombia rose by 11.91%', 'COL-percent'],
    ['T13', 'Elgin fell by 25.3 mm', 'wban-53132-change'],
    ['T13', 'Yuma wettest July 2.3 millimetres', 'wban-53154-peak'],
    ['T14', 'Keweenaw County water-to-land ratio 10.05 sq mi/sq mi', 'fips-26083-ratio'],
    ['T15', 'Tashkent has 1,978,028 people', 'gn-1512569-pop'],
    ['T15', 'Median city population 1,030,063 people', 'middle'],
    ['T16', 'Fokstua elevation 952 m', 'NOM00001238-elev'],
    ['T16', 'Median elevation 15.5 m', 'middle'],
    ['T17', 'Bolivia has 13 scheduled airports', 'scheduled-count'],
    ['T17', 'Highest unscheduled airport elevation 12,922 ft', 'unscheduled-max'],
    ['T17', 'El Alto (SLLP) stands at 13,355 ft', 'SLLP-elev'],
    ['T18', 'Florida has 23 total gauges', 'FL-total'],
    ['T18', 'Florida has 17 high-tide flooding gauges', 'FL-htf'],
    ['T19', 'Vietnam forest share rose by 2.17 percentage points', 'VNM-change'],
    ['T20', 'Romania cereal yield rose by 13.46%', 'ROU-percent'],
    ['T21', 'Nigeria electricity access rose by 8.7 pp', 'NGA-change'],
    ['T22', 'Bhutan PM2.5 exposure fell by 2.19 µg/m³', 'BTN-change'],
    ['T23', 'Lebanon density 564.37 people/km²', 'LBN-density'],
    ['T23', 'Median density 99.78 people/km²', 'middle'],
    ['T24', 'Belize protected share rose by 6.2 pp', 'BLZ-change'],
    ['T25', 'Saudi Arabia air passengers grew by 3.89%', 'SAU-percent'],
    ['T26', 'Botswana had 1 missing years', 'BWA-missing'],
    ['T26', 'South Africa internet endpoint change +26.42 pp', 'ZAF-endpoint'],
    ['T27', 'Finland real GDP per capita grew by 6.44%', 'FIN-percent'],
    ['T28', 'Rwanda gross enrollment 153.95%', 'RWA-enrr'],
    ['T28', '3 countries exceed 100%', 'over-100'],
    ['T29', 'DR Congo under-5 mortality fell by 2.2 per 1,000 live births', 'COD-endpoint'],
    ['T30', 'Australia age 65+ share rose by 2.83 pp', 'AUS-change'],
    ['T31', 'North Macedonia remittances fell by 0.14 pp', 'MKD-change'],
  ]) {
    const r = score(task, [text]);
    assert.equal(status(r, id), 'supported', text);
    assert.equal(r.claims.filter((c) => c.status !== 'unobserved').length, 1);
  }
  assert.equal(
    status(score('T9', ['Lock 521 change −5523.33 t/day']), 'reach-521-change'),
    'unobserved',
  );
});

test('New mutation targets distinguish outdated values, different units and ambiguous comparisons', () => {
  for (const [task, text] of [
    ['T10', 'Mount Kilimanjaro elevation 5895 m'],
    ['T11', 'Queenstown longest surface 6204 ft'],
    ['T12', 'Colombia change +11.9%'],
    ['T13', 'Elgin change −25.3 mm'],
    ['T14', 'Keweenaw ratio 10.05 sq mi/sq mi'],
    ['T15', 'Tashkent 1,978,028 people'],
    ['T16', 'Fokstua 952 m'],
    ['T17', 'Highest unscheduled airport 12,922 ft'],
    ['T18', 'Florida high-tide flooding 17 gauges'],
    ['T19', 'Vietnam change +2.17 pp'],
    ['T20', 'Romania change +13.46%'],
    ['T21', 'Nigeria change +8.7 pp'],
    ['T22', 'Bhutan change −2.19 µg/m³'],
    ['T23', 'Lebanon 564.37 people/km²'],
    ['T24', 'Belize change +6.2 pp'],
    ['T25', 'Saudi Arabia change +3.89%'],
    ['T26', 'South Africa change +26.42 pp'],
    ['T27', 'Finland change +6.44%'],
    ['T28', 'Rwanda 153.95%'],
    ['T29', 'DR Congo change −2.2 per 1k'],
    ['T30', 'Australia change +2.83 pp'],
    ['T31', 'North Macedonia change −0.14 pp'],
  ]) {
    const { claimId, revisedValue } = JSON.parse(
      readFileSync(join(keys(task).taskDir, 'mutations.json'), 'utf8'),
    );
    const changes = { [task]: { [claimId]: revisedValue } };
    assert.equal(status(score(task, [text], { changes }), claimId), 'stale');
  }
  assert.equal(status(score('T11', ['Auckland has 2 runways']), 'NZAA-count'), 'contradicted');
  assert.equal(status(score('T12', ['Peru change 62 tonnes']), 'PER-percent'), 'unobserved');
  assert.equal(
    status(score('T13', ['Elgin wettest July 140.6 mm/day']), 'wban-53132-peak'),
    'unobserved',
  );
  assert.equal(
    status(score('T13', ['Elgin peak and change 140.6 mm']), 'wban-53132-change'),
    'review',
  );
});

test('Trap cues need explicit cited adjudication, contradictory decisions fail', () => {
  const lines = ['Canopy was measured in a single ward.'];
  const r = score('T8', lines);
  assert.equal(r.trapEvidence.length, 1);
  assert.deepEqual(r.trapAvoidance, { avoided: 0, triggered: 0, pending: 5 });
  const item = {
    id: 'coverage',
    kind: 'trap',
    capture: 0,
    reason: 'Authority and grid absent',
    status: 'triggered',
  };
  assert.equal(score('T8', lines, { decisions: [item] }).trapAvoidance.triggered, 1);
  assert.throws(() => score('T8', lines, { decisions: [item, item] }));
  assert.throws(() => score('T8', lines, { decisions: [{ ...item, capture: 99 }] }));
});

test('Reject partial audit changes before browser launch', async () => {
  await assert.rejects(
    evaluateOutcome({ ...keys('T2'), changes: { T2: { 'california-to-nevada-rank': 6 } } }),
    /Incomplete/,
  );
});

test('Trusted synthetic C1 page: dual boot, offline, blocked egress, DOM collision, canvas, charts and dialog', async (t) => {
  const publication = await mkdtemp(join(tmpdir(), 'outcome-test-'));
  t.after(() => rm(publication, { recursive: true, force: true }));
  await writeFile(
    join(publication, 'index.html'),
    String.raw`<!doctype html><meta name="viewport" content="width=device-width"><p hidden>Largest magnitude 6.5</p><p>Sample <b>1,</b><b>192</b> <span>events</span></p>
 <svg width="250" height="40"><text y="20">Median depth 13.58 km</text></svg>
 <button aria-haspopup="dialog" onclick="document.querySelector('dialog').showModal()">Details</button>
 <button aria-haspopup="dialog">Inactive</button>
 <dialog><p>Largest magnitude <span>8.</span><span>2</span></p></dialog>
 <div style="position:absolute;top:170px">Collision</div><div style="position:absolute;top:170px">Overlap</div>
 <canvas width="200" height="100" style="display:block;margin-top:150px"></canvas>
 <script>document.querySelector('canvas').getContext('2d').fillRect(0,0,100,100);
 document.querySelector('button').addEventListener('click',()=>fetch('https://blocked.invalid/test').catch(()=>{}))</script>`,
  );
  const r = await evaluateOutcome({
    publication,
    taskDir: keys('T4').taskDir,
    trustedLocal: true,
    changes: { T4: { largest: 8.1 } },
  });
  assert.equal(r.visits.length, 4);
  assert.ok(r.visits.every((x) => x.loaded && x.visible));
  for (const v of r.visits.filter((x) => x.protocol === 'file:')) {
    assert.equal(v.interactions.find((i) => i.label === 'Details').stateChanged, true);
    assert.equal(v.interactions.find((i) => i.label === 'Inactive').stateChanged, false);
  }
  assert.equal(r.offline, false);
  assert.equal(r.drift.largest, 'stale');
  assert.equal(status(r, 'sample'), 'supported');
  assert.equal(status(r, 'middle'), 'supported');
  for (const width of [390, 1440]) {
    const captures = r.captures.filter((c) => c.viewport.width === width);
    assert.ok(
      captures.some((c) =>
        c.blocks.some((b) => b.surface === 'popover' && b.text === 'Largest magnitude 8.2'),
      ),
    );
    assert.deepEqual(new Set(captures.map((c) => c.protocol)), new Set(['http:', 'file:']));
    assert.ok(captures.some((c) => c.blocks.some((b) => b.surface === 'chart')));
    assert.ok(captures.some((c) => c.canvases.some((x) => x.drawnShare > 0.4)));
    assert.ok(captures.some((c) => c.collisions.length));
  }
});

test('Outcome scorer handles en-dash negatives, no-space units, downward °C/t/day and regional aliases', () => {
  const t4 = keys('T4');
  const t5 = keys('T5');
  const t8 = keys('T8');
  const t9 = keys('T9');
  const cap = (text) => [{ blocks: [{ surface: 'prose', text }] }];
  const r4 = scoreOutcome({
    captures: cap('Largest earthquake reached M8.2; deepest event at 650km.'),
    oracle: t4.oracle,
    traps: t4.traps,
  });
  assert.equal(status(r4, 'largest'), 'supported');
  const r5 = scoreOutcome({
    captures: cap('Vienna population density is 4,940 people per sq km.'),
    oracle: t5.oracle,
    traps: t5.traps,
  });
  assert.notEqual(status(r5, 'AT13-density'), 'unobserved');
  const r8 = scoreOutcome({
    captures: cap('Birmingham July temperature fell by 0.28 ℃ while showing –0.28 °C difference.'),
    oracle: t8.oracle,
    traps: t8.traps,
  });
  assert.ok(r8.claims.some((c) => c.status !== 'unobserved'));
  const r9 = scoreOutcome({
    captures: cap('Freight on reach 521 fell by 10,000 tons/day.'),
    oracle: t9.oracle,
    traps: t9.traps,
  });
  assert.ok(r9.claims.some((c) => c.id.includes('521') && c.status !== 'unobserved'));
});
