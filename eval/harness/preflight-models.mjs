// Metadata only. Never import the author transport, stage a task or issue a generation request.
import { verifyShards } from './local-serving.mjs';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { parseArgs } from 'node:util';

const registry = JSON.parse(readFileSync(new URL('./models.json', import.meta.url), 'utf8'));
const slots = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6'];
const local = 'http://127.0.0.1:18931';
const providers = {
  anthropic: ['https://api.anthropic.com', 'ANTHROPIC_API_KEY'],
  openai: ['https://api.openai.com', 'OPENAI_API_KEY'],
  local: [local, null],
};
const alias = (pin) => (pin.revision ? pin.id + '@' + pin.revision : pin.id);

async function metadata(fetch, endpoint, headers) {
  const response = await fetch(endpoint, {
    method: 'GET',
    headers,
    redirect: 'error',
    signal: globalThis.AbortSignal.timeout(10000),
  });
  // Never include a raw response, exception, filesystem path or authorization header.
  const data = response.ok ? await response.json().catch(() => null) : null;
  return {
    status: response.status,
    data,
    deprecated: response.headers.has('deprecation') || response.headers.has('sunset'),
  };
}

// Only hash a file explicitly selected by the operator. Never open a path supplied by the server.
// A matching alias and a GGUF digest still need a separate provenance and hardware review.
async function attest(report, env, fetch) {
  const attestation = report.local;
  const { status, data } = await metadata(fetch, local + '/props', {});
  attestation.propsStatus = status;
  if (typeof data?.build_info === 'string' && data.build_info.trim())
    attestation.buildInfoSha256 = createHash('sha256').update(data.build_info).digest('hex');
  const context = data?.default_generation_settings?.n_ctx;
  if (Number.isSafeInteger(context) && context > 0) attestation.contextTokens = context;
  const prefix = 'MAPBARD_' + report.slot + '_GGUF_';
  const file = env[prefix + 'FILE'];
  const expected = env[prefix + 'SHA256'];
  if (!file || !isAbsolute(file) || !/\.gguf$/i.test(file) || data?.model_path !== file) {
    report.warnings.push('gguf-path-unverified');
    return;
  }
  attestation.servedPathMatches = true;
  const hash = createHash('sha256');
  for await (const bytes of createReadStream(file)) hash.update(bytes);
  attestation.ggufSha256 = hash.digest('hex');
  if (/^[a-f0-9]{64}$/.test(expected))
    attestation.digestMatches = attestation.ggufSha256 === expected;
  if (attestation.digestMatches !== true) report.warnings.push('gguf-digest-unverified');
}

async function inspect(slot, dryRun, env, fetch) {
  const pin = registry[slot];
  const [origin, variable] = providers[pin.provider];
  const loopback = origin === local;
  const endpoint = origin + '/v1/models' + (loopback ? '' : '/' + encodeURIComponent(pin.id));
  const report = {
    slot,
    provider: pin.provider,
    endpoint,
    credentialPresent: variable ? Boolean(env[variable]?.trim()) : null,
    requestedId: pin.id,
    requestedRevision: pin.revision ?? null,
    reachable: null,
    httpStatus: null,
    servedId: null,
    servedRevision: null,
    matched: null,
    warnings: [],
    ...(loopback && {
      local: {
        propsStatus: null,
        buildInfoSha256: null,
        contextTokens: null,
        servedPathMatches: null,
        ggufSha256: null,
        digestMatches: null,
      },
    }),
  };
  // The dated registry review in MODELS.md flagged this exact pin. Never substitute it.
  if (pin.blocked) report.warnings.push('owner-blocked');
  if (pin.id === 'claude-opus-5-5') report.warnings.push('legacy-pin-review-required');
  if (report.credentialPresent === false) report.warnings.push('missing-credential');
  if (dryRun || pin.blocked || report.credentialPresent === false) return report;
  const headers = {};
  if (pin.provider === 'anthropic') {
    headers['x-api-key'] = env[variable];
    headers['anthropic-version'] = '2023-06-01';
  } else if (pin.provider === 'openai') headers.authorization = 'Bearer ' + env[variable];
  try {
    const { status, data, deprecated } = await metadata(fetch, endpoint, headers);
    report.reachable = true;
    report.httpStatus = status;
    if (deprecated || data?.deprecated || data?.status === 'deprecated')
      report.warnings.push('deprecated');
    if (data?.status === 'legacy') report.warnings.push('legacy');
    const ids = loopback
      ? Array.isArray(data?.data)
        ? data.data.map((row) => row?.id)
        : []
      : [data?.id];
    // Report recognized IDs only. A server may echo request credentials in untrusted fields.
    report.matched = ids.includes(alias(pin));
    const served = report.matched
      ? pin
      : slots
          .map((key) => registry[key])
          .find((other) => other.provider === pin.provider && ids.includes(alias(other)));
    report.servedId = served?.id ?? null;
    report.servedRevision = served?.revision ?? null;
    if (!report.matched) report.warnings.push('model-not-confirmed');
    if (loopback && report.matched) {
      if (slot === 'M5') {
        const version = await metadata(fetch, local + '/version', {});
        if (!env.MAPBARD_M5_MANIFEST) report.warnings.push('sharded-serving-unverified');
        else
          Object.assign(
            report.local,
            await verifyShards(
              env,
              pin,
              data.data.find((m) => m.id === alias(pin)),
              version.data?.version,
            ),
          );
      } else await attest(report, env, fetch);
      if (!report.local.buildInfoSha256) report.warnings.push('missing-build-info');
    }
  } catch {
    report.reachable ??= false;
    report.warnings.push(report.reachable ? 'attestation-failed' : 'metadata-unreachable');
  }
  return report;
}

export async function preflight({
  dryRun = false,
  slot,
  env = process.env,
  fetch = globalThis.fetch,
} = {}) {
  if (slot !== undefined && !slots.includes(slot)) throw Error('Expected M1 through M6');
  const reports = [];
  for (const key of slot ? [slot] : slots) reports.push(await inspect(key, dryRun, env, fetch));
  return { dryRun, metadataOnly: true, reports };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({
      options: { 'dry-run': { type: 'boolean' }, slot: { type: 'string' } },
    });
    const output = await preflight({ dryRun: values['dry-run'], slot: values.slot });
    process.stdout.write(JSON.stringify(output, null, 2) + '\n');
    if (!output.dryRun && output.reports.some((r) => !r.matched || r.warnings.length))
      process.exitCode = 1;
  } catch {
    process.stderr.write(
      'Usage: node eval/harness/preflight-models.mjs [--dry-run] [--slot M1..M6]\n',
    );
    process.exitCode = 2;
  }
}
