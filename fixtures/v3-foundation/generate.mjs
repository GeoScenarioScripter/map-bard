// Synthetic GLB fixture generator. The optional compression tool is used only here.
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { URL, pathToFileURL } from 'node:url';
import { argv } from 'node:process';

const { MeshoptEncoder, MeshoptDecoder } = await import(pathToFileURL(argv[2]).href);
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const u32 = (n, little = true) => {
  const b = Buffer.alloc(4);
  if (little) b.writeUInt32LE(n);
  else b.writeUInt32BE(n);
  return b;
};
function pngChunk(kind, data) {
  const body = Buffer.concat([Buffer.from(kind), data]);
  let crc = -1;
  for (const b of body) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return Buffer.concat([u32(data.length, false), body, u32(~crc >>> 0, false)]);
}
const png = Buffer.concat([
  Buffer.from('89504e470d0a1a0a', 'hex'),
  pngChunk('IHDR', Buffer.concat([u32(2, false), u32(2, false), Buffer.from([8, 6, 0, 0, 0])])),
  pngChunk(
    'IDAT',
    deflateSync(
      Buffer.from([0, 255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 0, 255, 255, 255, 255, 0, 255]),
      { level: 0 },
    ),
  ),
  pngChunk('IEND', Buffer.alloc(0)),
]);
const pad = (bytes, fill = 0) =>
  Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, fill)]);
const ext = 'EXT_meshopt_compression';
function make(packed) {
  const views = [];
  let bin = Buffer.alloc(0);
  let fallback = 0;
  function add(bytes, byteStride, mode) {
    const row = { buffer: 0, byteOffset: bin.length, byteLength: bytes.length };
    let payload = bytes;
    if (packed && mode) {
      payload = MeshoptEncoder.encodeGltfBuffer(bytes, 3, byteStride, mode);
      const check = Buffer.alloc(bytes.length);
      MeshoptDecoder.decodeGltfBuffer(check, 3, byteStride, payload, mode);
      if (!bytes.equals(check)) throw Error('Meshopt round trip failed');
      row.extensions = {
        [ext]: {
          buffer: 0,
          byteOffset: bin.length,
          byteLength: payload.length,
          byteStride,
          count: 3,
          mode,
        },
      };
      row.buffer = 1;
      row.byteOffset = fallback;
      fallback += bytes.length;
    }
    bin = Buffer.concat([bin, pad(payload)]);
    views.push(row);
  }
  add(Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer), 12, 'ATTRIBUTES');
  add(Buffer.from(new Float32Array([0, 0, 1, 0, 0, 1]).buffer), 8, 'ATTRIBUTES');
  add(Buffer.from(new Uint16Array([0, 1, 2]).buffer), 2, 'TRIANGLES');
  add(png);
  const extensions = packed ? [ext] : [];
  const json = {
    asset: { version: '2.0', copyright: 'Synthetic fixture, CC0-1.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'panel', mesh: 0 }],
    meshes: [
      { primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material: 0 }] },
    ],
    materials: [
      {
        doubleSided: true,
        pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0 },
      },
    ],
    textures: [{ source: 0 }],
    images: [{ bufferView: 3, mimeType: 'image/png' }],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: 'VEC3',
        min: [0, 0, 0],
        max: [1, 1, 0],
      },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' },
      { bufferView: 2, componentType: 5123, count: 3, type: 'SCALAR' },
    ],
    buffers: [{ byteLength: bin.length }],
    bufferViews: views,
  };
  if (packed) {
    json.buffers.push({ byteLength: fallback, extensions: { [ext]: { fallback: true } } });
    json.extensionsUsed = extensions;
    json.extensionsRequired = extensions;
  }
  const text = pad(Buffer.from(JSON.stringify(json)), 32);
  const glb = Buffer.concat([
    Buffer.from('glTF'),
    u32(2),
    u32(28 + text.length + bin.length),
    u32(text.length),
    Buffer.from('JSON'),
    text,
    u32(bin.length),
    u32(0x004e4942),
    bin,
  ]);
  const stem = packed ? 'panel-meshopt' : 'panel';
  const resource = {
    id: 'panel',
    kind: 'glb',
    path: stem + '.glb',
    attribution: {
      label: 'Synthetic textured triangle',
      license: 'CC0-1.0',
      url: 'https://example.org/synthetic-panel',
    },
  };
  const sha256 = 'sha256:' + createHash('sha256').update(glb).digest('hex');
  const profile = {
    bytes: glb.length,
    triangles: 1,
    bounds: { min: [0, 0, 0], max: [1, 1, 0] },
    namedNodes: [{ index: 0, name: 'panel' }],
    textures: [{ image: 0, mimeType: 'image/png', width: 2, height: 2, bytes: png.length }],
    extensionsUsed: extensions,
    extensionsRequired: extensions,
  };
  writeFileSync(new URL(resource.path, import.meta.url), glb);
  writeFileSync(
    new URL(stem + '.json', import.meta.url),
    JSON.stringify({ resource, sha256, profile }, null, 2) + '\n',
  );
}
make(false);
make(true);
