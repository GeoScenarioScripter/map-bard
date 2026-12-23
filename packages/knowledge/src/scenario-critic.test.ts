import { readFileSync } from 'node:fs';
import { DiagnosticSchema, type Compiled, type ValidatedProject } from '@mapbard/schema';
import { describe, expect, it } from 'vitest';
import { critique, scenarioCritic, type CriticInput } from './index.js';

const fixture = JSON.parse(
  readFileSync(
    new URL('../../core/src/compile/fixtures/compiled.g1-r1.json', import.meta.url),
    'utf8',
  ),
) as Compiled;

function story() {
  const compiled = structuredClone(fixture);
  compiled.contractVersions = { project: '0.3.0', narrative: '0.3.0', design: '0.3.0' };
  compiled.basemap = { provider: 'none', projection: 'mercator' };
  const scene = compiled.scenes[0]!;
  const layer = scene.layers[0]!;
  const scale = compiled.scales[0]!;
  const control = scene.controls[0]!;
  scene.controls = [];
  scene.annotations = [];
  scene.callouts = [];
  const input: CriticInput = { compiled, features: {} };
  const check = () => scenarioCritic(input).map((d) => DiagnosticSchema.parse(d));
  const codes = () => check().map((d) => d.code);
  return { input, compiled, scene, layer, scale, control, check, codes };
}

describe('scenario and discourse', () => {
  it('requires a comparison in the requesting scene, including scenario-only assertions', () => {
    const { scene, layer, scale, codes } = story();
    scene.discourse.narrativeRole = 'compare';
    expect(codes()).toEqual([]); // shared scale
    scene.layers[0] = { ...layer, scaleId: undefined };
    expect(codes()).toEqual(['NARRATIVE_COMPARISON_UNENCODED']);
    scene.discourse.narrativeRole = 'develop';
    scene.scenario = { relationship: { kind: 'comparison' } };
    expect(codes()).toEqual(['NARRATIVE_COMPARISON_UNENCODED']);
    scene.layers[0] = { ...layer, technique: 'change', scaleId: undefined };
    expect(codes()).toEqual([]);
    scene.layers[0] = layer;
    scale.memberKeys.push({ ...scale.memberKeys[0]! });
    scale.memberKeys = scale.memberKeys.filter((m) => m.sceneId === 'a');
    expect(codes()[0]).toBe('NARRATIVE_COMPARISON_UNENCODED');
  });

  it('distinguishes paired charts, swipe and synchronized views from static small multiples', () => {
    const { scene, layer, codes } = story();
    scene.discourse = { narrativeRole: 'compare', readerAgency: 'open', emphasis: 'high' };
    delete layer.scaleId;
    const panels = ['x', 'y'].map((id) => ({ id, runtimeLayerId: id }));
    scene.comparison = { mode: 'small-multiples', panels };
    expect(codes()).toEqual(['AGENCY_CONTROLS_MISSING']);
    scene.comparison = { mode: 'synced', panels };
    expect(codes()).toEqual([]);
    scene.comparison = { mode: 'swipe', panels, initialFraction: 0.5 };
    expect(codes()).toEqual([]);
    delete scene.comparison;
    scene.chart = { kind: 'bar', rows: [{ featureId: 'p1', label: 'One' }] };
    scene.observations = {
      scaleId: 'area',
      series: panels.map(({ id }) => ({
        runtimeLayerId: id,
        sourceId: id,
        attribute: 'value',
        observationLabel: id,
        points: [],
      })),
    };
    expect(codes()).toEqual([]);
    scene.observations.series.pop();
    expect(codes()).toEqual(['NARRATIVE_COMPARISON_UNENCODED']);
  });

  it('respects explicit controls and guided reading', () => {
    const { scene, control, codes } = story();
    scene.controls.push(control);
    expect(codes()).toEqual(['AGENCY_CONTROLS_MISSING']);
    scene.discourse.readerAgency = 'open';
    expect(codes()).toEqual([]);
    scene.controls = [];
    expect(codes()).toEqual(['AGENCY_CONTROLS_MISSING']);
    scene.discourse.readerAgency = 'guided';
    expect(codes()).toEqual([]);
  });

  it('recognizes linked particle comparison, but still asks for a temporal basis', () => {
    const { scene, layer, codes } = story();
    delete layer.scaleId;
    layer.technique = 'flow-particles';
    layer.particles = {
      domain: [0, 100],
      unit: 'people',
      referenceZoom: 8,
      spacingAtMaxPx: 25,
      speed: 'slow',
      legend: 'Density',
    };
    scene.discourse.narrativeRole = 'compare';
    scene.scenario = { relationship: { kind: 'flow' } };
    expect(codes()).toEqual(['NARRATIVE_COMPARISON_UNENCODED', 'PROCESS_EVIDENCE_INSUFFICIENT']);
    layer.particles.fromRuntimeId = 'previous';
    expect(codes()).toEqual(['PROCESS_EVIDENCE_INSUFFICIENT']);
    scene.scenario.process = { kind: 'flow', illustrative: true };
    expect(codes()).toEqual([]);
    scene.scenario.process = {
      kind: 'flow',
      temporalBasis: 'Daily means for the two survey dates',
    };
    expect(codes()).toEqual([]);
  });

  it('checks a morph and distinguishes dated trips from static arcs', () => {
    const { scene, layer, codes } = story();
    scene.scenario = { relationship: { kind: 'flow' } };
    expect(codes()).toEqual(['RELATIONSHIP_UNENCODED']);
    layer.technique = 'arc';
    expect(codes()).toEqual([]);
    scene.scenario.process = { kind: 'movement' };
    expect(codes()).toEqual(['PROCESS_EVIDENCE_INSUFFICIENT']);
    layer.technique = 'trip';
    layer.trip = { durationSeconds: 120 } as NonNullable<typeof layer.trip>;
    expect(codes()).toEqual([]);
    scene.scenario.process = { kind: 'trend' };
    expect(codes()).toEqual(['PROCESS_EVIDENCE_INSUFFICIENT']);
    delete scene.scenario;
    delete layer.trip;
    layer.technique = 'column';
    layer.morph = {
      from: { sceneId: 'x', layerId: 'a' },
      fromAttribute: 'from',
      fadeAttribute: 'fade',
    };
    expect(codes()).toEqual(['PROCESS_EVIDENCE_INSUFFICIENT']);
  });
});

function ranked() {
  const s = story();
  const source = s.compiled.resources[0]!;
  const sha256 = s.compiled.input.resources[0]!.sha256;
  s.compiled.evidenceCatalog = {
    place: {
      op: 'rank',
      rank: 3,
      value: 3,
      count: 30,
      unit: null,
      ambiguousRankRange: [3, 6],
      moe: 2,
      formula: 'Competition rank',
      specSha256: sha256,
      qualifications: [source.qualification!],
      inputs: [
        { sourceId: source.id, featureId: 'p1', value: 81, unit: 'people', label: 'One', sha256 },
      ],
    },
  };
  s.compiled.evidenceSpans = [
    {
      surface: 'legend',
      scaleId: s.scale.id,
      calculationId: 'place',
      field: 'rank',
      start: 0,
      end: 1,
    },
  ];
  s.scene.scenario = { relationship: { kind: 'rank' } };
  return { ...s, result: s.compiled.evidenceCatalog.place!, span: s.compiled.evidenceSpans[0]! };
}

describe('bound evidence', () => {
  it('checks a rank once across repeated surfaces and distinguishes its MOE and singleton range', () => {
    const { compiled, scene, span, result, check, codes, input } = ranked();
    expect(check()).toMatchObject([
      {
        code: 'RANK_UNCERTAINTY_OVERLAP',
        ids: { calculationId: 'place', scaleId: 'period-color' },
      },
    ]);
    compiled.evidenceSpans!.push({
      surface: 'narration',
      sceneId: scene.id,
      calculationId: 'place',
      field: 'value',
      start: 0,
      end: 1,
    });
    expect(critique(input).filter((d) => d.code === 'RANK_UNCERTAINTY_OVERLAP')).toHaveLength(1);
    result.ambiguousRankRange = [3, 3];
    expect(codes()).toEqual([]);
    result.ambiguousRankRange = [2, 6];
    compiled.evidenceSpans!.pop();
    span.field = 'moe';
    expect(codes()).toEqual(['RELATIONSHIP_UNENCODED']);
  });

  it('requires the relationship to appear in this scene, including through a shared legend', () => {
    const { scene, layer, result, span, codes } = ranked();
    scene.scenario = { relationship: { kind: 'ratio' } };
    result.op = 'ratio';
    span.field = 'value';
    expect(codes()).toEqual([]);
    delete layer.scaleId;
    expect(codes()).toEqual(['RELATIONSHIP_UNENCODED']);
  });

  it('flags missing observation or source qualifications, and unsupported causal claims', () => {
    const { result, scene, check, codes, input } = ranked();
    result.ambiguousRankRange = [3, 3];
    const source = result.qualifications.pop()!;
    expect(check()).toMatchObject([
      {
        code: 'QUALIFICATION_OMITTED',
        ids: { sourceId: 'period-a', featureId: 'p1' },
        availableFacts: source,
      },
    ]);
    result.qualifications.push(source);
    result.inputs[0]!.qualification = 'Provisional estimate.';
    expect(codes()).toEqual(['QUALIFICATION_OMITTED']);
    result.qualifications.push('Provisional estimate.');
    input.features['period-a'] = [
      { id: 'p2', properties: { source_qualification: 'Other station.' } },
      { id: 'p1', properties: { source_qualification: 'Diversion upstream.' } },
    ];
    expect(check()).toMatchObject([
      { code: 'QUALIFICATION_OMITTED', availableFacts: 'Diversion upstream.' },
    ]);
    result.qualifications.push('Diversion upstream.');
    scene.scenario = { mechanism: 'association' };
    expect(codes()).toEqual([]);
    scene.scenario.mechanism = 'causal';
    expect(check()).toMatchObject([
      { code: 'QUALIFICATION_OMITTED', path: ['scenes', 0, 'scenario', 'mechanism'] },
    ]);
  });
});

function polygons() {
  const s = story();
  const { scene, layer, input } = s;
  layer.geometry = 'polygon';
  layer.technique = 'choropleth';
  layer.attribute = 'rate';
  const measure = { role: 'quantity', observedType: 'number', level: 'ratio' } as const;
  const id = { name: 'region', role: 'identifier' };
  const rate = {
    ...measure,
    name: 'rate',
    unit: 'people per 10k',
    multiplier: 10000,
    numerator: { sourceId: 'period-a', attribute: 'cases' },
    denominator: { sourceId: 'population', attribute: 'total', unit: 'people' },
  };
  const data = [
    {
      id: 'period-a',
      attribution: { label: 'Test' },
      attributes: [id, rate, { ...measure, name: 'cases', unit: 'people' }],
    },
    {
      id: 'population',
      attribution: { label: 'Test' },
      attributes: [id, { ...measure, name: 'total', unit: 'people' }],
    },
  ];
  const a = { id: 'one', properties: { region: 'A', cases: 5, rate: 25 } };
  const b = { id: 'two', properties: { region: 'B', cases: 6, rate: 20 } };
  const denominator = { id: 'one', properties: { region: 'A', total: 2000 } };
  input.features = {
    'period-a': [a, b],
    population: [{ id: 'two', properties: { region: 'B', total: 3000 } }, denominator],
  };
  input.project = { project: { resources: { data } }, dataMap: {} } as unknown as ValidatedProject;
  scene.scenario = { relationship: { kind: 'ratio' } };
  return { ...s, a, b, rate, denominator };
}

describe('polygon normalization', () => {
  it.each(['choropleth', 'extrusion'] as const)(
    'checks %s arithmetic by identity, including rate multipliers and filters',
    (technique) => {
      const { layer, a, check, codes } = polygons();
      layer.technique = technique;
      expect(codes()).toEqual([]);
      a.properties.rate = a.properties.cases;
      expect(check()).toMatchObject([
        {
          code: 'DENOMINATOR_ARITHMETIC_MISMATCH',
          severity: 'error',
          artifact: 'project',
          ids: { sceneId: 'a', layerId: 'sites', sourceId: 'period-a', featureId: 'one' },
        },
      ]);
      layer.filter = { attribute: 'region', op: '==', value: 'B' };
      expect(codes()).toEqual([]);
    },
  );

  it('rejects unverifiable metadata, mismatched identities and nonpositive denominators', () => {
    const { rate, denominator, codes, compiled } = polygons();
    denominator.properties.region = 'C';
    expect(codes()).toEqual(['DENOMINATOR_ARITHMETIC_MISMATCH']);
    denominator.properties.region = 'A';
    denominator.properties.total = 0;
    expect(codes()).toEqual(['DENOMINATOR_ARITHMETIC_MISMATCH']);
    denominator.properties.total = 2000;
    rate.denominator.unit = 'animals';
    expect(codes()).toEqual(['DENOMINATOR_ARITHMETIC_MISMATCH']);
    rate.denominator.unit = 'people';
    rate.numerator.attribute = 'rate';
    expect(codes()).toEqual(['DENOMINATOR_ARITHMETIC_MISMATCH']);
    Reflect.deleteProperty(rate, 'numerator');
    expect(codes()).toEqual(['DENOMINATOR_ARITHMETIC_MISMATCH']);
    compiled.contractVersions.project = '0.2.0';
    expect(codes()).toEqual([]);
  });
});

describe('resting extent', () => {
  it('checks panel observations, ignores disabled layers and accepts visible targets', () => {
    const { scene, layer, codes } = story();
    scene.observations = {
      scaleId: 'area',
      series: [
        {
          runtimeLayerId: layer.runtimeId,
          sourceId: layer.sourceId,
          attribute: 'value',
          observationLabel: 'Now',
          points: [{ featureId: 'p1', value: 12, at: [0, 0] }],
        },
      ],
    };
    expect(codes()).toEqual(['SPATIAL_EXTENT_DISCONNECTED']);
    scene.observations.series[0]!.points[0]!.at = scene.camera.center;
    expect(codes()).toEqual([]);
    layer.constant = { opacity: 0 };
    expect(codes()).toEqual(['SPATIAL_EXTENT_DISCONNECTED']);
    scene.callouts.push(fixture.scenes[0]!.callouts[0]!);
    expect(codes()).toEqual([]);
  });

  it('detects an antipodal annotation target at low globe zoom', () => {
    const { scene, compiled, codes } = story();
    compiled.basemap = { provider: 'none', projection: 'globe' };
    scene.layers = [];
    scene.annotations = [
      { id: 'label', sceneId: scene.id, at: [180, 0], text: 'Location', target: { kind: 'free' } },
    ];
    scene.motion.camera.final = { center: [0, 0], zoom: 1, pitch: 0, bearing: 0 };
    expect(codes()).toEqual(['SPATIAL_EXTENT_DISCONNECTED']);
    scene.annotations[0]!.at = [30, 0];
    expect(codes()).toEqual([]);
  });

  it('uses final camera, active features, annotation targets and wrapped longitude', () => {
    const { input, scene, layer, check, codes } = story();
    const near = { geometry: { coordinates: [-77.2, 39.2] }, properties: { active: false } };
    const far = { geometry: { coordinates: [-179.99, 0] }, properties: { active: true } };
    input.project = {
      dataMap: { 'period-a': { features: [near, far] } },
      project: { resources: { data: [] } },
    } as unknown as ValidatedProject;
    expect(codes()).toEqual([]);
    layer.filter = { attribute: 'active', op: '==', value: true };
    expect(check()).toMatchObject([
      { code: 'SPATIAL_EXTENT_DISCONNECTED', path: ['scenes', 0, 'camera'], ids: { sceneId: 'a' } },
    ]);
    scene.annotations.push(fixture.scenes[0]!.annotations[0]!);
    expect(codes()).toEqual([]);
    scene.annotations = [];
    scene.motion.camera.final.center = [179.99, 0];
    expect(codes()).toEqual([]);
  });

  it('uses the compiled derived geometry and does not reject a crossing segment', () => {
    const { compiled, layer, codes } = story();
    const geometry = {
      type: 'LineString',
      coordinates: [
        [-82, 39.2],
        [-72, 39.2],
      ],
    };
    layer.sourceId = 'derived';
    compiled.derived.push({
      id: layer.sourceId,
      kind: 'morph',
      parameters: {},
      inputs: [{ sourceId: 'period-a', sha256: compiled.input.resources[0]!.sha256 }],
      data: {
        type: 'FeatureCollection',
        features: [{ type: 'Feature', properties: {}, geometry }],
      },
    });
    expect(codes()).toEqual([]);
    geometry.coordinates = [
      [-82, 25],
      [-72, 25],
    ];
    expect(codes()).toEqual(['SPATIAL_EXTENT_DISCONNECTED']);
  });
});
