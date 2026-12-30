import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import process from 'node:process';
import { URL, fileURLToPath, pathToFileURL } from 'node:url';
import { Buffer } from 'node:buffer';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { launchBrowser, FLAT_DEM } from '../../tests/browser.mjs';
import { build as pack, pixels, select, checkCues, reviewedRows } from '../rubric/blind-pack.mjs';
import { score } from '../analysis/score.mjs';
import { sha256 } from './pages.mjs';
import { audit } from '../rubric/neutrality.mjs';
import { assignments, build } from './build.mjs';

test('Both task and presentation are balanced in every period, pair and triple', () => {
  const seq = assignments();
  assert.equal(seq.length, 18);
  assert.equal(new Set(seq.map((rows) => rows.map((r) => r.condition).join())).size, 6);
  for (let i = 0; i < 3; i++) {
    for (const field of ['task', 'condition']) {
      assert.equal(new Set(seq[i].map((r) => r[field])).size, 3);
      for (const value of new Set(seq.flat().map((r) => r[field])))
        assert.equal(seq.filter((s) => s[i][field] === value).length, 6);
    }
    for (const task of [1, 2, 8])
      for (const condition of [1, 2, 3])
        assert.equal(
          seq.filter((s) => s[i].task === task && s[i].condition === condition).length,
          2,
        );
  }
  for (const task of [1, 2, 8])
    for (const condition of [1, 2, 3])
      assert.equal(
        seq.flat().filter((r) => r.task === task && r.condition === condition).length,
        6,
      );
});

const other = PNG.sync.write(new PNG({ width: 1, height: 1, fill: true }));
const phone = [2, 3].map((height) => PNG.sync.write(new PNG({ width: 1, height, fill: true })));
function writeFrames(path) {
  writeFileSync(path, FLAT_DEM);
  writeFileSync(path + '.second.png', other);
  phone.forEach((bytes, i) => writeFileSync(path + '.phone' + i + '.png', bytes));
}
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
    phone: phone.map((_, i) => path + '.phone' + i + '.png'),
    reviewed: { desktop: verified, phone: phone.map(sha256) },
    visualReview: Object.fromEntries(
      [...verified, ...phone.map(sha256)].map((hash) => [hash, 'map']),
    ),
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
  writeFrames(path);
  const slot = (i) =>
    pilot(path).map((row) => ({
      ...row,
      model: 'P' + i,
      protocol: 'pilot-v' + i,
    }));
  for (let i = 1; i <= 7; i++) assert.equal(select(slot(i), 'pilot').length, 25);
  assert.throws(() => select(slot(8), 'pilot'));
  assert.throws(() => select([slot(2)[0], ...slot(3).slice(1)], 'pilot'));
  const rows = slot(5);
  rows[0].protocol = 'pilot-v4';
  assert.throws(() => select(rows, 'pilot'));
  const root = join(dir, 'pack');
  pack(slot(7), root, 'pilot');
  assert.equal(audit(root).guesses, 3);
  const page = join(root, 'review', 'index.html');
  const html = readFileSync(page, 'utf8');
  for (let i = 1; i <= 7; i++) {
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

function rehearsal(path) {
  return ['T1', 'T2'].flatMap((task) =>
    ['C1', 'C4'].map((condition) => ({
      ...trial(path),
      task,
      condition,
      model: 'development',
      phase: 'rehearsal',
      coverage: 0,
    })),
  );
}
const answer = { layout: 'sidebar', explicitCue: 'none', chrome: 'none' };
test('rehearsal is development-only, requires both families and cannot issue ratings', () => {
  const rows = rehearsal('unused');
  assert.throws(() => pack(rows, 'unused', 'rehearsal'), /No ratings/);
  const inspect = (runs) => select(runs, 'rehearsal', true);
  assert.equal(inspect([...rows, ...rows.map((r) => ({ ...r, repeat: 2 }))]).length, 8);
  assert.throws(() => inspect(rows.slice(0, 2)), /two development tasks/);
  assert.throws(() => inspect(rows.filter((r) => r.condition === 'C1')), /both families/);
  for (const task of ['T4', 'T5', 'T6', 'T7', 'T8', 'T9'])
    assert.throws(() => inspect([...rows, { ...rows[0], task }]), /Invalid run/);
});

test('independent layout and chrome codes warn on 75/25 skew and exclusive widgets', () => {
  const rows = rehearsal('unused');
  for (const row of rows) {
    const imperative = row.condition === 'C1';
    row.reviewed.desktop.forEach((hash, index) => {
      const exception = row.task === 'T2' && index === 1;
      row.visualReview[hash] = {
        ...answer,
        layout: imperative !== exception ? 'sidebar' : 'overlay',
        chrome: imperative ? 'nav-controls' : 'none',
      };
    });
  }
  const summary = checkCues(rows);
  assert.equal(summary.layouts.desktop.imperative.sidebar, 3);
  assert.equal(summary.layouts.desktop.declarative.sidebar, 1);
  assert.equal(summary.chrome.desktop.imperative['nav-controls'], 4);
  assert.deepEqual(summary.warnings, [
    'Shared but skewed layout: desktop/sidebar',
    'Shared but skewed layout: desktop/overlay',
    'Family-exclusive chrome: desktop/nav-controls',
  ]);
  assert.deepEqual(summary.failures, []);
  const first = rows[0],
    hash = first.reviewed.desktop[0];
  for (const invalid of [
    { ...answer, chrome: 'zoom' },
    { ...answer, note: 12 },
    { ...answer, explicitCue: undefined },
    { ...answer, extra: 'bad' },
    'bogus',
    undefined,
  ]) {
    first.visualReview[hash] = invalid;
    assert.throws(() => checkCues(rows), /invalid visual review/);
  }
  first.visualReview[hash] = 'blank';
  assert.throws(() => checkCues(rows), /Blank frame/);
  first.visualReview[hash] = answer;
  first.missingFrames = [{ view: 'phone', index: 0 }];
  assert.throws(() => checkCues(rows), /Missing frame/);
});

test('v3 screens distance scales by unit system and preserves earlier chrome answers', () => {
  const rows = rehearsal('unused');
  for (const row of rows) {
    const chrome = row.condition === 'C1' ? 'scale-single' : 'scale-dual';
    for (const hash of row.reviewed.phone) row.visualReview[hash] = { ...answer, chrome };
    // The first desktop answer is a v1 string. The second uses v2's generic widget code.
    row.visualReview[row.reviewed.desktop[1]] = { ...answer, layout: 'map', chrome: 'other' };
  }
  const split = checkCues(rows);
  assert.deepEqual(split.warnings, [
    'Family-exclusive chrome: phone/scale-single',
    'Family-exclusive chrome: phone/scale-dual',
  ]);
  assert.equal(split.chrome.phone.imperative['scale-single'], 4);
  assert.equal(split.chrome.phone.declarative['scale-dual'], 4);
  for (const counts of Object.values(split.chrome.desktop)) {
    assert.equal(counts.other, 2);
    assert.equal(
      Object.values(counts).reduce((a, b) => a + b),
      2,
    );
  }
  for (const row of rows)
    for (const hash of row.reviewed.phone)
      row.visualReview[hash] = { ...answer, chrome: 'scale-dual' };
  const shared = checkCues(rows);
  assert.deepEqual(shared.warnings, []);
  for (const counts of Object.values(shared.chrome.phone)) assert.equal(counts['scale-dual'], 4);
});

test('the private CLI reports all cues on failure and binds one answer to every file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cue-screen-'));
  const path = join(dir, 'private.png');
  writeFrames(path);
  const source = rehearsal(path);
  const root = join(dir, 'inspect');
  pack(source, root, 'rehearsal', true);
  const keyPath = join(root, 'private.json'),
    answersPath = join(dir, 'responses.json');
  const key = JSON.parse(readFileSync(keyPath));
  const rows = Object.values(key);
  const answers = {};
  for (const row of rows)
    for (const { file, view } of row.files) {
      answers[file] =
        row.condition === 'C1'
          ? { ...answer, explicitCue: 'branding' }
          : view === 'desktop'
            ? 'cue'
            : 'overlay';
    }
  const cli = (...args) =>
    spawnSync(
      process.execPath,
      [fileURLToPath(new URL('../rubric/blind-pack.mjs', import.meta.url)), ...args],
      { encoding: 'utf8' },
    );
  writeFileSync(answersPath, JSON.stringify(answers));
  const failed = cli('--cues', keyPath, answersPath);
  assert.equal(failed.status, 1);
  const report = JSON.parse(failed.stdout);
  assert.equal(report.layouts.desktop.declarative.unclassified, 4);
  assert.equal(report.failures.filter((f) => f.includes('authoring cue')).length, 12);
  assert.equal(report.failures.filter((f) => f.includes('Recurring layout')).length, 3);
  for (const file of Object.keys(answers)) answers[file] = 'map';
  writeFileSync(answersPath, JSON.stringify(answers));
  const passed = cli('--cues', keyPath, answersPath);
  assert.equal(passed.status, 0);
  assert.deepEqual(JSON.parse(passed.stdout).failures, []);
  const runs = join(dir, 'runs.json');
  writeFileSync(runs, JSON.stringify(source));
  assert.match(cli(runs, join(dir, 'ratings'), 'pilot', keyPath, answersPath).stderr, /No ratings/);
  assert.throws(() => reviewedRows(key, { ...answers, unknown: 'map' }), /Unexpected/);
  delete answers[rows[0].files[0].file];
  assert.throws(() => checkCues(reviewedRows(key, answers)), /Missing/);
  rows[0].files[0].file = rows[1].files[0].file;
  assert.throws(() => reviewedRows(key, answers), /duplicate/);
  rows[0].files.shift();
  assert.throws(() => reviewedRows(key, answers), /Missing inspection file/);
});

test('offline Playwright round-trip saves v3 scale codes without scores or phone overflow', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'inspection-ui-'));
  const path = join(dir, 'private.png');
  writeFrames(path);
  const root = join(dir, 'inspect');
  pack(rehearsal(path), root, 'rehearsal', true);
  const { images, guesses } = audit(root);
  assert.equal(images, 16);
  assert.equal(guesses, 0);
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(5000);
  await page.goto(pathToFileURL(join(root, 'review', 'index.html')).href);
  assert.equal(await page.locator('select[required]').count(), 3);
  assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), 390);
  assert.equal(await page.locator('input[type=number]').count(), 0);
  const controls = ['nav-controls', 'scale-single', 'scale-dual', 'other'];
  for (let i = 0; i < images; i++) {
    await page.selectOption('[name=layout]', 'sidebar');
    await page.selectOption('[name=explicitCue]', 'none');
    await page.selectOption('[name=chrome]', controls[i % controls.length]);
    assert.equal(await page.evaluate(() => globalThis.document.documentElement.scrollWidth), 390);
    if (i === 0) await page.fill('[name=note]', 'Unbranded compass');
    await page.locator('button[type=submit]').click();
  }
  const pending = page.waitForEvent('download');
  await page.locator('.action').click();
  const inspected = JSON.parse(readFileSync(await (await pending).path()));
  const key = JSON.parse(readFileSync(join(root, 'private.json')));
  const values = Object.values(inspected);
  assert.deepEqual(values[0], { ...answer, chrome: 'nav-controls', note: 'Unbranded compass' });
  assert.deepEqual(values[1], { ...answer, chrome: 'scale-single' });
  assert.deepEqual(values[2], { ...answer, chrome: 'scale-dual' });
  assert.deepEqual(values[3], { ...answer, chrome: 'other' });
  assert.deepEqual(checkCues(reviewedRows(key, inspected)).warnings, []);
});

test('blind raters have independent orders and can resume and scrub both strips', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'replay-'));
  const path = join(dir, 'image.png');
  writeFrames(path);
  const root = join(dir, 'pack');
  pack(pilot(path), root, 'pilot');
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const orders = [];
  for (let i = 0; i < 2; i++) {
    const page = await browser.newPage({ offline: true });
    await page.goto(pathToFileURL(join(root, 'review', 'index.html')).href);
    const state = () =>
      page.evaluate(() =>
        JSON.parse(globalThis.localStorage.getItem(globalThis.localStorage.key(0))),
      );
    const start = await state();
    orders.push(start.order);
    assert.equal(new Set(start.order).size, 25);
    assert.equal(await page.locator('input[type=range]').count(), 2);
    const first = await page.locator('article img').first().getAttribute('src');
    await page.getByRole('button', { name: 'Replay' }).first().click();
    await page.waitForFunction(
      (file) => globalThis.document.querySelector('article img').getAttribute('src') !== file,
      first,
      { timeout: 5000 },
    );
    await page.locator('input[type=number]').evaluateAll((fields) =>
      fields.forEach((field) => {
        field.value = '5';
      }),
    );
    await page.locator('button[type=submit]').click();
    await page.reload();
    const after = await state();
    assert.equal(after.index, 1);
    assert.equal(after.responses[0].id, start.order[0]);
    assert.equal(after.rater, start.rater);
    assert.deepEqual(after.order, start.order);
    await page.close();
  }
  assert.notDeepEqual(orders[0], orders[1]);
  assert.deepEqual([...orders[0]].sort(), [...orders[1]].sort());
});

test('Median repeat, stratification, hidden key and verified raster', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-'));
  const path = join(dir, 'private-C1-M1.png');
  writeFrames(path);
  writeFileSync(path, Buffer.concat([FLAT_DEM, Buffer.from('metadata')]));
  const rows = [];
  const sample = trial(path);
  for (const [view, start] of [
    ['desktop', 4],
    ['phone', 7],
  ])
    for (let i = start; i < start + 3; i++) {
      const file = path + view + i + '.png';
      const data = PNG.sync.write(new PNG({ width: 1, height: i, fill: true }));
      writeFileSync(file, data);
      sample[view].push(file);
      sample.reviewed[view].push(sha256(data));
      sample.visualReview[sha256(data)] = 'map';
    }
  for (let t = 1; t <= 31; t++)
    for (let m = 1; m <= 10; m++)
      for (let c = 1; c <= 4; c++)
        for (let r = 1; r <= 3; r++)
          rows.push({
            ...sample,
            phase: 'confirmatory',
            task: 'T' + t,
            condition: 'C' + c,
            model: 'M' + m,
            repeat: r,
            coverage: [1, 0, 0.4][r - 1],
          });
  const calibration = rows
    .filter((r) => /^T[123]$/.test(r.task) && r.condition === 'C1' && r.repeat === 1)
    .slice(0, 18)
    .map((r) => ({ ...r, phase: 'calibration' }));
  assert.equal(select(calibration, 'calibration').length, 18);
  assert.throws(() => select(calibration.slice(0, 9), 'calibration'));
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
  assert.equal(entries.length, 1240);
  assert.equal(entries.filter(([, row]) => row.guess).length, 124);
  assert.doesNotMatch(
    readFileSync(join(root, 'review', 'index.html'), 'utf8'),
    /private-|\bC1\b|\bM1\b|\bM10\b|mapbard/i,
  );
  assert.deepEqual(readFileSync(join(root, 'review', entries[0][1].files[0].file)), FLAT_DEM);
  assert.equal(audit(root).images, 12400);
  writeFileSync(join(root, 'review', 'private.json'), '{}');
  assert.throws(() => audit(root));
});

test('Offline Playwright flows use frozen evidence and synthetic responses', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'reader-'));
  const root = join(dir, 'set');
  await build(root, process.env.MAPBARD_RELEASE ?? 'out/m3/release-0.6.2');
  const key = JSON.parse(readFileSync(join(root, 'private.json')));
  for (const task of ['T1', 'T2', 'T8'])
    for (const condition of ['R1', 'R2', 'R3']) {
      const cells = Object.values(key).filter(
        (row) => row.task === task && row.condition === condition,
      );
      assert.equal(new Set(cells.map((row) => [row.direction, row.planted].join())).size, 4);
      assert.equal(new Set(cells.map((row) => row.imageSha256)).size, 1);
      assert.equal(cells.filter((r) => r.planted).length, cells.length / 2);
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
      items[0].sequence <= 9 ? { width: 1440, height: 900 } : { width: 390, height: 844 },
    );
    await page.goto(pathToFileURL(join(root, folder, 'index.html')).href);
    for (const row of items) {
      const chip = page.locator('.mb-evidence-chip');
      assert.equal(await chip.count(), row.condition === 'R3' ? 1 : 0);
      assert.equal(Boolean(await page.locator('#note').textContent()), row.condition === 'R2');
      assert.equal(
        await page.locator('img').evaluate(async (image) => {
          await image.decode();
          return image.naturalWidth;
        }),
        920,
      );
      assert.equal(Math.sign(row.shown - row.expected), row.planted ? row.direction : 0);
      assert.ok(
        (await page.locator('.scene-narration').textContent()).includes(
          row.shown.toLocaleString('en-US'),
        ),
      );
      await page.fill('[name=amount]', String(row.expected));
      await page.fill('[name=claim0]', '50');
      await page.fill('[name=claim1]', '70');
      await page.selectOption('[name=check]', 'Record');
      if (row.condition === 'R3') {
        await submit();
        assert.match(await page.locator('[role=alert]').textContent(), /Open the highlighted/);
        await chip.click();
        const text = await page.locator('dialog').innerText();
        assert.match(text, /SHA-256/);
        assert.ok(text.includes(row.expected.toLocaleString('en-US')));
        await page.keyboard.press('Escape');
      } else {
        await page.locator('summary').click();
        await page.locator('pre').waitFor();
      }
      assert.equal(
        await page.evaluate(
          () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
        ),
        true,
      );
      await submit();
      await page.selectOption('select', String(row.planted));
      await submit();
    }
    assert.equal(await page.locator('section article').count(), 3);
    forms.push(await download());
  }
  const scored = score(key, forms, 'reader');
  assert.equal(scored.length, 108);
  assert.ok(scored.every((s) => s.verification && s.detection && Math.abs(s.eci) === 20));
  assert.ok(
    scored.every(
      (s) =>
        s.attention &&
        s.visibleMs > 0 &&
        (s.condition === 'R3' ? s.popoverOpens === 1 : s.sourceOpens === 1),
    ),
  );
  const invalid = globalThis.structuredClone(forms[0]);
  invalid.responses[0].visibleMs = -1;
  assert.throws(() => score(key, [invalid], 'reader'), /telemetry/);
  assert.throws(() => score(key, [...forms, forms[0]], 'reader'));
  const path = join(dir, 'image.png');
  writeFrames(path);
  const inspection = join(dir, 'inspect');
  pack(pilot(path), inspection, 'pilot', true);
  await page.goto(pathToFileURL(join(inspection, 'review', 'index.html')).href);
  assert.equal(await page.locator('input[type=number]').count(), 0);
  for (let i = 0; i < 100; i++) {
    await page.selectOption('[name=layout]', 'map');
    await page.selectOption('[name=explicitCue]', 'none');
    await page.selectOption('[name=chrome]', 'none');
    await submit();
  }
  const inspected = await download();
  const inspectKey = JSON.parse(readFileSync(join(inspection, 'private.json')));
  checkCues(reviewedRows(inspectKey, inspected));
  assert.throws(() => checkCues(reviewedRows(inspectKey, {})), /Missing/);
  pack(pilot(path), join(dir, 'pack'), 'pilot');
  await page.goto(pathToFileURL(join(dir, 'pack', 'review', 'index.html')).href);
  for (let i = 0; i < 25; i++) {
    assert.equal(await page.locator('select').count(), 0);
    await page.locator('input[type=number]').evaluateAll((inputs) =>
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
  const panel = JSON.parse(readFileSync(join(dir, 'pack', 'private.json')));
  assert.equal(score(panel, [form], 'expert')[0].total, 63);
  const last = panel[form.responses.at(-1).id];
  last.metadataOnly = true;
  assert.throws(() => score(panel, [form], 'expert'), /No ratings/);
  delete last.metadataOnly;
  last.phase = 'rehearsal';
  assert.throws(() => score(panel, [form], 'expert'), /No ratings/);
  assert.deepEqual(errors, []);
});
