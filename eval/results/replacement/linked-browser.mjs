// Container entry point for linked-probe.mjs only. Inspect rendered pixels and DOM.
import { chromium } from 'playwright-core';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { readFileSync } from 'node:fs';
import process from 'node:process';

if (process.cwd() !== '/work') throw Error('Run inside the isolated browser container');
const cities = JSON.parse(readFileSync('raw/2022.geojson', 'utf8')).features;
const frames = [];
const visits = [];

// Use the initial Web Mercator projection of the supplied points as search centers.
// Measure the centers of orange disks and the number of dark outline pixels.
function mark(frame, box, city, dx) {
  const [lon, lat] = cities.find((f) => f.properties.city === city).geometry.coordinates;
  const world = 512 * 2 ** 5.6;
  const merc = (deg) => Math.asinh(Math.tan((deg * Math.PI) / 180));
  const x0 = Math.round(box.x + box.width / 2 + ((lon + 1.9) / 360) * world + dx);
  const y0 = Math.round(
    box.y + box.height / 2 + ((merc(53.2) - merc(lat)) / (2 * Math.PI)) * world,
  );
  let outline = 0,
    n = 0,
    xSum = 0,
    ySum = 0;
  for (let y = y0 - 24; y <= y0 + 24; y++)
    for (let x = x0 - 24; x <= x0 + 24; x++) {
      const i = (frame.width * y + x) * 4;
      const [r, g, b] = frame.data.subarray(i, i + 3);
      if (r - g < 35 || g - b < 4) continue;
      if (r < 150) outline++;
      n++;
      xSum += x;
      ySum += y;
    }
  return { x: Math.round(xSum / n), y: Math.round(ySum / n), pixels: n, outline };
}

async function inspect(browser, width, height) {
  const phone = width === 390;
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: phone,
    hasTouch: phone,
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  const visit = {
    width,
    height,
    input: phone ? 'touch' : 'mouse',
    errors: 0,
    blocked: 0,
    states: [],
  };
  visits.push(visit);
  page.on('pageerror', () => visit.errors++);
  page.on('console', (m) => {
    if (m.type() === 'error') visit.errors++;
  });
  await context.routeWebSocket('**/*', (socket) => {
    visit.blocked++;
    return socket.close();
  });
  await context.route('**/*', (route) => {
    if (/^(file:\/\/\/work\/|data:|blob:)/.test(route.request().url())) return route.continue();
    visit.blocked++;
    return route.abort();
  });
  const maps = page.locator('.maps');
  const chart = page.locator('.chart-wrap');
  const center = (locator) =>
    locator.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const capture = async (state, view) => {
    const png = await page.screenshot();
    frames.push({ width, state, view, png: png.toString('base64') });
    return png;
  };
  async function observe(state, dx) {
    await center(maps);
    await page.waitForTimeout(800);
    const frame = PNG.sync.read(await capture(state, 'maps'));
    const points = [];
    for (const id of ['#map1', '#map2']) {
      const box = await page.locator(id).boundingBox();
      points.push(
        Object.fromEntries(
          ['Nottingham', 'Leeds', 'Birmingham'].map((city) => [city, mark(frame, box, city, dx)]),
        ),
      );
    }
    await center(chart);
    await chart.evaluate((e) => {
      e.scrollLeft = 0;
    });
    await capture(state, 'chart');
    if (phone) {
      await chart.evaluate((e) => {
        e.scrollLeft = e.scrollWidth;
      });
      await capture(state, 'chart-right');
      await chart.evaluate((e) => {
        e.scrollLeft = 0;
      });
    }
    const selected = await page.locator('#selection h3').innerText();
    const activeLine = await page
      .locator('#chart .city-line:has(line[stroke="#b94c30"])')
      .getAttribute('aria-label');
    visit.states.push({ state, selected, activeLine, points });
    await center(maps);
    return points[0].Leeds;
  }
  await page.goto('file:///work/index.html');
  await page.waitForTimeout(2000);
  await observe('initial', 0);
  const box = await page.locator('#map1').boundingBox();
  const x = Math.round(box.x + box.width / 5),
    y = Math.round(box.y + box.height / 2);
  const distance = 42;
  if (phone) {
    const session = await context.newCDPSession(page);
    const touch = (type, x) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: x === undefined ? [] : [{ x, y }],
      });
    await touch('touchStart', x);
    for (let step = 1; step <= 14; step++) {
      await touch('touchMove', x + step * 3);
      await page.waitForTimeout(32);
    }
    await page.waitForTimeout(450);
    await touch('touchEnd');
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + distance, y, { steps: 14 });
    await page.waitForTimeout(450);
    await page.mouse.up();
  }
  const leeds = await observe('pan-first-map', distance);
  if (phone) await page.touchscreen.tap(leeds.x, leeds.y);
  else await page.mouse.click(leeds.x, leeds.y);
  await observe('select-Leeds-on-first-map', distance);
  await center(chart);
  const endpoint = page
    .locator('#chart [aria-label="Birmingham admission rate line"] circle')
    .first();
  if (phone) await endpoint.tap();
  else await endpoint.click();
  await observe('select-Birmingham-on-chart', distance);
  await context.close();
}

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  await inspect(browser, 1440, 900);
  await inspect(browser, 390, 844);
  process.stdout.write(JSON.stringify({ browser: browser.version(), visits, frames }));
} finally {
  await browser.close();
}
