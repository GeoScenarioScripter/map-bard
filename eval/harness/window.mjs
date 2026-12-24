import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';

// Keep the instructions and task, then the latest complete action/result pairs.
// Apply the same conservative UTF-8 budget across tokenizers.
export function windowMessages(messages, limit = 27000) {
  assert(messages[0]?.role === 'system' && messages[1]?.role === 'user');
  const kept = messages.slice();
  const size = () => kept.reduce((sum, m) => sum + Buffer.byteLength(m.content) + 64, 0);
  while (size() > limit && kept.length >= 4) kept.splice(2, 2);
  assert(size() <= limit, 'initial prompt exceeds context budget');
  return { kept, truncatedPairs: (messages.length - kept.length) / 2 };
}
