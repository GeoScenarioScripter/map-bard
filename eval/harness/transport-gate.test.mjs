import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import process from 'node:process';
import { test } from 'node:test';
import { hash } from './inputs.mjs';
import { valuation } from './local-serving.mjs';
import { preflight } from './preflight-models.mjs';
import { resolveModel, decode } from './transport.mjs';
import { gate, pilotGate } from './transport-gate.mjs';

test('M5 checks the pinned shard index and every weight, without accepting single-file metadata', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'serving-'));
  const pin = resolveModel('M5');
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
  const fetch = async (url) =>
    globalThis.Response.json(
      url.endsWith('/version')
        ? { version: 'test' }
        : { data: [{ id, root: dir, max_model_len: 120000 }] },
    );
  const inspect = async (env) => (await preflight({ slot: 'M5', env, fetch })).reports[0];
  assert((await inspect({})).warnings.includes('sharded-serving-unverified'));
  const report = await inspect(env);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.local.shards, 2);
  assert(!JSON.stringify(report).includes(dir));
  writeFileSync(join(dir, files[0]), 'changed');
  assert((await inspect(env)).warnings.includes('attestation-failed'));
  assert.equal(
    decode('M5', {
      model: id,
      usage: { prompt_tokens: 1, completion_tokens: 1 },
      choices: [{ message: { content: '{}' } }],
    }).usd,
    null,
  );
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
  assert.equal((await gate('M3', { inspect })).usd, 0.00555);
  await assert.rejects(gate('M4', { inspect }), /Unverified/);
  const finish = { model, action: { tool: 'finish' }, usd: 1 };
  await assert.rejects(
    gate('M3', { inspect, infer: async () => ({ ...finish, httpsFallback: true }) }),
  );
  assert.equal(calls, 1);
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
