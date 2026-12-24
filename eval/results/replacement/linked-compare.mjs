// Supplemental T8-C4 check. Run only via linked-probe.mjs in its offline container.
import process from 'node:process';
import { chromium } from 'playwright-core';

if (process.cwd() !== '/work') throw Error('Expected the isolated publication mount');
const visits = [];
const frames = [];
const north = 'E08000021'; // Newcastle upon Tyne
const south = 'E06000023'; // Bristol
const leeds = 'E08000035';

async function inspect(browser, width, height) {
  const phone = width === 390;
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: phone,
    hasTouch: phone,
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  });
  const visit = {
    width,
    height,
    input: phone ? 'touch' : 'mouse',
    errors: 0,
    blocked: 0,
    states: [],
  };
  visits.push(visit);
  await context.routeWebSocket('**/*', (socket) => {
    visit.blocked++;
    return socket.close();
  });
  await context.route('**/*', (route) => {
    if (/^(file:\/\/\/work\/|data:|blob:)/.test(route.request().url())) return route.continue();
    visit.blocked++;
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', () => visit.errors++);
  page.on('console', (event) => {
    if (event.type() === 'error') visit.errors++;
  });
  await page.goto('file:///work/index.html');
  await page.locator('html[data-mb-state="ready"]').waitFor();
  await page
    .locator('.scene[data-scene-id="compare"]')
    .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const panels = page.locator('.mb-comparison[data-mode="synced"] .mb-pane');
  await panels.nth(1).locator('.mb-marks circle').first().waitFor();
  const row = (id) => page.locator('.mb-chart-row[data-feature-id="' + id + '"]');
  // Only scroll the narrative card. Keep the same camera, scene and page position.
  async function showRow(id) {
    await row(id).evaluate((el) => {
      const card = el.closest('.scene-card');
      const rect = el.getBoundingClientRect();
      card.scrollTop +=
        rect.y - card.getBoundingClientRect().y + (rect.height - card.clientHeight) / 2;
    });
  }
  async function capture(state) {
    await page.waitForTimeout(450);
    const positions = await panels.evaluateAll((panes) =>
      panes.map((pane) => {
        const box = pane.getBoundingClientRect();
        const center = (el) => {
          const rect = el.getBoundingClientRect();
          return [rect.x + rect.width / 2 - box.x, rect.y + rect.height / 2 - box.y];
        };
        const marks = [...pane.querySelectorAll('.mb-marks circle')];
        const ring = pane.querySelector('.mb-pick');
        return {
          period: pane.querySelector('.mb-period').textContent,
          centers: Object.fromEntries(marks.map((el) => [el.dataset.featureId, center(el)])),
          ring: ring && center(ring),
        };
      }),
    );
    const selected = await page
      .locator('.mb-chart-row[aria-pressed=true]')
      .evaluateAll((buttons) =>
        buttons.map((el) => ({ id: el.dataset.featureId, label: el.getAttribute('aria-label') })),
      );
    visit.states.push({ state, selected, positions });
    const png = (await page.screenshot()).toString('base64');
    frames.push({ width, state, png });
  }
  async function drag(index, distance) {
    const box = await panels.nth(index).boundingBox();
    const x = Math.round(box.x + box.width / 4),
      y = Math.round(box.y + box.height / 2);
    if (phone) {
      const session = await context.newCDPSession(page);
      const send = (type, offset) =>
        session.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: offset === undefined ? [] : [{ x: x + offset, y }],
        });
      await send('touchStart', 0);
      for (let i = 1; i <= 7; i++) await send('touchMove', (distance * i) / 7);
      await send('touchEnd');
      await session.detach();
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + distance, y, { steps: 7 });
      await page.mouse.up();
    }
  }
  async function pick(index, id) {
    await showRow(id);
    const mark = panels.nth(index).locator('.mb-marks circle[data-feature-id="' + id + '"]');
    const box = await mark.boundingBox();
    const xy = [box.x + box.width / 2, box.y + box.height / 2];
    if (phone) await page.touchscreen.tap(...xy);
    else await page.mouse.click(...xy);
    await capture('select-' + id + '-on-map-' + (index + 1));
  }
  await showRow(north);
  await capture('initial');
  await drag(0, 42);
  await capture('drag-first-right-42');
  await drag(1, -42);
  await capture('drag-second-left-42');
  await pick(0, north);
  await pick(1, south);
  await showRow(leeds);
  if (phone) await row(leeds).tap();
  else await row(leeds).click();
  await capture('select-' + leeds + '-on-chart');
  await context.close();
}

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  await inspect(browser, 1440, 900);
  await inspect(browser, 390, 844);
  process.stdout.write(
    JSON.stringify({
      capturedAt: new Date().toISOString(),
      browser: browser.version(),
      visits,
      frames,
    }),
  );
} finally {
  await browser.close();
}
