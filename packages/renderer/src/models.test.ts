import { createHash } from 'node:crypto';
import { readFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import {
  parseCompiled,
  type Compiled,
  type LoadedModel,
  type PublicationInputs,
  type Result,
} from '@mapbard/schema';
import { loadProjectV2, compileProject } from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { buildFixture } from '../../../fixtures/v3-foundation/builder.mjs';
import { renderCompiled, writeCompiledBundle } from './index.js';

// Simulate an incomplete installation without modifying a real dist directory.
const installation = vi.hoisted(() => ({ missing: false }));
vi.mock('node:module', async (importOriginal) => {
  const api = await importOriginal<typeof import('node:module')>();
  return {
    ...api,
    createRequire: (path: string) => {
      const real = api.createRequire(path);
      const resolve = real.resolve;
      real.resolve = Object.assign(
        (spec: string) => {
          if (installation.missing && spec.endsWith('/tier-three.js')) throw Error('Not installed');
          return resolve(spec);
        },
        { paths: resolve.paths },
      );
      return real;
    },
  };
});

function ok<T>(result: Result<T>) {
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const root = resolve('../../fixtures/v3-foundation');
async function fixture(kind = 'models', deckFirst = false) {
  const loaded = ok(await loadProjectV2(join(root, 'project')));
  const base = ok(compileProject(loaded, STAGE1_CAPABILITIES));
  const row: LoadedModel = {
    ...JSON.parse(readFileSync(join(root, 'panel.json'), 'utf8')),
    bytes: readFileSync(join(root, 'panel.glb')),
  };
  const panel = { id: row.resource.id, bytes: row.bytes };
  if (kind !== 'particles') {
    base.input.resources.push({ id: panel.id, sha256: row.sha256 });
    base.input.resources.sort((a, b) => a.id.localeCompare(b.id));
  }
  const story: Compiled = buildFixture(base, { kind, model: row, deckFirst });
  const inputs: PublicationInputs = {
    currentInput: story.input,
    dataBytes: loaded.dataBytes,
    assets: [],
    ...(story.models ? { modelBytes: [panel] } : {}),
  };
  return { base, inputs, story, panel };
}
describe('V3 publication', () => {
  it('omits unused assets and emits the three script alone for particles', async () => {
    const { base, inputs, story } = await fixture('particles');
    ok(parseCompiled(story));
    const page = ok(renderCompiled(story, inputs));
    expect(page.tiers).toEqual(['three']);
    expect(page.modelIds).toBeUndefined();
    expect(page.files['compiled-models.js']).toBeUndefined();
    expect(page.files['index.html']).not.toContain('compiled-models');
    const { panel } = await fixture();
    base.input.resources.push({
      id: panel.id,
      sha256: 'sha256:' + createHash('sha256').update(panel.bytes).digest('hex'),
    });
    const plain = ok(renderCompiled(base, { ...inputs, currentInput: base.input }));
    expect(plain.tiers).toEqual([]);
    expect(plain.files['index.html']).not.toContain('Synthetic textured triangle');
  });
  it.each([true, false])(
    'loads both scripts in consistent order with deck first %s',
    async (deckFirst) => {
      const { inputs, story, panel } = await fixture('mixed', deckFirst);
      ok(parseCompiled(story));
      const result = ok(renderCompiled(story, inputs));
      expect(result.tiers).toEqual(['deck', 'three']);
      expect(result.modelIds).toEqual(['panel']);
      const scripts = [...result.files['index.html']!.matchAll(/<script src="([^"]+)"/g)].map(
        (m) => m[1],
      );
      expect(scripts).toEqual([
        'vendor/maplibre-gl.js',
        'vendor/maplibre-gl-worker.js',
        'compiled-data.js',
        'compiled-models.js',
        'player.js',
        'vendor/tier-deck.js',
        'vendor/tier-three.js',
        'compiled-app.js',
      ]);
      expect(result.files['compiled-models.js']).toContain(
        Buffer.from(panel.bytes).toString('base64'),
      );
      expect(JSON.stringify(result.files)).not.toContain('panel.glb');
      expect(result.requiredNetwork).toEqual([]);
      const packed = Buffer.concat([Buffer.from([12]), panel.bytes, Buffer.from([45])]);
      expect(
        ok(
          renderCompiled(story, {
            ...inputs,
            modelBytes: [{ id: panel.id, bytes: packed.subarray(1, -1) }],
          }),
        ),
      ).toEqual(result);
    },
  );
  it('serializes distinct IDs sharing a digest in stable order and escapes author credits', async () => {
    const { inputs, story, panel } = await fixture();
    const id = 'constructor';
    const row = structuredClone(story.models![0]!);
    row.id = id;
    row.attribution = {
      label: 'A </script> "B"\u2028',
      qualification: '<svg>',
      url: 'https://example.org/?a=1&b=2',
      license: 'CC0-1.0',
    };
    story.models!.unshift(row);
    story.input.resources.unshift({ id, sha256: row.sha256 });
    story.scenes[0]!.layers[1]!.model!.assetId = id;
    const modelBytes = [panel, { ...panel, id }];
    const result = ok(renderCompiled(story, { ...inputs, modelBytes }));
    expect(result.modelIds).toEqual([id, 'panel']);
    expect(result.files['index.html']).toContain('&lt;/script&gt; &quot;B&quot;');
    expect(result.files['index.html']).toContain('&lt;svg&gt;');
    expect(result.files['index.html']).toContain('a=1&amp;b=2');
    expect(result.files['compiled-data.js']).not.toMatch(/<\/script>|\u2028/);
    expect(ok(renderCompiled(story, { ...inputs, modelBytes: modelBytes.reverse() }))).toEqual(
      result,
    );
  });
  it('rejects incorrect membership, stale slices and unsupported licences', async () => {
    const { inputs, story, panel } = await fixture();
    for (const modelBytes of [
      [],
      [panel, panel],
      [panel, { ...panel, id: 'extra' }],
      [{ ...panel, bytes: panel.bytes.subarray(1) }],
      [{ ...panel, bytes: new Uint8Array(panel.bytes.length) }],
    ]) {
      const result = renderCompiled(story, { ...inputs, modelBytes });
      expect(result.ok).toBe(false);
      expect(result.diagnostics[0]).toMatchObject({
        code: 'INPUT_STALE',
        ids: { assetId: modelBytes.some((m) => m.id === 'extra') ? 'extra' : 'panel' },
      });
    }
    story.models![0]!.attribution.license = 'Unapproved';
    expect(renderCompiled(story, inputs).diagnostics[0]).toMatchObject({
      code: 'CAPABILITY_UNSUPPORTED',
      ids: { assetId: 'panel' },
    });
  });
  it('requires selected source IDs to be filtered points with valid lengths in source order', async () => {
    const { inputs, story } = await fixture();
    const layer = story.scenes[0]!.layers[1]!;
    const model = layer.model!;
    model.featureIds = ['east', 'west'];
    expect(renderCompiled(story, inputs).ok).toBe(false);
    model.featureIds = ['west'];
    layer.filter = { attribute: 'height', op: '>', value: 1 };
    expect(renderCompiled(story, inputs).ok).toBe(false);
    delete layer.filter;
    model.parts = [{ attribute: 'width', nodeIndex: 0, name: 'panel', dimension: 'height' }];
    expect(renderCompiled(story, inputs).ok).toBe(false);
    model.parts[0]!.attribute = 'height';
    expect(renderCompiled(story, inputs).ok).toBe(true);
    for (const scene of story.scenes)
      for (const l of scene.layers)
        if (l.model) {
          l.model.featureIdProperty = 'height';
          l.model.featureIds = [l.model.featureIds[0] === 'west' ? '1' : '2'];
        }
    expect(renderCompiled(story, inputs).ok).toBe(true);
    model.featureIdProperty = 'constructor';
    expect(renderCompiled(story, inputs).ok).toBe(false);
    model.featureIdProperty = 'height';
    const data = inputs.dataBytes.find((row) => row.id === 'points')!;
    const obj = JSON.parse(Buffer.from(data.bytes).toString());
    const update = () => {
      data.bytes = Buffer.from(JSON.stringify(obj));
      story.input.resources.find((r) => r.id === 'points')!.sha256 =
        'sha256:' + createHash('sha256').update(data.bytes).digest('hex');
      expect(renderCompiled(story, inputs).diagnostics[0]?.code).toBe('VALUE_INVALID');
    };
    obj.features[1].properties.height = '1';
    update();
    obj.features[1].properties.height = 2;
    obj.features[0].geometry.type = 'LineString';
    update();
  });
  it('preflights payloads, IDs, tier order and collisions before writing', async () => {
    const { story, inputs } = await fixture();
    const result = ok(renderCompiled(story, inputs));
    const temp = mkdtempSync(join(tmpdir(), 'three-writer-'));
    const output = join(temp, 'site');
    try {
      for (const invalid of [
        { modelIds: ['missing'] },
        { tiers: ['three', 'three'] },
        { tiers: [] },
        { files: { ...result.files, other: 'x' } },
        { files: { ...result.files, 'compiled-models.js': undefined } },
      ]) {
        expect(
          (await writeCompiledBundle({ ...result, ...invalid } as typeof result, output)).ok,
        ).toBe(false);
        expect(existsSync(output)).toBe(false);
      }
      const collision = await writeCompiledBundle(
        {
          ...result,
          mediaCopies: [
            {
              id: 'panel',
              projectRoot: root,
              sourcePath: join(root, 'panel.glb'),
              bundlePath: 'COMPILED-models.js',
              sha256: story.models![0]!.sha256,
            },
          ],
        },
        output,
      );
      expect(collision.diagnostics.map((d) => d.code)).toContain('ASSET_COLLISION');
      expect(existsSync(output)).toBe(false);
      installation.missing = true;
      try {
        const missing = await writeCompiledBundle(result, output);
        expect(missing.diagnostics).toContainEqual(
          expect.objectContaining({
            code: 'RESOURCE_MISSING',
            message: expect.stringContaining('tier-three.js'),
          }),
        );
        expect(existsSync(output)).toBe(false);
      } finally {
        installation.missing = false;
      }
      const { written } = ok(await writeCompiledBundle(result, output));
      expect(written).toContain('compiled-models.js');
      for (const path of written) expect(existsSync(join(output, path))).toBe(true);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
});
