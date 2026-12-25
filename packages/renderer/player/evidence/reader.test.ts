import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import type { CalculationResult, Compiled, EvidenceSpan } from '@mapbard/schema';
import { afterEach, expect, it, vi } from 'vitest';
import { position } from './popover.js';
import { segments } from './reader.js';
import { fieldUnit, renderTrace } from './trace.js';

const span: EvidenceSpan = {
  surface: 'narration',
  sceneId: 'a',
  calculationId: '__proto__',
  start: 7,
  end: 8,
  field: 'value',
};

it('splits adjacent UTF-16 spans without searching for identical strings or normalizing line endings', () => {
  const text = '🌐2\r\n\r\n22!';
  const next = { ...span, start: 8, end: 9 };
  expect(segments(text, [span, next])).toEqual([
    { text: '🌐2\r\n\r\n' },
    { text: '2', span },
    { text: '2', span: next },
    { text: '!' },
  ]);
  expect(() => segments(text, [span, span])).toThrow(/offsets/);
  expect(() => segments(text, [{ ...span, end: 11 }])).toThrow(/offsets/);
});

it('keeps the desktop dialog on screen and clear of the active figure', () => {
  for (const [width, height] of [
    [721, 550],
    [1024, 768],
    [1440, 900],
  ]) {
    for (const left of [0, width / 2 - 40, width - 80]) {
      for (const top of [0, height / 2 - 10, height - 20]) {
        const anchor = { left, right: left + 80, top, bottom: top + 20 };
        const box = position(anchor, 388, 400, width, height);
        const right = box.left + 388;
        const bottom = box.top + (box.maxHeight ?? 400);
        expect(
          box.left >= 12 && box.top >= 12 && right <= width - 12 && bottom <= height - 12,
        ).toBe(true);
        expect(
          box.left >= anchor.right || right <= left || box.top >= anchor.bottom || bottom <= top,
        ).toBe(true);
      }
    }
  }
});

const result: CalculationResult = {
  op: 'rank',
  specSha256: 'sha256:' + '1'.repeat(64),
  formula: 'Competition rank where site_name == "a_b"',
  value: 2,
  unit: null,
  qualifications: ['Ties share a rank', 'Test observations'],
  rank: 2,
  count: 7,
  ambiguousRankRange: [1, 3],
  moe: 0.2,
  inputs: [
    {
      sourceId: 'test',
      featureId: 'Station A',
      attribute: 'daily_mean',
      value: 0,
      label: 'Site',
      sha256: 'sha256:' + '2'.repeat(64),
      unit: 'people',
      url: 'javascript:alert(1)',
      qualification: 'Test observations',
    },
  ],
};
afterEach(() => vi.unstubAllGlobals());
function traceFixture(traceResult: CalculationResult) {
  class Element {
    children: (Element | string)[] = [];
    append(...elements: (Element | string)[]) {
      this.children.push(...elements);
    }
    replaceChildren(...elements: Element[]) {
      this.children = elements;
    }
  }
  vi.stubGlobal('document', { createElement: () => new Element() });
  const body = new Element();
  const story = {
    resources: [],
    scenes: ['test', 'unrelated'].map((sourceId) => ({
      observations: { series: [{ sourceId }] },
      chart: {
        rows: [
          { featureId: 'Station A', label: sourceId === 'test' ? 'River gauge' : 'Wrong station' },
        ],
      },
    })),
    evidenceCatalog: { [span.calculationId]: traceResult },
  } as unknown as Compiled;
  renderTrace(story, span, body as unknown as HTMLElement);
  return { body, story };
}

it('distinguishes counted features, missing values and empty source traces', () => {
  const input = { ...result.inputs[0]!, attribute: undefined, unit: null, value: null };
  const count: CalculationResult = {
    op: 'aggregate',
    formula: 'count(*) where active == true',
    specSha256: result.specSha256,
    value: 1,
    count: 1,
    counts: { valid: 1, missing: 0, invalid: 0 },
    inputs: [input],
    qualifications: [],
    unit: null,
  };
  const text = (change: Partial<CalculationResult>) =>
    JSON.stringify(traceFixture({ ...count, ...change }).body);
  expect(text({})).toMatch(/Count.*1 valid.*River gauge.*Counted.*SHA-256/);
  expect(text({})).not.toContain('Missing');
  expect(text({ formula: 'count(name)', inputs: [{ ...input, attribute: 'name' }] })).toContain(
    'Counted',
  );
  const zero = { ...count, count: 0, value: 0, counts: { valid: 0, missing: 0, invalid: 0 } };
  const empty = text({ ...zero, inputs: [{ ...input, featureId: undefined }] });
  expect(empty).toContain('No matching rows');
  expect(empty).not.toContain('Observations · 1');
  expect(
    text({
      ...zero,
      formula: 'count(level)',
      inputs: [{ ...input, attribute: 'level' }],
      counts: { ...zero.counts, missing: 1 },
    }),
  ).toContain('Missing');
});

it('shows rank uncertainty, input-level qualifications and inert untrusted source text', () => {
  const { body, story } = traceFixture(result);
  const trace = JSON.stringify(body);
  for (const text of [
    'Rank 2 of 7',
    'Possible ranks 1–3',
    'Margin of error ±0.2 people',
    '0 people',
    'Competition rank where site name == \\"a_b\\"',
    'Ties share a rank',
    'Test observations',
    'Station A',
    'daily mean',
    'Site',
  ])
    expect(trace).toContain(text);
  expect(trace).not.toContain('javascript:');
  expect(trace).not.toContain('Wrong station');
  expect(trace).toMatch(/Observations · 1.*River gauge.*Station A.*Test observations/);
  expect(trace.match(/Test observations/g)).toHaveLength(1);
  expect(() =>
    renderTrace(story, { ...span, calculationId: 'constructor' }, body as unknown as HTMLElement),
  ).toThrow(/Missing evidence/);
});

it('uses physical units for the inputs of a percentage change, never for counts or rank', () => {
  const change = { ...result, op: 'percent-change' as const, unit: '%' };
  for (const field of ['value', 'percent'] as const) expect(fieldUnit(change, field)).toBe('%');
  for (const field of ['before', 'after', 'change'] as const)
    expect(fieldUnit(change, field)).toBe('people');
  for (const field of ['count', 'rank'] as const) expect(fieldUnit(result, field)).toBeNull();
});

it('keeps the shipped reader and stylesheet together below 15 KiB gzip', () => {
  const require = createRequire(import.meta.url);
  const size = (path: string) =>
    gzipSync(readFileSync(require.resolve('@mapbard/renderer/vendor/' + path))).length;
  expect(size('tier-evidence.js') + size('style-evidence.css')).toBeLessThanOrEqual(15 * 1024);
});
