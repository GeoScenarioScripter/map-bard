import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

// This is an operator-supplied valuation, not a measured API charge.
export function valuation(ms, price) {
  assert(Number.isFinite(ms) && ms >= 0);
  const positive = (x) => Number.isFinite(x) && x > 0;
  if (price.basis === 'serverless') {
    assert(positive(price.usdPerSecond));
    return { basis: price.basis, usd: (ms / 1000) * price.usdPerSecond };
  }
  assert(price.basis === 'gpu-hour' && Number.isSafeInteger(price.gpus) && price.gpus > 0);
  assert([price.usdPerGpuHour, price.systemWatts, price.usdPerKwh].every(positive));
  const hours = ms / 3600000;
  const gpuHours = hours * price.gpus,
    kwh = (hours * price.systemWatts) / 1000;
  return {
    basis: price.basis,
    gpus: price.gpus,
    gpuHours,
    kwh,
    usd: gpuHours * price.usdPerGpuHour + kwh * price.usdPerKwh,
  };
}

// The operator pins the manifest and the model directory separately. Server strings
// never select files. Compare the local index to the entire pinned shard list.
export async function verifyShards(env, pin, model, version) {
  const file = env.MAPBARD_M5_MANIFEST;
  const dir = env.MAPBARD_M5_DIRECTORY;
  assert(isAbsolute(file) && isAbsolute(dir));
  const bytes = readFileSync(file);
  const digest = createHash('sha256').update(bytes).digest('hex');
  assert(digest === env.MAPBARD_M5_MANIFEST_SHA256);
  const spec = JSON.parse(bytes);
  assert(spec.model === pin.id && spec.revision === pin.revision);
  assert(typeof version === 'string' && version.length && spec.vllm === version);
  assert(typeof spec.precision === 'string' && spec.precision.trim());
  assert(
    Array.isArray(spec.gpus) &&
      spec.gpus.length >= 2 &&
      spec.gpus.every((g) => typeof g === 'string' && g.trim()),
  );
  assert(spec.tensorParallel === spec.gpus.length);
  assert(model.root === dir && model.id === pin.id + '@' + pin.revision);
  assert(
    Number.isSafeInteger(model.max_model_len) &&
      model.max_model_len >= spec.contextTokens &&
      spec.contextTokens >= 32768,
  );
  const root = realpathSync(dir);
  const checked = (name) => {
    const path = join(root, name);
    assert(realpathSync(path) === path);
    return path;
  };
  const index = readFileSync(checked('model.safetensors.index.json'));
  assert(createHash('sha256').update(index).digest('hex') === spec.indexSha256);
  const names = [...new Set(Object.values(JSON.parse(index).weight_map))].sort();
  assert(names.length >= 2);
  assert.deepEqual(names, Object.keys(spec.shards).sort());
  for (const name of names) {
    assert(/^[a-zA-Z0-9_-]+\.safetensors$/.test(name));
    const sha = createHash('sha256');
    for await (const part of createReadStream(checked(name))) sha.update(part);
    assert(sha.digest('hex') === spec.shards[name]);
  }
  return {
    manifestSha256: digest,
    shards: names.length,
    gpuCount: spec.gpus.length,
    contextTokens: model.max_model_len,
    buildInfoSha256: createHash('sha256').update(version).digest('hex'),
    digestMatches: true,
    servedPathMatches: true,
  };
}
