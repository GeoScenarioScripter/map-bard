import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveModel, windowMessages, decode, generate } from './transport.mjs';

const messages = [
  { role: 'system', content: 'tools' },
  { role: 'user', content: 'story' },
];
test('pin balanced pairs and distinct local pilot', () => {
  assert.throws(() => resolveModel('constructor'));
  assert.equal(resolveModel('P1').tier, 'pilot');
  for (const n of [1, 3, 5]) {
    const { series, tier } = resolveModel('M' + n);
    const other = resolveModel('M' + (n + 1));
    assert.equal(series, other.series);
    assert.equal(tier, 'Flagship');
    assert.equal(other.tier, 'Efficient');
  }
});
test('discard complete old pairs only and preserve UTF-8 instructions', () => {
  const long = [
    ...messages,
    { role: 'assistant', content: '測'.repeat(10000) },
    messages[1],
    { role: 'assistant', content: 'last' },
    messages[1],
  ];
  assert.deepEqual(windowMessages(long), {
    kept: [...messages, ...long.slice(-2)],
    truncatedPairs: 1,
  });
  assert.equal(long.length, 6);
});
test('meter cached GPT usage, fail on wrong snapshot or missing usage', () => {
  const record = {
    model: resolveModel('M3').id,
    usage: {
      prompt_tokens: 1200,
      prompt_tokens_details: { cached_tokens: 200 },
      completion_tokens: 200,
    },
    choices: [{ message: { content: '{"tool":"check"}' }, finish_reason: 'stop' }],
  };
  assert.equal(decode('M3', record).usd, 0.00555);
  assert.throws(() => decode('M4', record));
  assert.throws(() => decode('M3', { ...record, usage: {} }));
});
test('meter Claude cache separately, preserve malformed replies as spent turns', () => {
  const result = decode('M1', {
    model: resolveModel('M1').id,
    usage: { input_tokens: 1000, cache_read_input_tokens: 100, output_tokens: 100 },
    content: [{ type: 'text', text: 'oops' }],
    stop_reason: 'end_turn',
  });
  assert.equal(result.inputTokens, 1100);
  assert.equal(result.usd, 0.00602);
  assert.deepEqual(result.action, { tool: 'invalid', content: 'oops' });
});
test('pilot model response must carry revision', () => {
  const pin = resolveModel('P1');
  const r = {
    model: pin.id + '@' + pin.revision,
    usage: { prompt_tokens: 25, completion_tokens: 5 },
    choices: [{ message: { content: '{"tool":"finish"}' }, finish_reason: 'stop' }],
  };
  assert.equal(decode('P1', r).usd, 0);
  assert.throws(() => decode('P1', { ...r, model: pin.id }));
});
test('no implicit transport to unapproved providers', async () => {
  await assert.rejects(generate({ slot: 'unexpected', messages }), /unknown model/);
});
