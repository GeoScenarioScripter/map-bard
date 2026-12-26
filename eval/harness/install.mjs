import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, cpSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import process from 'node:process';
import { external, verifyInstalled, verifyRelease, inventory, json, save } from './inputs.mjs';

const archives = resolve(process.argv[2]);
const version = process.argv[4];
const digests = verifyRelease(archives, version);
const dir = external(process.argv[3]);
mkdirSync(dir);
save(join(dir, 'package.json'), { name: 'experiment-runtime', private: true });
for (const file of Object.keys(digests)) cpSync(join(archives, file), join(dir, file));
verifyRelease(dir, version);
const npm =
  process.env.npm_execpath ??
  [
    join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'),
    join(dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js'),
  ].find(existsSync);
assert(npm, 'set npm_execpath to npm-cli.js');
execFileSync(
  process.execPath,
  [
    npm,
    'install',
    '--offline',
    '--no-audit',
    '--ignore-scripts',
    '--no-fund',
    ...Object.keys(digests).map((file) => './' + file),
  ],
  { cwd: dir, stdio: 'inherit' },
);
const modules = join(dir, 'node_modules');
verifyInstalled(dir, version);
assert.equal(json(join(modules, 'playwright-core/package.json')).version, '1.64.1');
save(join(dir, 'installed.json'), inventory(modules));
