import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import type { LoadedModel, Compiled } from '@mapbard/schema';
import { readGlbProfile } from './glb.js';
import { checkModelResource, collectCompiledModels } from './budgets.js';
import { imageDimensions } from './image.js';

const fixture = (stem: string) => resolve('../../fixtures/v3-foundation', stem);
const panel = (stem = 'panel'): LoadedModel => ({
  ...JSON.parse(readFileSync(fixture(stem + '.json'), 'utf8')),
  bytes: readFileSync(fixture(stem + '.glb')),
});
function unpack(stem: string) {
  const file = Buffer.from(panel(stem).bytes);
  const end = 20 + file.readUInt32LE(12);
  const doc = JSON.parse(file.toString('utf8', 20, end));
  return { doc, bin: file.subarray(end) };
}
function mutate(edit: (doc: ReturnType<typeof unpack>['doc']) => void, stem = 'panel') {
  const { doc, bin } = unpack(stem);
  edit(doc);
  const raw = Buffer.from(JSON.stringify(doc));
  const padded = Buffer.concat([raw, Buffer.alloc((4 - (raw.length % 4)) % 4, 32)]);
  const header = Buffer.from(panel(stem).bytes.subarray(0, 20));
  header.writeUInt32LE(padded.length, 12);
  header.writeUInt32LE(20 + padded.length + bin.length, 8);
  return Buffer.concat([header, padded, bin]);
}
const parse = (bytes: Uint8Array) => readGlbProfile(bytes, 'panel', 3);
describe('GLB model profiles', () => {
  it.each(['panel', 'panel-meshopt'])('measures %s from a nonzero byte offset', (stem) => {
    const { bytes, profile } = panel(stem);
    const padded = Buffer.concat([Buffer.alloc(5), bytes, Buffer.alloc(6)]);
    expect(parse(padded.subarray(5, -6))).toEqual({ ok: true, value: profile, diagnostics: [] });
  });
  it('transforms corners, counts repeated mesh instances and preserves duplicate names and indices', () => {
    const file = mutate((d) => {
      delete d.scene;
      d.nodes[0].children = [2];
      d.nodes[0].translation = [2, 0, 0];
      d.nodes.push(
        { name: 'unused', mesh: 0 },
        { name: 'panel', mesh: 0, scale: [-2, 3, 1], translation: [-1, 2, 4] },
      );
      d.extensionsUsed = ['X_unknown', 'A_optional'];
    });
    expect(parse(file)).toMatchObject({
      ok: true,
      value: {
        triangles: 2,
        namedNodes: [
          { index: 0, name: 'panel' },
          { index: 2, name: 'panel' },
        ],
        bounds: { min: [-1, 0, 0], max: [3, 5, 4] },
        extensionsUsed: ['A_optional', 'X_unknown'],
      },
    });
  });
  it('supports normalized quantized, non-indexed positions and strips', () => {
    const file = mutate((d) => {
      d.extensionsUsed = ['KHR_mesh_quantization'];
      d.accessors[0].componentType = 5122;
      d.accessors[0].normalized = true;
      d.accessors[0].min = [-32768, 0, 0];
      d.accessors[0].max = [32767, 32767, 0];
      delete d.meshes[0].primitives[0].indices;
      d.meshes[0].primitives[0].mode = 5;
    });
    expect(parse(file)).toMatchObject({
      ok: true,
      value: { triangles: 1, bounds: { min: [-1, 0, 0], max: [1, 1, 0] } },
    });
  });
  it('rejects malformed headers and binary ranges without throwing', () => {
    const valid = Buffer.from(panel().bytes);
    const end = 20 + valid.readUInt32LE(12);
    for (const offset of [0, 4, 8, 12, 16, 20, end - 1, end, end + 4, end + 8 + 68]) {
      const bad = Buffer.from(valid);
      bad[offset] = 255;
      expect(parse(bad).ok, String(offset)).toBe(false);
    }
    for (let i = 0; i < valid.length; i++) expect(parse(valid.subarray(0, i)).ok).toBe(false);
    const duplicate = Buffer.concat([valid, valid.subarray(end)]);
    duplicate.writeUInt32LE(duplicate.length, 8);
    expect(parse(duplicate).ok).toBe(false);
  });
  it('validates malformed, external or unsupported declarations with asset identity', () => {
    const bad: ((d: ReturnType<typeof unpack>['doc']) => void)[] = [
      (d) => (d.asset.minVersion = '3.0'),
      (d) => (d.buffers[0].uri = 'data:application/octet-stream;base64,AAAA'),
      (d) => (d.images[0].uri = 'https://example.org/p.png'),
      (d) => (d.images[0].uri = 'relative.png'),
      (d) => (d.images[0].mimeType = 'image/webp'),
      (d) => d.buffers[0].byteLength++,
      (d) => d.bufferViews[3].byteLength--,
      (d) => (d.bufferViews[3].byteLength = 999),
      (d) => (d.bufferViews[0].byteStride = 7),
      (d) => (d.accessors[2].count = 2),
      (d) => (d.accessors[0].count = Number.MAX_SAFE_INTEGER),
      (d) => delete d.accessors[0].min,
      (d) => (d.accessors[0].max[0] = -4),
      (d) => d.scenes[0].nodes.push(0),
      (d) => (d.nodes[0].children = [0]),
      (d) => (d.nodes[0].children = [1]),
      (d) => d.nodes.push({ children: [0, 0] }),
      (d) => (d.nodes[0].skin = 0),
      (d) => (d.animations = [{}]),
      (d) => (d.meshes[0].primitives[0].mode = 1),
      (d) => (d.extensionsRequired = ['X_unknown']),
      (d) => (d.extensionsUsed = ['EXT_mesh_gpu_instancing']),
      (d) => (d.extensionsUsed = ['KHR_draco_mesh_compression']),
      (d) => (d.extensionsUsed = ['KHR_texture_basisu']),
    ];
    for (const edit of bad) {
      const file = mutate(edit);
      const result = parse(file);
      expect(result, String(edit)).toMatchObject({
        ok: false,
        diagnostics: [{ ids: { assetId: 'panel' }, path: ['resources', 'models', 3, 'path'] }],
      });
      expect(parse(file)).toEqual(result);
    }
    for (const field of ['buffer', 'byteOffset', 'byteLength', 'byteStride', 'count']) {
      const result = parse(
        mutate(
          (d) => (d.bufferViews[0].extensions.EXT_meshopt_compression[field] = 999),
          'panel-meshopt',
        ),
      );
      expect(result.ok, field).toBe(false);
    }
  });
  it('reads JPEG dimensions and checks segment lengths', () => {
    const jpeg = Buffer.from('ffd8ffc0000b080002000301011100ffda0008010100003f0001ffd9', 'hex');
    expect(imageDimensions(jpeg, 'image/jpeg')).toEqual({ width: 3, height: 2 });
    jpeg[4] = 0xff;
    expect(() => imageDimensions(jpeg, 'image/jpeg')).toThrow();
  });
});

const model = panel();
const layers = (counts: number[][]) =>
  counts.map((list, i) => ({
    id: 'scene' + i,
    layers: list.map((count, k) => ({
      authoredLayerId: 'l' + k,
      model: { assetId: 'panel', featureIds: Array.from({ length: count }, (_, n) => String(n)) },
    })),
  })) as Compiled['scenes'];
describe('model budgets', () => {
  it('charges embedded bytes once and peak triangles across simultaneous bindings', () => {
    const m = panel();
    m.profile.bytes = 3 * 1024 * 1024;
    m.profile.triangles = 10000;
    expect(checkModelResource(m.resource, 0, m.profile)).toMatchObject([
      { code: 'ASSET_BUDGET_EXCEEDED', severity: 'warning' },
    ]);
    const result = collectCompiledModels([m], layers([[70, 40], [90]]));
    expect(result).toMatchObject({
      ok: true,
      value: [{ id: 'panel' }],
      diagnostics: [
        {
          severity: 'warning',
          message: expect.stringContaining('1100000'),
          ids: { assetId: 'panel', sceneId: 'scene0', layerId: 'l1' },
        },
      ],
    });
    expect(collectCompiledModels([m], layers([]))).toEqual({
      ok: true,
      value: [],
      diagnostics: [],
    });
    expect(collectCompiledModels([], layers([[1]])).diagnostics[0]?.code).toBe('REFERENCE_MISSING');
    expect(
      collectCompiledModels(
        [{ ...m, profile: { ...m.profile, triangles: Number.MAX_SAFE_INTEGER } }],
        layers([[2]]),
      ).ok,
    ).toBe(false);
  });
  it.each([
    ['bytes', 2 ** 21, 2 ** 23],
    ['triangles', 50000, 250000],
    ['width', 2048, 4096],
    ['embedded', 2 ** 23, 2 ** 24],
    ['drawn', 1000000, 4000000],
  ] as const)('checks both strict %s limits and adjacent values', (metric, warn, error) => {
    for (const n of [warn - 1, warn, warn + 1, error - 1, error, error + 1]) {
      const m = structuredClone(model);
      const story = metric === 'embedded' || metric === 'drawn';
      if (metric === 'width') m.profile.textures[0]!.width = n;
      else
        m.profile[metric === 'embedded' ? 'bytes' : metric === 'drawn' ? 'triangles' : metric] = n;
      const diagnostics = story
        ? collectCompiledModels([m], layers([[1]])).diagnostics
        : checkModelResource(m.resource, 0, m.profile);
      expect(diagnostics.map((d) => d.severity)).toEqual(
        n <= warn ? [] : [n > error ? 'error' : 'warning'],
      );
    }
  });
});
