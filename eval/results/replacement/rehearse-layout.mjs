import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { compileProject, loadProjectV3, refreshProjectLockV3 } from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { renderCompiled, writeCompiledBundle } from '@mapbard/renderer';
import { kit, runtime } from '../../harness/broker.mjs';
import { external, hash, json, save, stage } from '../../harness/inputs.mjs';
import { capturePublication } from '../../harness/outcome-browser.mjs';
import * as references from '../../harness/references.mjs';
import { pixels } from '../../rubric/blind-pack.mjs';
import { sequence } from './audit-pack.mjs';

// These maps exercise responsive placement and inspectable values. They are
// development excerpts, never authored trial cells or substitutes for scores.
const topics = {
  T1: {
    title: 'Gauges along the Potomac',
    file: '2025',
    attribute: 'daily_mean_discharge',
    unit: 'ft³/s',
    credit: 'USGS',
    place: (p) => p.station_name,
    subject: 'Daily mean flow',
    period: '2025-10-01',
    key: 'Dots mark gauges.',
    context:
      'The average covers a local calendar day. Catchments overlap, so adding gauges would count water twice.',
    qualification: 'River regulation can affect these readings.',
    zoom: 7.4,
  },
  T2: {
    title: 'Moving between states',
    file: 'flows',
    attribute: 'movers',
    unit: 'people',
    credit: 'U.S. Census Bureau',
    place: (p) => p.origin + ' to ' + p.destination,
    subject: 'Estimated interstate movers',
    period: '2024 ACS',
    key: 'Lines join population centers.',
    context:
      'The survey compares current residence with a year earlier for people aged one or older.',
    qualification: 'Estimates have sampling error. Lines show no travel route.',
    zoom: 2.1,
  },
  T3: {
    title: 'Wind on the Allegheny Front',
    file: 'turbines',
    attribute: 'capacity_mw',
    unit: 'MW',
    credit: 'USWTDB',
    place: (p) => p.p_name,
    subject: 'Rated capacity per turbine',
    period: 'USWTDB v9.1',
    key: 'Dots mark approximate sites.',
    context:
      'These are individual machines. Comparing them cannot tell us how much repowering changed output.',
    qualification: 'Actual power output varies with wind conditions.',
    zoom: 7.8,
  },
};
const placements = ['beside', 'over'];
const arms = ['C1', 'C4'];
const widths = { desktop: 1440, phone: 390 };

export function development(task) {
  assert(typeof task === 'string' && Object.hasOwn(topics, task), 'Development tasks T1–T3 only');
  return topics[task];
}

function excerpt(task, work) {
  const topic = development(task);
  const data = json(join(work, 'raw', topic.file + '.geojson'));
  const states = json(join(work, 'raw', 'states.geojson'));
  const lines = task === 'T2';
  const cases = lines
    ? [
        'california-to-texas',
        'california-to-nevada',
        'california-to-arizona',
        'new-york-to-new-jersey',
      ].map((id) => data.features.find((f) => f.id === id))
    : [...data.features, data.features[0]];
  const observations = cases.map(({ id, properties: p, geometry }, i) => ({
    id,
    title: topic.place(p),
    value: p[topic.attribute],
    center: lines ? geometry.coordinates[1] : geometry.coordinates,
    zoom: topic.zoom + (i === 3 && !lines ? -0.9 : 0),
    note: p.source_qualification ?? topic.qualification,
    claim: 'value-' + i,
  }));
  return { topic, observations, data, states, lines };
}

function checked(result) {
  assert(result.ok, JSON.stringify(result.diagnostics));
  return result.value;
}

async function declarative(work, site, placement, { topic, observations, lines, states }) {
  const { title, credit, attribute, unit, subject, key, qualification } = topic;
  const resource = (id, file, label, attributes) => ({
    id,
    kind: 'geojson',
    path: 'raw/' + file + '.geojson',
    crs: 'EPSG:4326',
    featureId: { method: 'geojson-id', scope: 'source' },
    attributes,
    attribution: { label },
  });
  const values = resource('measure', topic.file, credit, [
    {
      name: attribute,
      observedType: 'number',
      inferredLevel: 'ratio',
      level: 'ratio',
      role: 'quantity',
      unit,
    },
  ]);
  values.attribution.qualification = topic.period + '. ' + qualification;
  const boundaries = resource('states', 'states', 'Census TIGERweb', []);
  const formatVersion = '0.3.0';
  save(join(work, 'mapbard.json'), {
    formatVersion,
    id: 'field-notes',
    title,
    intent: topic.period + ' · ' + subject + ' (' + unit + '). ' + credit + '. ' + key,
    basemap: { provider: 'none' },
    theme: { preset: placement === 'over' ? 'newsroom' : lines ? 'night' : 'atlas' },
    layout: placement === 'beside' ? 'sidecar' : 'overlay-cards',
    resources: { data: [boundaries, values], media: [] },
  });
  save(join(work, 'story.json'), {
    formatVersion,
    sharedScales: [],
    calculations: observations.map(({ id, claim }) => ({
      id: claim,
      op: 'value',
      sourceId: 'measure',
      featureId: id,
      attribute,
    })),
    scenes: observations.map(({ title, center, zoom, note, claim }, i) => ({
      id: 'scene-' + i,
      title,
      camera: { center, zoom },
      annotations: [],
      narration:
        subject +
        ' · {{bind:' +
        claim +
        '|precision=' +
        (unit === 'MW' ? 1 : 0) +
        '}}. ' +
        note +
        ' ' +
        key +
        ' ' +
        credit +
        ' · Census TIGERweb. ' +
        topic.context,
      layers: [
        {
          id: 'boundaries',
          sourceId: 'states',
          technique: states.features[0].geometry.type.endsWith('LineString') ? 'line' : 'fill',
          constant: { color: lines ? '#567789' : '#abc8c4', opacity: 0.55 },
        },
        {
          id: 'observations',
          sourceId: 'measure',
          technique: lines ? 'line' : 'point',
          constant: {
            color: lines && placement === 'beside' ? '#ffce69' : '#aa3b19',
            ...(lines ? {} : { radius: 10 }),
          },
        },
      ],
    })),
  });
  checked(await refreshProjectLockV3(work));
  const loaded = checked(await loadProjectV3(work));
  const compiled = checked(compileProject(loaded, STAGE1_CAPABILITIES, { offline: true }));
  const publication = checked(
    renderCompiled(compiled, {
      currentInput: loaded.input,
      dataBytes: loaded.dataBytes,
      assets: loaded.resolvedAssets,
    }),
  );
  checked(await writeCompiledBundle(publication, site));
}

// The browser specimen uses only classic scripts and the supplied vendor kit.
function display({ topic, observations, data, states, lines }) {
  const { document, maplibregl } = globalThis;
  const get = (selector) => document.querySelector(selector);
  const map = new maplibregl.Map({
    container: 'map',
    center: observations[0].center,
    zoom: topic.zoom,
    attributionControl: false,
    style: {
      version: 8,
      sources: { sites: { type: 'geojson', data }, states: { type: 'geojson', data: states } },
      layers: [
        { id: 'paper', type: 'background', paint: { 'background-color': '#e9eee9' } },
        {
          id: 'outlines',
          source: 'states',
          type: 'line',
          paint: { 'line-color': '#829798', 'line-width': 1.5 },
        },
        lines
          ? {
              id: 'flows',
              source: 'sites',
              type: 'line',
              paint: { 'line-color': '#126f76', 'line-width': 2 },
            }
          : {
              id: 'locations',
              source: 'sites',
              type: 'circle',
              paint: {
                'circle-color': '#9d462a',
                'circle-radius': 9,
                'circle-stroke-color': 'white',
                'circle-stroke-width': 2,
              },
            },
      ],
    },
  });
  map.scrollZoom.disable();
  for (const unit of ['metric', 'imperial'])
    map.addControl(new maplibregl.ScaleControl({ unit }), 'top-right');
  const dialog = get('dialog');
  let current;
  function show() {
    const index = Math.min(
      observations.length - 1,
      Math.max(0, Math.floor(globalThis.scrollY / globalThis.innerHeight)),
    );
    if (index === current) return;
    current = index;
    const { title, value, note, center, zoom, id } = observations[index];
    const amount = value.toLocaleString('en-US') + ' ' + topic.unit;
    get('small').textContent = topic.title;
    get('h1').textContent = title;
    get('span').textContent = topic.subject;
    get('button').textContent = amount;
    get('p').textContent = note;
    get('footer').textContent = topic.key + ' ' + topic.credit + ' · Census TIGERweb';
    get('dialog p').textContent = [
      topic.credit,
      topic.period,
      title,
      id,
      topic.attribute,
      amount,
      note,
      topic.context,
    ].join(' · ');
    const overlap = document.body.classList.contains('over') && globalThis.innerWidth <= 640;
    map.jumpTo({
      center,
      zoom,
      padding: { bottom: overlap ? Math.round(globalThis.innerHeight * 0.4) : 0 },
    });
  }
  get('button').onclick = () => dialog.showModal();
  get('dialog button').onclick = () => dialog.close();
  globalThis.addEventListener('scroll', show);
  globalThis.addEventListener('resize', () => {
    map.resize();
    current = undefined;
    show();
  });
  show();
}

function imperative(site, placement, sample) {
  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Field observations</title><link rel="stylesheet" href="vendor/maplibre-gl.css">
<style>
@font-face{font-family:Inter;src:url(vendor/inter.woff2)}
@font-face{font-family:Serif;src:url(vendor/source-serif-4.woff2)}
*{box-sizing:border-box}
body{margin:0;height:500vh;color:#15393c;font:18px/1.5 Inter,sans-serif}
#map,main{position:fixed;inset:0}
.beside #map{right:32%}
main,dialog{padding:38px;background:#fffdf6;color:inherit;border:0;box-shadow:0 6px 25px #0f28282b}
.beside main{left:68%;display:flex;flex-direction:column;justify-content:center}
.over main{inset:34px auto auto 34px;width:390px;border-radius:19px}
h1{font:650 38px/1.05 Serif,serif;margin:.38em 0}
small{color:#9d462a;font-weight:650;text-transform:uppercase;letter-spacing:.08em;font-size:13px}
button{display:block;cursor:pointer;color:inherit;font:680 1.2em Inter,sans-serif;padding:5px 0;border:0;border-bottom:2px solid #9d462a;background:none}
footer{font-size:14px;color:#3a595c}
dialog{width:min(430px,90%);border-radius:12px;overflow-wrap:anywhere}
@media(max-width:640px){
body{font-size:16px;line-height:1.4}
.beside #map{right:0;bottom:38vh}
.beside main,.over main{inset:auto 0 0;width:auto;height:38vh;padding:20px;overflow:auto}
.over main{inset:auto 12px 12px;background:#fffdf6f5}
h1{font-size:27px}
p{margin:.6em 0}
small{font-size:12px}
}
</style>
<body class="${placement}"><div id="map"></div>
<main><small></small><h1></h1><span></span><button aria-haspopup="dialog"></button><p></p><footer></footer></main>
<dialog aria-label="Evidence"><p></p><button>Close</button></dialog>
<script src="vendor/maplibre-gl.js"></script><script src="vendor/maplibre-gl-worker.js"></script><script src="vendor/worker.js"></script>
<script src="derived/data.js"></script><script>(${display})(window.sample)</script></body></html>`;
  writeFileSync(join(site, 'index.html'), html);
  mkdirSync(join(site, 'derived'));
  writeFileSync(join(site, 'derived/data.js'), 'window.sample=' + JSON.stringify(sample) + ';');
  return Buffer.byteLength(html);
}

async function generate(task, root, kitRoot, arm, placement) {
  development(task);
  assert(arms.includes(arm) && placements.includes(placement));
  const work = join(root, [task, arm, placement].join('-'));
  stage(task, work);
  const site = join(work, 'site');
  if (arm === 'C1') mkdirSync(site);
  const docs = references.withReference(kit(arm, kitRoot, arm === 'C1' ? site : work), arm, 'v2');
  assert(docs['layout-brief.md'] && docs['guide.md'].includes(docs['layout-brief.md']));
  save(join(work, 'reference.json'), docs);
  const sample = excerpt(task, work);
  let htmlBytes;
  if (arm === 'C1') htmlBytes = imperative(site, placement, sample);
  else await declarative(work, site, placement, sample);
  return { work, site, docs, htmlBytes };
}

function visible(c, topic) {
  const text = c.blocks.map((b) => b.text).join(' ');
  return text.includes(topic.credit) && text.includes(topic.unit);
}

// Require two standalone distance labels, not unit mentions in the story.
function assertScales(labels) {
  assert(
    labels.some((s) => /^\d+(?:\.\d+)?\s+(?:m|km)$/.test(s)) &&
      labels.some((s) => /^\d+(?:\.\d+)?\s+(?:ft|mi)$/.test(s)),
    'Expected visible metric and imperial distance scales',
  );
}

function assertStory(c, topic) {
  assertScales(c.blocks.map((b) => b.text));
  assert.deepEqual(c.overflow, []);
  assert(
    visible(c, topic) && c.blocks.some((b) => b.text.includes(topic.subject)),
    'Missing visible prose, unit or source',
  );
}

function horizontalOverflow() {
  const { document, innerWidth } = globalThis;
  const dialog = document.querySelector('dialog[open]');
  return Math.max(
    document.documentElement.scrollWidth - innerWidth,
    document.body.scrollWidth - innerWidth,
    dialog ? dialog.scrollWidth - dialog.clientWidth : 0,
  );
}

// File captures precede HTTP at each width. Revisit the exact sampled stops
// on both transports without introducing extra frames into the review pool.
export function probeEvidence(task) {
  const topic = development(task);
  return async (page, viewport, captures, inspectDOM) => {
    const pair = sequence(captures, viewport.width, (c) =>
      hash(pixels(Buffer.from(c.png, 'base64'))),
    );
    const probes = [];
    const trigger = page.locator(
      'main > [aria-haspopup=dialog], .scene.is-active [aria-haspopup=dialog]',
    );
    const dialog = page.locator('dialog[open]');
    const timeout = 3000;
    for (const frame of pair) {
      assert(frame?.state === 'scroll', 'Need two distinct interior scroll captures');
      await page.evaluate(
        (top) => globalThis.scrollTo({ top, behavior: 'instant' }),
        frame.scrollY,
      );
      await page.waitForTimeout(300);
      const observed = await page.evaluate(inspectDOM);
      assert.equal(observed.scrollY, frame.scrollY);
      assertStory(observed, topic);
      assertScales(await page.locator('.maplibregl-ctrl-scale:visible').allInnerTexts());
      assert.equal(await page.evaluate(horizontalOverflow), 0, 'Horizontal document overflow');
      const amount = await trigger.innerText({ timeout });
      assert(
        amount.includes(topic.unit) && frame.blocks.some((b) => b.text.includes(amount)),
        'Unexpected observation',
      );
      await trigger.click({ timeout });
      await dialog.waitFor({ state: 'visible', timeout });
      const text = await dialog.innerText({ timeout });
      assert(
        text.includes(amount) && text.includes(topic.credit),
        'Missing evidence value or credit',
      );
      assert.equal(await page.evaluate(horizontalOverflow), 0, 'Horizontal dialog overflow');
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached', timeout }).catch((cause) => {
        throw Error('Escape did not dismiss evidence', { cause });
      });
      probes.push({ scrollY: frame.scrollY, amount, dismissed: true });
    }
    return probes;
  };
}

export function verifyOutcome(task, outcome) {
  const topic = development(task);
  assert.equal(outcome.boot, true, JSON.stringify(outcome.visits));
  assert.equal(outcome.offline, true);
  assert.equal(outcome.visits.length, 4);
  for (const c of outcome.captures) assert.deepEqual(c.overflow, []);
  const selected = choose(task, outcome.captures);
  for (const [view, width] of Object.entries(widths))
    for (const protocol of ['file:', 'http:']) {
      const matches = (c) =>
        c.viewport.width === width &&
        c.viewport.height === (width === 390 ? 844 : 900) &&
        c.protocol === protocol;
      const visit = outcome.visits.find(matches);
      assert(visit?.loaded && visit.visible, 'Missing browser visit');
      assert.deepEqual(visit.errors, []);
      assert.deepEqual(visit.requests, []);
      assert.deepEqual(
        visit.probes?.map((p) => p.scrollY),
        selected[view].map((c) => c.scrollY),
      );
      assert(
        visit.probes.every((p) => p.dismissed === true),
        'Escape did not dismiss evidence',
      );
      const rest = outcome.captures.find((c) => matches(c) && c.state === 'rest');
      assert(
        rest && visible(rest, topic) && rest.canvases.some((c) => c.drawnShare > 0),
        'Incomplete opening ' + task + ' ' + width,
      );
      // The worker also checks all visible controls throughout the file story.
      if (protocol === 'file:') {
        assert(visit.interactions.length > 0, 'No evidence controls');
        for (const i of visit.interactions) {
          const c = outcome.captures[i.capture];
          assert(
            i.ok && i.stateChanged && matches(c) && c.state === 'popover',
            'Inactive evidence',
          );
          assert(
            visible({ blocks: c.blocks.filter((b) => b.surface === 'popover') }, topic),
            'Missing evidence source or unit',
          );
        }
      }
    }
  return selected;
}

export function choose(task, captures) {
  const topic = development(task);
  const selected = {};
  for (const [view, width] of Object.entries(widths)) {
    const pair = sequence(captures, width, (c) => c.sha256);
    for (const c of pair) {
      assert(
        c && c.state === 'scroll' && c.scrollY > 0,
        'Need two distinct interior scroll captures',
      );
      assertStory(c, topic);
      assert(
        c.canvases.some((x) => x.drawnShare > 0),
        'No visible map',
      );
    }
    selected[view] = pair;
  }
  return selected;
}

async function specimen(root, kitRoot, task, condition, placement) {
  const { work, site, htmlBytes } = await generate(task, root, kitRoot, condition, placement);
  const outcome = await capturePublication(site, {
    screens: true,
    afterVisit: probeEvidence(task),
  });
  const screens = join(work, 'screens');
  mkdirSync(screens);
  for (const [i, c] of outcome.captures.entries()) {
    const bytes = pixels(Buffer.from(c.png, 'base64'));
    delete c.png;
    c.sha256 = hash(bytes);
    c.screen = String(i).padStart(4, '0') + '.png';
    writeFileSync(join(screens, c.screen), bytes);
  }
  save(join(work, 'outcome.json'), outcome);
  const selected = verifyOutcome(task, outcome);
  const row = {
    phase: 'rehearsal',
    model: 'development',
    task,
    condition,
    placement,
    repeat: placements.indexOf(placement) + 1,
    coverage: 0,
    built: true,
    metadataOnly: true,
    htmlBytes,
    referencesDigest: references.candidateReferencesDigest,
    reviewed: {},
  };
  for (const [view, pair] of Object.entries(selected)) {
    row[view] = pair.map((c) => join(screens, c.screen));
    row.reviewed[view] = pair.map((c) => c.sha256);
  }
  return row;
}

export function validateManifest(rows) {
  const keys = new Set(),
    hashes = new Set();
  for (const row of rows) {
    development(row.task);
    assert(
      row.phase === 'rehearsal' && row.model === 'development' && row.built && row.metadataOnly,
    );
    assert(
      arms.includes(row.condition) &&
        placements.includes(row.placement) &&
        placements[row.repeat - 1] === row.placement,
    );
    keys.add([row.task, row.condition, row.placement].join('/'));
    for (const view of Object.keys(widths)) {
      assert.equal(row[view].length, 2);
      assert.equal(row.reviewed[view].length, 2);
      for (const digest of row.reviewed[view]) {
        assert.match(digest, /^[0-9a-f]{64}$/);
        hashes.add(digest);
      }
    }
  }
  assert(rows.length === 12 && keys.size === 12, 'Need all twelve development specimens');
  assert.equal(hashes.size, 48, 'Need 48 distinct stripped rasters');
}

export async function rehearse(destination) {
  const root = external(destination);
  mkdirSync(root);
  const kitRoot = runtime();
  const rows = [];
  for (const task of Object.keys(topics))
    for (const condition of arms)
      for (const placement of placements) {
        process.stderr.write([task, condition, placement].join(' ') + '\n');
        rows.push(await specimen(root, kitRoot, task, condition, placement));
      }
  validateManifest(rows);
  const manifest = join(root, 'manifest.json');
  save(manifest, rows);
  return manifest;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 3, 'Supply a fresh external output directory only');
  process.stdout.write((await rehearse(process.argv[2])) + '\n');
}
