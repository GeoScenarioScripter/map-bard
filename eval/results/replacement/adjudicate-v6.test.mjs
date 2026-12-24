import assert from 'node:assert/strict';
import test from 'node:test';
import { adjudicate, occurrences } from './adjudicate-v6.mjs';

const unbound = 'CLAIM_NUMBER_UNBOUND';
const error = 'CLAIM_NUMBER_CONTRADICTED';

// Synthetic repeated span, accurate unbound observation, missed contradiction
// and plain binding. The terminal copy drops one alert on a repeated span.
function fixture() {
  const project = 'private-project';
  const targets = ['first', 'second', 'terminal'];
  const attempt = (target) => ({
    project,
    target,
    snapshot: target,
    reached: true,
    resultSha256: 'private-result',
    lockSha256: 'private-lock',
    alerts: [],
  });
  const attempts = targets.map(attempt);
  const opportunities = [
    ['metadata', 'literal', [error, error, null]],
    ['observation', 'literal', [unbound]],
    ['miss', 'literal', [null]],
    ['edge', 'binding', [null]],
  ].map(([key, kind, codes]) => ({
    key,
    project,
    occurrences: codes.map((code, i) => {
      if (code) attempts[i].alerts.push({ opportunity: key });
      return {
        target: targets[i],
        snapshot: targets[i],
        kind,
        flags: code ? [code] : [],
        text: 'private-text',
      };
    }),
  }));
  const inventory = {
    slot: 'P6',
    matrixStatus: 'running',
    attempts,
    opportunities,
    totals: {
      attempts: 3,
      reached: 3,
      opportunities: { raw: 6, unique: 4 },
      alerts: { raw: 3, unique: 2 },
    },
  };
  const rows = occurrences(inventory);
  const groups = [
    ['metadata', 'identifier', 'none'],
    ['observation', 'measurement', 'unbound'],
    ['miss', 'measurement', 'contradiction'],
    ['edge', 'binding-edge', 'none'],
  ].map(([key, category, expected]) => ({
    ids: rows.filter((r) => r.key === key).map((r) => r.id),
    project,
    category,
    expected,
    evidence: 'private-evidence',
  }));
  return { inventory, batch: { protocol: 'pilot-v6', reviewer: 'private-reviewer', groups } };
}

test('reports both denominators, true warnings, missed claims and any-alert deduplication', () => {
  const { inventory, batch } = fixture();
  const report = adjudicate(inventory, [batch]);
  const { raw, unique } = report;
  assert.equal(report.matrixStatus, 'running');
  assert.deepEqual(raw.all, {
    opportunities: 6,
    positives: 2,
    negatives: 4,
    alerts: 3,
    fp: 2,
    tn: 2,
    tp: 1,
    fn: 1,
    wrongAlertType: 0,
    fpOverNegatives: 2 / 4,
    fpOverAlerts: 2 / 3,
  });
  assert.deepEqual(unique.all, {
    opportunities: 4,
    positives: 2,
    negatives: 2,
    alerts: 2,
    fp: 1,
    tn: 1,
    tp: 1,
    fn: 1,
    wrongAlertType: 0,
    fpOverNegatives: 1 / 2,
    fpOverAlerts: 1 / 2,
  });
  assert.equal(unique.literal.fpOverNegatives, 1);
  assert.equal(raw.bindingEdge.fpOverAlerts, null);
  assert.equal(raw.byAlert.unbound.correct, 1);
  assert.equal(raw.byAlert.contradiction.falsePositive, 2);
  assert.equal(unique.byCategory.identifier.fp, 1);
  assert.doesNotMatch(JSON.stringify(report), /private-|[0-9a-f]{64}/);
});

test('an alert on a positive can still be of the wrong type', () => {
  const { inventory, batch } = fixture();
  batch.groups[1].expected = 'contradiction';
  batch.groups[3].expected = 'contradiction';
  const { raw } = adjudicate(inventory, [batch]);
  assert.equal(raw.all.wrongAlertType, 1);
  assert.equal(raw.byAlert.unbound.correct, 0);
  assert.equal(raw.byAlert.unbound.wrongType, 1);
  assert.equal(raw.bindingEdge.fpOverNegatives, null);
});

test('requires explicit decisions including unflagged rows and binds them to reviewed evidence', () => {
  const { inventory, batch } = fixture();
  const invalid = (edit, pattern) => {
    const { batch: copy } = fixture();
    edit(copy.groups);
    assert.throws(() => adjudicate(inventory, [copy]), pattern);
  };
  invalid((g) => g.pop(), /missing or stale/);
  invalid((g) => g.push(g[0]), /duplicate/);
  invalid((g) => g[0].ids.push('foreign'), /extraneous/);
  invalid((g) => (g[0].expected = 'open'), /unresolved/);
  invalid((g) => (g[0].evidence = ''), /missing source/);
  invalid((g) => (g[0].project = 'other'), /wrong reviewed project/);
  invalid(
    (g) => g.push({ ...g[0], ids: [g[0].ids.pop()], expected: 'unbound' }),
    /conflicting source/,
  );
  inventory.attempts[0].lockSha256 = 'changed';
  assert.throws(() => adjudicate(inventory, [batch]), /missing or stale/);
});

test('cannot adjudicate ambiguous, truncated or missing checks', () => {
  const { inventory, batch } = fixture();
  const check = () => adjudicate(inventory, [batch]);
  inventory.attempts[0].truncated = true;
  assert.throws(check, /incomplete/);
  inventory.attempts[0].truncated = false;
  inventory.attempts[0].reason = 'missing-result';
  assert.throws(check, /incomplete/);
  delete inventory.attempts[0].reason;
  inventory.attempts[0].alerts[0].opportunity = null;
  assert.throws(check, /ambiguous/);
});
