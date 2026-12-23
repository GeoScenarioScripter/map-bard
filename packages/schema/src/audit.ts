import { z } from 'zod';
import { DiagnosticSchema } from './diagnostics.js';
import { IdSchema } from './project.js';

export const CheckModeSchema = z.enum(['schema-only', 'evidence-only', 'static', 'full']);
export type CheckMode = z.infer<typeof CheckModeSchema>;

const count = z.number().int().safe().nonnegative();
/** Measured coverage and diagnostics. An omitted visual run cannot count as a pass. */
export const AuditScorecardSchema = z
  .object({
    auditVersion: z.literal('0.1.0'),
    projectId: IdSchema,
    mode: CheckModeSchema,
    scenes: count,
    calculations: count,
    boundCalculations: count,
    bindings: count,
    visual: z.enum(['not-run', 'passed', 'failed']),
    diagnostics: z.array(DiagnosticSchema),
  })
  .strict()
  .superRefine((audit, ctx) => {
    if (audit.boundCalculations > Math.min(audit.calculations, audit.bindings))
      ctx.addIssue({
        code: 'custom',
        path: ['boundCalculations'],
        message: 'Count each bound calculation once.',
      });
    if (audit.mode !== 'full' && audit.visual !== 'not-run')
      ctx.addIssue({
        code: 'custom',
        path: ['visual'],
        message: 'Only full mode supports visual checks.',
      });
  });

export type AuditScorecard = z.infer<typeof AuditScorecardSchema>;
