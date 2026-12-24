import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import process from 'node:process';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { external, here } from './inputs.mjs';

export const image =
  'mcr.microsoft.com/playwright@sha256:7852dc5a7d72f5fe458a597d690f6c42fbc8e9e26ddfa95f8e6ef552558d9bbf';
export function runWorker({ work, script, args = [], timeout = 120000, stdin = '' }) {
  assert(
    ['outcome-browser.mjs', 'verify-page.mjs', 'transform.mjs', 'compile-worker.mjs'].includes(
      script,
    ),
  );
  const name = 'mapbard-' + randomUUID();
  const entry = '/opt/runtime/eval/harness/' + script;
  const mount = (src, target) => [
    '--mount',
    'type=bind,source=' + realpathSync(src) + ',target=' + target + ',readonly',
  ];
  const runtime = join(external(process.env.MAPBARD_RUNTIME), 'node_modules');
  const modules =
    script === 'transform.mjs'
      ? []
      : script === 'compile-worker.mjs'
        ? mount(runtime, '/opt/runtime/node_modules')
        : mount(join(runtime, 'playwright-core'), '/opt/runtime/node_modules/playwright-core');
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
      ...modules,
      ...mount(join(here, script), entry),
      ...mount(work, '/work'),
      '-w',
      '/work',
      image,
      'node',
      entry,
      ...args,
    ],
    { timeout: Math.max(1, timeout), input: stdin, encoding: 'utf8', maxBuffer: 100 * 1024 * 1024 },
  );
  if (child.error) {
    spawnSync('docker', ['rm', '-f', name], { timeout: 10000 });
    throw child.error;
  }
  if ([125, 126, 127].includes(child.status)) throw new Error(child.stderr);
  return child;
}
