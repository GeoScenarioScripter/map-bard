import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, URL } from 'node:url';
import { readLocalModel } from '@mapbard/core';

const dir = fileURLToPath(new URL('./', import.meta.url));
const { resource, sha256 } = JSON.parse(
  await readFile(new URL('./turbine.json', import.meta.url), 'utf8'),
);
const model = await readLocalModel(dir, resource, 0);
assert.deepEqual(model.diagnostics, []);
assert.ok(model.ok);
assert.equal(model.value.sha256, sha256);

const { bytes, profile } = model.value;
assert.equal(profile.triangles, 188);
assert.deepEqual(profile.extensionsRequired, ['EXT_meshopt_compression', 'KHR_mesh_quantization']);
assert.equal(profile.bounds.min[1], 0);
assert.ok(Math.abs(profile.bounds.max[1] - 138) < 0.005);

const { asset, nodes, scenes, scene } = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
assert.equal(asset.extras.license, resource.attribution.license);
assert.deepEqual(scenes[scene].nodes, [0]);
assert.deepEqual(
  profile.namedNodes.map((row) => row.name),
  ['turbine', 'tower', 'nacelle', 'rotor', 'hub', 'blades'],
);
const [root, tower, nacelle, rotor] = nodes;
assert.deepEqual(root.children, [1]);
assert.equal(tower.extras.mapbard.heightM, 80);
assert.deepEqual(tower.children, [2, 3]);
assert.equal(nacelle.translation[1], 80);
assert.equal(rotor.extras.mapbard.diameterM, 116);
assert.deepEqual(rotor.children, [4, 5]);
assert.equal(rotor.translation[0], 0);
assert.equal(rotor.translation[1], 80);
assert.ok(Math.abs(rotor.translation[2] - 4.2) < 1e-5);
