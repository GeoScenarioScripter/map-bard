import { z } from 'zod';
import { TypedFilterSchema } from './design.js';
import { modelRecord } from './models.js';
import { DigestSchema, IdSchema } from './project.js';
import type { Compiled } from './compiled.js';

// Calculation IDs are embedded in {{bind:id|...}} and used as JSON map keys.
const calculationId = IdSchema.regex(/^[^\s|{}]+$/);
const finite = z.number().finite();
const count = z.number().int().safe().nonnegative();
const numberOrNull = finite.nullable();
const reference = z.object({ sourceId: IdSchema, attribute: IdSchema }).strict();
const target = { id: calculationId, featureId: IdSchema };
const pair = { ...target, beforeSourceId: IdSchema, afterSourceId: IdSchema, attribute: IdSchema };
const snapshots = z
  .array(
    z
      .object({
        sourceId: IdSchema,
        date: z.union([z.string().date(), z.string().datetime({ offset: true })]),
      })
      .strict(),
  )
  .min(1);

export const CalculationDeclarationSchema = z
  .discriminatedUnion('op', [
    z.object({ op: z.literal('value'), ...target, ...reference.shape }).strict(),
    z.object({ op: z.literal('change'), ...pair }).strict(),
    z.object({ op: z.literal('percent-change'), ...pair }).strict(),
    z
      .object({
        op: z.literal('ratio'),
        ...target,
        numerator: reference,
        denominator: reference,
        multiplier: finite.positive().optional(),
        unit: IdSchema,
      })
      .strict(),
    z
      .object({
        op: z.literal('rank'),
        ...target,
        ...reference.shape,
        order: z.enum(['desc', 'asc']),
        filter: TypedFilterSchema.optional(),
        moeAttribute: IdSchema.optional(),
      })
      .strict(),
    z
      .object({
        op: z.literal('aggregate'),
        id: calculationId,
        sourceId: IdSchema,
        agg: z.enum(['count', 'sum', 'mean', 'min', 'max', 'median']),
        attribute: IdSchema.optional(),
        filter: TypedFilterSchema.optional(),
        groupBy: IdSchema.optional(),
      })
      .strict(),
    z
      .object({
        op: z.literal('trend'),
        ...target,
        attribute: IdSchema,
        series: z.union([
          z.object({ snapshots }).strict(),
          z
            .object({
              sourceId: IdSchema,
              timestampAttribute: IdSchema,
            })
            .strict(),
        ]),
        // Leave undersized series to PROCESS_EVIDENCE_INSUFFICIENT with availableFacts.
        minPeriods: count.positive().optional(),
      })
      .strict(),
  ])
  .superRefine((calc, ctx) => {
    if (calc.op === 'aggregate' && calc.agg !== 'count' && !calc.attribute)
      ctx.addIssue({
        code: 'custom',
        path: ['attribute'],
        message: 'Only count can omit its attribute.',
      });
  });
export type CalculationDeclaration = z.infer<typeof CalculationDeclarationSchema>;

export const CalculationsSchema = z
  .array(CalculationDeclarationSchema)
  .superRefine((entries, ctx) => {
    const ids = new Set<string>();
    entries.forEach(({ id }, index) => {
      if (ids.has(id))
        ctx.addIssue({ code: 'custom', path: [index, 'id'], message: 'Duplicate calculation ID.' });
      ids.add(id);
    });
  });

export const ScenarioSchema = z
  .object({
    relationship: z
      .object({ kind: z.enum(['comparison', 'flow', 'rank', 'ratio']) })
      .strict()
      .optional(),
    process: z
      .object({
        kind: z.enum(['change', 'trend', 'flow', 'movement']),
        temporalBasis: z.string().trim().min(1).optional(),
        illustrative: z.boolean().optional(),
      })
      .strict()
      .optional(),
    mechanism: z.enum(['descriptive', 'association', 'causal']).optional(),
  })
  .strict();
export type Scenario = z.infer<typeof ScenarioSchema>;

export const EvidenceInputSchema = z
  .object({
    sourceId: IdSchema,
    featureId: IdSchema.optional(),
    attribute: IdSchema.optional(),
    label: IdSchema,
    value: numberOrNull,
    unit: IdSchema.nullable(),
    date: IdSchema.optional(),
    sha256: DigestSchema,
    url: z
      .string()
      .url()
      .regex(/^https?:\/\//i)
      .optional(),
    qualification: z.string().optional(),
  })
  .strict();
export type EvidenceInput = z.infer<typeof EvidenceInputSchema>;

const counts = z.object({ valid: count, missing: count, invalid: count }).strict();
const rank = count.positive();
/** A lock entry also serves as the offline trace. Shorten digests only for display. */
export const CalculationResultSchema = z
  .object({
    specSha256: DigestSchema,
    op: z.enum(['value', 'change', 'percent-change', 'ratio', 'rank', 'aggregate', 'trend']),
    value: numberOrNull,
    unit: IdSchema.nullable(),
    formula: IdSchema,
    inputs: z.array(EvidenceInputSchema).min(1),
    qualifications: z.array(z.string().min(1)),
    before: finite.optional(),
    after: finite.optional(),
    change: finite.optional(),
    percent: numberOrNull.optional(),
    rank: rank.optional(),
    moe: finite.nonnegative().optional(),
    ambiguousRankRange: z.tuple([rank, rank]).optional(),
    count: count.optional(),
    counts: counts.optional(),
    groups: z
      .array(
        z
          .object({
            group: z.union([z.string(), finite, z.boolean()]),
            value: numberOrNull,
            counts,
          })
          .strict(),
      )
      .optional(),
    direction: z.enum(['increasing', 'decreasing', 'flat']).optional(),
  })
  .strict()
  .superRefine((entry, ctx) => {
    const { ambiguousRankRange: range, rank, count } = entry;
    if (
      entry.op === 'rank' &&
      (!rank ||
        !count ||
        rank > count ||
        (range && (range[0] > rank || range[1] < rank || range[1] > count)))
    )
      ctx.addIssue({
        code: 'custom',
        path: ['rank'],
        message:
          'Rank and uncertainty range must lie within the valid population and include the reported rank.',
      });
  });
export type CalculationResult = z.infer<typeof CalculationResultSchema>;
export const EvidenceCatalogSchema = modelRecord(CalculationResultSchema);
export type EvidenceCatalog = z.infer<typeof EvidenceCatalogSchema>;

export const AuthoredEvidenceSchema = z
  .object({
    credits: z.array(z.object({ path: z.string(), text: z.string() }).strict()).optional(),
    calculations: CalculationsSchema,
    results: EvidenceCatalogSchema,
    scenarios: modelRecord(ScenarioSchema),
  })
  .strict();

export const EvidenceFieldSchema = z.enum([
  'value',
  'before',
  'after',
  'change',
  'percent',
  'rank',
  'moe',
  'count',
]);
export type EvidenceField = z.infer<typeof EvidenceFieldSchema>;
const positions = {
  calculationId,
  field: EvidenceFieldSchema,
  /** Half-open UTF-16 offsets in the final reader-visible string. */
  start: count,
  end: count.positive(),
};
export const EvidenceSpanSchema = z.discriminatedUnion('surface', [
  z.object({ surface: z.literal('title'), sceneId: IdSchema, ...positions }).strict(),
  z.object({ surface: z.literal('narration'), sceneId: IdSchema, ...positions }).strict(),
  z
    .object({
      surface: z.literal('annotation'),
      sceneId: IdSchema,
      annotationId: IdSchema,
      ...positions,
    })
    .strict(),
  z.object({ surface: z.literal('legend'), scaleId: IdSchema, ...positions }).strict(),
]);
export type EvidenceSpan = z.infer<typeof EvidenceSpanSchema>;

export function validateCompiledEvidence(story: Compiled, ctx: z.RefinementCtx): void {
  const { evidenceSpans: spans = [], evidenceCatalog: catalog = {} } = story;
  if (!spans.length && !Object.keys(catalog).length) return;
  const issue = (path: (string | number)[], message: string) =>
    ctx.addIssue({ code: 'custom', path, message });
  if (story.contractVersions.project !== '0.3.0')
    issue(['contractVersions'], 'Evidence requires format 0.3.');
  const scenes = new Map(story.scenes.map((scene) => [scene.id, scene]));
  const scales = new Map(story.scales.map((scale) => [scale.id, scale]));
  const used = new Set<string>();
  const ends = new Map<string, number>();
  spans.forEach((span, index) => {
    const { calculationId: id, field, surface, start, end } = span;
    const path = ['evidenceSpans', index];
    if (!Object.hasOwn(catalog, id) || catalog[id]![field] == null)
      issue(
        [...path, 'calculationId'],
        'Reference a catalog entry with a numeric result for this field.',
      );
    used.add(id);
    const scene = surface === 'legend' ? undefined : scenes.get(span.sceneId);
    const text =
      surface === 'legend'
        ? scales.get(span.scaleId)?.title
        : surface === 'annotation'
          ? scene?.annotations.find((a) => a.id === span.annotationId)?.text
          : scene?.[surface];
    const key = JSON.stringify(
      surface === 'legend'
        ? [surface, span.scaleId]
        : [surface, span.sceneId, surface === 'annotation' ? span.annotationId : null],
    );
    if (!text || start >= end || end > text.length || start < (ends.get(key) ?? 0))
      issue(path, 'Use ordered, non-overlapping offsets within an existing reader string.');
    ends.set(key, end);
  });
  const hashes = new Map(story.input.resources.map((source) => [source.id, source.sha256]));
  const data = new Set(
    story.resources.filter((source) => source.kind === 'data').map((source) => source.id),
  );
  for (const [id, result] of Object.entries(catalog)) {
    if (!used.has(id)) issue(['evidenceCatalog', id], 'Publish only bound calculations.');
    result.inputs.forEach(({ sourceId, sha256 }, index) => {
      if (!data.has(sourceId) || hashes.get(sourceId) !== sha256)
        issue(
          ['evidenceCatalog', id, 'inputs', index],
          'Input does not match a source in the compiled snapshot.',
        );
    });
  }
}
