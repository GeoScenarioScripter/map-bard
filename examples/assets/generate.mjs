// Original MapBard CC0 turbine geometry, adapted from the 1.2C prototype.
// All lengths are metres in glTF space (+Y up, +Z forward).
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile, writeFile } from 'node:fs/promises';
import { argv } from 'node:process';
import { URL } from 'node:url';
import { pack } from '../../out/turbine-tools/node_modules/gltfpack/library.js';

const hubHeight = 80;
const diameter = 116;

function makeTower() {
  const points = [];
  const ring = (i, radius, y) => {
    const angle = (2 * Math.PI * i) / 32;
    return [radius * Math.sin(angle), y, radius * Math.cos(angle)];
  };
  for (let i = 0; i < 32; i++) {
    const a = ring(i, 2.15, 0),
      b = ring(i + 1, 2.15, 0);
    const c = ring(i + 1, 1.35, hubHeight),
      d = ring(i, 1.35, hubHeight);
    points.push(a, b, c, a, c, d, [0, 0, 0], b, a, [0, hubHeight, 0], d, c);
  }
  return points;
}

// Six outward faces in counterclockwise order. The upper rectangle
// can be narrower and thinner than the lower one for the blades.
function box(bottom, top, width, depth, tipWidth = width, tipDepth = depth) {
  const corners = (y, x, z) => [
    [-x, y, z],
    [x, y, z],
    [x, y, -z],
    [-x, y, -z],
  ];
  const lo = corners(bottom, width / 2, depth / 2);
  const hi = corners(top, tipWidth / 2, tipDepth / 2);
  const points = [];
  function quad(a, b, c, d) {
    points.push(a, b, c, a, c, d);
  }
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad(lo[i], lo[j], hi[j], hi[i]);
  }
  quad(...hi);
  quad(...lo.reverse());
  return points;
}

function makeBlades() {
  const blade = box(1.55, Math.sqrt((diameter / 2) ** 2 - 0.45 ** 2), 3.6, 0.7, 0.9, 0.18);
  return [0, 1, 2].flatMap((i) => {
    const angle = (2 * Math.PI * i) / 3;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    return blade.map(([x, y, z]) => [c * x - s * y, s * x + c * y, z]);
  });
}

function normal(a, b, c) {
  const [x, y, z] = b.map((v, i) => v - a[i]);
  const [u, v, w] = c.map((n, i) => n - a[i]);
  const n = [y * w - z * v, z * u - x * w, x * v - y * u];
  return n.map((value) => value / Math.hypot(...n));
}

// Feed the packer unindexed triangles. It welds matching vertices,
// builds index buffers and writes the final self-contained GLB.
function turbine() {
  const chunks = [],
    bufferViews = [],
    accessors = [];
  let byteLength = 0;
  function add(points) {
    const data = Buffer.from(new Float32Array(points.flat()).buffer);
    const id = chunks.length;
    chunks.push(data);
    bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: data.length });
    byteLength += data.length;
    const axis = (fn) => [0, 1, 2].map((i) => Math.fround(fn(...points.map((p) => p[i]))));
    accessors.push({
      bufferView: id,
      componentType: 5126,
      count: points.length,
      type: 'VEC3',
      min: axis(Math.min),
      max: axis(Math.max),
    });
    return id;
  }
  const meshes = [makeTower(), box(-2.4, 1.6, 3.6, 11.2), box(-1.6, 1.6, 3.2, 4), makeBlades()].map(
    (points) => {
      const normals = [];
      for (let i = 0; i < points.length; i += 3) {
        const n = normal(points[i], points[i + 1], points[i + 2]);
        normals.push(n, n, n);
      }
      const attributes = { POSITION: add(points), NORMAL: add(normals) };
      return { primitives: [{ attributes, material: 0 }] };
    },
  );
  return {
    asset: { version: '2.0', extras: { license: 'CC0-1.0' } },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      { name: 'turbine', children: [1] },
      { name: 'tower', mesh: 0, children: [2, 3], extras: { mapbard: { heightM: hubHeight } } },
      { name: 'nacelle', mesh: 1, translation: [0, hubHeight, -1.9] },
      {
        name: 'rotor',
        children: [4, 5],
        translation: [0, hubHeight, 4.2],
        extras: { mapbard: { diameterM: diameter } },
      },
      { name: 'hub', mesh: 2 },
      { name: 'blades', mesh: 3 },
    ],
    meshes,
    materials: [
      {
        pbrMetallicRoughness: {
          baseColorFactor: [0.9, 0.91, 0.92, 1],
          metallicFactor: 0,
          roughnessFactor: 0.9,
        },
      },
    ],
    accessors,
    bufferViews,
    buffers: [
      {
        byteLength,
        uri: 'data:application/octet-stream;base64,' + Buffer.concat(chunks).toString('base64'),
      },
    ],
  };
}

const input = Buffer.from(JSON.stringify(turbine()));
let result;
await pack(['-i', 'turbine.gltf', '-o', 'turbine.glb', '-c', '-kn', '-ke', '-vpf'], {
  read: () => input,
  write: (_, bytes) => {
    result = Buffer.from(bytes);
  },
});
assert.ok(result);
const file = new URL('./turbine.glb', import.meta.url);
if (argv[2] === '--check') {
  assert.ok(result.equals(await readFile(file)), 'Generated turbine differs from committed GLB');
} else {
  assert.equal(argv.length, 2, 'Usage: node examples/assets/generate.mjs [--check]');
  await writeFile(file, result);
}
