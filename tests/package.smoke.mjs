import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  access,
  cp,
  copyFile,
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import process from 'node:process';
import { URL, fileURLToPath, pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';

const repository = fileURLToPath(new URL('../', import.meta.url));
const packages = ['schema', 'knowledge', 'core', 'renderer', 'cli'];

function run(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      shell: process.platform === 'win32' && command !== process.execPath,
      env: { ...process.env, npm_config_update_notifier: 'false' },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (data) => (stdout += data));
    child.stderr.on('data', (data) => (stderr += data));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`${command} ${args.join(' ')} exited ${code}\n${stdout}\n${stderr}`));
    });
  });
}

// Copy only authored inputs, their lock and local resources. Never copy a previous build.
async function copyProject(consumer, name, directories = [], source = 'examples/projects/' + name) {
  const project = join(consumer, name);
  const fixture = join(repository, source);
  await mkdir(project);
  for (const file of ['mapbard.json', 'story.json', 'mapbard.lock.json'])
    await copyFile(join(fixture, file), join(project, file));
  for (const directory of ['data', ...directories])
    await cp(join(fixture, directory), join(project, directory), { recursive: true });
  return project;
}

// Isolate one chapter so a second scene cannot mask a missing or unnecessary dependency.
async function singleView(consumer, id) {
  const root = await copyProject(consumer, id, [], 'fixtures/visual/gallery-chapter');
  const path = join(root, 'story.json');
  const story = JSON.parse(await readFile(path, 'utf8'));
  story.scenes = story.scenes.filter((scene) => scene.id === id);
  if (id === 'chart') story.sharedScales = [];
  else {
    const scale = story.sharedScales[0];
    scale.members = scale.members.filter((member) => member.sceneId === id);
  }
  await writeFile(path, JSON.stringify(story));
  return root;
}

async function openPotomac(browser, out) {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.route(/^https?:/, (route) => {
    errors.push(route.request().url());
    return route.abort();
  });
  await page.goto(pathToFileURL(join(out, 'index.html')).href);
  await page.waitForSelector('html[data-mb-state=ready]');
  await page
    .locator('[data-scene-id="inspect-gauges"]')
    .evaluate((scene) => scene.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.locator('.mb-divider').waitFor();
  await page.evaluate(() => globalThis.MapBardStory.whenIdle());
  const row = page.locator('.mb-chart-row[data-feature-id="USGS-01638500"]');
  await row.press('Enter');
  await page.locator('.mb-divider').press('End');
  assert.equal(await page.locator('.mb-period[data-visible=true]').innerText(), '2024-10-01');
  assert.deepEqual(await row.locator('.mb-chart-value').allInnerTexts(), [
    '23,600 ft³/s',
    '2,020 ft³/s',
  ]);
  const selection = await page.evaluate(() => globalThis.MapBardStory.selection());
  assert.equal(selection.featureId, 'USGS-01638500');
  assert.equal(selection.pinned, true);
  assert.deepEqual(await page.locator('[role=alert]').allTextContents(), []);
  assert.deepEqual(errors, []);
  await page.close();
}

async function openEvidence(browser, out) {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(/^https?:/, (route) => {
    errors.push(route.request().url());
    return route.abort();
  });
  await page.goto(pathToFileURL(join(out, 'index.html')).href);
  await page.waitForSelector('html[data-mb-state=ready]');
  const section = page.locator('[data-scene-id="compare-2025"]');
  await section.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const chip = section.getByRole('button', { name: /−21,580 ft³\/s/ });
  await chip.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Evidence' });
  await dialog.waitFor();
  const trace = await dialog.innerText();
  for (const fact of ['23,600 ft³/s', '2,020 ft³/s', 'USGS-01638500', 'SHA-256']) {
    assert(trace.includes(fact), fact);
  }
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert(await chip.evaluate((button) => button === button.ownerDocument.activeElement));
  assert.deepEqual(errors, []);
  await page.close();
}

// Read published IIFE inputs without evaluating the generated scripts.
async function payload(out, file, variable) {
  const script = (await readFile(join(out, file), 'utf8')).trim();
  const prefix = `window.${variable} = `;
  assert(script.startsWith(prefix) && script.endsWith(';'), file);
  return JSON.parse(script.slice(prefix.length, -1));
}

test(
  'packed packages install and publish offline stories outside the workspace',
  { timeout: 300000 },
  async () => {
    // Node resolves module paths through aliases such as /var -> /private/var on macOS.
    const scratch = await mkdtemp(join(await realpath(tmpdir()), 'mapbard-pack-'));
    try {
      const tarballs = join(scratch, 'tarballs');
      const consumer = join(scratch, 'consumer');
      await mkdir(tarballs);
      await mkdir(consumer);
      const archives = [];
      for (const name of packages) {
        const before = new Set(await readdir(tarballs));
        await run(
          'corepack',
          ['pnpm', 'pack', '--pack-destination', tarballs],
          join(repository, 'packages', name),
        );
        const created = (await readdir(tarballs)).filter(
          (file) => file.endsWith('.tgz') && !before.has(file),
        );
        assert.equal(created.length, 1, `${name} should produce one tarball`);
        archives.push(join(tarballs, created[0]));
      }
      await writeFile(join(consumer, 'package.json'), '{"private":true,"type":"module"}\n');
      await run(
        'npm',
        ['install', '--no-audit', '--no-fund', '--package-lock=false', ...archives],
        consumer,
      );

      const installed = join(consumer, 'node_modules');
      const freeze = process.env.MAPBARD_FREEZE_PACK === '1';
      let cliVersion;
      for (const name of ['mapbard', ...packages.slice(0, -1).map((item) => `@mapbard/${item}`)]) {
        await access(join(installed, name, 'LICENSE'));
        await access(join(installed, name, 'README.md'));
        const manifest = JSON.parse(await readFile(join(installed, name, 'package.json'), 'utf8'));
        const sourceDirectory = name === 'mapbard' ? 'cli' : name.split('/')[1];
        const source = JSON.parse(
          await readFile(join(repository, 'packages', sourceDirectory, 'package.json'), 'utf8'),
        );
        assert.equal(manifest.version, source.version);
        if (name === 'mapbard') cliVersion = source.version;
        else if (freeze) assert.equal(manifest.version, cliVersion, name + ' freeze version');
        assert(
          !Object.values(manifest.dependencies ?? {}).some((value) =>
            value.startsWith('workspace:'),
          ),
        );
      }
      await access(join(installed, 'mapbard', 'dist', 'skill', 'SKILL.md'));
      await access(join(installed, '@mapbard', 'renderer', 'dist', 'player', 'player.js'));
      await access(join(installed, '@mapbard', 'renderer', 'dist', 'vendor', 'maplibre-gl.js'));
      await access(join(installed, '@mapbard', 'renderer', 'dist', 'vendor', 'tier-deck.js'));
      await access(join(installed, '@mapbard', 'renderer', 'runtime', 'style.css'));

      const resolve = createRequire(join(consumer, 'package.json')).resolve;
      const renderer = join(installed, '@mapbard', 'renderer');
      const load = (name) => import(pathToFileURL(resolve(name)).href);
      const { launchBrowser } = await load('mapbard');
      const { V4_CAPABILITY_IDS } = await load('@mapbard/schema');
      assert.equal(typeof (await load('@mapbard/core')).compileProject, 'function');
      assert.equal(typeof (await load('@mapbard/knowledge')).resolveViewDisplay, 'function');
      assert.equal(typeof (await load('@mapbard/renderer')).writeCompiledBundle, 'function');
      const compare = ['vendor/tier-compare.js', 'vendor/style-compare.css'];
      const charts = ['vendor/tier-charts.js', 'vendor/style-charts.css'];
      const viewAssets = [...compare, ...charts];
      const evidenceAssets = ['vendor/tier-evidence.js', 'vendor/style-evidence.css'];
      const registered = [];
      const player = {
        registerFeature(name, factory) {
          assert.equal(typeof factory, 'function');
          registered.push(name);
        },
      };
      for (const file of viewAssets) {
        const path = resolve(`@mapbard/renderer/${file}`);
        assert.equal(path, join(renderer, 'dist', file));
        if (file.endsWith('.js'))
          runInNewContext(await readFile(path, 'utf8'), { MapBardCompiledPlayer: player });
      }
      assert.deepEqual(registered, ['compare', 'charts']);
      const three = resolve('@mapbard/renderer/vendor/tier-three.js');
      assert.equal(three, join(renderer, 'dist', 'vendor', 'tier-three.js'));
      const source = await readFile(three, 'utf8');
      assert.match(source, /registerTier/);
      assert.match(source, /Arseny Kapoulkine/);
      assert.doesNotMatch(source, /MapBardTestProbe/);
      const shipped = await readdir(renderer, { recursive: true });
      assert.deepEqual(
        shipped.filter((f) => /\.glb$|\.test\.|\.smoke\.|probe\.mjs|^scripts[\\/]/.test(f)),
        [],
      );
      const binary = join(installed, 'mapbard', 'dist', 'bin.js');
      async function cli(...args) {
        const envelope = JSON.parse(
          await run(process.execPath, [binary, '--json', ...args], consumer),
        );
        assert.equal(envelope.ok, true, JSON.stringify(envelope.diagnostics));
        assert.equal(envelope.cliVersion, cliVersion);
        return envelope.result;
      }

      const capabilities = await cli('capabilities');
      for (const technique of ['flow-particles', 'model']) {
        assert(capabilities.techniques.includes(technique));
        assert.equal(capabilities.techniqueBackends[technique], 'three');
      }
      assert(capabilities.capabilities.includes('motion.phase'));
      assert(capabilities.motion.layerTracks.includes('phase'));
      for (const id of V4_CAPABILITY_IDS) assert(capabilities.capabilities.includes(id), id);
      for (const layout of ['split', 'chapter']) assert(capabilities.layouts.includes(layout));

      async function build(project, expectedAssets) {
        const result = await cli('--project', project, 'build', '--offline');
        assert.deepEqual(result.verification.requiredNetwork, []);
        const out = join(project, 'out');
        const html = await readFile(join(out, 'index.html'), 'utf8');
        const verification = JSON.parse(await readFile(join(out, 'verification.json'), 'utf8'));
        assert.deepEqual(verification.requiredNetwork, []);
        for (const file of [
          'vendor/tier-deck.js',
          'vendor/tier-three.js',
          ...viewAssets,
          ...evidenceAssets,
          'compiled-models.js',
        ]) {
          const expected = expectedAssets.includes(file);
          const tag = file.endsWith('.css')
            ? `<link rel="stylesheet" href="${file}">`
            : `<script src="${file}">`;
          assert.equal(html.includes(tag), expected, `${project}: ${file}`);
          if (!expected) await assert.rejects(access(join(out, file)), { code: 'ENOENT' });
          else if (viewAssets.includes(file) || evidenceAssets.includes(file)) {
            const asset = await readFile(resolve(`@mapbard/renderer/${file}`));
            assert(asset.length && asset.equals(await readFile(join(out, file))), file);
          } else await access(join(out, file));
        }
        if (expectedAssets.includes('vendor/tier-three.js'))
          assert(
            (await readFile(join(out, 'vendor/tier-three.js'), 'utf8')) === source,
            'packed three tier',
          );
        return { out, html };
      }

      const project = join(consumer, 'story');
      await cli('init', project);
      await build(project, []);

      const skill = await cli('--project', project, 'skill', 'install', '--codex');
      assert.equal(skill.version, cliVersion);
      const sourceSkill = join(repository, 'skills', 'mapbard');
      const installedSkill = join(project, 'skills', 'mapbard');
      const pages = (await readdir(sourceSkill, { recursive: true })).filter((file) =>
        file.endsWith('.md'),
      );
      for (const page of pages) {
        const expected = await readFile(join(sourceSkill, page), 'utf8');
        assert.equal(await readFile(join(installedSkill, page), 'utf8'), expected, page);
        if (page === 'SKILL.md')
          assert.equal(skill.version, /^version:\s*(\S+)/m.exec(expected)[1]);
      }

      const flows = await copyProject(consumer, 'migration-flows');
      await build(flows, ['vendor/tier-deck.js']);

      for (const [id, assets] of [
        ['pair', compare],
        ['chart', charts],
      ]) {
        const root = await singleView(consumer, id);
        await cli('--project', root, 'lock');
        await build(root, assets);
      }

      const river = await copyProject(consumer, 'potomac', ['media']);
      const particles = await build(river, ['vendor/tier-three.js', ...viewAssets]);
      const { story } = await payload(particles.out, 'compiled-data.js', 'MAPBARD_COMPILED');
      assert.equal(story.compiledVersion, '0.7.0');
      assert(story.scenes.some((scene) => scene.layers.some((layer) => layer.particles)));

      const bound = await copyProject(consumer, 'potomac-evidence', ['media']);
      const trace = await cli('--project', bound, 'explain', 'point-of-rocks-change');
      assert.equal(trace.value, -21580);
      assert.deepEqual(
        trace.inputs.map((input) => input.value),
        [23600, 2020],
      );
      const audit = await cli('--project', bound, 'audit');
      assert.equal(audit.boundCalculations, 7);
      assert.equal(audit.bindings, 10);
      assert.equal(audit.visual, 'not-run');
      const publication = await build(bound, [
        'vendor/tier-three.js',
        ...viewAssets,
        ...evidenceAssets,
      ]);
      const browser = await launchBrowser();
      try {
        await openPotomac(browser, particles.out);
        await openEvidence(browser, publication.out);
      } finally {
        await browser.close();
      }

      const wind = await copyProject(consumer, 'allegheny-front', ['assets']);
      const models = await build(wind, ['vendor/tier-three.js', 'compiled-models.js']);
      const { story: turbines } = await payload(models.out, 'compiled-data.js', 'MAPBARD_COMPILED');
      assert(
        turbines.scenes.some((scene) =>
          scene.layers.some((layer) => layer.model?.assetId === 'turbine'),
        ),
      );
      const glb = await readFile(join(wind, 'assets', 'turbine.glb'));
      const assets = await payload(models.out, 'compiled-models.js', 'MAPBARD_MODELS');
      assert.equal(assets.length, 1);
      assert.equal(assets[0].id, 'turbine');
      assert.equal(assets[0].sha256, 'sha256:' + createHash('sha256').update(glb).digest('hex'));
      assert(assets[0].base64 === glb.toString('base64'), 'published GLB should match the source');
      const credits = models.html.match(/<footer\b[^>]*>(.*?)<\/footer>/s)?.[1];
      assert.match(credits, /U\.S\. Wind Turbine Database v9\.1/);
      assert.match(
        credits,
        /<a href="https:\/\/github\.com\/GeoScenarioScripter\/map-bard" target="_blank" rel="noopener noreferrer">Wind turbine by MapBard<\/a>[^<]*CC0-1\.0/,
      );
      // Preserve the exact consumer-tested bytes only after every assertion passes.
      if (freeze) {
        const root = join(repository, 'out', 'm3');
        await mkdir(root, { recursive: true });
        const destination = join(root, 'release-' + cliVersion);
        await mkdir(destination);
        const sums = [];
        for (const archive of archives) {
          const name = basename(archive);
          const bytes = await readFile(archive);
          await writeFile(join(destination, name), bytes, { flag: 'wx' });
          sums.push(createHash('sha256').update(bytes).digest('hex') + '  ' + name);
        }
        await writeFile(join(destination, 'SHA256SUMS'), sums.sort().join('\n') + '\n');
      }
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  },
);
