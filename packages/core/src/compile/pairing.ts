import type { Diagnostic, ValidatedProject } from '@mapbard/schema';
import type { Feature } from './data.js';

interface ObservationSet {
  resource: ValidatedProject['project']['resources']['data'][number];
  attribute: string;
  features: readonly Feature[];
}
type PairProblem = Pick<Diagnostic, 'code' | 'message' | 'remedy'> & { featureId?: string };

// A column in each period's own file can describe the same operand. An external
// reference must still name the same source on both sides of the comparison.
function sameSource(a: string | undefined, b: string | undefined, first: string, next: string) {
  return a === first || b === next ? a === first && b === next : a === b;
}

function location(
  project: ValidatedProject,
  sourceId: string,
  feature: Feature,
): string | undefined {
  const source = project.dataMap[sourceId];
  if (
    !source ||
    typeof source !== 'object' ||
    Array.isArray(source) ||
    !Array.isArray(source.features)
  )
    return;
  const raw = source.features[feature.index];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  const geometry = raw.geometry;
  if (!geometry || typeof geometry !== 'object' || Array.isArray(geometry)) return;
  return JSON.stringify([geometry.type, geometry.coordinates]);
}

/** Compare whole series for a linked view, or only the target IDs for a claim or filtered change layer. */
export function pairObservations(
  project: ValidatedProject,
  first: ObservationSet,
  next: ObservationSet,
  ids?: readonly string[],
  sameQuantity = true,
): PairProblem | undefined {
  const a = first.resource.attributes.find((d) => d.name === first.attribute);
  const b = next.resource.attributes.find((d) => d.name === next.attribute);
  if (
    !a ||
    !b ||
    a.role !== 'quantity' ||
    b.role !== 'quantity' ||
    a.observedType !== 'number' ||
    b.observedType !== 'number' ||
    (sameQuantity &&
      (a.name !== b.name ||
        a.unit !== b.unit ||
        a.level !== b.level ||
        (a.multiplier ?? 1) !== (b.multiplier ?? 1) ||
        a.numerator?.attribute !== b.numerator?.attribute ||
        !sameSource(
          a.numerator?.sourceId,
          b.numerator?.sourceId,
          first.resource.id,
          next.resource.id,
        ) ||
        !sameSource(
          a.denominator?.sourceId,
          b.denominator?.sourceId,
          first.resource.id,
          next.resource.id,
        ) ||
        a.denominator?.attribute !== b.denominator?.attribute ||
        a.denominator?.unit !== b.denominator?.unit))
  ) {
    return {
      code: 'MEASUREMENT_INCOMPATIBLE',
      message: 'The quantity or normalization differs across observations.',
      remedy:
        'Match the attribute, unit, measurement level, numerator, denominator and multiplier.',
    };
  }
  const identifiers = [first, next].map((set) =>
    set.resource.attributes.filter((d) => d.role === 'identifier'),
  );
  const identifier = identifiers[0]?.[0]?.name;
  if (
    !identifier ||
    identifiers.some((columns) => columns.length !== 1 || columns[0]?.name !== identifier)
  ) {
    return {
      code: 'REFERENCE_AMBIGUOUS',
      message: 'Source-scoped IDs cannot establish identity across observations.',
      remedy: 'Declare one common identifier attribute on every source.',
    };
  }
  const left = new Map(first.features.map((f) => [f.id, f]));
  const right = new Map(next.features.map((f) => [f.id, f]));
  for (const features of [first.features, next.features]) {
    const seen = new Set<unknown>();
    for (const feature of features) {
      const identity = feature.properties[identifier];
      if (
        seen.has(identity) ||
        !(typeof identity === 'string'
          ? identity.trim()
          : typeof identity === 'number' && Number.isSafeInteger(identity))
      ) {
        return {
          code: 'REFERENCE_AMBIGUOUS',
          message: 'Missing or ambiguous identifier.',
          remedy: 'Use distinct nonempty identifier values within each source.',
          featureId: feature.id,
        };
      }
      seen.add(identity);
    }
  }
  // Report the first failing feature in the source named by the panel diagnostic.
  // Pair by ID throughout, including when the two sources use different row orders.
  for (const featureId of ids ?? new Set([...right.keys(), ...left.keys()])) {
    const l = left.get(featureId);
    const r = right.get(featureId);
    if (!l || !r)
      return {
        code: 'REFERENCE_MISSING',
        message: 'Missing paired feature.',
        remedy: 'Match every feature ID across series.',
        featureId,
      };
    const coordinates = location(project, first.resource.id, l);
    if (
      l.properties[identifier] !== r.properties[identifier] ||
      !coordinates ||
      coordinates !== location(project, next.resource.id, r)
    )
      return {
        code: 'REFERENCE_AMBIGUOUS',
        message: 'A repeated feature ID has conflicting identity or location.',
        remedy: 'Verify the identifier and coordinates in both sources.',
        featureId,
      };
  }
}
