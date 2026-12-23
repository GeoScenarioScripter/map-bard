import { formatUnit } from '@mapbard/knowledge';
import {
  EvidenceFieldSchema,
  type Compiled,
  type Diagnostic,
  type EvidenceSpan,
  type LoadedProject,
} from '@mapbard/schema';
import { failure } from '../project/types.js';
import { fieldUnit } from './bindings.js';

const numbers =
  /(?<![\w.])[+−-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?(?!\d)/gu;
const dates = /\b\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?)?\b/g;
const stationIds = /\b[A-Za-z]\w*-(?:\w+-)*\d\w*\b/g;
const blank = (s: string) => ' '.repeat(s.length);
const units = [
  '%',
  'km',
  'm',
  'ft',
  'mi',
  'kg',
  'g',
  'ha',
  'mph',
  '°C',
  '°F',
  '°',
  'km²',
  'm²',
  'km/h',
  'm/s',
  'ft³/s',
  'm³/s',
];

/** Compare only literal claims. A rounded measurement must agree to the last displayed place. */
export function lintNumbers(project: LoadedProject, compiled: Compiled): Diagnostic[] {
  if (!project.authoredEvidence) return [];
  const diagnostics: Diagnostic[] = [];
  const exempt = new Set<number>();
  const confidence = new Set<number>();
  const known = new Set(units);
  function allowYear(label?: string) {
    for (const match of label?.matchAll(/\b\d{4}\b/g) ?? []) exempt.add(Number(match[0]));
  }
  for (const source of project.project.resources.data) {
    allowYear(source.observationLabel);
    for (const attr of source.attributes) {
      if (attr.unit) known.add(formatUnit(attr.unit));
      if (attr.confidenceLevel) confidence.add(attr.confidenceLevel);
    }
  }
  for (const source of project.narrative.dataSources) exempt.add(source.profile.featureCount);
  for (const scale of project.design.sharedScales)
    for (const member of scale.members) allowYear(member.observationLabel);
  for (const scene of project.narrative.scenes)
    for (const layer of scene.layers) if (layer.trip) exempt.add(layer.trip.trailHours);
  for (const layer of project.design.scenes.flatMap((s) => s.layers))
    if (typeof layer.filter?.value === 'number') exempt.add(layer.filter.value);
  for (const calc of project.authoredEvidence.calculations)
    if ('filter' in calc && typeof calc.filter?.value === 'number') exempt.add(calc.filter.value);
  const facts: Array<{ value: number; unit: string | null }> = [];
  for (const result of Object.values(project.authoredEvidence.results)) {
    for (const field of EvidenceFieldSchema.options) {
      const value = result[field];
      const unit = fieldUnit(result, field);
      if (value != null) facts.push({ value, unit: unit && formatUnit(unit) });
      if (unit) known.add(formatUnit(unit));
    }
    for (const input of result.inputs) {
      allowYear(input.date);
      if (input.value != null)
        facts.push({ value: input.value, unit: input.unit && formatUnit(input.unit) });
    }
  }
  const candidates = [...known].sort((a, b) => b.length - a.length);
  const unitAfter = (rest: string) =>
    candidates.find((u) => rest.startsWith(u) && !/^\w/.test(rest.slice(u.length)));
  const spans = compiled.evidenceSpans ?? [];
  function inspect(
    text: string,
    path: Diagnostic['path'],
    ids: Diagnostic['ids'],
    matches: (span: EvidenceSpan) => boolean,
  ) {
    let literal = text;
    for (const { start, end, calculationId, field } of spans.filter(matches)) {
      // Check the edges before masking. A verified number can still be turned
      // into a different claim by surrounding it with literal signs or digits.
      const prefix = text.slice(0, start);
      const suffix = text.slice(end);
      const span = text.slice(start, end);
      const expected = fieldUnit(compiled.evidenceCatalog![calculationId]!, field);
      const unit = unitAfter(formatUnit(suffix.trimStart()));
      if (
        /[+−-]\s*$|\d[.,]?$/.test(prefix) ||
        /^(?:[.,]?\d|[eE][+-]?\d)/.test(suffix) ||
        (unit && /\d$/.test(span) && unit !== expected)
      ) {
        diagnostics.push(
          failure(
            'CLAIM_NUMBER_CONTRADICTED',
            ids.scaleId || ids.annotationId ? 'design' : 'narrative',
            path,
            'Text next to the binding changes its number or unit.',
            'Remove literal signs and digits next to the binding and use its declared unit.',
            { ...ids, calculationId },
          ),
        );
      }
      literal = literal.slice(0, start) + ' '.repeat(end - start) + literal.slice(end);
    }
    literal = formatUnit(literal.replace(dates, blank).replace(stationIds, blank));
    for (const match of literal.matchAll(numbers)) {
      const token = match[0].replace('−', '-').replaceAll(',', '');
      const value = Number(token);
      const rest = literal.slice(match.index! + match[0].length).trimStart();
      const unit = unitAfter(rest);
      if ((!unit && exempt.has(value)) || (unit === '%' && confidence.has(value))) continue;
      const [mantissa, exponent = '0'] = token.toLowerCase().split('e');
      const tolerance = 0.5 * 10 ** (Number(exponent) - (mantissa!.split('.')[1]?.length ?? 0));
      const matched =
        Number.isFinite(value) &&
        facts.some((f) => (!unit || unit === f.unit) && Math.abs(value - f.value) <= tolerance);
      const diagnostic = failure(
        matched ? 'CLAIM_NUMBER_UNBOUND' : 'CLAIM_NUMBER_CONTRADICTED',
        ids.scaleId || ids.annotationId ? 'design' : 'narrative',
        path,
        'Literal ' +
          match[0] +
          (matched
            ? ' matches an observation but is unbound.'
            : ' has no matching measurement in the evidence.'),
        'Check the value and unit, then replace the literal with a calculation binding.',
        ids,
      );
      diagnostics.push({ ...diagnostic, severity: matched ? 'warning' : 'error' });
    }
  }
  compiled.scenes.forEach((scene, i) => {
    const sceneId = scene.id;
    for (const key of ['title', 'narration'] as const)
      inspect(
        scene[key],
        ['scenes', i, key],
        { sceneId },
        (s) => s.surface === key && s.sceneId === sceneId,
      );
    scene.annotations.forEach((a, j) =>
      inspect(
        a.text,
        ['scenes', i, 'annotations', j, 'text'],
        { sceneId, annotationId: a.id },
        (s) => s.surface === 'annotation' && s.annotationId === a.id && s.sceneId === sceneId,
      ),
    );
  });
  project.design.sharedScales.forEach(({ title, id }, i) => {
    const resolved = compiled.scales.find((s) => s.id === id);
    if (title && resolved)
      inspect(
        resolved.title,
        ['sharedScales', i, 'title'],
        { scaleId: id },
        (s) => s.surface === 'legend' && s.scaleId === id,
      );
  });
  return diagnostics;
}
