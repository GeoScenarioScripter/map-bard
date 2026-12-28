import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { score, table } from './score.mjs';
import { boundaries } from './metadata.mjs';
import { coupled, seeds } from './specimens.mjs';

test('one vote per code and specimen, including collateral codes, misses and clean warnings', () => {
  const a = { code: 'A' },
    b = { code: 'B' };
  const measured = score(
    [
      { code: 'A', clean: [b, b], mutant: [a, a, b] },
      { code: 'B', clean: [], mutant: [] },
    ],
    ['A', 'B', 'C'],
  );
  assert.equal(measured.cleanFpr, 0.5);
  assert.equal(measured.recall, 0.5);
  assert.equal(measured.precision, 1 / 3);
  assert.equal(measured.f1, 2 / 5);
  assert.equal(measured.rows[2].recall, null);
  assert.match(table(measured), /C \| 0 \| 0 \| 0 \| —/);
});
test('frozen observations preserve first-pass expectations, raw detections and invalid diagnostics', () => {
  const report = JSON.parse(readFileSync(new URL('./observations.json', import.meta.url)));
  const codes = [...new Set(report.cases.map((p) => p.code).filter(Boolean))];
  assert.equal(codes.length, 44);
  const observed = score(report.cases, codes);
  assert.equal(observed.pairs, 120);
  const first = score(
    report.cases.filter((p) => !['visual', 'golden'].includes(p.kind)),
    codes,
    'original',
  );
  const valid = score(
    report.cases.map((p) => ({
      ...p,
      mutant: p.mutant.filter((d) => !Object.hasOwn(d.ids, 'observationLabel')),
    })),
    codes,
  );
  for (const [key, result] of [
    ['originalStatic', first],
    ['summary', observed],
    ['schemaValid', valid],
  ]) {
    for (const [metric, value] of Object.entries(report[key]))
      assert.equal(result[metric], value, key + ' ' + metric);
  }
  assert.equal(report.malformed.length, 3);
  assert.equal(Object.values(report.ci).flat().length, 5);
});

const report = JSON.parse(readFileSync(new URL('./0.6.2/observations.json', import.meta.url)));
const codes = [...new Set(report.cases.map((p) => p.code).filter(Boolean))];
const current = report.cases.filter((p) => p.formatVersion === '0.3.0');
const interactions = report.interactions.cases;
const all = [...report.cases, ...interactions];

test('0.6.2 covers all diagnostic codes at least twice on 0.3.0 controls', () => {
  assert.equal(report.mapbard, '0.6.2');
  assert.equal(codes.length, 44);
  assert.deepEqual(report.malformed, []);
  assert.deepEqual(report.schemaValid, report.summary);
  assert.equal(new Set(all.map((p) => p.id)).size, all.length);
  assert.equal(report.schemaValid.fp, 0);
  assert.equal(report.schemaValid.fn, 0);
  assert.equal(report.schemaValid.cleanFpr, 0);
  assert(report.schemaValidV3.tp >= 120);
  for (const row of score(current, codes).rows) assert(row.tp >= 2, row.code);
  for (const { id, code } of [...seeds, ...boundaries]) {
    const sample = all.find((p) => p.id === id);
    assert(sample, id);
    assert.equal(sample.code, code, id);
  }
  assert.equal(Object.keys(report.ci).length, 9);
  assert.equal(Object.values(report.ci).flat().length, 5);
});

test('all five collateral findings remain visible in the separate and pooled scores', () => {
  assert.equal(interactions.length, 5);
  for (const p of interactions) {
    assert.deepEqual(p.clean, []);
    assert.deepEqual(new Set(p.mutant.map((d) => d.code)), new Set([p.code, coupled.get(p.id)]));
  }
  assert.equal(report.combined.fp, 5);
  for (const [metrics, cases] of [
    [report.schemaValid, report.cases],
    [report.schemaValidV3, current],
    [report.interactions.schemaValid, interactions],
    [report.combined, all],
  ]) {
    const result = score(cases, codes);
    for (const [metric, value] of Object.entries(metrics))
      assert.equal(result[metric], value, metric);
  }
});

test('metadata edits trigger the expected finding on the edited field only', () => {
  assert.equal(boundaries.length, 25);
  for (const { id, code } of boundaries) {
    const p = current.find((p) => p.id === id);
    assert.deepEqual(p.clean, []);
    assert(p.mutant.length, id);
    for (const d of p.mutant) {
      assert.equal(d.code, code, id);
      assert.deepEqual(d.path, ['scenes', 0, 'title']);
      assert.equal(d.severity, code === 'CLAIM_NUMBER_UNBOUND' ? 'warning' : 'error');
    }
  }
});
