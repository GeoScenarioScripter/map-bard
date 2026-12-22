import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parseCompiled } from '@mapbard/schema';
import { chartData } from './chart.js';
import { hitTest } from './map.js';

const file = new URL('../../../../fixtures/v4-foundation/compiled.expected.json', import.meta.url);
const parsed = parseCompiled(JSON.parse(readFileSync(file, 'utf8')));
if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
const story = parsed.value;
const scene = (id: string) => story.scenes.find((s) => s.id === id)!;

it('pairs reordered measurements by station with exact text, map targets and linear bar lengths', () => {
  const { rows, series } = chartData(story, scene('swipe'));
  expect(rows.map((row) => row.name)).toEqual([
    'Point of Rocks. 2024-10-01, 23,600 ft³/s. 2025-10-01, 2,020 ft³/s',
    'Hancock. 2024-10-01, 5,580 ft³/s. 2025-10-01, 580 ft³/s',
    'Little Falls. 2024-10-01, 17,300 ft³/s. 2025-10-01, 1,800 ft³/s',
  ]);
  expect(series[1]?.qualification).toContain('not a trend');
  expect(rows[0]?.samples[1]).toMatchObject({
    sourceId: 'potomac-2025',
    runtimeLayerId: 'mb:5:swipe:7:marks-1',
    panelId: 'panel-1',
    fraction: 2020 / 23600,
  });
  const slope = chartData(story, scene('slope')).rows;
  expect(slope.map((row) => row.name)).toEqual(rows.map((row) => row.name));
  expect(slope[0]?.samples[1]?.runtimeLayerId).not.toEqual(rows[0]?.samples[1]?.runtimeLayerId);
  expect(slope[0]?.samples[1]?.panelId).toBeUndefined();
});

it('retains reverse trial order, zero values, and the full domain even for a row subset', () => {
  const { rows } = chartData(story, scene('trials'));
  expect(rows[0]?.samples.map((m) => [m.sourceId, m.fraction])).toEqual([
    ['trial-2', 1],
    ['trial-1', 1.23456789 / 2],
    ['trial-0', 0],
  ]);
  const subset = structuredClone(scene('swipe'));
  subset.chart!.rows = subset.chart!.rows.slice(1);
  expect(chartData(story, subset).rows[0]?.samples[0]?.fraction).toEqual(5580 / 23600);
});

it('rejects missing chart or shared scale', () => {
  expect(() => chartData(story, scene('synced'))).toThrow(/Missing chart/);
  expect(() => chartData({ ...story, scales: [] }, scene('swipe'))).toThrow(/Missing chart/);
});

it('picks the top visible measurement, including the outer rim of the larger symbol', () => {
  const base = { featureId: 'USGS-01638500', layerId: 'first', x: 24, y: 50, radius: 16 };
  const top = { ...base, layerId: 'second', radius: 4 };
  const symbols = [base, top];
  expect(hitTest(symbols, 24, 50)).toBe(top);
  expect(hitTest(symbols, 24, 66)).toBe(base);
  expect(hitTest(symbols, 24, 66.1)).toBeUndefined();
});
