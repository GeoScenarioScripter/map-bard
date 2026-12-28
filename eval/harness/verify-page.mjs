import { chromium } from 'playwright-core';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';

const observations = [];
if (existsSync('index.html')) {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height },
        deviceScaleFactor: 1,
        isMobile: width === 390,
        hasTouch: width === 390,
      });
      const errors = [],
        logs = [];
      page.on('console', (m) => {
        const entry = m.type() + ' ' + m.text().slice(0, 1000);
        if (logs.length < 50) logs.push(entry);
        if (m.type() === 'error' && errors.length < 50) errors.push(entry);
      });
      page.on('pageerror', (e) => errors.length < 50 && errors.push(e.message.slice(0, 1000)));
      page.on('requestfailed', (req) => {
        if (errors.length < 50 && !/^https?:/.test(req.url()))
          errors.push(
            'request failed ' +
              req.url().slice(0, 500) +
              ' ' +
              (req.failure()?.errorText ?? 'failed'),
          );
      });
      await page.route(/^(?:https?|wss?):/i, (route) => {
        if (errors.length < 50)
          errors.push('offline request ' + route.request().url().slice(0, 500));
        return route.abort();
      });
      let dom = null,
        screen = null;
      try {
        await page.goto(pathToFileURL(resolve('index.html')).href, { timeout: 15000 });
        await page.waitForTimeout(2500);
        dom = await page.evaluate(() => ({
          text: globalThis.document.body.innerText.slice(0, 1024),
          innerWidth: globalThis.innerWidth,
          canvases: globalThis.document.querySelectorAll('canvas').length,
        }));
        screen = (await page.screenshot({ timeout: 8000 })).toString('base64');
      } catch (e) {
        errors.push(e.message);
      }
      observations.push({ width, height, errors, logs, dom, screen });
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
process.stdout.write(
  JSON.stringify({
    ok: observations.length === 2 && observations.every((o) => o.errors.length === 0),
    observations,
    missing: !existsSync('index.html'),
  }),
);
