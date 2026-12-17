import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const entry = fileURLToPath(new URL('../player/tiers/three/entry.ts', import.meta.url));
const outfile = fileURLToPath(new URL('../dist/vendor/tier-three.js', import.meta.url));
await mkdir(dirname(outfile), { recursive: true });
const license = await readFile(join(dirname(require.resolve('three')), '../LICENSE'), 'utf8');
const meshopt = await readFile(
  require.resolve('three/examples/jsm/libs/meshopt_decoder.module.js'),
  'utf8',
);
const notice = meshopt.split('\n').slice(0, 2).join('\n');
if (!notice.includes('Copyright')) throw Error('Missing meshopt licence notice');
const result = await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  minify: true,
  platform: 'browser',
  target: 'es2020',
  format: 'iife',
  metafile: true,
  legalComments: 'inline',
  banner: { js: '/*! Three.js and meshoptimizer (MIT)\n' + notice + '\n' + license + '*/' },
  external: ['maplibre-gl', '@deck.gl/*', '@mapbard/*', 'zod'],
});
const output = Object.values(result.metafile.outputs)[0];
const modules = Object.entries(output.inputs)
  .filter(([, info]) => info.bytesInOutput)
  .map(([name]) => name.replaceAll('\\', '/'));
if (
  output.imports.length ||
  modules.some((name) => !name.includes('/three/') && !name.startsWith('player/tiers/three/'))
)
  throw Error(
    'Unexpected three tier dependencies ' + JSON.stringify({ modules, imports: output.imports }),
  );
if (
  !modules.some((name) => name.endsWith('/GLTFLoader.js')) ||
  !modules.some((name) => name.endsWith('/meshopt_decoder.module.js'))
)
  throw Error('The tier must include GLTFLoader and inline meshopt');
const size = gzipSync(await readFile(outfile), { level: 9 }).length;
if (size > 204800) throw Error('tier-three.js exceeds 204800 bytes gzip: ' + size);
console.log('Built tier-three.js (' + size + ' bytes gzip)');
