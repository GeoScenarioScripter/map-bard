// Run package tests with the pnpm that started this script, not whichever pnpm is on PATH.
// Under `corepack pnpm`, a different global pnpm would otherwise refuse the pinned version.
import { spawnSync } from 'node:child_process';

const pnpm = process.env.npm_execpath;
const steps = [
  pnpm && /\.c?js$/.test(pnpm)
    ? [process.execPath, [pnpm, '-r', 'test']]
    : [pnpm ?? 'pnpm', ['-r', 'test']],
  [
    process.execPath,
    [
      'node_modules/vitest/vitest.mjs',
      'run',
      '--testTimeout',
      '20000',
      'tests/g3.integration.test.mjs',
      'tests/potomac-variants.test.mjs',
      'tests/migration-flows.test.mjs',
      'tests/v3-foundation.test.mjs',
      'tests/v3-stories.test.mjs',
      'tests/v4-galleries.test.mjs',
      'tests/v4-stories.test.mjs',
      'tests/m3-compatibility.test.mjs',
      'tests/m3-publication.test.mjs',
      'tests/atlas.test.mjs',
      'fixtures/m3-staleness/revisions.test.mjs',
      'eval/benchmarks.test.mjs',
      // Worktrees and generated copies must not run as additional integration suites.
      '--exclude',
      '**/.claude/**',
      '--exclude',
      '**/out/**',
    ],
  ],
  [process.execPath, ['--test', 'scripts/three-probe.test.mjs', 'scripts/v4-probe.test.mjs']],
  [process.execPath, ['tests/browser.smoke.mjs']],
  [process.execPath, ['packages/renderer/scripts/evidence.smoke.mjs']],
];
for (const [command, args] of steps) {
  const { status, error } = spawnSync(command, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32' && command !== process.execPath,
  });
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
}
