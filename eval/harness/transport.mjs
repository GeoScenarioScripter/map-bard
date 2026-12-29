import { readFileSync, createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import process from 'node:process';
import { valuation } from './local-serving.mjs';
import { completePricing } from './pricing.mjs';
import { windowMessages } from './window.mjs';
import { request } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { URL } from 'node:url';
import { delegated } from './delegated.mjs';

const slots = JSON.parse(readFileSync(new URL('./models.json', import.meta.url), 'utf8'));
export function resolveModel(slot) {
  assert(Object.hasOwn(slots, slot), 'unknown model slot');
  return globalThis.structuredClone(slots[slot]);
}

export { windowMessages };

const localUrl = () => process.env.MAPBARD_LOCAL_URL || 'http://127.0.0.1:18931';
const MAX_OUTPUT_TOKENS = 16384;
const MAX_INPUT_TOKENS = 150000;
const RETRYABLE_HTTP = new Set([429, 502, 503, 529]);
const schema = {
  type: 'object',
  properties: {
    tool: { type: 'string', enum: ['read', 'write', 'transform', 'check', 'explain', 'finish'] },
    path: { type: 'string' },
    content: { type: 'string' },
    offset: { type: 'integer' },
  },
  required: ['tool'],
  additionalProperties: false,
};

async function verifyPilot(pin, signal) {
  const props = await (
    await globalThis.fetch(localUrl() + '/props', { signal, redirect: 'error' })
  ).json();
  assert.equal(props.model_path, process.env.MAPBARD_PILOT_FILE, 'unexpected served model');
  assert.match(props.build_info, /^b13681\b/);
  const hash = createHash('sha256');
  for await (const bytes of createReadStream(props.model_path, { signal })) hash.update(bytes);
  assert.equal(hash.digest('hex'), pin.sha256);
}

function count(n) {
  assert(Number.isSafeInteger(n) && n >= 0, 'invalid usage telemetry');
  return n;
}

const CLOUD_PROVIDERS = {
  gemini: [
    'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    'GEMINI_API_KEY',
  ],
  openai: ['https://api.openai.com/v1/chat/completions', 'OPENAI_API_KEY'],
  zai: ['https://api.z.ai/api/paas/v4/chat/completions', 'ZAI_API_KEY'],
  dashscope: [
    'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions',
    'DASHSCOPE_INTL_API_KEY',
  ],
  deepseek: ['https://api.deepseek.com/chat/completions', 'DEEPSEEK_API_KEY'],
};

export function decode(slot, response) {
  const pin = resolveModel(slot);
  const model = pin.revision ? pin.id + '@' + pin.revision : pin.id;
  const returned =
    pin.provider === 'gemini' && typeof response.model === 'string'
      ? response.model.replace(/^models\//, '')
      : response.model;
  assert(returned === model, 'incorrect model in provider reply');
  const usage = response.usage;
  const cloud = Object.hasOwn(CLOUD_PROVIDERS, pin.provider);
  const details = usage.prompt_tokens_details;
  const hits = usage.prompt_cache_hit_tokens ?? details?.cached_tokens;
  const cachedTokens = cloud && hits == null ? null : count(hits ?? 0);
  const inputTokens = count(usage.prompt_tokens);
  assert(cachedTokens === null || cachedTokens <= inputTokens);
  if (usage.prompt_cache_hit_tokens != null && details?.cached_tokens != null)
    assert(details.cached_tokens === cachedTokens, 'conflicting cache counts');
  if (usage.prompt_cache_miss_tokens != null && cachedTokens !== null)
    assert(
      count(usage.prompt_cache_miss_tokens) + cachedTokens === inputTokens,
      'invalid cache total',
    );
  assert(
    !usage.cache_creation_input_tokens &&
      !details?.cache_write_tokens &&
      !details?.cache_creation_tokens,
    'cache writes not priced',
  );
  const outputTokens = count(usage.completion_tokens);
  const [regular, cached, out] = pin.usdPerMillion ?? [0, 0, 0];
  // Standard public API list price. Local billing excludes hardware and energy.
  assert(inputTokens <= MAX_INPUT_TOKENS, 'input token count exceeds safety cap');
  const usd =
    ['bailian', 'codex', 'local'].includes(pin.provider) ||
    cachedTokens === null ||
    (cloud && !completePricing(pin))
      ? null
      : ((inputTokens - cachedTokens) * regular + cachedTokens * cached + outputTokens * out) / 1e6;
  const content = response.choices[0].message.content;
  const finishReason = response.choices[0].finish_reason;
  let action;
  try {
    action = JSON.parse(content);
  } catch {
    /* invalid action consumes one turn */
  }
  if (!action || typeof action.tool !== 'string') action = { tool: 'invalid', content };
  return {
    action,
    model: pin.id,
    inputTokens,
    outputTokens,
    cachedTokens,
    usd,
    finishReason,
    ...(pin.provider === 'codex' && response.httpsFallback && { httpsFallback: true }),
  };
}

// Slow CPU inference can exceed fetch's response-header timeout. Keep the
// author's wall-clock deadline across prompt ingestion and generation.
async function localRequest(endpoint, headers, body, signal) {
  const response = await new Promise((resolve, reject) => {
    const req = request(endpoint, { method: 'POST', headers, signal }, resolve);
    req.on('error', reject);
    req.end(JSON.stringify(body));
  });
  assert.equal(response.statusCode, 200, 'local model HTTP ' + response.statusCode);
  response.setEncoding('utf8');
  let data = '';
  for await (const part of response) {
    data += part;
    assert(data.length <= 4 * 1024 * 1024, 'unexpected reply size');
  }
  return JSON.parse(data);
}

let verified;
export function generate(request) {
  return send(request, false);
}

// Fixed, task-free one-turn request. It cannot accept author messages or tools.
export function smoke(slot, signal) {
  assert(/^M(?:[1-9]|10)$/.test(slot) && process.env.MAPBARD_SMOKE_SLOT === slot, 'Smoke disabled');
  return send(
    {
      slot,
      signal,
      messages: [
        { role: 'system', content: 'Return only one JSON object, no Markdown.' },
        { role: 'user', content: 'Reply exactly {"tool":"finish"}.' },
      ],
    },
    true,
  );
}

async function send({ slot, messages, signal }, smoking) {
  const pin = resolveModel(slot);
  assert(!pin.blocked, 'Blocked model pin');
  const { kept, truncatedPairs } = windowMessages(messages, pin.transcriptBytes);
  const model = pin.revision ? pin.id + '@' + pin.revision : pin.id;
  const headers = { 'content-type': 'application/json' };
  const local = localUrl();
  let endpoint = local + '/v1/chat/completions';
  let body = { model, messages: kept, max_tokens: MAX_OUTPUT_TOKENS };
  if (pin.provider === 'codex') {
    assert.equal(process.env.MAPBARD_DELEGATED_SLOT, slot, 'delegated pilot disabled');
    return { ...decode(slot, await delegated(pin, kept, signal)), truncatedPairs };
  } else if (pin.provider === 'bailian') {
    assert.equal(process.env.MAPBARD_PAID_SLOT, slot, 'paid calls disabled');
    assert(process.env.DASHSCOPE_API_KEY, 'missing Bailian credential');
    headers.authorization = 'Bearer ' + process.env.DASHSCOPE_API_KEY;
    endpoint = 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions';
    body.temperature = 0;
    body.enable_thinking = false;
    body.response_format = { type: 'json_object' };
  } else if (pin.provider === 'pilot') {
    verified ??= verifyPilot(pin, signal);
    await verified;
    body.temperature = 0;
    body.response_format = {
      type: 'json_schema',
      json_schema: { name: 'action', strict: true, schema },
    };
  } else {
    if (!smoking)
      assert.equal(
        process.env.MAPBARD_PROTOCOL,
        'eval-protocol-v1',
        'confirmatory transport locked',
      );
    if (Object.hasOwn(CLOUD_PROVIDERS, pin.provider)) {
      assert(completePricing(pin), 'Unverified pricing');
      assert.equal(process.env.MAPBARD_PAID_SLOT, slot, 'paid calls disabled');
      const [url, envVar] = CLOUD_PROVIDERS[pin.provider];
      assert(process.env[envVar], 'missing credential ' + envVar);
      headers.authorization = 'Bearer ' + process.env[envVar];
      endpoint = url;
      body =
        pin.provider === 'openai'
          ? {
              model,
              messages: kept,
              max_completion_tokens: MAX_OUTPUT_TOKENS,
              store: false,
            }
          : {
              model,
              messages: kept,
              max_tokens: MAX_OUTPUT_TOKENS,
            };
    } else assert.equal(pin.provider, 'local');
  }
  if (endpoint.startsWith(local + '/')) {
    if (pin.provider === 'local') assert.equal(local, 'http://127.0.0.1:18931');
    const price = pin.provider === 'local' && process.env['MAPBARD_' + slot + '_COST'];
    const tariff = price ? JSON.parse(price) : null;
    if (tariff) valuation(0, tariff);
    const start = Date.now();
    const result = await localRequest(endpoint, headers, body, signal);
    const compute = tariff ? valuation(Date.now() - start, tariff) : null;
    return {
      ...decode(slot, result),
      truncatedPairs,
      ...(compute && { compute, usd: compute.usd }),
    };
  }
  let response;
  for (let attempt = 0; ; attempt++) {
    response = await globalThis.fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
      redirect: 'error',
    });
    if (
      response.ok ||
      smoking ||
      attempt >= 2 ||
      !RETRYABLE_HTTP.has(response.status) ||
      signal?.aborted
    )
      break;
    await delay(1000 * 2 ** attempt, undefined, { signal });
  }
  if (!response.ok && pin.provider === 'bailian') {
    const data = await response.json().catch(() => null);
    const code = data?.error?.code ?? data?.code;
    const reason = [
      'Arrearage',
      'Throttling.AllocationQuota',
      'insufficient_quota',
      'Throttling.RateQuota',
      'InvalidApiKey',
      'invalid_api_key',
      'ModelNotFound',
    ].includes(code)
      ? code
      : 'unclassified';
    throw new Error('Bailian HTTP ' + response.status + ' ' + reason);
  }
  assert(response.ok, 'model HTTP ' + response.status);
  return { ...decode(slot, await response.json()), truncatedPairs };
}
