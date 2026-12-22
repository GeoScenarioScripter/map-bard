import { describe, expect, it } from 'vitest';
import {
  ChapterSchema,
  ChartSchema,
  ComparisonSchema,
  SceneSchema,
  StoryV2Schema,
  storyJsonSchema,
} from './index.js';

const panels = [
  { id: 'before', layerId: 'gauges-2024' },
  { id: 'after', layerId: 'gauges-2025' },
];
const comparison = { mode: 'swipe', panels, initialFraction: 0.5 };
const bar = {
  kind: 'bar',
  layerIds: panels.map(({ layerId }) => layerId),
  featureIds: ['USGS-01613000', 'USGS-01638500', 'USGS-01646500'],
  labelAttribute: 'station_name',
};
const chapter = { title: 'Two days on the river' };

describe('authored comparison, linked chart and chapter contracts', () => {
  it('preserves the optional fields independently and together through both scene schemas', () => {
    for (const fields of [
      {},
      { comparison },
      { chart: bar },
      { chapter },
      { comparison, chart: bar, chapter },
    ]) {
      const scene = {
        id: 'inspect-gauges',
        title: 'Gauges',
        narration: '',
        camera: { center: [0, 0], zoom: 2 },
        ...fields,
      };
      const story = {
        formatVersion: '0.2.0',
        scenes: [
          {
            ...scene,
            layers: panels.map(({ layerId }) => ({
              id: layerId,
              sourceId: layerId,
              technique: 'graduated-symbol',
              encode: { attribute: 'daily_mean_discharge', visualVariable: 'size' },
            })),
            annotations: [],
          },
        ],
        sharedScales: [],
      };
      expect(StoryV2Schema.parse(story)).toStrictEqual(story);
      const internal = {
        ...scene,
        layers: story.scenes[0]!.layers.map(({ sourceId, ...layer }) => ({
          ...layer,
          dataSourceId: sourceId,
        })),
        content: {},
        discourse: { narrativeRole: 'compare', emphasis: 'high', readerAgency: 'guided' },
      };
      expect(SceneSchema.parse(internal)).toStrictEqual(internal);
    }
  });

  it('requires the correct panel count and reserves the fraction for swipe', () => {
    for (const initialFraction of [0, 1, 0.5, -1, 1.1, Infinity, NaN, undefined]) {
      expect(ComparisonSchema.safeParse({ ...comparison, initialFraction }).success).toBe(
        initialFraction === 0 || initialFraction === 1 || initialFraction === 0.5,
      );
    }
    for (const mode of ['swipe', 'synced', 'small-multiples']) {
      for (const length of [1, 2, 3, 4, 5]) {
        const panels = Array.from({ length }, (_, i) => ({ id: String(i), layerId: String(i) }));
        const input = mode === 'swipe' ? { ...comparison, panels } : { mode, panels };
        expect(ComparisonSchema.safeParse(input).success).toBe(
          length === 2 || (mode === 'small-multiples' && (length === 3 || length === 4)),
        );
      }
      expect(ComparisonSchema.safeParse({ ...comparison, mode }).success).toBe(mode === 'swipe');
    }
    expect(
      ComparisonSchema.safeParse({ ...comparison, panels: [{ ...panels[0], value: 9 }, panels[1]] })
        .success,
    ).toBe(false);
  });

  it('accepts explicit row labels without losing special feature IDs', () => {
    const featureIds = ['__proto__', '#__proto__', 'constructor'];
    const chart = {
      kind: 'bar',
      layerIds: ['gauges'],
      featureIds,
      labels: Object.fromEntries(featureIds.map((id, i) => [id, 'Station ' + i])),
    };
    expect(ChartSchema.parse(chart)).toStrictEqual(chart);
  });

  it('requires ordered layer references, readable labels and no authored measurements', () => {
    const slope = { ...bar, kind: 'slope' };
    const sparkline = {
      ...bar,
      kind: 'sparkline',
      layerIds: ['a', 'b', 'c'],
      orderLabel: 'Date, oldest first',
    };
    expect(ChartSchema.parse(slope)).toEqual(slope);
    expect(ChartSchema.parse(sparkline)).toEqual(sparkline);
    for (const invalid of [
      { ...bar, featureIds: [] },
      { ...bar, layerIds: [] },
      { ...bar, labelAttribute: ' ' },
      { ...bar, labelAttribute: undefined },
      { ...bar, labels: {} },
      { ...bar, values: [1, 2] },
      { ...bar, orderLabel: 'Year' },
      { ...slope, layerIds: ['a'] },
      { ...slope, layerIds: ['a', 'b', 'c'] },
      { ...sparkline, layerIds: ['a', 'b'] },
      { ...sparkline, orderLabel: undefined },
      { ...sparkline, orderLabel: ' \t' },
    ])
      expect(ChartSchema.safeParse(invalid).success).toBe(false);
    expect(ChapterSchema.safeParse({ title: '\n ' }).success).toBe(false);
    expect(ChapterSchema.safeParse({ ...chapter, id: 'shadow' }).success).toBe(false);
  });

  it('publishes matching structural limits in the story JSON Schema', () => {
    const schema = storyJsonSchema();
    const path = ['definitions', 'story.json', 'properties', 'scenes', 'items', 'properties'];
    expect(schema).toHaveProperty(
      [...path, 'comparison', 'anyOf'],
      [
        expect.objectContaining({
          additionalProperties: false,
          properties: expect.objectContaining({
            initialFraction: { type: 'number', minimum: 0, maximum: 1 },
            panels: expect.objectContaining({ minItems: 2, maxItems: 2 }),
          }),
        }),
        expect.objectContaining({ additionalProperties: false, required: ['mode', 'panels'] }),
        expect.objectContaining({
          properties: expect.objectContaining({
            panels: expect.objectContaining({ minItems: 2, maxItems: 4 }),
          }),
        }),
      ],
    );
    for (const [index, label] of ['labelAttribute', 'labels'].entries()) {
      const variants = [...path, 'chart', 'anyOf', String(index), 'anyOf'];
      expect(schema).toHaveProperty(
        [...variants, '0', 'required'],
        expect.arrayContaining([label]),
      );
      expect(schema).toHaveProperty(
        [...variants, '1', 'properties', 'layerIds'],
        expect.objectContaining({ minItems: 2, maxItems: 2 }),
      );
      expect(schema).toHaveProperty([...variants, '2', 'properties', 'layerIds', 'minItems'], 3);
      expect(schema).toHaveProperty(
        [...variants, '2', 'required'],
        expect.arrayContaining(['orderLabel']),
      );
    }
    expect(schema).toHaveProperty([...path, 'chapter', 'required'], ['title']);
  });
});
