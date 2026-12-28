import { z } from 'zod';
import type {
  CalculationDeclaration,
  CalculationResult,
  Diagnostic,
  EvidenceInput,
  LoadedProject,
} from '@mapbard/schema';
import { changeValue } from '../compile/change.js';
import { pairObservations } from '../compile/pairing.js';
import { matchesFilter, type Feature } from '../compile/data.js';

type Resource = LoadedProject['project']['resources']['data'][number];
type Source = { resource: Resource; features: Feature[] };
type Declaration = Resource['attributes'][number];
type Trace = Omit<CalculationResult, 'specSha256'>;
type Aggregate = Extract<CalculationDeclaration, { op: 'aggregate' }>;

export class CalculationError extends Error {
  constructor(
    readonly code: Diagnostic['code'],
    message: string,
    readonly remedy: string,
    readonly availableFacts?: string,
  ) {
    super(message);
  }
}

function requireMeasure(condition: unknown, requirement: string): asserts condition {
  if (!condition)
    throw new CalculationError(
      'MEASUREMENT_INCOMPATIBLE',
      requirement,
      'Check measurement roles, units, level and normalization or choose another operation.',
    );
}
function valid(condition: unknown, message: string): asserts condition {
  if (!condition)
    throw new CalculationError(
      'VALUE_INVALID',
      message,
      'Review the selected observations, filter and calculation declaration.',
    );
}
function column(source: Source, name: string): Declaration {
  const attribute = source.resource.attributes.find((a) => a.name === name);
  if (
    !attribute ||
    (source.features.length && !source.features.some((f) => Object.hasOwn(f.properties, name)))
  )
    throw new CalculationError(
      'REFERENCE_MISSING',
      'Missing column ' + name + ' in ' + source.resource.id + '.',
      'Use an observed, declared attribute.',
    );
  return attribute;
}
function quantity(source: Source, name: string, ratio = false): Declaration {
  const attribute = column(source, name);
  requireMeasure(
    attribute.role === 'quantity' &&
      attribute.observedType === 'number' &&
      (attribute.level === 'ratio' || (!ratio && attribute.level === 'interval')) &&
      attribute.unit,
    name + ' needs a numeric ' + (ratio ? 'ratio' : 'interval or ratio') + ' quantity with a unit.',
  );
  return attribute;
}
function target(source: Source, id: string): Feature {
  const feature = source.features.find((f) => f.id === id);
  if (!feature)
    throw new CalculationError(
      'REFERENCE_MISSING',
      'Missing feature ' + id + ' in ' + source.resource.id + '.',
      'Use a declared feature ID in the selected data.',
    );
  return feature;
}
function numeric(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
function reading(row: Feature, attr: Declaration): number {
  const x = row.properties[attr.name];
  valid(numeric(x), 'Missing or invalid ' + attr.name + ' for ' + row.id + '.');
  return x;
}
function observation(
  source: Source,
  row?: Feature,
  attr?: Declaration,
  date?: string,
): EvidenceInput {
  const { id, sha256, attribution, observationLabel } = source.resource;
  const props = row?.properties;
  const value = attr && props?.[attr.name];
  const url = typeof props?.source_url === 'string' ? props.source_url : attribution.url;
  const qualification =
    typeof props?.source_qualification === 'string' && props.source_qualification.trim()
      ? props.source_qualification.trim()
      : attribution.qualification;
  const period = date ?? observationLabel;
  return {
    sourceId: id,
    sha256,
    label: attribution.label,
    value: numeric(value) ? value : null,
    unit: attr?.unit ?? null,
    ...(attr && { attribute: attr.name }),
    ...(row && { featureId: row.id }),
    ...(period && { date: period }),
    ...(url && /^https?:\/\//i.test(url) && URL.canParse(url) && { url }),
    ...(qualification && { qualification }),
  };
}
function median(numbers: number[] | Float64Array): number {
  if (numbers instanceof Float64Array) numbers.sort();
  else numbers.sort((a, b) => a - b);
  const mid = Math.floor(numbers.length / 2);
  return numbers.length % 2 ? numbers[mid]! : numbers[mid - 1]! / 2 + numbers[mid]! / 2;
}

function aggregate(rows: Feature[], calc: Aggregate, attr?: Declaration) {
  const counts = { valid: 0, missing: 0, invalid: 0 };
  const values: number[] = [];
  for (const row of rows) {
    if (!attr) {
      counts.valid++;
      continue;
    }
    const v = Object.hasOwn(row.properties, attr.name) ? row.properties[attr.name] : undefined;
    if (v == null || v === '') counts.missing++;
    else if (attr.observedType === 'number') {
      if (numeric(v)) {
        values.push(v);
        counts.valid++;
      } else counts.invalid++;
    } else if (calc.agg === 'count' && attr.observedType === 'date') {
      if (typeof v === 'string' && trendDate.safeParse(v).success && Number.isFinite(Date.parse(v)))
        counts.valid++;
      else counts.invalid++;
    } else if (calc.agg === 'count' && typeof v === attr.observedType) counts.valid++;
    else counts.invalid++;
  }
  let value: number | null = null;
  if (calc.agg === 'count') value = counts.valid;
  else if (values.length) {
    switch (calc.agg) {
      case 'min':
        value = values.reduce((a, b) => Math.min(a, b));
        break;
      case 'max':
        value = values.reduce((a, b) => Math.max(a, b));
        break;
      case 'median':
        value = median(values);
        break;
      case 'sum':
        value = values.reduce((a, b) => a + b);
        break;
      case 'mean': {
        let mean = 0;
        for (let i = 0; i < values.length; i++) mean += (values[i]! - mean) / (i + 1);
        value = mean;
        break;
      }
    }
  }
  return { value, counts };
}

function population(
  calc: Aggregate | Extract<CalculationDeclaration, { op: 'rank' }>,
  source: Source,
): Omit<Trace, 'qualifications'> {
  const { filter } = calc;
  if (filter) {
    const field = column(source, filter.attribute);
    const compatible =
      field.observedType === typeof filter.value ||
      (field.observedType === 'date' && typeof filter.value === 'string');
    valid(
      compatible && (typeof filter.value === 'number' || ['==', '!='].includes(filter.op)),
      'Filter operator or value is incompatible with its attribute.',
    );
  }
  const rows = source.features.filter((row) => matchesFilter(row, filter));
  const selection = filter
    ? ' where ' + filter.attribute + ' ' + filter.op + ' ' + JSON.stringify(filter.value)
    : '';
  if (calc.op === 'aggregate') {
    const attr = calc.attribute
      ? calc.agg === 'count'
        ? column(source, calc.attribute)
        : quantity(source, calc.attribute)
      : undefined;
    if (calc.agg === 'sum')
      requireMeasure(
        attr?.level === 'ratio' && attr.additive === true && !attr.denominator,
        'Sum requires an explicitly additive, unnormalized ratio measurement.',
      );
    const overall = aggregate(rows, calc, attr);
    const groups: NonNullable<Trace['groups']> = [];
    if (calc.groupBy) {
      column(source, calc.groupBy);
      const buckets = new Map<string | number | boolean, Feature[]>();
      for (const row of rows) {
        const key = row.properties[calc.groupBy];
        valid(
          typeof key === 'string' || typeof key === 'boolean' || numeric(key),
          'Grouping needs a valid key for each selected row.',
        );
        const bucket = buckets.get(key) ?? [];
        bucket.push(row);
        buckets.set(key, bucket);
      }
      const sorted = [...buckets.entries()].sort(([a], [b]) => {
        const ka = String(a);
        const kb = String(b);
        return ka < kb ? -1 : ka > kb ? 1 : 0;
      });
      for (const [group, bucket] of sorted)
        groups.push({ group, ...aggregate(bucket, calc, attr) });
    }
    return {
      op: calc.op,
      ...overall,
      count: overall.counts.valid,
      unit: calc.agg === 'count' ? null : attr!.unit,
      formula:
        calc.agg +
        '(' +
        (calc.attribute ?? '*') +
        ')' +
        selection +
        (calc.groupBy ? ' grouped by ' + calc.groupBy : ''),
      ...(calc.groupBy && { groups }),
      inputs: rows.length
        ? rows.map((row) => observation(source, row, attr))
        : [observation(source, undefined, attr)],
    };
  }
  const attr = quantity(source, calc.attribute);
  const margin = calc.moeAttribute ? quantity(source, calc.moeAttribute) : undefined;
  if (margin)
    requireMeasure(margin.unit === attr.unit, 'Margin of error must share the ranked unit.');
  const selected = target({ ...source, features: rows }, calc.featureId);
  const estimate = reading(selected, attr);
  const score = (x: number) => (calc.order === 'desc' ? x : -x);
  const observed = rows.filter((r) => numeric(r.properties[attr.name]));
  const inputs: EvidenceInput[] = [];
  const moe = margin ? reading(selected, margin) : 0;
  let rank = 1,
    min = 1,
    max = 1;
  for (const row of [selected, ...observed.filter((r) => r !== selected)]) {
    const x = reading(row, attr);
    inputs.push(observation(source, row, attr));
    const m = margin ? reading(row, margin) : 0;
    valid(m >= 0, 'Margins of error must be nonnegative.');
    if (margin) inputs.push(observation(source, row, margin));
    if (row === selected) continue;
    if (score(x) > score(estimate)) rank++;
    if (score(x) - m > score(estimate) + moe) min++;
    if (m > 0 || moe > 0 ? score(x) + m >= score(estimate) - moe : score(x) > score(estimate))
      max++;
  }
  return {
    op: calc.op,
    value: rank,
    unit: null,
    rank,
    count: observed.length,
    inputs,
    formula: 'Competition rank (' + calc.order + ')' + selection,
    ...(margin && { moe, ambiguousRankRange: [min, max] }),
  };
}

function pair(
  project: LoadedProject,
  first: Source,
  next: Source,
  id: string,
  a: string,
  b = a,
  same = true,
) {
  if (first.resource.id === next.resource.id) {
    valid(!same, 'Change and snapshot series require distinct sources.');
    return;
  }
  const problem = pairObservations(
    project,
    { ...first, attribute: a },
    { ...next, attribute: b },
    [id],
    same,
  );
  if (problem) throw new CalculationError(problem.code, problem.message, problem.remedy);
}
// Use the same calendar and explicit-offset checks as snapshot dates in the schema.
const trendDate = z.union([z.string().date(), z.string().datetime({ offset: true })]);
// 2,048 observations produce 2,096,128 slopes, just under 16 MiB of Float64 storage.
const MAX_TREND_OBSERVATIONS = 2048;

function trendInput(source: Source, row: Feature, attr: Declaration, date: string): EvidenceInput {
  const value = row.properties[attr.name];
  valid(
    value === null || numeric(value),
    'Expected a finite number or explicit null for ' + attr.name + ' on ' + row.id + '.',
  );
  return observation(source, row, attr, date);
}

function trend(
  calc: Extract<CalculationDeclaration, { op: 'trend' }>,
  project: LoadedProject,
  source: (id: string) => Source,
): Omit<Trace, 'qualifications'> {
  const { series, featureId, attribute } = calc;
  const inputs: EvidenceInput[] = [];
  if ('snapshots' in series) {
    const first = source(series.snapshots[0]!.sourceId);
    const seen = new Set<string>();
    for (const { sourceId, date } of series.snapshots) {
      valid(!seen.has(sourceId), 'Do not reuse one observation as multiple periods.');
      seen.add(sourceId);
      const current = source(sourceId);
      const attr = quantity(current, attribute);
      const period = current.resource.observationLabel;
      if (period && /^\d{4}-\d\d-\d\d$/.test(period))
        valid(
          period === date.slice(0, 10),
          'Snapshot date differs from the source observation label.',
        );
      if (current.resource.id !== first.resource.id)
        pair(project, first, current, featureId, attribute);
      const row = target(current, featureId);
      inputs.push(trendInput(current, row, attr, date));
    }
  } else {
    const current = source(series.sourceId);
    const attr = quantity(current, attribute);
    const time = column(current, series.timestampAttribute);
    // In a long series row IDs stay unique. The common identifier names the entity.
    const ids = current.resource.attributes.filter((a) => a.role === 'identifier');
    const entity = ids[0];
    if (!entity || ids.length !== 1)
      throw new CalculationError(
        'REFERENCE_AMBIGUOUS',
        'A timestamp series needs a single entity identifier.',
        'Declare a common identifier and a separate unique key for each observation.',
      );
    const data = project.dataMap[current.resource.id];
    valid(
      data && typeof data === 'object' && !Array.isArray(data) && Array.isArray(data.features),
      'Expected georeferenced observations.',
    );
    let location: string | undefined;
    for (const row of current.features) {
      const key = row.properties[entity.name];
      if (
        typeof key !== entity.observedType ||
        !(typeof key === 'string'
          ? key.trim()
          : typeof key === 'number' && Number.isSafeInteger(key))
      )
        throw new CalculationError(
          'REFERENCE_AMBIGUOUS',
          'Missing or inconsistent entity identifier for ' + row.id + '.',
          'Use a consistent identifier type and a distinct row ID for each period.',
        );
      if (String(key) !== featureId) continue;
      const raw = data.features[row.index];
      valid(raw && typeof raw === 'object' && !Array.isArray(raw), 'Invalid observation row.');
      const geometry = raw.geometry;
      valid(
        geometry && typeof geometry === 'object' && !Array.isArray(geometry),
        'Missing observation geometry.',
      );
      const coordinates = JSON.stringify([geometry.type, geometry.coordinates]);
      if (location !== undefined && coordinates !== location)
        throw new CalculationError(
          'REFERENCE_AMBIGUOUS',
          'The entity changes location across periods.',
          'Verify the identifier and coordinates for each period.',
        );
      location = coordinates;
      const stamp = trendDate.safeParse(row.properties[time.name]);
      valid(
        stamp.success && Number.isFinite(Date.parse(stamp.data)),
        'Use valid ISO dates or timestamps with explicit offsets.',
      );
      inputs.push(trendInput(current, row, attr, stamp.data));
    }
    if (!inputs.length)
      throw new CalculationError(
        'REFERENCE_MISSING',
        'Missing feature ' + featureId + ' in ' + current.resource.id + '.',
        'Use a declared feature ID in the selected data.',
      );
    inputs.sort((a, b) => Date.parse(a.date!) - Date.parse(b.date!));
  }
  const dates = inputs.map((i) => Date.parse(i.date!));
  const observed = inputs.flatMap(({ value }, i) =>
    value === null ? [] : [{ date: dates[i]!, value }],
  );
  const count = observed.length;
  const required = Math.max(3, calc.minPeriods ?? 8);
  if (
    count < required ||
    dates.some((d, i) => !Number.isFinite(d) || (i > 0 && d <= dates[i - 1]!))
  )
    throw new CalculationError(
      'PROCESS_EVIDENCE_INSUFFICIENT',
      'Trend requires at least ' + required + ' strictly ordered periods with finite values.',
      'Provide distinct ordered periods or request a bounded comparison.',
      count +
        ' finite observations across ' +
        inputs.length +
        ' periods. ' +
        inputs
          .slice(0, 8)
          .map((i) => i.date + ' = ' + (i.value === null ? 'missing' : i.value + ' ' + i.unit))
          .join(', ') +
        (inputs.length > 8 ? ' …' : '.'),
    );
  if (count > MAX_TREND_OBSERVATIONS)
    throw new CalculationError(
      'BUDGET_EXCEEDED',
      'Exact Theil–Sen exceeds the ' + MAX_TREND_OBSERVATIONS + ' observation limit.',
      'Choose a shorter documented period or supply a justified lower-frequency series.',
    );
  const slopes = new Float64Array((count * (count - 1)) / 2);
  let index = 0;
  for (const [i, a] of observed.entries())
    for (let j = i + 1; j < count; j++) {
      const b = observed[j]!;
      const slope = (b.value - a.value) / ((b.date - a.date) / 86400000);
      valid(numeric(slope), 'A pairwise slope is outside the finite numeric range.');
      slopes[index++] = slope;
    }
  const value = median(slopes);
  return {
    op: calc.op,
    value,
    unit: inputs[0]!.unit + '/day',
    count,
    counts: { valid: count, missing: inputs.length - count, invalid: 0 },
    inputs,
    direction: value > 0 ? 'increasing' : value < 0 ? 'decreasing' : 'flat',
    formula: 'Theil–Sen median pairwise slope per elapsed day',
  };
}

export function compute(
  calc: CalculationDeclaration,
  project: LoadedProject,
  lookup: (id: string) => Source,
): Trace {
  const qualifications = new Set<string>();
  function source(id: string) {
    const result = lookup(id);
    const qualification = result.resource.attribution.qualification;
    if (qualification) qualifications.add(qualification);
    return result;
  }
  function evaluate(): Omit<Trace, 'qualifications'> {
    const { op } = calc;
    if (op === 'rank' || op === 'aggregate') return population(calc, source(calc.sourceId));
    if (op === 'trend') return trend(calc, project, source);
    const { featureId } = calc;
    if (op === 'value') {
      const data = source(calc.sourceId);
      const attr = quantity(data, calc.attribute);
      const row = target(data, featureId);
      return {
        op,
        value: reading(row, attr),
        unit: attr.unit,
        formula: 'Observed ' + attr.name,
        inputs: [observation(data, row, attr)],
      };
    }
    if (op === 'ratio') {
      const top = source(calc.numerator.sourceId),
        bottom = source(calc.denominator.sourceId);
      const a = quantity(top, calc.numerator.attribute, true),
        b = quantity(bottom, calc.denominator.attribute, true);
      pair(project, top, bottom, featureId, a.name, b.name, false);
      const nr = target(top, featureId),
        dr = target(bottom, featureId);
      const n = reading(nr, a),
        d = reading(dr, b);
      requireMeasure(d > 0, 'Ratio requires a finite positive denominator.');
      return {
        op,
        value: (n / d) * (calc.multiplier ?? 1),
        unit: calc.unit,
        formula: 'numerator / denominator × ' + (calc.multiplier ?? 1),
        inputs: [observation(top, nr, a), observation(bottom, dr, b)],
      };
    }
    const first = source(calc.beforeSourceId),
      last = source(calc.afterSourceId);
    const a = quantity(first, calc.attribute, op === 'percent-change'),
      b = quantity(last, calc.attribute, op === 'percent-change');
    pair(project, first, last, featureId, a.name);
    const left = target(first, featureId),
      right = target(last, featureId);
    const { before, after, change, percent } = changeValue(reading(left, a), reading(right, b));
    const relative = op === 'percent-change';
    return {
      op,
      value: relative ? percent : change,
      unit: relative ? '%' : a.unit,
      before,
      after,
      change,
      ...(a.level === 'ratio' && (percent === null || Number.isFinite(percent)) && { percent }),
      formula: relative ? '(after − before) / |before| × 100' : 'after − before',
      inputs: [observation(first, left, a), observation(last, right, b)],
    };
  }
  const trace = evaluate();
  for (const input of trace.inputs)
    if (input.qualification) qualifications.add(input.qualification);
  return { ...trace, qualifications: [...qualifications] };
}
