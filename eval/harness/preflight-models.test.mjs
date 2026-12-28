import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { preflight } from './preflight-models.mjs';

const env = { ANTHROPIC_API_KEY: 'secret-a', OPENAI_API_KEY: 'secret-o' };
const json = (body, options) => globalThis.Response.json(body, options);
const hash = (input) => createHash('sha256').update(input).digest('hex');

test('dry run reports all six slots, avoids all IO to providers and never prints secrets', async () => {
  let calls = 0;
  const fetch = () => {
    calls++;
  };
  const report = await preflight({ dryRun: true, env, fetch });
  assert.equal(report.metadataOnly, true);
  assert.deepEqual(
    report.reports.map((r) => r.slot),
    ['M1', 'M2', 'M3', 'M4', 'M5', 'M6'],
  );
  assert.deepEqual(
    report.reports.map((r) => r.credentialPresent),
    [true, true, true, true, null, null],
  );
  assert(
    report.reports.every((r) => r.reachable === null && r.matched === null && r.servedId === null),
  );
  assert(report.reports[0].warnings.includes('legacy-pin-review-required'));
  assert.doesNotMatch(JSON.stringify(report), /secret-/);
  for (const slot of ['M1', 'M3']) {
    const {
      reports: [r],
    } = await preflight({ slot, env: {}, fetch });
    assert(r.warnings.includes('missing-credential'));
    assert.equal(r.reachable, null);
  }
  await assert.rejects(preflight({ slot: 'P7', env, fetch }));
  assert.equal(calls, 0);
});

test('cloud probes send only authenticated, non-redirecting metadata GETs', async () => {
  const calls = [];
  const { reports } = await preflight({
    env,
    fetch: async (url, options) => {
      calls.push({ url, ...options });
      const id = url.split('/').at(-1);
      if (url.includes('anthropic.com')) return json({ id, status: 'legacy', note: 'secret-a' });
      if (url.includes('openai.com')) return json({ id }, { headers: { sunset: 'future' } });
      throw Error('secret-o');
    },
  });
  assert.equal(calls.length, 5);
  assert(reports[0].warnings.includes('owner-blocked'));
  for (const { url, method, headers, redirect, body } of calls) {
    assert.equal(method, 'GET');
    assert.equal(redirect, 'error');
    assert.equal(body, undefined);
    if (url.startsWith('https://api.anthropic.com/v1/models/'))
      assert.deepEqual(headers, {
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      });
    else if (url.startsWith('https://api.openai.com/v1/models/'))
      assert.deepEqual(headers, { authorization: 'Bearer ' + env.OPENAI_API_KEY });
    else {
      assert.equal(url, 'http://127.0.0.1:18931/v1/models');
      assert.deepEqual(headers, {});
    }
  }
  assert(
    reports.slice(1, 4).every((r) => r.reachable && r.matched && r.servedId === r.requestedId),
  );
  assert(reports[1].warnings.includes('legacy'));
  assert(reports[2].warnings.includes('deprecated'));
  assert.equal(reports[4].reachable, false);
  assert.doesNotMatch(JSON.stringify(reports), /secret-/);
});

test('denials and unrecognized IDs do not confirm a pin or echo response values', async () => {
  for (const status of [200, 403]) {
    const {
      reports: [report],
    } = await preflight({
      slot: 'M4',
      env,
      fetch: async () => json({ id: 'secret-o', error: 'secret-a' }, { status }),
    });
    assert.equal(report.httpStatus, status);
    assert.equal(report.reachable, true);
    assert.equal(report.matched, false);
    assert.equal(report.servedId, null);
    assert.doesNotMatch(JSON.stringify(report), /secret-/);
  }
});

test('local metadata requires the full id@revision and hashes only a configured matching file', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'gguf-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'secret-weights.gguf');
  writeFileSync(file, 'fixture');
  const {
    reports: [pin],
  } = await preflight({ slot: 'M6', dryRun: true, env: {} });
  const id = pin.requestedId + '@' + pin.requestedRevision;
  const requests = [];
  const fetch = async (url, options) => {
    requests.push([url, options.method, options.headers]);
    return json(
      url.endsWith('/props')
        ? {
            model_path: file,
            build_info: 'secret-build',
            default_generation_settings: { n_ctx: 32768 },
          }
        : { data: [{ id }] },
    );
  };
  const settings = { ...env, MAPBARD_M6_GGUF_FILE: file, MAPBARD_M6_GGUF_SHA256: hash('fixture') };
  const {
    reports: [other],
  } = await preflight({ slot: 'M5', env: settings, fetch });
  assert.equal(other.matched, false);
  assert.equal(other.servedRevision, pin.requestedRevision);
  assert.equal(requests.length, 1);
  const {
    reports: [unverified],
  } = await preflight({ slot: 'M6', env, fetch });
  assert.equal(unverified.local.ggufSha256, null);
  assert(unverified.warnings.includes('gguf-path-unverified'));
  const {
    reports: [r],
  } = await preflight({ slot: 'M6', env: settings, fetch });
  assert.equal(r.matched, true);
  assert.equal(r.local.digestMatches, true);
  assert.equal(r.local.contextTokens, 32768);
  assert.equal(r.local.buildInfoSha256, hash('secret-build'));
  assert.doesNotMatch(JSON.stringify(r), /secret-/);
  writeFileSync(file, 'changed');
  const {
    reports: [changed],
  } = await preflight({ slot: 'M6', env: settings, fetch });
  assert.equal(changed.local.digestMatches, false);
  assert(changed.warnings.includes('gguf-digest-unverified'));
  for (const [url, method, headers] of requests) {
    assert.match(url, /^http:\/\/127\.0\.0\.1:18931\/(v1\/models|props)$/);
    assert.equal(method, 'GET');
    assert.deepEqual(headers, {});
  }
});
