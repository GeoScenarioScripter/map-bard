import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Compiled, PublicationInputs } from '@mapbard/schema';
import { resolveLayout } from '@mapbard/knowledge';
import { bundledFonts, compiledPage, renderCompiled, themeCss } from './compiled.js';
import { writeCompiledBundle } from './write-compiled.js';

const fixture = JSON.parse(
  readFileSync(
    new URL('../../core/src/compile/fixtures/compiled.g1-r1.json', import.meta.url),
    'utf8',
  ),
) as Compiled;
const dataBytes = ['period-a', 'period-b'].map((id) => ({
  id,
  bytes: readFileSync(new URL(`../../../fixtures/two-period/data/${id}.geojson`, import.meta.url)),
}));
const publication = (): PublicationInputs => ({
  currentInput: structuredClone(fixture.input),
  dataBytes,
  assets: [],
});
const digest = (bytes: Uint8Array) => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
const codes = (result: { diagnostics: { code: string }[] }) =>
  result.diagnostics.map((item) => item.code);

it('omits only the byline for blinded evaluation and validates the option', () => {
  const regular = renderCompiled(fixture, publication());
  const blind = renderCompiled(fixture, publication(), { blindEvaluation: true });
  if (!regular.ok || !blind.ok) throw Error('render failed');
  const html = regular.value.files['index.html'] as string;
  expect(html).toContain('Made with MapBard.');
  expect(blind.value.files['index.html']).toBe(html.replace('<p>Made with MapBard.</p>', ''));
  expect(
    codes(renderCompiled(fixture, publication(), { blindEvaluation: 'yes' as unknown as boolean })),
  ).toContain('VALUE_INVALID');
});

describe('generated theme stylesheet', () => {
  it('writes every token as a CSS variable and only bundled families as font faces', () => {
    const css = themeCss(fixture);
    expect(css).toContain('--mb-accent:#0b3d91');
    expect(css).toContain("--mb-display:'Source Serif 4', Georgia, 'Times New Roman', serif");
    expect(css).toContain('--mb-text-base:17px');
    expect(css).toContain('--mb-text-h2:26.56px');
    expect(css).toContain('color-scheme:light');
    expect(css.match(/@font-face/g)).toHaveLength(2);
    // Layout numbers come from the compiled frames, desktop first, then the phone override.
    expect(css).toContain('--mb-card-width:440px;--mb-gutter:24px;--mb-reserve:440px}');
    expect(css).toContain(
      '@media (max-width: 640px){:root{--mb-card-width:640px;--mb-gutter:12px;--mb-reserve:42vh}}',
    );
    const page = renderCompiled(fixture, publication());
    if (!page.ok) throw new Error(JSON.stringify(page.diagnostics));
    expect(page.value.files['index.html']).toContain('data-mb-layout="sidecar"');
    expect(page.value.files['index.html']).toMatch(
      /<div id="mb-rail" class="mb-rail"><aside id="legends"[^]*<aside id="controls"[^]*<aside id="media"/,
    );
    expect(page.value.files['compiled-app.js']).toContain('api.cameraPadding(payload.story.layout');
    const night = structuredClone(fixture);
    night.theme = {
      ...night.theme,
      preset: 'night',
      colors: { ...night.theme.colors, page: '#0e1420' },
      fonts: {
        display: { family: 'Georgia', fallback: 'serif', bundled: false },
        body: { family: 'Inter', fallback: 'sans-serif', bundled: true },
      },
    };
    expect(bundledFonts(night)).toEqual(['Inter']);
    expect(themeCss(night)).toContain('color-scheme:dark');
    expect(themeCss(night).match(/@font-face/g)).toHaveLength(1);
    const rendered = renderCompiled(night, publication());
    if (!rendered.ok) throw new Error(JSON.stringify(rendered.diagnostics));
    expect(rendered.value.fonts).toEqual(['Inter']);
    expect(rendered.value.files['index.html']).toContain('data-mb-theme="night"');
  });

  it('refuses to write a font the renderer does not bundle', async () => {
    const rendered = renderCompiled(fixture, publication());
    if (!rendered.ok) throw new Error(JSON.stringify(rendered.diagnostics));
    const root = await mkdtemp(join(tmpdir(), 'mapbard-font-'));
    try {
      const result = await writeCompiledBundle(
        { ...rendered.value, fonts: ['Comic Sans'] },
        join(root, 'story'),
      );
      expect(codes(result)).toContain('RESOURCE_MISSING');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe('compiled publication', () => {
  it.each([
    { compare: false, charts: false, names: [] },
    { compare: true, charts: false, names: ['compare'] },
    { compare: false, charts: true, names: ['charts'] },
    { compare: true, charts: true, names: ['compare', 'charts'] },
    { compare: true, charts: true, names: ['compare', 'charts', 'evidence'] },
    { compare: false, charts: false, names: ['evidence'] },
  ])(
    'ships only $names for compare=$compare and charts=$charts',
    async ({ compare, charts, names }) => {
      const base = renderCompiled(fixture, publication());
      if (!base.ok) throw Error(JSON.stringify(base.diagnostics));
      // Test the internal page/manifest builder in isolation.
      const story = structuredClone(fixture);
      story.evidenceCatalog = {};
      if (names.includes('evidence')) {
        const { id, sha256 } = fixture.input.resources[0]!;
        story.evidenceCatalog['site'] = {
          op: 'value',
          value: 0,
          unit: null,
          formula: 'Value',
          specSha256: sha256,
          qualifications: [],
          inputs: [{ sourceId: id, sha256, value: 0, unit: null, label: 'One' }],
        };
      }
      story.scenes[0]!.id = '"><script>oops</script>';
      for (const scene of story.scenes) {
        if (compare)
          scene.comparison = {
            mode: 'synced',
            panels: ['a', 'b'].map((id) => ({ id, runtimeLayerId: id })),
          };
        if (charts) scene.chart = { kind: 'bar', rows: [{ featureId: 'a', label: 'A' }] };
      }
      const { html, ...scripts } = compiledPage(story);
      expect(scripts.tiers).toEqual([]);
      expect(scripts.features).toEqual(names.length ? names : undefined);
      expect(html.includes('id="mb-compare"')).toBe(compare);
      expect(html.includes('class="mb-chart"')).toBe(charts);
      if (charts)
        expect(html).toContain('data-chart-scene="&quot;&gt;&lt;script&gt;oops&lt;/script&gt;"');
      expect(html).not.toContain('<script>oops');
      const paths = names.map((name) => 'vendor/tier-' + name + '.js');
      expect(html).toContain(
        ['player.js', ...paths, 'compiled-app.js']
          .map((path) => `<script src="${path}"></script>`)
          .join(''),
      );
      const root = await mkdtemp(join(tmpdir(), 'mapbard-features-'));
      try {
        const out = join(root, 'story');
        const written = await writeCompiledBundle(
          { ...base.value, ...scripts, files: { ...base.value.files, 'index.html': html } },
          out,
        );
        if (!written.ok) throw Error(JSON.stringify(written.diagnostics));
        expect(written.value.written.filter((path) => path.includes('tier-'))).toEqual(paths);
        for (const name of ['compare', 'charts', 'evidence']) {
          const path = 'vendor/style-' + name + '.css';
          expect(written.value.written.includes(path)).toBe(names.some((n) => n === name));
          expect(html.includes(path)).toBe(names.some((n) => n === name));
        }
        const sandbox = {};
        new Script(await readFile(join(out, 'player.js'), 'utf8')).runInNewContext(sandbox);
        for (const path of paths) {
          const script = new Script(await readFile(join(out, path), 'utf8'));
          expect(() => script.runInNewContext({})).toThrow(/Load player.js before/);
          script.runInNewContext(sandbox);
          expect(() => script.runInNewContext(sandbox)).toThrow(/already registered/);
        }
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    },
  );

  it('wires the actual compiled fixture and full data into a direct-file page', async () => {
    const result = renderCompiled(fixture, publication());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.files['index.html']).toContain('data-scene-id="a"');
    expect(result.value.files['index.html']).toContain('player.js');
    expect(result.value.files['index.html']).toContain('mb-legend-host');
    expect(result.value.files['compiled-app.js']).toContain('createMapLibreAdapter');
    expect(result.value.files['compiled-app.js']).not.toMatch(/evidence|reader/i);
    expect(result.value.files['index.html']).not.toContain('evidence');
    expect(result.value.files['compiled-app.js']).toContain('map.scrollZoom.disable()');
    expect(result.value.files['compiled-app.js']).toContain(
      'window.MapBardStory = Object.freeze(story)',
    );
    // Seeking is a capture opt-in; readers' pages keep a read-only hook.
    expect(result.value.files['compiled-app.js']).toContain('window.MAPBARD_CAPTURE === true');
    expect(result.value.files['compiled-app.js']).toContain('api.trackScenes({');
    // Scene height follows scrollLength, and loops get a pause control.
    expect(result.value.files['index.html']).toContain(
      `data-scene-id="a" style="--mb-scroll-length: ${fixture.scenes[0]!.motion.scrollLength}"`,
    );
    expect(result.value.files['index.html']).toMatch(/<button id="mb-motion-toggle"[^>]*hidden>/);
    expect(result.value.files['compiled-app.js']).toContain("root.dataset.mbState = 'ready'");
    expect(result.value.files['compiled-data.js']).toContain('"period-a"');
    expect(result.value.files['compiled-data.js']).not.toContain('</script>');
    expect(() => new Script(result.value.files['compiled-data.js']!)).not.toThrow();
    expect(() => new Script(result.value.files['compiled-app.js']!)).not.toThrow();
    const root = await mkdtemp(join(tmpdir(), 'mapbard-publish-'));
    try {
      const out = join(root, 'story');
      const written = await writeCompiledBundle(result.value, out);
      expect(written.ok).toBe(true);
      if (written.ok) expect(written.value.written).toContain('player.js');
      expect((await readFile(join(out, 'player.js'), 'utf8')).length).toBeGreaterThan(1000);
      // Bundled OFL fonts travel with their licences, so offline builds keep typography.
      for (const path of [
        'fonts/inter-latin-wght-normal.woff2',
        'fonts/source-serif-4-latin-wght-normal.woff2',
      ])
        expect((await readFile(join(out, path))).subarray(0, 4).toString('latin1')).toBe('wOF2');
      expect(await readFile(join(out, 'fonts/LICENSE-Inter.txt'), 'utf8')).toContain(
        'SIL Open Font License',
      );
      expect(await readFile(join(out, 'theme.css'), 'utf8')).toContain(
        "src:url('fonts/inter-latin-wght-normal.woff2')",
      );
      expect(await readFile(join(out, 'index.html'), 'utf8')).toContain('Sources');
      expect(codes(await writeCompiledBundle(result.value, out))).toContain('ASSET_COLLISION');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it.each(['0.5.0', '9.0.0'])('rejects compiled version %s before publication', (version) => {
    // @ts-expect-error Simulate receiving a saved document from a different compiler.
    const result = renderCompiled({ ...fixture, compiledVersion: version }, publication());
    expect(result.ok).toBe(false);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({
        severity: 'error',
        code: 'VERSION_UNSUPPORTED',
        artifact: 'compiled',
        path: ['compiledVersion'],
        remedy: expect.stringContaining('mapbard build'),
      }),
    ]);
  });

  it('publishes split from validated compiled input', () => {
    const result = renderCompiled({ ...fixture, layout: resolveLayout('split') }, publication());
    expect(result.ok).toBe(true);
  });

  it('rejects stale authored snapshots and changed data buffers', () => {
    const changed = publication();
    changed.currentInput.designSha256 = digest(new TextEncoder().encode('changed'));
    expect(codes(renderCompiled(fixture, changed))).toContain('INPUT_STALE');
    const staleData = publication();
    staleData.dataBytes = [
      { id: 'period-a', bytes: new TextEncoder().encode('{}') },
      dataBytes[1]!,
    ];
    expect(codes(renderCompiled(fixture, staleData))).toContain('INPUT_STALE');
  });

  it('escapes authored text and declares remote media dependencies', () => {
    const story = structuredClone(fixture);
    story.title = '<img src=x onerror=alert(1)>';
    story.scenes[0]!.narration = '</script>\u2028';
    story.resources.push({
      id: 'clip',
      kind: 'video',
      remoteUrl: 'https://example.org/clip.mp4',
      credit: 'Supplied clip',
    });
    story.scenes[0]!.media.push({ assetId: 'clip', placement: 'figure' });
    story.requiredNetwork = ['https://example.org/clip.mp4'];
    const result = renderCompiled(story, publication());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.files['index.html']).toContain('&lt;img');
    expect(result.value.files['index.html']).not.toContain('<img src=x');
    expect(result.value.files['compiled-data.js']).not.toContain('</script>');
    expect(result.value.requiredNetwork).toEqual(['https://example.org/clip.mp4']);
    story.requiredNetwork = [];
    expect(codes(renderCompiled(story, publication()))).toContain('VALUE_INVALID');
  });

  it('rejects changed media, linked media, and case-insensitive destination collisions before writing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'mapbard-assets-'));
    try {
      const source = join(root, 'photo.png');
      const bytes = new Uint8Array([1, 2, 3]);
      await writeFile(source, bytes);
      const story = structuredClone(fixture);
      story.input.resources.push({ id: 'photo', sha256: digest(bytes) });
      story.resources.push({
        id: 'photo',
        kind: 'image',
        bundlePath: 'media/photo.png',
        credit: 'Creator',
        qualification: 'Illustrative only',
      });
      const inputs: PublicationInputs = {
        currentInput: structuredClone(story.input),
        dataBytes,
        assets: [
          {
            id: 'photo',
            sourcePath: source,
            projectRoot: root,
            bundlePath: 'media/photo.png',
            sha256: digest(bytes),
          },
        ],
      };
      const rendered = renderCompiled(story, inputs);
      expect(rendered.ok).toBe(true);
      if (!rendered.ok) return;
      expect(rendered.value.files['index.html']).toContain('Illustrative only');
      await writeFile(source, new Uint8Array([9]));
      expect(codes(await writeCompiledBundle(rendered.value, join(root, 'stale')))).toContain(
        'RESOURCE_HASH_MISMATCH',
      );
      await writeFile(source, bytes);
      const linked = join(root, 'linked.png');
      try {
        await symlink(source, linked);
        const linkedBundle = structuredClone(rendered.value);
        linkedBundle.mediaCopies[0]!.sourcePath = linked;
        expect(
          codes(await writeCompiledBundle(linkedBundle, join(root, 'linked-output'))),
        ).toContain('ASSET_PATH_INVALID');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EPERM') throw error;
      }
      const collision = structuredClone(rendered.value);
      collision.mediaCopies.push({
        ...collision.mediaCopies[0]!,
        id: 'another',
        bundlePath: 'MEDIA/PHOTO.PNG',
      });
      expect(codes(await writeCompiledBundle(collision, join(root, 'collision')))).toContain(
        'ASSET_COLLISION',
      );
      const prefix = structuredClone(rendered.value);
      prefix.mediaCopies.push({
        ...prefix.mediaCopies[0]!,
        id: 'directory-file',
        bundlePath: 'media',
      });
      expect(codes(await writeCompiledBundle(prefix, join(root, 'prefix')))).toContain(
        'ASSET_COLLISION',
      );
      const outside = structuredClone(rendered.value);
      outside.mediaCopies[0]!.projectRoot = join(root, 'different-root');
      expect(codes(await writeCompiledBundle(outside, join(root, 'outside')))).toContain(
        'ASSET_PATH_INVALID',
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('retains local video poster IDs and copies both declared assets', async () => {
    const root = await mkdtemp(join(tmpdir(), 'mapbard-poster-'));
    try {
      const image = join(root, 'poster.png');
      const video = join(root, 'clip.mp4');
      const imageBytes = new Uint8Array([1, 2]);
      const videoBytes = new Uint8Array([3, 4]);
      await writeFile(image, imageBytes);
      await writeFile(video, videoBytes);
      const story = structuredClone(fixture);
      story.input.resources.push(
        { id: 'poster', sha256: digest(imageBytes) },
        { id: 'clip', sha256: digest(videoBytes) },
      );
      story.resources.push(
        { id: 'poster', kind: 'image', bundlePath: 'media/poster.png' },
        { id: 'clip', kind: 'video', bundlePath: 'media/clip.mp4', posterId: 'poster' },
      );
      story.scenes[0]!.media.push({ assetId: 'clip', placement: 'figure' });
      const inputs: PublicationInputs = {
        currentInput: structuredClone(story.input),
        dataBytes,
        assets: [
          {
            id: 'poster',
            sourcePath: image,
            projectRoot: root,
            bundlePath: 'media/poster.png',
            sha256: digest(imageBytes),
          },
          {
            id: 'clip',
            sourcePath: video,
            projectRoot: root,
            bundlePath: 'media/clip.mp4',
            sha256: digest(videoBytes),
          },
        ],
      };
      const rendered = renderCompiled(story, inputs);
      expect(rendered.ok).toBe(true);
      if (!rendered.ok) return;
      expect(rendered.value.files['compiled-data.js']).toContain('"posterId":"poster"');
      const out = join(root, 'story');
      const written = await writeCompiledBundle(rendered.value, out);
      expect(written.ok).toBe(true);
      expect(await readFile(join(out, 'media/poster.png'))).toEqual(Buffer.from(imageBytes));
      expect(await readFile(join(out, 'media/clip.mp4'))).toEqual(Buffer.from(videoBytes));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe('renderer tiers and derived sources', () => {
  /** The fixture with its first layer drawn by the deck tier (as an arc layer would be). */
  const deckStory = (): Compiled => {
    const story = structuredClone(fixture);
    const layer = story.scenes[0]!.layers[0]!;
    Object.assign(layer, {
      technique: 'arc',
      geometry: 'line',
      backend: 'deck',
      arc: {
        origin: '#66c2a4',
        destination: '#0b3d91',
        greatCircle: false,
        height: 0.25,
        width: 2,
      },
    });
    return story;
  };

  it('loads no tier for a story without deck layers', async () => {
    const result = renderCompiled(fixture, publication());
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    expect(result.value.tiers).toEqual([]);
    expect(result.value.files['index.html']).not.toContain('tier-');
    const root = await mkdtemp(join(tmpdir(), 'mapbard-tiers-'));
    try {
      const written = await writeCompiledBundle(result.value, join(root, 'story'));
      if (!written.ok) throw new Error(JSON.stringify(written.diagnostics));
      expect(written.value.written.filter((path) => path.includes('tier-'))).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('ships the deck tier and its script tag, between the player and the app', async () => {
    const result = renderCompiled(deckStory(), publication());
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    expect(result.value.tiers).toEqual(['deck']);
    expect(result.value.files['index.html']).toContain(
      '<script src="player.js"></script><script src="vendor/tier-deck.js"></script><script src="compiled-app.js"></script>',
    );
    const root = await mkdtemp(join(tmpdir(), 'mapbard-tiers-'));
    try {
      const out = join(root, 'story');
      const written = await writeCompiledBundle(result.value, out);
      if (!written.ok) throw new Error(JSON.stringify(written.diagnostics));
      expect(written.value.written).toContain('vendor/tier-deck.js');
      const tier = await readFile(join(out, 'vendor/tier-deck.js'), 'utf8');
      expect(tier).toContain('registerTier');
      expect(() => new Script(tier)).not.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('adds derived sources to the page data only when computed from the compiled bytes', () => {
    const story = structuredClone(fixture);
    const source = {
      id: 'mb-derived:change',
      kind: 'change' as const,
      inputs: [{ sourceId: 'period-a', sha256: digest(dataBytes[0]!.bytes) }],
      parameters: { compare: 'period-b' },
      data: {
        type: 'FeatureCollection' as const,
        features: [
          { type: 'Feature' as const, id: 1, geometry: null, properties: { 'mb:delta': -3 } },
        ],
      },
    };
    story.derived = [source];
    const result = renderCompiled(story, publication());
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    expect(result.value.files['compiled-data.js']).toContain('"mb-derived:change":{"type"');
    story.derived = [
      { ...source, inputs: [{ sourceId: 'period-a', sha256: digest(new Uint8Array([1])) }] },
    ];
    const stale = renderCompiled(story, publication());
    expect(stale.ok).toBe(false);
    expect(stale.diagnostics).toEqual([
      expect.objectContaining({ code: 'INPUT_STALE', path: ['derived'] }),
    ]);
  });
});
