// Pilot metadata check ONLY. The failed captures are visually distinguishable.
// Do not distribute this private artifact as a neutral set for raters.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { URL } from 'node:url';
import { external, hash, inventory, json, digest } from '../../harness/inputs.mjs';
import { build, pixels } from '../../rubric/blind-pack.mjs';
import { audit } from '../../rubric/neutrality.mjs';

// Inventories of the 36 frames inspected by the technical visual reviewer.
const reviewed = {
  T1: 'a87329b826107545eb5855f160f475a3fe8e6ac821f75f9523d03a8ae9d41ada',
  T4: '3af002c5e8b2e16e8c08e8db791182cd171befa66d945fe5c34ba8fc9aeadf5f',
  T5: 'c6e01543b75609b54719b6987590db6d778e242e9109e5be1e2fb1400e4c1179',
  T7: '26af5df31090f1ae55774864befe491ae1436da069e332350222d4e9ba110718',
  T8: 'e78af16f75a8602ab532bf2b976a254967cf0cecc0ac1b47413728fcd5452ef4',
};
const base = external(process.argv[2]),
  dest = external(process.argv[3]);
const summary = json(new URL('./summary.json', import.meta.url));
assert(summary.finished && summary.phase === 'pilot' && summary.successfulBuilds === 0);
const frames = {};
for (const { task, arm, outcomeSha256 } of summary.rows.filter((r) => r.arm === 'C1')) {
  const dir = join(base, task + '-' + arm);
  const path = join(dir, 'outcome.json');
  assert.equal(digest(path), outcomeSha256);
  const screens = join(dir, 'screens');
  const files = inventory(screens);
  assert.equal(hash(JSON.stringify(files)), reviewed[task]);
  const rest = json(path).captures.filter((c) => c.state === 'rest');
  frames[task] = {};
  for (const [view, width] of [
    ['desktop', 1440],
    ['phone', 390],
  ]) {
    const pair = rest.filter((c) => c.viewport.width === width);
    assert.deepEqual(
      pair.map((c) => c.protocol),
      ['file:', 'http:'],
    );
    frames[task][view] = pair.map((c) => {
      assert(Object.hasOwn(files, c.screen));
      return join(screens, c.screen);
    });
  }
}
const specimens = summary.rows.map(({ task, arm, recordSha256, build: built, outcomeSha256 }) => {
  assert.equal(digest(join(base, task + '-' + arm, 'run.json')), recordSha256);
  assert.equal(built, false);
  assert.equal(!!outcomeSha256, arm === 'C1');
  // Reuse the reviewed all-white T5 raster as the documented missing-output
  // placeholder at each size. Never count this as a capture of a missing site.
  const images = frames[arm === 'C1' ? task : 'T5'];
  const reviewed = Object.fromEntries(
    Object.entries(images).map(([k, paths]) => [
      k,
      paths.map((path) => hash(pixels(readFileSync(path)))),
    ]),
  );
  return {
    phase: 'pilot',
    task,
    model: 'P1',
    condition: arm,
    repeat: 1,
    built,
    coverage: 0,
    missing: !outcomeSha256,
    ...images,
    reviewed,
  };
});
build(specimens, dest, 'pilot', true);
process.stdout.write(
  JSON.stringify({
    ...audit(dest),
    visibleContent: 'failed sites, recognizable differences, no rating',
    placeholderSpecimens: specimens.filter((s) => s.missing).length,
  }) + '\n',
);
