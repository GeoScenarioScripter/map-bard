import { AuditScorecardSchema, IdSchema, type AuditScorecard, type StoryV3 } from '@mapbard/schema';
import { prepare, projectFile, type Outcome } from './operations.js';
import { checkPreparedVisual } from './visual/check.js';

/** Counts on a failed load describe declarations only. Only compiled spans count as bindings. */
export async function audit(root: string, visual: boolean): Promise<Outcome> {
  const checked = await prepare(root, false, false);
  const { loaded, compiled } = checked;
  let diagnostics = checked.diagnostics;
  let status: AuditScorecard['visual'] = 'not-run';
  if (visual && compiled && !diagnostics.some((d) => d.severity === 'error')) {
    const captured = await checkPreparedVisual(root, { network: 'offline' }, checked);
    diagnostics = captured.diagnostics;
    status = diagnostics.some((d) => d.severity === 'error') ? 'failed' : 'passed';
  }
  // Lock drift and failed calculations prevent loading. Retain their diagnostics and
  // the authored inventory, but never infer an ID from the directory name.
  const projectId = IdSchema.safeParse(
    loaded?.input.projectId ?? (await projectFile<{ id?: unknown }>(root, 'mapbard.json'))?.id,
  );
  if (!projectId.success) return { diagnostics };
  const raw = loaded ? undefined : await projectFile<StoryV3>(root, 'story.json');
  const result = AuditScorecardSchema.parse({
    auditVersion: '0.1.0',
    projectId: projectId.data,
    mode: 'full',
    scenes: loaded?.narrative.scenes.length ?? (Array.isArray(raw?.scenes) ? raw.scenes.length : 0),
    calculations:
      loaded?.authoredEvidence?.calculations.length ??
      (Array.isArray(raw?.calculations) ? raw.calculations.length : 0),
    boundCalculations: Object.keys(compiled?.evidenceCatalog ?? {}).length,
    bindings: compiled?.evidenceSpans?.length ?? 0,
    visual: status,
    diagnostics,
  });
  return { result, diagnostics };
}
