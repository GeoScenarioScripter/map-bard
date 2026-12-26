import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import {
  CAMERA_PRESETS,
  CAPABILITY_IDS,
  COMPILED_TECHNIQUES,
  LAYER_TRACK_PROPERTIES,
  LAYOUT_TEMPLATES,
  REDUCED_MOTION_MODES,
  THEME_PRESETS,
  TECHNIQUE_BACKENDS,
  V2_TECHNIQUES,
} from '@mapbard/schema';
import { READY_V2_TECHNIQUES, compilerReady } from '@mapbard/core';
import { afterEach, describe, expect, it } from 'vitest';

const runFile = promisify(execFile);
const binary = fileURLToPath(new URL('../dist/bin.js', import.meta.url));
const created: string[] = [];
async function cli(...args: string[]) {
  return cliWith({}, ...args);
}
async function cliWith(env: NodeJS.ProcessEnv, ...args: string[]) {
  try {
    const output = await runFile(process.execPath, [binary, '--json', ...args], {
      env: { ...process.env, ...env },
    });
    return { code: 0, envelope: JSON.parse(output.stdout) };
  } catch (error) {
    const failed = error as { code: number; stdout: string };
    return { code: failed.code, envelope: JSON.parse(failed.stdout) };
  }
}
afterEach(async () => {
  for (const path of created.splice(0)) await rm(path, { recursive: true, force: true });
});

describe('CLI binary', () => {
  it('runs init, add, inspect, check and both build modes with stable envelopes', async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'mapbard-cli-'));
    created.push(scratch);
    const root = join(scratch, 'project');
    const data = join(scratch, 'points.geojson');
    await writeFile(
      data,
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            id: 'a',
            properties: { value: 3 },
            geometry: { type: 'Point', coordinates: [0, 0] },
          },
        ],
      }),
    );
    expect((await cli('init', root)).envelope.ok).toBe(true);
    expect(await readFile(join(root, '.gitignore'), 'utf8')).toContain('.mapbard-visual/');
    const registered = await cli('--project', root, 'add', data, '--attribution', 'Field survey');
    expect(registered.envelope.result.added).toEqual(['points']);
    expect(
      (await cli('--project', root, 'inspect', 'points')).envelope.result[0].profile.featureCount,
    ).toBe(1);
    expect(
      (await cli('--project', root, 'inspect', 'points')).envelope.result[0].featureIdUnique,
    ).toBe(true);
    const storyPath = join(root, 'story.json');
    const story = JSON.parse(await readFile(storyPath, 'utf8'));
    story.scenes[0].title = 'Survey location';
    story.scenes[0].narration = 'A field survey recorded this location.';
    story.scenes[0].layers = [{ id: 'locations', sourceId: 'points', technique: 'point' }];
    await writeFile(storyPath, `${JSON.stringify(story, null, 2)}\n`);
    const initialStale = await cli('--project', root, 'check');
    expect(initialStale.code).toBe(1);
    expect(initialStale.envelope.diagnostics[0].code).toBe('INPUT_STALE');
    expect((await cli('--project', root, 'lock')).code).toBe(0);
    expect((await cli('--project', root, 'check')).envelope.ok).toBe(true);
    const online = await cli('--project', root, 'build', '--out', 'online');
    expect(online.code).toBe(0);
    expect(online.envelope.result.verification.input.resources).toHaveLength(1);
    expect(await readFile(join(root, 'online', 'compiled-data.js'), 'utf8')).toContain('locations');
    expect(online.envelope.result.verification.requiredHosts).toContain('tiles.openfreemap.org');
    // Every build reports its sizes; MapLibre alone is well over 300 KB gzip, under the budget.
    const { sizes } = online.envelope.result;
    expect(sizes.parts.map((part: { path: string }) => part.path)).toEqual([
      'compiled-app.js',
      'player.js',
      'vendor/maplibre-gl-worker.js',
      'vendor/maplibre-gl.js',
    ]);
    expect(sizes.budgets.core.gzipBytes).toBeGreaterThan(300 * 1024);
    expect(sizes.budgets.core.ok).toBe(true);
    expect(sizes.totals.data.bytes).toBeGreaterThan(0);
    expect(online.envelope.diagnostics.map((entry: { code: string }) => entry.code)).not.toContain(
      'BUDGET_EXCEEDED',
    );
    const offline = await cli('--project', root, 'build', '--offline', '--out', 'offline');
    expect(offline.code).toBe(0);
    expect(offline.envelope.result.verification.requiredNetwork).toEqual([]);
    expect(await readFile(join(root, 'offline', 'index.html'), 'utf8')).toContain(
      'compiled-app.js',
    );
    const revisedStory = await readFile(storyPath, 'utf8');
    await writeFile(storyPath, revisedStory.replace('Survey location', 'Edited'));
    const stale = await cli('--project', root, 'check');
    expect(stale.code).toBe(1);
    expect(stale.envelope.diagnostics[0].code).toBe('INPUT_STALE');
    const refreshed = await cli('--project', root, 'lock');
    expect(refreshed.envelope.result).toEqual({ revision: 4, resources: 1, profiles: 1 });
    expect((await cli('--project', root, 'check')).code).toBe(0);
    // Critic findings are warnings: reported by check, never blocking.
    await writeFile(storyPath, revisedStory.replace('Survey location', 'Flow in m^3/s'));
    await cli('--project', root, 'lock');
    const critiqued = await cli('--project', root, 'check');
    expect(critiqued.code).toBe(0);
    expect(critiqued.envelope.diagnostics).toContainEqual(
      expect.objectContaining({
        code: 'TEXT_UNIT_UNFORMATTED',
        severity: 'warning',
        path: ['scenes', 0, 'title'],
      }),
    );
    expect((await cli('--project', root, 'build', '--offline', '--out', 'offline')).code).toBe(0);
    const skill = await cli('--project', root, 'skill', 'install', '--codex');
    expect(skill.code).toBe(0);
    expect(skill.envelope.result.version).toBe(skill.envelope.cliVersion);
    const pack = join(root, 'skills', 'mapbard');
    const paths = (await readdir(pack, { recursive: true })).filter((file) => file.endsWith('.md'));
    const docs = (await Promise.all(paths.map((file) => readFile(join(pack, file), 'utf8')))).join(
      '\n',
    );
    const slice = (features: string[]) =>
      docs.replace(
        /<!-- mapbard:begin (evidence|static|visual) -->([\s\S]*?)<!-- mapbard:end \1 -->/g,
        (_match, key: string, body: string) => (features.includes(key) ? body : ''),
      );
    expect(slice([])).not.toMatch(
      /<!-- mapbard:|\{\{bind:|--visual|mapbard audit|mapbard .*explain|TEXT_OVERFLOW_LIKELY/,
    );
    expect(slice(['evidence'])).toContain('{{bind:rocks');
    expect(slice(['evidence'])).not.toMatch(/--visual|TEXT_OVERFLOW_LIKELY/);
    expect(slice(['evidence', 'static'])).toContain('DENOMINATOR_ARITHMETIC_MISMATCH');
    expect(slice(['evidence', 'static'])).not.toContain('--visual');
    expect(slice(['evidence', 'static', 'visual'])).toContain('audit --visual');
    expect(await readFile(join(root, 'AGENTS.md'), 'utf8')).toContain('skills/mapbard/SKILL.md');
  });
  it('keeps failed adds retryable and reports every blocking problem', async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'mapbard-cli-'));
    created.push(scratch);
    const root = join(scratch, 'project');
    const outside = await cli('--project', root, 'add', 'missing.geojson');
    expect(outside.code).toBe(1);
    expect(outside.envelope.diagnostics[0].code).toBe('RESOURCE_MISSING');
    await cli('init', root);
    const data = join(scratch, 'stations.geojson');
    await writeFile(
      data,
      JSON.stringify({
        type: 'FeatureCollection',
        features: ['North', 'South'].map((name) => ({
          type: 'Feature',
          properties: { name, depth: 4 },
          geometry: { type: 'Point', coordinates: [0, 0] },
        })),
      }),
    );
    const unkeyed = await cli('--project', root, 'add', data, '--attribution', 'Survey');
    expect(unkeyed.envelope.result.added).toEqual([]);
    expect(unkeyed.envelope.diagnostics).toHaveLength(1);
    expect(unkeyed.envelope.diagnostics[0].remedy).toContain(
      '--feature-id with a unique property: name',
    );
    await expect(readFile(join(root, 'data', 'stations.geojson'))).rejects.toThrow();
    const repeated = await cli('--project', root, 'add', data, '--feature-id', 'depth');
    expect(repeated.envelope.diagnostics[0].message).toContain('depth is missing or repeated');
    const keyed = await cli('--project', root, 'add', data, '--feature-id', 'name');
    expect(keyed.envelope.result.added).toEqual(['stations']);
    const manifest = JSON.parse(await readFile(join(root, 'mapbard.json'), 'utf8'));
    expect(manifest.resources.data[0].featureId).toEqual({
      method: 'property',
      property: 'name',
      scope: 'source',
    });
    const storyPath = join(root, 'story.json');
    const story = JSON.parse(await readFile(storyPath, 'utf8'));
    story.scenes[0].layers = [
      { id: 'a', sourceId: 'nowhere', technique: 'point' },
      { id: 'b', sourceId: 'elsewhere', technique: 'point' },
    ];
    await writeFile(storyPath, JSON.stringify(story));
    await cli('--project', root, 'lock');
    const references = await cli('--project', root, 'check');
    expect(references.envelope.diagnostics.map((entry: { code: string }) => entry.code)).toEqual([
      'REFERENCE_MISSING',
      'REFERENCE_MISSING',
    ]);
    story.scenes[0].layers = [{ id: 'a', sourceId: 'stations', technique: 'heatmap' }];
    await writeFile(storyPath, JSON.stringify(story));
    await cli('--project', root, 'lock');
    const blocked = await cli('--project', root, 'check');
    expect(blocked.envelope.diagnostics.map((entry: { code: string }) => entry.code)).toEqual(
      expect.arrayContaining(['VALUE_INVALID', 'CAPABILITY_UNSUPPORTED']),
    );
    const limited = await cli('--limit', '1', 'schema', 'story.json');
    expect(limited.envelope.truncated).toBe(false);
    expect(JSON.stringify(limited.envelope.result)).toContain(
      '"required":["narrativeRole","emphasis","readerAgency"]',
    );
    const capabilities = await cli('--limit', '1', 'capabilities');
    expect(capabilities.envelope.result.techniques).toHaveLength(1);
    expect(capabilities.envelope.truncated).toBe(true);
  });
  it('builds split layouts and refuses broken chart references', async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'mapbard-v4-'));
    const root = join(scratch, 'project');
    created.push(scratch);
    expect((await cli('init', root)).code).toBe(0);
    const path = join(root, 'mapbard.json');
    const manifest = JSON.parse(await readFile(path, 'utf8'));
    manifest.layout = 'split';
    await writeFile(path, JSON.stringify(manifest));
    expect((await cli('--project', root, 'lock')).code).toBe(0);
    expect((await cli('--project', root, 'build')).code).toBe(0);
    const storyPath = join(root, 'story.json');
    const story = JSON.parse(await readFile(storyPath, 'utf8'));
    story.scenes[0].chart = {
      kind: 'bar',
      layerIds: ['foreign'],
      featureIds: ['one'],
      labels: { one: 'One' },
    };
    await writeFile(storyPath, JSON.stringify(story));
    expect((await cli('--project', root, 'lock')).code).toBe(0);
    const broken = await cli('--project', root, 'check');
    expect(broken.envelope.diagnostics).toContainEqual(
      expect.objectContaining({
        code: 'REFERENCE_MISSING',
        path: ['scenes', 0, 'chart', 'layerIds', 0],
        ids: { sceneId: story.scenes[0].id, layerId: 'foreign' },
      }),
    );
    const schema = JSON.stringify((await cli('schema', 'story.json')).envelope.result);
    for (const name of ['comparison', 'chart', 'chapter'])
      expect(schema).toContain('"' + name + '"');
  });
  it('lists every capability the compiler accepts and whether visual checks can run', async () => {
    const missing = join(tmpdir(), 'no-such-chrome.exe');
    const { envelope } = await cliWith({ MAPBARD_CHROME_PATH: missing }, 'capabilities');
    expect(envelope.ok).toBe(true);
    expect(envelope.truncated).toBe(false);
    const result = envelope.result;
    expect(result.compiledVersion).toBe('0.7.0');
    expect(result.capabilities).toEqual(CAPABILITY_IDS.filter(compilerReady));
    expect(result.techniques).toEqual(COMPILED_TECHNIQUES.filter(compilerReady));
    expect(result.motion.layerTracks).toEqual(LAYER_TRACK_PROPERTIES.filter(compilerReady));
    expect([...READY_V2_TECHNIQUES].sort()).toEqual([...V2_TECHNIQUES].sort());
    for (const name of [
      'model',
      'flow-particles',
      'object.model',
      'flow.particles',
      'phase',
      'motion.phase',
    ])
      expect(compilerReady(name)).toBe(true);
    expect(result.techniqueBackends).toMatchObject({ model: 'three', 'flow-particles': 'three' });
    expect(result.motion.layerTracks).toContain('phase');
    expect(result.techniqueBackends).toEqual(
      Object.fromEntries(
        Object.entries(TECHNIQUE_BACKENDS).filter(([name]) => compilerReady(name)),
      ),
    );
    expect(Object.keys(result.techniqueBackends).sort()).toEqual([...result.techniques].sort());
    expect(result.motion.layerTracks).toEqual(expect.arrayContaining(['grow', 'morph', 'trail']));
    expect(result.themes).toEqual([...THEME_PRESETS]);
    expect(result.layouts).toEqual(LAYOUT_TEMPLATES.filter(compilerReady));
    expect(result.layouts).toEqual(expect.arrayContaining(['split', 'chapter']));
    expect(result.capabilities).toEqual(
      expect.arrayContaining([
        'comparison.swipe',
        'comparison.synced',
        'comparison.small-multiples',
        'chart.bar',
        'chart.slope',
        'chart.sparkline',
        'layout.split',
        'layout.chapter',
      ]),
    );
    expect(result.techniques.join(' ')).not.toMatch(/\b(comparison|chart|layout)\./);
    expect(result.motion.cameraPresets).toEqual([...CAMERA_PRESETS]);
    expect(result.motion.modes).toEqual(['scrub', 'play', 'loop', 'step']);
    expect(result.motion.reducedMotion).toEqual([...REDUCED_MOTION_MODES]);
    expect(result.visual).toMatchObject({
      available: false,
      reason: expect.stringContaining('MAPBARD_CHROME_PATH'),
      networks: ['offline', 'stub', 'live', 'unavailable'],
    });
  });
  it('serves preview assets with real types and survives malformed URLs', async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'mapbard-cli-'));
    created.push(scratch);
    const root = join(scratch, 'project');
    await cli('init', root);
    const photo = fileURLToPath(
      new URL('../../../fixtures/ingest/media/skyline.png', import.meta.url),
    );
    await cli('--project', root, 'add', photo, '--attribution', 'Fixture');
    const story = JSON.parse(await readFile(join(root, 'story.json'), 'utf8'));
    story.scenes[0].media = [{ assetId: 'skyline' }];
    await writeFile(join(root, 'story.json'), JSON.stringify(story));
    const server = spawn(process.execPath, [binary, '--json', '--project', root, 'preview']);
    try {
      const line = await new Promise<string>((ready, fail) => {
        let text = '';
        server.stdout.on('data', (chunk) => {
          text += chunk;
          if (text.includes('\n')) ready(text);
        });
        server.once('exit', () => fail(new Error(`preview exited: ${text}`)));
      });
      const { url, directory } = JSON.parse(line).result as { url: string; directory: string };
      expect((await fetch(`${url}%E0%A4%A`)).status).toBe(400);
      const index = await fetch(url);
      expect(index.headers.get('content-type')).toBe('text/html; charset=utf-8');
      const [image] = await readdir(join(directory, 'media'));
      expect((await fetch(`${url}media/${image}`)).headers.get('content-type')).toBe('image/png');
    } finally {
      server.kill();
    }
  });
  it('keeps previewing a broken project and streams its diagnostics', async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'mapbard-cli-'));
    created.push(scratch);
    const root = join(scratch, 'project');
    await cli('init', root);
    const story = JSON.parse(await readFile(join(root, 'story.json'), 'utf8'));
    story.scenes[0].layers = [{ id: 'a', sourceId: 'nowhere', technique: 'point' }];
    await writeFile(join(root, 'story.json'), JSON.stringify(story));
    const server = spawn(process.execPath, [binary, '--json', '--project', root, 'preview']);
    try {
      const line = await new Promise<string>((ready, fail) => {
        let text = '';
        server.stdout.on('data', (chunk) => {
          text += chunk;
          if (text.includes('\n')) ready(text);
        });
        server.once('exit', () => fail(new Error(`preview exited: ${text}`)));
      });
      const envelope = JSON.parse(line);
      expect(envelope.ok).toBe(false);
      const page = await (await fetch(envelope.result.url)).text();
      expect(page).toContain('__mapbard_events');
      const events = await fetch(`${envelope.result.url}__mapbard_events`);
      const reader = events.body!.getReader();
      let stream = '';
      while (!stream.includes('REFERENCE_MISSING'))
        stream += new TextDecoder().decode((await reader.read()).value);
      await reader.cancel();
    } finally {
      server.kill();
    }
  });
  it('does not rebuild the preview from its own build output', async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'mapbard-cli-'));
    created.push(scratch);
    const root = join(scratch, 'project');
    const example = fileURLToPath(new URL('../../../examples/projects/potomac', import.meta.url));
    await cp(example, root, {
      recursive: true,
      filter: (path) => !/^(\.mapbard-|goldens|out)/.test(relative(example, path)),
    });
    const server = spawn(process.execPath, [binary, '--json', '--project', root, 'preview']);
    const sleep = (ms: number) => new Promise((settle) => setTimeout(settle, ms));
    try {
      const line = await new Promise<string>((ready, fail) => {
        let text = '';
        server.stdout.on('data', (chunk) => {
          text += chunk;
          if (text.includes('\n')) ready(text);
        });
        server.once('exit', () => fail(new Error(`preview exited: ${text}`)));
      });
      expect(JSON.parse(line).ok).toBe(true);
      const verification = join(root, '.mapbard-preview', 'verification.json');
      const built = async () => (await stat(verification).catch(() => undefined))?.mtimeMs;
      const initial = await built();
      // A saved edit rebuilds once; the build's own staging directories must not rebuild again.
      await writeFile(join(root, 'story.json'), await readFile(join(root, 'story.json')));
      for (let waited = 0; (await built()) === initial && waited < 10000; waited += 100)
        await sleep(100);
      await sleep(500);
      const rebuilt = await built();
      expect(rebuilt).not.toBe(initial);
      await writeFile(join(root, '.mapbard-lock-preview-probe'), 'pending');
      await mkdir(join(root, '.mapbard-add-preview-probe'));
      await writeFile(join(root, '.mapbard-add-preview-probe', 'mapbard.json'), 'pending');
      await sleep(3000);
      expect(await built()).toBe(rebuilt);
    } finally {
      server.kill();
    }
  });
  it('rejects names outside printable ASCII', async () => {
    const scratch = await mkdtemp(join(tmpdir(), 'mapbard-cli-'));
    created.push(scratch);
    expect((await cli('init', join(scratch, '地图'))).envelope.diagnostics[0].message).toContain(
      'English (ASCII)',
    );
    const root = join(scratch, 'project');
    await cli('init', root);
    const data = join(scratch, '河流.geojson');
    await writeFile(data, JSON.stringify({ type: 'FeatureCollection', features: [] }));
    const named = await cli('--project', root, 'add', data);
    expect(named.envelope.result.added).toEqual([]);
    expect(named.envelope.diagnostics[0].message).toContain('English (ASCII)');
    const id = await cli('--project', root, 'add', data, '--id', '河流');
    expect(id.envelope.diagnostics[0].path).toEqual(['--id']);
  });
  it('returns usage code 2 in JSON mode', async () => {
    const usage = await cli('build', '--bogus');
    expect(usage.code).toBe(2);
    expect(usage.envelope.command).toBe('build');
  });
  it('parses visual check options and reports a missing browser as exit 1', async () => {
    const mode = await cli('check', '--visual', '--network', 'bogus');
    expect(mode.code).toBe(2);
    const stray = await cli('check', '--network', 'stub');
    expect(stray.code).toBe(2);
    expect(stray.envelope.diagnostics[0].remedy).toContain('--visual');
    for (const flag of ['--update', '--frames']) expect((await cli('check', flag)).code).toBe(2);
    const liveGoldens = await cli('check', '--visual', '--update', '--network', 'stub');
    expect(liveGoldens.code).toBe(2);
    expect(liveGoldens.envelope.diagnostics[0].message).toContain('offline');
    const unavailable = await cli(
      '--project',
      'nowhere',
      'check',
      '--visual',
      '--network',
      'unavailable',
    );
    expect(unavailable.code).toBe(1);
    const scratch = await mkdtemp(join(tmpdir(), 'mapbard-cli-'));
    created.push(scratch);
    const potomac = fileURLToPath(new URL('../../../examples/projects/potomac/', import.meta.url));
    for (const entry of ['mapbard.json', 'story.json', 'mapbard.lock.json', 'data', 'media'])
      await cp(join(potomac, entry), join(scratch, entry), { recursive: true });
    const missing = await cliWith(
      { MAPBARD_CHROME_PATH: join(scratch, 'no-such-chrome.exe') },
      '--project',
      scratch,
      'check',
      '--visual',
    );
    expect(missing.code).toBe(1);
    expect(missing.envelope.diagnostics.at(-1)).toMatchObject({
      code: 'VISUAL_BROWSER_MISSING',
      severity: 'error',
    });
  });
});
