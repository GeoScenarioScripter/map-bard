import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { author } from './author.mjs';
import { plan } from './run-ablation.mjs';

async function deadline(infer) {
  const work = mkdtempSync(join(tmpdir(), 'deadline-'));
  const report = {
    ...plan('pilot', 'P2', 'T4', 'C1', '1'),
    turns: [],
    status: 'running',
    inputTokens: 0,
    outputTokens: 0,
  };
  await author({ report, work, arm: 'C1', messages: [], record: () => {}, infer, budgetMs: 40 });
  assert.deepEqual(readdirSync(work), []);
  assert.equal(report.status, 'time-limit');
  assert.equal(Date.parse(report.cutoffAt) - Date.parse(report.startedAt), 40);
  assert.equal(report.turns.length, 1);
  assert.equal(report.turns[0].deadline, true);
  assert.equal(report.turns[0].dispatchedMs, undefined);
  assert.equal(report.usd, null);
  return report;
}

test('late cancellation records actual time without inventing usage', async () => {
  const r = await deadline(async ({ signal }) => {
    try {
      await delay(5000, undefined, { signal });
    } catch (error) {
      await delay(35);
      throw error;
    }
  });
  assert.equal(r.metered, false);
  assert(r.overrunMs >= 25);
  assert.equal(r.authorMs, 40 + r.overrunMs);
  assert.equal(r.turns[0].inputTokens, undefined);
});
test('late response with usage is metered but never dispatched', async () => {
  const r = await deadline(async ({ slot }) => {
    await delay(75);
    return {
      model: plan('pilot', slot, 'T4', 'C1', '1').model.id,
      action: { tool: 'write', path: 'index.html', content: 'late' },
      inputTokens: 9,
      outputTokens: 4,
      usd: null,
    };
  });
  assert(r.metered);
  assert.equal(r.inputTokens, 9);
  assert.equal(r.outputTokens, 4);
});
