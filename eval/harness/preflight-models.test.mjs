import assert from 'node:assert/strict';
import { test } from 'node:test';
import { preflight } from './preflight-models.mjs';

const env = {
  GEMINI_API_KEY: 'secret-g',
  OPENAI_API_KEY: 'secret-o',
  ZAI_API_KEY: 'secret-z',
  DASHSCOPE_INTL_API_KEY: 'secret-q',
  DEEPSEEK_API_KEY: 'secret-d',
};
const json = (body, options) => globalThis.Response.json(body, options);

test('dry run reports all ten slots, avoids all IO to providers and never prints secrets', async () => {
  let calls = 0;
  const fetch = () => {
    calls++;
  };
  const report = await preflight({ dryRun: true, env, fetch });
  assert.equal(report.metadataOnly, true);
  assert.deepEqual(
    report.reports.map((r) => r.slot),
    ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10'],
  );
  assert(report.reports.every((r) => r.credentialPresent === true));
  assert(
    report.reports.every((r) => r.reachable === null && r.matched === null && r.servedId === null),
  );
  assert.deepEqual(
    report.reports.filter((r) => r.warnings.length).map((r) => r.slot),
    ['M8'],
  );
  assert.deepEqual(report.reports[7].warnings, ['unverified-pricing']);
  assert.doesNotMatch(JSON.stringify(report), /secret-/);
  for (const slot of ['M1', 'M3', 'M5', 'M7', 'M9']) {
    const {
      reports: [r],
    } = await preflight({ slot, env: {}, fetch });
    assert(r.warnings.includes('missing-credential'));
    assert.equal(r.reachable, null);
  }
  await assert.rejects(preflight({ slot: 'P7', env, fetch }));
  await assert.rejects(preflight({ slot: 'M11', env, fetch }));
  assert.equal(calls, 0);
});

test('cloud probes send only authenticated, non-redirecting metadata GETs across all five providers', async () => {
  const calls = [];
  const { reports } = await preflight({
    env,
    fetch: async (url, options) => {
      calls.push({ url, ...options });
      const id = decodeURIComponent(url.split('/').at(-1));
      if (url.startsWith('https://generativelanguage.googleapis.com/v1beta/openai/models/'))
        return json({ id: 'models/' + id, note: 'secret-g' });
      if (url.startsWith('https://api.openai.com/v1/models/'))
        return json({ id }, { headers: { sunset: 'future' } });
      if (url === 'https://api.z.ai/api/paas/v4/models')
        return json({ data: [{ id: 'glm-5.4' }, { id: 'glm-5.3-flash' }] });
      if (url === 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/models')
        return json({ data: [{ id: 'qwen4-max' }, { id: 'qwen3.8-flash' }] });
      if (url === 'https://api.deepseek.com/models')
        return json({ data: [{ id: 'deepseek-v4-pro' }, { id: 'deepseek-flash' }] });
      throw Error('secret-o');
    },
  });
  assert.equal(calls.length, 10);
  for (const { url, method, headers, redirect, body } of calls) {
    assert.equal(method, 'GET');
    assert.equal(redirect, 'error');
    assert.equal(body, undefined);
    if (url.includes('googleapis.com'))
      assert.deepEqual(headers, { authorization: 'Bearer ' + env.GEMINI_API_KEY });
    else if (url.includes('openai.com'))
      assert.deepEqual(headers, { authorization: 'Bearer ' + env.OPENAI_API_KEY });
    else if (url.includes('api.z.ai'))
      assert.deepEqual(headers, { authorization: 'Bearer ' + env.ZAI_API_KEY });
    else if (url.includes('dashscope-intl.aliyuncs.com'))
      assert.deepEqual(headers, { authorization: 'Bearer ' + env.DASHSCOPE_INTL_API_KEY });
    else if (url.includes('api.deepseek.com'))
      assert.deepEqual(headers, { authorization: 'Bearer ' + env.DEEPSEEK_API_KEY });
    else assert.fail('Unexpected URL ' + url);
  }
  assert(reports.every((r) => r.reachable && r.matched && r.servedId === r.requestedId));
  assert(reports[2].warnings.includes('deprecated'));
  assert(reports[3].warnings.includes('deprecated'));
  assert.deepEqual(reports[7].warnings, ['unverified-pricing']);
  for (const index of [0, 1, 4, 5, 6, 8, 9]) assert.deepEqual(reports[index].warnings, []);
  assert.doesNotMatch(JSON.stringify(reports), /secret-/);
});

test('list metadata screens only matching entries and flags ambiguous or retired pins', async () => {
  const {
    reports: [report],
  } = await preflight({
    slot: 'M9',
    env,
    fetch: async () =>
      json({
        data: [
          { id: 'deepseek-flash', status: 'legacy' },
          { id: 'deepseek-v4-pro', status: 'deprecated' },
          { id: 'deepseek-v4-pro' },
        ],
      }),
  });
  assert.equal(report.matched, true);
  assert.deepEqual(report.warnings, ['ambiguous-model', 'deprecated']);
});

test('denials and unrecognized IDs do not confirm a pin or echo response values', async () => {
  for (const status of [200, 403]) {
    const {
      reports: [report],
    } = await preflight({
      slot: 'M4',
      env,
      fetch: async () => json({ id: 'secret-o', error: 'secret-g' }, { status }),
    });
    assert.equal(report.httpStatus, status);
    assert.equal(report.reachable, true);
    assert.equal(report.matched, false);
    assert.equal(report.servedId, null);
    assert.doesNotMatch(JSON.stringify(report), /secret-/);
  }
});

test('list endpoints detect when only the sibling tier is served and fail closed on unreachable hosts', async () => {
  const {
    reports: [mismatch],
  } = await preflight({
    slot: 'M9',
    env,
    fetch: async () => json({ data: [{ id: 'deepseek-flash' }] }),
  });
  assert.equal(mismatch.reachable, true);
  assert.equal(mismatch.matched, false);
  assert.equal(mismatch.servedId, 'deepseek-flash');
  assert(mismatch.warnings.includes('model-not-confirmed'));

  const {
    reports: [down],
  } = await preflight({
    slot: 'M5',
    env,
    fetch: async () => {
      throw Error('secret-z');
    },
  });
  assert.equal(down.reachable, false);
  assert(down.warnings.includes('metadata-unreachable'));
  assert.doesNotMatch(JSON.stringify(down), /secret-/);
});
