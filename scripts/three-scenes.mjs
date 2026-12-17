// Synthetic measurements for the V3 probes only. No external data.
import assert from 'node:assert/strict';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const PARTICLES = 10_000,
  TURBINES = 1000;
const unit = (name, unit) => ({
  name,
  unit,
  observedType: 'number',
  inferredLevel: 'ratio',
  level: 'ratio',
  role: 'quantity',
});
const feature = (id, coordinates, properties = {}, type = 'Point') => ({
  type: 'Feature',
  id,
  properties,
  geometry: { type, coordinates },
});
export const json = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n');

function river() {
  // One gauge, one full-density reach, 150 alternating horizontal segments.
  // Invert the compiler's regional metric at latitude zero. The tiny excess
  // (<0.001 slot) makes the last allocated slot fully opaque despite rounding.
  const zoom = 10,
    rows = 150,
    span = 0.39,
    height = 0.34;
  const line = Array.from({ length: rows * 2 }, (_, i) => [
    ((i % 4 === 1 || i % 4 === 2 ? 1 : -1) * span) / 2,
    (Math.floor(i / 2) * height) / (rows - 1),
  ]);
  const metres = rows * span * 111320 + height * 110540;
  const spacingAtMaxPx = (metres * 512 * 2 ** zoom) / 40075016.686 / (PARTICLES + 0.0001);
  return {
    camera: { center: [0, height / 2], zoom },
    sources: [
      { id: 'river', attributes: [], features: [feature('channel', line, {}, 'LineString')] },
      {
        id: 'gauge',
        attributes: [unit('reading', 'test units')],
        features: [feature('a', [0, 0], { reading: 1 })],
      },
    ],
    layer: {
      id: 'flow',
      sourceId: 'river',
      technique: 'flow-particles',
      particles: {
        path: ['river/channel'],
        density: { sourceId: 'gauge', attribute: 'reading', reaches: 'nearest-gauge' },
        speed: 'medium',
        spacingAtMaxPx,
      },
    },
  };
}

function farm() {
  const features = Array.from({ length: TURBINES }, (_, i) =>
    feature('site-' + i, [((i % 40) - 19.5) * 0.0012, (Math.floor(i / 40) - 12) * 0.00145], {
      height: 80,
      diameter: 116,
    }),
  );
  return {
    camera: { center: [0, 0], zoom: 13, pitch: 38 },
    sources: [{ id: 'sites', attributes: [unit('height', 'm'), unit('diameter', 'm')], features }],
    layer: {
      id: 'farm',
      sourceId: 'sites',
      technique: 'model',
      model: {
        assetId: 'turbine',
        headingDegrees: 180,
        parts: {
          tower: { heightAttribute: 'height' },
          rotor: { diameterAttribute: 'diameter', spinAxis: 'z' },
        },
      },
    },
  };
}

export async function writeProject(dir, kind) {
  await mkdir(dir, { recursive: true });
  const particles = kind === 'particles';
  const { sources, camera, layer } = particles ? river() : farm();
  const data = [];
  for (const { id, attributes, features } of sources) {
    const path = id + '.geojson';
    await json(join(dir, path), { type: 'FeatureCollection', features });
    data.push({
      id,
      attributes,
      path,
      kind: 'geojson',
      crs: 'EPSG:4326',
      featureId: { method: 'geojson-id', scope: 'source' },
      attribution: { label: 'Synthetic MapBard performance fixture' },
    });
  }
  const resources = { data, media: [] };
  if (!particles) {
    const { resource } = JSON.parse(await readFile('examples/assets/turbine.json', 'utf8'));
    await copyFile('examples/assets/turbine.glb', join(dir, resource.path));
    resources.models = [resource];
  }
  const title = particles ? '10,000 synthetic particles' : '1,000 synthetic turbines';
  const formatVersion = '0.2.0';
  await json(join(dir, 'mapbard.json'), {
    formatVersion,
    id: kind,
    title,
    intent: 'Measure loop performance.',
    basemap: { provider: 'none' },
    resources,
  });
  await json(join(dir, 'story.json'), {
    formatVersion,
    sharedScales: [],
    scenes: [
      {
        id: kind,
        title,
        narration: 'Generated test data. Motion is illustrative.',
        camera,
        annotations: [],
        layers: [layer],
      },
    ],
  });
}

export function workload(story, kind) {
  assert.equal(story.scenes.length, 1);
  const scene = story.scenes[0],
    layer = scene.layers[0];
  assert.equal(scene.id, kind);
  assert.equal(layer.backend, 'three');
  const phase = scene.motion.layers.find(
    (track) => track.property === 'phase' && track.runtimeLayerId === layer.runtimeId,
  );
  assert.equal(phase?.mode, 'loop');
  assert(phase.durationMs > 0);
  if (kind === 'particles') {
    const source = story.derived.find((d) => d.id === layer.sourceId);
    assert.equal(source.kind, 'particle-reaches');
    assert.equal(source.data.features.length, 1);
    const { properties: r, geometry } = source.data.features[0],
      p = layer.particles;
    assert.equal(r.slots, PARTICLES);
    assert.equal(r.value, p.domain[1]);
    assert(r.value > 0 && geometry.coordinates[0][1] === 0);
    const capacity =
      ((r.toMeters - r.fromMeters) * 512 * 2 ** p.referenceZoom) / 40075016.686 / p.spacingAtMaxPx;
    assert(capacity >= PARTICLES, 'The last particle must have full opacity');
    return { count: PARTICLES, durationMs: phase.durationMs };
  }
  assert.equal(layer.model.assetId, 'turbine');
  assert(layer.model.parts.some((part) => part.name === 'rotor' && part.spinAxis === 'z'));
  assert.equal(layer.model.featureIds.length, TURBINES);
  assert.equal(new Set(layer.model.featureIds).size, TURBINES);
  return { count: TURBINES, durationMs: phase.durationMs };
}

export function budgets(sizes) {
  const { core, allTiers, tiers } = sizes.budgets;
  assert.equal(tiers.length, 1);
  assert.equal(tiers[0].path, 'vendor/tier-three.js');
  for (const [budget, limit] of [
    [core, 450],
    [tiers[0], 200],
    [allTiers, 1200],
  ]) {
    assert.equal(budget.limit, limit * 1024);
    assert(budget.ok && budget.gzipBytes > 0 && budget.gzipBytes <= budget.limit);
  }
  assert.equal(allTiers.gzipBytes, core.gzipBytes + tiers[0].gzipBytes);
  return sizes.budgets;
}
