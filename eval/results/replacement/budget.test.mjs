import assert from 'node:assert/strict';
import { test } from 'node:test';
import { replay } from './budget.mjs';

test('retained transcript sizes use the original cutoff and count evictions at the revised limit', () => {
  const prompt = {
    messages: [
      { role: 'system', content: 'tools' },
      { role: 'user', content: 'story' },
    ],
  };
  const pairs = Array.from({ length: 9 }, (_, i) => ({
    turn: i + 1,
    action: { tool: 'read', path: 'input.json' },
    feedback: '測'.repeat(5000),
    truncatedPairs: Math.max(0, i - 1),
  }));
  const run = { arm: 'C2', turns: pairs };
  const before = globalThis.structuredClone(prompt);
  const result = replay(prompt, run);
  assert(result.observedBytes < result.revisedBytes);
  assert.equal(result.revisedTruncations, 2);
  assert.deepEqual(prompt, before);
  pairs[5].truncatedPairs = 0;
  assert.throws(() => replay(prompt, run));
});
