import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compileProject,
  critiqueProject,
  loadProjectAny,
  refreshProjectLock,
  refreshProjectLockV3,
} from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { renderCompiled, writeCompiledBundle } from '@mapbard/renderer';
import { Buffer } from 'node:buffer';

export const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const bytes = (name) => readFileSync(join(repo, 'fixtures', name));
const json = (name) => JSON.parse(bytes(name));
const save = (name, value) => writeFileSync(name, JSON.stringify(value));
const plain = 'v3-foundation/project';
const views = 'v4-foundation';
const gallery = 'visual/gallery-maplibre';
const flows = 'visual/gallery-evidence';
const legacy = 'two-period';

export function project(kind) {
  const old = kind === 'legacy';
  const base =
    { legacy, evidence: flows, views, density: gallery, trip: 'visual/gallery-deck' }[kind] ??
    plain;
  const manifestPath = old ? 'mapbard.project.json' : 'mapbard.json';
  const storyPath = old ? 'narrative.geonarrative.json' : 'story.json';
  const manifest = json(base + '/' + manifestPath);
  let story = json(base + '/' + storyPath);
  let design;
  const files = {};
  if (old) {
    design = json(base + '/design.json');
    design.sharedScales[0].palette = ['#0e3042', '#113764', '#693448'];
  }
  if (kind === 'evidence') {
    story.scenes.length = 1;
    story.sharedScales = [];
  }
  if (kind === 'views') {
    manifest.resources.data = manifest.resources.data.slice(2);
    const scale = story.sharedScales.pop();
    story.sharedScales = [scale];
    for (const scene of story.scenes.slice(0, 3)) {
      scene.layers = story.scenes[3].layers.slice(0, 2).map((layer) => ({ ...layer }));
      scene.camera = { ...story.scenes[3].camera };
      scale.members.push(...scale.members.slice(0, 2).map((m) => ({ ...m, sceneId: scene.id })));
      if (scene.chart)
        Object.assign(scene.chart, { labelAttribute: 'site', featureIds: ['Site A'] });
    }
    for (const scene of story.scenes) {
      if (scene.chart) scene.chart.featureIds.length = 1;
      scene.narration = 'Compare.';
    }
  }
  if (kind === 'particles' || kind === 'models') {
    story = json('v3-foundation/story-' + kind + '.json');
    story.scenes.length = 1;
    const scene = story.scenes[0];
    if (kind === 'particles') {
      scene.camera.zoom = 10;
      scene.scenario = { process: { kind: 'flow', illustrative: true } };
    } else {
      const { resource } = json('v3-foundation/panel.json');
      manifest.resources.models = [resource];
      files[resource.path] = bytes('v3-foundation/panel.glb');
      scene.camera.pitch = 35;
    }
  }
  if (!old) {
    manifest.formatVersion = story.formatVersion = '0.3.0';
    if (base === plain)
      for (const scene of story.scenes)
        scene.title = 'Synthetic period ' + (scene.id === 'first' ? 'A' : 'B');
  }
  if (kind === 'publication') {
    manifest.resources.media.push({
      id: 'ferry',
      kind: 'image',
      location: { type: 'local', path: 'ferry.png' },
      attribution: { label: 'Ingest fixture, ferry-building.png' },
    });
    files['ferry.png'] = bytes('ingest/media/ferry-building.png');
  }
  if (kind === 'trip') {
    story.scenes = [story.scenes.find((s) => s.id === 'trips')];
    story.scenes[0].narration = 'NOAA best tracks.';
    story.scenes[0].scenario = { process: { kind: 'movement', temporalBasis: 'UTC positions' } };
    manifest.resources.data = manifest.resources.data.filter(({ id }) => id !== 'state-flows');
  }
  if (kind === 'metadata') {
    files['CREDITS.md'] = Buffer.from(
      'Station 1282. ABC (2026). 2015–2024. 2022/23. 1 January. 65° N. CC BY 4.0. ' +
        'Query starts at magnitude 4.8. 95% confidence. https://example.org/ABC(1234)',
    );
    manifest.resources.data[2].attributes[0].unit = 'visits per 10,000 under-19s';
  }
  if (kind === 'contrast') {
    story.sharedScales = [
      {
        id: 'readings',
        visualVariable: 'color',
        method: 'equal-interval',
        classes: 3,
        palette: ['#0e3042', '#113764', '#693448'],
        members: story.scenes.map(({ id, title }) => ({
          sceneId: id,
          layerId: 'sites',
          sourceId: id,
          observationLabel: title,
        })),
      },
    ];
    for (const scene of story.scenes)
      scene.layers = [
        {
          id: 'sites',
          technique: 'point',
          sourceId: scene.id,
          encode: { attribute: 'reading', visualVariable: 'color' },
          classification: { method: 'equal-interval', classes: 3 },
        },
      ];
  }
  if (kind === 'density') {
    story.scenes = [story.scenes.find((s) => s.id === 'extrusion')];
    story.scenes[0].narration = 'Population per square kilometre of land.';
    story.sharedScales = [];
    const src = manifest.resources.data.find((d) => d.id === 'census-states');
    manifest.resources.data = [src];
    const attr = src.attributes.find((a) => a.name === 'density_per_km2');
    attr.numerator = { sourceId: src.id, attribute: 'population_2020' };
    // Recompute the ratio from the supplied operands without presentation rounding.
    const geo = json(base + '/' + src.path);
    for (const { properties: p } of geo.features)
      p.density_per_km2 = p.population_2020 / p.land_area_km2;
    files[src.path] = geo;
  }
  if (kind === 'hexbin') {
    story.scenes.length = 1;
    story.scenes[0].camera.zoom = 3;
    story.scenes[0].layers = [
      {
        id: 'bins',
        sourceId: 'points',
        technique: 'hexbin',
        aggregate: { op: 'count', cellKm: 1 },
        classification: { method: 'equal-interval', classes: 2 },
      },
    ];
    files['points.geojson'] = json(base + '/points.geojson');
  }
  if (kind === 'annual' || kind === 'interval') {
    story.scenes.length = 1;
    story.scenes[0].title = 'Synthetic readings';
    const [first, last] = manifest.resources.data.slice(2);
    if (kind === 'interval') {
      for (const src of [first, last]) {
        src.attributes.push({
          name: 'station_id',
          level: 'nominal',
          inferredLevel: 'nominal',
          role: 'identifier',
          observedType: 'string',
          unit: null,
        });
        files[src.path] = json(base + '/' + src.path);
        for (const f of files[src.path].features) f.properties.station_id = f.id;
        Object.assign(src.attributes[0], {
          unit: 'degC',
          level: 'interval',
          override: { rationale: 'Synthetic interval fixture.' },
        });
      }
      story.calculations = [
        {
          id: 'delta',
          op: 'change',
          beforeSourceId: 'first',
          afterSourceId: 'second',
          attribute: 'reading',
          featureId: 'west',
        },
      ];
    } else {
      // Same synthetic series as core's trend test. Two explicit gaps.
      const src = {
        ...first,
        id: 'annual',
        path: 'annual.geojson',
        attributes: [
          ...first.attributes,
          {
            name: 'station_id',
            level: 'nominal',
            inferredLevel: 'nominal',
            role: 'identifier',
            observedType: 'string',
            unit: null,
          },
          {
            name: 'day',
            level: 'nominal',
            inferredLevel: 'nominal',
            role: 'category',
            observedType: 'date',
            unit: null,
          },
        ],
      };
      manifest.resources.data.push(src);
      files[src.path] = annual(15);
      story.calculations = [
        {
          id: 'slope',
          op: 'trend',
          series: { sourceId: src.id, timestampAttribute: 'day' },
          attribute: 'reading',
          featureId: 'west',
        },
      ];
    }
  }
  for (const src of manifest.resources.data) files[src.path] ??= bytes(base + '/' + src.path);
  return { manifest, story, design, files, manifestPath, storyPath };
}

export function annual(n) {
  const point = json(plain + '/first.geojson').features[0];
  return {
    type: 'FeatureCollection',
    features: Array.from({ length: n }, (_, i) => {
      const day = 2000 + i + '-01-01';
      return {
        ...point,
        id: 'sample-' + i,
        properties: {
          station_id: 'west',
          day,
          reading:
            i === 3 || i === 9
              ? null
              : 4 + (2 * (Date.parse(day) - Date.UTC(2000, 0, 1))) / 86400000,
        },
      };
    }),
  };
}

export async function check(root, publish = false, beforeWrite) {
  const loaded = await loadProjectAny(root);
  if (!loaded.ok) return loaded.diagnostics;
  const compiled = compileProject(loaded.value, STAGE1_CAPABILITIES);
  const findings = [
    ...loaded.diagnostics,
    ...compiled.diagnostics,
    ...(compiled.ok ? critiqueProject(loaded.value, compiled.value) : []),
  ];
  if (publish && compiled.ok) {
    const { input, dataBytes, resolvedAssets } = loaded.value;
    const bundle = renderCompiled(compiled.value, {
      currentInput: input,
      dataBytes,
      assets: resolvedAssets,
    });
    findings.push(...bundle.diagnostics);
    if (bundle.ok) {
      beforeWrite?.(root, bundle.value);
      const written = await writeCompiledBundle(bundle.value, join(root, 'publication'));
      findings.push(...written.diagnostics);
    }
  }
  return findings;
}

export async function exercise(input, run = check) {
  const { manifest, story, design, files, manifestPath, storyPath, afterLock } = input;
  const root = mkdtempSync(join(tmpdir(), 'mapbard-bench-'));
  try {
    for (const [path, value] of Object.entries(files)) {
      const dest = join(root, path);
      mkdirSync(dirname(dest), { recursive: true });
      if (value instanceof Uint8Array) writeFileSync(dest, value);
      else save(dest, value);
    }
    save(join(root, manifestPath), manifest);
    save(join(root, storyPath), story);
    if (design) save(join(root, 'design.json'), design);
    else {
      const lock = await (
        manifest.formatVersion === '0.3.0' ? refreshProjectLockV3 : refreshProjectLock
      )(root);
      if (!lock.ok) return lock.diagnostics;
      if (afterLock) afterLock(root, lock.value);
      const diagnostics = await run(root, manifest.resources.media.length > 0, input.beforeWrite);
      return [...lock.diagnostics, ...diagnostics];
    }
    return await run(root);
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  }
}
