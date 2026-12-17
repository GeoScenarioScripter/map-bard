import { describe, expect, it } from 'vitest';
import {
  modelRecord,
  ModelProfileSchema,
  ModelResourceSchema,
  CompiledBundleSchema,
  CompiledModelLayerSchema,
  projectJsonSchema,
} from './index.js';
const profile = {
  bytes: 256,
  triangles: 1,
  bounds: { min: [0, 0, 0], max: [1, 1, 0] },
  namedNodes: [
    { index: 0, name: 'panel' },
    { index: 2, name: 'panel' },
  ],
  textures: [],
  extensionsUsed: [],
  extensionsRequired: [],
};
const attribution = { label: 'Synthetic', license: 'CC0-1.0', url: 'https://example.org/' };
const resource = { id: 'constructor', kind: 'glb', path: 'assets/panel.glb', attribution };
describe('model resources', () => {
  it('keeps duplicate names but requires ascending unique indices and finite planar bounds', () => {
    expect(ModelProfileSchema.parse(profile)).toEqual(profile);
    for (const changes of [
      { bytes: Number.MAX_SAFE_INTEGER + 1 },
      { triangles: 0 },
      { bounds: { min: [0, 0, 0], max: [1, 1, -1] } },
      { namedNodes: [...profile.namedNodes].reverse() },
      { extensionsRequired: ['missing'] },
      { extensionsUsed: ['a', 'a'] },
      { textures: [{ image: 0, width: 1, height: 1, bytes: 1, mimeType: 'image/webp' }] },
    ])
      expect(ModelProfileSchema.safeParse({ ...profile, ...changes }).success).toBe(false);
  });
  it('preserves prototype names as own record keys', () => {
    const entries = Object.fromEntries(['__proto__', 'constructor'].map((name) => [name, profile]));
    expect(modelRecord(ModelProfileSchema).parse(entries)).toEqual(entries);
  });
  it('requires credit and a local GLB', () => {
    expect(ModelResourceSchema.parse(resource)).toEqual(resource);
    expect(projectJsonSchema()).toHaveProperty([
      'definitions',
      'mapbard.json',
      'properties',
      'resources',
      'properties',
      'models',
    ]);
    for (const changes of [
      { path: '../panel.glb' },
      { path: 'https://example.org/panel.glb' },
      { path: 'panel.gltf' },
      { attribution: { ...attribution, license: ' ' } },
      { attribution: { ...attribution, url: 'file:///x' } },
    ])
      expect(ModelResourceSchema.safeParse({ ...resource, ...changes }).success).toBe(false);
  });
  it('distinguishes native GeoJSON IDs from a declared feature property', () => {
    const model = { assetId: 'panel', headingDegrees: 0, parts: [], featureIds: ['1'] };
    expect(CompiledModelLayerSchema.parse(model)).toEqual(model);
    const byProperty = { ...model, featureIdProperty: 'station_code' };
    expect(CompiledModelLayerSchema.parse(byProperty)).toEqual(byProperty);
    for (const featureIdProperty of ['', 1, null]) {
      expect(CompiledModelLayerSchema.safeParse({ ...model, featureIdProperty }).success).toBe(
        false,
      );
    }
  });
  it('matches payload, tier and index to the generated file list', () => {
    const sha256 = 'sha256:' + 'a'.repeat(64);
    const files = {
      'index.html': '',
      'compiled-data.js': '',
      'compiled-app.js': '',
      'theme.css': '',
    };
    const bundle = {
      files: { ...files, 'compiled-models.js': 'payload' },
      mediaCopies: [],
      fonts: [],
      tiers: ['three'],
      modelIds: ['constructor'],
      input: {
        projectId: 's',
        revision: 1,
        narrativeSha256: sha256,
        manifestSha256: sha256,
        designSha256: sha256,
        resources: [{ id: 'constructor', sha256 }],
      },
      diagnostics: [],
      requiredNetwork: [],
    };
    expect(CompiledBundleSchema.parse(bundle)).toEqual(bundle);
    for (const changes of [
      { files },
      { modelIds: undefined },
      { tiers: [] },
      { tiers: ['three', 'deck'] },
      { modelIds: ['constructor', 'constructor'] },
      { modelIds: ['wrong'] },
      { files: { ...bundle.files, extra: '' } },
    ])
      expect(CompiledBundleSchema.safeParse({ ...bundle, ...changes }).success).toBe(false);
  });
});
