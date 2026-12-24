import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import {
  compileProject,
  critiqueProject,
  explainClaim,
  loadProjectAny,
  refreshProjectLockV3,
} from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { renderCompiled } from '@mapbard/renderer';

function unwrap(result) {
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  return result.value;
}

it('carries one verified station change through four reader surfaces and the offline script', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mapbard-evidence-'));
  try {
    const fixture = resolve('fixtures/v4-foundation');
    const json = async (name) => JSON.parse(await readFile(join(fixture, name), 'utf8'));
    const manifest = await json('mapbard.json');
    const story = await json('story.json');
    await cp(join(fixture, 'data'), join(root, 'data'), { recursive: true });
    manifest.formatVersion = story.formatVersion = '0.3.0';
    // Exercise a legal but special object key and an untrusted source label.
    const id = '__proto__';
    const label = 'USGS </script><script>window.injection = true</script>';
    manifest.resources.data[0].attribution.label = label;
    story.calculations = [
      {
        id,
        op: 'change',
        featureId: 'USGS-01638500',
        attribute: 'daily_mean_discharge',
        beforeSourceId: 'potomac-2024',
        afterSourceId: 'potomac-2025',
      },
    ];
    const binding = '{{bind:' + id + '|precision=0}}';
    const scene = story.scenes[0];
    scene.title = '📍 Point of Rocks ' + binding;
    scene.narration = 'The daily mean changed by ' + binding + '.';
    scene.annotations = [
      { id: 'note', text: binding, at: scene.camera.center, target: { kind: 'free' } },
    ];
    story.sharedScales[0].title = 'Change ' + binding;
    await writeFile(join(root, 'mapbard.json'), JSON.stringify(manifest));
    await writeFile(join(root, 'story.json'), JSON.stringify(story));
    const lock = unwrap(await refreshProjectLockV3(root));
    const project = unwrap(await loadProjectAny(root));
    const trace = unwrap(explainClaim(project, id));
    expect(trace).toEqual(lock.calculations[id]);
    expect(trace.value).toBe(-21580);
    const compiled = unwrap(compileProject(project, STAGE1_CAPABILITIES, { offline: true }));
    expect(compiled.requiredNetwork).toEqual([]);
    expect(critiqueProject(project, compiled).filter((d) => d.severity === 'error')).toEqual([]);
    const bundle = unwrap(
      renderCompiled(compiled, {
        currentInput: project.input,
        dataBytes: project.dataBytes,
        assets: project.resolvedAssets,
      }),
    );
    expect(bundle.features).toEqual(['compare', 'charts', 'evidence']);
    const script = bundle.files['compiled-data.js'];
    expect(script).not.toContain('</script>');
    const window = {};
    runInNewContext(script, { window }, { timeout: 1000 });
    expect(window.injection).toBeUndefined();
    const published = window.MAPBARD_COMPILED.story;
    expect(Object.keys(published.evidenceCatalog)).toEqual([id]);
    expect(published.evidenceCatalog[id]).toEqual({
      ...trace,
      unit: 'ft³/s',
      inputs: trace.inputs.map((input) => ({ ...input, unit: 'ft³/s' })),
    });
    const first = published.scenes[0];
    const text = {
      title: first.title,
      narration: first.narration,
      annotation: first.annotations[0].text,
      legend: published.scales.find((s) => s.id === 'discharge').title,
    };
    expect(published.evidenceSpans.map((s) => s.surface).sort()).toEqual(Object.keys(text).sort());
    for (const span of published.evidenceSpans) {
      expect(span.calculationId).toBe(id);
      expect(text[span.surface].slice(span.start, span.end)).toMatch(/^[−-]21,580\s*ft³\/s$/);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
