import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { launchBrowser, VIEWPORTS } from 'mapbard';
import { foundation, repo, prepare, idle, visit } from '../scripts/v4-probe.mjs';

const station = 'USGS-01638500';
const read = async (file) => JSON.parse(await readFile(file, 'utf8'));
const write = (file, data) => writeFile(file, JSON.stringify(data));
const selection = (page) => page.evaluate(() => globalThis.MapBardStory.selection());
const geometry = (page) =>
  page.evaluate(() => ({
    panels: globalThis.MapBardStory.panels(),
    marks: globalThis.MapBardStory.symbols(),
  }));

async function fourPanels(root) {
  const manifest = await read(join(root, 'mapbard.json'));
  const story = await read(join(root, 'story.json'));
  const previous = manifest.resources.data.at(-1);
  const next = {
    ...previous,
    id: 'trial-3',
    path: 'data/trial-3.geojson',
    observationLabel: 'Trial 3',
    attribution: {
      label: 'Synthetic test',
      qualification: 'Repeats trial 2 to test four panel layout',
    },
  };
  manifest.resources.data.push(next);
  await write(join(root, next.path), await read(join(root, previous.path)));
  const scene = story.scenes.find((s) => s.id === 'trials');
  scene.layers.push({ ...scene.layers.at(-1), id: 'marks-3', sourceId: next.id });
  scene.comparison.panels.unshift({ id: 'panel-3', layerId: 'marks-3' });
  scene.chart.layerIds.unshift('marks-3');
  story.sharedScales
    .find((s) => s.id === 'mass')
    .members.push({
      sceneId: 'trials',
      layerId: 'marks-3',
      sourceId: next.id,
      observationLabel: 'Trial 3',
    });
  await write(join(root, 'mapbard.json'), manifest);
  await write(join(root, 'story.json'), story);
}

async function open(browser, project, viewport, run) {
  const { width, height, isMobile = false } = viewport;
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: isMobile ? 2 : 1,
    isMobile,
    hasTouch: isMobile,
    reducedMotion: isMobile ? 'reduce' : 'no-preference',
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.route(/^https?:/, (route) => {
    errors.push(route.request().url());
    return route.abort();
  });
  try {
    await page.goto(project.url);
    await page.waitForSelector('html[data-mb-state=ready]');
    await page.evaluate(() => globalThis.document.fonts.ready);
    await idle(page);
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

test('Phone sheets dock only on column layouts through 640 CSS pixels', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'mapbard-sheet-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const browser = await launchBrowser();
  t.after(() => browser.close());
  for (const [layout, folder] of [
    ['sidecar', 'examples/projects/potomac-evidence'],
    ['split', 'fixtures/visual/gallery-comparison'],
    ['chapter', 'fixtures/visual/gallery-chapter'],
    ['overlay-cards', 'fixtures/visual/gallery-maplibre'],
    ['full-bleed', 'fixtures/visual/gallery-evidence'],
  ]) {
    const project = await prepare(join(repo, folder), join(root, layout), async (dir) => {
      if (layout !== 'overlay-cards') return;
      const path = join(dir, 'mapbard.json');
      await write(path, { ...(await read(path)), layout });
    });
    const docked = ['sidecar', 'split', 'chapter'].includes(layout);
    await open(browser, project, { width: 390, height: 844 }, async (page) => {
      assert.equal(await page.locator('html').getAttribute('data-mb-layout'), layout);
      const session = await page.context().newCDPSession(page);
      await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } });
      for (const width of [390, 640, 641]) {
        await page.setViewportSize({ width, height: 844 });
        await visit(page, project.story.scenes[0].id);
        const card = page.locator('.scene.is-active .scene-card');
        const box = await card.boundingBox();
        const rail = await page.locator('#mb-rail').boundingBox();
        assert.equal(
          await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
          width,
        );
        assert(await card.evaluate((el) => el.scrollWidth === el.clientWidth));
        if (width > 640) {
          assert(box.x > 0 && box.y + box.height < 844);
          if (layout !== 'full-bleed') assert(rail.x >= box.x + box.width, layout);
          continue;
        }
        const gutter = docked ? 0 : 12;
        assert.deepEqual(
          [box.x, box.width, box.y + box.height],
          [gutter, width - gutter * 2, 844 - gutter],
        );
        assert(box.height <= 844 * 0.42 + 1);
        const controls = page.locator(
          '#mb-rail, #mb-motion-toggle:visible, .maplibregl-ctrl-scale, .maplibregl-ctrl-attrib:visible, .mb-divider',
        );
        for (const control of await controls.all()) {
          const bounds = await control.boundingBox();
          assert(bounds.y + bounds.height <= box.y, layout);
        }
        if (docked) {
          assert.deepEqual(
            await card.evaluate((el) => {
              const css = globalThis.getComputedStyle(el);
              return [
                css.paddingBottom,
                css.borderRadius,
                css.borderLeftWidth,
                css.borderRightWidth,
                css.borderBottomWidth,
              ];
            }),
            ['34px', '0px', '0px', '0px', '0px'],
          );
          for (const panel of await page.locator('.mb-intro-panel').all())
            assert.equal((await panel.boundingBox()).x, 12);
        }
      }
    });
  }
});

async function touchDrag(page, x, y, dx, dy, abort = false) {
  const session = await page.context().newCDPSession(page);
  try {
    const send = (type, t) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: t === null ? [] : [{ x: x + t * dx, y: y + t * dy }],
      });
    await send('touchStart', 0);
    for (let i = 1; i <= 6; i++) await send('touchMove', i / 6);
    await send(abort ? 'touchCancel' : 'touchEnd', null);
  } finally {
    await session.detach();
  }
}

async function swipe(page, phone) {
  await visit(page, 'swipe');
  const row = page.locator('.mb-chart-row[data-feature-id="' + station + '"]');
  for (const year of [2024, 2025]) {
    const { features } = await read(join(foundation, 'data/potomac-' + year + '-10-01.geojson'));
    for (const { id, properties: p } of features) {
      const button = page.locator('.mb-chart-row[data-feature-id="' + id + '"]');
      const label = await button.getAttribute('aria-label');
      const exact = p.daily_mean_discharge.toLocaleString('en-US') + ' ft³/s';
      assert(label.includes(p.station_name) && label.includes(p.station_day + ', ' + exact));
      const reading = button.locator('.mb-chart-reading[data-source-id="potomac-' + year + '"]');
      assert.equal(await reading.locator('.mb-chart-value').innerText(), exact);
      assert(await reading.isVisible());
    }
  }
  await row.hover();
  assert.equal((await selection(page)).featureId, station);
  await page.mouse.move(2, 2);
  assert.equal(await selection(page), null);
  await row.focus();
  assert.equal((await selection(page)).pinned, false);
  await page.keyboard.press('Enter');
  const pinned = await selection(page);
  assert.equal(pinned.pinned, true);
  const initial = await geometry(page);
  const mark = initial.marks.find((m) => m.featureId === station);
  const divider = page.locator('.mb-divider');
  await divider.focus();
  const start = await page.evaluate(() => globalThis.scrollY);
  for (const key of ['Home', 'End', 'Home']) {
    await page.keyboard.press(key);
    const left = key === 'End';
    assert(
      await divider.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const grip = globalThis.getComputedStyle(el, '::after');
        const x = box.left + parseFloat(grip.left);
        const middle = x + parseFloat(grip.width) / 2;
        const map = globalThis.MapBardStory.panels()[0].bounds;
        return (
          globalThis.getComputedStyle(el).outlineStyle === 'none' &&
          grip.outlineStyle === 'solid' &&
          parseFloat(grip.outlineWidth) > 0 &&
          x >= map.x &&
          x + parseFloat(grip.width) <= map.x + map.width &&
          grip.content.includes('Drag') &&
          globalThis.document.elementFromPoint(middle, box.bottom - 25) === el
        );
      }),
      'only the grip should show focus, stay on the map and accept input at both endpoints',
    );
    assert.deepEqual(await selection(page), pinned);
    assert.equal(await page.locator('.mb-pick').count(), 1);
    assert.equal(
      await page.locator('.mb-period[data-visible=true]').innerText(),
      left ? '2024-10-01' : '2025-10-01',
    );
    assert.deepEqual(await row.locator('.mb-chart-value').allInnerTexts(), [
      '23,600 ft³/s',
      '2,020 ft³/s',
    ]);
  }
  const area = initial.panels[0].bounds;
  const cut = Math.floor(((mark.x - area.x) * 100) / area.width);
  await page.evaluate((n) => {
    const slider = globalThis.document.querySelector('.mb-divider');
    for (let i = 0; i < n; i++)
      slider.dispatchEvent(new globalThis.KeyboardEvent('keydown', { key: 'ArrowRight' }));
  }, cut);
  assert.deepEqual((await geometry(page)).marks, initial.marks);
  assert.equal(await page.evaluate(() => globalThis.scrollY), start);
  assert.equal(
    await page.evaluate(({ x, y }) => globalThis.document.elementFromPoint(x, y)?.className, mark),
    'mb-divider',
  );
  await page.keyboard.press('Escape');
  assert.equal(await selection(page), null);
  if (phone) await page.touchscreen.tap(mark.x, mark.y);
  else await page.mouse.click(mark.x, mark.y);
  assert.equal((await selection(page)).featureId, station);
  assert.equal((await selection(page)).pinned, true);
  const x = area.x + (area.width * cut) / 100,
    y = mark.y;
  const percent = async () => Number(await divider.getAttribute('aria-valuenow'));
  if (phone) {
    await touchDrag(page, x, y, 48, 0, true);
    assert.equal(await percent(), cut);
    await touchDrag(page, x, y, 48, 0);
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 48, y, { steps: 6 });
    await page.mouse.up();
  }
  assert((await percent()) > cut);
  assert.equal(await page.evaluate(() => globalThis.scrollY), start);
  if (phone) {
    await touchDrag(page, x + 48, y, 0, -64);
    await page.waitForFunction((start) => globalThis.scrollY > start, start);
  }
  const fraction = await percent();
  const before = page.viewportSize();
  await page.setViewportSize({ ...before, width: before.width - 28 });
  await page.waitForFunction(
    (width) => globalThis.MapBardStory.panels()[0]?.bounds.width !== width,
    area.width,
  );
  await idle(page);
  assert.equal(await percent(), fraction);
  const resized = await geometry(page);
  const point = resized.marks.find((m) => m.featureId === station);
  const panel = resized.panels.find(
    (p) => point.x >= p.clip.x && point.x < p.clip.x + p.clip.width,
  );
  await page.keyboard.press('Escape');
  if (phone) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  assert.equal((await selection(page)).panelId, panel.id);
  await page.setViewportSize(before);
  await idle(page);
}

async function synced(page) {
  await visit(page, 'synced');
  const first = await geometry(page);
  const aligned = async () => {
    const { panels, marks } = await geometry(page);
    assert.equal(panels.length, 2);
    const [a, b] = panels.map((p) =>
      marks.find((m) => m.panelId === p.id && m.featureId === station),
    );
    const drift = Math.hypot(
      a.x - panels[0].bounds.x - (b.x - panels[1].bounds.x),
      a.y - panels[0].bounds.y - (b.y - panels[1].bounds.y),
    );
    assert(drift <= 1, 'Projection drift ' + drift);
    return a.x;
  };
  const original = await aligned();
  for (const [index, panel] of first.panels.entries()) {
    const { x, y, width, height } = panel.bounds;
    const pane = page.locator('.mb-pane').nth(index);
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width / 2 + 20, y + height / 2 + 8, { steps: 4 });
    await page.mouse.up();
    await idle(page);
    assert((await aligned()) > original + 10);
    await pane.focus();
    await page.mouse.wheel(0, -120);
    await page.waitForFunction((x) => globalThis.MapBardStory.symbols()[0].x > x, original + 21);
    await idle(page);
    await aligned();
    await page.keyboard.press('Home');
    await idle(page);
    assert(Math.abs((await aligned()) - original) < 1);
    const mark = first.marks.find((m) => m.panelId === panel.id && m.featureId === station);
    await page.mouse.click(mark.x, mark.y);
    assert.equal((await selection(page)).panelId, panel.id);
    await page.keyboard.press('Escape');
  }
  // Wait for both the layout and the peer map. Idle checks the actual map
  // projections at every station, while aligned checks the displayed marks.
  const before = page.viewportSize();
  const width = first.panels[0].bounds.width;
  await page.setViewportSize({ ...before, width: before.width - 28 });
  await page.waitForFunction(
    (width) => globalThis.MapBardStory.panels()[0]?.bounds.width < width,
    width,
  );
  await idle(page);
  await aligned();
  await visit(page, 'slope');
  await page.setViewportSize(before);
  await visit(page, 'synced');
  assert(Math.abs((await aligned()) - original) < 1);
}

async function cycles(page, t) {
  const samples = [];
  await visit(page, 'slope');
  // Count disposed MapLibre peers, outstanding interval timers and active
  // document listeners added with the visit's abort signal.
  await page.evaluate(() => {
    const w = globalThis;
    const counts = (w.probe = { removed: 0, listeners: 0 });
    const proto = w.maplibregl.Map.prototype;
    const remove = proto.remove;
    proto.remove = function (...args) {
      counts.removed++;
      return remove.apply(this, args);
    };
    const add = w.document.addEventListener;
    w.document.addEventListener = function (type, callback, options) {
      if (options?.signal) {
        counts.listeners++;
        options.signal.addEventListener('abort', () => counts.listeners--, { once: true });
      }
      return add.call(this, type, callback, options);
    };
    const intervals = new Set();
    const start = w.setInterval,
      stop = w.clearInterval;
    w.setInterval = (...args) => {
      const id = start(...args);
      intervals.add(id);
      return id;
    };
    w.clearInterval = (id) => {
      intervals.delete(id);
      stop(id);
    };
    w.probeState = () => ({ ...counts, intervals: intervals.size });
  });
  for (let i = 0; i < 20; i++) {
    samples.push(await visit(page, 'synced'));
    assert.equal(await page.locator('.maplibregl-map').count(), 2);
    assert.equal(await selection(page), null);
    samples.push(await visit(page, 'trials'));
    assert.equal(await page.locator('.maplibregl-map').count(), 1);
    assert.equal(await page.locator('.mb-local-copy').count(), 3);
    assert.deepEqual(await page.evaluate(() => globalThis.probeState()), {
      removed: i + 1,
      listeners: 1,
      intervals: 0,
    });
    assert.deepEqual(await page.locator('.mb-period').allInnerTexts(), [
      'Trial 3',
      'Trial 2',
      'Trial 1',
      'Trial 0',
    ]);
  }
  t.diagnostic('Maximum idle after 20 mount cycles ' + Math.max(...samples).toFixed(1) + ' ms');
  await visit(page, 'slope');
  assert.equal(await page.locator('.mb-pane,.mb-local-copy').count(), 0);
  await page.locator('.mb-chart-row').first().focus();
  assert.equal((await selection(page)).sceneId, 'slope');
  await page.locator('[data-chapter-id="chapter:swipe"]').evaluate((el) => el.scrollIntoView());
  await page.waitForFunction(() => globalThis.MapBardStory.chapterId() === 'chapter:swipe');
  assert.deepEqual(await geometry(page), { panels: [], marks: [] });
  await page.locator('.mb-chapter.is-active button').click();
  await idle(page);
  assert.equal(await selection(page), null);
  assert.equal(await page.locator('.mb-divider').getAttribute('aria-valuenow'), '50');
  await visit(page, 'synced');
  await page.locator('.mb-peer canvas').evaluate((canvas) => {
    canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
  });
  await page.waitForSelector('html[data-mb-state=error]');
  assert.match(await page.locator('[role=alert]').innerText(), /WebGL context lost/);
  await assert.rejects(idle(page), /WebGL context lost/);
}

test(
  'V4 reader gestures, clipping and repeated comparison visits',
  { timeout: 180000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), 'mapbard-v4-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const browser = await launchBrowser();
    t.after(() => browser.close());
    const project = await prepare(foundation, join(root, 'stress'), fourPanels);
    for (const viewport of VIEWPORTS)
      await open(browser, project, viewport, async (page) => {
        await swipe(page, viewport.isMobile);
        await synced(page);
        if (!viewport.isMobile) await cycles(page, t);
      });
    for (const name of ['gallery-comparison', 'gallery-chapter']) {
      const folder = join(repo, 'fixtures/visual', name);
      const gallery = await prepare(folder, join(root, name));
      for (const viewport of VIEWPORTS)
        await open(browser, gallery, viewport, async (page) => {
          for (const scene of gallery.story.scenes) {
            await visit(page, scene.id);
            assert.equal(
              (await geometry(page)).panels.length,
              scene.comparison?.panels.length ?? 0,
            );
            if (scene.chart) {
              await page.locator('.mb-chart-row').first().focus();
              await page.keyboard.press('Enter');
              assert.equal((await selection(page)).pinned, true);
              await page.keyboard.press('Escape');
              assert.equal(await selection(page), null);
            }
          }
        });
    }
  },
);
