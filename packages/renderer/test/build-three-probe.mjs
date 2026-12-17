import { build } from 'esbuild';
import { fileURLToPath, URL } from 'node:url';
import process from 'node:process';

await build({
  entryPoints: [fileURLToPath(new URL('./three-probe.mjs', import.meta.url))],
  platform: 'browser',
  format: 'iife',
  bundle: true,
  target: 'es2020',
  outfile: process.argv[2],
});
