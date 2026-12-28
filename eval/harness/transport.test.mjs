import process from 'node:process';
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { PassThrough } from 'node:stream';
import { delegated, delegatedReply } from './delegated.mjs';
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
  const { transcriptBytes, ...backend } = resolveModel('P6');
  assert.deepEqual(backend, resolveModel('P5'));
  assert.equal(transcriptBytes, 98304);
  assert.deepEqual(windowMessages(long, transcriptBytes), { kept: long, truncatedPairs: 0 });
  assert.deepEqual(resolveModel('P7'), {
    ...resolveModel('P6'),
    release: '0.6.1',
    referenceVersion: 'v2',
  });
  for (const slot of ['P7', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6']) {
    const model = resolveModel(slot);
    assert.equal(model.transcriptBytes, 98304);
    assert.deepEqual(windowMessages(long, model.transcriptBytes), {
      kept: long,
      truncatedPairs: 0,
    });
  }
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
test('Bailian pins use only the Beijing endpoint with explicit slot consent, without silent substitution', async (t) => {
  const previous = { key: process.env.DASHSCOPE_API_KEY, slot: process.env.MAPBARD_PAID_SLOT };
  t.after(() => {
    for (const [k, v] of Object.entries({
      DASHSCOPE_API_KEY: previous.key,
      MAPBARD_PAID_SLOT: previous.slot,
    }))
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  });
  process.env.DASHSCOPE_API_KEY = 'dummy';
  process.env.MAPBARD_PAID_SLOT = 'P2';
  const fetch = t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(url, 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.headers.authorization, 'Bearer dummy');
    assert.equal(JSON.parse(opts.body).model, 'deepseek-v4.1-flash-1214');
    return {
      ok: false,
      status: 400,
      json: async () => ({ error: { code: 'Arrearage', message: 'do not log' } }),
    };
  });
  await assert.rejects(generate({ slot: 'P3', messages }), /paid calls disabled/);
  await assert.rejects(generate({ slot: 'P2', messages }), {
    message: 'Bailian HTTP 400 Arrearage',
  });
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(resolveModel('P3').id, 'deepseek-v4.1-flash-1017');
  assert.equal(resolveModel('P4').id, 'glm-5.4');
});
test('delegated timeout waits for child close before removing the working directory', async (t) => {
  const previous = process.env.MAPBARD_CODEX;
  process.env.MAPBARD_CODEX = process.execPath;
  t.after(() => {
    if (previous === undefined) delete process.env.MAPBARD_CODEX;
    else process.env.MAPBARD_CODEX = previous;
  });
  const controller = new globalThis.AbortController();
  const child = new EventEmitter();
  child.stdin = new PassThrough();
  let cwd;
  t.mock.method(childProcess, 'execFile', (_exe, _args, options, callback) => {
    cwd = options.cwd;
    options.signal.addEventListener('abort', () => callback(options.signal.reason));
    return child;
  });
  const reason = new globalThis.DOMException('deadline', 'TimeoutError');
  const pending = delegated({ ...resolveModel('P7'), cli: process.version }, [], controller.signal);
  const rejected = assert.rejects(pending, (error) => error === reason);
  controller.abort(reason);
  await new Promise((done) => globalThis.setImmediate(done));
  const retained = existsSync(cwd);
  child.emit('close');
  await rejected;
  assert(retained);
  assert(!existsSync(cwd));
});
test('CLI pilot accepts one final text reply, rejects unexpected tools and preserves unpriced usage', () => {
  const model = resolveModel('P5').id;
  const text = [
    {
      type: 'item.completed',
      item: { type: 'agent_message', text: '{"tool":"read","path":"guide.md"}' },
    },
    {
      type: 'turn.completed',
      usage: { input_tokens: 15, cached_input_tokens: 8, output_tokens: 7 },
    },
  ]
    .map((x) => JSON.stringify(x))
    .join('\n');
  const answer = decode('P5', delegatedReply(model, text));
  assert.deepEqual(decode('P7', delegatedReply(model, text)), answer);
  assert.equal(answer.usd, null);
  assert.equal(answer.cachedTokens, 8);
  assert.equal(answer.inputTokens, 15);
  assert.equal(answer.action.path, 'guide.md');
  const notice = 'Falling back from WebSockets to HTTPS transport. request timed out';
  const warning = (message) => JSON.stringify({ item: { type: 'error', message } }) + '\n';
  assert.deepEqual(decode('P7', delegatedReply(model, warning(notice) + text)), {
    ...answer,
    httpsFallback: true,
  });
  assert.throws(() => delegatedReply(model, warning(notice + ' extra') + text), /unexpected/);
  assert.throws(
    () => delegatedReply(model, warning(notice) + '{"type":"turn.failed"}'),
    /incomplete/,
  );
  assert.throws(
    () => decode('P7', delegatedReply(model, warning(notice) + text.replace('15', '-1'))),
    /usage/,
  );
  assert.throws(
    () => delegatedReply(model, '{"item":{"type":"command_execution"}}\n' + text),
    /unexpected delegated/,
  );
  assert.throws(() => delegatedReply(model, '{"type":"turn.failed"}'), /incomplete/);
});

test('degraded transport timeout with universal httpsFallback classifies as transport-fault', async () => {
  const { author } = await import('./author.mjs');
  const report = {
    slot: 'P7',
    model: resolveModel('P7'),
    turns: [],
    transforms: [],
    inputTokens: 0,
    outputTokens: 0,
    usd: null,
    status: 'running',
  };
  let calls = 0;
  await author({
    report,
    work: tmpdir(),
    arm: 'C1',
    docs: { 'guide.md': 'ok' },
    messages: [],
    root: tmpdir(),
    record: () => {},
    budgetMs: 60,
    infer: async ({ signal }) => {
      calls++;
      if (calls === 1) {
        await new Promise((r) => globalThis.setTimeout(r, 35));
        return {
          model: report.model.id,
          action: { tool: 'read', path: 'guide.md' },
          inputTokens: 10,
          outputTokens: 5,
          cachedTokens: 0,
          usd: null,
          httpsFallback: true,
        };
      }
      await new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
      );
    },
  });
  assert.equal(report.status, 'transport-fault');
  assert.equal(report.transportFallbackTurns, 1);
});
