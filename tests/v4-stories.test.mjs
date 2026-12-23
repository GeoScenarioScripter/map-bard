import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { compileProject, loadProjectV2, refreshProjectLock } from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';

const json = async (path) => JSON.parse(await readFile(path, 'utf8'));
const oracle = await json(resolve('fixtures/potomac-change/method-case.json'));

function unwrap(result) {
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  return result.value;
}

async function compile(root) {
  return compileProject(unwrap(await loadProjectV2(root)), STAGE1_CAPABILITIES);
}

// Read the two published collections independently of the compiler. Neither the
// GeoJSON feature order nor the point order in a compiled series defines a pair.
async function readings(root, date) {
  const { features } = await json(join(root, 'data', 'potomac-' + date + '.geojson'));
  expect(features).toHaveLength(oracle.rows.length);
  return new Map(features.map((feature) => [feature.id, feature]));
}

it.each(['potomac', 'potomac-night'])(
  '%s pairs the six station days on one top-down swipe and bar scale',
  async (name) => {
    const root = resolve('examples/projects', name);
    const story = unwrap(await compile(root));
    expect(story.scenes.map((scene) => scene.id)).toEqual([
      'context-2024',
      'compare-2025',
      'inspect-gauges',
      'limits',
      'scope',
    ]);
    const scene = story.scenes[2];
    expect(scene.camera.pitch ?? 0).toBe(0);
    expect(scene.comparison).toMatchObject({ mode: 'swipe', initialFraction: 0.5 });
    expect(scene.chart).toEqual({
      kind: 'bar',
      rows: oracle.rows.map(({ stationId, stationName }) => ({
        featureId: stationId,
        label: stationName,
      })),
    });
    const { scaleId, series } = scene.observations;
    expect(story.scales.find((scale) => scale.id === scaleId)).toMatchObject({
      kind: 'numeric-size',
      mapping: 'sqrt-area',
      domain: [0, 23600],
      unit: oracle.method.unit,
      unitLabel: 'ft³/s',
    });
    expect(series.map((s) => s.observationLabel)).toEqual(oracle.method.dates);
    for (const [i, panel] of scene.comparison.panels.entries()) {
      const date = oracle.method.dates[i];
      const daily = await readings(root, date);
      const layer = scene.layers.find((l) => l.runtimeId === panel.runtimeLayerId);
      const sample = series[i];
      expect(layer).toMatchObject({
        scaleId,
        sourceId: sample.sourceId,
        technique: 'graduated-symbol',
      });
      expect(sample.runtimeLayerId).toBe(panel.runtimeLayerId);
      expect(sample.points).toHaveLength(daily.size);
      for (const row of oracle.rows) {
        const observation = row.observations[i];
        const { properties, geometry } = daily.get(row.stationId);
        expect(properties).toMatchObject({
          station_id: row.stationId,
          station_name: row.stationName,
          station_day: date,
          unit: oracle.method.unit,
          observation_id: observation.observationId,
          daily_mean_discharge: i === 0 ? row.before : row.after,
        });
        expect(sample).toMatchObject({
          sourceId: observation.sourceId,
          attribute: observation.attribute,
        });
        expect(sample.points).toContainEqual({
          featureId: row.stationId,
          at: geometry.coordinates,
          value: properties.daily_mean_discharge,
        });
      }
    }
  },
);

it('selects each station after reordering 2025 and rejects swapped feature or station IDs', async () => {
  const original = resolve('examples/projects/potomac');
  const root = await mkdtemp(join(tmpdir(), 'mapbard-stations-'));
  try {
    const manifest = await json(join(original, 'mapbard.json'));
    const sources = manifest.resources.data.filter((source) =>
      oracle.method.dates.includes(source.observationLabel),
    );
    manifest.resources = { data: sources, media: [] };
    await writeFile(join(root, 'mapbard.json'), JSON.stringify(manifest));
    for (const date of oracle.method.dates) {
      const file = 'data/potomac-' + date + '.geojson';
      await cp(join(original, file), join(root, file));
    }
    const path = join(root, 'data/potomac-2025-10-01.geojson');
    const data = await json(path);
    data.features.reverse();
    await writeFile(path, JSON.stringify(data));
    const storyPath = join(root, 'story.json');
    const story = await json(join(original, 'story.json'));
    // Isolate the comparison so a corrupted ID reaches its join instead of
    // failing first in the earlier particle transition.
    const inspect = story.scenes.find((scene) => scene.id === 'inspect-gauges');
    inspect.layers = inspect.layers.filter((layer) => inspect.chart.layerIds.includes(layer.id));
    story.scenes = [inspect];
    story.sharedScales = story.sharedScales.filter((scale) => scale.visualVariable === 'size');
    for (const row of oracle.rows) {
      inspect.chart.featureIds = [row.stationId];
      await writeFile(storyPath, JSON.stringify(story));
      unwrap(await refreshProjectLock(root));
      const scene = unwrap(await compile(root)).scenes[0];
      expect(scene.chart.rows).toEqual([{ featureId: row.stationId, label: row.stationName }]);
      expect(
        scene.observations.series.map(
          (s) => s.points.find((p) => p.featureId === row.stationId).value,
        ),
      ).toEqual([row.before, row.after]);
    }
    for (const field of ['id', 'station_id']) {
      const changed = globalThis.structuredClone(data);
      const [a, b] = changed.features;
      if (field === 'id') [a.id, b.id] = [b.id, a.id];
      else
        [a.properties.station_id, b.properties.station_id] = [
          b.properties.station_id,
          a.properties.station_id,
        ];
      await writeFile(path, JSON.stringify(changed));
      unwrap(await refreshProjectLock(root));
      const failed = await compile(root);
      expect(failed.ok).toBe(false);
      expect(failed.diagnostics).toContainEqual(
        expect.objectContaining({
          code: 'REFERENCE_AMBIGUOUS',
          path: ['scenes', 0, 'comparison', 'panels', 1, 'layerId'],
          ids: expect.objectContaining({
            sceneId: 'inspect-gauges',
            sourceId: 'potomac-2025',
            featureId: a.id,
          }),
        }),
      );
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
