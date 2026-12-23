import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import {
  compileProject,
  critiqueProject,
  explainClaim,
  loadProjectV3,
  refreshProjectLockV3,
} from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';

const atlas = resolve('examples/projects/potomac-evidence');
const night = resolve('examples/projects/potomac-night-evidence');
const gallery = resolve('fixtures/visual/gallery-evidence');
const change = 'point-of-rocks-change';
const later = 'data/potomac-2025-10-01.geojson';
const rank = 'nevada-rank';

function unwrap(result) {
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  return result.value;
}

async function build(root) {
  const project = unwrap(await loadProjectV3(root));
  const compiled = unwrap(compileProject(project, STAGE1_CAPABILITIES, { offline: true }));
  expect(compiled.requiredNetwork).toEqual([]);
  return { project, compiled };
}

// Keep all hypothetical revisions in disposable copies. Never copy generated sites or goldens.
let scratch;
afterEach(async () => {
  if (scratch) await rm(scratch, { recursive: true, force: true });
  scratch = undefined;
});

async function copyProject(source) {
  scratch = await mkdtemp(join(tmpdir(), 'mb-revision-'));
  const files = ['mapbard.json', 'story.json', 'mapbard.lock.json', 'data'];
  if (source === atlas) files.push('media');
  for (const file of files) await cp(join(source, file), join(scratch, file), { recursive: true });
  return scratch;
}

async function revise(root, file, edit) {
  const path = join(root, file);
  const json = JSON.parse(await readFile(path, 'utf8'));
  edit(json);
  await writeFile(path, JSON.stringify(json) + '\n');
}

async function stale(root, calculationId) {
  const result = await loadProjectV3(root);
  expect(result.ok).toBe(false);
  expect(result.diagnostics).toContainEqual(
    expect.objectContaining({
      code: 'COMPUTATION_STALE',
      severity: 'error',
      ids: { calculationId },
      path: ['mapbard.lock.json', 'calculations', calculationId],
    }),
  );
}

async function refresh(root) {
  const story = join(root, 'story.json');
  const original = await readFile(story, 'utf8');
  const lock = unwrap(await refreshProjectLockV3(root));
  expect(await readFile(story, 'utf8')).toBe(original);
  const { project, compiled } = await build(root);
  return {
    compiled,
    claim(id) {
      const result = unwrap(explainClaim(project, id));
      expect(result).toEqual(lock.calculations[id]);
      return result;
    },
  };
}

it('keeps both themes on the same observations, station IDs, and resolved copy', async () => {
  const day = (await build(atlas)).compiled;
  const dark = (await build(night)).compiled;
  expect(dark.input.resources).toEqual(day.input.resources);
  expect(dark.input.narrativeSha256).toBe(day.input.narrativeSha256);
  expect(dark.input.designSha256).toBe(day.input.designSha256);
  expect(dark.evidenceCatalog).toEqual(day.evidenceCatalog);
  expect(dark.evidenceSpans).toEqual(day.evidenceSpans);
  expect(day.evidenceCatalog[change]).toMatchObject({
    before: 23600,
    after: 2020,
    value: -21580,
    unit: 'ft³/s',
    inputs: [
      { featureId: 'USGS-01638500', sourceId: 'potomac-2024' },
      { featureId: 'USGS-01638500', sourceId: 'potomac-2025' },
    ],
  });
  expect(day.scenes.find((s) => s.id === 'compare-2025').narration).toContain(
    '−21,580 ft³/s, or −91.4%',
  );
});

it('rebinds a revised reading by station ID despite reordered rows', async () => {
  const root = await copyProject(atlas);
  const prior = (await build(root)).compiled.evidenceCatalog;
  await revise(root, later, ({ features }) => {
    const row = features.find((f) => f.id === 'USGS-01638500');
    row.properties.daily_mean_discharge += 340;
    row.properties.reported_value = String(row.properties.daily_mean_discharge);
    features.unshift(features.pop());
  });
  await stale(root, change);
  const { compiled, claim } = await refresh(root);
  const updated = claim(change);
  expect(updated).toMatchObject({ before: 23600, after: 2360, value: -21240 });
  expect(updated.inputs[1].sha256).not.toBe(prior[change].inputs[1].sha256);
  expect(updated.specSha256).not.toBe(prior[change].specSha256);
  expect(compiled.evidenceCatalog['point-of-rocks-2024']).toEqual(prior['point-of-rocks-2024']);
  const narration = compiled.scenes.find((s) => s.id === 'compare-2025').narration;
  expect(narration).toContain('2,360 ft³/s');
  expect(narration).toContain('−21,240 ft³/s, or −90.0%');
  expect(narration).not.toContain('−21,580');
});

it('rejects incompatible units and preserves the previous lock on failed refresh', async () => {
  const root = await copyProject(atlas);
  const path = join(root, 'mapbard.lock.json');
  const original = await readFile(path, 'utf8');
  await revise(root, 'mapbard.json', ({ resources }) => {
    const source = resources.data.find((s) => s.id === 'potomac-2025');
    source.attributes.find((a) => a.name === 'daily_mean_discharge').unit = 'm^3/s';
  });
  await stale(root, change);
  const result = await refreshProjectLockV3(root);
  expect(result.ok).toBe(false);
  expect(result.diagnostics.map((d) => d.code)).toContain('MEASUREMENT_INCOMPATIBLE');
  expect(await readFile(path, 'utf8')).toBe(original);
});

it.each(['source', 'station'])(
  'updates the %s qualification even when the number is unchanged',
  async (kind) => {
    const root = await copyProject(atlas);
    const prior = (await build(root)).compiled.evidenceCatalog[change];
    const note = 'Test revision to the ' + kind + ' qualification.';
    if (kind === 'source') {
      await revise(root, 'mapbard.json', ({ resources }) => {
        resources.data.find((s) => s.id === 'potomac-2025').attribution.qualification = note;
      });
    } else {
      await revise(root, later, ({ features }) => {
        features.find((f) => f.id === 'USGS-01638500').properties.source_qualification = note;
      });
    }
    await stale(root, change);
    const { compiled, claim } = await refresh(root);
    expect(claim(change).specSha256).not.toBe(prior.specSha256);
    expect(compiled.evidenceCatalog[change].value).toBe(prior.value);
    expect(compiled.evidenceCatalog[change].qualifications).toContain(note);
    if (kind === 'source')
      expect(compiled.evidenceCatalog[change].inputs[1].sha256).toBe(prior.inputs[1].sha256);
    else expect(compiled.evidenceCatalog[change].inputs[1].qualification).toBe(note);
  },
);

it('refreshes a margin on both reader surfaces and the possible rank range', async () => {
  const root = await copyProject(gallery);
  const { project, compiled: original } = await build(root);
  expect(new Set(original.evidenceSpans.map((s) => s.surface))).toEqual(
    new Set(['title', 'narration', 'annotation', 'legend']),
  );
  expect(original.evidenceCatalog[rank]).toMatchObject({
    rank: 2,
    count: 7,
    moe: 6970,
    ambiguousRankRange: [2, 4],
  });
  expect(critiqueProject(project, original).map((d) => d.code)).toEqual([
    'RANK_UNCERTAINTY_OVERLAP',
  ]);
  await revise(root, 'data/acs-2024-top-state-flows.geojson', ({ features }) => {
    features.find((f) => f.id === 'california-to-nevada').properties.movers_moe = 13000;
  });
  await stale(root, rank);
  const { compiled, claim } = await refresh(root);
  expect(claim(rank)).toMatchObject({ rank: 2, count: 7, moe: 13000, ambiguousRankRange: [2, 5] });
  expect(compiled.evidenceCatalog[rank].ambiguousRankRange).toEqual([2, 5]);
  const scene = compiled.scenes.find((s) => s.id === rank);
  expect(scene.narration).toContain('±13,000');
  expect(scene.annotations[0].text).toContain('±13,000');
});
