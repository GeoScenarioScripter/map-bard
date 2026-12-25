import type { CalculationResult, EvidenceField, EvidenceSpan } from '@mapbard/schema';
import type { CompiledStory } from '../types.js';

const operations = {
  value: 'Observed value',
  change: 'Change',
  'percent-change': 'Percentage change',
  ratio: 'Ratio',
  rank: 'Rank',
  aggregate: 'Aggregate',
  trend: 'Trend',
};
const fields = {
  before: 'Before',
  after: 'After',
  change: 'Change',
  percent: 'Percentage change',
  rank: 'Rank',
  count: 'Count',
  moe: 'Margin of error',
};

export function fieldUnit(result: CalculationResult, field: EvidenceField) {
  if (field === 'rank' || field === 'count') return null;
  if (field === 'percent') return '%';
  if (field === 'value') return result.unit;
  return result.inputs[0]!.unit;
}

function quantity(value: number | null, unit: string | null) {
  if (value === null) return 'Missing';
  // Keep the stored precision, including very small nonzero slopes.
  const text =
    (value < 0 ? '−' : '') +
    String(Math.abs(value)).replace(/^\d+/, (digits) =>
      digits.replace(/\B(?=(\d{3})+(?!\d))/g, ','),
    );
  return text + (unit === '%' ? '%' : unit ? ' ' + unit : '');
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text: string, name?: string) {
  const item = document.createElement(tag);
  item.textContent = text;
  if (name) item.className = 'mb-evidence-' + name;
  return item;
}

function counts({ valid, missing, invalid }: NonNullable<CalculationResult['counts']>) {
  return valid + ' valid · ' + missing + ' missing · ' + invalid + ' invalid';
}

export function renderTrace(story: CompiledStory, span: EvidenceSpan, body: HTMLElement) {
  const { calculationId: id, field } = span;
  const catalog = story.evidenceCatalog;
  const result = catalog && Object.hasOwn(catalog, id) ? catalog[id] : undefined;
  if (!result || !Number.isFinite(result[field]))
    throw Error('Missing evidence. Rebuild this story.');
  const isCount = result.op === 'aggregate' && result.formula.startsWith('count(');
  const operation = isCount ? 'Count' : operations[result.op];
  const name =
    field === 'value' || fields[field] === operation
      ? operation
      : operation + ' · ' + fields[field];
  const value = quantity(result[field]!, fieldUnit(result, field));
  body.replaceChildren(element('p', name, 'label'), element('h2', value));
  if (field !== 'value' && result.value !== null && result.op !== 'rank')
    body.append(element('p', operation + ' · ' + quantity(result.value, result.unit)));
  if (result.rank !== undefined)
    body.append(element('p', 'Rank ' + result.rank + ' of ' + result.count));
  if (result.ambiguousRankRange)
    body.append(element('p', 'Possible ranks ' + result.ambiguousRankRange.join('–')));
  if (result.moe !== undefined)
    body.append(element('p', 'Margin of error ±' + quantity(result.moe, fieldUnit(result, 'moe'))));
  if (result.direction) body.append(element('p', 'Direction · ' + result.direction));
  if (result.counts) body.append(element('p', counts(result.counts)));
  else if (result.rank === undefined && result.count !== undefined)
    body.append(element('p', 'Count · ' + result.count));
  // Keep filter literals verbatim while making column names readable.
  const formula = result.formula.replace(/"(?:[^"\\]|\\.)*"|\b\w+_\w+\b/g, (token) =>
    token.startsWith('"') ? token : token.replaceAll('_', ' '),
  );
  body.append(element('p', formula, 'formula'));
  const sources = new Map(story.resources.map((source) => [source.id, source]));
  const shared = new Set(result.qualifications);
  for (const { sourceId, qualification } of result.inputs) {
    if (qualification && qualification !== sources.get(sourceId)?.qualification)
      shared.delete(qualification);
  }
  for (const note of shared) body.append(element('p', note, 'note'));

  if (result.groups?.length) {
    body.append(element('h3', 'Groups'));
    for (const group of result.groups) {
      body.append(
        element('strong', group.group + ' · ' + quantity(group.value, result.unit)),
        element('p', counts(group.counts)),
      );
    }
  }
  // A feature ID can recur in unrelated datasets. Scope chart labels to their source.
  const labels = new Map<string, Map<string, string>>();
  for (const scene of story.scenes) {
    if (!scene.chart || !scene.observations) continue;
    for (const { sourceId } of scene.observations.series) {
      const names = labels.get(sourceId) ?? new Map<string, string>();
      for (const row of scene.chart.rows) names.set(row.featureId, row.label);
      labels.set(sourceId, names);
    }
  }
  const seen = new Set<string>();
  const list = element('ol', '');
  // Empty selections retain one source-only input for attribution.
  const empty = isCount && result.inputs.every((input) => !input.featureId);
  for (const input of result.inputs) {
    const row = element('li', '');
    // Identify the observation first. A long agency credit can be shared by
    // dozens of rows in a rank or aggregate, including both estimates and MOEs.
    const label = input.featureId && labels.get(input.sourceId)?.get(input.featureId);
    const heading = label || input.featureId || input.date || input.label;
    const meta = [
      label && label !== input.featureId && input.featureId,
      input.featureId && input.date,
      input.attribute?.replaceAll('_', ' '),
    ].filter(Boolean);
    let reading = quantity(input.value, input.unit);
    if (empty) reading = 'No matching rows';
    else if (isCount && input.value === null) {
      // count(*) and nonnumeric columns have no numeric reading in the trace.
      // Mixed column counts don't encode each row's validity.
      if (!input.attribute || result.counts?.valid === result.inputs.length) reading = 'Counted';
      else if (result.counts?.missing !== result.inputs.length) reading = 'See totals';
    }
    row.append(element('strong', heading), element('strong', reading));
    if (meta.length) row.append(element('small', meta.join(' · ')));
    const source = sources.get(input.sourceId);
    const credit = element('small', '');
    const title = source?.name || input.sourceId;
    if (input.url && /^https?:\/\//i.test(input.url)) {
      const link = element('a', title + ' ↗');
      link.href = input.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      credit.append(link);
    } else credit.append(title);
    const hash = element('code', 'SHA-256 ' + input.sha256.slice(7, 19));
    hash.title = input.sha256;
    credit.append(' · ', hash);
    row.append(credit);
    if (!seen.has(input.sourceId)) {
      for (const line of new Set([input.label, source?.credit])) {
        if (line && line !== heading && line !== title) row.append(element('small', line));
      }
    }
    const notes = new Set([
      input.qualification,
      !seen.has(input.sourceId) && source?.qualification,
    ]);
    for (const note of notes) {
      if (note && !shared.has(note)) row.append(element('small', note));
    }
    seen.add(input.sourceId);
    list.append(row);
  }
  body.append(element('h3', empty ? 'Source' : 'Observations · ' + result.inputs.length), list);
}
