import { z } from 'zod';
import type { Compiled } from './compiled.js';
import { IdSchema } from './project.js';

const label = z.string().regex(/\S/);
const panel = z.object({ id: IdSchema, runtimeLayerId: IdSchema }).strict();
const pair = z.array(panel).length(2);
export const CompiledComparisonSchema = z.discriminatedUnion('mode', [
  z
    .object({
      mode: z.literal('swipe'),
      panels: pair,
      initialFraction: z.number().finite().min(0).max(1),
    })
    .strict(),
  z.object({ mode: z.literal('synced'), panels: pair }).strict(),
  z.object({ mode: z.literal('small-multiples'), panels: z.array(panel).min(2).max(4) }).strict(),
]);

const rows = z.array(z.object({ featureId: IdSchema, label }).strict()).min(1);
export const CompiledChartSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('bar'), rows }).strict(),
  z.object({ kind: z.literal('slope'), rows }).strict(),
  z.object({ kind: z.literal('sparkline'), rows, orderLabel: label }).strict(),
]);

/** Ordered once for both surfaces. Units and qualifications live on the scale and resources.
 * A sample is keyed by (runtimeLayerId, featureId), never by the GeoJSON row offset. */
export const ObservationsSchema = z
  .object({
    scaleId: IdSchema,
    series: z
      .array(
        z
          .object({
            runtimeLayerId: IdSchema,
            sourceId: IdSchema,
            attribute: IdSchema,
            observationLabel: label,
            /** Absent for GeoJSON feature.id. MapLibre's generated row IDs are not observation IDs. */
            featureIdProperty: IdSchema.optional(),
            points: z
              .array(
                z
                  .object({
                    featureId: IdSchema,
                    at: z.tuple([
                      z.number().finite().min(-180).max(180),
                      z.number().finite().min(-90).max(90),
                    ]),
                    value: z.number().finite().nonnegative(),
                  })
                  .strict(),
              )
              .min(1),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();

export const CompiledChapterSchema = z.object({ title: label, captureId: IdSchema }).strict();
export type CompiledComparison = z.infer<typeof CompiledComparisonSchema>;
export type CompiledChart = z.infer<typeof CompiledChartSchema>;
export type Observations = z.infer<typeof ObservationsSchema>;
export type CompiledChapter = z.infer<typeof CompiledChapterSchema>;

export function chapterCaptureId(sceneId: string): string {
  return 'chapter:' + sceneId;
}

type Scene = Compiled['scenes'][number];
type Path = (string | number)[];

/** A view can only consume the resolved scene, with one camera and one area mapping. */
export function validateCompiledViews(story: Compiled, ctx: z.RefinementCtx): void {
  const chapter = story.layout.template === 'chapter';
  if (chapter && !story.scenes[0]?.chapter)
    ctx.addIssue({
      code: 'custom',
      path: ['scenes', 0, 'chapter'],
      message: 'Introduce the opening act before the first scene.',
    });
  const sceneIds = new Set(story.scenes.map((s) => s.id));
  const readings = new Map<string, Map<string, Observations['series'][number]['points'][number]>>();
  story.scenes.forEach((scene, index) => {
    const issue = (path: Path, message: string) =>
      ctx.addIssue({ code: 'custom', path: ['scenes', index, ...path], message });
    if (
      scene.chapter &&
      (!chapter ||
        scene.chapter.captureId !== chapterCaptureId(scene.id) ||
        sceneIds.has(scene.chapter.captureId))
    )
      issue(
        ['chapter'],
        'Use a separate chapter capture immediately before its scene in a chapter layout.',
      );
    const { comparison, chart, observations } = scene;
    if (!comparison && !chart) {
      if (observations) issue(['observations'], 'Remove unused view observations.');
      return;
    }
    if (!observations) {
      issue(['observations'], 'Supply the resolved observations for this view.');
      return;
    }
    if (
      comparison &&
      comparison.mode !== 'swipe' &&
      (scene.callouts.length || scene.mediaAnchors.length)
    )
      issue(['comparison'], 'Use a single map for anchored annotations and media.');
    const map = story.basemap;
    if (
      typeof map === 'string' ||
      map.projection !== 'mercator' ||
      (comparison && comparison.mode !== 'swipe' && map.provider !== 'none')
    )
      issue(
        [comparison ? 'comparison' : 'chart'],
        'Use Mercator and local flat context for synced maps and small multiples.',
      );
    const { camera, layers } = scene.motion;
    const frame = camera.keyframes[0];
    if (
      scene.camera.pitch ||
      camera.keyframes.length !== 1 ||
      frame?.pitch ||
      layers.length ||
      scene.controls.length
    )
      issue(['motion'], 'Use a fixed top-down camera without layer tracks or controls.');
    const { series, scaleId } = observations;
    const scale = story.scales.find((s) => s.id === scaleId);
    if (
      scale?.kind !== 'numeric-size' ||
      !scale.unit?.trim() ||
      scale.domain[0] !== 0 ||
      scale.radiusRange[0] !== 0 ||
      (scale.domain[1] > 0 && !scale.radiusRange[1])
    ) {
      issue(['observations', 'scaleId'], 'Use one zero-based graduated area scale.');
      return;
    }
    const targets = new Set<string>();
    const sources = new Set<string>();
    const periods = new Set<string>();
    const locations = new Map<string, readonly number[]>();
    series.forEach((item, i) => {
      const path = ['observations', 'series', i];
      const layer = scene.layers.find((l) => l.runtimeId === item.runtimeLayerId);
      if (
        !layer ||
        layer.backend !== 'maplibre' ||
        targets.has(item.runtimeLayerId) ||
        layer.sceneId !== scene.id ||
        layer.sourceId !== item.sourceId ||
        layer.attribute !== item.attribute ||
        layer.scaleId !== scaleId ||
        layer.technique !== 'graduated-symbol' ||
        layer.geometry !== 'point' ||
        item.attribute !== series[0]?.attribute ||
        !story.resources.some((r) => r.kind === 'data' && r.id === item.sourceId) ||
        !scale.memberKeys.some(
          (k) =>
            k.sceneId === scene.id &&
            k.layerId === layer.authoredLayerId &&
            k.sourceId === item.sourceId,
        )
      )
        issue(
          [...path, 'runtimeLayerId'],
          'Target a distinct local graduated point layer in the shared scale.',
        );
      targets.add(item.runtimeLayerId);
      if (sources.has(item.sourceId) || !story.input.resources.some((r) => r.id === item.sourceId))
        issue(
          [...path, 'sourceId'],
          'Use a distinct source from the input snapshot for each observation.',
        );
      sources.add(item.sourceId);
      if (periods.has(item.observationLabel.trim()))
        issue([...path, 'observationLabel'], 'Name each observation distinctly.');
      periods.add(item.observationLabel.trim());
      // An unfiltered source column must describe the same readings on every visit.
      const key = JSON.stringify([item.sourceId, item.attribute]);
      const prior = readings.get(key);
      if (!prior) readings.set(key, new Map(item.points.map((point) => [point.featureId, point])));
      else if (prior.size !== item.points.length)
        issue([...path, 'points'], 'Include the same source features in every scene.');
      const ids = new Set<string>();
      item.points.forEach(({ featureId, at, value }, j) => {
        const previous = prior?.get(featureId);
        if (
          prior &&
          (!previous ||
            previous.value !== value ||
            previous.at[0] !== at[0] ||
            previous.at[1] !== at[1])
        )
          issue(
            [...path, 'points', j],
            'Keep each source reading and location consistent across scenes.',
          );
        const expected = locations.get(featureId);
        if (
          ids.has(featureId) ||
          (i && (!expected || at[0] !== expected[0] || at[1] !== expected[1]))
        )
          issue(
            [...path, 'points', j],
            'Use unique feature IDs at matching locations across observations.',
          );
        if (value > scale.domain[1])
          issue([...path, 'points', j, 'value'], 'Use an observation within the shared domain.');
        ids.add(featureId);
        if (i === 0) locations.set(featureId, at);
      });
      if (ids.size !== locations.size) issue([...path, 'points'], 'Supply all matched points.');
    });
    scene.layers.forEach((layer, i) => {
      if (layer.filter || (!targets.has(layer.runtimeId) && !isCommonContext(layer)))
        issue(
          ['layers', i],
          'Only unfiltered series and common constant point, line or fill layers may share the scene.',
        );
    });
    if (comparison) {
      if (comparison.panels.length !== series.length)
        issue(['comparison', 'panels'], 'Use one panel per series.');
      const panels = new Set<string>();
      comparison.panels.forEach(({ id, runtimeLayerId }, i) => {
        if (panels.has(id) || series[i]?.runtimeLayerId !== runtimeLayerId)
          issue(['comparison', 'panels', i], 'Use unique panels in observation order.');
        panels.add(id);
      });
    }
    if (chart) {
      if (
        (chart.kind === 'slope' && series.length !== 2) ||
        (chart.kind === 'sparkline' && series.length < 3)
      )
        issue(
          ['chart', 'kind'],
          'Use two endpoints for slope or at least three ordered samples for sparkline.',
        );
      const seen = new Set<string>();
      chart.rows.forEach(({ featureId }, i) => {
        if (!locations.has(featureId) || seen.has(featureId))
          issue(['chart', 'rows', i, 'featureId'], 'Select a distinct matched feature.');
        seen.add(featureId);
      });
    }
  });
}

function isCommonContext(layer: Scene['layers'][number]): boolean {
  return !layer.attribute && !layer.scaleId && ['point', 'line', 'fill'].includes(layer.technique);
}
