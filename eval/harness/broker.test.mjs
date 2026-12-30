import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, cpSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { plan } from './run-ablation.mjs';
import { revise } from './run-drift.mjs';
import { edit, kit, modes, safePath, instructions } from './broker.mjs';
import {
  external,
  hash,
  here,
  inventory,
  json,
  repo,
  save,
  stage,
  verifyCorpus,
} from './inputs.mjs';
import { withReference } from './references.mjs';
const tmp = mkdtempSync(join(tmpdir(), 'ablation-unit-'));

test('verify the requested release and reject mixed installations without real tarballs', async () => {
  // Put the verifier beside two synthetic manifests. No repository digest or archive is modified.
  const dir = join(tmp, 'consumer');
  const manifests = join(dir, 'docs/m3-eval');
  mkdirSync(manifests, { recursive: true });
  const script = join(dir, 'eval/harness/inputs.mjs');
  cpSync(join(here, 'inputs.mjs'), script);
  const { verifyRelease, verifyInstalled } = await import(pathToFileURL(script));
  const packages = [
    'mapbard',
    '@mapbard/schema',
    '@mapbard/knowledge',
    '@mapbard/core',
    '@mapbard/renderer',
  ];
  for (const version of ['0.6.0', '0.6.2', '0.6.1']) {
    const sums = [];
    for (const name of packages) {
      const file = name.replace('@mapbard/', 'mapbard-') + '-' + version + '.tgz';
      writeFileSync(join(dir, file), file);
      sums.push(hash(file) + '  ' + file);
      const installed = join(dir, 'node_modules', name);
      mkdirSync(installed, { recursive: true });
      save(join(installed, 'package.json'), { version });
    }
    writeFileSync(join(manifests, 'release-' + version + '.sha256'), sums.join('\n') + '\n');
    assert.equal(Object.keys(verifyRelease(dir, version)).length, 5);
    verifyInstalled(dir, version);
  }
  assert.deepEqual(verifyRelease(dir), verifyRelease(dir, '0.6.0'));
  assert.throws(() => verifyInstalled(dir));
  assert.throws(() => verifyRelease(dir, '../untrusted'), /unsupported runtime/);
  // A replacement tree can agree with its own inventory and still differ from the freeze.
  for (const file of ['broker.mjs', 'docker.mjs'])
    cpSync(join(here, file), join(dir, 'eval/harness', file));
  const { runtime } = await import(pathToFileURL(join(dir, 'eval/harness/broker.mjs')));
  mkdirSync(join(dir, 'vendor'));
  save(join(dir, 'vendor.json'), {});
  save(join(dir, 'installed.json'), inventory(join(dir, 'node_modules')));
  const previous = process.env.MAPBARD_RUNTIME;
  try {
    process.env.MAPBARD_RUNTIME = dir;
    assert.throws(() => runtime('0.6.1'), /installation differs from the local freeze/);
  } finally {
    if (previous === undefined) delete process.env.MAPBARD_RUNTIME;
    else process.env.MAPBARD_RUNTIME = previous;
  }
  writeFileSync(join(dir, 'mapbard-0.6.1.tgz'), 'mapbard-0.6.0.tgz');
  assert.throws(() => verifyRelease(dir, '0.6.1'), /mapbard-0.6.1.tgz/);
  assert.equal(Object.keys(verifyRelease(dir)).length, 5);
  for (const name of packages) {
    const path = join(dir, 'node_modules', name, 'package.json');
    save(path, { version: '0.6.0' });
    assert.throws(() => verifyInstalled(dir, '0.6.1'));
    save(path, { version: '0.6.1' });
  }
});

test('strict separation and exact cardinalities', () => {
  let pilot = 0,
    confirmed = 0;
  for (let i = 1; i <= 31; i++)
    for (const arm of Object.keys(modes)) {
      const task = 'T' + i;
      if ([1, 4, 5, 7, 8].includes(i)) {
        plan('pilot', 'P1', task, arm, '1');
        pilot++;
      } else assert.throws(() => plan('pilot', 'P1', task, arm, '1'));
      for (let j = 1; j <= 10; j++)
        for (let k = 1; k <= 3; k++) {
          const run = () => plan('confirmatory', 'M' + j, task, arm, String(k));
          if (j > 2 && arm === 'C2.5') assert.throws(run);
          else {
            run();
            confirmed++;
          }
        }
    }
  assert.equal(pilot, 25);
  assert.equal(confirmed, 3906);
  assert.throws(() => plan('pilot', 'M1', 'T1', 'C1', '1'));
  assert.throws(() => plan('confirmatory', 'P1', 'T1', 'C1', '1'));
  assert.throws(() => plan('confirmatory', 'M1', 'T1', 'constructor', '1'));
});

test('only frozen task data and prompts staged, all thirty-one single-field counterfactuals match', () => {
  for (let i = 1; i <= 31; i++) {
    const task = 'T' + i;
    const work = join(tmp, task);
    const before = stage(task, work);
    assert(
      Object.keys(before).every((file) =>
        /^(intent\.md|quality-brief\.md|raw\/[^/]+\.(?:md|glb|geojson))$/.test(file),
      ),
    );
    assert(before['raw/CREDITS.md']);
    const mutation = json(join(verifyCorpus(task).taskDir, 'mutations.json'));
    revise(work, mutation);
    const after = inventory(work);
    assert.deepEqual(
      Object.keys(before).filter((file) => before[file] !== after[file]),
      [mutation.file.replace('data/', 'raw/')],
    );
    assert.throws(() => revise(work, mutation));
  }
});

test('no shell, repository, alternate data tree, device or path traversal, immutable input', () => {
  assert.throws(() => external(join(repo, 'out/example')));
  const work = join(tmp, 'guards');
  const before = stage('T1', work);
  for (const path of [
    '../key',
    '..\\key',
    '.git/config',
    'X:foo',
    'a/b:ads',
    'con.txt',
    'foo//bar',
    'a.',
    'foo/../ok',
    '/etc/passwd',
    null,
    {},
  ]) {
    assert(!safePath(path));
    assert.equal(edit(work, 'C1', { tool: 'read', path }, {}), 'Invalid read');
  }
  for (const path of [
    'raw/2025.geojson',
    'intent.md',
    'vendor/THREE.js',
    'mapbard.lock.json',
    '../spoof.js',
    'quality-brief.md',
  ]) {
    for (const arm of Object.keys(modes))
      assert.match(edit(work, arm, { tool: 'write', path, content: 'x' }, {}), /^Unavailable/);
  }
  assert.deepEqual(before, inventory(work));
});

test('v2 broker prompts expose the common brief without worked examples or higher-arm helpers', () => {
  const base = join(tmp, 'runtime');
  mkdirSync(base);
  mkdirSync(join(base, 'vendor'));
  cpSync(join(repo, 'skills/mapbard'), join(base, 'node_modules/mapbard/dist/skill'), {
    recursive: true,
  });
  const lengths = {};
  for (const arm of Object.keys(modes)) {
    const work = join(tmp, 'slices-' + arm);
    stage('T1', work);
    const original = kit(arm, base, work);
    const docs = withReference(original, arm, 'v2');
    assert.deepEqual(Object.keys(docs), [...Object.keys(original), 'layout-brief.md', 'syntax.md']);
    const all = Object.values(docs).join('\n');
    assert.doesNotMatch(all, /Potomac|01638500|Mill Run|[Aa]llegheny|2024-10-01|mapbard:begin/);
    assert.equal(all.includes('CLAIM_NUMBER_UNBOUND'), !['C1', 'C2'].includes(arm));
    assert.equal(all.includes('DENOMINATOR_ARITHMETIC_MISMATCH'), ['C3', 'C4'].includes(arm));
    assert.equal(all.includes('VISUAL_OCCLUSION'), arm === 'C4');
    assert.equal(all.includes('--visual'), arm === 'C4');
    const [system, user] = instructions(work, docs);
    assert.deepEqual([system.role, user.role], ['system', 'user']);
    lengths[arm] = system.content.length;
    assert(user.content.split('\n').includes('layout-brief.md'));
    const request = { tool: 'read', path: 'layout-brief.md' };
    const brief = edit(work, arm, request, docs);
    assert.equal(brief, docs['layout-brief.md']);
    assert(system.content.includes(brief));
    assert.equal(edit(work, arm, request, original), 'Missing or binary file');
  }
  for (const length of Object.values(lengths))
    assert(Math.abs(length - lengths.C1) <= 0.2 * lengths.C1, JSON.stringify(lengths));
});
