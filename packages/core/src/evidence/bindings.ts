import { formatNumber, formatUnit } from '@mapbard/knowledge';
import {
  EvidenceFieldSchema,
  type CalculationResult,
  type Compiled,
  type Diagnostic,
  type EvidenceField,
  type EvidenceSpan,
  type LoadedProject,
} from '@mapbard/schema';
import { failure } from '../project/types.js';

type Fields = Pick<Compiled, 'evidenceSpans' | 'evidenceCatalog'>;
type Position = 'calculationId' | 'field' | 'start' | 'end';
type Surface<T = EvidenceSpan> = T extends EvidenceSpan ? Omit<T, Position> : never;

export function fieldUnit(result: CalculationResult, field: EvidenceField) {
  switch (field) {
    case 'value':
      return result.unit;
    case 'rank':
    case 'count':
      return null;
    case 'percent':
      return '%';
    default:
      return result.inputs[0]!.unit;
  }
}

function display(
  result: CalculationResult,
  field: EvidenceField,
  precision: number | undefined,
  showUnit: boolean,
) {
  const value = result[field]!;
  const number = (
    precision === undefined
      ? formatNumber(value)
      : new Intl.NumberFormat('en-US', {
          minimumFractionDigits: precision,
          maximumFractionDigits: precision,
        }).format(value)
  )
    .replace(/^-0(?:\.0+)?$/, (zero) => zero.slice(1))
    .replace(/^-/, '−');
  const unit = showUnit && fieldUnit(result, field);
  return number + (unit ? (unit === '%' ? '' : ' ') + formatUnit(unit) : '');
}
function options(parts: string[]) {
  const seen = new Set<string>();
  let field: EvidenceField = 'value';
  let precision: number | undefined;
  let showUnit = true;
  for (const part of parts) {
    const [key, value, ...extra] = part.split('=');
    if (!key || !value || extra.length || seen.has(key)) return;
    seen.add(key);
    if (key === 'field') {
      const parsed = EvidenceFieldSchema.safeParse(value);
      if (!parsed.success) return;
      field = parsed.data;
    } else if (key === 'precision' && /^[0-4]$/.test(value)) precision = Number(value);
    else if (key === 'unit' && /^(true|false)$/.test(value)) showUnit = value === 'true';
    else return;
  }
  return { field, precision, showUnit };
}

/** Mutate the compiler's private validation copy, before callouts or scale titles copy any text. */
export function bindEvidence(project: LoadedProject, diagnostics: Diagnostic[]): Fields {
  if (!project.authoredEvidence) return {};
  const { results } = project.authoredEvidence;
  const spans: EvidenceSpan[] = [];
  const catalog = new Map<string, CalculationResult>();
  function resolve(text: string, surface: Surface, path: Diagnostic['path']) {
    let out = '',
      cursor = 0;
    for (const match of text.matchAll(/\{\{bind\b(?::([^{}]*)\}\})?/gu)) {
      const [id, ...parts] = (match[1] ?? '').split('|');
      const result = id && Object.hasOwn(results, id) ? results[id] : undefined;
      const opts = options(parts);
      if (!id || !result || !opts || result[opts.field] == null) {
        const { surface: kind, ...ids } = surface;
        diagnostics.push(
          failure(
            'BINDING_UNRESOLVED',
            kind === 'legend' || kind === 'annotation' ? 'design' : 'narrative',
            path,
            'Cannot resolve ' + match[0] + ' to a verified numeric field.',
            'Check the calculation ID, field, precision, unit and missing values.',
            { ...ids, ...(id ? { calculationId: id } : {}) },
          ),
        );
        continue;
      }
      out += text.slice(cursor, match.index);
      const start = out.length;
      out += display(result, opts.field, opts.precision, opts.showUnit);
      spans.push({ ...surface, calculationId: id, field: opts.field, start, end: out.length });
      cursor = match.index! + match[0].length;
      if (!catalog.has(id))
        catalog.set(id, {
          ...result,
          unit: result.unit && formatUnit(result.unit),
          inputs: result.inputs.map((i) => ({ ...i, unit: i.unit && formatUnit(i.unit) })),
        });
    }
    return out + text.slice(cursor);
  }
  project.narrative.scenes.forEach((scene, i) => {
    for (const surface of ['title', 'narration'] as const)
      scene[surface] = resolve(scene[surface], { sceneId: scene.id, surface }, [
        'scenes',
        i,
        surface,
      ]);
    const design = project.design.scenes.find((s) => s.sceneId === scene.id);
    design?.annotations.forEach((a, j) => {
      a.text = resolve(a.text, { surface: 'annotation', sceneId: scene.id, annotationId: a.id }, [
        'scenes',
        i,
        'annotations',
        j,
        'text',
      ]);
    });
  });
  project.design.sharedScales.forEach((s, i) => {
    if (s.title)
      s.title = resolve(s.title, { surface: 'legend', scaleId: s.id }, [
        'sharedScales',
        i,
        'title',
      ]);
  });
  return spans.length ? { evidenceSpans: spans, evidenceCatalog: Object.fromEntries(catalog) } : {};
}
