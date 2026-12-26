import { resolve } from 'node:path';
import { TextDecoder } from 'node:util';
import { expect, it } from 'vitest';
import { compileProject, critiqueProject, loadProjectAny } from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { renderCompiled } from '@mapbard/renderer';
import { cover } from '../examples/atlas/covers.mjs';
import { editions } from '../examples/atlas/editions.mjs';
import { indexPage } from '../examples/atlas/index.mjs';

// Independent checks against the source tables. A regenerated lock alone
// cannot detect an accidental unit conversion or reversal of the two years.
const claims = {
  beryl: ['top', 'value', 145, 'kt'],
  totality: ['long', 'value', 2 * 60 + 18.2, 's'],
  'coral-sea': ['loss', 'change', 26.9 - 39.1, '%'],
  'forest-front': ['sum1', 'aggregate', 5796, 'km²'],
  'sun-share': ['HUN', 'value', (10.98 / 40.24) * 100, '%'],
  mandalay: ['week', 'aggregate', 39, null],
  'red-sea': ['diff-gate', 'change', 4.1 - 9.3, 'million b/d'],
  connected: ['rise', 'change', 63.9 - 15.2, '%'],
  'grain-corridor': ['TUR', 'value', 19, '%'],
  'container-coast': ['fall', 'change', (14401 - 21040) * 1000, 'TEU'],
};

function unwrap(result) {
  expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  return result.value;
}

it('links every atlas project and its local cover from the gallery', () => {
  const ids = editions.map(({ id }) => id);
  expect(ids.sort()).toEqual(Object.keys(claims).sort());
  const page = indexPage(editions.map((edition) => ({ ...edition, title: edition.id })));
  for (const id of ids) {
    expect(page).toContain(`href="${id}/index.html"`);
    expect(page).toContain(`src="${id}.svg"`);
  }
});

it.each(editions)(
  '$id publishes offline with traceable evidence in each scene',
  async (edition) => {
    const { id } = edition;
    const project = unwrap(await loadProjectAny(resolve('examples/projects', id)));
    const story = unwrap(compileProject(project, STAGE1_CAPABILITIES, { offline: true }));
    expect(story.id).toBe(id);
    expect(story.requiredNetwork).toEqual([]);
    expect(critiqueProject(project, story).filter((d) => d.severity === 'error')).toEqual([]);
    const bundle = unwrap(
      renderCompiled(story, {
        currentInput: project.input,
        dataBytes: project.dataBytes,
        assets: project.resolvedAssets,
      }),
    );
    expect(bundle.features).toContain('evidence');
    expect(bundle.files['index.html']).not.toContain('{{bind:');

    const sources = Object.fromEntries(
      project.dataBytes.map(({ id, bytes }) => [
        id,
        JSON.parse(new TextDecoder().decode(bytes)).features,
      ]),
    );
    expect(cover(edition, sources)).not.toMatch(/NaN|Infinity|undefined/);
    const [claim, op, expected, unit] = claims[id];
    const result = story.evidenceCatalog[claim];
    expect(result).toMatchObject({ op, unit });
    expect(result.value).toBeCloseTo(expected, 8);
    for (const scene of story.scenes) {
      expect(
        story.evidenceSpans.some((span) => span.sceneId === scene.id),
        scene.id,
      ).toBe(true);
    }
    for (const { inputs } of Object.values(story.evidenceCatalog)) {
      for (const input of inputs) {
        const source = project.project.resources.data.find((s) => s.id === input.sourceId);
        expect(input.sha256).toBe(source.sha256);
        expect(input.url).toMatch(/^https:\/\//);
        expect(input.qualification).toBeTruthy();
        const row = sources[input.sourceId].find((f) => f.id === input.featureId);
        expect(row).toBeDefined();
        // Counts trace whole rows. Measurements also carry the source value.
        if (input.attribute) expect(input.value).toBe(row.properties[input.attribute]);
      }
    }
  },
);
