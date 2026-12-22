import { z } from 'zod';
import { modelRecord } from './models.js';
import { IdSchema } from './project.js';

const Nonblank = z.string().regex(/\S/, 'Provide a nonblank label.');
const Panel = z.object({ id: IdSchema, layerId: IdSchema }).strict();
const Pair = z.array(Panel).length(2);

/** Panels name thematic layers in this scene. Their array order is the reading order. */
export const ComparisonSchema = z.discriminatedUnion('mode', [
  z
    .object({
      mode: z.literal('swipe'),
      panels: Pair,
      /** Proportion of the viewport initially showing the first panel. */
      initialFraction: z.number().finite().min(0).max(1),
    })
    .strict(),
  z.object({ mode: z.literal('synced'), panels: Pair }).strict(),
  z.object({ mode: z.literal('small-multiples'), panels: z.array(Panel).min(2).max(4) }).strict(),
]);

// Keep both label alternatives strict in the editor schema as well as at runtime.
function chartWith<T extends z.ZodRawShape>(labels: T) {
  const row = { ...labels, featureIds: z.array(IdSchema).min(1) };
  return z.discriminatedUnion('kind', [
    z.object({ ...row, kind: z.literal('bar'), layerIds: z.array(IdSchema).min(1) }).strict(),
    z.object({ ...row, kind: z.literal('slope'), layerIds: z.array(IdSchema).length(2) }).strict(),
    z
      .object({
        ...row,
        kind: z.literal('sparkline'),
        /** Ordered samples, with a reader-facing description of that order. */
        layerIds: z.array(IdSchema).min(3),
        orderLabel: Nonblank,
      })
      .strict(),
  ]);
}

/** Rows follow featureIds and series follow layerIds. Values come only from the named layers. */
export const ChartSchema = z.union([
  chartWith({ labelAttribute: Nonblank }),
  // Preserve literal feature IDs such as "__proto__" in the parsed label map.
  chartWith({ labels: modelRecord(Nonblank) }),
]);

/** A title stop before the associated data scene. */
export const ChapterSchema = z.object({ title: Nonblank }).strict();

export const comparisonSceneFields = {
  comparison: ComparisonSchema.optional(),
  chart: ChartSchema.optional(),
  chapter: ChapterSchema.optional(),
};

export type Comparison = z.infer<typeof ComparisonSchema>;
export type Chart = z.infer<typeof ChartSchema>;
export type Chapter = z.infer<typeof ChapterSchema>;
