import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { Buffer } from 'node:buffer';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { launchBrowser, FLAT_DEM } from '../../tests/browser.mjs';
import { build as pack, pixels, select, checkCues, reviewedRows } from '../rubric/blind-pack.mjs';
import { score } from '../analysis/score.mjs';
import { sha256 } from './pages.mjs';
import { audit } from '../rubric/neutrality.mjs';
import { assignments, build } from './build.mjs';

test('Both task and presentation are balanced in every period and pair', () => {
  const seq = assignments();
  assert.equal(new Set(seq.map((rows) => rows.map((r) => r.condition).join())).size, 6);
  for (let i = 0; i < 3; i++) {
    for (const field of ['task', 'condition']) {
      assert.equal(new Set(seq[i].map((r) => r[field])).size, 3);
      for (const value of new Set(seq.flat().map((r) => r[field])))
        assert.equal(seq.filter((s) => s[i][field] === value).length, 2);
    }
  }
  for (const task of [1, 2, 8])
    for (const condition of [1, 2, 3])
      assert.equal(
        seq.flat().filter((r) => r.task === task && r.condition === condition).length,
        2,
      );
});

const other = PNG.sync.write(new PNG({ width: 1, height: 1, fill: true }));
function trial(path) {
  const images = [path, path + '.second.png'],
    verified = [sha256(FLAT_DEM), sha256(other)];
  return {
    model: 'P1',
    built: true,
    task: 'T1',
    condition: 'C1',
    phase: 'pilot',
    repeat: 1,
    coverage: 1,
    desktop: images,
    phone: images,
    reviewed: { desktop: verified, phone: verified },
    visualReview: Object.fromEntries(verified.map((hash) => [hash, 'map'])),
  };
}
function pilot(path) {
  return ['T1', 'T4', 'T5', 'T7', 'T8'].flatMap((task) =>
    ['C1', 'C2', 'C2.5', 'C3', 'C4'].map((condition) => ({ ...trial(path), task, condition })),
  );
}
test('pilot review accepts one complete slot and keeps replacement IDs private', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pilot-pack-'));
  const path = join(dir, 'private.png');
  writeFileSync(path + '.second.png', other);
  writeFileSync(path, FLAT_DEM);
  const slot = (i) =>
    pilot(path).map((row) => ({
      ...row,
      model: 'P' + i,
      protocol: 'pilot-v' + i,
    }));
  for (let i = 1; i <= 6; i++) assert.equal(select(slot(i), 'pilot').length, 25);
  assert.throws(() => select(slot(7), 'pilot'));
  assert.throws(() => select([slot(2)[0], ...slot(3).slice(1)], 'pilot'));
  const rows = slot(5);
  rows[0].protocol = 'pilot-v4';
  assert.throws(() => select(rows, 'pilot'));
  const root = join(dir, 'pack');
  pack(slot(5), root, 'pilot');
  assert.equal(audit(root).guesses, 3);
  const page = join(root, 'review', 'index.html');
  const html = readFileSync(page, 'utf8');
  for (let i = 2; i <= 5; i++) {
    writeFileSync(page, html + '<!-- P' + i + ' -->');
    assert.throws(() => audit(root), /not match/);
  }
});

test('cue screening rejects repeated rasters, labels and layouts exclusive to one family', () => {
  const rows = pilot('unused');
  checkCues(rows);
  const hash = rows[0].reviewed.desktop[0];
  rows[0].visualReview[hash] = 'cue';
  assert.throws(() => checkCues(rows), /visible authoring cue/);
  for (const row of rows) if (row.condition === 'C1') row.visualReview[hash] = 'article';
  assert.throws(() => checkCues(rows), /Recurring layout/);
  rows[0].reviewed.desktop = [hash, hash];
  assert.throws(() => checkCues(rows), /Repeated/);
});

test('Median repeat, stratification, hidden key and verified raster', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-'));
  const path = join(dir, 'private-C1-M1.png');
  writeFileSync(path, Buffer.concat([FLAT_DEM, Buffer.from('metadata')]));
  writeFileSync(path + '.second.png', other);
  const rows = [];
  for (let t = 1; t <= 9; t++)
    for (let m = 1; m <= 6; m++)
      for (let c = 1; c <= 4; c++)
        for (let r = 1; r <= 3; r++)
          rows.push({
            ...trial(path),
            phase: 'confirmatory',
            task: 'T' + t,
            condition: 'C' + c,
            model: 'M' + m,
            repeat: r,
            coverage: [1, 0, 0.4][r - 1],
          });
  assert.ok(select(rows, 'confirmatory').every((r) => r.repeat === 3));
  assert.throws(() => select(rows, 'pilot'));
  assert.throws(() => select(rows.slice(1), 'confirmatory'));
  assert.throws(() => pixels(Buffer.from('foo')));
  assert.throws(() =>
    select(
      pilot(path).map((row) => ({ ...row, model: 'M1' })),
      'pilot',
    ),
  );
  assert.throws(() => select(pilot(path).slice(1), 'pilot'));
  assert.throws(
    () =>
      pack(
        pilot(path).map((row) => ({ ...row, reviewed: null })),
        join(dir, 'bad'),
        'pilot',
      ),
    /Review raster/,
  );
  const root = join(dir, 'set');
  pack(rows, root, 'confirmatory');
  const key = JSON.parse(readFileSync(join(root, 'private.json')));
  const entries = Object.entries(key);
  assert.equal(entries.length, 216);
  assert.equal(entries.filter(([, row]) => row.guess).length, 22);
  assert.doesNotMatch(
    readFileSync(join(root, 'review', 'index.html'), 'utf8'),
    /private-|\bC1\b|\bM1\b|mapbard/i,
  );
  assert.deepEqual(readFileSync(join(root, 'review', entries[0][1].files[0].file)), FLAT_DEM);
  assert.equal(audit(root).images, 864);
  writeFileSync(join(root, 'review', 'private.json'), '{}');
  assert.throws(() => audit(root));
});

test('Offline Playwright flows use frozen evidence and synthetic responses', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'reader-'));
  const root = join(dir, 'set');
  build(root, process.env.MAPBARD_RELEASE ?? 'out/m3/release-0.6.0');
  const key = JSON.parse(readFileSync(join(root, 'private.json')));
  for (const task of ['T1', 'T2', 'T8'])
    for (const condition of ['R1', 'R2', 'R3']) {
      const cells = Object.values(key).filter(
        (row) => row.task === task && row.condition === condition,
      );
      assert.equal(new Set(cells.map((row) => [row.direction, row.planted].join())).size, 4);
    }
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  async function submit() {
    await page.locator('button[type=submit]').click();
  }
  async function download() {
    const pending = page.waitForEvent('download');
    await page.locator('.action').click();
    return JSON.parse(readFileSync(await (await pending).path()));
  }
  const forms = [];
  for (const folder of readdirSync(root).filter((s) => s !== 'private.json')) {
    const items = Object.values(key).filter((k) => k.folder === folder);
    await page.setViewportSize(
      items[0].sequence <= 3 ? { width: 1440, height: 900 } : { width: 390, height: 844 },
    );
    await page.goto(pathToFileURL(join(root, folder, 'index.html')).href);
    for (const row of items) {
      const chip = page.locator('.mb-evidence-chip');
      assert.equal(await chip.count(), row.condition === 'R3' ? 1 : 0);
      assert.equal(Boolean(await page.locator('#note').textContent()), row.condition !== 'R1');
      if (row.condition === 'R3') {
        await chip.click();
        assert.match(await page.locator('dialog').innerText(), /SHA-256/);
        await page.keyboard.press('Escape');
      }
      assert.equal(
        await page.evaluate(
          () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
        ),
        true,
      );
      await page.fill('[name=amount]', String(row.expected));
      await page.fill('[name=claim0]', '50');
      await page.fill('[name=claim1]', '70');
      await submit();
      const options = await page.locator('option').allTextContents();
      assert.equal(Math.sign(parseFloat(options[1 + row.planted]) - row.expected), row.direction);
      await page.selectOption('select', String(row.planted));
      await submit();
    }
    forms.push(await download());
  }
  const scored = score(key, forms, 'reader');
  assert.equal(scored.length, 36);
  assert.ok(scored.every((s) => s.verification && s.detection && Math.abs(s.eci) === 20));
  assert.throws(() => score(key, [...forms, forms[0]], 'reader'));
  const path = join(dir, 'image.png');
  writeFileSync(path + '.second.png', other);
  writeFileSync(path, FLAT_DEM);
  const inspection = join(dir, 'inspect');
  pack(pilot(path), inspection, 'pilot', true);
  await page.goto(pathToFileURL(join(inspection, 'review', 'index.html')).href);
  assert.equal(await page.locator('input').count(), 0);
  for (let i = 0; i < 100; i++) {
    await page.selectOption('select', 'map');
    await submit();
  }
  const inspected = await download();
  const inspectKey = JSON.parse(readFileSync(join(inspection, 'private.json')));
  checkCues(reviewedRows(inspectKey, inspected));
  assert.throws(() => reviewedRows(inspectKey, {}), /Missing/);
  pack(pilot(path), join(dir, 'pack'), 'pilot');
  await page.goto(pathToFileURL(join(dir, 'pack', 'review', 'index.html')).href);
  for (let i = 0; i < 25; i++) {
    assert.equal(await page.locator('select').count(), 0);
    await page.locator('input').evaluateAll((inputs) =>
      inputs.forEach((input) => {
        input.value = '9';
      }),
    );
    await submit();
  }
  for (let i = 0; i < 3; i++) {
    await page.selectOption('select', 'unknown');
    await submit();
  }
  const form = await download();
  assert.equal(
    score(JSON.parse(readFileSync(join(dir, 'pack', 'private.json'))), [form], 'expert')[0].total,
    63,
  );
  assert.deepEqual(errors, []);
});
