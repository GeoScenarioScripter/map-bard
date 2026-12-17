import { afterEach, describe, expect, it } from 'vitest';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { writeFile, copyFile, cp, mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { compileProject, loadProjectV2, refreshProjectLock } from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { renderCompiled, writeCompiledBundle } from '@mapbard/renderer';
import { buildFixture } from '../fixtures/v3-foundation/builder.mjs';

const fixture = resolve('fixtures/v3-foundation');
const cli = resolve('packages/cli/dist/bin.js');
const scratch = [];
const run = promisify(execFile);
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

afterEach(async () => {
  for (const dir of scratch.splice(0)) await rm(dir, { recursive: true, force: true });
});

function unwrap(result) {
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  return result.value;
}

async function invoke(root, args, expectedExit) {
  const { stdout, code = 0 } = await run(process.execPath, [
    cli,
    '--project',
    root,
    '--json',
    ...args,
  ]).catch((error) => {
    if (!error.stdout) throw error;
    return error;
  });
  const response = JSON.parse(stdout);
  expect(code, stdout).toBe(expectedExit);
  expect(response.ok, stdout).toBe(expectedExit === 0);
  return response;
}

async function command(root, ...args) {
  return (await invoke(root, args, 0)).result;
}

async function registered(name) {
  const root = await mkdtemp(join(tmpdir(), 'mapbard-v3-'));
  scratch.push(root);
  await cp(join(fixture, 'project'), root, { recursive: true });
  const original = unwrap(await refreshProjectLock(root));
  const modelPath = join(fixture, name + '.glb');
  const expected = JSON.parse(await readFile(join(fixture, name + '.json'), 'utf8'));
  const { id, attribution } = expected.resource;
  await command(
    root,
    'add',
    modelPath,
    '--id',
    id,
    '--attribution',
    attribution.label,
    '--license',
    attribution.license,
    '--url',
    attribution.url,
  );
  const loaded = unwrap(await loadProjectV2(root));
  expect(loaded.models).toHaveLength(1);
  const [model] = loaded.models;
  expect(model.profile).toEqual(expected.profile);
  expect(model.sha256).toBe(expected.sha256);
  expect('sha256:' + sha256(model.bytes)).toBe(expected.sha256);
  expect(loaded.input.revision).toBe(original.revision + 1);
  const base = unwrap(compileProject(loaded, STAGE1_CAPABILITIES, { offline: true }));
  const publication = {
    currentInput: loaded.input,
    dataBytes: loaded.dataBytes,
    assets: loaded.resolvedAssets,
  };
  return { root, model, base, publication };
}

describe('V3 foundation through public package APIs', () => {
  it('keeps registrations in the snapshot and out of an ordinary offline story', async () => {
    const { root, model, base } = await registered('panel');
    const lock = await readFile(join(root, 'mapbard.lock.json'));
    await command(root, 'lock');
    await command(root, 'check');
    expect(await readFile(join(root, 'mapbard.lock.json'))).toEqual(lock);
    expect(base.models).toBeUndefined();
    const result = await command(root, 'build', '--offline', '--out', 'site');
    expect(result.verification.input).toEqual(base.input);
    expect(base.input.resources).toContainEqual({ id: model.resource.id, sha256: model.sha256 });
    expect(result.verification.requiredNetwork).toEqual([]);
    const site = join(root, 'site');
    expect(await readdir(site)).not.toContain('compiled-models.js');
    expect(await readdir(join(site, 'vendor'))).not.toContain('tier-three.js');
    expect(await readFile(join(site, 'index.html'), 'utf8')).not.toContain(
      model.resource.attribution.url,
    );
  }, 30000);

  it.each(['particles', 'models'])(
    'builds authored %s and preserves the last publication on a broken reference',
    async (technique) => {
      const { root, model } = await registered('panel');
      const file = join(root, 'story.json');
      await copyFile(join(fixture, 'story-' + technique + '.json'), file);
      await command(root, 'lock');
      await command(root, 'check');
      const result = await command(root, 'build', '--offline', '--out', 'site');
      expect(result.files.filter((path) => path.includes('tier-'))).toEqual([
        'vendor/tier-three.js',
      ]);
      expect(result.files.includes('compiled-models.js')).toBe(technique === 'models');
      expect(result.verification.requiredNetwork).toEqual([]);
      const html = await readFile(join(root, 'site', 'index.html'), 'utf8');
      expect(html.split(model.resource.attribution.url).length - 1).toBe(
        technique === 'models' ? 1 : 0,
      );
      const previous = async () => {
        const dir = join(root, 'site');
        const hashes = new Map();
        for (const name of await readdir(dir, { recursive: true })) {
          const path = join(dir, name);
          if ((await stat(path)).isFile()) hashes.set(name, sha256(await readFile(path)));
        }
        return hashes;
      };
      const snapshot = await previous();
      const recorded = async () =>
        JSON.parse(await readFile(join(root, 'mapbard.lock.json'), 'utf8')).lastCompileInputs;
      const inputs = await recorded();
      expect(inputs).toBeDefined();
      const story = JSON.parse(await readFile(file, 'utf8'));
      const layer = story.scenes[0].layers[0];
      if (technique === 'models') layer.model.assetId = 'missing';
      else layer.particles.path = ['path/missing'];
      await writeFile(file, JSON.stringify(story));
      await command(root, 'lock');
      for (const args of [['check'], ['build', '--offline', '--out', 'site']]) {
        const response = await invoke(root, args, 1);
        expect(response.diagnostics).toContainEqual(
          expect.objectContaining({
            code: 'REFERENCE_MISSING',
            severity: 'error',
            path: [
              'scenes',
              0,
              'layers',
              0,
              ...(technique === 'models' ? ['model', 'assetId'] : ['particles', 'path', 0]),
            ],
            ids: expect.objectContaining({ layerId: technique === 'models' ? 'panel' : 'flow' }),
          }),
        );
      }
      expect(await recorded()).toEqual(inputs);
      expect(await previous()).toEqual(snapshot);
    },
    30000,
  );

  it.each(['panel', 'panel-meshopt'])(
    'publishes two bindings of %s from one verified byte slice',
    async (name) => {
      const { root, model, base, publication } = await registered(name);
      const story = buildFixture(base, { kind: 'models', model });
      const id = model.resource.id;
      const bytes = new Uint8Array(model.bytes.length + 8);
      bytes.set(model.bytes, 4);
      const row = { id, bytes: bytes.subarray(4, -4) };
      const render = (modelBytes) => renderCompiled(story, { ...publication, modelBytes });
      const bundle = unwrap(render([row]));
      expect(bundle.modelIds).toEqual([id]);
      expect(bundle.requiredNetwork).toEqual([]);
      expect(story.scenes[0].layers.filter((l) => l.model?.assetId === id)).toHaveLength(2);
      const site = join(root, 'site');
      const { written } = unwrap(await writeCompiledBundle(bundle, site));
      expect(written.filter((path) => path.includes('tier-'))).toEqual(['vendor/tier-three.js']);
      const html = await readFile(join(site, 'index.html'), 'utf8');
      expect(html.split(model.resource.attribution.url)).toHaveLength(2);
      const script = await readFile(join(site, 'compiled-models.js'), 'utf8');
      expect(script).toMatch(/^window\.MAPBARD_MODELS\s*=/);
      const payload = JSON.parse(
        script
          .slice(script.indexOf('=') + 1)
          .trim()
          .replace(/;$/, ''),
      );
      expect(payload).toEqual([
        { id, sha256: model.sha256, base64: Buffer.from(model.bytes).toString('base64') },
      ]);
      expect(Buffer.from(payload[0].base64, 'base64')).toEqual(
        await readFile(join(fixture, name + '.glb')),
      );
      const bad = row.bytes.slice();
      bad[bad.length - 1] ^= 1;
      for (const inputs of [[], [row, row], [row, { ...row, id: 'extra' }], [{ id, bytes: bad }]]) {
        const rejected = render(inputs);
        expect(rejected.ok).toBe(false);
        expect(rejected.diagnostics).toContainEqual(
          expect.objectContaining({
            severity: 'error',
            ids: expect.objectContaining({ assetId: inputs[1]?.id ?? id }),
            code: 'INPUT_STALE',
          }),
        );
      }
    },
    30000,
  );
});
