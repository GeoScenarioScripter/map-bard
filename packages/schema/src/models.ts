import { z } from 'zod';
import { AttributionSchema, DigestSchema, IdSchema, RelativePathSchema } from './project.js';

// Zod 3 drops the literal "__proto__" key while assembling a record.
// Escape that key and the escape prefix only. Keep ordinary diagnostic paths intact.
export function modelRecord<T>(value: z.ZodType<T>): z.ZodType<Record<string, T>> {
  return z.preprocess(
    (raw) =>
      raw && typeof raw === 'object' && !Array.isArray(raw)
        ? Object.fromEntries(
            Object.entries(raw).map(([key, v]) => [
              key === '__proto__' || key.startsWith('#') ? '#' + key : key,
              v,
            ]),
          )
        : raw,
    z
      .record(IdSchema, value)
      .transform((entries) =>
        Object.fromEntries(
          Object.entries(entries).map(([key, v]) => [key.startsWith('#') ? key.slice(1) : key, v]),
        ),
      ),
  ) as z.ZodType<Record<string, T>>;
}

const Nonblank = z.string().regex(/\S/);
const Count = z.number().int().safe().positive();
const Index = z.number().int().safe().nonnegative();
const Coordinate = z.number().finite();
const Vector = z.tuple([Coordinate, Coordinate, Coordinate]);
const Extensions = z
  .array(Nonblank)
  .refine(
    (entries) => entries.every((entry, i) => i === 0 || entries[i - 1]! < entry),
    'Extensions must be sorted and unique.',
  );

export const ModelAttributionSchema = AttributionSchema.extend({
  label: Nonblank,
  license: Nonblank,
  url: z
    .string()
    .url()
    .regex(/^https?:\/\//i),
}).strict();

export const ModelResourceSchema = z
  .object({
    id: IdSchema,
    kind: z.literal('glb'),
    path: RelativePathSchema.regex(/\.glb$/i).refine(
      (path) =>
        !path.includes(':') &&
        !path.includes('\\') &&
        !path.includes('\0') &&
        path.split('/').every((part) => part !== '' && part !== '.' && part !== '..'),
      'Use a project-relative GLB path.',
    ),
    attribution: ModelAttributionSchema,
  })
  .strict();

export const ModelProfileSchema = z
  .object({
    bytes: Count,
    triangles: Count,
    bounds: z
      .object({ min: Vector, max: Vector })
      .strict()
      .refine(
        ({ min, max }) => min.every((n, i) => n <= max[i]!),
        'Bounds must have min <= max on every axis.',
      ),
    namedNodes: z
      .array(z.object({ index: Index, name: IdSchema }).strict())
      .refine(
        (nodes) => nodes.every(({ index }, i) => !i || index > nodes[i - 1]!.index),
        'Sort named nodes by unique node index.',
      ),
    textures: z
      .array(
        z
          .object({
            image: Index,
            mimeType: z.enum(['image/png', 'image/jpeg']),
            width: Count,
            height: Count,
            bytes: Count,
          })
          .strict(),
      )
      .refine(
        (rows) => rows.every(({ image }, i) => image === i),
        'List each image once in image order.',
      ),
    extensionsUsed: Extensions,
    extensionsRequired: Extensions,
  })
  .strict()
  .refine(
    ({ extensionsUsed, extensionsRequired }) =>
      extensionsRequired.every((ext) => extensionsUsed.includes(ext)),
    'Required extensions must also be declared used.',
  );

export const LoadedModelSchema = z
  .object({
    resource: ModelResourceSchema,
    sha256: DigestSchema,
    profile: ModelProfileSchema,
    bytes: z.instanceof(Uint8Array) as z.ZodType<Uint8Array>,
  })
  .strict();

export const CompiledModelSchema = z
  .object({
    id: IdSchema,
    sha256: DigestSchema,
    profile: ModelProfileSchema,
    attribution: ModelAttributionSchema,
  })
  .strict();
export type ModelResource = z.infer<typeof ModelResourceSchema>;
export type ModelProfile = z.infer<typeof ModelProfileSchema>;
export type LoadedModel = z.infer<typeof LoadedModelSchema>;
export type CompiledModel = z.infer<typeof CompiledModelSchema>;

const Axis = z.enum(['x', 'y', 'z']);
const Heading = z.number().finite().min(0).lt(360);
const Part = z.union([
  z.object({ heightAttribute: IdSchema, spinAxis: Axis.optional() }).strict(),
  z.object({ diameterAttribute: IdSchema, spinAxis: Axis.optional() }).strict(),
]);
export const ModelOptionsSchema = z
  .object({
    assetId: IdSchema,
    headingDegrees: Heading.optional(),
    parts: modelRecord(Part)
      .refine((parts) => Object.keys(parts).length > 0, 'Specify at least one part or omit parts.')
      .optional(),
  })
  .strict();
export const CompiledModelLayerSchema = z
  .object({
    assetId: IdSchema,
    headingDegrees: Heading,
    parts: z
      .array(
        z
          .object({
            nodeIndex: Index,
            name: IdSchema,
            dimension: z.enum(['height', 'diameter']),
            attribute: IdSchema,
            spinAxis: Axis.optional(),
          })
          .strict(),
      )
      .refine(
        (parts) => new Set(parts.map((part) => part.nodeIndex)).size === parts.length,
        'Bind each node once.',
      ),
    /** When omitted, read the GeoJSON feature id directly. */
    featureIdProperty: IdSchema.optional(),
    featureIds: z
      .array(IdSchema)
      .min(1)
      .refine((ids) => new Set(ids).size === ids.length, 'Feature IDs must be unique.'),
  })
  .strict();
export type ModelOptions = z.infer<typeof ModelOptionsSchema>;
export type CompiledModelLayer = z.infer<typeof CompiledModelLayerSchema>;
