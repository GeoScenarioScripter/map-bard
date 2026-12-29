// Never stage a task, read author inputs or dispatch a matrix from this command.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { preflight } from './preflight-models.mjs';
import { generate, resolveModel, smoke } from './transport.mjs';

export async function gate(slot, { inspect = preflight, infer = smoke } = {}) {
  const {
    reports: [metadata],
  } = await inspect({ slot });
  assert(
    metadata.slot === slot && metadata.matched === true && !metadata.warnings.length,
    'Unverified slot',
  );
  const start = Date.now();
  const result = await infer(slot, globalThis.AbortSignal.timeout(30000));
  const elapsedMs = Date.now() - start;
  assert.deepEqual(result.action, { tool: 'finish' });
  assert(result.model === metadata.requestedId && elapsedMs <= 30000 && !result.httpsFallback);
  assert(result.finishReason === 'stop', 'Incomplete smoke response');
  assert(
    Number.isSafeInteger(result.inputTokens) &&
      result.inputTokens > 0 &&
      Number.isSafeInteger(result.outputTokens) &&
      result.outputTokens > 0 &&
      result.outputTokens <= 16384,
    'Invalid smoke usage',
  );
  assert(Number.isFinite(result.usd) && result.usd >= 0, 'Missing valuation');
  if (result.compute?.basis === 'gpu-hour' && metadata.local?.gpuCount !== undefined)
    assert(result.compute.gpus === metadata.local.gpuCount, 'GPU count mismatch');
  const { inputTokens, outputTokens, cachedTokens, usd, compute } = result;
  return { slot, metadata, elapsedMs, inputTokens, outputTokens, cachedTokens, usd, compute };
}

// Use the last pilot transport without touching its project, quota log or matrix.
// This candidate check cannot qualify a future cohort or stand in for any M slot.
export async function pilotGate({ infer = generate, limitMs = 30000, abortMs = 250 } = {}) {
  const slot = 'P7';
  const messages = [
    { role: 'system', content: 'Return only one JSON object.' },
    { role: 'user', content: 'Reply exactly {"tool":"finish"}.' },
  ];
  const samples = [];
  for (let i = 0; i < 3; i++) {
    const start = Date.now();
    const result = await infer({ slot, messages, signal: globalThis.AbortSignal.timeout(limitMs) });
    const elapsedMs = Date.now() - start;
    assert.equal(result.model, resolveModel(slot).id);
    assert.deepEqual(result.action, { tool: 'finish' });
    assert(!result.httpsFallback && elapsedMs <= limitMs, 'Degraded pilot transport');
    samples.push({ elapsedMs, inputTokens: result.inputTokens, outputTokens: result.outputTokens });
  }
  const start = Date.now();
  const signal = globalThis.AbortSignal.timeout(abortMs);
  await assert.rejects(
    infer({ slot, messages, signal }),
    (error) => signal.aborted && error === signal.reason,
  );
  const cancelMs = Date.now() - start;
  assert(cancelMs <= abortMs + 5000, 'Slow cancellation');
  return { slot, samples, cancelMs };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const slot = process.argv[2];
  assert(
    /^(M(?:[1-9]|10)|P7)$/.test(slot) && process.env.MAPBARD_SMOKE_SLOT === slot,
    'Select an authorized smoke slot',
  );
  try {
    process.stdout.write(
      JSON.stringify(slot === 'P7' ? await pilotGate() : await gate(slot)) + '\n',
    );
  } catch {
    process.stderr.write(
      'Task-free smoke failed. Check pin, access, serving, metering and latency.\n',
    );
    process.exitCode = 1;
  }
}
