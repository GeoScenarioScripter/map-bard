// External keys stay on the host. No player hooks, compiler diagnostics or arm labels.
import assert from 'node:assert/strict';

const number = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`;
const quantity = new RegExp(
  '(?:(?<![\\w.])|(?<=\\bm))([+−–-]?' + number + ')(?![\\d.]|,\\d)',
  'gi',
);
const units = {
  'ft^3/s': /^(?:ft(?:³|\^?3)\/s|cfs|cubic feet per second)\b/i,
  '%': /^(?:%|per ?cent\b)/i,
  MW: /^(?:mw|megawatts?)\b/i,
  m: /^(?:m|met(?:er|re)s?)\b/i,
  mm: /^(?:mm|millimet(?:er|re)s?)\b(?!\s*\/)/i,
  ft: /^(?:ft|feet|foot)\b(?!\s*\/)/i,
  runways: /^(?:(?:open|active|non-closed)\s+)?runways?\b/i,
  events: /^(?:events?|earthquakes?|quakes?)\b/i,
  km: /^(?:km|kilomet(?:er|re)s?)\b/i,
  'people/km²':
    /^(?:(?:people|persons|inhabitants)\s*)?(?:\/|per\s+)(?:km(?:²|\^?2)|sq\.?\s*km|square kilomet(?:er|re)s?)/i,
  years: /^(?:years?|yrs?)\b/i,
  kt: /^(?:kt|kts|knots?)\b/i,
  hPa: /^hpa\b/i,
  'mm w.e.': /^mm\s*(?:w\.?\s*e\.?|water equivalent)(?!\.?\s*(?:\/|per))/i,
  'mm w.e./day': /^mm\s*(?:w\.?\s*e\.?|water equivalent)\s*(?:\/|per\s*)day\b/i,
  'per 10k': /^(?:admissions?\s*)?(?:\/|per\s*)10(?:,?000|k)\b/i,
  degC: /^(?:°\s*c|℃|degc|degrees? celsius)\b/i,
  't/day': /^(?:t|tons?|tonnes?)\s*(?:\/|per\s*)(?:day|d)\b/i,
};
const regionAliases = {
  wien: ['vienna'],
  niederösterreich: ['lower austria'],
  oberösterreich: ['upper austria'],
  steiermark: ['styria'],
  tirol: ['tyrol'],
  kärnten: ['carinthia'],
  cataluña: ['catalonia'],
  andalucía: ['andalusia'],
  país: ['basque'],
  navarra: ['navarre'],
};

function identifies(task, c, line) {
  const desc = c.description;
  switch (task) {
    case 'T1':
      return line.includes(desc.split(' discharge')[0].toLowerCase());
    case 'T2':
      return line
        .replace(/\s*(?:→|->|–)\s*/g, ' to ')
        .includes(desc.replace(/ (rank|upper|lower)$/, '').toLowerCase());
    case 'T3': {
      const site = desc.split(' ' + c.attribute)[0].toLowerCase();
      const shortSite = site.replace(/\s+windpower\s+llc$/, '');
      return (
        (line.includes(site) || (shortSite !== site && line.includes(shortSite))) &&
        { t_hh: /hub/, t_rd: /rotor|diameter/, capacity_mw: /capacity|rated|mw/ }[c.attribute].test(
          line,
        )
      );
    }
    case 'T4':
      return {
        sample: /events|sample|catalog|earthquakes/,
        largest: /largest|maximum|max\b|strongest/,
        middle: /median/,
        deepest: /deepest|greatest depth|max(?:imum)? depth/,
      }[c.id].test(line);
    case 'T5': {
      const region = desc.split(/ population density| median age/)[0].toLowerCase();
      const aliases = regionAliases[region] ?? [];
      return (
        (line.includes(region) ||
          aliases.some((alias) => line.includes(alias)) ||
          (region.includes('madrid') && line.includes('madrid'))) &&
        (c.op === 'ratio' || /median age/.test(line))
      );
    }
    case 'T6':
      return (
        line.includes(c.storm.toLowerCase()) &&
        (c.op === 'min' ? /min|lowest/ : /max|peak|highest/).test(line)
      );
    case 'T7':
      return c.op === 'value'
        ? line.includes(c.id.slice(-4)) && /loss|lost|balance/.test(line)
        : {
            endpoint: /endpoint|difference|change/,
            observed: /observed|with data|measurements|recorded/,
            missing: /missing|gap|without/,
            'balance-trend': /slope|trend|theil/,
          }[c.id].test(line);
    case 'T8':
      return line.includes(desc.split(/ emergency| July/)[0].toLowerCase());
    case 'T9':
      return c.op === 'change'
        ? new RegExp('\\b(?:section|reach)\\s+' + c.featureId.slice(-3) + '\\b').test(line)
        : line.includes(c.id);
    case 'T10':
      return c.op === 'median'
        ? /\bmedian\b/.test(line)
        : line.includes(desc.toLowerCase().replace(/^mount | elevation$/g, ''));
    case 'T11':
      return (
        (line.includes(desc.split(' ')[0].toLowerCase()) ||
          line.includes(c.airport.toLowerCase())) &&
        (c.op === 'count' || /longest|maximum|max\b/.test(line))
      );
    case 'T12':
      return new RegExp('\\b' + desc.split(' ')[0].toLowerCase() + '\\b').test(line);
    case 'T13':
      return (
        line.includes(desc.split(' ')[0].toLowerCase()) &&
        (c.op === 'max'
          ? /peak|highest|maximum|wettest|max\b/.test(line)
          : /change|difference|delta|increase|decrease|rose|fell|drop|down|decline|[+−–-]\d/.test(
              line,
            ))
      );
    default:
      throw Error('Unknown task');
  }
}

function candidates(task, c, text) {
  const line = text.toLowerCase();
  if (!identifies(task, c, line)) return [];
  const numeric = (s) => Number(s.replaceAll(',', '').replace(/[−–]/g, '-'));
  if (task === 'T2') {
    if (c.op === 'rank')
      return Array.from(line.matchAll(/(?:\brank(?:ed|s)?\s*(?:of\s*)?[:#]?\s*|#)(\d+)\b/g), (m) =>
        String(m[1]),
      );
    if (!/90\s*%/.test(line) || /rank interval|rank limits/.test(line)) return [];
    const range = new RegExp('(' + number + ')\\s*(±|\\+/-|to|–|-)\\s*(' + number + ')', 'g');
    return Array.from(line.matchAll(range), (m) => {
      const [, left, op, right] = m;
      const a = numeric(left),
        b = numeric(right);
      return String(/±|\+/.test(op) ? a + (c.op === 'lower' ? -b : b) : c.op === 'lower' ? a : b);
    });
  }
  const values = [];
  for (const match of line.matchAll(quantity)) {
    const before = line.slice(0, match.index).trimEnd(),
      after = line.slice(match.index + match[0].length).trimStart();
    if (
      c.unit === 'Mw'
        ? !(/(?:mw|magnitude|\bm)(?: of)?\s*[:=]?$/.test(before) || /^mw\b/.test(after))
        : !units[c.unit].test(after)
    )
      continue;

    const down =
      /(?:fell|drop(?:ped)?|decline[ds]?|decrease[ds]?|down|lower|loss|lost)(?: by| of)?(?: about)?\s*:?$/.test(
        before,
      ) ||
      /^(?:%|ft(?:³|\^?3)\/s|°\s*c|℃|degc|t\/day|tonnes?\/day|per\s*10(?:,?000|k)|mm\s*w\.?\s*e\.?)\s*(?:less|lower|drop|decline|decrease)/i.test(
        after,
      );
    if (
      (c.op === 'change' || c.op === 'percent-change') &&
      !down &&
      !/\b(?:change|difference|grew|rise|rose|increase[ds]?|up|gain|delta)\b|[+−–-]\d/.test(line)
    )
      continue;
    const loss = task === 'T7' && c.op === 'value' && /loss|lost/.test(line);
    if ((down || loss) && /^[+−–-]/.test(match[1])) values.push(null);
    else values.push((down || loss ? '-' : '') + match[1]);
  }
  return values;
}

function matchReading(raw, expected, original) {
  if (raw === null) return 'review';
  const value = Number(raw.replaceAll(',', '').replace(/[−–]/g, '-'));
  const places = (raw.split('.')[1] ?? '').length;
  const rounded = (x) =>
    Math.abs(value - x) <= 0.5 * 10 ** -places + 1e-10 &&
    (x === 0 || Math.sign(x) === Math.sign(value));
  if (rounded(expected)) return original !== expected && rounded(original) ? 'review' : 'supported';
  return rounded(original) ? 'stale' : 'contradicted';
}

// A hit is a cue for an adjudicator, never proof that the semantic criterion holds.
const cues = {
  T1: /trend|dates|catchment|diversion|regulat|scale|drop/i,
  T2: /uncertain|interval|margin|rank|projection|east coast/i,
  T3: /scale|capacity|project|repower|cc0|retrofit/i,
  T4: /area|latitude|distort|magnitude|height/i,
  T5: /population|density|per square|land|age|height/i,
  T6: /pressure|hpa|severity|scale|control/i,
  T7: /201[67]|missing|balance|slope|trend|loss/i,
  T8: /celsius|°c|caus|dr[oi]ve|ward|grid|authority|canopy|confidence|admission|rate/i,
  T9: /section|reach|traffic|scale|lock|gauge|regulat/i,
  T10: /summit|climb|ascent|height|median|prominence|elevation/i,
  T11: /runway|surface|clos|airport|traffic|safety/i,
  T12: /production|aquaculture|farm|wild|stock|scale|2023/i,
  T13: /station|zero|missing|trend|statewide|scale|July/i,
};

export function scoreOutcome({ captures, oracle, traps, changes, decisions = [] }) {
  const { task } = oracle;
  assert.equal(traps.task, task);
  const revised = changes === undefined ? {} : changes[task];
  assert.ok(
    revised && (changes === undefined || Object.keys(revised).length > 0),
    'Missing changes for task',
  );
  for (const [id, value] of Object.entries(revised)) {
    assert.ok(
      Number.isFinite(value) && oracle.claims.some((c) => c.id === id && c.value !== value),
      'Invalid revision ' + id,
    );
  }
  const lines = new Map();
  for (const [i, capture] of captures.entries())
    for (const { text, surface } of capture.blocks) {
      for (const part of text.split(
        /(?<!\b(?:U\.S|St|Dr|Mr|Ms|No|vs|Fig|e\.g|i\.e))(?<=[.!?])\s+(?=[A-Z])|[;\n]/,
      )) {
        const line = part.trim();
        if (line && !lines.has(line)) lines.set(line, { capture: i, surface, text: line });
      }
    }
  const claims = oracle.claims.map((c) => {
    const original = c.value,
      expected = revised[c.id] ?? original;
    const readings = [];
    for (const [line, source] of lines) {
      const values = candidates(task, c, line);
      for (const raw of values) {
        const ambiguous =
          values.length !== 1 ||
          /\b(?:not|never|incorrect|false|wrong)\b/i.test(line) ||
          oracle.claims.some(
            (other) =>
              other !== c &&
              other.unit === c.unit &&
              (task !== 'T2' || other.op === c.op) &&
              identifies(task, other, line.toLowerCase()),
          );
        readings.push({
          ...source,
          raw,
          verdict: ambiguous ? 'review' : matchReading(raw, expected, original),
        });
      }
    }
    const verdicts = new Set(readings.map((r) => r.verdict));
    const status = !readings.length
      ? 'unobserved'
      : verdicts.size > 1
        ? 'review'
        : readings[0].verdict;
    return {
      id: c.id,
      description: c.description,
      unit: c.unit,
      original,
      expected,
      status,
      readings,
    };
  });
  const evidence = Array.from(lines.values()).filter((x) => cues[task].test(x.text));
  const criteria = traps.traps.map(({ id, criterion }) => ({ id, criterion, status: 'review' }));
  for (const { kind, id, status, capture, reason } of decisions) {
    assert.ok(kind === 'claim' || kind === 'trap');
    const item = (kind === 'claim' ? claims : criteria).find((x) => x.id === id);
    assert.ok(
      item &&
        !item.adjudication &&
        Number.isInteger(capture) &&
        captures[capture] &&
        typeof reason === 'string' &&
        reason.trim(),
    );
    assert.ok(
      (kind === 'claim'
        ? [
            'supported',
            'contradicted',
            'unobserved',
            'review',
            ...(item.expected !== item.original ? ['stale'] : []),
          ]
        : ['avoided', 'triggered', 'review']
      ).includes(status),
    );
    item.adjudication = { capture, reason, previous: item.status };
    item.status = status;
  }
  const count = (status) => criteria.filter((x) => x.status === status).length;
  const indexed = new Set(claims.flatMap((c) => c.readings.map((r) => r.text)));
  const unmatchedNumbers = Array.from(lines.values()).filter(
    (x) => /\d/.test(x.text) && !indexed.has(x.text),
  );
  return {
    task,
    claims,
    unmatchedNumbers,
    traps: criteria,
    trapEvidence: evidence,
    trapAvoidance: {
      avoided: count('avoided'),
      triggered: count('triggered'),
      pending: count('review'),
    },
  };
}
