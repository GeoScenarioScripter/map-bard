// node scripts/v4-probe.mjs [--swiftshader] [project]
// Hardware runs must be isolated. The software mode only validates the harness.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { frameStats, launchBrowser, VIEWPORTS } from 'mapbard';

const here = fileURLToPath(import.meta.url);
export const repo = fileURLToPath(new URL('../', import.meta.url));
export const foundation = join(repo, 'fixtures/v4-foundation');
const targetMs = 16.7;
const json = async (path) => JSON.parse(await readFile(path, 'utf8'));

export async function prepare(project, root, mutate) {
  await cp(project, root, {
    recursive: true,
    filter: (p) =>
      !['out', 'offline', '.mapbard-visual', '.mapbard-preview'].some(
        (part) => p.endsWith('/' + part) || p.endsWith('\\' + part),
      ),
  });
  if (mutate) await mutate(root);
  const { stdout } = await promisify(execFile)(process.execPath, [
    join(repo, 'packages/cli/dist/bin.js'),
    '--project',
    root,
    '--json',
    'build',
    '--offline',
    '--out',
    'site',
  ]);
  const build = JSON.parse(stdout);
  assert.equal(build.ok, true, JSON.stringify(build.diagnostics));
  assert.deepEqual(build.result.verification.requiredNetwork, []);
  const budgets = build.result.sizes.budgets;
  for (const size of [budgets.core, ...budgets.tiers, budgets.allTiers])
    assert(size.ok && size.gzipBytes > 0 && size.gzipBytes <= size.limit);
  return {
    budgets,
    url: pathToFileURL(join(root, 'site/index.html')).href,
    story: await json(join(root, 'story.json')),
    verification: build.result.verification,
  };
}

export async function idle(page) {
  return page.evaluate(async () => {
    const w = globalThis;
    const start = w.performance.now();
    let timer;
    try {
      await Promise.race([
        w.MapBardStory.whenIdle(),
        new Promise((_, reject) => {
          timer = w.setTimeout(() => reject(Error('Idle deadline exceeded')), 15000);
        }),
      ]);
    } finally {
      w.clearTimeout(timer);
    }
    return w.performance.now() - start;
  });
}

// Scroll the published page without enabling capture mode.
export async function visit(page, id) {
  await page.evaluate((id) => {
    const scene = Array.from(globalThis.document.querySelectorAll('[data-scene-id]')).find(
      (el) => el.dataset.sceneId === id,
    );
    scene.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, id);
  await page.waitForFunction(
    (id) => globalThis.MapBardStory.activeSceneId() === id && !globalThis.MapBardStory.chapterId(),
    id,
    { timeout: 15000 },
  );
  return idle(page);
}

export function verdict(renderer, stats, software) {
  const hardware =
    !!renderer &&
    !/unavailable|swiftshader|llvmpipe|softpipe|software|basic render|warp|lavapipe/i.test(
      renderer,
    );
  return {
    hardware,
    passed: hardware && !software && stats.frames === 240 && stats.p99Ms <= targetMs,
  };
}

// Serialized by Playwright. Keep all three workloads on the same rAF clock as the blank control.
async function sample(workload) {
  const w = globalThis;
  const { document, MapBardStory: api } = w;
  const divider = document.querySelector('.mb-divider');
  const pane = document.querySelector('.mb-pane');
  const height = document.documentElement.scrollHeight - w.innerHeight;
  const values = new Set(),
    intervals = [];
  const frame = () => new Promise((resolve) => w.requestAnimationFrame(resolve));
  let previous = await frame();
  for (let index = -60; index < 240; index++) {
    const axis = (index + 60) % 200;
    if (workload === 'scroll') {
      w.scrollTo({ top: height * (index < 0 ? -index / 60 : index / 239), behavior: 'instant' });
    } else if (workload === 'swipe') {
      divider.dispatchEvent(
        new w.KeyboardEvent('keydown', {
          key: axis < 50 || axis >= 150 ? 'ArrowRight' : 'ArrowLeft',
          bubbles: true,
        }),
      );
    } else if (workload === 'synced') {
      const key =
        index % 30 === 0
          ? index % 60 === 0
            ? '+'
            : '-'
          : (index + 64) % 8 < 4
            ? 'ArrowRight'
            : 'ArrowLeft';
      pane.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true }));
    }
    const now = await frame();
    if (index >= 0) {
      intervals.push(now - previous);
      if (workload === 'scroll') values.add(w.scrollY);
      if (workload === 'swipe') values.add(divider.getAttribute('aria-valuenow'));
      if (workload === 'synced') values.add(api.symbols()[0]?.x);
    }
    previous = now;
  }
  return { intervals, positions: values.size };
}

async function measure(browser, project, viewport, software) {
  const { id, width, height, isMobile = false } = viewport;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: isMobile, isMobile });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.route(/^https?:/, (route) => {
    errors.push(route.request().url());
    return route.abort();
  });
  const blank = frameStats((await page.evaluate(sample, 'blank')).intervals);
  await page.goto(project.url);
  await page.waitForSelector('html[data-mb-state=ready]');
  const firstIdle = await idle(page);
  const { coldMs, renderer } = await page.evaluate(() => {
    const gl = globalThis.document.querySelector('#map canvas').getContext('webgl2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      coldMs: globalThis.performance.now(),
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unavailable',
    };
  });
  const workloads = [];
  for (const mode of ['scroll', 'swipe', 'synced']) {
    const scene = project.story.scenes.find((scene) => scene.comparison?.mode === mode);
    if (mode !== 'scroll') assert(scene, 'Missing ' + mode + ' scene');
    const idleMs = scene ? await visit(page, scene.id) : firstIdle;
    const { intervals, positions } = await page.evaluate(sample, mode);
    assert(positions > 2, mode + ' did not move');
    await idle(page);
    const frames = frameStats(intervals);
    workloads.push({ mode, idleMs, positions, frames, ...verdict(renderer, frames, software) });
  }
  await page.close();
  assert.deepEqual(errors, []);
  return {
    viewport: id,
    width,
    height,
    blank,
    estimatedHz: Math.round(1000 / blank.p50Ms),
    renderer,
    coldMs,
    workloads,
  };
}

async function run() {
  const software = process.argv.includes('--swiftshader');
  const source = resolve(
    process.argv.slice(2).find((arg) => arg !== '--swiftshader') ?? foundation,
  );
  const directory = join(repo, 'out/v4-probe');
  await mkdir(directory, { recursive: true });
  const root = await mkdtemp(join(directory, 'run-'));
  const project = await prepare(source, join(root, 'project'));
  const env = { ...process.env };
  const installed = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (!software && !env.MAPBARD_CHROME_PATH && existsSync(installed))
    env.MAPBARD_CHROME_PATH = installed;
  const browser = await launchBrowser(env, software ? undefined : []);
  try {
    const samples = [];
    for (const viewport of VIEWPORTS)
      samples.push(await measure(browser, project, viewport, software));
    const report = {
      source,
      browser: browser.version(),
      executable: env.MAPBARD_CHROME_PATH ?? 'auto',
      software,
      targetMs,
      budgets: project.budgets,
      samples,
      verification: project.verification,
    };
    const path = join(root, 'report.json');
    await writeFile(path, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ ...report, verification: undefined, path }, null, 2));
    if (!software && samples.some((s) => s.workloads.some((w) => !w.passed))) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === here) await run();
