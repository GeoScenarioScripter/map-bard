import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile, copyFile, readdir, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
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
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { loadProjectV2, compileProject, refreshProjectLock } from '@mapbard/core';
import { renderCompiled, writeCompiledBundle } from '@mapbard/renderer';
import { buildFixture } from '../fixtures/v3-foundation/builder.mjs';
import { FLAT_DEM } from './browser.mjs';

const repository = fileURLToPath(new URL('../', import.meta.url));
const foundation = join(repository, 'fixtures/v3-foundation');
const run = promisify(execFile);
const registered = process.env.MAPBARD_TEST_REGISTERED === '1';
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
  let model;
  if (kind !== 'particles') {
    model = {
      ...(await json(join(foundation, stem + '.json'))),
      bytes: await readFile(join(foundation, stem + '.glb')),
    };
    if (registered) {
      const manifest = await json(join(root, 'mapbard.json'));
      manifest.resources.models = [model.resource];
      await copyFile(join(foundation, stem + '.glb'), join(root, model.resource.path));
      await writeFile(join(root, 'mapbard.json'), JSON.stringify(manifest));
      ok(await refreshProjectLock(root));
    }
  }
  const loaded = ok(await loadProjectV2(root));
  const base = ok(compileProject(loaded, STAGE1_CAPABILITIES));
  if (model) {
    if (registered) {
      const actual = loaded.models[0];
      assert.equal(actual.sha256, model.sha256);
      assert.deepEqual(actual.profile, model.profile);
      model = actual;
    } else {
      base.input.resources.push({ id: model.resource.id, sha256: model.sha256 });
      base.input.resources.sort((a, b) => a.id.localeCompare(b.id));
    }
  }
  const story = buildFixture(base, { kind, model, deckFirst });
  if (terrain || kind === 'mixed') {
    story.basemap = {
      provider: 'custom',
      projection: 'mercator',
      labels: 'full',
      styles: [{ provider: 'custom', url: style, attribution: 'Synthetic style' }],
      ...(terrain
        ? { terrain: { tiles, tileSize: 256, exaggeration: 1, attribution: 'Synthetic DEM' } }
        : {}),
    };
    story.requiredNetwork = [style, ...(terrain ? [tiles] : [])].sort();
  }
  const bundle = ok(
    renderCompiled(story, {
      currentInput: registered ? loaded.input : story.input,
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

async function seek(page, scene = 'first') {
  await page.evaluate(async (id) => {
    const story = globalThis.MapBardStory;
    story.seek(id, 0.5);
    await Promise.race([
      story.whenIdle(),
      new Promise((_, reject) =>
        globalThis.setTimeout(() => reject(Error('Story failed to settle within 15 s')), 15000),
      ),
    ]);
    await globalThis.document.fonts.ready;
  }, scene);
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
async function colors(page, png) {
  return page.evaluate(async (content) => {
    const image = new globalThis.Image();
    image.src = 'data:image/png;base64,' + content;
    await image.decode();
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
    let magenta = 0,
      red = 0,
      green = 0,
      blue = 0,
      cyan = 0,
      x = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const r = pixels[i],
        g = pixels[i + 1],
        b = pixels[i + 2];
      if (r > 230 && b > 230 && g < 30) {
        magenta++;
        x += (i / 4) % image.width;
      }
      if (r > 160 && g < 75 && b < 75) red++;
      if (g > 145 && r < 100 && b < 100) green++;
      if (b > 145 && r < 100 && g < 100) blue++;
      if (r < 25 && g > 230 && b > 230) cyan++;
    }
    return { red, green, blue, cyan, magenta, x: x / magenta };
  }, png.toString('base64'));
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
  await visit(browser, viewport, flow.production, (page) =>
    failure(page, /Unsupported flow-particles draw for mb:/),
  );
  await visit(browser, viewport, models.production, (page) =>
    failure(page, /Unsupported model draw for mb:/),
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
    filter: (path) => !path.endsWith('goldens'),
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
test('V3 publication, decoding and lifecycle on SwiftShader', { timeout: 300000 }, async (t) => {
  const scratch = await mkdtemp(join(tmpdir(), 'mapbard-three-'));
  const browser = await launchBrowser();
  t.diagnostic(
    'Chromium ' +
      browser.version() +
      ' using ' +
      (registered ? 'registered' : 'fixture') +
      ' bytes',
  );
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
