import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { compileProject, loadProjectV2 } from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';

function unwrap(result) {
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  return result.value;
}

async function compile(name) {
  const root = resolve('examples/projects', name);
  const project = unwrap(await loadProjectV2(root));
  const story = unwrap(compileProject(project, STAGE1_CAPABILITIES));
  const json = async (file) => JSON.parse(await readFile(join(root, file), 'utf8'));
  return { story, json };
}

it.each(['potomac', 'potomac-night'])(
  '%s carries the same reaches through the discharge change',
  async (name) => {
    const { story, json } = await compile(name);
    const authored = await json('story.json');
    const route = authored.scenes[0].motion.camera.find((step) => step.preset === 'fly-along');
    expect(route.feature).toHaveLength(21);
    const flow = story.scenes.flatMap((s) => s.layers.filter((l) => l.particles));
    expect(flow.map((l) => l.sceneId)).toEqual(['context-2024', 'compare-2025']);
    expect(flow[1].particles.fromRuntimeId).toBe(flow[0].runtimeId);
    const sources = flow.map((layer) => story.derived.find((s) => s.id === layer.sourceId));
    for (const [i, source] of sources.entries()) {
      const year = 2024 + i;
      expect(source.parameters).toMatchObject({
        path: route.feature,
        reverse: route.reverse ?? false,
        rule: 'nearest-gauge',
        densitySourceId: 'potomac-' + year,
        attribute: 'daily_mean_discharge',
      });
      expect(flow[i].particles).toMatchObject({ unit: 'ft^3/s', domain: [0, 23600] });
      const gauges = await json('data/potomac-' + year + '-10-01.geojson');
      const readings = new Map(
        gauges.features.map((f) => [f.id, f.properties.daily_mean_discharge]),
      );
      expect(source.data.features).toHaveLength(3);
      for (const { properties: p } of source.data.features) {
        expect(p.value).toBe(readings.get(p.observationId));
        expect(p.slots).toBeGreaterThan(0);
        readings.delete(p.observationId);
      }
      expect(readings.size).toBe(0);
    }
    for (const [index, reach] of sources[0].data.features.entries()) {
      const { value, ...identity } = reach.properties;
      const after = sources[1].data.features[index];
      expect(after.properties).toMatchObject({ ...identity, beforeValue: value });
      expect(after.properties.value).toBeLessThan(value);
    }
    const morphs = story.scenes[1].motion.layers.filter((t) => t.property === 'morph');
    expect(morphs).toHaveLength(2);
    const timing = morphs.map((t) => [t.mode, t.range, t.durationMs, t.keyframes]);
    expect(timing[1]).toEqual(timing[0]);
  },
);

it('compares one credited turbine per site at the same ground scale', async () => {
  const { story, json } = await compile('allegheny-front');
  const data = await json('data/turbines.geojson');
  const sites = new Map(data.features.map((f) => [f.id, f]));
  const closeups = story.scenes.filter((s) => s.layers.some((l) => l.model));
  expect(closeups).toHaveLength(3);
  const metresPerPixel = [];
  const dimensions = [];
  for (const scene of closeups) {
    const { model } = scene.layers.find((l) => l.model);
    expect(model.featureIds).toHaveLength(1);
    const [id] = model.featureIds;
    const site = sites.get(id);
    expect(site).toBeDefined();
    sites.delete(id);
    expect(model.parts).toMatchObject([
      { name: 'tower', attribute: 't_hh', dimension: 'height' },
      { name: 'rotor', attribute: 't_rd', dimension: 'diameter', spinAxis: 'z' },
    ]);
    dimensions.push([site.properties.t_hh, site.properties.t_rd]);
    const { center, zoom, pitch, bearing } = scene.camera;
    expect([pitch, bearing]).toEqual([closeups[0].camera.pitch, closeups[0].camera.bearing]);
    metresPerPixel.push(
      (2 * Math.PI * 6371008.8 * Math.cos((center[1] * Math.PI) / 180)) / (512 * 2 ** zoom),
    );
  }
  expect(sites.size).toBe(0);
  expect(dimensions).toEqual([
    [65, 70.5],
    [80, 116],
    [117, 158],
  ]);
  expect(Math.max(...metresPerPixel) / Math.min(...metresPerPixel)).toBeLessThan(1.001);
  expect(story.models[0].attribution.license).toBe('CC0-1.0');
});
