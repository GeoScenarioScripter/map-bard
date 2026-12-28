import { z } from 'zod';
import { comparisonSceneFields } from './comparison.js';
import { modelRecord, ModelProfileSchema, ModelResourceSchema } from './models.js';
import {
  AnnotationSchema,
  LayerConstantSchema,
  SharedScaleSchema,
  TypedFilterSchema,
} from './design.js';
import {
  CameraSchema,
  ClassificationMethodSchema,
  ContentDimensionsSchema,
  ControlSchema,
  DiscourseDimensionsSchema,
  LayerBindingSchema,
  LngLatSchema,
  MaxRadiusSchema,
  MediaAnchorSchema,
  SceneMediaSchema,
  VISUAL_VARIABLES,
} from './geo-narrative.js';
import { encodeV2Fields } from './techniques.js';
import {
  AuthoredSceneMotionSchema,
  MotionPresetsSchema,
  StoryMotionSchema,
} from './authored-motion.js';
import { LAYOUT_TEMPLATES } from './layout.js';
import { ThemeTokensSchema } from './theme.js';
import {
  AttributionSchema,
  AttributeDeclarationSchema,
  DigestSchema,
  ExtensionsSchema,
  IdSchema,
  RelativePathSchema,
} from './project.js';

export const FORMAT_VERSION = '0.2.0' as const;
export const LOCK_VERSION = '0.2.0' as const;

export const DataResourceV2Schema = z
  .object({
    id: IdSchema,
    kind: z.enum(['geojson', 'csv']),
    path: RelativePathSchema,
    crs: z.literal('EPSG:4326'),
    featureId: z.discriminatedUnion('method', [
      z.object({ method: z.literal('geojson-id'), scope: z.literal('source') }).strict(),
      z
        .object({ method: z.literal('property'), property: IdSchema, scope: z.literal('source') })
        .strict(),
    ]),
    attributes: z.array(AttributeDeclarationSchema),
    attribution: AttributionSchema,
    observationLabel: z.string().optional(),
    name: z.string().min(1).optional(),
  })
  .strict();

export const MediaResourceV2Schema = z
  .object({
    id: IdSchema,
    kind: z.enum(['image', 'video']),
    location: z.discriminatedUnion('type', [
      z.object({ type: z.literal('local'), path: RelativePathSchema }).strict(),
      z
        .object({
          type: z.literal('url'),
          url: z
            .string()
            .url()
            .regex(/^https?:\/\//i, 'Media URL must use http or https.'),
        })
        .strict(),
    ]),
    posterId: IdSchema.optional(),
    attribution: AttributionSchema,
    name: z.string().min(1).optional(),
    mimeType: z.string().optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    caption: z.string().optional(),
    credit: z.string().optional(),
    at: LngLatSchema.optional(),
  })
  .strict();

export const BasemapV2Schema = z
  .object({
    provider: z.enum(['none', 'openfreemap', 'versatiles', 'custom']),
    style: z.string().min(1).optional(),
    styleUrl: z.string().url().optional(),
    attribution: z.string().optional(),
    labels: z.enum(['full', 'minimal', 'off']).optional(),
    /** Recolour known provider layers from theme tokens; defaults to `theme` except for custom styles. */
    tint: z.enum(['theme', 'none']).optional(),
    terrain: z
      .object({
        provider: z.enum(['mapterhorn', 'aws-terrarium']),
        exaggeration: z.number().positive().optional(),
        /** Theme-tinted hillshade from the same elevation tiles; on by default. */
        hillshade: z.boolean().optional(),
      })
      .strict()
      .optional(),
    fallback: z.array(z.enum(['openfreemap', 'versatiles'])).optional(),
    /** Sky, horizon and fog from theme tokens; on by default. Visible when the camera pitches. */
    sky: z.boolean().optional(),
    projection: z.enum(['mercator', 'globe']).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.provider === 'custom' && (!value.styleUrl || !value.attribution))
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['styleUrl'],
        message: 'Custom basemaps need styleUrl and attribution.',
      });
    if (value.provider === 'custom' && value.styleUrl && !/^https?:\/\//i.test(value.styleUrl))
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['styleUrl'],
        message: 'Custom styleUrl must use HTTP(S).',
      });
    if (
      value.provider === 'none' &&
      (value.style || value.styleUrl || value.terrain || value.fallback?.length || value.tint)
    )
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['provider'],
        message: 'A none basemap cannot have a style, tint, terrain or fallback.',
      });
  });

export const ProjectV2Schema = z
  .object({
    formatVersion: z.literal(FORMAT_VERSION),
    id: IdSchema,
    title: z.string(),
    intent: z.string(),
    theme: ThemeTokensSchema.strict().optional(),
    layout: z.enum(LAYOUT_TEMPLATES).optional(),
    basemap: BasemapV2Schema,
    /** Story-wide motion defaults; presets, scenes and tracks override them. */
    motion: StoryMotionSchema.optional(),
    /** Named scene motions that scenes reuse with `motion.preset`. */
    motionPresets: MotionPresetsSchema.optional(),
    resources: z
      .object({
        data: z.array(DataResourceV2Schema),
        media: z.array(MediaResourceV2Schema),
        models: z.array(ModelResourceSchema).optional(),
      })
      .strict(),
    extensions: ExtensionsSchema.optional(),
  })
  .strict();

export const StoryLayerSchema = LayerBindingSchema.omit({ dataSourceId: true, filter: true })
  .extend({
    sourceId: IdSchema,
    encode: z
      .object({
        attribute: IdSchema,
        visualVariable: z.enum(VISUAL_VARIABLES),
        /** Size encodings only: radius of the largest symbol, in CSS pixels (default 16). */
        maxRadius: MaxRadiusSchema.optional(),
        ...encodeV2Fields,
      })
      .strict()
      .optional(),
    classification: z
      .object({
        method: ClassificationMethodSchema,
        classes: z.number().int().positive(),
        breaks: z.array(z.number().finite()).min(1).optional(),
      })
      .strict()
      .optional(),
    filter: TypedFilterSchema.optional(),
    constant: LayerConstantSchema.optional(),
  })
  .strict()
  .superRefine((layer, ctx) => {
    if ((layer.technique === 'flow-particles') !== !!layer.particles)
      ctx.addIssue({
        code: 'custom',
        path: ['particles'],
        message: 'Only flow-particles layers require particles options.',
      });
    if ((layer.technique === 'model') !== !!layer.model)
      ctx.addIssue({
        code: 'custom',
        path: ['model'],
        message: 'Only model layers require model options.',
      });
  });

export const StorySceneSchema = z
  .object({
    id: IdSchema,
    title: z.string(),
    narration: z.string(),
    media: z.array(SceneMediaSchema.strict()).optional(),
    mediaAnchors: z.array(MediaAnchorSchema.strict()).optional(),
    content: ContentDimensionsSchema.strict().optional(),
    discourse: DiscourseDimensionsSchema.strict().optional(),
    layers: z.array(StoryLayerSchema),
    camera: CameraSchema.strict(),
    ...comparisonSceneFields,
    transitionIn: z.enum(['fly', 'ease', 'cut']).optional(),
    /** Scroll-driven camera and layer tracks; without it the camera holds `camera`. */
    motion: AuthoredSceneMotionSchema.optional(),
    annotations: z.array(AnnotationSchema),
    controls: z
      .array(
        ControlSchema.extend({
          bindsTo: z.object({ layerId: IdSchema, property: IdSchema }).strict(),
        }).strict(),
      )
      .optional(),
  })
  .strict();

export const SharedScaleV2Schema = SharedScaleSchema;

export const StoryV2Schema = z
  .object({
    formatVersion: z.literal(FORMAT_VERSION),
    scenes: z.array(StorySceneSchema),
    sharedScales: z.array(SharedScaleV2Schema),
    extensions: ExtensionsSchema.optional(),
  })
  .strict();

export const LockV2Schema = z
  .object({
    lockVersion: z.literal(LOCK_VERSION),
    projectId: IdSchema,
    revision: z.number().int().nonnegative(),
    inputs: z
      .object({
        manifestSha256: DigestSchema,
        storySha256: DigestSchema,
        resources: z.array(z.object({ id: IdSchema, sha256: DigestSchema }).strict()),
      })
      .strict(),
    modelProfiles: modelRecord(ModelProfileSchema).optional(),
    profiles: z.record(
      z
        .object({
          geometryType: z.enum(['point', 'line', 'polygon', 'mixed', 'none']).optional(),
          featureCount: z.number().int().nonnegative(),
          attributes: z.array(
            z
              .object({
                name: IdSchema,
                dataType: z.enum(['number', 'string', 'boolean', 'date']),
                measurement: z.enum(['nominal', 'ordinal', 'interval', 'ratio']),
                sample: z.array(z.union([z.string(), z.number()])).optional(),
              })
              .strict(),
          ),
          extent: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
          temporalExtent: z.tuple([z.string(), z.string()]).optional(),
          crs: z.string().optional(),
          attributeStats: z.record(
            z
              .object({
                present: z.number().int().nonnegative(),
                missing: z.number().int().nonnegative(),
                min: z.number().finite().optional(),
                max: z.number().finite().optional(),
              })
              .strict(),
          ),
        })
        .strict(),
    ),
    lastCompileInputs: z
      .object({
        manifestSha256: DigestSchema,
        storySha256: DigestSchema,
        resources: z.array(z.object({ id: IdSchema, sha256: DigestSchema }).strict()),
      })
      .strict()
      .optional(),
  })
  .strict();

export type ProjectV2 = z.infer<typeof ProjectV2Schema>;
export type StoryV2 = z.infer<typeof StoryV2Schema>;
export type LockV2 = z.infer<typeof LockV2Schema>;
