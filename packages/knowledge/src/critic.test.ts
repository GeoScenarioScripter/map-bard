import { readFileSync } from 'node:fs';
import { CompiledSchema, DiagnosticSchema, type Compiled } from '@mapbard/schema';
import { resolveViewDisplay } from './display.js';
import { resolveLayout } from './layouts.js';
import { describe, expect, it } from 'vitest';
import {
  caretUnitRule,
  critique,
  hiddenContrastRule,
  inconsistentScaleRule,
  paletteContrastRule,
  particleRule,
  depthUnseenRule,
  rawIdentifierRule,
  textOverflowRule,
  type CriticFeature,
} from './critic.js';

// The frozen two-period compilation: scenes a and b share the period-color scale
// (edges 0, 40, 80, 120) over sources period-a and period-b.
const fixture = JSON.parse(
  readFileSync(
    new URL('../../core/src/compile/fixtures/compiled.g1-r1.json', import.meta.url),
    'utf8',
  ),
) as Compiled;
const sites = (values: (number | null)[]): CriticFeature[] =>
  values.map((value, index) => ({ id: `p${index + 1}`, properties: { value } }));
const clean = { a: [0, 10, 20, 30, 40, 50, null], b: [60, 70, 80, 90, 100, 110, 120] };
const features = (a = clean.a, b = clean.b) => ({ 'period-a': sites(a), 'period-b': sites(b) });
const story = () => structuredClone(fixture);

function linkedStory() {
  const compiled = story();
  compiled.contractVersions = { project: '0.2.0', narrative: '0.2.0', design: '0.2.0' };
  compiled.basemap = { provider: 'none', projection: 'mercator' };
  compiled.layout = resolveLayout('split');
  const scene = compiled.scenes[0]!;
  compiled.scenes = [scene];
  scene.controls = [];
  const scaleId = 'shared-size';
  scene.layers = compiled.resources.map(({ id }, i) => ({
    ...scene.layers[0]!,
    technique: 'graduated-symbol',
    authoredLayerId: `sites-${i}`,
    runtimeId: `mb:1:a:7:sites-${i}`,
    sourceId: id,
    scaleId,
  }));
  compiled.scales = [
    {
      kind: 'numeric-size',
      id: scaleId,
      mapping: 'sqrt-area',
      memberKeys: scene.layers.map((l) => ({
        sceneId: scene.id,
        layerId: l.authoredLayerId,
        sourceId: l.sourceId,
      })),
      title: 'Value',
      unit: 'ft^3/s',
      unitLabel: 'ft³/s',
      domain: [0, 23600],
      radiusRange: [0, 20],
      legend: [{ value: 23600, radius: 20, label: '23,600' }],
      noDataRadius: 0,
      noDataLabel: 'No data',
      noDataColor: '#999',
      counts: { valid: 4, missing: 0, invalid: 0 },
    },
  ];
  compiled.resources[1]!.qualification = 'Preliminary.';
  scene.observations = {
    scaleId,
    series: scene.layers.map(({ runtimeId, sourceId }, i) => {
      const points = [
        { featureId: 'p1', at: [-77, 39] as [number, number], value: i ? 0.012345 : 0 },
        { featureId: 'p2', at: [-78, 39] as [number, number], value: i ? 1234.567 : 23600 },
      ];
      return {
        runtimeLayerId: runtimeId,
        sourceId,
        attribute: 'value',
        observationLabel: i ? 'After' : 'Before',
        points: i ? points.reverse() : points,
      };
    }),
  };
  scene.chart = {
    kind: 'bar',
    rows: [
      { featureId: 'p2', label: 'Two' },
      { featureId: 'p1', label: 'One' },
    ],
  };
  scene.comparison = {
    mode: 'swipe',
    initialFraction: 0.5,
    panels: scene.layers.map(({ runtimeId }, i) => ({
      id: `panel-${i}`,
      runtimeLayerId: runtimeId,
    })),
  };
  return CompiledSchema.parse(compiled);
}

describe('linked observations', () => {
  it('shares legend labels, source qualifications and exact values despite shuffled points', () => {
    const compiled = linkedStory();
    const scene = compiled.scenes[0]!;
    const display = resolveViewDisplay(compiled, scene)!;
    expect(display).toMatchObject({
      title: 'Value',
      unitLabel: 'ft³/s',
      series: [
        {
          sourceId: 'period-a',
          observationLabel: 'Before',
          qualification: compiled.resources[0]!.qualification,
        },
        { sourceId: 'period-b', observationLabel: 'After', qualification: 'Preliminary.' },
      ],
      rows: [
        {
          featureId: 'p2',
          label: 'Two',
          marks: [
            { runtimeLayerId: 'mb:1:a:7:sites-0', value: 23600, text: '23,600 ft³/s' },
            { runtimeLayerId: 'mb:1:a:7:sites-1', value: 1234.567, text: '1234.567 ft³/s' },
          ],
        },
        { featureId: 'p1', marks: [{ text: '0 ft³/s' }, { text: '0.012345 ft³/s' }] },
      ],
    });
    delete scene.chart;
    expect(resolveViewDisplay(compiled, scene)).toEqual({ ...display, rows: [] });
    expect(resolveViewDisplay(fixture, fixture.scenes[0]!)).toBeUndefined();
  });

  it('requires one zero-based scale even within a single scene', () => {
    const compiled = linkedStory();
    const scene = compiled.scenes[0]!;
    expect(inconsistentScaleRule(compiled)).toEqual([]);
    const scale = compiled.scales[0]!;
    if (scale.kind !== 'numeric-size') throw new Error('expected size');
    compiled.scales.push({ ...scale, id: 'another' });
    scene.layers[1]!.scaleId = 'another';
    expect(inconsistentScaleRule(compiled)).toMatchObject([
      {
        code: 'SCALE_INCONSISTENT',
        path: ['scenes', 0, 'observations', 'scaleId'],
        ids: { sceneId: 'a', layerId: 'sites-1', scaleId: 'shared-size', sourceId: 'period-b' },
      },
    ]);
    scene.layers[1]!.scaleId = scale.id;
    scale.unitLabel = 'm³/s';
    expect(inconsistentScaleRule(compiled)).toHaveLength(1);
    scale.unitLabel = 'ft³/s';
    scale.domain[0] = 5;
    expect(inconsistentScaleRule(compiled)).toHaveLength(1);
  });

  it('checks chart marks against the card and labels against the card ink', () => {
    const compiled = linkedStory();
    expect(paletteContrastRule(compiled)).toEqual([]);
    compiled.theme.colors.card = compiled.theme.colors.accent;
    compiled.theme.colors.ink = compiled.theme.colors.card;
    expect(paletteContrastRule(compiled)).toMatchObject([
      { path: ['scenes', 0, 'chart'], message: expect.stringContaining('4.5:1') },
      { ids: { layerId: 'sites-0' }, message: expect.stringContaining('card') },
      { ids: { layerId: 'sites-1' }, message: expect.stringContaining('card') },
    ]);
    delete compiled.scenes[0]!.chart;
    expect(paletteContrastRule(compiled)).toMatchObject([{ path: ['scenes', 0, 'comparison'] }]);
  });

  it('checks every new reader-facing label, preserving diagnostic scope', () => {
    const compiled = linkedStory();
    const scene = compiled.scenes[0]!;
    scene.observations!.series[0]!.observationLabel = 'bad_period';
    scene.chart = {
      kind: 'sparkline',
      orderLabel: 'in_series_order',
      rows: [{ featureId: 'p2', label: '5 ft^3/s' }],
    };
    scene.chapter = { title: 'chapter_title', captureId: 'chapter:a' };
    compiled.resources[0]!.qualification = 'Limited to 5 ft^3/s';
    const findings = critique({ compiled, features: {} }).filter(
      (d) => d.code === 'TEXT_RAW_IDENTIFIER' || d.code === 'TEXT_UNIT_UNFORMATTED',
    );
    expect(findings.map((d) => DiagnosticSchema.parse(d))).toMatchObject([
      { path: ['scenes', 0, 'chapter', 'title'] },
      { artifact: 'compiled', ids: { sourceId: 'period-a' } },
      { path: ['scenes', 0, 'chart', 'orderLabel'] },
      { artifact: 'compiled', ids: { featureId: 'p2' } },
      { artifact: 'project', ids: { sourceId: 'period-a' } },
    ]);
  });

  it('reserves space for chart labels and treats the chapter as a separate stop', () => {
    const compiled = linkedStory();
    const scene = compiled.scenes[0]!;
    scene.chart!.rows[0]!.label = 'Long name '.repeat(60);
    expect(textOverflowRule(compiled)).toMatchObject([{ path: ['scenes', 0, 'chart'] }]);
    delete scene.chart;
    compiled.layout = resolveLayout('chapter');
    scene.chapter = { title: 'Chapter one', captureId: 'chapter:a' };
    expect(textOverflowRule(compiled)).toEqual([]);
    scene.chapter.title = 'Chapter '.repeat(400);
    expect(textOverflowRule(compiled)).toMatchObject([{ path: ['scenes', 0, 'chapter', 'title'] }]);
  });
});

describe('critic', () => {
  it('checks particle spacing and path detail at opposite ends of a flight', () => {
    const compiled = story();
    const scene = compiled.scenes[0]!;
    const layer = scene.layers[0]!;
    layer.particles = {
      domain: [0, 4],
      unit: 'm',
      referenceZoom: 8,
      speed: 'medium',
      legend: 'Density',
      spacingAtMaxPx: 8,
    };
    scene.camera.zoom = 8;
    scene.motion.camera.final.zoom = 11;
    for (const key of scene.motion.camera.keyframes) key.zoom = 9;
    expect(particleRule(compiled)).toEqual([]);
    scene.camera.zoom = 7;
    scene.motion.camera.final.zoom = 12;
    expect(particleRule(compiled)).toMatchObject([
      {
        code: 'PARTICLE_SATURATION',
        ids: { layerId: layer.authoredLayerId },
        path: ['scenes', 0, 'layers', 0, 'particles', 'spacingAtMaxPx'],
      },
      { code: 'PARTICLE_PATH_DETAIL', path: ['scenes', 0, 'camera'] },
    ]);
    layer.particles.domain[1] = 0;
    expect(particleRule(compiled)).toEqual([]);
  });

  it('warns about a top-down view of a model with measured height', () => {
    const compiled = story();
    const scene = compiled.scenes[0]!;
    const layer = scene.layers[0]!;
    layer.technique = 'model';
    layer.model = { assetId: 'tower', headingDegrees: 0, featureIds: ['p1'], parts: [] };
    scene.camera.pitch = scene.motion.camera.final.pitch = 0;
    for (const key of scene.motion.camera.keyframes) key.pitch = 0;
    expect(depthUnseenRule(compiled)).toEqual([]);
    layer.model.parts.push({
      nodeIndex: 1,
      name: 'tower',
      attribute: 'height',
      dimension: 'height',
    });
    expect(depthUnseenRule(compiled)).toMatchObject([{ code: 'DEPTH_UNSEEN' }]);
    scene.camera.pitch = 45;
    expect(depthUnseenRule(compiled)).toEqual([]);
  });
  it('passes the frozen fixture except for its pale first class', () => {
    expect(critique({ compiled: fixture, features: features() }).map((d) => d.code)).toEqual([
      'PALETTE_CONTRAST_LOW',
      'PALETTE_CONTRAST_LOW',
    ]);
  });

  it('flags snake_case and internal IDs in reader text, but not ordinary hyphenated words', () => {
    const compiled = story();
    compiled.scenes[0]!.title = 'Values for period-a';
    compiled.scenes[1]!.narration = 'The daily_mean column, a long-term view.';
    compiled.scales[0]!.title = 'Value';
    const findings = rawIdentifierRule(compiled);
    expect(findings.map((d) => [d.path.join('.'), d.message])).toEqual([
      ['scenes.0.title', 'Reader-facing text shows the internal identifier "period-a".'],
      ['scenes.1.narration', 'Reader-facing text shows the internal identifier "daily_mean".'],
    ]);
    expect(findings.every((d) => d.severity === 'warning')).toBe(true);
  });

  it('flags caret units and suggests the formatted unit', () => {
    const compiled = story();
    compiled.scenes[0]!.annotations[0]!.text = 'Flow was 12 ft^3/s here.';
    expect(caretUnitRule(compiled)).toEqual([
      expect.objectContaining({
        code: 'TEXT_UNIT_UNFORMATTED',
        path: ['scenes', 0, 'annotations', 0, 'text'],
        remedy: 'Write "ft³/s" instead.',
      }),
    ]);
  });

  it('flags annotated features that differ but share a class', () => {
    const compiled = story();
    const target = compiled.scenes[0]!.annotations[0]!.target;
    if (target.kind !== 'features') throw new Error('fixture annotation lost its target');
    target.featureIds = ['p1', 'p4'];
    expect(hiddenContrastRule({ compiled, features: features() })).toEqual([
      expect.objectContaining({
        code: 'ENCODING_CONTRAST_HIDDEN',
        ids: { sceneId: 'a', layerId: 'sites', scaleId: 'period-color' },
      }),
    ]);
    target.featureIds = ['p1', 'p5'];
    expect(hiddenContrastRule({ compiled, features: features() })).toEqual([]);
  });

  it('flags a feature whose change across a shared scale stays in one class', () => {
    const changed = features(clean.a, [20, 70, 80, 90, 100, 110, 120]);
    expect(hiddenContrastRule({ compiled: fixture, features: changed })).toEqual([
      expect.objectContaining({
        path: ['sharedScales', 'period-color'],
        ids: { scaleId: 'period-color', featureId: 'p1' },
        message: '1 feature changes value between compared scenes but keeps the same colour class.',
      }),
    ]);
  });

  it('flags the same attribute on different scales across scenes', () => {
    expect(inconsistentScaleRule(fixture)).toEqual([]);
    const compiled = story();
    const local = structuredClone({ ...compiled.scales[0]!, id: 'mb-scale:b' });
    compiled.scales.push(local);
    compiled.scenes[1]!.layers[0]!.scaleId = local.id;
    // Two scales with one mapping draw equal values alike, so they agree.
    expect(inconsistentScaleRule(compiled)).toEqual([]);
    if (local.kind !== 'numeric-color') throw new Error('expected a colour scale');
    local.edges = [0, 50, 90, 120];
    expect(inconsistentScaleRule(compiled)).toEqual([
      expect.objectContaining({
        code: 'SCALE_INCONSISTENT',
        ids: { sceneId: 'a', layerId: 'sites' },
      }),
    ]);
  });

  it('measures point and line colours against theme land and water', () => {
    const compiled = story();
    const scale = compiled.scales[0]!;
    if (scale.kind !== 'numeric-color') throw new Error('expected a colour scale');
    scale.colors = ['#66c2a4', '#238b45', '#145a32'];
    // #66c2a4 is 1.9:1 against editorial-light land.
    expect(paletteContrastRule(compiled)[0]?.message).toMatch(/^#66c2a4 has 1\.\d\d:1/);
    scale.colors = ['#145a32', '#0b3d20', '#092913'];
    expect(paletteContrastRule(compiled)).toEqual([]);
  });

  it('warns when narration would scroll inside the phone sheet', () => {
    const compiled = story();
    expect(textOverflowRule(compiled)).toEqual([]);
    const sentence = 'The gauge reported 5,580 ft³/s on 2024-10-01, a published daily mean. ';
    // About 70 characters each: four fit the 42vh sheet, seven do not.
    compiled.scenes[0]!.narration = sentence.repeat(4).trim();
    expect(textOverflowRule(compiled)).toEqual([]);
    compiled.scenes[0]!.narration = sentence.repeat(7).trim();
    const [finding] = textOverflowRule(compiled);
    expect(finding).toMatchObject({
      code: 'TEXT_OVERFLOW_LIKELY',
      severity: 'warning',
      path: ['scenes', 0, 'narration'],
      ids: { sceneId: 'a' },
    });
    expect(finding!.message).toMatch(/^Narration needs about \d+ lines on a 390 px wide phone/);
    // A taller sheet holds more.
    compiled.layout.phone.reserve = { edge: 'bottom', size: 70, unit: 'vh' };
    expect(textOverflowRule(compiled)).toEqual([]);
  });
});
