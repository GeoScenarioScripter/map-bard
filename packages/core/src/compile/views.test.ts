import { mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { STAGE1_CAPABILITIES, resolveLayout } from '@mapbard/knowledge';
import {
  parseCompiled,
  ProjectV2Schema,
  type Compiled,
  type LoadedProject,
  type Result,
} from '@mapbard/schema';
import { loadProjectV2, refreshProjectLock } from '../project/format-v2.js';
import { compileProject } from './compile.js';
import { sourceFeatures } from './data.js';
import { resolveSceneViews } from './views.js';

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

// Build ordinary layers through the public compiler. Exercise the same internal resolver
// separately so these checks do not need a public escape hatch for pending features.
function resolved(project: LoadedProject) {
  const plain = structuredClone(project);
  const scene = plain.narrative.scenes[0]!;
  delete plain.narrative.layout;
  delete scene.chapter;
  delete scene.comparison;
  delete scene.chart;
  const result = unwrap(compileProject(plain, STAGE1_CAPABILITIES));
  result.layout = resolveLayout(project.narrative.layout);
  const features = new Map(
    project.project.resources.data.map((r) => [r.id, sourceFeatures(project, r, [])]),
  );
  const compiled = result.scenes[0]!;
  const views = unwrap(
    resolveSceneViews({
      project,
      sceneIndex: 0,
      scene: compiled,
      scales: result.scales,
      basemap: result.basemap,
      features,
    }),
  );
  Object.assign(compiled, views);
  return unwrap(parseCompiled(result));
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
