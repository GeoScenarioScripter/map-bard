// Run after pnpm -r build. Optional argument names a fresh directory to keep screenshots.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { renderCompiled, writeCompiledBundle } from '@mapbard/renderer';
import { resolveTheme } from '@mapbard/knowledge';
import { launchBrowser } from '../../../tests/browser.mjs';
import { buildFirstSlice } from '../../../examples/scripts/build-first-slice.mjs';

const fixture = new URL('../../../fixtures/two-period/', import.meta.url);
const story = JSON.parse(await readFile(new URL('compiled.expected.json', fixture), 'utf8'));
const dataBytes = await Promise.all(
  story.input.resources.map(async ({ id }) => ({
    id,
    bytes: await readFile(new URL('data/' + id + '.geojson', fixture)),
  })),
);
const scene = story.scenes[0];
const unit = story.scales[0].unitLabel;
const inputs = story.input.resources.map(({ id, sha256 }, i) => ({
  sourceId: id,
  featureId: 'p1',
  attribute: 'value',
  label: 'Site One',
  unit,
  sha256,
  url: 'https://example.invalid/source',
  value: JSON.parse(dataBytes[i].bytes).features[0].properties.value,
}));
const calculationId = '__proto__';
const change = inputs[1].value - inputs[0].value;
story.contractVersions = { project: '0.3.0', design: '0.3.0', narrative: '0.3.0' };
story.basemap = { provider: 'none', projection: 'mercator' };
story.evidenceCatalog = {
  [calculationId]: {
    op: 'change',
    value: change,
    unit,
    inputs,
    formula: 'After − before',
    before: inputs[0].value,
    after: inputs[1].value,
    qualifications: ['Synthetic observations <img src="https://example.invalid/probe">'],
    specSha256: 'sha256:' + '0'.repeat(64),
  },
};
scene.title = 'A gain of 60';
scene.narration = '🌐 A synthetic comparison.\r\n\r\nSite One rose from 0 to 60.';
scene.callouts[0].text = scene.annotations[0].text = 'Gain of 60';
story.scales[0].title = 'Gain of 60';
const span = (surface, text, field = 'value') => {
  const number = String(story.evidenceCatalog[calculationId][field]);
  const start = text.indexOf(number);
  return {
    surface,
    calculationId,
    field,
    start,
    end: start + number.length,
    ...(surface === 'legend' ? { scaleId: story.scales[0].id } : { sceneId: scene.id }),
    ...(surface === 'annotation' ? { annotationId: scene.annotations[0].id } : {}),
  };
};
story.evidenceSpans = [
  span('title', scene.title),
  span('narration', scene.narration, 'before'),
  span('narration', scene.narration, 'after'),
  span('annotation', scene.annotations[0].text),
  span('legend', story.scales[0].title),
];
const keep = process.argv[2];
const root = keep ? resolve(keep) : await mkdtemp(join(tmpdir(), 'mb-reader-'));
if (keep) await mkdir(root, { recursive: true });
const browser = await launchBrowser();
try {
  const example = join(root, 'first-slice');
  await buildFirstSlice(example);
  const plain = await browser.newPage();
  await plain.goto(pathToFileURL(join(example, 'index.html')).href);
  await plain.waitForSelector('html[data-mb-state=ready]', { timeout: 10000 });
  assert.equal(
    await plain
      .locator('[src*="tier-evidence"], [href*="style-evidence"], .mb-evidence-chip')
      .count(),
    0,
  );
  assert.equal(await plain.evaluate(() => 'openEvidence' in globalThis.MapBardStory), false);
  await plain.close();
  for (const [preset, phone] of [
    ['editorial-light', false],
    ['night', true],
    ['atlas', true],
    ['newsroom', false],
  ]) {
    const name = preset + (phone ? '-phone' : '-desktop');
    const out = join(root, name);
    story.theme = resolveTheme({ preset });
    const result = renderCompiled(story, { currentInput: story.input, dataBytes, assets: [] });
    assert(result.ok, JSON.stringify(result.diagnostics));
    const written = await writeCompiledBundle(result.value, out);
    assert(written.ok, JSON.stringify(written.diagnostics));
    const viewport = phone ? { width: 390, height: 844 } : { width: 1440, height: 900 };
    const page = await browser.newPage({ viewport, hasTouch: phone, reducedMotion: 'reduce' });
    page.setDefaultTimeout(6500);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.route(/^https?:/i, (route) => {
      errors.push(route.request().url());
      return route.abort();
    });
    if (!phone) {
      await page.goto(pathToFileURL(join(out, 'index.html')).href);
      await page.waitForSelector('html[data-mb-state=ready]');
      assert.equal(await page.evaluate(() => 'openEvidence' in globalThis.MapBardStory), false);
    }
    await page.addInitScript(() => {
      globalThis.MAPBARD_CAPTURE = true;
    });
    await page.goto(pathToFileURL(join(out, 'index.html')).href);
    await page.waitForFunction(
      () =>
        globalThis.MapBardStory || globalThis.document.documentElement.dataset.mbState === 'error',
    );
    assert.equal(await page.locator('html').getAttribute('data-mb-state'), 'ready', String(errors));
    const seek = async (id) =>
      page.evaluate(async (id) => {
        globalThis.MapBardStory.seek(id, 0.5);
        await globalThis.MapBardStory.whenIdle();
      }, id);
    await seek(scene.id);
    const panel = page.locator('.mb-evidence-popover');
    const chips = page.locator('.mb-evidence-chip');
    assert.equal(await chips.count(), 5);
    assert.equal(await page.locator('.scene.is-active .scene-narration p').count(), 2);
    for (const [index, button] of (await chips.all()).entries()) {
      const key = index % 2 ? 'Enter' : 'Space';
      if (phone) await button.tap();
      else {
        await button.focus();
        await page.keyboard.press(key);
      }
      await panel.waitFor({ state: 'visible' });
      assert.equal(await button.getAttribute('aria-expanded'), 'true');
      const box = await panel.boundingBox();
      assert(
        box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= viewport.width &&
          box.y + box.height <= viewport.height,
      );
      if (phone) assert.equal(box.y + box.height, viewport.height);
      assert.equal(
        await panel.locator('h2').textContent(),
        (await button.textContent()) + ' ' + unit,
      );
      assert.equal(await panel.locator('img').count(), 0);
      assert.equal(await panel.locator('a').count(), 2);
      assert(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth));
      assert(await panel.locator('div').evaluate((el) => el.scrollWidth <= el.clientWidth));
      assert.match(await panel.textContent(), /After − before/);
      assert.match(await panel.textContent(), /SHA-256 8cf185014c96/);
      if (phone) await page.touchscreen.tap(5, 5);
      else await page.keyboard.press('Escape');
      await panel.waitFor({ state: 'hidden' });
      assert.equal(await button.getAttribute('aria-expanded'), 'false');
      assert(await button.evaluate((el) => el === el.ownerDocument.activeElement));
    }
    await seek('b');
    await seek(scene.id);
    await page.evaluate(
      (id) => globalThis.MapBardStory.openEvidence(id, 'narration', 1),
      calculationId,
    );
    assert.equal(await panel.locator('h2').textContent(), '60 ' + unit);
    if (keep) await page.screenshot({ path: join(root, name + '.png') });
    await page.evaluate(() => globalThis.MapBardStory.closeEvidence());
    await panel.waitFor({ state: 'hidden' });
    await page.evaluate((id) => globalThis.MapBardStory.openEvidence(id, 'legend'), calculationId);
    await page.setViewportSize({ width: 720, height: 600 });
    await page.waitForFunction(
      () => globalThis.document.querySelector('dialog').getBoundingClientRect().bottom === 600,
    );
    await panel.getByRole('button', { name: 'Close evidence' }).click();
    await panel.waitFor({ state: 'hidden' });
    await page.close();
    assert.deepEqual(errors, []);
    console.log(name + ' · 5 chips, revisit, capture and zero remote requests passed');
  }
} finally {
  await browser.close();
  if (!keep) await rm(root, { recursive: true, force: true });
}
