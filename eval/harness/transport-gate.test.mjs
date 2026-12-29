import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import process from 'node:process';
import { test } from 'node:test';
import { hash } from './inputs.mjs';
import { valuation, verifyShards } from './local-serving.mjs';
import { resolveModel } from './transport.mjs';
import { gate, pilotGate } from './transport-gate.mjs';
import { smoke } from './transport.mjs';

test('verifyShards checks the pinned shard index and every weight, rejecting tampered files', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'serving-'));
  const pin = { id: 'org/example-model', revision: 'abc123' };
  const id = pin.id + '@' + pin.revision;
  const files = ['a.safetensors', 'b.safetensors'];
  const index = JSON.stringify({ weight_map: { a: files[0], b: files[1] } });
  writeFileSync(join(dir, 'model.safetensors.index.json'), index);
  for (const name of files) writeFileSync(join(dir, name), name);
  const spec = JSON.stringify({
    model: pin.id,
    revision: pin.revision,
    vllm: 'test',
    precision: 'test',
    contextTokens: 120000,
    tensorParallel: 2,
    gpus: ['one', 'two'],
    indexSha256: hash(index),
    shards: Object.fromEntries(files.map((f) => [f, hash(f)])),
  });
  const env = {
    MAPBARD_M5_DIRECTORY: dir,
    MAPBARD_M5_MANIFEST: join(dir, 'manifest.json'),
    MAPBARD_M5_MANIFEST_SHA256: hash(spec),
  };
  writeFileSync(env.MAPBARD_M5_MANIFEST, spec);
  const model = { id, root: dir, max_model_len: 120000 };
  const report = await verifyShards(env, pin, model, 'test');
  assert.equal(report.shards, 2);
  assert.equal(report.gpuCount, 2);
  assert(!JSON.stringify(report).includes(dir));
  writeFileSync(join(dir, files[0]), 'changed');
  await assert.rejects(verifyShards(env, pin, model, 'test'));
});

test('compute estimates keep energy separate and reject unspecified rates', () => {
  const price = { basis: 'gpu-hour', gpus: 4, usdPerGpuHour: 2, systemWatts: 2000, usdPerKwh: 0.1 };
  assert.deepEqual(valuation(1800000, price), {
    basis: 'gpu-hour',
    gpus: 4,
    gpuHours: 2,
    kwh: 1,
    usd: 4.1,
  });
  assert.equal(valuation(1500, { basis: 'serverless', usdPerSecond: 0.5 }).usd, 0.75);
  assert.throws(() => valuation(10, {}));
});

test('one-turn smoke is task-free, respects slot locks, accounts for cached tokens and rejects fallback', async (t) => {
  const env = { MAPBARD_SMOKE_SLOT: 'M3', MAPBARD_PAID_SLOT: 'M3', OPENAI_API_KEY: 'test' };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
    process.env[key] = value;
  }
  const model = resolveModel('M3').id;
  const inspect = async () => ({
    reports: [{ slot: 'M3', matched: true, warnings: [], requestedId: model }],
  });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls++;
    assert.equal(url, 'https://api.openai.com/v1/chat/completions');
    const body = JSON.parse(options.body);
    assert.equal(body.max_completion_tokens, 16384);
    assert.equal(body.messages.length, 2);
    assert.equal(body.messages[1].content, 'Reply exactly {"tool":"finish"}.');
    assert.equal(body.store, false);
    return globalThis.Response.json({
      model,
      usage: {
        prompt_tokens: 1200,
        prompt_tokens_details: { cached_tokens: 200 },
        completion_tokens: 200,
      },
      choices: [{ message: { content: '{"tool":"finish"}' }, finish_reason: 'stop' }],
    });
  });
  assert.equal((await gate('M3', { inspect })).usd, 0.01608);
  await assert.rejects(gate('M4', { inspect }), /Unverified/);
  const finish = { model, action: { tool: 'finish' }, usd: 1 };
  await assert.rejects(
    gate('M3', { inspect, infer: async () => ({ ...finish, httpsFallback: true }) }),
  );
  assert.equal(calls, 1);
});

test('one-turn smoke routes Gemini, GLM, Qwen and DeepSeek with max_tokens and Bearer auth', async (t) => {
  const cases = [
    [
      'M1',
      'GEMINI_API_KEY',
      'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      0.00602,
    ],
    ['M5', 'ZAI_API_KEY', 'https://api.z.ai/api/paas/v4/chat/completions', 0.001866],
    [
      'M7',
      'DASHSCOPE_INTL_API_KEY',
      'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions',
      0.0019575,
    ],
    ['M10', 'DEEPSEEK_API_KEY', 'https://api.deepseek.com/chat/completions', 0.0004206],
  ];
  for (const [slot, envVar, expectedUrl, expectedUsd] of cases) {
    const vars = { MAPBARD_SMOKE_SLOT: slot, MAPBARD_PAID_SLOT: slot, [envVar]: 'key-' + slot };
    const prev = {};
    for (const [k, v] of Object.entries(vars)) {
      prev[k] = process.env[k];
      process.env[k] = v;
    }
    const model = resolveModel(slot).id;
    const inspect = async () => ({
      reports: [{ slot, matched: true, warnings: [], requestedId: model }],
    });
    const mock = t.mock.method(globalThis, 'fetch', async (url, options) => {
      assert.equal(url, expectedUrl);
      assert.equal(options.headers.authorization, 'Bearer key-' + slot);
      const body = JSON.parse(options.body);
      assert.equal(body.max_tokens, 16384);
      assert.equal(body.model, model);
      return globalThis.Response.json({
        model,
        usage:
          slot === 'M10'
            ? { prompt_tokens: 1100, prompt_cache_hit_tokens: 100, completion_tokens: 100 }
            : {
                prompt_tokens: 1100,
                prompt_tokens_details: { cached_tokens: 100 },
                completion_tokens: 100,
              },
        choices: [{ message: { content: '{"tool":"finish"}' }, finish_reason: 'stop' }],
      });
    });
    try {
      const result = await gate(slot, { inspect });
      assert.equal(Number(result.usd.toFixed(7)), expectedUsd);
      assert.equal(mock.mock.callCount(), 1);
    } finally {
      mock.mock.restore();
      for (const [k, v] of Object.entries(prev)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  }
});

test('unpriced slots fail before dispatch, including direct smoke requests', async (t) => {
  const previous = process.env.MAPBARD_SMOKE_SLOT;
  process.env.MAPBARD_SMOKE_SLOT = 'M8';
  t.after(() => {
    if (previous === undefined) delete process.env.MAPBARD_SMOKE_SLOT;
    else process.env.MAPBARD_SMOKE_SLOT = previous;
  });
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected request'));
  await assert.rejects(smoke('M8'), /Unverified pricing/);
  assert.equal(fetch.mock.callCount(), 0);
});

test('a truncated response or missing metering cannot qualify a slot', async () => {
  const slot = 'M1';
  const model = resolveModel(slot).id;
  const inspect = async () => ({
    reports: [{ slot, matched: true, warnings: [], requestedId: model }],
  });
  const reply = {
    model,
    action: { tool: 'finish' },
    inputTokens: 20,
    outputTokens: 3,
    finishReason: 'stop',
    usd: 0.001,
  };
  for (const invalid of [
    { finishReason: 'length' },
    { inputTokens: 0 },
    { outputTokens: 16385 },
    { usd: null },
  ]) {
    await assert.rejects(gate(slot, { inspect, infer: async () => ({ ...reply, ...invalid }) }));
  }
});

test('task-free candidate requires timely replies and a cancelled final request', async () => {
  const result = { model: resolveModel('P7').id, action: { tool: 'finish' } };
  let calls = 0;
  const infer = async ({ signal }) => {
    if (++calls <= 3) return result;
    await new Promise((_, reject) => {
      const timer = globalThis.setTimeout(() => reject(Error('missed abort')), 1000);
      signal.addEventListener(
        'abort',
        () => {
          globalThis.clearTimeout(timer);
          reject(signal.reason);
        },
        { once: true },
      );
    });
  };
  const report = await pilotGate({ infer, abortMs: 5 });
  assert.equal(report.samples.length, 3);
  assert.equal(calls, 4);
  await assert.rejects(
    pilotGate({ infer: async () => ({ ...result, httpsFallback: true }) }),
    /Degraded/,
  );
  await assert.rejects(
    pilotGate({ infer: async () => result, abortMs: 5 }),
    /Missing expected rejection/,
  );
});
