import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { URL, fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser } from '../../tests/browser.mjs';
import { json, save } from '../harness/inputs.mjs';

// Each condition receives the same still of the corresponding frozen CLI scene.
// Draw only survey locations and geographic context, never the answer itself.
function scene(runtime, work, task, read) {
  const project = join(work, task.folder);
  const cli = join(runtime, 'node_modules/mapbard/dist/bin.js');
  function run(...args) {
    execFileSync(process.execPath, [cli, ...args], { stdio: ['ignore', 'pipe', 'inherit'] });
  }
  run('init', project, '--format', '0.3.0');
  const layers = [];
  function layer(id, data, technique, constant, attribution) {
    const path = join(work, id + '.geojson');
    save(path, data);
    run('--project', project, 'add', path, '--id', id, '--attribution', attribution);
    layers.push({ id, sourceId: id, technique, constant });
  }
  const load = (name) => JSON.parse(read(name + '.geojson').text);
  const flows = task.files.length === 1;
  const points = load(task.files[0]);
  const focus = points.features.find((f) => f.id === task.id);
  const selections = (features) => ({ type: 'FeatureCollection', features });
  if (task.folder !== 'T8-english-cities') {
    layer(
      'states',
      load('states'),
      'fill',
      { color: '#c7ded9', opacity: 1 },
      'US Census Bureau · TIGERweb',
    );
    if (!flows)
      layer('river', load('river'), 'line', { color: '#216c91', opacity: 1 }, 'Natural Earth');
  }
  if (flows) {
    layer('route', selections([focus]), 'line', { color: '#a93e14', opacity: 1 }, task.source);
    const ends = focus.geometry.coordinates.map((coordinates, i) => ({
      type: 'Feature',
      id: i ? 'end' : 'start',
      properties: { name: i ? 'Nevada' : 'California' },
      geometry: { type: 'Point', coordinates },
    }));
    layer(
      'centers',
      selections(ends),
      'point',
      { color: '#154e5b', radius: 8 },
      'US Census Bureau · 2020 population centers',
    );
  } else {
    layer('sites', points, 'point', { color: '#154e5b', radius: 8 }, task.source);
    layer('focus', selections([focus]), 'point', { color: '#a93e14', radius: 11 }, task.source);
  }
  const labels = flows
    ? focus.geometry.coordinates.map((at, i) => ({ at, text: i ? 'Nevada' : 'California' }))
    : points.features.map((f) => ({
        at: f.geometry.coordinates,
        text: f.properties.city ?? f.properties.station_name,
      }));
  const story = json(join(project, 'story.json'));
  story.scenes = [
    {
      id: 'locator',
      title: task.title,
      narration: task.caption,
      discourse: { narrativeRole: 'establish', emphasis: 'medium', readerAgency: 'guided' },
      layers,
      camera: { center: task.center, zoom: task.zoom, pitch: 0, bearing: 0 },
      annotations: labels.map((label, i) => ({
        id: 'site-' + i,
        ...label,
        target: {
          kind: 'features',
          sourceId: flows ? 'centers' : 'sites',
          featureIds: [flows ? (i ? 'end' : 'start') : points.features[i].id],
        },
      })),
      transitionIn: 'cut',
      scenario: { mechanism: 'descriptive' },
    },
  ];
  save(join(project, 'story.json'), story);
  run('--project', project, 'lock');
  run('--project', project, 'build', '--offline');
  return pathToFileURL(join(project, 'out/index.html')).href;
}

export async function renderScenes(release, tasks, readers) {
  const work = mkdtempSync(join(tmpdir(), 'reader-scenes-'));
  try {
    return await capture(work, release, tasks, readers);
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}
async function capture(work, release, tasks, readers) {
  const runtime = join(work, 'runtime');
  const env = { ...process.env };
  if (!env.npm_execpath?.endsWith('npm-cli.js')) delete env.npm_execpath;
  execFileSync(
    process.execPath,
    [fileURLToPath(new URL('../harness/install.mjs', import.meta.url)), release, runtime, '0.6.2'],
    { env, stdio: ['ignore', 'pipe', 'inherit'] },
  );
  const browser = await launchBrowser();
  try {
    const images = [];
    for (const [index, task] of tasks.entries()) {
      const url = scene(runtime, work, task, readers[index]);
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
        reducedMotion: 'reduce',
      });
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route(/^https?:/, (route) => {
        errors.push(route.request().url());
        return route.abort();
      });
      await page.addInitScript(() => {
        globalThis.MAPBARD_CAPTURE = true;
      });
      await page.goto(url);
      await page.waitForSelector('[data-mb-state=ready]', { timeout: 15000 });
      await page.evaluate(async () => {
        globalThis.MapBardStory.seek('locator');
        await globalThis.MapBardStory.whenIdle();
      });
      await page.locator('.mb-callout').first().waitFor({ timeout: 5000 });
      if (errors.length) throw Error(errors.join(', '));
      const image = await page.screenshot({ clip: { x: 470, y: 185, width: 920, height: 530 } });
      images.push(image);
      await page.close();
    }
    const files = ['tier-evidence.js', 'style-evidence.css'].map((file) => [
      file,
      readFileSync(join(runtime, 'node_modules/@mapbard/renderer/dist/vendor', file)),
    ]);
    return { images, files };
  } finally {
    await browser.close();
  }
}
