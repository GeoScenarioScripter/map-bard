import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { compileProject, critiqueProject, loadProjectV2 } from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { renderCompiled } from '@mapbard/renderer';

// Measured on c808c07. Track findings by scene so an unrelated warning can't
// silently replace one of the known phone card warnings.
const baseline = [
  ['examples/projects/potomac', ['inspect-gauges']],
  ['examples/projects/potomac-night', ['inspect-gauges']],
  ['examples/projects/allegheny-front', []],
  ['examples/projects/migration-flows', []],
  ['fixtures/visual/gallery-maplibre', []],
  ['fixtures/visual/gallery-deck', []],
  ['fixtures/visual/gallery-three', []],
  ['fixtures/visual/gallery-comparison', ['swipe', 'synced']],
  ['fixtures/visual/gallery-chapter', ['chart']],
];

function unwrap(result) {
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  return result.value;
}

it.each(baseline)(
  '%s keeps its V2 diagnostics and omits the evidence tier',
  async (path, scenes) => {
    const loaded = await loadProjectV2(resolve(path));
    const project = unwrap(loaded);
    const result = compileProject(project, STAGE1_CAPABILITIES);
    const compiled = unwrap(result);
    expect(compiled.compiledVersion).toBe('0.7.0');
    expect(compiled.contractVersions.project).toBe('0.2.0');
    expect(Object.keys(compiled.evidenceCatalog ?? {})).toEqual([]);
    expect(compiled.evidenceSpans ?? []).toEqual([]);
    const diagnostics = [
      ...loaded.diagnostics,
      ...result.diagnostics,
      ...critiqueProject(project, compiled),
    ];
    expect(diagnostics.map((d) => [d.code, d.severity, d.ids.sceneId])).toEqual(
      scenes.map((id) => ['TEXT_OVERFLOW_LIKELY', 'warning', id]),
    );
    const bundle = unwrap(
      renderCompiled(compiled, {
        currentInput: project.input,
        dataBytes: project.dataBytes,
        assets: project.resolvedAssets,
        modelBytes: project.models?.map(({ resource, bytes }) => ({ id: resource.id, bytes })),
      }),
    );
    expect(bundle.features ?? []).not.toContain('evidence');
    expect(bundle.files['index.html']).not.toMatch(
      /vendor\/(tier-evidence\.js|style-evidence\.css)/,
    );
  },
);
