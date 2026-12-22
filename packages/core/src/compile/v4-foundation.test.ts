import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { resolveViewDisplay, STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { parseCompiled, type Compiled, type Result } from '@mapbard/schema';
import { loadProjectV2 } from '../project/format-v2.js';
import { compileProject } from './compile.js';
import { critiqueProject } from './critique.js';

const fixture = new URL('../../../../fixtures/v4-foundation/', import.meta.url);
const expected = JSON.parse(
  readFileSync(new URL('compiled.expected.json', fixture), 'utf8'),
) as Compiled;
function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.value;
}
async function load() {
  return unwrap(await loadProjectV2(fileURLToPath(fixture)));
}

it('reproduces the full renderer specimen from locked 0.2 files through the public compiler', async () => {
  const project = await load();
  const story = unwrap(parseCompiled(unwrap(compileProject(project, STAGE1_CAPABILITIES))));
  expect(story).toEqual(expected);
  expect(unwrap(compileProject(await load(), STAGE1_CAPABILITIES, { offline: true }))).toEqual(
    expected,
  );
  expect(critiqueProject(project, story)).toMatchObject(
    [0, 2].map((i) => ({
      code: 'TEXT_OVERFLOW_LIKELY',
      severity: 'warning',
      path: ['scenes', i, 'chart'],
      remedy: expect.stringMatching(/credits/),
    })),
  );
  for (const scene of story.scenes) {
    const display = resolveViewDisplay(story, scene)!;
    for (const [i, series] of scene.observations!.series.entries()) {
      const source = project.project.resources.data.find((r) => r.id === series.sourceId)!;
      expect(display.series[i]).toEqual({
        sourceId: source.id,
        runtimeLayerId: series.runtimeLayerId,
        qualification: source.attribution.qualification,
        observationLabel: source.observationLabel,
      });
      const raw = JSON.parse(readFileSync(new URL(source.path, fixture), 'utf8'));
      expect(series.points).toHaveLength(raw.features.length);
      for (const feature of raw.features) {
        const featureId = String(
          source.featureId.method === 'property'
            ? feature.properties[source.featureId.property]
            : feature.id,
        );
        const value = feature.properties[series.attribute];
        expect(series.points).toContainEqual({
          featureId,
          at: feature.geometry.coordinates,
          value,
        });
        if (scene.chart) {
          const row = display.rows.find((r) => r.featureId === featureId)!;
          expect(row.marks[i]).toMatchObject({ runtimeLayerId: series.runtimeLayerId, value });
        }
      }
    }
  }
  expect(resolveViewDisplay(story, story.scenes[0]!)!.rows[0]!.marks.map((m) => m.text)).toEqual([
    '23,600 ft³/s',
    '2,020 ft³/s',
  ]);
  expect(resolveViewDisplay(story, story.scenes[3]!)!.rows[0]!.marks.map((m) => m.text)).toEqual([
    '2 kg',
    '1.23456789 kg',
    '0 kg',
  ]);
  const blocked = compileProject(project, {
    ...STAGE1_CAPABILITIES,
    ids: STAGE1_CAPABILITIES.ids.filter((id) => !/^(chart|comparison|layout)\./.test(id)),
  });
  expect(blocked.ok).toBe(false);
  expect(blocked.diagnostics).toHaveLength(7);
  for (const d of blocked.diagnostics)
    expect(d).toMatchObject({
      code: 'CAPABILITY_UNSUPPORTED',
      remedy: expect.stringMatching(/\S/),
    });
});

it('uses the same observations in split and flags a conflicting display unit', async () => {
  const project = await load();
  project.narrative.layout = 'split';
  for (const scene of project.narrative.scenes) delete scene.chapter;
  const story = unwrap(compileProject(project, STAGE1_CAPABILITIES));
  expect(story.layout.template).toBe('split');
  expect(story.scenes.map((s) => s.observations)).toEqual(
    expected.scenes.map((s) => s.observations),
  );
  story.scales[0]!.unitLabel = 'kg';
  expect(
    critiqueProject(project, story)
      .filter((d) => d.code === 'SCALE_INCONSISTENT')
      .map((d) => d.ids.sceneId),
  ).toEqual(['swipe', 'synced', 'slope']);
});

it('identifies the second layer when a single source is relabelled as two periods', async () => {
  const p = await load();
  delete p.project.resources.data[0]!.observationLabel;
  p.narrative.scenes[0]!.layers[1]!.dataSourceId = 'potomac-2024';
  p.design.sharedScales[0]!.members[1]!.sourceId = 'potomac-2024';
  expect(compileProject(p, STAGE1_CAPABILITIES).diagnostics).toMatchObject([
    {
      code: 'REFERENCE_AMBIGUOUS',
      path: ['scenes', 0, 'comparison', 'panels', 1, 'layerId'],
      ids: { sceneId: 'swipe', layerId: 'marks-1', sourceId: 'potomac-2024' },
      remedy: expect.stringMatching(/distinct/),
    },
  ]);
});

it('reports a blank unit at the declaration before assembling an invalid candidate', async () => {
  const p = await load();
  for (const source of p.project.resources.data.slice(0, 2)) source.attributes[1]!.unit = ' ';
  expect(compileProject(p, STAGE1_CAPABILITIES).diagnostics).toContainEqual(
    expect.objectContaining({
      code: 'MEASUREMENT_REQUIRED',
      path: ['resources', 'data', 'potomac-2024', 'attributes', 1, 'unit'],
      remedy: expect.stringMatching(/unit/),
    }),
  );
});

it('rejects broken snapshot references and conflicting observations across scenes, independent of row order', () => {
  const story = structuredClone(expected);
  const first = story.scenes[0]!.observations!.series[0]!;
  first.points.reverse();
  expect(parseCompiled(story).ok).toBe(true);
  first.points[0]!.value += 1;
  story.input.resources.shift();
  expect(parseCompiled(story).diagnostics.map((d) => d.path)).toEqual(
    expect.arrayContaining([
      ['scenes', 0, 'observations', 'series', 0, 'sourceId'],
      ['scenes', 1, 'observations', 'series', 0, 'points', 2],
    ]),
  );
});

it('requires a single projection for anchored annotations', () => {
  const story = structuredClone(expected);
  const callout = {
    id: 'place',
    text: 'Station',
    anchor: [-77, 39] as [number, number],
    priority: 0,
    targets: [],
  };
  story.scenes[0]!.callouts.push(callout);
  expect(parseCompiled(story).ok).toBe(true);
  story.scenes[1]!.callouts.push(callout);
  expect(parseCompiled(story).diagnostics).toContainEqual(
    expect.objectContaining({ path: ['scenes', 1, 'comparison'] }),
  );
});
