import { z } from 'zod';
import { IdSchema } from './project.js';

export const DiagnosticSchema = z
  .object({
    code: z.enum([
      'VERSION_UNSUPPORTED',
      'FIELD_UNKNOWN',
      'EXTENSION_REQUIRED',
      'ID_DUPLICATE',
      'REFERENCE_MISSING',
      'REFERENCE_AMBIGUOUS',
      'RESOURCE_MISSING',
      'RESOURCE_HASH_MISMATCH',
      'ASSET_PATH_INVALID',
      'ASSET_COLLISION',
      'ASSET_LICENSE_MISSING',
      'ASSET_BUDGET_EXCEEDED',
      'CAPABILITY_UNSUPPORTED',
      'MEASUREMENT_REQUIRED',
      'MEASUREMENT_INCOMPATIBLE',
      'VALUE_INVALID',
      'INPUT_STALE',
      // Critic rules (warnings): honest, readable cartography.
      'TEXT_RAW_IDENTIFIER',
      'TEXT_UNIT_UNFORMATTED',
      'ENCODING_CONTRAST_HIDDEN',
      'SCALE_INCONSISTENT',
      'PALETTE_CONTRAST_LOW',
      'TEXT_OVERFLOW_LIKELY',
      'ENCODING_AREA_DISTORTED',
      'DEPTH_UNSEEN',
      'PARTICLE_SATURATION',
      'PARTICLE_PATH_DETAIL',
      // Visual checks (`mapbard check --visual`) and size budgets.
      'VISUAL_OCCLUSION',
      'VISUAL_RUNTIME',
      'VISUAL_BROWSER_MISSING',
      'VISUAL_GOLDEN_MISMATCH',
      'BUDGET_EXCEEDED',
      // Evidence bindings, numerical integrity and scenario alignment.
      'BINDING_UNRESOLVED',
      'COMPUTATION_STALE',
      'CLAIM_NUMBER_UNBOUND',
      'CLAIM_NUMBER_CONTRADICTED',
      'RANK_UNCERTAINTY_OVERLAP',
      'QUALIFICATION_OMITTED',
      'DENOMINATOR_ARITHMETIC_MISMATCH',
      'SPATIAL_EXTENT_DISCONNECTED',
      'NARRATIVE_COMPARISON_UNENCODED',
      'RELATIONSHIP_UNENCODED',
      'PROCESS_EVIDENCE_INSUFFICIENT',
      'AGENCY_CONTROLS_MISSING',
    ]),
    severity: z.enum(['error', 'warning']),
    artifact: z.enum(['project', 'narrative', 'design', 'data', 'media', 'compiled', 'export']),
    path: z.array(z.union([z.string(), z.number().int().nonnegative()])),
    ids: z
      .object({
        sceneId: IdSchema.optional(),
        layerId: IdSchema.optional(),
        sourceId: IdSchema.optional(),
        featureId: IdSchema.optional(),
        assetId: IdSchema.optional(),
        scaleId: IdSchema.optional(),
        annotationId: IdSchema.optional(),
        calculationId: IdSchema.optional(),
      })
      .strict(),
    message: z.string().min(1),
    remedy: z.string().min(1),
    availableFacts: z.string().min(1).optional(),
    counts: z
      .object({
        missing: z.number().int().nonnegative().optional(),
        invalid: z.number().int().nonnegative().optional(),
        total: z.number().int().nonnegative().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type Diagnostic = z.infer<typeof DiagnosticSchema>;
export type Result<T> =
  | { ok: true; value: T; diagnostics: Diagnostic[] }
  | { ok: false; diagnostics: Diagnostic[] };
