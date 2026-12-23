import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// The atlas and night Potomac examples tell one story from the same files.
const atlas = resolve('examples/projects/potomac');
const night = resolve('examples/projects/potomac-night');

const json = async (root, file) => JSON.parse(await readFile(join(root, file), 'utf8'));

describe('Potomac variants', () => {
  it('share the story and every resource byte for byte', async () => {
    expect(await readFile(join(atlas, 'story.json'))).toEqual(
      await readFile(join(night, 'story.json')),
    );
    const hashes = async (root) => (await json(root, 'mapbard.lock.json')).inputs.resources;
    const shared = await hashes(atlas);
    expect(shared.length).toBeGreaterThan(0);
    expect(await hashes(night)).toEqual(shared);
  });

  it('differ only in theme and basemap style', async () => {
    const atlasManifest = await json(atlas, 'mapbard.json');
    const nightManifest = await json(night, 'mapbard.json');
    expect([atlasManifest.theme.preset, nightManifest.theme.preset]).toEqual(['atlas', 'night']);
    expect(nightManifest).toEqual({
      ...atlasManifest,
      theme: nightManifest.theme,
      basemap: { ...atlasManifest.basemap, style: nightManifest.basemap.style },
    });
  });

  // V2 acceptance (docs/m2-visual.md, O): 2024 columns, 2025 change columns that morph from
  // them beside 2024 ghosts, one height scale, and the size form where the view is top-down.
  it('draw the gauges as columns and change symbols on one height scale', async () => {
    for (const root of [atlas, night]) {
      const story = await json(root, 'story.json');
      const gauges = Object.fromEntries(
        story.scenes.map((scene) => [
          scene.id,
          scene.layers.find((layer) => layer.id === 'gauges'),
        ]),
      );
      expect(gauges['context-2024']).toMatchObject({
        technique: 'column',
        sourceId: 'potomac-2024',
        encode: { visualVariable: 'height' },
      });
      expect(gauges['compare-2025']).toMatchObject({
        technique: 'change',
        sourceId: 'potomac-2025',
        encode: { visualVariable: 'height' },
        compare: { sourceId: 'potomac-2024', labels: true },
        transition: { from: { sceneId: 'context-2024' } },
      });
      expect(gauges.limits).toMatchObject({ technique: 'column', sourceId: 'potomac-2025' });
      expect(gauges.scope).toMatchObject({
        technique: 'change',
        encode: { visualVariable: 'size' },
        compare: { sourceId: 'potomac-2024' },
      });

      const height = story.sharedScales.find((scale) => scale.visualVariable === 'height');
      const members = height.members.map((member) => `${member.sceneId}/${member.sourceId}`);
      expect(members).toEqual([
        'context-2024/potomac-2024',
        'compare-2025/potomac-2025',
        'limits/potomac-2025',
      ]);
      // Every scene that draws heights pitches its camera at rest.
      for (const scene of story.scenes)
        if (scene.layers.some((layer) => layer.encode?.visualVariable === 'height'))
          expect(scene.camera.pitch).toBeGreaterThan(0);
      // The 2024 columns rise downstream, one after another.
      const grow = story.scenes[0].motion.layers.find((track) => track.property === 'grow');
      expect(grow).toMatchObject({ layerId: 'gauges', stagger: { delayMs: expect.any(Number) } });
    }
  });
});
