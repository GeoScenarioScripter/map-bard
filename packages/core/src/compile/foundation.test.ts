import { readFileSync, cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import {
  CompiledSchema,
  parseCompiled,
  validateProject,
  StoryV2Schema,
  type LoadedProject,
  type LoadedModel,
  type Result,
  type Compiled,
  type ParticleSource,
} from '@mapbard/schema';
import { collectCompiledModels } from '../assets/budgets.js';
import { compileProject } from './compile.js';
import { loadProjectV2, refreshProjectLock } from '../project/format-v2.js';
import { buildFixture } from '../../../../fixtures/v3-foundation/builder.mjs';

const root = resolve('../../fixtures/v3-foundation');
const read = (file: string) => JSON.parse(readFileSync(join(root, file), 'utf8'));
const data = (stem: string): LoadedModel => ({
  ...read(stem + '.json'),
  bytes: readFileSync(join(root, stem + '.glb')),
});
function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.value;
}
async function ordinary() {
  return unwrap(await loadProjectV2(join(root, 'project')));
}
function registration(project: LoadedProject, model: LoadedModel) {
  project.models = [model];
  project.input.resources.push({ id: model.resource.id, sha256: model.sha256 });
  project.input.resources.sort((a, b) => a.id.localeCompare(b.id));
}
async function fixture(kind = 'particles', stem = 'panel'): Promise<Compiled> {
  const loaded = await ordinary();
  const model = data(stem);
  if (kind !== 'particles') registration(loaded, model);
  const base = unwrap(compileProject(loaded, STAGE1_CAPABILITIES));
  return buildFixture(base, { kind, model });
}
describe('V3 preflight', () => {
  it('loads authored particles through the format adapter and profiles a registered model', async () => {
    const scratch = mkdtempSync(join(tmpdir(), 'mapbard-contract-'));
    try {
      cpSync(join(root, 'project'), scratch, { recursive: true });
      cpSync(join(root, 'story-particles.json'), join(scratch, 'story.json'));
      unwrap(await refreshProjectLock(scratch));
      const loaded = unwrap(await loadProjectV2(scratch));
      expect(loaded.narrative.scenes[0]!.layers[0]!.particles?.path).toEqual(['path/channel']);
      const result = compileProject(loaded, STAGE1_CAPABILITIES);
      const compiled = unwrap(result);
      const [firstScene, next] = compiled.scenes;
      expect(firstScene!.layers[0]!.backend).toBe('three');
      expect(next!.layers[0]!.particles?.fromRuntimeId).toBe(firstScene!.layers[0]!.runtimeId);
      expect(next!.motion.layers.map((t) => t.property).sort()).toEqual(['morph', 'phase']);
      const second = loaded.narrative.scenes[1]!.layers[0]!;
      second.transition!.from.sceneId = 'second';
      expect(
        compileProject(loaded, STAGE1_CAPABILITIES).diagnostics.some(
          (d) => d.code === 'REFERENCE_MISSING',
        ),
      ).toBe(true);
      second.transition!.from.sceneId = 'first';
      second.particles!.reverse = true;
      expect(
        compileProject(loaded, STAGE1_CAPABILITIES).diagnostics.some(
          (d) => d.code === 'MEASUREMENT_INCOMPATIBLE',
        ),
      ).toBe(true);
      const manifest = read('project/mapbard.json');
      manifest.resources.models = [data('panel').resource];
      writeFileSync(join(scratch, 'mapbard.json'), JSON.stringify(manifest));
      cpSync(join(root, 'panel.glb'), join(scratch, 'panel.glb'));
      expect(unwrap(await refreshProjectLock(scratch)).modelProfiles?.panel).toEqual(
        data('panel').profile,
      );
      expect(unwrap(await loadProjectV2(scratch)).models?.[0]?.sha256).toBe(data('panel').sha256);
    } finally {
      rmSync(scratch, { force: true, recursive: true });
    }
  });
  it('checks model IDs, named parts, units, snapshot and cross-kind membership', async () => {
    const project = await ordinary();
    const scene = project.narrative.scenes[0]!;
    const { sourceId, ...layer } = StoryV2Schema.parse(read('story-models.json')).scenes[0]!
      .layers[0]!;
    scene.layers.push({ ...layer, dataSourceId: sourceId });
    const errors = () => compileProject(project, STAGE1_CAPABILITIES).diagnostics;
    expect(errors()[0]?.code).toBe('REFERENCE_MISSING');
    const model = data('panel');
    registration(project, model);
    const compiled = unwrap(compileProject(project, STAGE1_CAPABILITIES));
    expect(compiled.models).toMatchObject([{ id: 'panel' }]);
    expect(compiled.scenes[0]!.layers[1]!.model).toMatchObject({
      assetId: 'panel',
      featureIds: ['west', 'east'],
    });
    expect(compiled.scenes[0]!.motion.layers).toContainEqual(
      expect.objectContaining({ property: 'phase', mode: 'loop' }),
    );
    const height = project.project.resources.data.find((r) => r.id === 'points')!.attributes[0]!;
    height.unit = 'ft';
    expect(errors()[0]?.code).toBe('MEASUREMENT_INCOMPATIBLE');
    height.unit = 'm';
    model.profile.namedNodes.push({ index: 1, name: 'panel' });
    expect(errors()[0]?.code).toBe('INPUT_STALE');
    scene.mediaAnchors = [{ assetId: 'panel' }];
    expect(validateProject(project).diagnostics[0]).toMatchObject({
      code: 'VALUE_INVALID',
      path: ['scenes', 0, 'mediaAnchors', 0, 'assetId'],
    });
    delete scene.mediaAnchors;
    project.input.resources = project.input.resources.filter((r) => r.id !== 'panel');
    expect(validateProject(project).diagnostics[0]?.code).toBe('INPUT_STALE');
    model.resource.id = 'points';
    expect(validateProject(project).diagnostics[0]?.code).toBe('ID_DUPLICATE');
  });
  it('blocks extension fields on format 0.1 and unsupported options on older techniques', async () => {
    const project = await ordinary();
    project.narrative.scenes[0]!.layers[0]!.model = { assetId: 'panel' };
    expect(compileProject(project, STAGE1_CAPABILITIES).diagnostics[0]?.code).toBe(
      'CAPABILITY_UNSUPPORTED',
    );
    delete project.authoredFormat;
    expect(
      compileProject(project, STAGE1_CAPABILITIES).diagnostics.some(
        (d) => d.code === 'VERSION_UNSUPPORTED',
      ),
    ).toBe(true);
  });
});
describe('compiled 0.7.0 fixtures', () => {
  it.each(['panel', 'panel-meshopt'])(
    'matches the exact %s binary and supports simultaneous bindings and mixed tiers',
    async (stem) => {
      const model = data(stem);
      expect(model.bytes.length).toBe(model.profile.bytes);
      expect('sha256:' + createHash('sha256').update(model.bytes).digest('hex')).toBe(model.sha256);
      const json = Buffer.from(model.bytes);
      const gltf = JSON.parse(json.toString('utf8', 20, 20 + json.readUInt32LE(12)));
      expect(gltf.nodes[model.profile.namedNodes[0]!.index].name).toBe('panel');
      expect(gltf.accessors[0]).toMatchObject(model.profile.bounds);
      expect(gltf.accessors[2].count / 3).toBe(model.profile.triangles);
      expect(gltf.extensionsRequired ?? []).toEqual(model.profile.extensionsRequired);
      const story = await fixture('mixed', stem);
      expect(unwrap(collectCompiledModels([model], story.scenes))).toEqual(story.models);
      expect(unwrap(parseCompiled(story))).toEqual(story);
      expect(story.scenes[0]!.layers.filter((l) => l.model)).toHaveLength(2);
      expect(CompiledSchema.safeParse({ ...story, models: undefined }).success).toBe(false);
      expect(
        CompiledSchema.safeParse({ ...story, models: [...story.models!, ...story.models!] })
          .success,
      ).toBe(false);
      const layer = story.scenes[0]!.layers.find((l) => l.model)!;
      layer.model!.parts = [
        { nodeIndex: 1, name: 'panel', dimension: 'height', attribute: 'height' },
      ];
      expect(CompiledSchema.safeParse(story).success).toBe(false);
      layer.model!.parts[0]!.nodeIndex = 0;
      expect(CompiledSchema.safeParse(story).success).toBe(true);
      story.basemap = { provider: 'none', projection: 'globe' };
      expect(CompiledSchema.safeParse(story).success).toBe(false);
    },
  );
  it('matches particle mass, keeps seeds, and counts allocations once across a comparison', async () => {
    const story = await fixture();
    expect(unwrap(parseCompiled(story))).toEqual(story);
    const [a, b] = story.derived as ParticleSource[];
    for (const [morph, mass] of [
      [0, [4, 2]],
      [0.25, [3.5, 1.5]],
      [0.5, [3, 1]],
      [1, [2, 0]],
    ] as const) {
      const weighted = b!.data.features.map(
        ({ properties: p }) => (p.slots * ((1 - morph) * p.beforeValue! + morph * p.value)) / 4,
      );
      expect(weighted).toEqual(mass);
    }
    for (const row of [a!, b!]) for (const f of row.data.features) f.properties.slots = 12501;
    expect(CompiledSchema.safeParse(story).success).toBe(true);
    for (const row of [a!, b!]) for (const f of row.data.features) f.properties.slots = 25001;
    expect(CompiledSchema.safeParse(story).success).toBe(false);
    for (const row of [a!, b!]) for (const f of row.data.features) f.properties.slots = 4;
    b!.data.features[0]!.properties.seed = 0.9;
    expect(CompiledSchema.safeParse(story).success).toBe(false);
  });
  it('supports five reaches and rejects malformed links, provenance, tracks and versions', async () => {
    const story = await fixture();
    const a = story.derived[0] as ParticleSource;
    const b = story.derived[1] as ParticleSource;
    const second = story.scenes[1]!;
    const layer = second.layers.find((l) => l.particles)!;
    layer.particles!.fromRuntimeId = layer.runtimeId;
    expect(CompiledSchema.safeParse(story).success).toBe(false);
    story.scenes.pop();
    story.derived.pop();
    a.data.features = Array.from({ length: 5 }, (_, i) => ({
      ...a.data.features[0]!,
      id: String(i),
      properties: { ...a.data.features[0]!.properties, fromMeters: i, toMeters: i + 1 },
    }));
    expect(CompiledSchema.safeParse(story).success).toBe(true);
    a.inputs = b.inputs;
    expect(CompiledSchema.safeParse(story).success).toBe(false);
    a.inputs = a.inputs.filter((r) => r.sourceId !== 'second');
    expect(CompiledSchema.safeParse(story).success).toBe(true);
    const track = story.scenes[0]!.motion.layers[0]!;
    track.runtimeLayerId = 'missing';
    expect(CompiledSchema.safeParse(story).success).toBe(false);
    for (const compiledVersion of ['0.4.0', '0.5.0', '9.0.0'])
      expect(parseCompiled({ ...story, compiledVersion }).diagnostics[0]?.remedy).toMatch(
        /Rebuild/,
      );
  });
});
