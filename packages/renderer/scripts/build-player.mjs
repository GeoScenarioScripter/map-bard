import console from 'node:console';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath, URL } from 'node:url';
import { build } from 'esbuild';

const entry = fileURLToPath(new URL('../player/entry.ts', import.meta.url));
const outfile = fileURLToPath(new URL('../dist/player/player.js', import.meta.url));
await mkdir(fileURLToPath(new URL('../dist/player/', import.meta.url)), { recursive: true });
const result = await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2020',
  metafile: true,
});
const imports = Object.values(result.metafile.outputs).flatMap((output) => output.imports);
if (imports.length) throw new Error(`Unexpected browser imports: ${JSON.stringify(imports)}`);
if (
  Object.keys(result.metafile.inputs).some((name) =>
    /(?:^|\/)(?:three|meshoptimizer)\/|meshopt_decoder/.test(name.replaceAll('\\', '/')),
  )
)
  throw new Error('Core player must not bundle three.js or meshopt');
console.log(`Built self-contained compiled player: ${outfile}`);

// Each classic script registers against the player and reuses its MapLibre instance.
const features = await build({
  entryPoints: {
    'style-compare': fileURLToPath(new URL('../player/comparison/style.css', import.meta.url)),
    'style-charts': fileURLToPath(new URL('../player/charts/style.css', import.meta.url)),
    'style-evidence': fileURLToPath(new URL('../player/evidence/style.css', import.meta.url)),
    'tier-compare': fileURLToPath(new URL('../player/comparison/entry.ts', import.meta.url)),
    'tier-charts': fileURLToPath(new URL('../player/charts/entry.ts', import.meta.url)),
    'tier-evidence': fileURLToPath(new URL('../player/evidence/entry.ts', import.meta.url)),
  },
  outdir: fileURLToPath(new URL('../dist/vendor/', import.meta.url)),
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2020',
  metafile: true,
});
if (
  Object.values(features.metafile.outputs).some((output) => output.imports.length) ||
  Object.keys(features.metafile.inputs).some((name) =>
    name.replaceAll('\\', '/').includes('/maplibre-gl/'),
  )
)
  throw new Error('Scene features must be self-contained and reuse the player map');
