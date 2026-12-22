import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { compileProject, loadProjectV2 } from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';

const sites = ['upper', 'middle', 'lower'];
const gallery = (name) => resolve('fixtures/visual/gallery-' + name);
const source = async (name, id) =>
  JSON.parse(await readFile(resolve(gallery(name), 'data', id + '.geojson'), 'utf8'));

function unwrap(result) {
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  return result.value;
}

async function compile(name) {
  const project = unwrap(await loadProjectV2(gallery(name)));
  return unwrap(compileProject(project, STAGE1_CAPABILITIES));
}

it.each(['comparison', 'chapter'])(
  'gallery-%s retains local context, credit and station-day values by ID',
  async (name) => {
    const story = await compile(name);
    expect(story.basemap.provider).toBe('none');
    expect(story.scales).toMatchObject([
      {
        kind: 'numeric-size',
        unitLabel: 'm³/s',
        domain: [0, 120],
        mapping: 'sqrt-area',
      },
    ]);
    expect(story.scales[0].radiusRange[0]).toBe(0);
    const manifest = JSON.parse(await readFile(resolve(gallery(name), 'mapbard.json'), 'utf8'));
    for (const resource of manifest.resources.data) {
      expect(resource.attribution).toMatchObject({
        label: expect.stringMatching(/MapBard synthetic/),
        license: 'CC0-1.0',
      });
    }
    for (const id of ['river', 'banks']) {
      expect(await source(name, id)).toEqual(await source('three', id));
      for (const scene of story.scenes) {
        expect(scene.layers).toContainEqual(
          expect.objectContaining({ sourceId: id, technique: 'line' }),
        );
      }
    }
    for (const [id, observationLabel] of [
      ['high', 'Day one'],
      ['low', 'Day two'],
    ]) {
      const reference = (await source('three', id)).features;
      const daily = story.scenes
        .flatMap((scene) => scene.observations?.series ?? [])
        .filter((s) => s.sourceId === id);
      expect(daily.length).toBeGreaterThan(0);
      for (const series of daily) {
        expect(series.observationLabel).toBe(observationLabel);
        expect(series.points).toHaveLength(reference.length);
        for (const station of reference) {
          expect(series.points).toContainEqual({
            featureId: station.id,
            at: station.geometry.coordinates,
            value: station.properties.discharge,
          });
        }
      }
    }
  },
);

it('pairs bars and slopes by station and orders the one-day channel profile by site', async () => {
  const story = await compile('comparison');
  expect(story.layout.template).toBe('split');
  expect(story.scenes.map((s) => [s.id, s.comparison.mode, s.chart.kind])).toEqual([
    ['swipe', 'swipe', 'bar'],
    ['synced', 'synced', 'slope'],
    ['profile', 'small-multiples', 'sparkline'],
  ]);
  for (const scene of story.scenes) {
    expect(scene.comparison.panels.map((p) => p.runtimeLayerId)).toEqual(
      scene.observations.series.map((s) => s.runtimeLayerId),
    );
    expect(scene.observations.scaleId).toBe(story.scales[0].id);
  }
  const [swipe, synced, profile] = story.scenes;
  expect(swipe.comparison.initialFraction).toBe(0.5);
  for (const scene of [swipe, synced]) {
    expect(scene.chart.rows.map((row) => row.featureId)).toEqual(sites);
    expect(scene.comparison.panels.map((p) => p.id)).toEqual(['high', 'low']);
  }
  const daily = (await source('three', 'high')).features;
  const channel = (await source('three', 'river')).features[0].geometry.coordinates;
  const anchor = profile.observations.series[0].points[0].at;
  expect(channel).toContainEqual(anchor);
  expect(daily.map((g) => g.geometry.coordinates)).not.toContainEqual(anchor);
  expect(profile.chart.orderLabel).toContain('Upper → Middle → Lower');
  expect(profile.chart.rows).toEqual([
    { featureId: 'day-one', label: 'Day one · Channel profile' },
  ]);
  expect(profile.observations.series.map((s) => s.sourceId)).toEqual(sites);
  for (const series of profile.observations.series) {
    const station = daily.find((g) => g.id === series.sourceId);
    expect(series.points).toEqual([
      { featureId: 'day-one', at: anchor, value: station.properties.discharge },
    ]);
  }
});

it('keeps chapter titles separate from chart-only, comparison-only and plain scenes', async () => {
  const story = await compile('chapter');
  expect(story.layout.template).toBe('chapter');
  expect(
    story.scenes.map((s) => [s.id, s.chapter?.captureId, s.chart?.kind, s.comparison?.mode]),
  ).toEqual([
    ['chart', 'chapter:chart', 'bar', undefined],
    ['pair', 'chapter:pair', undefined, 'small-multiples'],
    ['channel', undefined, undefined, undefined],
  ]);
  expect(story.scenes[1].comparison.panels.map((p) => p.id)).toEqual(['high', 'low']);
  expect(story.scenes[2].observations).toBeUndefined();
});
