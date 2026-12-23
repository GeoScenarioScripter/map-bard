import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AuditScorecardSchema,
  CalculationDeclarationSchema,
  CompiledSchema,
  DiagnosticSchema,
  LockV3Schema,
  ProjectV2Schema,
  ProjectV3Schema,
  StoryV2Schema,
  StoryV3Schema,
  projectJsonSchema,
  storyJsonSchema,
  validateCalculationReferences,
  type CalculationDeclaration,
  type CalculationResult,
  type Compiled,
} from './index.js';

function fixture(name: string): Record<string, unknown> {
  return JSON.parse(
    readFileSync(new URL(`../../../fixtures/v4-foundation/${name}`, import.meta.url), 'utf8'),
  );
}

const sourceId = 'potomac-2024';
const attribute = 'daily_mean_discharge';
const featureId = 'USGS-01638500';
const pair = { beforeSourceId: sourceId, afterSourceId: 'potomac-2025', featureId, attribute };
const operand = { sourceId, attribute };
const calculations: CalculationDeclaration[] = [
  { id: 'flow', op: 'value', featureId, ...operand },
  { id: 'difference', op: 'change', ...pair },
  { id: 'relative', op: 'percent-change', ...pair },
  { id: 'ratio', op: 'ratio', featureId, numerator: operand, denominator: operand, unit: 'times' },
  { id: 'rank', op: 'rank', featureId, order: 'desc', ...operand },
  { id: 'count', op: 'aggregate', sourceId, agg: 'count' },
  {
    id: 'trend',
    op: 'trend',
    featureId,
    attribute,
    series: {
      snapshots: [
        { sourceId, date: '2024-10-01' },
        { sourceId: 'potomac-2025', date: '2025-10-01' },
      ],
    },
  },
];
const version = '0.3.0';
const manifest = ProjectV3Schema.parse({ ...fixture('mapbard.json'), formatVersion: version });
const story = { ...fixture('story.json'), formatVersion: version, calculations };
const base = CompiledSchema.parse(fixture('compiled.expected.json'));
const sha256 = base.input.resources.find((row) => row.id === sourceId)!.sha256;
const input = {
  sourceId,
  featureId,
  attribute,
  sha256,
  label: 'USGS',
  value: 23600,
  unit: 'ft^3/s',
};
const trace: CalculationResult = {
  op: 'value',
  value: 23600,
  unit: 'ft³/s',
  inputs: [input],
  specSha256: sha256,
  formula: 'Observed',
  qualifications: [],
};

describe('M3 format boundaries', () => {
  it('keeps V2 strict while exporting all seven operations and V3 editor contracts', () => {
    expect(StoryV3Schema.parse(story).calculations).toEqual(calculations);
    expect(validateCalculationReferences(manifest.resources.data, calculations)).toEqual([]);
    expect(StoryV2Schema.safeParse({ ...story, formatVersion: '0.2.0' }).success).toBe(false);
    const project = structuredClone(manifest);
    project.resources.data[0]!.attributes[1]!.confidenceLevel = 90;
    expect(ProjectV3Schema.parse(project)).toEqual(project);
    expect(ProjectV2Schema.safeParse({ ...project, formatVersion: '0.2.0' }).success).toBe(false);
    expect(JSON.stringify(projectJsonSchema(version))).toContain('confidenceLevel');
    expect(JSON.stringify(storyJsonSchema(version))).toContain('percent-change');
    expect(JSON.stringify(storyJsonSchema())).not.toContain('calculations');
  });
  it('rejects malformed operands, duplicate IDs, stray fields and undeclared references', () => {
    expect(
      StoryV3Schema.safeParse({ ...story, calculations: [...calculations, calculations[0]] })
        .success,
    ).toBe(false);
    for (const invalid of [
      { ...calculations[0], id: 'bad|id' },
      { ...calculations[0], edited: true },
      { ...calculations[3], multiplier: Infinity },
      { ...calculations[5], agg: 'sum' },
      { ...calculations[6], series: { sourceId } },
    ])
      expect(CalculationDeclarationSchema.safeParse(invalid).success).toBe(false);
    const diagnostics = validateCalculationReferences(manifest.resources.data, [
      {
        id: 'count',
        op: 'aggregate',
        sourceId,
        agg: 'count',
        filter: { attribute: 'unknown', op: '==', value: 1 },
      },
      { id: 'bad', op: 'change', ...pair, afterSourceId: 'absent' },
    ]);
    expect(diagnostics.map((d) => d.path)).toEqual([
      ['calculations', 0, 'filter', 'attribute'],
      ['calculations', 1, 'afterSourceId'],
    ]);
  });
  it('validates the CLI-managed result map and preserves arbitrary calculation keys', () => {
    const lock = {
      ...fixture('mapbard.lock.json'),
      lockVersion: version,
      calculations: { ['__proto__']: trace },
    };
    expect(LockV3Schema.parse(lock)).toEqual(lock);
    for (const invalid of [
      { ...trace, specSha256: 'abc' },
      { ...trace, value: NaN },
      { ...trace, inputs: [{ ...input, url: 'javascript:alert(1)' }] },
      { ...trace, op: 'rank', rank: 2, count: 3, ambiguousRankRange: [1, 1] },
    ])
      expect(LockV3Schema.safeParse({ ...lock, calculations: { flow: invalid } }).success).toBe(
        false,
      );
  });
  it('requires valid offsets, fields, catalog membership and source fingerprints', () => {
    const scene = { ...base.scenes[0]!, narration: 'Measured 23,600.' };
    const span = {
      surface: 'narration',
      sceneId: scene.id,
      calculationId: 'flow',
      field: 'value',
      start: 9,
      end: 15,
    } as const;
    const compiled: Compiled = {
      ...base,
      contractVersions: { project: version, narrative: version, design: version },
      scenes: [scene, ...base.scenes.slice(1)],
      evidenceSpans: [span],
      evidenceCatalog: { flow: trace },
    };
    expect(CompiledSchema.parse(compiled)).toEqual(compiled);
    for (const change of [
      { compiledVersion: '0.6.0' },
      { contractVersions: base.contractVersions },
      { evidenceCatalog: {} },
      { evidenceCatalog: { flow: trace, unused: trace } },
      { evidenceCatalog: { flow: { ...trace, inputs: [{ ...input, sourceId: 'forged' }] } } },
      { evidenceSpans: [span, span] },
      { evidenceSpans: [{ ...span, field: 'rank' }] },
      { evidenceSpans: [{ ...span, sceneId: 'absent' }] },
      { evidenceSpans: [{ ...span, end: 500 }] },
    ])
      expect(CompiledSchema.safeParse({ ...compiled, ...change }).success).toBe(false);
  });
  it('tracks 32 baseline and 12 new diagnostics and keeps audit coverage honest', () => {
    expect(new Set(DiagnosticSchema.shape.code.options).size).toBe(44);
    const audit = {
      auditVersion: '0.1.0',
      projectId: 'example',
      mode: 'static',
      scenes: 1,
      calculations: 2,
      boundCalculations: 1,
      bindings: 3,
      visual: 'not-run',
      diagnostics: [],
    };
    expect(AuditScorecardSchema.parse(audit)).toEqual(audit);
    expect(AuditScorecardSchema.safeParse({ ...audit, visual: 'passed' }).success).toBe(false);
    expect(AuditScorecardSchema.safeParse({ ...audit, boundCalculations: 3 }).success).toBe(false);
  });
});
