import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile, copyFile, readdir, mkdir } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import { promisify } from 'node:util';
import { test } from 'node:test';
import process from 'node:process';

import { setTimeout as wait } from 'node:timers/promises';
import {
  launchBrowser,
  diffImages,
  NOISE_RUNS,
  MIN_DIFF_RATIO,
  GOLDEN_THRESHOLD,
  VIEWPORTS,
} from 'mapbard';
import { STAGE1_CAPABILITIES, THEME_PRESET_TOKENS } from '@mapbard/knowledge';
import { loadProjectV2, compileProject, refreshProjectLock } from '@mapbard/core';
import { renderCompiled, writeCompiledBundle } from '@mapbard/renderer';
import { buildFixture } from '../fixtures/v3-foundation/builder.mjs';
import { FLAT_DEM } from './browser.mjs';

const repository = fileURLToPath(new URL('../', import.meta.url));
const foundation = join(repository, 'fixtures/v3-foundation');
const run = promisify(execFile);
const onlyTerrain = process.argv.includes('--terrain');
const captures = process.env.MAPBARD_TEST_CAPTURES;
const style = 'https://example.org/style.json';
const tiles = 'https://example.org/{z}/{x}/{y}.png';
const json = async (path) => JSON.parse(await readFile(path, 'utf8'));
function ok(result) {
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value;
}

async function publish(
  scratch,
  name,
  kind,
  { packed = false, deckFirst = false, terrain = false } = {},
) {
  const root = join(scratch, name + '-inputs');
  await cp(join(foundation, 'project'), root, { recursive: true });
  const stem = packed ? 'panel-meshopt' : 'panel';
  const expected = kind === 'particles' ? undefined : await json(join(foundation, stem + '.json'));
  if (expected) {
    const manifest = await json(join(root, 'mapbard.json'));
    manifest.resources.models = [expected.resource];
    await copyFile(join(foundation, stem + '.glb'), join(root, expected.resource.path));
    await writeFile(join(root, 'mapbard.json'), JSON.stringify(manifest));
    ok(await refreshProjectLock(root));
  }
  const loaded = ok(await loadProjectV2(root));
  const base = ok(compileProject(loaded, STAGE1_CAPABILITIES));
  const model = loaded.models?.[0];
  if (expected) {
    assert.equal(model?.sha256, expected.sha256);
    assert.deepEqual(model.profile, expected.profile);
  }
  const story = buildFixture(base, { kind, model, deckFirst });
  // On phones the arc and label can cover the red texel of the tiny
  // test triangle. Frame both ends more closely for this ordering check.
  if (kind === 'mixed') {
    for (const scene of story.scenes) {
      scene.camera.zoom += 1;
      scene.motion.camera.final.zoom += 1;
      for (const frame of scene.motion.camera.keyframes) frame.zoom += 1;
    }
  }
  if (terrain || kind === 'mixed') {
    story.basemap = {
      provider: 'custom',
      projection: 'mercator',
      labels: 'full',
      styles: [{ provider: 'custom', url: style, attribution: 'Synthetic style' }],
      ...(terrain
        ? {
            terrain: {
              tiles,
              tileSize: 256,
              exaggeration: 1,
              attribution:
                'Synthetic DEM · Mock provider credits long enough to wrap on narrow phone screens',
            },
          }
        : {}),
    };
    story.requiredNetwork = [style, ...(terrain ? [tiles] : [])].sort();
  }
  const bundle = ok(
    renderCompiled(story, {
      currentInput: loaded.input,
      dataBytes: loaded.dataBytes,
      assets: loaded.resolvedAssets,
      ...(model ? { modelBytes: [{ id: model.resource.id, bytes: model.bytes }] } : {}),
    }),
  );
  const production = join(scratch, name + '-production');
  const { written } = ok(await writeCompiledBundle(bundle, production));
  const actual = await readdir(production, { withFileTypes: true, recursive: true });
  assert.equal(actual.filter((f) => f.isFile()).length, written.length);
  assert.deepEqual(
    written.filter((f) => f.includes('tier-')),
    kind === 'mixed' ? ['vendor/tier-deck.js', 'vendor/tier-three.js'] : ['vendor/tier-three.js'],
  );
  assert.equal(written.includes('compiled-models.js'), Boolean(model));
  const probe = join(scratch, name);
  await cp(production, probe, { recursive: true });
  await copyFile(join(scratch, 'probe.js'), join(probe, 'vendor/tier-three.js'));
  return { probe, production };
}

const localStyle = JSON.stringify({
  version: 8,
  sources: {
    places: {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [-0.01, 0] } },
        ],
      },
    },
  },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#eeeeee' } },
    {
      id: 'place-label',
      type: 'symbol',
      source: 'places',
      layout: { 'icon-image': 'local-letter', 'icon-allow-overlap': true },
    },
  ],
});

async function visit(
  browser,
  viewport,
  dir,
  fn,
  { network = 'offline', reducedMotion = 'no-preference', dpr = 1, fault } = {},
) {
  const page = await browser.newPage({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: dpr,
    reducedMotion,
    isMobile: viewport.isMobile,
  });
  const errors = [],
    remote = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.route(/^https?:/, async (route) => {
    const url = route.request().url();
    remote.push(url);
    if (network === 'stub' && url === style)
      return route.fulfill({
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: localStyle,
      });
    if (network === 'stub' && /^https:\/\/example\.org\/\d+\/\d+\/\d+\.png$/.test(url))
      return route.fulfill({
        contentType: 'image/png',
        headers: { 'access-control-allow-origin': '*' },
        body: FLAT_DEM,
      });
    await route.abort();
  });
  await page.addInitScript((fault) => {
    globalThis.MAPBARD_CAPTURE = true;
    if (fault === 'texture' || fault === 'delayed') {
      const decode = globalThis.createImageBitmap;
      globalThis.createImageBitmap = (...args) => {
        if (fault === 'texture') return Promise.reject(Error('Synthetic corrupt texture'));
        return new Promise((resolve, reject) => {
          globalThis.resume = () => decode(...args).then(resolve, reject);
        });
      };
    }
  }, fault);
  try {
    await page.goto(pathToFileURL(join(dir, 'index.html')).href);
    await page.waitForFunction(
      () =>
        Boolean(globalThis.MapBardStory) ||
        globalThis.document.documentElement.dataset.mbState === 'error',
      undefined,
      { timeout: 15000 },
    );
    await fn(page);
    if (network === 'offline') assert.deepEqual(remote, []);
    else {
      assert.ok(remote.includes(style));
      assert.ok(
        remote.every(
          (url) => url === style || /^https:\/\/example\.org\/\d+\/\d+\/\d+\.png$/.test(url),
        ),
        JSON.stringify(remote),
      );
    }
    const unexpected = errors.filter(
      (error) =>
        !(network === 'unavailable' && error.includes('net::ERR_FAILED')) &&
        !(fault === 'texture' && /load texture|load image/i.test(error)),
    );
    assert.deepEqual(unexpected, []);
  } catch (error) {
    const detail = await page.locator('[role=alert]').allTextContents();
    throw Error(
      JSON.stringify({ dir, viewport, errors, detail, remote: remote.slice(0, 3) }) +
        ' ' +
        String(error),
      { cause: error },
    );
  } finally {
    await page.close();
  }
}

async function seek(page, scene = 'first', progress = 0.5) {
  await page.evaluate(
    async ([id, p]) => {
      const story = globalThis.MapBardStory;
      story.seek(id, p);
      await Promise.race([
        story.whenIdle(),
        new Promise((_, reject) =>
          globalThis.setTimeout(() => reject(Error('Story failed to settle within 15 s')), 15000),
        ),
      ]);
      await globalThis.document.fonts.ready;
    },
    [scene, progress],
  );
  assert.equal(await page.locator('html').getAttribute('data-mb-state'), 'ready');
  assert.equal(await page.locator('[role="alert"]').count(), 0);
}
async function shot(page, name) {
  const buffer = await page.screenshot();
  if (captures) await writeFile(join(resolve(captures), name + '.png'), buffer);
  return buffer;
}
function compare(a, b) {
  const { ratio } = diffImages(a, b, { threshold: GOLDEN_THRESHOLD });
  assert.ok(ratio <= MIN_DIFF_RATIO, 'Image difference ' + ratio);
  return ratio;
}
// Inspect the screenshot, not the scene graph. Red, green and blue regions
// show that the PNG is used as a texture. Magenta is the moving probe.
async function colors(page, png, shade) {
  return page.evaluate(
    async ([content, expected]) => {
      const image = new globalThis.Image();
      image.src = 'data:image/png;base64,' + content;
      await image.decode();
      const canvas = globalThis.document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
      let shaded = 0,
        magenta = 0,
        red = 0,
        green = 0,
        blue = 0,
        cyan = 0,
        x = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i],
          g = pixels[i + 1],
          b = pixels[i + 2];
        if (
          expected &&
          Math.abs(r - expected[0]) <= 2 &&
          Math.abs(g - expected[1]) <= 2 &&
          Math.abs(b - expected[2]) <= 2
        )
          shaded++;
        if (r > 230 && b > 230 && g < 30) {
          magenta++;
          x += (i / 4) % image.width;
        }
        if (r > 160 && g < 75 && b < 75) red++;
        if (g > 145 && r < 100 && b < 100) green++;
        if (b > 145 && r < 100 && g < 100) blue++;
        if (r < 25 && g > 230 && b > 230) cyan++;
      }
      return { red, green, blue, cyan, magenta, x: x / magenta, shaded };
    },
    [png.toString('base64'), shade],
  );
}

async function phases(page, reference) {
  const state = () => page.evaluate(() => globalThis.MapBardTestProbe.phase);
  assert.equal(await state(), 0);
  await page.evaluate(() => globalThis.MapBardStory.release());
  await page.waitForFunction(
    () => globalThis.MapBardTestProbe.phase > 0.25 && globalThis.MapBardTestProbe.phase < 0.8,
  );
  await page.locator('#mb-motion-toggle').click();
  const phase = await state();
  await wait(100);
  assert.equal(await state(), phase);
  assert.ok(await page.evaluate(() => globalThis.MapBardStory.paused()));
  const paused = await page.screenshot();
  const initial = await colors(page, reference),
    control = await colors(page, paused);
  assert.ok(
    control.magenta > 0 && Math.abs(initial.x - control.x) > 2,
    JSON.stringify({ initial, control, phase }),
  );
  await page.locator('#mb-motion-toggle').click();
  await seek(page);
  compare(reference, await page.screenshot());
}

async function pinned(browser, viewport, dir, name, t) {
  let reference,
    worst = 0;
  for (let i = 0; i < NOISE_RUNS; i++) {
    await visit(browser, viewport, dir, async (page) => {
      if (viewport.isMobile && name === 'particles' && !i) {
        await page.locator('[data-mb-bookend] #mb-motion-toggle').waitFor({ state: 'visible' });
        await page.evaluate(() => globalThis.document.fonts.ready);
        const panel = await page.locator('.mb-intro .mb-intro-panel').boundingBox();
        const button = await page.locator('#mb-motion-toggle').boundingBox();
        assert.ok(
          panel && button && panel.y + panel.height < button.y,
          'Pause must clear the phone intro',
        );
        await shot(page, 'phone-loop-intro');
      }
      await seek(page);
      const png = await shot(page, viewport.id + '-' + name + '-' + i);
      const counts = await colors(page, png);
      if (name === 'particles') {
        assert.ok(counts.magenta > 8, JSON.stringify(counts));
        assert.equal(await page.evaluate(() => globalThis.MAPBARD_MODELS), undefined);
        if (!i) await phases(page, png);
      } else {
        const summary = await page.evaluate(() => [
          globalThis.MAPBARD_MODELS.length,
          globalThis.MapBardTestProbe.decodes,
          globalThis.MapBardTestProbe.active.size,
          globalThis.document.querySelectorAll('.mb-outro a').length,
        ]);
        assert.deepEqual(summary, [1, 1, 2, 1]);
        assert.ok(counts.red && counts.green && counts.blue, JSON.stringify(counts));
      }
      reference ??= png;
      worst = Math.max(worst, compare(reference, png));
    });
  }
  t.diagnostic(viewport.id + ' ' + name + ' ' + NOISE_RUNS + ' captures, worst ratio ' + worst);
}

async function elevation(browser, viewport, dir, t) {
  await visit(
    browser,
    viewport,
    dir,
    async (page) => {
      await seek(page);
      const samples = await page.evaluate(() => globalThis.MapBardTestProbe.profiles);
      assert.ok(samples > 0);
      const stats = await page.evaluate(() => globalThis.MapBardTestProbe.measure());
      assert.equal(stats.done, true);
      t.diagnostic(viewport.id + ' 4100 stub DEM samples: ' + JSON.stringify(stats));
    },
    { network: 'stub' },
  );
}

async function projection(page, t) {
  await seek(page);
  await page.evaluate(() => globalThis.MapBardTestProbe.prepare());
  let worst = 0;
  for (const zoom of [6, 12, 16])
    for (const pitch of [0, 60]) {
      const error = await page.evaluate(
        async ({ zoom, pitch }) => {
          const probe = globalThis.MapBardTestProbe;
          const map = probe.map;
          map.jumpTo({ zoom, pitch, center: [0, 0] });
          await globalThis.MapBardStory.whenIdle();
          const offset = 0.001 * 2 ** (12 - zoom);
          return Math.max(
            probe.project([0, 0], 0),
            probe.project([offset, offset], 0),
            probe.project([offset, -offset], 100),
          );
        },
        { zoom, pitch },
      );
      worst = Math.max(worst, error);
      assert.ok(
        error <= 0.5,
        'Projection error ' + error + 'px at zoom ' + zoom + ' pitch ' + pitch,
      );
    }
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.width - 10, height: size.height - 30 });
  await seek(page, 'second');
  const resized = await page.evaluate(() =>
    globalThis.MapBardTestProbe.project([0.001, 0.001], 25),
  );
  assert.ok(resized <= 0.5);
  t.diagnostic('Largest projection error including resize ' + Math.max(worst, resized) + 'px');
}

async function mixedStory(page, name) {
  await seek(page);
  const result = await page.evaluate(() => {
    const probe = globalThis.MapBardTestProbe,
      map = probe.map;
    const ids = map.getLayersOrder();
    return {
      scripts: [...globalThis.document.scripts]
        .map((s) => s.getAttribute('src'))
        .filter((name) => name.includes('tier-')),
      ids,
      active: probe.active.size,
    };
  });
  assert.deepEqual(result.scripts, ['vendor/tier-deck.js', 'vendor/tier-three.js']);
  assert.ok(
    result.ids.some((id) => id.includes('deck-maplibre-')),
    JSON.stringify(result.ids),
  );
  assert.ok(
    result.ids.includes('mb-three') &&
      result.ids.indexOf('place-label') > result.ids.indexOf('mb-three'),
    JSON.stringify(result),
  );
  assert.equal(result.active, 2);
  const before = await shot(page, name);
  const counts = await colors(page, before);
  assert.ok(counts.cyan && counts.red, JSON.stringify(counts));
  await page.evaluate(async () => {
    const { map } = globalThis.MapBardTestProbe;
    map.setLayoutProperty('place-label', 'visibility', 'none');
    await globalThis.MapBardStory.whenIdle();
  });
  const hidden = await colors(page, await page.screenshot());
  assert.ok(hidden.cyan < counts.cyan, 'Expected the label to be visible on the probe');
  await seek(page, 'second');
  await seek(page);
  const live = await page.evaluate(() => {
    const probe = globalThis.MapBardTestProbe;
    return {
      active: probe.active.size,
      disposed: probe.disposals,
      ids: probe.map.getLayersOrder(),
    };
  });
  assert.equal(live.active, 2);
  assert.equal(live.disposed, 4);
  assert.ok(
    live.ids.some((id) => id.includes('deck-maplibre-')),
    JSON.stringify({ initial: result.ids, live: live.ids }),
  );
}

async function failure(page, pattern) {
  await page.waitForFunction(
    () => globalThis.document.documentElement.dataset.mbState === 'error',
    undefined,
    { timeout: 15000 },
  );
  const alerts = await page.locator('[role=alert]').allTextContents();
  assert.equal(alerts.length, 1);
  assert.match(alerts[0], pattern);
  await assert.rejects(
    page.evaluate(() => globalThis.MapBardStory.whenIdle()),
    pattern,
  );
}

// Exercise the public compiler and the unmodified tier on the same source data
// as the independent projection, decode and lifecycle probes.
async function authored(scratch, kind, stem = 'panel') {
  const root = join(scratch, 'authored-' + kind + '-' + stem);
  await cp(join(foundation, 'project'), root, { recursive: true });
  const story = await json(join(foundation, 'story-' + kind + '.json'));
  const manifest = await json(join(root, 'mapbard.json'));
  if (kind === 'models') {
    const { resource } = await json(join(foundation, stem + '.json'));
    manifest.resources.models = [resource];
    await copyFile(join(foundation, stem + '.glb'), join(root, resource.path));
    await writeFile(join(root, 'mapbard.json'), JSON.stringify(manifest));
    // The textured panel is only a metre wide. Look at its front face.
    for (const scene of story.scenes) {
      scene.camera = { center: [-0.01, 0], zoom: 21, pitch: 55 };
      scene.layers[0].model.headingDegrees = 180;
      scene.layers.push({ ...scene.layers[0], id: 'static', model: { assetId: resource.id } });
    }
  }
  const first = story.scenes[0];
  first.motion = { layers: [{ layerId: first.layers[0].id, property: 'phase', mode: 'scrub' }] };
  await writeFile(join(root, 'story.json'), JSON.stringify(story));
  const { stdout } = await run(process.execPath, [
    join(repository, 'packages/cli/dist/bin.js'),
    '--project',
    root,
    '--json',
    'build',
    '--offline',
  ]);
  const { result } = JSON.parse(stdout);
  assert.deepEqual(
    result.sizes.budgets.tiers.map((r) => [r.limit, r.ok]),
    [[204800, true]],
  );
  return result.directory;
}

async function productionDraw(browser, viewport, directory, name, t) {
  let reference,
    worst = 0;
  for (let i = 0; i < NOISE_RUNS; i++) {
    await visit(browser, viewport, directory, async (page) => {
      await seek(page);
      const image = await shot(page, viewport.id + '-production-' + name + '-' + i);
      reference ??= image;
      worst = Math.max(worst, compare(reference, image));
      if (i) return;
      const flow = name === 'particles';
      if (!flow) {
        // Only the west point is visible. The static panel spans one metre
        // east-west at the camera centre on the equator. Pitch leaves that
        // base length intact. Reference desktop zoom has no layout offset.
        const symbols = await page.evaluate(() => globalThis.MapBardStory.symbols());
        assert.equal(symbols.length, 2);
        const expected = (512 * 2 ** 21) / (2 * Math.PI * 6371008.8);
        for (const box of symbols) {
          assert.equal(box.featureId, 'west');
          assert.ok(box.height > 0 && box.width > 0);
          if (viewport.width === 1440)
            assert.ok(Math.abs(box.width - expected) < 0.5, JSON.stringify({ box, expected }));
          else assert.ok(box.width < expected, JSON.stringify({ box, expected }));
        }
      }
      const legend = page.locator(flow ? '.mb-legend--particles' : '.mb-legend--model');
      assert.match(await legend.first().textContent(), /illustrative/i);
      assert.equal(await page.locator('.mb-outro a').count(), flow ? 0 : 1);
      // Only phase varies in this scene. Compare the map at two exact scrub positions.
      const canvas = page.locator('canvas.maplibregl-canvas');
      const initial = await canvas.screenshot();
      await seek(page, 'first', 0.63);
      const changed = diffImages(initial, await canvas.screenshot());
      assert.ok(changed.differing > 0, name + ' did not move');
      await seek(page, 'second');
      await seek(page);
      compare(reference, await page.screenshot());
    });
  }
  t.diagnostic(viewport.id + ' production ' + name + ' worst ratio ' + worst);
}

async function controls(browser, viewport, flow, models, mixed, terrain, t) {
  for (const [index, story] of mixed.entries()) {
    await visit(
      browser,
      viewport,
      story.probe,
      (page) => mixedStory(page, viewport.id + '-mixed-' + index),
      { network: 'stub' },
    );
  }
  await visit(
    browser,
    viewport,
    terrain.probe,
    async (page) => {
      await seek(page);
      const count = await page.evaluate(() => globalThis.MapBardTestProbe.profiles);
      await seek(page, 'second');
      assert.ok((await page.evaluate(() => globalThis.MapBardTestProbe.profiles)) > count);
      assert.ok((await colors(page, await shot(page, viewport.id + '-terrain'))).magenta > 0);
      const pause = await page.locator('#mb-motion-toggle').boundingBox();
      const attribution = await page.locator('.maplibregl-ctrl-attrib').boundingBox();
      assert.ok(
        pause && attribution && pause.y + pause.height <= attribution.y,
        'Pause must clear attribution',
      );
    },
    { network: 'stub' },
  );
  await visit(
    browser,
    viewport,
    terrain.probe,
    async (page) => {
      await seek(page);
      assert.equal(await page.locator('#mb-basemap-notice').count(), 1);
      assert.ok((await colors(page, await shot(page, viewport.id + '-fallback'))).magenta > 0);
    },
    { network: 'unavailable' },
  );
  await visit(browser, viewport, flow.probe, (page) => projection(page, t), { dpr: 2 });
  await visit(
    browser,
    viewport,
    flow.probe,
    async (page) => {
      await seek(page);
      await page.evaluate(() => globalThis.MapBardStory.release());
      const value = await page.evaluate(() => globalThis.MapBardTestProbe.phase);
      await wait(200);
      assert.equal(value, await page.evaluate(() => globalThis.MapBardTestProbe.phase));
      assert.equal(await page.locator('#mb-motion-toggle').isVisible(), false);
    },
    { reducedMotion: 'reduce' },
  );
  for (const [directory, network] of [
    [flow.production, 'offline'],
    [models.production, 'offline'],
    [terrain.production, 'stub'],
    [terrain.production, 'unavailable'],
    ...mixed.map((m) => [m.production, 'stub']),
  ]) {
    await visit(
      browser,
      viewport,
      directory,
      async (page) => {
        await seek(page);
        await seek(page, 'second');
        if (network === 'unavailable')
          assert.equal(await page.locator('#mb-basemap-notice').count(), 1);
      },
      { network },
    );
  }
  await visit(
    browser,
    viewport,
    models.production,
    (page) => failure(page, /texture decode failed/),
    {
      fault: 'texture',
    },
  );
  await visit(browser, viewport, models.probe, (page) => failure(page, /texture decode failed/), {
    fault: 'texture',
  });
  await visit(
    browser,
    viewport,
    models.probe,
    async (page) => {
      await page.waitForFunction(() => Boolean(globalThis.resume));
      const cancelled = await page.evaluate(async () => {
        const { tier } = globalThis.MapBardTestProbe;
        const result = tier.whenDrawn().then(
          () => '',
          (error) => String(error),
        );
        globalThis.dispatchEvent(new globalThis.Event('pagehide'));
        globalThis.resume();
        return result;
      });
      assert.match(cancelled, /disposed/);
      await page.waitForFunction(() => globalThis.MapBardTestProbe.disposals === 2);
      assert.equal(await page.evaluate(() => globalThis.MapBardTestProbe.active.size), 0);
      assert.equal(await page.locator('[role=alert]').count(), 0);
    },
    { fault: 'delayed' },
  );
  await visit(browser, viewport, models.probe, async (page) => {
    await seek(page);
    const timeout = await page.evaluate(async () => {
      const p = globalThis.MapBardTestProbe;
      p.stalled = true;
      p.tier.invalidate();
      return p.tier.whenDrawn().then(
        () => '',
        (error) => String(error),
      );
    });
    assert.match(timeout, /timed out/);
    await failure(page, /timed out/);
  });
}

async function deckStory(browser, viewport, scratch, project, scene) {
  const root = join(scratch, viewport.id + '-' + scene);
  await cp(join(repository, project), root, {
    recursive: true,
    // A developer's previous captures or custom output directory are not project inputs.
    filter: (path) =>
      !['goldens', 'out', '.mapbard-visual', '.mapbard-preview'].includes(basename(path)),
  });
  const { stdout } = await run(process.execPath, [
    join(repository, 'packages/cli/dist/bin.js'),
    '--project',
    root,
    '--json',
    'build',
    '--offline',
  ]);
  const { result } = JSON.parse(stdout);
  assert.deepEqual(
    result.files.filter((name) => /tier-|compiled-models/.test(name)),
    ['vendor/tier-deck.js'],
  );
  assert.deepEqual(
    result.sizes.budgets.tiers.map((r) => [r.limit, r.ok]),
    [[409600, true]],
  );
  await visit(browser, viewport, result.directory, async (page) => {
    await seek(page, scene);
    assert.ok(await page.locator('#legends').isVisible());
    assert.equal(await page.locator('script[src="vendor/tier-deck.js"]').count(), 1);
    assert.equal(await page.locator('script[src="vendor/tier-three.js"]').count(), 0);
    await shot(page, viewport.id + '-' + scene);
  });
}
test(
  'Authored three layers move and reproduce their pinned frames',
  { skip: onlyTerrain, timeout: 180000 },
  async (t) => {
    const scratch = await mkdtemp(join(tmpdir(), 'mapbard-draws-'));
    const browser = await launchBrowser();
    try {
      if (captures) await mkdir(resolve(captures), { recursive: true });
      const draws = [
        ['particles', await authored(scratch, 'particles')],
        ['models', await authored(scratch, 'models')],
        ['meshopt', await authored(scratch, 'models', 'panel-meshopt')],
      ];
      for (const viewport of VIEWPORTS)
        for (const [name, directory] of draws)
          await productionDraw(browser, viewport, directory, name, t);
    } finally {
      await browser.close();
      await rm(scratch, { recursive: true, force: true });
    }
  },
);

test('V3 publication, decoding and lifecycle on SwiftShader', { timeout: 300000 }, async (t) => {
  const scratch = await mkdtemp(join(tmpdir(), 'mapbard-three-'));
  const browser = await launchBrowser();
  t.diagnostic('Chromium ' + browser.version() + ' using registered bytes');
  try {
    if (captures) await mkdir(resolve(captures), { recursive: true });
    await run(process.execPath, [
      join(repository, 'packages/renderer/test/build-three-probe.mjs'),
      join(scratch, 'probe.js'),
    ]);
    const flow = await publish(scratch, 'flow', 'particles');
    const models = await publish(scratch, 'models', 'models');
    const packed = await publish(scratch, 'packed', 'models', { packed: true });
    const terrain = await publish(scratch, 'terrain', 'particles', { terrain: true });
    const mixed = [
      await publish(scratch, 'mixed', 'mixed'),
      await publish(scratch, 'deck', 'mixed', { deckFirst: true }),
    ];
    for (const viewport of VIEWPORTS) {
      if (onlyTerrain) {
        await elevation(browser, viewport, terrain.probe, t);
        continue;
      }
      await deckStory(browser, viewport, scratch, 'examples/projects/migration-flows', 'overview');
      await deckStory(browser, viewport, scratch, 'fixtures/visual/gallery-deck', 'trips');
      await pinned(browser, viewport, flow.probe, 'particles', t);
      await pinned(browser, viewport, models.probe, 'models', t);
      await pinned(browser, viewport, packed.probe, 'meshopt', t);
      await controls(browser, viewport, flow, models, mixed, terrain, t);
    }
  } finally {
    await browser.close();
    await rm(scratch, { recursive: true, force: true });
  }
});

test(
  'Turbine shading follows each theme in the published player',
  { skip: onlyTerrain, timeout: 90000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), 'mapbard-light-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    if (captures) await mkdir(resolve(captures), { recursive: true });
    const browser = await launchBrowser();
    t.after(() => browser.close());
    await cp(join(foundation, 'project'), root, { recursive: true });
    const { resource } = await json(join(repository, 'examples/assets/turbine.json'));
    await copyFile(join(repository, 'examples/assets', resource.path), join(root, resource.path));
    const manifest = await json(join(root, 'mapbard.json'));
    manifest.resources.models = [resource];
    const story = await json(join(foundation, 'story-models.json'));
    const first = story.scenes[0];
    first.camera = { center: [-0.01, 0.00065], zoom: 17.6, pitch: 55 };
    first.layers[0].model = { assetId: resource.id, headingDegrees: 180 };
    await writeFile(join(root, 'story.json'), JSON.stringify({ ...story, scenes: [first] }));
    for (const [preset, { light }] of Object.entries(THEME_PRESET_TOKENS)) {
      await writeFile(
        join(root, 'mapbard.json'),
        JSON.stringify({ ...manifest, theme: { preset } }),
      );
      const { stdout } = await run(process.execPath, [
        join(repository, 'packages/cli/dist/bin.js'),
        '--project',
        root,
        '--json',
        'build',
        '--offline',
      ]);
      await visit(browser, VIEWPORTS[0], JSON.parse(stdout).result.directory, async (page) => {
        await seek(page);
        const image = await shot(page, 'turbine-' + preset);
        // Faces turned away from the sun receive only the hemisphere light.
        // Check the GLB's authored diffuse colour in the actual framebuffer.
        const shade = [0.9, 0.91, 0.92].map((base, i) =>
          Math.round(
            base * parseInt(light.color.slice(1 + 2 * i, 3 + 2 * i), 16) * (1 - light.intensity),
          ),
        );
        const { shaded } = await colors(page, image, shade);
        assert.ok(shaded > 250, JSON.stringify({ preset, shade, shaded }));
        t.diagnostic(preset + ' shaded pixels ' + shaded);
      });
    }
  },
);
