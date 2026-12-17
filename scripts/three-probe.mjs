// node scripts/three-probe.mjs [--swiftshader | --uncapped] [output-directory]
// The normal run requires a hardware renderer. Software runs test the harness.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { diffImages, frameStats, launchBrowser, readPublishedStory, VIEWPORTS } from 'mapbard';
import { budgets, json, workload, writeProject } from './three-scenes.mjs';

const args = process.argv.slice(2);
const swiftshader = args.includes('--swiftshader');
const uncapped = args.includes('--uncapped');
assert(!(swiftshader && uncapped), 'Select one diagnostic mode');
const diagnostic = swiftshader || uncapped;
const out = resolve(args.find((s) => !s.startsWith('--')) ?? 'out/three-probe');
const targetMs = 16.7;
await mkdir(out, { recursive: true });
const run = await mkdtemp(join(out, 'run-'));

function cli(dir, ...args) {
  const result = spawnSync(
    process.execPath,
    ['packages/cli/dist/bin.js', '--json', '--project', dir, ...args],
    { encoding: 'utf8' },
  );
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stdout + '\n' + result.stderr);
  return JSON.parse(result.stdout).result;
}

async function prepare(kind) {
  const dir = join(run, kind);
  await writeProject(dir, kind);
  cli(dir, 'lock');
  const build = cli(dir, 'build', '--offline');
  assert.deepEqual(build.verification.requiredNetwork, []);
  const story = await readPublishedStory(build.directory);
  const load = workload(story, kind);
  const sizes = budgets(build.sizes);
  const { visual } = cli(dir, 'check', '--visual', '--network', 'offline');
  assert.equal(visual.errors, 0);
  assert.equal(visual.captures, 6);
  assert.deepEqual(budgets(visual.sizes), sizes);
  return { kind, directory: build.directory, ...load, sizes, captures: visual.captures };
}

// Observe WebGL calls on the actual map canvas, without enabling capture,
// driving phase ourselves or changing the published player.
function watchDraws({ kind, count }) {
  const gl = globalThis.WebGL2RenderingContext.prototype;
  const { getUniformLocation, uniform1f, drawArrays, drawElementsInstanced, drawArraysInstanced } =
    gl;
  const phases = new WeakSet();
  const points = kind === 'particles';
  const state = { phase: 0, changes: 0, draws: 0 };
  globalThis.__loops = state;
  gl.getUniformLocation = function (program, name) {
    const loc = getUniformLocation.call(this, program, name);
    if (loc && name === (points ? 'phase' : 'mbPhase')) phases.add(loc);
    return loc;
  };
  gl.uniform1f = function (loc, value) {
    uniform1f.call(this, loc, value);
    if (phases.has(loc) && value !== state.phase) {
      state.phase = value;
      state.changes++;
    }
  };
  if (points) {
    gl.drawArrays = function (mode, first, n) {
      drawArrays.call(this, mode, first, n);
      if (mode === this.POINTS && n === count) state.draws++;
    };
  } else {
    for (const draw of [drawElementsInstanced, drawArraysInstanced]) {
      gl[draw.name] = function (...args) {
        draw.apply(this, args);
        if (args[0] === this.TRIANGLES && args.at(-1) === count) state.draws++;
      };
    }
  }
}

// Playwright serializes this function into each page. A blank page uses
// the same clock and warm-up, so the report exposes display pacing too.
async function sample() {
  const g = globalThis;
  const frame = () => new Promise(g.requestAnimationFrame);
  for (let i = 0; i < 60; i++) await frame();
  let previous = await frame();
  const start = { ...g.__loops };
  const intervals = [];
  for (let i = 0; i < 240; i++) {
    const now = await frame();
    intervals.push(now - previous);
    previous = now;
  }
  return {
    draws: g.__loops ? g.__loops.draws - start.draws : 0,
    changes: g.__loops ? g.__loops.changes - start.changes : 0,
    intervals,
  };
}

async function time(browser, project, viewport) {
  const { id, width, height, isMobile } = viewport;
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile,
    hasTouch: isMobile,
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
  });
  if (!project) {
    const frames = frameStats((await page.evaluate(sample)).intervals);
    await page.close();
    return { viewport: id, frames };
  }
  const errors = [],
    requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route(/^https?:/, (route) => {
    requests.push(route.request().url());
    return route.abort();
  });
  await page.addInitScript(watchDraws, project);
  await page.goto(pathToFileURL(join(project.directory, 'index.html')).href);
  await page.waitForSelector('html[data-mb-state="ready"]');
  await page
    .locator('[data-scene-id]')
    .evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForFunction(
    () => globalThis.__loops.changes >= 10 && globalThis.__loops.draws >= 10,
  );
  const renderer = await page.evaluate(() => {
    const g = globalThis;
    const gl = g.document.querySelector('#map canvas').getContext('webgl2');
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unavailable';
    if (g.MapBardStory.paused() || g.MapBardStory.seek)
      throw Error('Loop paused or in capture mode');
    return renderer;
  });
  const { draws, changes, intervals } = await page.evaluate(sample);
  const first = await page.screenshot({ path: join(run, project.kind + '-' + id + '.png') });
  await page.waitForTimeout(125);
  const second = await page.screenshot();
  const { differing } = diffImages(first, second, { threshold: 0 });
  await page.close();
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  assert(differing > 0, 'Animated image stayed still');
  assert(
    changes >= intervals.length * 0.99 && draws >= intervals.length * 0.99,
    'Insufficient phase changes or GPU draws',
  );
  assert(renderer && renderer !== 'unavailable');
  assert.equal(intervals.length, 240);
  const frames = frameStats(intervals);
  const hardware =
    !swiftshader &&
    !/swiftshader|llvmpipe|softpipe|software|basic render|warp|lavapipe/i.test(renderer);
  return {
    kind: project.kind,
    viewport: id,
    renderer,
    hardware,
    draws,
    changes,
    differing,
    requests: requests.length,
    frames,
    passed: !diagnostic && hardware && frames.p99Ms <= targetMs,
  };
}

const projects = [];
for (const kind of ['particles', 'turbines']) projects.push(await prepare(kind));
const installed = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const env = { ...process.env };
if (!swiftshader && !env.MAPBARD_CHROME_PATH && existsSync(installed))
  env.MAPBARD_CHROME_PATH = installed;
const browser = await launchBrowser(
  env,
  swiftshader ? undefined : uncapped ? ['--disable-frame-rate-limit'] : [],
);
const reports = [],
  blank = [];
try {
  for (const viewport of VIEWPORTS) blank.push(await time(browser, undefined, viewport));
  for (const project of projects)
    for (const viewport of VIEWPORTS) reports.push(await time(browser, project, viewport));
} finally {
  await browser.close();
}
const report = {
  browser: 'Chromium ' + browser.version(),
  executable: env.MAPBARD_CHROME_PATH ?? 'auto',
  targetMs,
  swiftshader,
  uncapped,
  blank,
  projects,
  reports,
  passed: !diagnostic && reports.every((row) => row.passed),
};
await json(join(run, 'report.json'), report);
console.log(JSON.stringify({ ...report, run }, null, 2));
if (!diagnostic && !report.passed) process.exitCode = 1;
