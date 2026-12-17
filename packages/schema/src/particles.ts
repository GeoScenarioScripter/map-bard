import { z } from 'zod';
import { DigestSchema, IdSchema, FeatureRefSchema } from './project.js';

const Fraction = z.number().finite().min(0).max(1);
const Nonnegative = z.number().finite().nonnegative();
const Speed = z.enum(['slow', 'medium', 'fast']);
const Path = z.array(FeatureRefSchema).min(1);
const ReachRule = z.union([
  z.enum(['nearest-gauge', 'upstream-gauge', 'downstream-gauge']),
  z
    .array(z.object({ observation: IdSchema, from: Fraction, to: Fraction }).strict())
    .min(1)
    .refine(
      (rows) => rows.every(({ from, to }, i) => from < to && (!i || rows[i - 1]!.to <= from)),
      'Explicit reaches must be ordered and disjoint.',
    ),
]);

export const ParticleOptionsSchema = z
  .object({
    path: Path,
    reverse: z.boolean().optional(),
    density: z.object({ sourceId: IdSchema, attribute: IdSchema, reaches: ReachRule }).strict(),
    spacingAtMaxPx: z.number().finite().positive().optional(),
    speed: Speed.optional(),
  })
  .strict();

export const CompiledParticlesSchema = z
  .object({
    domain: z.tuple([z.literal(0), Nonnegative]),
    unit: z.string().regex(/\S/),
    referenceZoom: z.number().finite(),
    spacingAtMaxPx: z.number().finite().positive(),
    speed: Speed,
    legend: z.string().regex(/\S/),
    fromRuntimeId: IdSchema.optional(),
  })
  .strict();

export const PARTICLE_SLOT_LIMIT = 50_000;
const Interval = { fromMeters: Nonnegative, toMeters: Nonnegative };
const ReachFeatureSchema = z
  .object({
    type: z.literal('Feature'),
    id: IdSchema,
    geometry: z
      .object({
        type: z.literal('LineString'),
        coordinates: z
          .array(
            z.tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-90).max(90)]),
          )
          .min(2),
      })
      .strict(),
    properties: z
      .object({
        observationId: IdSchema,
        ...Interval,
        value: Nonnegative,
        beforeValue: Nonnegative.optional(),
        slots: z.number().int().safe().min(0).max(PARTICLE_SLOT_LIMIT),
        seed: Fraction.lt(1),
      })
      .strict(),
  })
  .strict();

export const ParticleSourceSchema = z
  .object({
    id: IdSchema,
    kind: z.literal('particle-reaches'),
    inputs: z.array(z.object({ sourceId: IdSchema, sha256: DigestSchema }).strict()).min(1),
    parameters: z
      .object({
        path: Path,
        reverse: z.boolean(),
        rule: ReachRule,
        densitySourceId: IdSchema,
        attribute: IdSchema,
        beforeSourceId: IdSchema.optional(),
        totalMeters: z.number().finite().positive(),
        bridges: z.array(z.object(Interval).strict()),
        gaugeOffsets: z.array(
          z.object({ observationId: IdSchema, offsetMeters: Nonnegative }).strict(),
        ),
      })
      .strict(),
    data: z
      .object({ type: z.literal('FeatureCollection'), features: z.array(ReachFeatureSchema) })
      .strict(),
  })
  .strict()
  .superRefine(({ parameters: p, data }, ctx) => {
    const ids = new Set<string>();
    let end = 0;
    data.features.forEach(({ id, properties: r }, index) => {
      if (
        ids.has(id) ||
        r.fromMeters < end ||
        r.fromMeters >= r.toMeters ||
        r.toMeters > p.totalMeters ||
        (p.beforeSourceId !== undefined) !== (r.beforeValue !== undefined)
      )
        ctx.addIssue({
          code: 'custom',
          path: ['data', 'features', index],
          message:
            'Use unique reach IDs, ordered disjoint distances along the path and consistent before values.',
        });
      ids.add(id);
      end = r.toMeters;
    });
    if (
      p.bridges.some(
        (b, i) =>
          b.toMeters > p.totalMeters ||
          b.fromMeters >= b.toMeters ||
          (i > 0 && b.fromMeters < p.bridges[i - 1]!.toMeters),
      )
    )
      ctx.addIssue({
        code: 'custom',
        path: ['parameters', 'bridges'],
        message: 'Bridges must be ordered disjoint intervals on the path.',
      });
  });
export type ParticleSource = z.infer<typeof ParticleSourceSchema>;
export type ParticleOptions = z.infer<typeof ParticleOptionsSchema>;
export type CompiledParticles = z.infer<typeof CompiledParticlesSchema>;
