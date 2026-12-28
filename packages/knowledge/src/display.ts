// Reader-facing text rules. Authored values keep their spelling; only the display form changes.
import type { Compiled } from '@mapbard/schema';

const SUPERSCRIPTS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
};

/** Caret exponents become superscripts (`ft^3/s` → `ft³/s`, `m^-1` → `m⁻¹`); nothing else changes. */
export function formatUnit(unit: string): string {
  return unit.replace(/\^([+-]?\d+)/g, (_, exponent: string) =>
    [...exponent].map((char) => SUPERSCRIPTS[char]!).join(''),
  );
}

/** Fallback title for an identifier: `daily_mean_discharge` → "Daily mean discharge". */
export function humanizeId(id: string): string {
  const words = id
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s_.-]+/)
    .filter(Boolean)
    .map((word) => word.toLowerCase());
  const text = words.join(' ');
  return text ? text[0]!.toUpperCase() + text.slice(1) : id;
}

const INTEGER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const HUNDREDTHS = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const SMALL = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 });

/** Legend numbers: thousands separators and no float noise (8253.333 → "8,253"). */
export function formatNumber(value: number): string {
  const magnitude = Math.abs(value);
  const formatted =
    Number.isInteger(value) || magnitude >= 1000
      ? INTEGER.format(value)
      : magnitude >= 1
        ? HUNDREDTHS.format(value)
        : SMALL.format(value);
  return formatted.replace(/^-0(?:\.0+)?$/, (zero) => zero.slice(1));
}

/** Keep legend grouping where it preserves the measurement. Never round a chart reading. */
function exactNumber(value: number): string {
  const label = formatNumber(value);
  return Number(label.replaceAll(',', '')) === value ? label : String(value);
}

/**
 * Shared plain text for a parsed scene's panel captions and accessible chart rows.
 * The compiler already verified the pairing. Index each series by its own feature IDs,
 * never by the order of rows in a source. Keep qualifications attached to their source.
 */
export function resolveViewDisplay(
  compiled: Pick<Compiled, 'scales' | 'resources'>,
  scene: Pick<Compiled['scenes'][number], 'observations' | 'chart'>,
) {
  const { observations, chart } = scene;
  if (!observations) return;
  const scale = compiled.scales.find((item) => item.id === observations.scaleId);
  if (scale?.kind !== 'numeric-size' || !scale.unit) return;
  const unitLabel = scale.unitLabel ?? formatUnit(scale.unit);
  const series = observations.series.map(({ runtimeLayerId, sourceId, observationLabel }) => ({
    runtimeLayerId,
    sourceId,
    observationLabel,
    qualification: compiled.resources.find((r) => r.kind === 'data' && r.id === sourceId)
      ?.qualification,
  }));
  const samples = chart
    ? observations.series.map(({ points }) => new Map(points.map((p) => [p.featureId, p.value])))
    : [];
  const rows = (chart?.rows ?? []).map(({ featureId, label }) => ({
    featureId,
    label,
    marks: series.map(({ runtimeLayerId }, i) => {
      const value = samples[i]!.get(featureId)!;
      return { runtimeLayerId, value, text: `${exactNumber(value)} ${unitLabel}` };
    }),
  }));
  return { title: scale.title, unitLabel, series, rows };
}
