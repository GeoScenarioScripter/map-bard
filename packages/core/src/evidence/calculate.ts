import {
  CalculationResultSchema,
  validateCalculationReferences,
  validateProject,
  type CalculationDeclaration,
  type CalculationResult,
  type Diagnostic,
  type EvidenceCatalog,
  type LoadedProject,
  type Result,
} from '@mapbard/schema';
import { sha256 } from '../project/fingerprint.js';
import { failure } from '../project/types.js';
import { ingestCsvText, parseCsv } from '../inspect/index.js';
import { sourceFeatures, type Feature } from '../compile/data.js';
import { compute, CalculationError } from './operations.js';

type Resource = LoadedProject['project']['resources']['data'][number];

function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v,
  );
}

export function stale(calculationId?: string): Diagnostic {
  return failure(
    'COMPUTATION_STALE',
    'project',
    ['mapbard.lock.json', 'calculations', ...(calculationId ? [calculationId] : [])],
    'The calculation or its trace differs from the current inputs.',
    'Verify source measurements and run mapbard lock to recompute.',
    calculationId ? { calculationId } : {},
  );
}

function digest(calc: CalculationDeclaration, resources: Resource[]): string {
  const referenced = new Set([
    ...(calc.op === 'ratio'
      ? [calc.numerator.attribute, calc.denominator.attribute]
      : [calc.attribute]),
    ...('filter' in calc ? [calc.filter?.attribute] : []),
    ...(calc.op === 'rank' ? [calc.moeAttribute] : []),
    ...(calc.op === 'aggregate' ? [calc.groupBy] : []),
    ...(calc.op === 'trend' && 'timestampAttribute' in calc.series
      ? [calc.series.timestampAttribute]
      : []),
  ]);
  const sources = resources.map(
    ({ id, sha256, attributes, attribution, featureId, observationLabel }) => ({
      id,
      sha256,
      attributes: attributes.filter((a) => a.role === 'identifier' || referenced.has(a.name)),
      attribution,
      featureId,
      observationLabel,
    }),
  );
  return sha256(new TextEncoder().encode(canonical({ calc, sources })));
}

export function calculateEvidence(project: LoadedProject): Result<EvidenceCatalog> {
  const calculations = project.authoredEvidence?.calculations ?? [];
  const resources = project.project.resources.data;
  const diagnostics = validateCalculationReferences(resources, calculations);
  if (diagnostics.length) return { ok: false, diagnostics };
  const results = new Map<string, CalculationResult>();
  const features = new Map<string, Feature[]>();
  const dataMap = { ...project.dataMap };
  const observations = { ...project, dataMap };
  const sources = new Map(resources.map((r) => [r.id, r]));
  for (const [index, calc] of calculations.entries()) {
    const used = new Set<Resource>();
    const source = (sourceId: string) => {
      const resource = sources.get(sourceId)!;
      used.add(resource);
      if (!features.has(sourceId)) {
        const raw = dataMap[sourceId];
        if (resource.kind === 'csv' && typeof raw === 'string') {
          let parsed;
          try {
            parsed = ingestCsvText(raw);
          } catch {
            throw new CalculationError(
              'VALUE_INVALID',
              'Cannot parse CSV observations.',
              'Provide valid CSV and coordinates.',
            );
          }
          if (parsed.data.features.length !== parseCsv(raw).length - 1)
            throw new CalculationError(
              'VALUE_INVALID',
              'CSV contains unlocated rows.',
              'Provide coordinates for every observation.',
            );
          dataMap[sourceId] = JSON.parse(JSON.stringify(parsed.data));
        }
        const rows = sourceFeatures(observations, resource, diagnostics);
        const data = dataMap[sourceId];
        if (
          !data ||
          typeof data !== 'object' ||
          Array.isArray(data) ||
          !Array.isArray(data.features) ||
          rows.length !== data.features.length ||
          new Set(rows.map((r) => r.id)).size !== rows.length
        )
          throw new CalculationError(
            'REFERENCE_AMBIGUOUS',
            'Missing or duplicate feature IDs.',
            'Declare a unique, stable feature key.',
          );
        features.set(
          sourceId,
          rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
        );
      }
      return { resource, features: features.get(sourceId)! };
    };
    try {
      const trace = compute(calc, observations, source);
      const result = CalculationResultSchema.safeParse({
        ...trace,
        specSha256: digest(calc, [...used]),
      });
      if (!result.success)
        throw new CalculationError(
          'VALUE_INVALID',
          'The calculation did not produce a finite, valid trace.',
          'Check the measurement values and arithmetic range.',
        );
      results.set(calc.id, result.data);
    } catch (error) {
      if (!(error instanceof CalculationError)) throw error;
      const diagnostic = failure(
        error.code,
        'narrative',
        ['calculations', index],
        error.message,
        error.remedy,
        {
          calculationId: calc.id,
          ...('featureId' in calc ? { featureId: calc.featureId } : {}),
          ...('sourceId' in calc ? { sourceId: calc.sourceId } : {}),
        },
      );
      if (error.availableFacts) diagnostic.availableFacts = error.availableFacts;
      diagnostics.push(diagnostic);
    }
  }
  return diagnostics.length
    ? { ok: false, diagnostics }
    : { ok: true, value: Object.fromEntries(results), diagnostics };
}

export function verifyEvidence(project: LoadedProject): Result<EvidenceCatalog> {
  const locked = project.authoredEvidence?.results ?? {};
  const fresh = calculateEvidence(project);
  if (!fresh.ok)
    return {
      ok: false,
      diagnostics: [stale(fresh.diagnostics[0]?.ids.calculationId), ...fresh.diagnostics],
    };
  const changed = [...new Set([...Object.keys(locked), ...Object.keys(fresh.value)])].filter(
    (id) =>
      !Object.hasOwn(locked, id) ||
      !Object.hasOwn(fresh.value, id) ||
      canonical(locked[id]) !== canonical(fresh.value[id]),
  );
  return changed.length ? { ok: false, diagnostics: changed.map(stale) } : fresh;
}

export function explainClaim(project: LoadedProject, id: string): Result<CalculationResult> {
  const checked = validateProject(project);
  if (!checked.ok) return checked;
  const verified = verifyEvidence(checked.value);
  if (!verified.ok) return verified;
  if (!Object.hasOwn(verified.value, id))
    return {
      ok: false,
      diagnostics: [
        failure(
          'BINDING_UNRESOLVED',
          'narrative',
          ['calculations'],
          'No calculation with this ID.',
          'Choose a declared calculation ID.',
          id ? { calculationId: id } : {},
        ),
      ],
    };
  return { ok: true, value: verified.value[id]!, diagnostics: [] };
}
