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
  // Keep the desktop layout but limit software rasterization in this playback
  // and network check. The separate visual jobs exercise full-resolution pixels.
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 0.5,
  });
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
    // The document load event precedes the first map and terrain draw.
    // Check startup separately so the scroll measures a ready story.
    await page.waitForFunction(
      () => ['ready', 'error'].includes(globalThis.document.documentElement.dataset.mbState),
      undefined,
      { timeout: 15000 },
    );
    assert.equal(await page.locator('html').getAttribute('data-mb-state'), 'ready');
    // An active card does not mean its map worker has loaded the sources from file://.
    // Verify each scene has drawn before asking the next one to replace its terrain.
    for (const id of ['context-2024', 'compare-2025']) {
      const scene = `[data-scene-id="${id}"]`;
      await page.locator(scene).scrollIntoViewIfNeeded();
      await page.locator(scene + '.is-active').waitFor({ timeout: 10000 });
      await page.evaluate(
        (sceneId) =>
          Promise.race([
            globalThis.MapBardStory.whenIdle(),
            new Promise((_, reject) =>
              globalThis.setTimeout(
                () => reject(new Error(`Map never settled in ${sceneId}`)),
                15000,
              ),
            ),
          ]),
        id,
      );
    }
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
  'Potomac enters and leaves the gauge comparison from both sides, even with provider failure',
  { timeout: 90000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), 'mapbard-linked-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const project = join(root, 'project');
    await copyExample(project);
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
      for (const { fraction, hidden, visible, destination } of [
        { fraction: 0, hidden: 2024, visible: 2025, destination: 'limits' },
        { fraction: 1, hidden: 2025, visible: 2024, destination: 'compare-2025' },
      ]) {
        await seek('inspect-gauges');
        assert.equal(await page.locator('.mb-chart-row').count(), 3);
        assert.equal(await page.locator('.mb-divider').getAttribute('aria-valuenow'), '50');
        const card = page.locator('[data-scene-id="inspect-gauges"] .scene-card');
        const scrollRange = await card.evaluate(async (el) => {
          await globalThis.document.fonts.ready;
          return el.scrollHeight - el.clientHeight;
        });
        if (mode === 'offline')
          assert.equal(scrollRange, 0, 'desktop chart fits without a scrollbar');
        else assert(scrollRange > 0, 'phone card must scroll to the station qualifications');
        assert.equal(await page.evaluate(() => globalThis.MapBardStory.selection()), null);
        // Click each reading for the hidden date. Its station must be marked on the visible one.
        await page.evaluate((n) => globalThis.MapBardStory.setFraction(n), fraction);
        const data = await readFile(
          join(project, 'data', `potomac-${hidden}-10-01.geojson`),
          'utf8',
        );
        for (const { id, properties } of JSON.parse(data).features) {
          const row = page.locator(`.mb-chart-row[data-feature-id="${id}"]`);
          const reading = row.locator(`.mb-chart-reading[data-source-id="potomac-${hidden}"]`);
          const value = properties.daily_mean_discharge;
          assert.equal(
            await reading.locator('.mb-chart-value').innerText(),
            value.toLocaleString('en-US') + ' ft³/s',
          );
          const bar = await reading.locator('rect').boundingBox();
          const track = await reading.locator('svg').boundingBox();
          assert(Math.abs(bar.width - track.width * (value / 23600)) < 0.1);
          await reading.click();
          const selected = await page.evaluate(() => globalThis.MapBardStory.selection());
          assert.equal(selected.featureId, id);
          assert.equal(selected.sourceId, 'potomac-' + hidden);
          assert.equal(await row.getAttribute('aria-pressed'), 'true');
          const ring = page.locator('.mb-pick');
          assert.equal(await ring.count(), 1);
          const pane = page.locator('.mb-pane').filter({ has: ring });
          assert.equal(await pane.getAttribute('aria-label'), `${visible}-10-01`);
          const mark = await pane.locator(`circle[data-feature-id="${id}"]`).boundingBox();
          const cue = await ring.boundingBox();
          assert(Math.abs(cue.x + cue.width / 2 - mark.x - mark.width / 2) < 1);
          assert(Math.abs(cue.y + cue.height / 2 - mark.y - mark.height / 2) < 1);
        }
        // A stationary pointer over the returning chart would trigger a fresh hover.
        await page.mouse.move(2, 2);
        await seek(destination);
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
