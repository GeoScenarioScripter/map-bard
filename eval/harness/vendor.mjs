// Build standalone globals from the renderer's pinned third-party dependencies only.
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import process from 'node:process';
import {
  external,
  inventory,
  json,
  read,
  repo,
  save,
  verifyInstalled,
  verifyRelease,
} from './inputs.mjs';

const runtime = external(process.env.MAPBARD_RUNTIME);
const version = process.argv[2];
verifyRelease(runtime, version);
verifyInstalled(runtime, version);
const deps = resolve(
  process.env.MAPBARD_VENDOR_DEPS ?? join(repo, 'packages/renderer/node_modules'),
);
const installed = join(runtime, 'node_modules');
assert.deepEqual(inventory(installed), json(join(runtime, 'installed.json')));
const dest = join(runtime, 'vendor');
mkdirSync(dest, { recursive: true });
const copy = (file, name) => cpSync(file, join(dest, name));
for (const file of ['maplibre-gl.js', 'maplibre-gl-worker.js'])
  copy(join(installed, '@mapbard/renderer/dist/vendor', file), file);
copy(join(installed, 'maplibre-gl/dist/maplibre-gl.css'), 'maplibre-gl.css');
const deck = ['core', 'extensions', 'layers', 'geo-layers', 'mesh-layers', 'maplibre'].map(
  (name) => '@deck.gl/' + name,
);
const licenses = {};
for (const [name, version] of Object.entries({
  'maplibre-gl': '6.1.0',
  '@fontsource-variable/inter': '5.3.0',
  '@fontsource-variable/source-serif-4': '5.3.0',
  ...Object.fromEntries(deck.map((name) => [name, '9.4.0'])),
  three: '0.186.1',
})) {
  const dir = join(name === 'three' || deck.includes(name) ? deps : installed, name);
  const pkg = json(join(dir, 'package.json'));
  assert.equal(pkg.version, version);
  licenses[name] = { version, license: pkg.license };
  const id = name.split('/').at(-1);
  copy(join(dir, name === 'maplibre-gl' ? 'LICENSE.txt' : 'LICENSE'), 'LICENSE-' + id + '.txt');
  if (name.startsWith('@fontsource'))
    copy(join(dir, 'files', id + '-latin-wght-normal.woff2'), id + '.woff2');
}
assert.equal(json(join(deps, 'esbuild/package.json')).version, '0.21.5');
const { build } = createRequire(import.meta.url)(join(deps, 'esbuild'));
for (const [globalName, sources] of [
  ['deck', deck],
  ['THREE', ['three']],
]) {
  const contents =
    sources.map((name) => 'export * from "' + name + '";').join('\n') +
    (globalName === 'THREE'
      ? '\nexport {GLTFLoader} from "three/examples/jsm/loaders/GLTFLoader.js"; export {MeshoptDecoder} from "three/examples/jsm/libs/meshopt_decoder.module.js";'
      : '');
  await build({
    banner:
      globalName === 'THREE'
        ? {
            js: read(join(deps, 'three/examples/jsm/libs/meshopt_decoder.module.js'))
              .split('\n')
              .slice(0, 2)
              .join('\n'),
          }
        : undefined,
    stdin: { contents, resolveDir: resolve(deps, '..') },
    outfile: join(dest, globalName + '.js'),
    bundle: true,
    minify: true,
    platform: 'browser',
    format: 'iife',
    globalName,
    target: 'es2020',
    legalComments: 'inline',
  });
}
writeFileSync(
  join(dest, 'worker.js'),
  "maplibregl.setWorkerUrl(URL.createObjectURL(new Blob([window.MAPBARD_MAPLIBRE_WORKER], {type:'text/javascript'}))+'#.cjs');\n",
);
save(join(dest, 'versions.json'), licenses);
save(join(runtime, 'vendor.json'), inventory(dest));
