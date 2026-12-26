import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { referenceText } from '../../harness/references.mjs';
import { initialPrompt, readHistory, verifyWindow } from './summarize.mjs';

test('independent neutral prompt replay separates P7 layout advice from P6 syntax', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'prompt-replay-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'vendor'));
  const previous = initialPrompt('P6', dir, null, 'C1');
  assert.equal(previous.docs['syntax.md'], referenceText('C1', 'v1'));
  assert(!Object.hasOwn(previous.docs, 'layout-brief.md'));
  const current = initialPrompt('P7', dir, null, 'C1');
  assert.equal(current.docs['syntax.md'], referenceText('C1', 'v2'));
  assert(current.messages[0].content.includes(current.docs['layout-brief.md']));
  assert(current.messages[0].content.endsWith(current.docs['syntax.md']));
  assert(current.messages[1].content.includes('layout-brief.md'));
  assert.throws(() => initialPrompt('P8', dir, null, 'C1'));
});

test('only identical responses at the same path and offset count, using the last copy', () => {
  const read = (turn, truncatedPairs, offset, feedback = 'same') => ({
    turn,
    truncatedPairs,
    action: { tool: 'read', path: 'guide.md', offset },
    feedback,
  });
  const turns = [
    read(1, 0),
    read(2, 0, 0),
    read(3, 1, 0),
    read(4, 3, 1),
    read(5, 3, 0),
    read(6, 5, 0, 'new'),
    read(7, 6, 0, 'Missing or binary file'),
    read(8, 7, 0, 'Missing or binary file'),
  ];
  assert.deepEqual(readHistory(turns), { repeated: 3, evicted: 1 });
});

test('P6 verifies the recorded UTF-8 window and permits an interrupted last request', () => {
  const messages = [
    { role: 'system', content: 'tools' },
    { role: 'user', content: 'story' },
  ];
  const turns = Array.from({ length: 9 }, (_, i) => ({
    turn: i + 1,
    model: 'scripted',
    inputTokens: 3,
    cachedTokens: 1,
    outputTokens: 2,
    usd: null,
    action: { tool: 'read', path: 'data' },
    dispatchedMs: 100 * i,
    feedback: '測'.repeat(5000),
    truncatedPairs: Math.max(0, i - 6),
  }));
  const run = { contextBytes: 98304, model: { id: 'scripted' }, turns };
  assert.equal(verifyWindow(messages, run), 2);
  assert.equal(messages.length, 2);
  assert.throws(() => verifyWindow(messages, { ...run, contextBytes: 27000 }));
  turns.push({ turn: 10, deadline: true });
  assert.equal(verifyWindow(messages, run), 2);
  for (const edit of [
    { truncatedPairs: 0 },
    { model: 'other' },
    { cachedTokens: 4 },
    { feedback: undefined },
    { dispatchedMs: undefined },
  ]) {
    const modified = globalThis.structuredClone(run);
    Object.assign(modified.turns[7], edit);
    assert.throws(() => verifyWindow(messages, modified));
  }
});
