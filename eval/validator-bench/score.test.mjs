import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { score, table } from './score.mjs';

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
