// Supplemental T8 inspection only. Run with the same environment as for the pilot.
// node eval/results/replacement/linked-probe.mjs EXTERNAL_CELL NEW_EXTERNAL_DIRECTORY
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { basename, dirname, join, relative, isAbsolute, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { image } from '../../harness/docker.mjs';
import { digest, external, inventory, json, save } from '../../harness/inputs.mjs';
import { summarize } from './summarize.mjs';

const root = realpathSync(external(process.argv[2]));
const out = external(process.argv[3]);
const pilot = dirname(root);
const rel = relative(pilot, join(realpathSync(dirname(out)), basename(out)));
assert(isAbsolute(rel) || rel.startsWith('..' + sep));
const record = join(root, 'run.json');
const run = json(record);
assert.deepEqual([run.phase, run.task, run.image], ['pilot', 'T8', image]);
assert.match(run.slot, /^P[56]$/);
const comparison = run.slot === 'P6' && run.arm === 'C4';
assert(comparison || run.arm === 'C1');
if (run.slot === 'P6') {
  const summary = summarize(pilot, process.env.MAPBARD_ARCHIVES);
  assert.equal(summary.cohort, 'pilot-v6');
  const cell = summary.rows.find((r) => r.task === run.task && r.arm === run.arm);
  assert.equal(digest(record), cell.recordSha256);
  if (comparison) assert(!cell.fault && cell.build && cell.boot && cell.offline);
}
const published = join(root, 'terminal/publication');
assert.deepEqual(inventory(published), run.publication);
const runtime = external(process.env.MAPBARD_RUNTIME);
const installed = join(runtime, 'installed.json');
assert.equal(digest(installed), run.installed);
const core = join(runtime, 'node_modules/playwright-core');
const files = inventory(core);
assert.deepEqual(
  Object.fromEntries(
    Object.entries(files).map(([key, value]) => ['playwright-core/' + key, value]),
  ),
  Object.fromEntries(
    Object.entries(json(installed)).filter(([key]) => key.startsWith('playwright-core/')),
  ),
);
const script = fileURLToPath(
  new URL(comparison ? './linked-compare.mjs' : './linked-browser.mjs', import.meta.url),
);
const entry = '/opt/runtime/eval/linked-browser.mjs';
const name = 'mapbard-' + randomUUID();
const mount = (src, target) => [
  '--mount',
  'type=bind,source=' + realpathSync(src) + ',target=' + target + ',readonly',
];
mkdirSync(out);
// Same restrictions as eval/harness/docker.mjs, with only the reviewed supplemental script.
const child = spawnSync(
  'docker',
  [
    'run',
    '--rm',
    '--name',
    name,
    '--pull',
    'never',
    '-i',
    '--network',
    'none',
    '--read-only',
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges',
    '--pids-limit',
    '256',
    '--memory',
    '2g',
    '--cpus',
    '2',
    '--shm-size',
    '256m',
    '--tmpfs',
    '/tmp:size=512m,nosuid,nodev',
    '-e',
    'HOME=/tmp',
    ...mount(core, '/opt/runtime/node_modules/playwright-core'),
    ...mount(script, entry),
    ...mount(published, '/work'),
    '-w',
    '/work',
    image,
    'node',
    entry,
  ],
  { timeout: 120000, input: '', encoding: 'utf8', maxBuffer: 100 * 1024 * 1024 },
);
if (child.error) {
  spawnSync('docker', ['rm', '-f', name], { timeout: 10000 });
  throw child.error;
}
assert.equal(child.status, 0, child.stderr);
const result = JSON.parse(child.stdout);
assert.deepEqual(inventory(published), run.publication);
for (const [index, frame] of result.frames.entries()) {
  frame.file = String(index).padStart(2, '0') + '.png';
  const path = join(out, frame.file);
  writeFileSync(path, Buffer.from(frame.png, 'base64'), { flag: 'wx' });
  frame.sha256 = digest(path);
  delete frame.png;
}
save(join(out, 'supplement.json'), {
  purpose: 'Supplemental T8-' + run.arm + ' linked interaction inspection only',
  image,
  runSha256: digest(record),
  scriptSha256: digest(script),
  indexSha256: run.publication['index.html'],
  ...result,
});
process.stdout.write(JSON.stringify(result.visits, null, 2) + '\n');
