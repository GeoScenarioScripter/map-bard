import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import type { LoadedModel, ModelOptions } from '@mapbard/schema';
import { loadProjectV2 } from '../project/format-v2.js';
import { compileProject } from './compile.js';

const fixtures = resolve('../../fixtures/v3-foundation');

async function setup(
  model: ModelOptions = {
    assetId: 'panel',
    parts: { panel: { heightAttribute: 'height', spinAxis: 'z' } },
  },
) {
  const loaded = await loadProjectV2(resolve(fixtures, 'project'));
  if (!loaded.ok) throw Error(JSON.stringify(loaded.diagnostics));
  const project = loaded.value;
  const panel: LoadedModel = {
    ...JSON.parse(readFileSync(resolve(fixtures, 'panel.json'), 'utf8')),
    bytes: readFileSync(resolve(fixtures, 'panel.glb')),
  };
  project.models = [panel];
  project.input.resources.push({ id: 'panel', sha256: panel.sha256 });
  project.input.resources.sort((a, b) => a.id.localeCompare(b.id));
  const scene = project.narrative.scenes[0]!;
  scene.layers = [
    ...scene.layers,
    { id: 'object', technique: 'model', dataSourceId: 'points', model },
  ];
  const { features } = project.dataMap.points as {
    features: {
      geometry: { type: string; coordinates: unknown };
      properties: Record<string, unknown>;
    }[];
  };
  const resource = project.project.resources.data.find((r) => r.id === 'points')!;
  return {
    scene,
    resource,
    features,
    compile() {
      const bytes = Buffer.from(JSON.stringify(project.dataMap.points));
      project.dataBytes.find((r) => r.id === 'points')!.bytes = bytes;
      resource.sha256 = project.input.resources.find((r) => r.id === 'points')!.sha256 =
        'sha256:' + createHash('sha256').update(bytes).digest('hex');
      return compileProject(project, STAGE1_CAPABILITIES);
    },
  };
}

describe('model resolution', () => {
  it('uses source order, original node indices and one ambient phase for spin', async () => {
    const { compile } = await setup();
    const result = compile();
    if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
    const scene = result.value.scenes[0]!;
    expect(scene.layers[1]!.model).toEqual({
      assetId: 'panel',
      headingDegrees: 0,
      parts: [
        { nodeIndex: 0, name: 'panel', dimension: 'height', attribute: 'height', spinAxis: 'z' },
      ],
      featureIds: ['west', 'east'],
    });
    expect(scene.motion.layers).toMatchObject([{ property: 'phase', mode: 'loop' }]);
  });
  it('resolves a diameter, heading and property key after filtering', async () => {
    const { compile, resource, scene, features } = await setup({
      assetId: 'panel',
      headingDegrees: 225,
      parts: { panel: { diameterAttribute: 'height' } },
    });
    resource.featureId = { method: 'property', property: 'height', scope: 'source' };
    scene.layers[1]!.filter = 'height > 1';
    features[0]!.properties.height = -2;
    const result = compile();
    if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
    expect(result.value.scenes[0]!.layers[1]!.model).toMatchObject({
      headingDegrees: 225,
      parts: [{ dimension: 'diameter' }],
      featureIdProperty: 'height',
      featureIds: ['2'],
    });
    expect(result.value.scenes[0]!.motion.layers).toHaveLength(0);
  });
  it('skips missing dimensions with a count, fails on invalid or all missing', async () => {
    const { compile, features } = await setup();
    features[0]!.properties.height = null;
    const result = compile();
    if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
    expect(result.value.scenes[0]!.layers[1]!.model?.featureIds).toEqual(['east']);
    expect(result.diagnostics).toMatchObject([
      {
        severity: 'warning',
        ids: { featureId: 'west', assetId: 'panel' },
        counts: { missing: 1, total: 2 },
      },
    ]);
    features[1]!.properties.height = 0;
    expect(compile().diagnostics[0]).toMatchObject({
      severity: 'error',
      path: ['features', 1, 'properties', 'height'],
      ids: { featureId: 'east' },
    });
    delete features[1]!.properties.height;
    expect(compile().ok).toBe(false);
  });
  it('keeps native metre scale without a binding and rejects MultiPoint', async () => {
    const { compile, features } = await setup({ assetId: 'panel' });
    const result = compile();
    if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
    expect(result.value.scenes[0]!.layers[1]!.model?.parts).toEqual([]);
    features[0]!.geometry = { type: 'MultiPoint', coordinates: [[0, 0]] };
    expect(compile().diagnostics[0]).toMatchObject({
      code: 'CAPABILITY_UNSUPPORTED',
      ids: { featureId: 'west' },
    });
  });
});
