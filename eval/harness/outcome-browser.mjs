// The browser worker receives only a static site. Never mount evaluation keys here.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import process from 'node:process';
import { URL } from 'node:url';

const viewports = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
};

async function localServer(root) {
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const file = await realpath(join(root, pathname === '/' ? 'index.html' : pathname));
      if (!file.startsWith(root + sep) || !(await stat(file)).isFile()) throw Error();
      const bytes = await readFile(file);
      res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' });
      res.end(bytes);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
  return server;
}

// Use rendered text ranges. Skip CSS-hidden, transparent, off-screen and
// obscured text. Hit tests detect overlays even if they contain no text.
function inspectDOM() {
  const { document, innerWidth: w, innerHeight: h, getComputedStyle, NodeFilter } = globalThis;
  const visible = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const rect = (r) => [r.left, r.top, r.right, r.bottom].map(Math.round);
  const inside = (r) =>
    r.right > 0 && r.bottom > 0 && r.left < w && r.top < h && r.width > 0 && r.height > 0;
  const prior = new Map();
  const groups = new Map(),
    boxes = [],
    collisions = [],
    overflow = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (
      !node.textContent.trim() ||
      !visible(el) ||
      el.closest('script,style,title,desc,noscript,template') ||
      getComputedStyle(el).color === 'rgba(0, 0, 0, 0)'
    )
      continue;
    let block = el.closest(
      'p,li,h1,h2,h3,h4,h5,h6,td,th,dt,dd,figcaption,button[aria-pressed],svg text',
    );
    if (!block) {
      block = el;
      while (block.parentElement && /^(inline|contents)/.test(getComputedStyle(block).display))
        block = block.parentElement;
    }
    const range = document.createRange();
    const words = [];
    for (const word of node.textContent.matchAll(/\S+/g)) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      const r = range.getBoundingClientRect();
      if (!inside(r)) continue;
      if (r.left < -1 || r.right > w + 1) overflow.push({ word: word[0], rect: rect(r) });
      const x = (r.left + r.right) / 2,
        y = (r.top + r.bottom) / 2;
      if (x < 0 || x >= w || y < 0 || y >= h) continue;
      const top = document.elementFromPoint(x, y);
      const occluded =
        top &&
        !el.contains(top) &&
        !top.contains(el) &&
        getComputedStyle(el).pointerEvents !== 'none';
      if (occluded) {
        if (!document.querySelector('dialog[open],[role="dialog"]:not([hidden])'))
          collisions.push({ word: word[0], by: top.tagName, rect: rect(r) });
        continue;
      }
      for (const other of boxes) {
        if (other.block === block) continue;
        const b = other.r;
        const area =
          Math.max(0, Math.min(r.right, b.right) - Math.max(r.left, b.left)) *
          Math.max(0, Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top));
        if (area > 0.2 * Math.min(r.width * r.height, b.width * b.height))
          collisions.push({ word: word[0], by: other.word, rect: rect(r) });
      }
      boxes.push({ block, r, word: word[0] });
      words.push(word[0]);
    }
    if (!words.length) continue;
    const surface = el.closest('dialog,[role=dialog],[role=tooltip],[popover]')
      ? 'popover'
      : el.closest('svg,table,figure,[role=graphics-document],[role=img],button[aria-pressed]')
        ? 'chart'
        : 'prose';
    if (!groups.has(block)) groups.set(block, { surface, text: '' });
    const previous = prior.get(block);
    const next = boxes[boxes.length - words.length].r;
    const adjacent =
      previous && Math.abs(previous.right - next.left) < 1 && Math.abs(previous.top - next.top) < 3;
    groups.get(block).text += (adjacent ? '' : ' ') + words.join(' ');
    prior.set(block, boxes.at(-1).r);
  }
  const canvases = [];
  for (const canvas of document.querySelectorAll('canvas')) {
    const r = canvas.getBoundingClientRect();
    if (!visible(canvas) || !inside(r)) continue;
    const points = [];
    // Sample the composited viewport, including WebGL with preserveDrawingBuffer=false.
    for (let y = 6; y < h; y += 12)
      for (let x = 6; x < w; x += 12) {
        if (x < r.left || x >= r.right || y < r.top || y >= r.bottom) continue;
        const hit = document.elementFromPoint(x, y);
        if (
          hit === canvas ||
          (getComputedStyle(canvas).pointerEvents === 'none' && hit?.contains(canvas))
        )
          points.push([x, y]);
      }
    canvases.push({ rect: rect(r), points });
  }
  return {
    blocks: [...groups.values()].map((b) => ({ ...b, text: b.text.trim() })),
    collisions,
    overflow,
    canvases,
    scrollY: globalThis.scrollY,
  };
}

async function canvasStats({ canvases, png }) {
  const bitmap = new globalThis.Image();
  bitmap.src = 'data:image/png;base64,' + png;
  await bitmap.decode();
  const canvas = globalThis.document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const g = canvas.getContext('2d');
  g.drawImage(bitmap, 0, 0);
  const rgba = g.getImageData(0, 0, bitmap.width, bitmap.height).data;
  return canvases.map(({ rect, points }) => {
    const colors = new Map();
    for (const [x, y] of points) {
      const i = (y * bitmap.width + x) * 4;
      const color = ((rgba[i] >> 3) << 10) + ((rgba[i + 1] >> 3) << 5) + (rgba[i + 2] >> 3);
      colors.set(color, (colors.get(color) ?? 0) + 1);
    }
    const samples = points.length,
      mode = Math.max(0, ...colors.values());
    return {
      rect,
      samples,
      colors: colors.size,
      drawnShare: samples ? (samples - mode) / samples : null,
    };
  });
}

async function frames(page, scroll) {
  return page.evaluate(async (scroll) => {
    const { document, requestAnimationFrame } = globalThis;
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
    const height = document.scrollingElement.scrollHeight - globalThis.innerHeight;
    let last;
    const intervals = [];
    for (let i = 0; i <= 300; i++) {
      if (scroll)
        globalThis.scrollTo({ top: (Math.max(0, i - 60) / 240) * height, behavior: 'instant' });
      const now = await new Promise((ok) => requestAnimationFrame(ok));
      if (i > 60) intervals.push(now - last);
      last = now;
    }
    const sorted = [...intervals].sort((a, b) => a - b);
    return {
      renderer,
      intervals,
      p99: sorted[Math.ceil(sorted.length * 0.99) - 1],
      hz: Math.round(1000 / sorted[120]),
      height,
    };
  }, scroll);
}

async function sample(browser, decoder, url, viewport, options, result) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
    isMobile: viewport.width === 390,
    hasTouch: viewport.width === 390,
  });
  const page = await context.newPage();
  const protocol = new URL(url).protocol,
    origin = new URL(url).origin;
  const obs = { protocol, viewport, errors: [], requests: [], interactions: [], loaded: false };
  result.visits.push(obs);
  const fail = (e) => obs.errors.push(String(e));
  page.on('pageerror', fail);
  page.on('console', (message) => {
    if (message.type() === 'error') fail(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) fail(response.status() + ' ' + response.url());
  });
  context.on('requestfailed', (r) => {
    if (r.failure()?.errorText !== 'net::ERR_ABORTED') fail(r.failure()?.errorText + ' ' + r.url());
  });
  await context.routeWebSocket(/.*/, (socket) => {
    obs.requests.push(socket.url());
    return socket.close();
  });
  await context.route('**/*', async (route) => {
    const target = new URL(route.request().url());
    if (
      (target.protocol === 'file:' &&
        protocol === 'file:' &&
        target.href.startsWith(new URL('.', url).href)) ||
      (protocol === 'http:' && target.origin === origin) ||
      ['data:', 'blob:'].includes(target.protocol)
    )
      return route.continue();
    obs.requests.push(target.href);
    return route.abort();
  });
  try {
    const response = await page.goto(url, { timeout: 15000 });
    await page.waitForTimeout(500);
    obs.loaded =
      (!response || response.ok()) &&
      (await page.evaluate(() => !!globalThis.document.body?.childElementCount));
    if (!obs.loaded) return;
    if (options.hardware && protocol === 'file:') {
      const blank = await context.newPage();
      const control = await frames(blank, false);
      await blank.close();
      await page.bringToFront();
      const story = await frames(page, true);
      const eligible =
        !!story.renderer &&
        story.renderer === control.renderer &&
        !/swiftshader|llvmpipe|software|basic render/i.test(story.renderer) &&
        control.hz >= 120 &&
        story.height > 0;
      result.frames.push({
        viewport,
        control,
        story,
        blankControlP99: control.p99,
        netP99: story.p99 - control.p99,
        eligible,
        pass: eligible ? story.p99 <= 16.7 : null,
      });
    }
    const stops = await page.evaluate(() => {
      const { document, innerHeight, scrollY } = globalThis;
      const max = document.scrollingElement.scrollHeight - innerHeight;
      const points = new Set([0, max]);
      for (let i = 1; i < 6; i++) points.add(Math.round((max * i) / 6));
      for (const el of document.querySelectorAll('section,article,[role=region]')) {
        const r = el.getBoundingClientRect();
        if (r.height >= innerHeight * 0.35)
          points.add(
            Math.round(Math.min(max, Math.max(0, scrollY + r.top + (r.height - innerHeight) / 2))),
          );
      }
      return [...points].sort((a, b) => a - b);
    });
    if (stops.length > 48) throw Error('Excessive scene count, needs review');
    const seen = new Set();
    async function capture(state) {
      await page.waitForTimeout(state === 'rest' || state === 'scroll' ? 300 : 150);
      const data = await page.evaluate(inspectDOM);
      const png = (await page.screenshot({ timeout: 8000, scale: 'css' })).toString('base64');
      data.canvases = await decoder.evaluate(canvasStats, { canvases: data.canvases, png });
      result.captures.push({
        protocol,
        viewport,
        state,
        ...data,
        ...(options.screens ? { png } : {}),
      });
    }
    for (const top of protocol === 'http:' ? [0] : stops) {
      await page.evaluate((top) => globalThis.scrollTo({ top, behavior: 'instant' }), top);
      await capture(top === 0 ? 'rest' : 'scroll');
      if (protocol === 'http:') continue;
      const controls = await page
        .locator(
          '[aria-haspopup=dialog],[popovertarget],summary,[role=slider],input[type=range],button[aria-pressed],[tabindex][aria-label*="pan" i],[role="application"][tabindex],button:has-text("Evidence"),button:has-text("Source")',
        )
        .all();
      for (const [idx, control] of controls.entries()) {
        const box = await control.boundingBox({ timeout: 1000 }).catch(() => null);
        if (
          !box ||
          !box.width ||
          !box.height ||
          box.y + box.height / 2 < 0 ||
          box.y + box.height / 2 >= viewport.height
        )
          continue;
        const meta = await control.evaluate((el) => ({
          label: el.getAttribute('aria-label') || el.innerText,
          slider: el.matches(
            '[role=slider],input[type=range],[tabindex][aria-label*="pan" i],[role="application"][tabindex]',
          ),
          chart: el.matches('[aria-pressed]'),
          summary: el.matches('summary'),
          section: [...globalThis.document.querySelectorAll('section')].indexOf(
            el.closest('section'),
          ),
        }));
        const key = JSON.stringify([idx, meta]);
        if (
          !(await control.evaluate((el) => {
            const r = el.getBoundingClientRect();
            return el.contains(
              globalThis.document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2),
            );
          }))
        )
          continue;
        if (seen.has(key) || (meta.chart && !(await control.locator('svg').count()))) continue;
        if (seen.size >= 80) throw Error('Interaction cap exceeded');
        seen.add(key);
        try {
          // Compare rendered state, excluding focus and pointer CSS. An event
          // delivered to a dead control is not proof of a working interaction.
          const state = (el) =>
            JSON.stringify({
              value: el.value,
              pressed: el.getAttribute('aria-pressed'),
              expanded: el.getAttribute('aria-expanded'),
              now: el.getAttribute('aria-valuenow'),
              open: el.closest('details')?.open,
              dialogs: [...globalThis.document.querySelectorAll('dialog[open],[role=dialog]')]
                .filter((d) => d.getClientRects().length)
                .map((d) => d.innerText),
            });
          const before = await control.evaluate(state);
          if (meta.slider) await control.press('ArrowRight', { timeout: 1300 });
          else await control.click({ timeout: 1300 });
          await capture(meta.slider ? 'comparison' : meta.chart ? 'chart' : 'popover');
          const after = await control
            .evaluate(state, undefined, { timeout: 1300 })
            .catch(() => null);
          if (meta.slider) await control.press('ArrowLeft', { timeout: 1300 });
          else if (meta.chart || meta.summary) await control.click({ timeout: 1300 });
          else await page.keyboard.press('Escape');
          obs.interactions.push({
            label: meta.label,
            ok: true,
            capture: result.captures.length - 1,
            stateChanged: after === null ? null : before !== after,
          });
        } catch (error) {
          obs.interactions.push({ label: meta.label, ok: false, error: String(error) });
          await page.keyboard.press('Escape');
        }
      }
    }
    obs.visible = result.captures.some(
      (c) =>
        c.protocol === protocol &&
        c.viewport === viewport &&
        (c.blocks.length > 0 || c.canvases.some((x) => x.drawnShare > 0)),
    );
    // Optional development checks run after the standard captures, while the
    // same offline request guard and error reporting still cover the page.
    if (options.afterVisit)
      obs.probes = await options.afterVisit(page, viewport, result.captures, inspectDOM);
  } catch (error) {
    fail(error);
  } finally {
    await context.close();
  }
}

export async function capturePublication(publication, options = {}) {
  const root = await realpath(publication);
  const index = await realpath(join(root, 'index.html'));
  if (!index.startsWith(root + sep)) throw Error('index outside publication');
  const browser = await chromium.launch({
    executablePath: process.env.MAPBARD_CHROME_PATH || undefined,
    args: options.hardware ? [] : ['--enable-unsafe-swiftshader'],
  });
  try {
    const result = { browser: browser.version(), visits: [], frames: [], captures: [] };
    const decoder = await browser.newPage();
    const server = await localServer(root);
    try {
      for (const viewport of viewports) {
        for (const url of [
          pathToFileURL(index).href,
          'http://127.0.0.1:' + server.address().port + '/index.html',
        ])
          await sample(browser, decoder, url, viewport, options, result);
      }
    } finally {
      server.close();
    }
    const boot = result.visits.every((v) => v.loaded && v.visible && !v.errors.length);
    const offline = result.visits.every((v) => !v.requests.length);
    if (!boot || !offline)
      for (const measurement of result.frames) {
        measurement.eligible = false;
        measurement.pass = null;
      }
    return { ...result, boot, offline };
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { screens: { type: 'boolean' } },
  });
  process.stdout.write(JSON.stringify(await capturePublication(positionals[0], values)));
}
