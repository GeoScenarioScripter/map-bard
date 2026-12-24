// Retrospective source review only. The same environment as lint.mjs is required.
// node adjudicate-v6.mjs BASE PRIVATE_BATCH.json [MORE_PRIVATE_BATCHES.json ...]
// Keep evidence notes, paths, occurrence digests and raw values outside Git.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { external, hash, json } from '../../harness/inputs.mjs';
import { lintInventory } from './lint.mjs';

const codes = new Map([
  ['CLAIM_NUMBER_UNBOUND', 'unbound'],
  ['CLAIM_NUMBER_CONTRADICTED', 'contradiction'],
]);
const categories = [
  'binding-edge',
  'date',
  'citation-year',
  'identifier',
  'license',
  'confidence',
  'unit-base',
  'context',
  'measurement',
  'bounds',
  'threshold',
];

// Bind each decision to this particular occurrence, including the locked inputs,
// surrounding text and diagnostics. This works across successively completed
// periods without trusting mutable row positions or a provisional matrix hash.
export function occurrences(inventory) {
  assert.equal(inventory.slot, 'P6');
  const attempts = new Map();
  for (const a of inventory.attempts) {
    assert(!a.truncated && a.reason !== 'missing-result', 'incomplete diagnostic stream');
    assert(
      a.alerts.every((f) => f.opportunity),
      'ambiguous alert',
    );
    if (a.reached) attempts.set(a.project + '/' + a.target, a);
  }
  const rows = inventory.opportunities.flatMap(({ occurrences: contexts, ...item }) =>
    contexts.map((context) => {
      const a = attempts.get(item.project + '/' + context.target);
      assert(a && a.snapshot === context.snapshot && a.lockSha256 && a.resultSha256);
      assert(!context.ambiguous && context.flags.length <= 1, 'ambiguous occurrence');
      const observed = context.flags.length ? codes.get(context.flags[0]) : 'none';
      assert(observed, 'unknown diagnostic');
      const id = hash(JSON.stringify([item, context, a.resultSha256, a.lockSha256]));
      return { ...item, ...context, id, observed };
    }),
  );
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  assert.equal(rows.length, inventory.totals.opportunities.raw);
  assert.equal(rows.filter((r) => r.observed !== 'none').length, inventory.totals.alerts.raw);
  return rows;
}

// The reference label is whether the source and text warrant a number alert.
// An accurate but unbound measurement warrants a warning. A supported calendar
// label, identifier or rate base is a negative even when the lexer flagged it.
function counts(rows) {
  const count = (predicate) => rows.filter(predicate).length;
  const negatives = count((r) => r.expected === 'none');
  const alerts = count((r) => r.observed !== 'none');
  const fp = count((r) => r.expected === 'none' && r.observed !== 'none');
  const fn = count((r) => r.expected !== 'none' && r.observed === 'none');
  return {
    opportunities: rows.length,
    positives: rows.length - negatives,
    negatives,
    alerts,
    fp,
    tn: negatives - fp,
    tp: alerts - fp,
    fn,
    wrongAlertType: count(
      (r) => r.expected !== 'none' && r.observed !== 'none' && r.expected !== r.observed,
    ),
    fpOverNegatives: negatives ? fp / negatives : null,
    fpOverAlerts: alerts ? fp / alerts : null,
  };
}

function summarize(rows) {
  return {
    all: counts(rows),
    literal: counts(rows.filter((r) => r.kind === 'literal')),
    bindingEdge: counts(rows.filter((r) => r.kind === 'binding')),
    byAlert: Object.fromEntries(
      [...codes.values()].map((code) => {
        const emitted = rows.filter((r) => r.observed === code);
        return [
          code,
          {
            emitted: emitted.length,
            correct: emitted.filter((r) => r.expected === code).length,
            falsePositive: emitted.filter((r) => r.expected === 'none').length,
            wrongType: emitted.filter((r) => r.expected !== 'none' && r.expected !== code).length,
          },
        ];
      }),
    ),
    byCategory: Object.fromEntries(
      categories.flatMap((category) => {
        const { opportunities, fp, tn, tp, fn } = counts(
          rows.filter((r) => r.category === category),
        );
        return opportunities ? [[category, { opportunities, fp, tn, tp, fn }]] : [];
      }),
    ),
  };
}

export function adjudicate(inventory, batches) {
  const rows = occurrences(inventory);
  const decisions = new Map();
  for (const batch of batches) {
    assert(batch.protocol === 'pilot-v6' && batch.reviewer?.trim(), 'invalid review');
    for (const { ids, project, expected, category, evidence } of batch.groups) {
      assert(['none', ...codes.values()].includes(expected), 'unresolved expectation');
      assert(
        categories.includes(category) && evidence?.trim() && ids.length,
        'missing source review',
      );
      for (const id of ids) {
        assert(!decisions.has(id), 'duplicate decision');
        decisions.set(id, { project, expected, category });
      }
    }
  }
  const unique = new Map();
  for (const row of rows) {
    const decision = decisions.get(row.id);
    assert(decision, 'missing or stale decision');
    assert.equal(row.project, decision.project, 'wrong reviewed project');
    Object.assign(row, decision);
    assert.equal(row.kind === 'binding', row.category === 'binding-edge', 'wrong opportunity kind');
    const prev = unique.get(row.key);
    if (prev) {
      // Avoid silently choosing a verdict for two incompatible readings of one key.
      assert(
        prev.category === row.category && prev.expected === row.expected,
        'conflicting source labels',
      );
      if (prev.observed !== 'none' && row.observed !== 'none')
        assert.equal(prev.observed, row.observed, 'conflicting alert types');
    }
    // A later repair cannot erase a previous alert for this exact span.
    if (!prev || row.observed !== 'none') unique.set(row.key, row);
  }
  assert.equal(decisions.size, rows.length, 'extraneous decisions');
  assert.equal(unique.size, inventory.totals.opportunities.unique);
  assert.equal(
    [...unique.values()].filter((r) => r.observed !== 'none').length,
    inventory.totals.alerts.unique,
  );
  return {
    protocol: 'pilot-v6',
    matrixStatus: inventory.matrixStatus,
    attempts: inventory.totals.attempts,
    reached: inventory.totals.reached,
    raw: summarize(rows),
    unique: summarize([...unique.values()]),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [base, ...files] = process.argv.slice(2);
  const inventory = lintInventory(base);
  const report = adjudicate(
    inventory,
    files.map((file) => json(external(file))),
  );
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
}
