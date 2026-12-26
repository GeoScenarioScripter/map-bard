// Optional Playwright pass over a built atlas. Screenshots stay outside the publication.
/* global document, innerWidth */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from 'mapbard';
import { editions } from '../atlas/editions.mjs';

const root = resolve(process.argv[2] ?? 'out/atlas');
const out = resolve(process.argv[3] ?? 'out/atlas-review');
await mkdir(out, { recursive: true });
const browser = await launchBrowser();
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  await page.route(/^https?:/, (route) => {
    errors.push(route.request().url());
    return route.abort();
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  for (const [width, height] of [
    [1440, 900],
    [768, 1024],
    [390, 844],
    [320, 720],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(pathToFileURL(join(root, 'index.html')).href);
    await page.evaluate(() => document.fonts.ready);
    const links = await page
      .locator('.gallery a')
      .evaluateAll((nodes) => nodes.map((a) => a.getAttribute('href')));
    assert.deepEqual(
      links,
      editions.map(({ id }) => id + '/index.html'),
    );
    const read = page.locator('article:visible .read');
    const buttons = page.locator('nav button');
    for (const [index, link] of links.entries()) {
      assert.equal(await read.getAttribute('href'), link);
      const ok = await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.images].every((el) => el.complete && el.naturalWidth > 0) &&
          document.querySelector('.feature nav').getBoundingClientRect().top >
            document.querySelector('article:not([hidden]) .read').getBoundingClientRect().bottom,
      );
      assert.ok(ok, `Cover ${link} at ${width}px has a missing image or layout overflow`);
      if (index === 0) await page.screenshot({ path: join(out, `cover-${width}.png`) });
      await buttons.last().click();
    }
    await buttons.first().press('ArrowLeft');
    assert.equal(await read.getAttribute('href'), links.at(-1));
    await page.locator('header a').click();
    await page.screenshot({ path: join(out, `collection-${width}.png`) });
    console.log(`Checked ${links.length} covers at ${width} × ${height}`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
