import './three.smoke.mjs';
import './v4.smoke.mjs';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, copyFile, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { URL, fileURLToPath, pathToFileURL } from 'node:url';
import { EMPTY_STYLE, FLAT_DEM, launchBrowser } from './browser.mjs';

const runFile = promisify(execFile);
const repository = fileURLToPath(new URL('../', import.meta.url));
const example = join(repository, 'examples', 'projects', 'potomac');
const binary = join(repository, 'packages', 'cli', 'dist', 'bin.js');

async function build(root, out, offline = false) {
  const { stdout } = await runFile(process.execPath, [
    binary,
    '--project',
    root,
    '--json',
    'build',
    '--out',
    out,
    ...(offline ? ['--offline'] : []),
  ]);
  const envelope = JSON.parse(stdout);
  assert.equal(envelope.ok, true, JSON.stringify(envelope.diagnostics));
  return envelope.result.verification;
}

async function copyExample(root) {
  await mkdir(root, { recursive: true });
  for (const name of ['mapbard.json', 'story.json', 'mapbard.lock.json'])
    await copyFile(join(example, name), join(root, name));
  await cp(join(example, 'data'), join(root, 'data'), { recursive: true });
  await cp(join(example, 'media'), join(root, 'media'), { recursive: true });
}

async function openStory(browser, file, online) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  const remote = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', (request) => {
    if (/^https?:\/\//.test(request.url())) remote.push(request.url());
  });
  await page.route(/^https?:\/\//, async (route) => {
    if (online && route.request().url().startsWith('https://tiles.openfreemap.org/styles/positron'))
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: EMPTY_STYLE,
      });
    // The example's Mapterhorn terrain loads flat, so the story settles without the network.
    else if (online && route.request().url().startsWith('https://tiles.mapterhorn.com/'))
      await route.fulfill({
        status: 200,
        contentType: 'image/png',
        headers: { 'access-control-allow-origin': '*' },
        body: FLAT_DEM,
      });
    else await route.abort();
  });
  try {
    await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
    await page.locator('[data-scene-id="context-2024"]').scrollIntoViewIfNeeded();
    await page.locator('[data-scene-id="context-2024"].is-active').waitFor({ timeout: 10000 });
    await page.locator('[data-scene-id="compare-2025"]').scrollIntoViewIfNeeded();
    await page.locator('[data-scene-id="compare-2025"].is-active').waitFor({ timeout: 10000 });
    // The map settles only once MapLibre's worker has loaded the story's sources, which a
    // browser can refuse from file:// without a console error that names the cause.
    await page.evaluate(() =>
      Promise.race([
        globalThis.MapBardStory.whenIdle(),
        new Promise((_, reject) =>
          globalThis.setTimeout(() => reject(new Error('Map never settled')), 15000),
        ),
      ]),
    );
    assert.equal(await page.locator('[role="alert"]').count(), 0);
    assert.match(
      await page.locator('.mb-legend--particles').textContent(),
      /ft³\/s.*illustrative/i,
    );
    assert.ok(await page.locator('#mb-motion-toggle').isVisible());
    assert.deepEqual(errors, []);
    return remote;
  } catch (error) {
    const alerts = await page.locator('[role="alert"]').allTextContents();
    const notice = await page.locator('#mb-basemap-notice').allTextContents();
    throw new Error(`${String(error)}; ${JSON.stringify({ errors, remote, alerts, notice })}`);
  } finally {
    await page.close();
  }
}

/**
 * On a phone with every tile host down, the basemap notice joins the rail above the legend.
 * The discharge, change and particle keys must stay visible together.
 * In the first scene the photograph shares that space with the legend.
 */
async function checkPhoneRail(browser, file) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    await page.route(/^https?:\/\//, (route) => route.abort());
    await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
    await page.locator('#mb-basemap-notice').waitFor({ timeout: 30000 });
    for (const scene of ['context-2024', 'compare-2025']) {
      const selector = '[data-scene-id="' + scene + '"]';
      await page.locator(selector).scrollIntoViewIfNeeded();
      await page.locator(selector + '.is-active').waitFor({ timeout: 10000 });
      await page.locator('.mb-legend--particles').waitFor({ state: 'visible' });
      await page.evaluate(() => globalThis.document.fonts.ready);
      await page.locator('#legends:not([hidden])').waitFor({ timeout: 10000 });
      const boxes = await page.evaluate(() => {
        const rail = globalThis.document.querySelector('#mb-rail');
        const legends = globalThis.document.querySelector('#legends');
        return {
          scroll: rail.scrollHeight - rail.clientHeight,
          railBottom: rail.getBoundingClientRect().bottom,
          legendBottom: legends.getBoundingClientRect().bottom,
          legendScroll: legends.scrollHeight - legends.clientHeight,
        };
      });
      assert(boxes.scroll <= 1, `the phone rail scrolls: ${JSON.stringify(boxes)}`);
      assert(boxes.legendBottom <= boxes.railBottom + 1, JSON.stringify(boxes));
      assert(boxes.legendScroll <= 1, `the phone legend scrolls: ${JSON.stringify(boxes)}`);
    }
  } finally {
    await page.close();
  }
}

test(
  'Potomac publication plays on scroll and declares only its online basemap requests',
  { timeout: 90000 },
  async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'mapbard-browser-'));
    const project = join(scratch, 'project');
    let browser;
    try {
      await copyExample(project);
      const online = await build(project, 'online');
      const offline = await build(project, 'offline', true);
      assert(online.requiredHosts.includes('tiles.openfreemap.org'));
      assert.deepEqual(offline.requiredNetwork, []);
      browser = await launchBrowser();
      const onlineRequests = await openStory(browser, join(project, 'online', 'index.html'), true);
      assert(onlineRequests.some((url) => url.startsWith('https://tiles.openfreemap.org/')));
      await checkPhoneRail(browser, join(project, 'online', 'index.html'));
      const offlineRequests = await openStory(
        browser,
        join(project, 'offline', 'index.html'),
        false,
      );
      assert.deepEqual(offlineRequests, []);
      const offlineRecord = JSON.parse(
        await readFile(join(project, 'offline', 'verification.json')),
      );
      assert.deepEqual(offlineRecord.requiredNetwork, []);
    } finally {
      await browser?.close();
      await rm(scratch, { recursive: true, force: true });
    }
  },
);

test(
  'V4 enters and leaves a swipe from a particle scene with optional features and provider failure',
  { timeout: 90000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), 'mapbard-linked-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const project = join(root, 'project');
    await copyExample(project);
    const json = async (path) => JSON.parse(await readFile(path, 'utf8'));
    const manifest = await json(join(project, 'mapbard.json'));
    const story = await json(join(project, 'story.json'));
    const fixture = await json(join(repository, 'fixtures/v4-foundation/story.json'));
    const view = fixture.scenes[0];
    delete view.chapter;
    for (const layer of view.layers) {
      const source = manifest.resources.data.find((d) => d.id === layer.sourceId);
      source.attributes.push({
        name: 'station_name',
        observedType: 'string',
        role: 'category',
        level: 'nominal',
        inferredLevel: 'nominal',
        unit: null,
      });
    }
    view.layers.unshift(...story.scenes[0].layers.slice(0, 2));
    story.scenes.splice(2, 0, view);
    const size = fixture.sharedScales[0];
    size.members = size.members.filter((m) => m.sceneId === view.id);
    story.sharedScales.push(size);
    await writeFile(join(project, 'mapbard.json'), JSON.stringify(manifest));
    await writeFile(join(project, 'story.json'), JSON.stringify(story));
    await build(project, 'online');
    await build(project, 'offline', true);
    const browser = await launchBrowser();
    t.after(() => browser.close());
    for (const mode of ['offline', 'unavailable', 'stub']) {
      const page = await browser.newPage({
        viewport: mode === 'offline' ? { width: 1440, height: 900 } : { width: 390, height: 844 },
        reducedMotion: mode === 'stub' ? 'reduce' : 'no-preference',
      });
      const errors = [],
        remote = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.route(/^https?:/, (route) => {
        const url = route.request().url();
        remote.push(url);
        if (mode !== 'stub') return route.abort();
        const dem = url.includes('mapterhorn');
        return route.fulfill({
          contentType: dem ? 'image/png' : 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: dem ? FLAT_DEM : EMPTY_STYLE,
        });
      });
      await page.addInitScript(() => {
        globalThis.MAPBARD_CAPTURE = true;
      });
      await page.goto(
        pathToFileURL(join(project, mode === 'offline' ? 'offline' : 'online', 'index.html')).href,
      );
      await page.waitForFunction(() =>
        ['ready', 'error'].includes(globalThis.document.documentElement.dataset.mbState),
      );
      assert.deepEqual(await page.locator('[role=alert]').allTextContents(), []);
      const seek = async (id) =>
        page.evaluate(async (id) => {
          globalThis.MapBardStory.seek(id, 0.5);
          await globalThis.MapBardStory.whenIdle();
        }, id);
      await seek('compare-2025');
      if (mode === 'offline') {
        await page.locator('#mb-motion-toggle').click();
        assert(await page.evaluate(() => globalThis.MapBardStory.paused()));
      }
      for (let i = 0; i < 2; i++) {
        await seek('swipe');
        assert.equal(await page.locator('.mb-chart-row').count(), 3);
        assert.equal(await page.locator('.mb-divider').getAttribute('aria-valuenow'), '50');
        assert.equal(await page.evaluate(() => globalThis.MapBardStory.selection()), null);
        await page.evaluate(async () => {
          const s = globalThis.MapBardStory;
          s.setFraction(0);
          s.select({
            runtimeLayerId: s.panels()[0].runtimeLayerId,
            featureId: 'USGS-01638500',
            pinned: true,
          });
          await s.whenIdle();
        });
        assert.equal(await page.locator('.mb-pick').count(), 1);
        assert.match(
          await page.locator('[aria-pressed=true].mb-chart-row').innerText(),
          /23,600[\s\S]*2,020/,
        );
        await seek('compare-2025');
        assert.equal(await page.locator('.mb-chart-row,.mb-pane').count(), 0);
        assert.equal(await page.evaluate(() => globalThis.MapBardStory.selection()), null);
      }
      if (mode === 'offline') assert.deepEqual(remote, []);
      else assert(remote.length > 0);
      assert.equal(
        await page.locator('#mb-basemap-notice').count(),
        Number(mode === 'unavailable'),
      );
      assert.deepEqual(errors, []);
      await page.close();
    }
  },
);

test(
  'V4 publication limits capture controls to opted-in pages and reports a missing later script',
  { timeout: 60000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), 'mapbard-public-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await cp(join(repository, 'fixtures/v4-foundation'), root, { recursive: true });
    const storyPath = join(root, 'story.json');
    const story = JSON.parse(await readFile(storyPath, 'utf8'));
    delete story.scenes[0].chart;
    await writeFile(storyPath, JSON.stringify(story));
    await build(root, 'site', true);
    const browser = await launchBrowser();
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.goto(pathToFileURL(join(root, 'site/index.html')).href);
    await page.waitForFunction(
      () => globalThis.document.documentElement.dataset.mbState === 'ready',
    );
    assert.deepEqual(
      await page.evaluate(() =>
        ['seek', 'release', 'select', 'setFraction'].filter(
          (name) => name in globalThis.MapBardStory,
        ),
      ),
      [],
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      globalThis.document.documentElement.style.fontSize = '32px';
    });
    await page
      .locator('[data-scene-id="trials"]')
      .evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.waitForFunction(() => globalThis.MapBardStory.activeSceneId() === 'trials');
    for (const width of [641, 390, 641]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => globalThis.MapBardStory.whenIdle());
      assert.equal(await page.locator('.mb-pane').count(), 3);
      assert.deepEqual(await page.locator('[role=alert]').allTextContents(), []);
    }
    await rm(join(root, 'site/vendor/tier-charts.js'));
    await page.reload();
    await page.waitForFunction(
      () => globalThis.document.documentElement.dataset.mbState === 'error',
    );
    assert.match(await page.locator('[role=alert]').innerText(), /tier-charts.js.*Rebuild/);
  },
);
