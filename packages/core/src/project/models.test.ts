import { afterEach, describe, it, expect } from 'vitest';
import { readFile, writeFile, cp, mkdtemp, rm, symlink } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import type { Result } from '@mapbard/schema';
import { loadProjectV2, refreshProjectLock, recordProjectCompilation } from './format-v2.js';
import { compileProject } from '../compile/compile.js';

const fixture = resolve('../../fixtures/v3-foundation');
const json = async (file: string) => JSON.parse(await readFile(file, 'utf8'));
const save = (file: string, value: unknown) => writeFile(file, JSON.stringify(value));
const scratch: string[] = [];
function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.value;
}
afterEach(async () => {
  for (const dir of scratch.splice(0)) await rm(dir, { force: true, recursive: true });
});
async function setup(id = 'panel') {
  const root = await mkdtemp(join(tmpdir(), 'mb-model-'));
  scratch.push(root);
  await cp(join(fixture, 'project'), root, { recursive: true });
  const manifestPath = join(root, 'mapbard.json'),
    lockPath = join(root, 'mapbard.lock.json');
  const panel = await json(join(fixture, 'panel.json'));
  const manifest = await json(manifestPath);
  const resource = { ...panel.resource, id };
  manifest.resources.models = [resource];
  const glb = join(root, 'panel.glb');
  await cp(join(fixture, 'panel.glb'), glb);
  await save(manifestPath, manifest);
  return { root, glb, lockPath, manifestPath, manifest, resource, panel };
}
describe('format 0.2 model registration', () => {
  it.each(['panel', 'constructor', '__proto__'])(
    'locks %s without including unused models in compiled metadata',
    async (id) => {
      const { root, glb, lockPath, panel } = await setup(id);
      const first = unwrap(await refreshProjectLock(root));
      expect(first.modelProfiles?.[id]).toEqual(panel.profile);
      expect(first.inputs.resources).toContainEqual({ id, sha256: panel.sha256 });
      const bytes = await readFile(lockPath);
      unwrap(await refreshProjectLock(root));
      expect(await readFile(lockPath)).toEqual(bytes);
      const loaded = unwrap(await loadProjectV2(root));
      expect(loaded.models?.[0]?.bytes).toEqual(await readFile(glb));
      expect(loaded.resolvedAssets).toEqual([]);
      const story = unwrap(compileProject(loaded, STAGE1_CAPABILITIES));
      expect(story.models).toBeUndefined();
      expect(story.requiredNetwork).not.toContain(panel.resource.attribution.url);
      unwrap(await recordProjectCompilation(root, story));
      loaded.models![0]!.bytes[0] = 0;
      expect(compileProject(loaded, STAGE1_CAPABILITIES).diagnostics[0]).toMatchObject({
        code: 'INPUT_STALE',
        ids: { assetId: id },
      });
      await cp(join(fixture, 'panel-meshopt.glb'), glb);
      expect((await loadProjectV2(root)).diagnostics[0]).toMatchObject({
        code: 'INPUT_STALE',
        ids: { assetId: id },
      });
      const second = unwrap(await refreshProjectLock(root));
      expect(second.revision).toBe(first.revision + 1);
      expect(second.lastCompileInputs).toEqual(first.inputs);
      expect(second.modelProfiles?.[id]?.extensionsRequired).toEqual(['EXT_meshopt_compression']);
      second.modelProfiles![id]!.triangles = 2;
      await save(lockPath, second);
      expect((await loadProjectV2(root)).diagnostics[0]?.code).toBe('INPUT_STALE');
      expect(unwrap(await refreshProjectLock(root)).revision).toBe(second.revision + 1);
      const saved = await json(lockPath);
      saved.modelProfiles.extra = panel.profile;
      await save(lockPath, saved);
      expect((await loadProjectV2(root)).diagnostics[0]?.code).toBe('INPUT_STALE');
    },
  );
  it('reports missing, ambiguous and valid named parts against verified node lists', async () => {
    const { root, glb } = await setup();
    await cp(join(fixture, 'story-models.json'), join(root, 'story.json'));
    const code = async () => {
      unwrap(await refreshProjectLock(root));
      const loaded = unwrap(await loadProjectV2(root));
      return compileProject(loaded, STAGE1_CAPABILITIES).diagnostics[0]?.code;
    };
    expect(await code()).toBe('CAPABILITY_UNSUPPORTED');
    const file = await readFile(glb);
    const end = 20 + file.readUInt32LE(12);
    const doc = JSON.parse(file.toString('utf8', 20, end));
    const encode = async () => {
      const raw = Buffer.from(JSON.stringify(doc));
      const padded = Buffer.concat([raw, Buffer.alloc((4 - (raw.length % 4)) % 4, 32)]);
      const out = Buffer.concat([file.subarray(0, 20), padded, file.subarray(end)]);
      out.writeUInt32LE(padded.length, 12);
      out.writeUInt32LE(out.length, 8);
      await writeFile(glb, out);
    };
    doc.nodes[0].name = 'missing';
    await encode();
    expect(await code()).toBe('REFERENCE_MISSING');
    doc.nodes[0].name = 'panel';
    doc.nodes.push({ name: 'panel' });
    doc.nodes[0].children = [1];
    await encode();
    expect(await code()).toBe('REFERENCE_AMBIGUOUS');
  });
  it('preserves individual schema diagnostics and requires real CC0 credits on hand edits', async () => {
    const { root, resource, manifestPath, manifest, lockPath } = await setup();
    const before = await readFile(lockPath);
    for (const license of [undefined, ' ', 'MIT']) {
      resource.attribution.license = license;
      await save(manifestPath, manifest);
      expect((await refreshProjectLock(root)).diagnostics[0]).toMatchObject({
        code: license === 'MIT' ? 'CAPABILITY_UNSUPPORTED' : 'ASSET_LICENSE_MISSING',
        ids: { assetId: 'panel' },
        path: ['resources', 'models', 0, 'attribution', 'license'],
      });
    }
    delete resource.attribution.license;
    resource.attribution.url = 'file:///evil';
    resource.unknown = true;
    await save(manifestPath, manifest);
    expect((await refreshProjectLock(root)).diagnostics.map((d) => d.code)).toEqual(
      expect.arrayContaining(['ASSET_LICENSE_MISSING', 'VALUE_INVALID', 'FIELD_UNKNOWN']),
    );
    expect(await readFile(lockPath)).toEqual(before);
  });
  it('rejects device names, internal links, missing files, traversal, duplicate IDs and case-only collisions', async () => {
    const { root, resource, manifestPath, manifest } = await setup();
    await symlink(root, join(root, 'linked'), 'junction');
    const code = async () => {
      await save(manifestPath, manifest);
      return (await refreshProjectLock(root)).diagnostics[0]?.code;
    };
    for (const path of ['con.glb', 'linked/panel.glb', '../panel.glb']) {
      resource.path = path;
      expect(await code()).toBe('ASSET_PATH_INVALID');
    }
    resource.path = 'missing.glb';
    expect(await code()).toBe('RESOURCE_MISSING');
    resource.path = 'panel.glb';
    manifest.resources.models.push({ ...resource, id: 'other', path: 'PANEL.glb' });
    expect(await code()).toBe('ASSET_PATH_INVALID');
    resource.id = 'points';
    expect(await code()).toBe('ID_DUPLICATE');
  });
});
