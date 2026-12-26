import type { LoadedProject } from '@mapbard/schema';

// Compare phrases, never a bag of numbers. Keep signs, precision, hemispheres,
// identifier prefixes and the complete range. URLs aren't citation text.
const month =
  '(?:January|February|March|April|May|June|July|August|September|October|November|December)';
const phrases = [
  /\b\d{4}\s*[/–-]\s*(?:\d{4}|\d{2})\b(?!-\d)/g,
  new RegExp('\\b\\d{1,2}\\s+' + month + '\\b', 'gi'),
  new RegExp('\\b' + month + '\\s+\\d{1,2}\\b', 'gi'),
  /\b\d+(?:\.\d+)?\s*°\s*[NSEW]\b/gi,
  /\b(?:indicator|glacier|station|site|record|id)\s*#?\s*\d+\b/gi,
  /\b[A-Z][A-Z0-9.-]*\s*\(\d{4}\)/g,
  /(?:\b(?:copyright|database right)|©)\s+\d{4}\b/gi,
  /\bCC(?: BY(?:-(?:SA|NC|ND))*)?\s+\d+\.\d+\b/gi,
  /\b\d+(?:\.\d+)?\s*%\s*(?:confidence|margins? of error|CI)\b/gi,
];
const basis = /\bper\s+(\d{1,3}(?:,\d{3})+|\d+)\b/gi;
const age = /\bunder[ -](\d+)s?\b/gi;
const cutoff = /\b(?:query starts at|(?:query )?threshold(?: of)?)\s+(\w+)\s+(\d+(?:\.\d+)?)\b/gi;
const minimum = /\b(\w+)\s+(\d+(?:\.\d+)?)\s+(?:and above|or higher)\b/gi;
const starting = /\b(\w+)(?: variants)? starting at (\d+(?:\.\d+)?)\b/gi;
const key = (text: string) =>
  text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\s*°\s*/g, '°')
    .replace(/\s*%\s*/g, '% ');

export function metadataMask(project: LoadedProject) {
  const verified = new Set<string>();
  const bases = new Set<number>();
  const ages = new Set<string>();
  const thresholds = new Set<string>();
  const counts = new Set(project.narrative.dataSources.map((s) => s.profile.featureCount));
  const filters = new Set<string>();
  for (const item of [
    ...project.design.scenes.flatMap((s) => s.layers),
    ...(project.authoredEvidence?.calculations ?? []),
  ]) {
    if ('filter' in item && typeof item.filter?.value === 'number') {
      const { attribute, op, value } = item.filter;
      filters.add(attribute + ' ' + op + ' ' + value);
    }
  }
  function index(text: string) {
    for (const pattern of phrases)
      for (const [phrase] of text.matchAll(pattern)) verified.add(key(phrase));
    for (const [, field, value] of [...text.matchAll(cutoff), ...text.matchAll(minimum)])
      thresholds.add(key(field + ' ' + value));
  }
  for (const { text } of project.authoredEvidence?.credits ?? [])
    index(text.replace(/https?:\/\/[^\s)]+/gi, ''));
  for (const { observationLabel, attribution, attributes } of project.project.resources.data) {
    for (const text of [
      observationLabel,
      attribution.label,
      attribution.license,
      attribution.qualification,
    ])
      if (text) index(text);
    for (const attr of attributes) {
      if (attr.confidenceLevel) {
        for (const suffix of ['confidence', 'margin of error', 'margins of error', 'ci'])
          verified.add(attr.confidenceLevel + '% ' + suffix);
      }
      if (attr.multiplier) bases.add(attr.multiplier);
      if (!attr.unit) continue;
      for (const [, number] of attr.unit.matchAll(basis))
        bases.add(Number(number!.replaceAll(',', '')));
      for (const [, limit] of attr.unit.matchAll(age)) ages.add(limit!);
    }
  }
  return (
    text: string,
    sceneId: string | undefined,
    unitAfter: (rest: string) => string | undefined,
  ) => {
    const positions = new Set<number>();
    function mark(pattern: RegExp, accepts: (m: RegExpMatchArray) => boolean) {
      for (const m of text.matchAll(pattern)) {
        const start = m.index!;
        const rest = text.slice(start + m[0].length);
        if (
          /[0-9]$/.test(m[0]) &&
          (/^(?:[.,]\d|[eE][+-]?\d)/.test(rest) || unitAfter(rest.trimStart()))
        )
          continue;
        if (accepts(m)) for (let i = start; i < start + m[0].length; i++) positions.add(i);
      }
    }
    for (const pattern of phrases) mark(pattern, ([phrase]) => verified.has(key(phrase!)));
    for (const pattern of [cutoff, minimum, starting])
      mark(pattern, ([, field, value]) => thresholds.has(key(field + ' ' + value)));
    mark(basis, ([, value]) => bases.has(Number(value!.replaceAll(',', ''))));
    mark(age, (m) => {
      // "Under 19" by itself can describe a measurement below a threshold.
      const before = text.slice(0, m.index);
      const after = text.slice(m.index! + m[0].length);
      return (
        ages.has(m[1]!) &&
        (/s$/i.test(m[0]) ||
          /\b(?:aged?|ages|residents|people|children|population)\s*$/i.test(before) ||
          /^\s+(?:residents|people|children|population)\b/i.test(after))
      );
    });
    mark(
      /\b(\d+(?:,\d{3})*)\s+(?:sites|gauges|stations|rows|features|records|observations)\b/gi,
      ([, value]) => counts.has(Number(value!.replaceAll(',', ''))),
    );
    mark(/\b([\w.]+)\s*(==|!=|<=|>=|<|>)\s*(-?\d+(?:\.\d+)?)\b/g, ([, field, op, value]) =>
      filters.has(field + ' ' + op + ' ' + value),
    );
    const layers = project.narrative.scenes.find((scene) => scene.id === sceneId)?.layers ?? [];
    mark(
      /\b(\d+(?:\.\d+)?)\s*km\s+(?:Web Mercator )?(?:grid|cells?|hexagons?|bins?)\b/gi,
      ([, value]) => layers.some((layer) => layer.aggregate?.cellKm === Number(value)),
    );
    mark(/\b(\d+(?:\.\d+)?)[ -]hours?\s+trail\b/gi, ([, value]) =>
      layers.some((layer) => layer.trip?.trailHours === Number(value)),
    );
    return positions;
  };
}
