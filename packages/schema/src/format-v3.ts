import { z } from 'zod';
import {
  DataResourceV2Schema,
  LockV2Schema,
  ProjectV2Schema,
  StorySceneSchema,
  StoryV2Schema,
} from './format-v2.js';
import { CalculationsSchema, EvidenceCatalogSchema, ScenarioSchema } from './evidence.js';
import { AttributeDeclarationSchema, DigestSchema, IdSchema } from './project.js';

export const FORMAT_VERSION_V3 = '0.3.0' as const;
export const LOCK_VERSION_V3 = '0.3.0' as const;

export const AttributeDeclarationV3Schema = AttributeDeclarationSchema.extend({
  /** Sum is opt-in even on ratio scales. */
  additive: z.boolean().optional(),
  /** Confidence as a percentage, e.g. 90 for ACS margins of error. */
  confidenceLevel: z.number().finite().positive().max(100).optional(),
  /** Optional arithmetic behind a normalized quantity, alongside its denominator. */
  numerator: z.object({ sourceId: IdSchema, attribute: IdSchema }).strict().optional(),
  multiplier: z.number().finite().positive().optional(),
}).superRefine((attribute, ctx) => {
  if ((attribute.numerator || attribute.multiplier !== undefined) && !attribute.denominator)
    ctx.addIssue({
      code: 'custom',
      path: ['denominator'],
      message: 'Normalization metadata requires a denominator.',
    });
});

export const DataResourceV3Schema = DataResourceV2Schema.extend({
  attributes: z.array(AttributeDeclarationV3Schema),
});

export const ProjectV3Schema = ProjectV2Schema.extend({
  formatVersion: z.literal(FORMAT_VERSION_V3),
  resources: ProjectV2Schema.shape.resources.extend({ data: z.array(DataResourceV3Schema) }),
});
export const StorySceneV3Schema = StorySceneSchema.extend({ scenario: ScenarioSchema.optional() });
export const StoryV3Schema = StoryV2Schema.extend({
  formatVersion: z.literal(FORMAT_VERSION_V3),
  scenes: z.array(StorySceneV3Schema),
  calculations: CalculationsSchema.optional(),
});
export const LockV3Schema = LockV2Schema.extend({
  lockVersion: z.literal(LOCK_VERSION_V3),
  creditsSha256: DigestSchema.optional(),
  calculations: EvidenceCatalogSchema,
});

export type ProjectV3 = z.infer<typeof ProjectV3Schema>;
export type StoryV3 = z.infer<typeof StoryV3Schema>;
export type LockV3 = z.infer<typeof LockV3Schema>;
