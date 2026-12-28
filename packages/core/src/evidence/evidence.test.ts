import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { afterEach, it, expect } from 'vitest';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import {
  type Result,
  type CalculationDeclaration,
  ProjectV3Schema,
  StoryV3Schema,
} from '@mapbard/schema';
import {
  compileProject,
  loadProjectAny,
  loadProjectV2,
  loadProjectV3,
  migrateProject,
  refreshProjectLockV3,
  recordProjectCompilationV3,
  explainClaim,
} from '../index.js';

const sample = fileURLToPath(new URL('../../../../examples/projects/potomac/', import.meta.url));
const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});
function unwrap<T>(result: Result<T>) {
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const read = async (path: string) => JSON.parse(await readFile(path, 'utf8'));
const save = (path: string, value: unknown) => writeFile(path, JSON.stringify(value));
const sourceId = 'potomac-2024',
  other = 'potomac-2025',
  attribute = 'daily_mean_discharge',
  featureId = 'USGS-01638500';
const change = {
  id: 'change',
  op: 'change',
  attribute,
  featureId,
  beforeSourceId: sourceId,
  afterSourceId: other,
} as const;
const rank = { id: 'position', op: 'rank', sourceId, attribute, featureId, order: 'desc' } as const;
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'mapbard-evidence-'));
  roots.push(root);
  const projectFile = join(root, 'mapbard.json'),
    storyFile = join(root, 'story.json'),
    lockFile = join(root, 'mapbard.lock.json');
  const manifest = ProjectV3Schema.parse({
    ...(await read(join(sample, 'mapbard.json'))),
    formatVersion: '0.3.0',
  });
  manifest.resources.media = [];
  manifest.resources.data = manifest.resources.data.filter((d) => [sourceId, other].includes(d.id));
  const [first, last] = manifest.resources.data;
  first!.path = 'a.geojson';
  last!.path = 'b.geojson';
  const before = await read(join(sample, 'data/potomac-2024-10-01.geojson'));
  const after = await read(join(sample, 'data/potomac-2025-10-01.geojson'));
  after.features.reverse();
  last!.featureId = { method: 'property', property: 'station_id', scope: 'source' };
  const story = StoryV3Schema.parse({
    formatVersion: '0.3.0',
    scenes: [
      {
        id: 'scene',
        title: 'Observed change',
        narration: '2024-10-01 and 2025, USGS-01638500',
        scenario: { process: { kind: 'change' } },
        annotations: [{ id: 'note', text: 'Note', at: [-77, 39], target: { kind: 'free' } }],
        camera: { center: [-77, 39], zoom: 7 },
        layers: [sourceId, other].map((id) => ({
          id,
          sourceId: id,
          technique: 'graduated-symbol',
          encode: { attribute, visualVariable: 'size' },
        })),
      },
    ],
    sharedScales: [
      {
        id: 'scale',
        title: 'Daily means',
        visualVariable: 'size',
        members: manifest.resources.data.map((d) => ({
          sceneId: 'scene',
          layerId: d.id,
          sourceId: d.id,
          observationLabel: d.observationLabel,
        })),
      },
    ],
  });
  async function lock(calculations: CalculationDeclaration[] = [change]) {
    await save(projectFile, manifest);
    await save(storyFile, { ...story, calculations });
    await save(join(root, first!.path), before);
    await save(join(root, last!.path), after);
    return refreshProjectLockV3(root);
  }
  return {
    root,
    storyFile,
    projectFile,
    lockFile,
    first: first!,
    last: last!,
    before,
    after,
    manifest,
    scene: story.scenes[0]!,
    scale: story.sharedScales[0]!,
    lock,
  };
}
it('migrates a complete V2 project non-destructively and keeps the readers distinct', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mapbard-migrate-'));
  roots.push(root);
  const original = await readFile(join(sample, 'mapbard.json'), 'utf8');
  expect(unwrap(await migrateProject(sample, root, '0.3.0'))).toMatchObject({
    from: '0.2.0',
    to: '0.3.0',
  });
  expect((await loadProjectV2(root)).ok).toBe(false);
  expect(unwrap(await loadProjectAny(root)).authoredFormat).toBe('0.3.0');
  expect((await migrateProject(sample, root)).ok).toBe(false);
  expect(await readFile(join(sample, 'mapbard.json'), 'utf8')).toEqual(original);
});
it('matches every Potomac oracle row by identifier, including per-station qualifications', async () => {
  const f = await fixture();
  const oracle = await read(
    fileURLToPath(new URL('../../../../fixtures/potomac-change/method-case.json', import.meta.url)),
  );
  const calculations = oracle.rows.map(({ stationId: id }: { stationId: string }) => ({
    ...change,
    id,
    featureId: id,
  }));
  const lock = unwrap(await f.lock(calculations));
  expect(unwrap(await refreshProjectLockV3(f.root))).toEqual(lock);
  const loaded = unwrap(await loadProjectV3(f.root));
  for (const r of oracle.rows) {
    const result = unwrap(explainClaim(loaded, r.stationId));
    expect(result).toMatchObject({
      value: r.expectedDifference,
      before: r.before,
      after: r.after,
      unit: oracle.method.unit,
    });
    expect(result.qualifications).toContain(r.observations[0].qualification);
    expect(result.inputs[0]?.url).toBe(r.observations[0].sourceUrl);
  }
  for (const prop of ['station_id', 'coordinates']) {
    const old = structuredClone(f.before.features[1]);
    if (prop === 'station_id') f.before.features[1].properties.station_id = 'different';
    else f.before.features[1].geometry.coordinates[0] += 1;
    expect((await f.lock()).diagnostics[0]?.code).toBe('REFERENCE_AMBIGUOUS');
    f.before.features[1] = old;
  }
});
it('binds all reader surfaces with UTF-16 spans, preserves authored text and records compilation', async () => {
  const f = await fixture();
  f.scene.title = '🌊 {{bind:__proto__}}';
  f.scene.narration += ' {{bind:change|field=before|unit=false}} → {{bind:change|field=after}}';
  f.scene.annotations[0]!.text = '{{bind:change|field=percent|precision=1}}';
  f.scale.title = '{{bind:change}}';
  unwrap(await f.lock([change, rank, { ...change, id: '__proto__' }]));
  const loaded = unwrap(await loadProjectAny(f.root));
  const compiled = unwrap(compileProject(loaded, STAGE1_CAPABILITIES));
  expect(compiled.scenes[0]).toMatchObject({
    title: '🌊 −21,580 ft³/s',
    scenario: f.scene.scenario,
  });
  expect(compiled.scenes[0]?.narration).toContain('23,600 → 2,020 ft³/s');
  expect(compiled.scenes[0]?.annotations[0]?.text).toBe('−91.4%');
  expect(compiled.scales[0]?.title).toBe('−21,580 ft³/s');
  expect(compiled.evidenceSpans?.map((s) => s.surface)).toEqual([
    'title',
    'narration',
    'narration',
    'annotation',
    'legend',
  ]);
  expect(compiled.evidenceSpans?.[0]?.start).toBe(3);
  expect(Object.keys(compiled.evidenceCatalog!)).toEqual(['__proto__', 'change']);
  expect(loaded.narrative.scenes[0]?.title).toBe(f.scene.title);
  const recorded = unwrap(await recordProjectCompilationV3(f.root, compiled));
  expect(recorded.lastCompileInputs).toEqual(recorded.inputs);
  expect(unwrap(await refreshProjectLockV3(f.root))).toEqual(recorded);
});
it('recomputes arithmetic, metadata and membership at load and compile', async () => {
  const f = await fixture();
  const lock = unwrap(await f.lock());
  const loaded = unwrap(await loadProjectV3(f.root));
  lock.calculations.change!.value = 77;
  await save(f.lockFile, lock);
  expect((await loadProjectV3(f.root)).diagnostics[0]?.code).toBe('COMPUTATION_STALE');
  loaded.authoredEvidence!.results = lock.calculations;
  expect(compileProject(loaded, STAGE1_CAPABILITIES).diagnostics[0]?.code).toBe(
    'COMPUTATION_STALE',
  );
  unwrap(await refreshProjectLockV3(f.root));
  f.first.attribution.qualification = 'Revised qualification';
  await save(f.projectFile, f.manifest);
  expect((await loadProjectV3(f.root)).diagnostics[0]?.code).toBe('COMPUTATION_STALE');
  const revised = unwrap(await refreshProjectLockV3(f.root)).calculations.change!;
  expect(revised.specSha256).not.toEqual(lock.calculations.change!.specSha256);
  expect(revised.qualifications).toContain('Revised qualification');
  f.before.features[1].properties[attribute] = 100;
  await save(join(f.root, f.first.path), f.before);
  expect((await loadProjectV3(f.root)).diagnostics[0]?.code).toBe('COMPUTATION_STALE');
  expect(unwrap(await refreshProjectLockV3(f.root)).calculations.change?.value).toBe(1920);
});
it('classifies matched and unsupported literals while ignoring dates and verified spans', async () => {
  const f = await fixture();
  f.first.attributes[2]!.confidenceLevel = 90;
  f.scene.narration += ' {{bind:change}} 90% confidence, 3 sites 2,020 ft³/s 2,020 km 98,765';
  unwrap(await f.lock());
  const loaded = unwrap(await loadProjectV3(f.root));
  expect(compileProject(loaded, STAGE1_CAPABILITIES).diagnostics.map((d) => d.code)).toEqual([
    'CLAIM_NUMBER_UNBOUND',
    'CLAIM_NUMBER_CONTRADICTED',
    'CLAIM_NUMBER_CONTRADICTED',
  ]);
  expect(compileProject(loaded, STAGE1_CAPABILITIES, { mode: 'schema-only' }).ok).toBe(true);
  for (const token of [
    '{{bind:missing}}',
    '{{bind:change|precision=5}}',
    '{{bind:change|field=moe}}',
    '{{bind:change',
    '{{bind:change|unit=true|unit=false}}',
  ]) {
    loaded.narrative.scenes[0]!.title = token;
    expect(compileProject(loaded, STAGE1_CAPABILITIES).diagnostics[0]?.code).toBe(
      'BINDING_UNRESOLVED',
    );
  }
});
it('checks literal metadata against the locked notice, declared units and local context', async () => {
  const f = await fixture();
  const notice = join(f.root, 'CREDITS.md');
  await writeFile(
    notice,
    'ABC (2026), station 1282. CC BY 4.0. Copyright 2026. On 1 January. January 1 marks the start. 2022/23, 2015–2024. From 5° S to 65° N. Query starts at magnitude 4.8. Query starts at flow 2020. 95% confidence limits.',
  );
  f.first.attributes.push({
    ...f.first.attributes[2]!,
    name: 'rate',
    unit: 'visits per 10,000 under-19s',
  });
  f.scene.title = 'From 5° S to 65° N in 2015–2024';
  f.scene.narration =
    'ABC (2026), station 1282. CC BY 4.0. Copyright 2026. On 1 January 2024. January 1 marks the start. 2022/23. Query threshold of magnitude 4.8. Query threshold of flow 2020.';
  f.scene.annotations[0]!.text = '95% confidence limits';
  f.scale.title = 'Visits per 10,000 residents under 19';
  const lock = unwrap(await f.lock());
  expect(lock.creditsSha256).toMatch(/^sha256:/);
  const loaded = unwrap(await loadProjectV3(f.root));
  const compile = () => compileProject(loaded, STAGE1_CAPABILITIES);
  expect(compile().diagnostics).toEqual([]);
  for (const title of [
    '5° N',
    '65 km',
    'Station 1283',
    'Indicator 1282',
    'CC BY 4.1',
    'Copyright 2027',
    '2 January 2024',
    '2022/24',
    'Magnitude 4.8',
    'Threshold of depth 4.8',
    'The share rose 95%',
    '96% confidence limits',
    'Per 100,000 residents',
    'Under 20',
    'Depth under 19',
    'Station {{bind:change}} 1282',
    'Mean 10,000',
    'Depth 3',
    '1,282 ft³/s',
    '200 km grid',
    'Station 1282.5',
  ]) {
    loaded.narrative.scenes[0]!.title = title;
    expect(
      compile().diagnostics.map((d) => d.code),
      title,
    ).toContain('CLAIM_NUMBER_CONTRADICTED');
  }
  loaded.narrative.scenes[0]!.title = 'Station 1282 reported 2,020 ft³/s at 5° S and 65 ft³/s.';
  expect(compile().diagnostics.map((d) => d.code)).toEqual([
    'CLAIM_NUMBER_UNBOUND',
    'CLAIM_NUMBER_CONTRADICTED',
  ]);
  await writeFile(notice, 'Other source');
  expect((await loadProjectV3(f.root)).diagnostics[0]?.code).toBe('INPUT_STALE');
  expect(unwrap(await f.lock()).revision).toBe(lock.revision + 1);
  expect(compileProject(unwrap(await loadProjectV3(f.root)), STAGE1_CAPABILITIES).ok).toBe(false);
});

it('rejects signs, digits and wrong units outside a binding, and lints leading decimals', async () => {
  const f = await fixture();
  unwrap(await f.lock());
  const project = unwrap(await loadProjectV3(f.root));
  const claim = '{{bind:change|field=before|unit=false}}';
  for (const title of ['−' + claim, '1' + claim, claim + '.5', claim + ' km', '.75 ft³/s']) {
    project.narrative.scenes[0]!.title = title;
    const result = compileProject(project, STAGE1_CAPABILITIES);
    expect(result.ok, title).toBe(false);
    expect(result.diagnostics[0]?.code).toBe('CLAIM_NUMBER_CONTRADICTED');
  }
  project.narrative.scenes[0]!.title = claim + ' ft³/s';
  unwrap(compileProject(project, STAGE1_CAPABILITIES));
});

it('requires declared normalization operands and a common rate basis across periods', async () => {
  const f = await fixture();
  for (const source of [f.first, f.last]) {
    const quantity = source.attributes.find((a) => a.name === attribute)!;
    for (const name of ['volume', 'seconds']) source.attributes.push({ ...quantity, name });
    quantity.numerator = { sourceId: source.id, attribute: 'volume' };
    quantity.denominator = { sourceId: source.id, attribute: 'seconds', unit: 's' };
    quantity.multiplier = 100;
  }
  const rate = f.last.attributes.find((a) => a.name === attribute)!;
  rate.multiplier = 10000;
  expect((await f.lock()).diagnostics[0]?.code).toBe('MEASUREMENT_INCOMPATIBLE');
  rate.multiplier = 100;
  rate.numerator!.attribute = 'unknown';
  expect((await f.lock()).diagnostics[0]?.code).toBe('REFERENCE_MISSING');
  rate.numerator!.attribute = 'seconds';
  expect((await f.lock()).diagnostics[0]?.code).toBe('MEASUREMENT_INCOMPATIBLE');
});

it('enforces change and ratio units, absolute baselines and zero policy', async () => {
  const f = await fixture();
  const percent = { ...change, op: 'percent-change' } as const;
  const ratio = {
    id: 'ratio',
    op: 'ratio',
    numerator: { attribute, sourceId: other },
    denominator: { attribute, sourceId },
    featureId,
    unit: '%',
    multiplier: 100,
  } as const;
  const initial = unwrap(
    await f.lock([percent, ratio, { op: 'value', id: 'v', sourceId, attribute, featureId }]),
  ).calculations;
  expect(initial.v?.value).toBe(23600);
  expect(initial.ratio?.value).toBeCloseTo(8.559);
  f.before.features[1].properties[attribute] = -100;
  expect(unwrap(await f.lock([percent])).calculations.change?.value).toBe(2120);
  expect((await f.lock([ratio])).diagnostics[0]?.code).toBe('MEASUREMENT_INCOMPATIBLE');
  f.before.features[1].properties[attribute] = 0;
  f.scene.title = '{{bind:change}}';
  expect(unwrap(await f.lock([percent])).calculations.change?.value).toBeNull();
  expect(
    compileProject(unwrap(await loadProjectV3(f.root)), STAGE1_CAPABILITIES).diagnostics[0]?.code,
  ).toBe('BINDING_UNRESOLVED');
  for (const r of [f.first, f.last])
    Object.assign(r.attributes[2]!, { level: 'interval', unit: 'degC' });
  expect((await f.lock([percent])).diagnostics[0]?.code).toBe('MEASUREMENT_INCOMPATIBLE');
  expect(unwrap(await f.lock()).calculations.change).not.toHaveProperty('percent');
});

it('ranks ties with competition ranks, counts valid observations and bounds overlapping intervals', async () => {
  const f = await fixture();
  f.first.attributes.push({ ...f.first.attributes[2]!, name: 'moe', confidenceLevel: 90 });
  for (const [i, row] of f.before.features.entries()) {
    row.properties.moe = 10;
    row.properties[attribute] = [30, 30, 20][i];
  }
  const calc = { ...rank, moeAttribute: 'moe' };
  const lower = { ...calc, featureId: 'USGS-01646500', id: 'lower' };
  const result = unwrap(await f.lock([calc, lower])).calculations;
  expect(result.position).toMatchObject({ rank: 1, count: 3, moe: 10, ambiguousRankRange: [1, 3] });
  expect(result.lower).toMatchObject({ rank: 3, count: 3, ambiguousRankRange: [1, 3] });
  f.before.features[0].properties[attribute] = null;
  expect(unwrap(await f.lock([lower])).calculations.lower).toMatchObject({ rank: 2, count: 2 });
});
it('keeps missing and invalid values separate, supports grouped filtering and rejects intensive sums', async () => {
  const f = await fixture();
  const sum = { id: 'sum', op: 'aggregate', agg: 'sum', attribute, sourceId } as const;
  expect((await f.lock([sum])).diagnostics[0]?.code).toBe('MEASUREMENT_INCOMPATIBLE');
  f.first.attributes[2]!.additive = true;
  f.before.features[0].properties[attribute] = null;
  const all = unwrap(
    await f.lock(
      (['sum', 'count', 'min', 'max', 'mean', 'median'] as const).map((agg) => ({
        ...sum,
        id: agg,
        agg,
        groupBy: 'station_name',
      })),
    ),
  ).calculations;
  expect(all.sum).toMatchObject({ value: 40900, counts: { valid: 2, missing: 1, invalid: 0 } });
  expect(all.sum?.groups?.[0]).toMatchObject({ group: 'Hancock', value: null });
  expect(all.count?.value).toBe(2);
  expect(all.mean?.value).toBe(20450);
  expect(all.median?.value).toBe(20450);
  expect(all.min?.value).toBe(17300);
  expect(all.max?.value).toBe(23600);
  const filtered = unwrap(await f.lock([{ ...sum, filter: { attribute, op: '>', value: 20000 } }]));
  expect(filtered.calculations.sum?.value).toBe(23600);
  f.before.features[2].properties[attribute] = 'invalid';
  expect(unwrap(await f.lock()).calculations.change?.value).toBe(-21580);
  expect(unwrap(await f.lock([sum])).calculations.sum?.counts).toEqual({
    valid: 1,
    missing: 1,
    invalid: 1,
  });
});
it('requires enough ordered snapshots, then measures the Theil–Sen slope using elapsed days', async () => {
  const f = await fixture();
  const snapshots = [
    { sourceId, date: '2024-10-01' },
    { sourceId: other, date: '2025-10-01' },
  ];
  const trend = { op: 'trend', id: 'trend', attribute, featureId, series: { snapshots } } as const;
  const rejected = await f.lock([trend]);
  expect(rejected).toMatchObject({
    ok: false,
    diagnostics: [
      { code: 'PROCESS_EVIDENCE_INSUFFICIENT', availableFacts: expect.stringContaining('23600') },
    ],
  });
  const third = { ...f.last, id: 'third', path: 'third.geojson', observationLabel: '2026-10-01' };
  f.manifest.resources.data.push(third);
  const data = structuredClone(f.after);
  data.features[1].properties[attribute] = 1700;
  await save(join(f.root, third.path), data);
  snapshots.push({ sourceId: third.id, date: third.observationLabel });
  expect((await f.lock([trend])).ok).toBe(false);
  const result = unwrap(await f.lock([{ ...trend, minPeriods: 3 }])).calculations.trend;
  expect(result).toMatchObject({
    value: -30,
    direction: 'decreasing',
    unit: 'ft^3/s/day',
    count: 3,
  });
  snapshots.reverse();
  expect((await f.lock([{ ...trend, minPeriods: 3 }])).diagnostics[0]?.code).toBe(
    'PROCESS_EVIDENCE_INSUFFICIENT',
  );
});
it('uses a stable entity identifier and distinct CSV property IDs for timestamp series', async () => {
  const f = await fixture();
  const csv = {
    ...f.first,
    id: 'csv',
    path: 'rows.csv',
    kind: 'csv' as const,
    featureId: { method: 'property' as const, scope: 'source' as const, property: 'key' },
  };
  csv.attributes.push({
    name: 'day',
    level: 'nominal',
    inferredLevel: 'nominal',
    observedType: 'date',
    role: 'category',
    unit: null,
  });
  f.manifest.resources.data.push(csv);
  await writeFile(
    join(f.root, csv.path),
    [
      'lon,lat,key,station_id,day,' + attribute,
      '1,2,c,S,2024-01-03,12',
      '1,2,a,S,2024-01-01,2',
      '1,2,b,S,2024-01-02,4',
    ].join('\n'),
  );
  const result = unwrap(
    await f.lock([
      {
        op: 'trend',
        id: 'trend',
        attribute,
        featureId: 'S',
        series: { sourceId: 'csv', timestampAttribute: 'day' },
        minPeriods: 3,
      },
    ]),
  ).calculations.trend;
  expect(result).toMatchObject({ value: 5, direction: 'increasing', count: 3 });
  expect(result?.inputs.map((i) => i.featureId)).toEqual(['a', 'b', 'c']);
});

it.each(['snapshots', 'timestamps'])(
  'keeps null periods in %s and fits only finite annual observations',
  async (kind) => {
    const f = await fixture();
    const annual = Array.from({ length: 15 }, (_, i) => {
      const date = 2000 + i + '-01-01';
      const value =
        i === 3 || i === 9 ? null : 4 + ((Date.parse(date) - Date.UTC(2000, 0, 1)) / 86400000) * 2;
      const row = {
        type: 'Feature',
        id: featureId,
        geometry: { type: 'Point', coordinates: [0, 1] },
        properties: { station_id: featureId, day: date, [attribute]: value },
      };
      return { date, value, row };
    });
    const snapshots = annual.map(({ date }, i) => ({ date, sourceId: 'year-' + i }));
    const series =
      kind === 'snapshots' ? { snapshots } : { sourceId: 'daily', timestampAttribute: 'day' };
    if (kind === 'snapshots') {
      for (const [i, { sourceId: id, date }] of snapshots.entries()) {
        const path = id + '.geojson';
        f.manifest.resources.data.push({ ...f.first, id, path, observationLabel: date });
        await save(join(f.root, path), { type: 'FeatureCollection', features: [annual[i]!.row] });
      }
    } else {
      const path = 'daily.geojson';
      f.manifest.resources.data.push({
        ...f.first,
        id: 'daily',
        path,
        attributes: [
          ...f.first.attributes,
          {
            name: 'day',
            level: 'nominal',
            inferredLevel: 'nominal',
            role: 'category',
            observedType: 'date',
            unit: null,
          },
        ],
      });
      await save(join(f.root, path), {
        type: 'FeatureCollection',
        features: annual.map(({ row }, i) => ({ ...row, id: String(i) })).reverse(),
      });
    }
    const declaration = { op: 'trend', id: 'annual', attribute, featureId, series } as const;
    const result = unwrap(await f.lock([declaration])).calculations.annual!;
    expect(result).toMatchObject({
      value: 2,
      count: 13,
      direction: 'increasing',
      counts: { valid: 13, missing: 2, invalid: 0 },
    });
    expect(result.inputs.map(({ date, value }) => ({ date, value }))).toEqual(
      annual.map(({ date, value }) => ({ date, value })),
    );
    expect(unwrap(explainClaim(unwrap(await loadProjectV3(f.root)), 'annual'))).toEqual(result);
    expect((await f.lock([{ ...declaration, minPeriods: 14 }])).diagnostics[0]).toMatchObject({
      code: 'PROCESS_EVIDENCE_INSUFFICIENT',
      availableFacts: expect.stringContaining('13 finite'),
    });
    if (kind === 'snapshots') {
      const row = annual[3]!.row;
      await save(join(f.root, 'year-3.geojson'), {
        type: 'FeatureCollection',
        features: [{ ...row, properties: { ...row.properties, [attribute]: 'missing' } }],
      });
      expect((await f.lock([declaration])).diagnostics[0]?.code).toBe('VALUE_INVALID');
      snapshots[3]!.date = '2003-02-31';
      expect((await f.lock([declaration])).diagnostics[0]?.path).toContain('series');
    }
  },
);

it('refuses impossible dates, malformed readings, unstable IDs, location changes and oversized trends', async () => {
  const f = await fixture();
  const path = 'annual.geojson';
  f.manifest.resources.data.push({
    ...f.first,
    id: 'annual',
    path,
    attributes: [
      ...f.first.attributes,
      {
        name: 'day',
        level: 'nominal',
        inferredLevel: 'nominal',
        role: 'category',
        observedType: 'date',
        unit: null,
      },
    ],
  });
  const declaration = {
    op: 'trend',
    id: 'trend',
    attribute,
    featureId: '12',
    series: { sourceId: 'annual', timestampAttribute: 'day' },
    minPeriods: 3,
  } as const;
  async function issue(override: Record<string, unknown>, position = 0, length = 3) {
    const rows = Array.from({ length }, (_, i) => ({
      type: 'Feature',
      id: i,
      geometry: { type: 'Point', coordinates: [i === 0 ? position : 0, 1] },
      properties: {
        station_id: '12',
        day: new Date(Date.UTC(2000, 0, i + 1)).toISOString(),
        [attribute]: i,
        ...(i === 0 ? override : {}),
      },
    }));
    await save(join(f.root, path), { type: 'FeatureCollection', features: rows });
    return (await f.lock([declaration])).diagnostics[0];
  }
  expect((await issue({ day: '2000-02-31' }))?.code).toBe('VALUE_INVALID');
  expect((await issue({ [attribute]: '0' }))?.code).toBe('VALUE_INVALID');
  expect((await issue({ station_id: 12 }))?.code).toBe('REFERENCE_AMBIGUOUS');
  expect((await issue({}, 1))?.code).toBe('REFERENCE_AMBIGUOUS');
  expect(await issue({}, 0, 2049)).toMatchObject({
    code: 'BUDGET_EXCEEDED',
    remedy: expect.stringContaining('period'),
  });
});

it('hardens rounding boundaries, magnitude/unit evasion, negative zero and zero-MOE ties', async () => {
  const f = await fixture();
  f.before.features = [
    {
      type: 'Feature',
      id: '1',
      geometry: { type: 'Point', coordinates: [-77, 39] },
      properties: { station_id: '1', [attribute]: 1.15, moe: 0 },
    },
    {
      type: 'Feature',
      id: '2',
      geometry: { type: 'Point', coordinates: [-77.1, 39.1] },
      properties: { station_id: '2', [attribute]: 1.15, moe: 0 },
    },
    {
      type: 'Feature',
      id: '3',
      geometry: { type: 'Point', coordinates: [-77.2, 39.2] },
      properties: { station_id: '3', [attribute]: 1.1501, moe: 0 },
    },
  ];
  f.after.features = [
    {
      type: 'Feature',
      id: '3',
      geometry: { type: 'Point', coordinates: [-77.2, 39.2] },
      properties: { station_id: '3', [attribute]: 1.15 },
    },
  ];
  f.first.attributes.push({
    name: 'moe',
    level: 'ratio',
    inferredLevel: 'ratio',
    role: 'quantity',
    observedType: 'number',
    unit: 'ft^3/s',
  });
  f.scene.narration =
    'Tiny {{bind:v3|precision=2|unit=false}} and rounded 1.2 ft³/s, spoof 1 million, power 10^6, hyphen record-99%, edge –{{bind:v1}} and {{bind:v1}} million.';
  const locked = unwrap(
    await f.lock([
      { op: 'value', id: 'v1', sourceId, featureId: '1', attribute },
      {
        op: 'change',
        id: 'v3',
        beforeSourceId: sourceId,
        afterSourceId: other,
        featureId: '3',
        attribute,
      },
      {
        op: 'rank',
        id: 'r1',
        sourceId,
        featureId: '1',
        attribute,
        order: 'desc',
        moeAttribute: 'moe',
      },
    ]),
  );
  // Zero-MOE exact ties must not claim MOE overlap (min === max === 2).
  expect(locked.calculations.r1?.ambiguousRankRange).toEqual([2, 2]);
  const loaded = unwrap(await loadProjectV3(f.root));
  const compiled = compileProject(loaded, STAGE1_CAPABILITIES);
  expect(compiled.diagnostics.map((d) => [d.code, d.severity, d.message])).toContainEqual([
    'CLAIM_NUMBER_UNBOUND',
    'warning',
    expect.stringContaining('1.2'),
  ]);
  const errors = compiled.diagnostics.filter(
    (d) => d.code === 'CLAIM_NUMBER_CONTRADICTED' && d.severity === 'error',
  );
  expect(errors.some((d) => d.message.includes('1'))).toBe(true);
  expect(errors.some((d) => d.message.includes('10'))).toBe(true);
  expect(errors.some((d) => d.message.includes('99'))).toBe(true);
  expect(errors.filter((d) => d.message.includes('Text next to the binding')).length).toBe(2);
  // Verify clean compilation renders "0.00" without minus sign when narration has no errors.
  f.scene.narration = 'Tiny {{bind:v3|precision=2|unit=false}}.';
  unwrap(
    await f.lock([
      {
        op: 'change',
        id: 'v3',
        beforeSourceId: sourceId,
        afterSourceId: other,
        featureId: '3',
        attribute,
      },
    ]),
  );
  const clean = unwrap(compileProject(unwrap(await loadProjectV3(f.root)), STAGE1_CAPABILITIES));
  expect(clean.scenes[0]!.narration).toBe('Tiny 0.00.');
});
