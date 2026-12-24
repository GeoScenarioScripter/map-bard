import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readHistory } from './summarize.mjs';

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
