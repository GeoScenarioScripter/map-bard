import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { trialInputs, usage } from './capacity-trial.mjs';
import { windowMessages } from './window.mjs';

test('capacity probe stages only two unrelated data files, never their authored solution', () => {
  const before = trialInputs(join(mkdtempSync(join(tmpdir(), 'trial-')), 'project'));
  assert.deepEqual(Object.keys(before), [
    'intent.md',
    'quality-brief.md',
    'raw/first.geojson',
    'raw/second.geojson',
  ]);
});
test('incomplete author turns retain partial usage and no assumed charges', () => {
  assert.deepEqual(
    usage([
      { inputTokens: 32, cachedTokens: 11, outputTokens: 8, truncatedPairs: 1 },
      { deadline: true },
    ]),
    {
      attempts: 2,
      unmetered: 1,
      reportedInput: 32,
      cachedInput: 11,
      uncachedInput: 21,
      reportedOutput: 8,
      truncatedRequests: 1,
      usd: null,
    },
  );
});
test('the longer trial retains complete UTF-8 pairs that exceed the original window', () => {
  const messages = ['system', 'user', 'assistant', 'user'].map((role) => ({
    role,
    content: role === 'assistant' ? '測'.repeat(15000) : 'ok',
  }));
  assert.equal(windowMessages(messages).truncatedPairs, 1);
  assert.equal(windowMessages(messages, 98304).truncatedPairs, 0);
});
