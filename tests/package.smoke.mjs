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
import { join } from 'node:path';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';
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
async function copyExample(consumer, name, directories = []) {
  const project = join(consumer, name);
  const fixture = join(repository, 'examples', 'projects', name);
  await mkdir(project);
  for (const file of ['mapbard.json', 'story.json', 'mapbard.lock.json'])
    await copyFile(join(fixture, file), join(project, file));
  for (const directory of ['data', ...directories])
    await cp(join(fixture, directory), join(project, directory), { recursive: true });
  return project;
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
      // Consumers must be able to resolve the optional IIFEs even while authored views are gated.
      const featureScripts = ['vendor/tier-compare.js', 'vendor/tier-charts.js'];
      const registered = [];
      const player = {
        registerFeature(name, factory) {
          assert.equal(typeof factory, 'function');
          registered.push(name);
        },
      };
      for (const script of featureScripts) {
        const path = resolve(`@mapbard/renderer/${script}`);
        assert.equal(path, join(renderer, 'dist', script));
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

      async function build(project, expectedScripts) {
        const result = await cli('--project', project, 'build', '--offline');
        assert.deepEqual(result.verification.requiredNetwork, []);
        const out = join(project, 'out');
        const html = await readFile(join(out, 'index.html'), 'utf8');
        const verification = JSON.parse(await readFile(join(out, 'verification.json'), 'utf8'));
        assert.deepEqual(verification.requiredNetwork, []);
        for (const file of [
          'vendor/tier-deck.js',
          'vendor/tier-three.js',
          ...featureScripts,
          'compiled-models.js',
        ]) {
          const expected = expectedScripts.includes(file);
          assert.equal(html.includes(`<script src="${file}">`), expected, `${project}: ${file}`);
          if (expected) await access(join(out, file));
          else await assert.rejects(access(join(out, file)), { code: 'ENOENT' });
        }
        if (expectedScripts.includes('vendor/tier-three.js'))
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

      const flows = await copyExample(consumer, 'migration-flows');
      await build(flows, ['vendor/tier-deck.js']);

      const river = await copyExample(consumer, 'potomac', ['media']);
      const particles = await build(river, ['vendor/tier-three.js', ...featureScripts]);
      const { story } = await payload(particles.out, 'compiled-data.js', 'MAPBARD_COMPILED');
      assert.equal(story.compiledVersion, '0.6.0');
      assert(story.scenes.some((scene) => scene.layers.some((layer) => layer.particles)));

      const wind = await copyExample(consumer, 'allegheny-front', ['assets']);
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
        /<a href="https:\/\/github\.com\/GeoScenarioScripter\/map-bard">Wind turbine by MapBard<\/a>[^<]*CC0-1\.0/,
      );
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  },
);
