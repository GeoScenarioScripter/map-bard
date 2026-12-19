import './three.smoke.mjs';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, copyFile, mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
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
