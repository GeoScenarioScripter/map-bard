import { z } from 'zod';
import { ModelProfileSchema, type ModelProfile, type Result } from '@mapbard/schema';
import { failure } from '../project/types.js';
import { checkFileSize } from './budgets.js';
import { imageDimensions } from './image.js';

const meshopt = 'EXT_meshopt_compression';
const required = new Set([
  meshopt,
  'KHR_mesh_quantization',
  'KHR_materials_unlit',
  'KHR_texture_transform',
]);
const excluded = new Set([
  'KHR_draco_mesh_compression',
  'KHR_texture_basisu',
  'EXT_texture_webp',
  'EXT_mesh_gpu_instancing',
  'MSFT_lod',
]);
const uint = z.number().safe().int().nonnegative();
const positive = uint.positive();
const number = z.number().finite();
const vec3 = z.tuple([number, number, number]);
const extensions = z.record(z.unknown()).optional();
const span = { buffer: uint, byteOffset: uint.default(0), byteLength: positive };
const compressedView = z.object({
  ...span,
  count: positive,
  byteStride: positive,
  mode: z.enum(['ATTRIBUTES', 'TRIANGLES', 'INDICES']),
  filter: z.enum(['NONE', 'OCTAHEDRAL', 'QUATERNION', 'EXPONENTIAL']).default('NONE'),
});
const nodeSchema = z.object({
  name: z.string().optional(),
  mesh: uint.optional(),
  children: z.array(uint).default([]),
  matrix: z.array(number).length(16).optional(),
  translation: vec3.optional(),
  scale: vec3.optional(),
  rotation: z.tuple([number, number, number, number]).optional(),
  extensions,
  skin: uint.optional(),
});
const textureInfo = z.object({ index: uint });
const list = z.array(z.string().regex(/\S/)).default([]);
// Read only the glTF fields that determine inclusion, counts, transforms and binary ranges.
const documentSchema = z.object({
  asset: z.object({ version: z.string(), minVersion: z.string().optional() }),
  buffers: z.array(z.object({ byteLength: positive, uri: z.unknown(), extensions })).min(1),
  bufferViews: z.array(z.object({ ...span, byteStride: positive.optional(), extensions })),
  accessors: z.array(
    z.object({
      bufferView: uint.optional(),
      byteOffset: uint.default(0),
      count: positive,
      type: z.string(),
      componentType: uint,
      normalized: z.boolean().default(false),
      min: z.array(number).optional(),
      max: z.array(number).optional(),
      sparse: z.unknown(),
    }),
  ),
  images: z
    .array(
      z.object({ uri: z.unknown(), bufferView: uint.optional(), mimeType: z.string().optional() }),
    )
    .default([]),
  textures: z
    .array(z.object({ source: uint.optional(), sampler: uint.optional(), extensions }))
    .default([]),
  samplers: z.array(z.unknown()).default([]),
  materials: z
    .array(
      z.object({
        pbrMetallicRoughness: z
          .object({
            baseColorTexture: textureInfo.optional(),
            metallicRoughnessTexture: textureInfo.optional(),
          })
          .optional(),
        normalTexture: textureInfo.optional(),
        occlusionTexture: textureInfo.optional(),
        emissiveTexture: textureInfo.optional(),
      }),
    )
    .default([]),
  scene: uint.default(0),
  scenes: z.array(z.object({ nodes: z.array(uint).default([]) })),
  nodes: z.array(nodeSchema),
  meshes: z.array(
    z.object({
      primitives: z
        .array(
          z.object({
            attributes: z.record(uint),
            indices: uint.optional(),
            material: uint.optional(),
            mode: uint.default(4),
            extensions,
            targets: z.unknown(),
          }),
        )
        .min(1),
    }),
  ),
  animations: z.array(z.unknown()).default([]),
  skins: z.array(z.unknown()).default([]),
  extensionsUsed: list,
  extensionsRequired: list,
});
type Document = z.infer<typeof documentSchema>;

class Unsupported extends Error {}
function check(valid: unknown, message: string): asserts valid {
  if (!valid) throw Error(message);
}
function reference<T>(rows: T[], index: number, kind: string): T {
  check(index < rows.length, `Missing ${kind} ${index}`);
  return rows[index]!;
}
function readContainer(bytes: Uint8Array) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  check(bytes.length >= 28 && dv.getUint32(0, true) === 0x46546c67, 'Invalid GLB header');
  if (dv.getUint32(4, true) !== 2) throw new Unsupported('Expected GLB version 2');
  check(dv.getUint32(8, true) === bytes.length, 'Incorrect GLB length');
  let offset = 12;
  function chunk(type: number) {
    check(
      offset + 8 <= bytes.length && dv.getUint32(offset + 4, true) === type,
      'Expected JSON then BIN chunks',
    );
    const length = dv.getUint32(offset, true);
    offset += 8;
    check(
      length > 0 && length % 4 === 0 && offset + length <= bytes.length,
      'Invalid chunk bounds or alignment',
    );
    const data = bytes.subarray(offset, offset + length);
    offset += length;
    return data;
  }
  const json = chunk(0x4e4f534a);
  const bin = chunk(0x004e4942);
  check(offset === bytes.length, 'Unexpected additional GLB chunks');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(json);
  check(/\} *$/.test(text), 'Invalid JSON padding');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw Error('Invalid GLB JSON');
  }
  const parsed = documentSchema.safeParse(raw);
  if (!parsed.success) throw Error('Invalid glTF field ' + parsed.error.issues[0]!.path.join('.'));
  return { doc: parsed.data, bin };
}
function validateBuffers(doc: Document, bin: Uint8Array) {
  const { buffers, bufferViews, extensionsUsed } = doc;
  const actual = buffers[0]!.byteLength;
  check(
    actual <= bin.length && bin.length - actual <= 3 && bin.subarray(actual).every((b) => b === 0),
    'BIN length or padding is invalid',
  );
  for (const [i, buffer] of buffers.entries()) {
    if (buffer.uri !== undefined) throw new Unsupported('Buffer URI is not allowed');
    if (i > 0) {
      const ext = buffer.extensions?.[meshopt];
      check(
        extensionsUsed.includes(meshopt) &&
          ext &&
          typeof ext === 'object' &&
          'fallback' in ext &&
          ext.fallback === true,
        'Expected a declared meshopt fallback buffer',
      );
    }
  }
  const views = bufferViews.map((view) => {
    const { buffer, byteOffset, byteLength, byteStride } = view;
    check(
      byteOffset <= reference(buffers, buffer, 'buffer').byteLength - byteLength,
      'Buffer view overruns buffer',
    );
    if (byteStride !== undefined)
      check(byteStride <= 252 && byteStride % 4 === 0, 'Invalid vertex stride');
    const packed = view.extensions?.[meshopt];
    if (packed === undefined) {
      check(buffer === 0, 'A fallback buffer needs a compressed view');
      return undefined;
    }
    const value = compressedView.safeParse(packed);
    check(value.success && extensionsUsed.includes(meshopt), 'Invalid meshopt view');
    const ext = value.data;
    check(
      ext.buffer === 0 && ext.byteOffset <= actual - ext.byteLength,
      'Compressed span exceeds BIN',
    );
    check(
      ext.count * ext.byteStride === byteLength && (!byteStride || ext.byteStride === byteStride),
      'Invalid meshopt count or stride',
    );
    if (ext.mode === 'ATTRIBUTES') {
      check(ext.byteStride <= 256 && ext.byteStride % 4 === 0, 'Invalid meshopt attribute stride');
      if (ext.filter === 'OCTAHEDRAL')
        check([4, 8].includes(ext.byteStride), 'Invalid octahedral stride');
      if (ext.filter === 'QUATERNION') check(ext.byteStride === 8, 'Invalid quaternion stride');
    } else {
      check(
        [2, 4].includes(ext.byteStride) && ext.filter === 'NONE',
        'Invalid meshopt index stride',
      );
      if (ext.mode === 'TRIANGLES') check(ext.count % 3 === 0, 'Invalid meshopt triangle count');
    }
    return ext;
  });
  const components = new Map([
    ['SCALAR', 1],
    ['VEC2', 2],
    ['VEC3', 3],
    ['VEC4', 4],
  ]);
  const sizes = new Map([
    [5120, 1],
    [5121, 1],
    [5122, 2],
    [5123, 2],
    [5125, 4],
    [5126, 4],
  ]);
  for (const acc of doc.accessors) {
    if (acc.sparse !== undefined || acc.bufferView === undefined)
      throw new Unsupported('Sparse or implicit accessors are unsupported');
    const view = reference(bufferViews, acc.bufferView, 'buffer view');
    const size = sizes.get(acc.componentType);
    const fields = components.get(acc.type);
    check(size && fields, 'Invalid accessor format');
    const width = fields * size;
    const stride = view.byteStride ?? width;
    check(
      stride >= width &&
        acc.byteOffset % size === 0 &&
        view.byteOffset % size === 0 &&
        acc.byteOffset + stride * (acc.count - 1) + width <= view.byteLength,
      'Invalid accessor bounds or alignment',
    );
    if (acc.normalized) check(size < 4, 'Invalid normalized accessor');
  }
  return views;
}

function profileTextures(doc: Document, bin: Uint8Array): ModelProfile['textures'] {
  for (const texture of doc.textures) {
    check(texture.source !== undefined, 'Missing texture source');
    reference(doc.images, texture.source, 'image');
    if (texture.sampler !== undefined) reference(doc.samplers, texture.sampler, 'sampler');
  }
  for (const material of doc.materials) {
    const pbr = material.pbrMetallicRoughness;
    for (const info of [
      pbr?.baseColorTexture,
      pbr?.metallicRoughnessTexture,
      material.normalTexture,
      material.occlusionTexture,
      material.emissiveTexture,
    ]) {
      if (info) reference(doc.textures, info.index, 'texture');
    }
  }
  return doc.images.map(({ uri, mimeType, bufferView }, image) => {
    if (uri !== undefined) throw new Unsupported('Image URI is not allowed');
    if (mimeType !== 'image/png' && mimeType !== 'image/jpeg')
      throw new Unsupported('Expected a PNG or JPEG image');
    check(bufferView !== undefined, 'Missing image buffer view');
    const view = reference(doc.bufferViews, bufferView, 'image buffer view');
    check(
      view.buffer === 0 && !view.extensions?.[meshopt] && !view.byteStride,
      'Image must reference an uncompressed BIN range',
    );
    const bytes = bin.subarray(view.byteOffset, view.byteOffset + view.byteLength);
    return { image, mimeType, bytes: bytes.length, ...imageDimensions(bytes, mimeType) };
  });
}
type Point = ModelProfile['bounds']['min'];
type Bounds = ModelProfile['bounds'];
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

// Column-major T * R * S with glTF's xyzw quaternion convention.
function localMatrix(node: z.infer<typeof nodeSchema>): number[] {
  if (node.matrix) {
    const m = node.matrix;
    check(
      !node.translation &&
        !node.rotation &&
        !node.scale &&
        m[3] === 0 &&
        m[7] === 0 &&
        m[11] === 0 &&
        m[15] === 1,
      'Invalid affine node matrix',
    );
    return m;
  }
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  check(Math.abs(Math.hypot(x, y, z, w) - 1) < 1e-4, 'Invalid rotation');
  const [a, b, c] = node.scale ?? [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * a,
    2 * (x * y + w * z) * a,
    2 * (x * z - w * y) * a,
    0,
    2 * (x * y - w * z) * b,
    (1 - 2 * (x * x + z * z)) * b,
    2 * (y * z + w * x) * b,
    0,
    2 * (x * z + w * y) * c,
    2 * (y * z - w * x) * c,
    (1 - 2 * (x * x + y * y)) * c,
    0,
    ...(node.translation ?? [0, 0, 0]),
    1,
  ];
}
function compose(a: number[], b: number[]) {
  const out = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) out[c * 4 + r]! += a[k * 4 + r]! * b[c * 4 + k]!;
  check(out.every(Number.isFinite), 'Non-finite node transform');
  return out;
}
function include(bounds: Bounds, range: Bounds, world: number[]) {
  for (let corner = 0; corner < 8; corner++) {
    const x = (corner & 1 ? range.max : range.min)[0];
    const y = (corner & 2 ? range.max : range.min)[1];
    const z = (corner & 4 ? range.max : range.min)[2];
    for (let axis = 0; axis < 3; axis++) {
      const value =
        world[axis]! * x + world[axis + 4]! * y + world[axis + 8]! * z + world[axis + 12]!;
      check(Number.isFinite(value), 'Transformed point is not finite');
      bounds.min[axis] = Math.min(bounds.min[axis]!, value);
      bounds.max[axis] = Math.max(bounds.max[axis]!, value);
    }
  }
}
function positionRange(acc: Document['accessors'][number], quantized: boolean): Bounds {
  const maxima = new Map([
    [5120, 127],
    [5121, 255],
    [5122, 32767],
    [5123, 65535],
  ]);
  const max = maxima.get(acc.componentType);
  check(
    acc.type === 'VEC3' && (acc.componentType === 5126 || (quantized && max)),
    'Invalid POSITION format',
  );
  function vector(values: number[] | undefined): Point {
    check(values?.length === 3, 'Missing POSITION bounds');
    return vec3.parse(
      values.map((v) => {
        if (max) {
          const min = [5120, 5122].includes(acc.componentType) ? -max - 1 : 0;
          check(Number.isInteger(v) && v >= min && v <= max, 'Invalid quantized bound');
          if (acc.normalized) return Math.max(v / max, -1);
        }
        return v;
      }),
    );
  }
  const range = { min: vector(acc.min), max: vector(acc.max) };
  check(
    range.min.every((v, k) => v <= range.max[k]!),
    'Inverted POSITION bounds',
  );
  return range;
}
function sceneProfile(doc: Document, views: ReturnType<typeof validateBuffers>) {
  const meshes = doc.meshes.map((mesh) =>
    mesh.primitives.map((p) => {
      if (p.targets !== undefined || ![4, 5, 6].includes(p.mode))
        throw new Unsupported('Expected static triangles, strips or fans');
      if (p.material !== undefined) reference(doc.materials, p.material, 'material');
      check(p.attributes.POSITION !== undefined, 'Missing POSITION');
      const pos = reference(doc.accessors, p.attributes.POSITION, 'POSITION accessor');
      for (const id of Object.values(p.attributes)) {
        const attr = reference(doc.accessors, id, 'attribute');
        const packed = views[attr.bufferView!];
        check(
          attr.count === pos.count && (!packed || packed.mode === 'ATTRIBUTES'),
          'Invalid vertex attribute',
        );
      }
      let count = pos.count;
      if (p.indices !== undefined) {
        const index = reference(doc.accessors, p.indices, 'index accessor');
        const packed = views[index.bufferView!];
        check(
          index.type === 'SCALAR' &&
            !index.normalized &&
            [5121, 5123, 5125].includes(index.componentType) &&
            (!packed || packed.mode !== 'ATTRIBUTES'),
          'Invalid index accessor',
        );
        count = index.count;
      }
      check(count >= 3 && (p.mode !== 4 || count % 3 === 0), 'Invalid triangle count');
      return {
        triangles: p.mode === 4 ? count / 3 : count - 2,
        range: positionRange(pos, doc.extensionsUsed.includes('KHR_mesh_quantization')),
      };
    }),
  );
  const matrices = doc.nodes.map((node) => {
    if (node.skin !== undefined) throw new Unsupported('Skins are unsupported');
    if (node.mesh !== undefined) reference(meshes, node.mesh, 'mesh');
    return localMatrix(node);
  });
  // Check the node forest once, including unused nodes, before traversing the default scene.
  const children = new Set<number>();
  for (const node of doc.nodes)
    for (const id of node.children) {
      reference(doc.nodes, id, 'child node');
      check(!children.has(id), 'Node has multiple parents');
      children.add(id);
    }
  const forest = doc.nodes.flatMap((_, i) => (children.has(i) ? [] : [i]));
  let total = 0;
  while (forest.length) {
    total++;
    for (const id of doc.nodes[forest.pop()!]!.children) forest.push(id);
  }
  check(total === doc.nodes.length, 'Cycle in node graph');
  for (const scene of doc.scenes)
    for (const root of scene.nodes) {
      reference(doc.nodes, root, 'root node');
      check(!children.has(root), 'Scene root is also a child');
    }
  const roots = reference(doc.scenes, doc.scene, 'default scene').nodes;
  const queue = roots.map((index) => ({ index, parent: identity }));
  const visited = new Set<number>();
  let triangles = 0;
  const namedNodes: ModelProfile['namedNodes'] = [];
  const bounds: Bounds = {
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
  };
  while (queue.length) {
    const { index, parent } = queue.pop()!;
    check(!visited.has(index), 'Duplicate scene node');
    visited.add(index);
    const node = doc.nodes[index]!;
    if (node.name) namedNodes.push({ index, name: node.name });
    const world = compose(parent, matrices[index]!);
    if (node.mesh !== undefined)
      for (const part of meshes[node.mesh]!) {
        triangles += part.triangles;
        check(Number.isSafeInteger(triangles), 'Triangle count overflow');
        include(bounds, part.range, world);
      }
    for (const child of node.children) queue.push({ index: child, parent: world });
  }
  check(triangles > 0, 'Default scene has no triangles');
  return { bounds, triangles, namedNodes: namedNodes.sort((a, b) => a.index - b.index) };
}

export function readGlbProfile(
  bytes: Uint8Array,
  assetId: string,
  index: number,
): Result<ModelProfile> {
  const size = checkFileSize(bytes.byteLength, assetId, index);
  if (size.some((d) => d.severity === 'error')) return { ok: false, diagnostics: size };
  try {
    const { doc, bin } = readContainer(bytes);
    const { asset, extensionsUsed, extensionsRequired } = doc;
    if (asset.version !== '2.0' || (asset.minVersion !== undefined && asset.minVersion !== '2.0'))
      throw new Unsupported('Expected glTF 2.0');
    if (doc.animations.length || doc.skins.length)
      throw new Unsupported('Animations and skins are unsupported');
    const used = new Set(extensionsUsed);
    for (const ext of extensionsRequired) {
      if (!required.has(ext)) throw new Unsupported('Unsupported required extension ' + ext);
      check(used.has(ext), 'Required extension missing from extensionsUsed');
    }
    for (const ext of [
      ...used,
      ...[...doc.nodes, ...doc.textures, ...doc.meshes.flatMap((m) => m.primitives)].flatMap(
        (row) => Object.keys(row.extensions ?? {}),
      ),
    ])
      if (excluded.has(ext)) throw new Unsupported('Unsupported extension ' + ext);
    const views = validateBuffers(doc, bin);
    const textures = profileTextures(doc, bin);
    const value = ModelProfileSchema.parse({
      bytes: bytes.byteLength,
      ...sceneProfile(doc, views),
      textures,
      extensionsUsed: [...used].sort(),
      extensionsRequired: [...new Set(extensionsRequired)].sort(),
    });
    return { ok: true, value, diagnostics: [] };
  } catch (error) {
    return {
      ok: false,
      diagnostics: [
        failure(
          error instanceof Unsupported ? 'CAPABILITY_UNSUPPORTED' : 'VALUE_INVALID',
          'project',
          ['resources', 'models', index, 'path'],
          error instanceof Error ? error.message : 'Invalid model',
          'Pack a valid self-contained GLB 2.0 with embedded PNG or JPEG images and static triangle meshes. Meshopt compression is allowed.',
          { assetId },
        ),
      ],
    };
  }
}
