import { mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import {
  parseCompiled,
  ProjectV2Schema,
  type Compiled,
  type LoadedProject,
  type Result,
} from '@mapbard/schema';
import { loadProjectV2, refreshProjectLock } from '../project/format-v2.js';
import { compileProject, resolveProject } from './compile.js';

const example = new URL('../../../../examples/projects/potomac/', import.meta.url);
const scratch: string[] = [];
afterEach(async () => {
  for (const path of scratch.splice(0)) await rm(path, { recursive: true, force: true });
});
function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const panels = [
  { id: 'before', layerId: 'gauges-2024' },
  { id: 'after', layerId: 'gauges-2025' },
];
const featureIds = ['USGS-01638500', 'USGS-01613000', 'USGS-01646500'];
const comparison = { mode: 'swipe', panels, initialFraction: 0.5 };
const chart = {
  kind: 'bar',
  layerIds: panels.map((p) => p.layerId),
  featureIds,
  labelAttribute: 'station_name',
};
const chapter = { title: 'Two October days' };

async function specimen() {
  const root = await mkdtemp(join(tmpdir(), 'mapbard-views-'));
  scratch.push(root);
  await mkdir(join(root, 'data'));
  const manifest = ProjectV2Schema.parse(
    JSON.parse(await readFile(new URL('mapbard.json', example), 'utf8')),
  );
  manifest.layout = 'chapter';
  manifest.basemap = { provider: 'none' };
  const data = manifest.resources.data.filter(
    (r) => r.id === 'potomac-2024' || r.id === 'potomac-2025',
  );
  manifest.resources = { data, media: [] };
  for (const resource of data) {
    resource.attributes.push({
      name: 'station_name',
      observedType: 'string',
      role: 'category',
      level: 'nominal',
      inferredLevel: 'nominal',
      unit: null,
    });
    const collection = JSON.parse(await readFile(new URL(resource.path, example), 'utf8'));
    if (resource.id === 'potomac-2025') collection.features.reverse();
    await writeFile(join(root, resource.path), JSON.stringify(collection));
  }
  const layers = data.map(({ id: sourceId }, i) => ({
    id: panels[i]!.layerId,
    sourceId,
    technique: 'graduated-symbol',
    encode: { attribute: 'daily_mean_discharge', visualVariable: 'size' },
  }));
  const id = 'inspect-gauges';
  const story = {
    formatVersion: '0.2.0',
    scenes: [
      {
        id,
        title: 'Two days',
        narration: 'Daily means',
        camera: { center: [-77, 39], zoom: 7 },
        annotations: [],
        layers,
        comparison,
        chart,
        chapter,
      },
    ],
    sharedScales: [
      {
        id: 'size',
        visualVariable: 'size',
        members: layers.map(({ id: layerId, sourceId }, i) => ({
          sceneId: id,
          sourceId,
          layerId,
          observationLabel: data[i]!.observationLabel,
        })),
      },
    ],
  };
  await writeFile(join(root, 'mapbard.json'), JSON.stringify(manifest));
  await writeFile(join(root, 'story.json'), JSON.stringify(story));
  unwrap(await refreshProjectLock(root));
  return unwrap(await loadProjectV2(root));
}

// Exercise the complete assembly before the public readiness check, including scale selection.
function resolved(project: LoadedProject) {
  return unwrap(parseCompiled(unwrap(resolveProject(project, STAGE1_CAPABILITIES))));
}

it('loads ordered views, verifies six observations by ID, and blocks public compilation', async () => {
  const project = await specimen();
  expect(project.narrative.scenes[0]).toMatchObject({ chart, comparison, chapter });
  const blocked = compileProject(project, STAGE1_CAPABILITIES);
  expect(blocked.ok).toBe(false);
  expect(blocked.diagnostics.map((d) => [d.code, d.path])).toEqual(
    ['layout', 'comparison', 'chart'].map((field) => [
      'CAPABILITY_UNSUPPORTED',
      field === 'layout' ? [field] : ['scenes', 0, field],
    ]),
  );
  const story = resolved(project);
  const scene = story.scenes[0]!;
  expect(story.scales.find((s) => s.id === scene.observations?.scaleId)).toMatchObject({
    kind: 'numeric-size',
    title: 'Daily mean discharge',
    unit: 'ft^3/s',
    unitLabel: 'ft³/s',
    domain: [0, 23600],
  });
  for (const [i, series] of scene.observations!.series.entries()) {
    const layer = scene.layers.find((l) => l.authoredLayerId === panels[i]!.layerId)!;
    const source = project.project.resources.data.find((r) => r.id === series.sourceId)!;
    expect(series.runtimeLayerId).toBe(layer.runtimeId);
    expect(scene.comparison?.panels[i]).toEqual({
      id: panels[i]!.id,
      runtimeLayerId: layer.runtimeId,
    });
    expect(series.attribute).toBe('daily_mean_discharge');
    expect(story.resources.find((r) => r.id === layer.sourceId)?.qualification).toBe(
      source.attribution.qualification,
    );
    const raw = JSON.parse(await readFile(join(project.root, source.path), 'utf8'));
    expect(series.points).toHaveLength(raw.features.length);
    for (const feature of raw.features) {
      expect(series.points).toContainEqual({
        featureId: feature.id,
        at: feature.geometry.coordinates,
        value: feature.properties[series.attribute],
      });
    }
  }
  expect(scene.chapter).toEqual({ ...chapter, captureId: 'chapter:inspect-gauges' });
  expect(scene.chart?.rows.map((r) => r.label)).toEqual([
    'Point of Rocks',
    'Hancock',
    'Little Falls',
  ]);
  expect(scene.observations?.series.map((s) => s.observationLabel)).toEqual([
    '2024-10-01',
    '2025-10-01',
  ]);
  expect(
    scene.observations?.series.map((s) =>
      featureIds.map((id) => s.points.find((p) => p.featureId === id)?.value),
    ),
  ).toEqual([
    [23600, 5580, 17300],
    [2020, 580, 1800],
  ]);
  for (const mutate of [
    (s: Compiled) => {
      s.scenes[0]!.comparison!.panels[0]!.runtimeLayerId = 'foreign';
    },
    (s: Compiled) => {
      s.scenes[0]!.chart!.rows[0]!.featureId = 'missing';
    },
    (s: Compiled) => {
      s.scenes[0]!.observations!.series[0]!.points[0]!.at[0] += 1;
    },
    (s: Compiled) => {
      s.scenes[0]!.observations!.series[0]!.sourceId = 'potomac-2025';
    },
    (s: Compiled) => {
      s.scenes[0]!.chapter!.captureId = 'inspect-gauges';
    },
    (s: Compiled) => {
      const scale = s.scales[0]!;
      if (scale.kind === 'numeric-size') scale.domain[0] = 1;
    },
    (s: Compiled) => {
      delete s.scenes[0]!.observations;
    },
  ]) {
    const tampered = structuredClone(story);
    mutate(tampered);
    expect(parseCompiled(tampered).ok).toBe(false);
  }
});

it('does not require a chart, comparison or chapter to accompany the others', async () => {
  const project = await specimen();
  const scene = project.narrative.scenes[0]!;
  delete scene.chapter;
  delete project.narrative.layout;
  delete scene.chart;
  for (const mode of ['small-multiples', 'synced'] as const) {
    scene.comparison = { mode, panels };
    expect(resolved(project).scenes[0]?.comparison?.mode).toBe(mode);
  }
  delete scene.comparison;
  scene.chart = {
    kind: 'slope',
    layerIds: chart.layerIds,
    featureIds: [featureIds[0]!],
    labels: { [featureIds[0]!]: 'Point of Rocks' },
  };
  expect(resolved(project).scenes[0]?.chart?.kind).toBe('slope');
});

// Synthetic one-site readings exercise exact decimals and ordered samples without
// assigning extra dates to the two real Potomac files.
const hostileLabel = '</script><img src=x onerror="throw 1">&\u2028';
async function samples(values: number[]) {
  const root = await mkdtemp(join(tmpdir(), 'mapbard-series-'));
  scratch.push(root);
  const id = 'samples';
  const data = values.map((_, i) => ({
    id: 'source-' + i,
    path: 'sample-' + i + '.geojson',
    kind: 'geojson',
    crs: 'EPSG:4326',
    featureId: { method: 'geojson-id', scope: 'source' },
    attributes: [
      {
        name: 'site',
        role: 'identifier',
        level: 'nominal',
        inferredLevel: 'nominal',
        observedType: 'string',
        unit: null,
      },
      {
        name: 'mass',
        role: 'quantity',
        level: 'ratio',
        inferredLevel: 'ratio',
        observedType: 'number',
        unit: 'kg',
      },
    ],
    observationLabel: 'Trial ' + i,
    attribution: { label: 'Synthetic test', qualification: 'Test case ' + i },
  }));
  for (const [i, source] of data.entries()) {
    await writeFile(
      join(root, source.path),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            id: '__proto__',
            geometry: { type: 'Point', coordinates: [1, 2] },
            properties: { site: 'site A', mass: values[i] },
          },
        ],
      }),
    );
  }
  const layers = data.map(({ id: sourceId }, i) => ({
    id: 'layer-' + i,
    sourceId,
    technique: 'graduated-symbol',
    encode: { attribute: 'mass', visualVariable: 'size' },
  }));
  const ordering = layers.map((l) => l.id).reverse();
  const multiple = layers.length > 1;
  const spark = layers.length >= 3;
  const scene = {
    id,
    title: 'Test',
    narration: 'Synthetic mass',
    layers,
    annotations: [],
    camera: { center: [1, 2], zoom: 5 },
    ...(multiple
      ? {
          comparison: {
            mode: spark ? 'small-multiples' : 'synced',
            panels: ordering.map((layerId, i) => ({ id: 'panel-' + i, layerId })),
          },
        }
      : {}),
    chart: {
      kind: spark ? 'sparkline' : multiple ? 'slope' : 'bar',
      ...(spark ? { orderLabel: 'Reverse trial order' } : {}),
      layerIds: ordering,
      featureIds: ['__proto__'],
      labels: { ['__proto__']: hostileLabel },
    },
  };
  const sharedScales = multiple
    ? [
        {
          id: 'mass',
          visualVariable: 'size',
          members: layers.map(({ id: layerId, sourceId }, i) => ({
            sceneId: id,
            layerId,
            sourceId,
            observationLabel: data[i]!.observationLabel,
          })),
        },
      ]
    : [];
  await writeFile(
    join(root, 'mapbard.json'),
    JSON.stringify({
      formatVersion: '0.2.0',
      id,
      title: 'Test',
      intent: 'Exercise sample order',
      basemap: { provider: 'none' },
      resources: { data, media: [] },
    }),
  );
  await writeFile(
    join(root, 'story.json'),
    JSON.stringify({
      formatVersion: '0.2.0',
      scenes: [scene],
      sharedScales,
    }),
  );
  unwrap(await refreshProjectLock(root));
  return unwrap(await loadProjectV2(root));
}

it.each([[7], [7, 7], [0, 0], [0, 1.23456789, 2], [3, 0, 2.5, 1]].map((values) => ({ values })))(
  'resolves ordered trials $values with exact marks, literal labels and one zero baseline',
  async ({ values }) => {
    const project = await samples(values);
    const story = resolved(project);
    const scene = story.scenes[0]!;
    const series = scene.observations!.series;
    const max = Math.max(...values);
    expect(story.scales).toMatchObject([
      {
        id: scene.observations!.scaleId,
        unitLabel: 'kg',
        domain: [0, max],
        radiusRange: [0, max ? 16 : 0],
        counts: { valid: values.length },
      },
    ]);
    expect(scene.chart?.rows).toEqual([{ featureId: '__proto__', label: hostileLabel }]);
    if (values.length >= 3)
      expect(scene.chart).toMatchObject({ kind: 'sparkline', orderLabel: 'Reverse trial order' });
    expect(series).toEqual(
      values
        .map((value, i) => ({
          runtimeLayerId: scene.layers[i]!.runtimeId,
          sourceId: 'source-' + i,
          attribute: 'mass',
          observationLabel: 'Trial ' + i,
          points: [{ featureId: '__proto__', at: [1, 2], value }],
        }))
        .reverse(),
    );
    if (values.length > 1)
      expect(scene.comparison?.panels.map((p) => p.runtimeLayerId)).toEqual(
        series.map((s) => s.runtimeLayerId),
      );
    expect(compileProject(project, STAGE1_CAPABILITIES).diagnostics.map((d) => d.code)).toEqual(
      values.length > 1
        ? ['CAPABILITY_UNSUPPORTED', 'CAPABILITY_UNSUPPORTED']
        : ['CAPABILITY_UNSUPPORTED'],
    );
    if (values.length === 1) {
      delete project.narrative.scenes[0]!.chart;
      const plain = unwrap(compileProject(project, STAGE1_CAPABILITIES));
      expect(plain.scales[0]).toMatchObject({ domain: [7, 7], radiusRange: [8, 8] });
      expect(plain.scenes[0]).not.toHaveProperty('observations');
    }
  },
);

it('diagnoses broken authored references, controls, coverage and incompatible scales', async () => {
  const project = await specimen();
  function check(
    edit: (p: LoadedProject, s: LoadedProject['narrative']['scenes'][number]) => void,
    code: string,
    field: string,
  ) {
    const copy = structuredClone(project);
    edit(copy, copy.narrative.scenes[0]!);
    const result = compileProject(copy, STAGE1_CAPABILITIES);
    expect(result.ok).toBe(false);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code,
        path: expect.arrayContaining([field]),
        remedy: expect.any(String),
      }),
    );
  }
  check(
    (_, s) => {
      delete s.chapter;
    },
    'REFERENCE_MISSING',
    'chapter',
  );
  check(
    (p) => {
      delete p.narrative.layout;
    },
    'VALUE_INVALID',
    'chapter',
  );
  check(
    (_, s) => {
      s.comparison!.panels[1]!.id = 'before';
    },
    'ID_DUPLICATE',
    'panels',
  );
  check(
    (_, s) => {
      s.comparison!.panels[1]!.layerId = 'foreign';
    },
    'REFERENCE_MISSING',
    'layerId',
  );
  check(
    (_, s) => {
      s.chart!.featureIds.push(featureIds[0]!);
    },
    'ID_DUPLICATE',
    'featureIds',
  );
  check(
    (_, s) => {
      s.chart!.featureIds.push('absent');
    },
    'REFERENCE_MISSING',
    'featureIds',
  );
  check(
    (_, s) => {
      s.chart = { kind: 'bar', layerIds: chart.layerIds, featureIds, labels: {} };
    },
    'REFERENCE_MISSING',
    'labels',
  );
  check(
    (p) => {
      p.authoredBasemap = { provider: 'none', projection: 'globe' };
    },
    'CAPABILITY_UNSUPPORTED',
    'comparison',
  );
  check(
    (p) => {
      p.design.scenes[0]!.layers[0]!.filter = {
        attribute: 'station_id',
        op: '==',
        value: featureIds[0]!,
      };
    },
    'CAPABILITY_UNSUPPORTED',
    'filter',
  );
  check(
    (_, s) => {
      s.controls = [
        {
          id: 'show',
          kind: 'toggle',
          label: 'Visibility',
          bindsTo: { layerId: panels[0]!.layerId, property: 'visibility' },
          default: true,
        },
      ];
    },
    'CAPABILITY_UNSUPPORTED',
    'controls',
  );
  check(
    (p) => {
      p.project.resources.data[0]!.attributes.find((a) => a.role === 'quantity')!.denominator = {
        sourceId: 'potomac-2024',
        attribute: 'station_id',
        unit: 'station',
      };
    },
    'MEASUREMENT_INCOMPATIBLE',
    'panels',
  );
  check(
    (_, s) => {
      s.camera.pitch = 12;
    },
    'CAPABILITY_UNSUPPORTED',
    'camera',
  );
  check(
    (p) => {
      p.project.resources.data[0]!.attributes.pop();
    },
    'REFERENCE_MISSING',
    'labelAttribute',
  );
  check(
    (p) => {
      p.design.sharedScales = [];
    },
    'SCALE_INCONSISTENT',
    'panels',
  );
  check(
    (p) => {
      p.design.sharedScales[0]!.members[1]!.observationLabel = '2024-10-01';
    },
    'VALUE_INVALID',
    'panels',
  );
});

it('reports unsupported filters even when they remove every sample', async () => {
  const project = await samples([7]);
  project.design.scenes[0]!.layers[0]!.filter = { attribute: 'site', op: '==', value: 'missing' };
  const result = compileProject(project, STAGE1_CAPABILITIES);
  expect(result.diagnostics).toMatchObject([
    {
      code: 'CAPABILITY_UNSUPPORTED',
      path: ['scenes', 0, 'layers', 0, 'filter'],
      ids: { sceneId: 'samples', layerId: 'layer-0', sourceId: 'source-0' },
    },
  ]);
});

it('rejects stale input and unmatched points even outside the selected chart rows', async () => {
  const project = await specimen();
  const resource = project.project.resources.data[1]!;
  const path = join(project.root, resource.path);
  const source = JSON.parse(await readFile(path, 'utf8'));
  const removed = source.features.pop();
  await writeFile(path, JSON.stringify(source));
  expect((await loadProjectV2(project.root)).diagnostics).toMatchObject([{ code: 'INPUT_STALE' }]);
  project.dataMap[resource.id] = source;
  expect(compileProject(project, STAGE1_CAPABILITIES).diagnostics).toContainEqual(
    expect.objectContaining({ code: 'INPUT_STALE', ids: { sourceId: resource.id } }),
  );
  unwrap(await refreshProjectLock(project.root));
  const fresh = unwrap(await loadProjectV2(project.root));
  fresh.narrative.scenes[0]!.chart!.featureIds = [featureIds[0]!];
  const result = compileProject(fresh, STAGE1_CAPABILITIES);
  expect(result.diagnostics).toMatchObject([
    {
      code: 'REFERENCE_MISSING',
      path: ['scenes', 0, 'comparison', 'panels', 1, 'layerId'],
      ids: { layerId: 'gauges-2025', sourceId: resource.id, featureId: removed.id },
    },
  ]);
});

it('rejects duplicate feature IDs in a single source before resolving the join', async () => {
  const project = await specimen();
  const resource = project.project.resources.data[1]!;
  const source = JSON.parse(await readFile(join(project.root, resource.path), 'utf8'));
  const duplicate = source.features[0].id;
  source.features[1].id = duplicate;
  project.dataMap[resource.id] = source;
  expect(compileProject(project, STAGE1_CAPABILITIES).diagnostics).toMatchObject([
    {
      code: 'REFERENCE_AMBIGUOUS',
      path: ['features', 1, 'id'],
      ids: { sourceId: resource.id, featureId: duplicate },
    },
  ]);
});

it('rejects repeated IDs with changed station identity, coordinates or missing values', async () => {
  const project = await specimen();
  const path = join(project.root, project.project.resources.data[1]!.path);
  const original = await readFile(path, 'utf8');
  for (const field of ['station_id', 'coordinates', 'daily_mean_discharge']) {
    const source = JSON.parse(original);
    const feature = source.features[0];
    if (field === 'coordinates') feature.geometry.coordinates[0] += 0.01;
    else feature.properties[field] = field === 'station_id' ? 'unrelated' : null;
    await writeFile(path, JSON.stringify(source));
    unwrap(await refreshProjectLock(project.root));
    const failed = compileProject(unwrap(await loadProjectV2(project.root)), STAGE1_CAPABILITIES);
    expect(failed.ok).toBe(false);
    expect(failed.diagnostics).toContainEqual(
      expect.objectContaining({
        code: field === 'daily_mean_discharge' ? 'VALUE_INVALID' : 'REFERENCE_AMBIGUOUS',
        ids: expect.objectContaining({ sourceId: 'potomac-2025', featureId: feature.id }),
      }),
    );
  }
});
