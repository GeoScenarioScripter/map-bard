// node --test scripts/three-probe.test.mjs
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { compileProject, loadProjectV2, refreshProjectLock } from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { budgets, workload, writeProject } from './three-scenes.mjs';

function unwrap(result) {
  assert(result.ok, JSON.stringify(result.diagnostics));
  return result.value;
}

for (const kind of ['particles', 'turbines'])
  test(kind + ' measures the full compiled workload and requires loop motion', async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'mapbard-probe-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    await writeProject(dir, kind);
    unwrap(await refreshProjectLock(dir));
    const story = unwrap(
      compileProject(unwrap(await loadProjectV2(dir)), STAGE1_CAPABILITIES, { offline: true }),
    );
    const particles = kind === 'particles';
    assert.equal(workload(story, kind).count, particles ? 10000 : 1000);
    const scene = story.scenes[0],
      phase = scene.motion.layers.find((t) => t.property === 'phase');
    phase.mode = 'step';
    assert.throws(() => workload(story, kind));
    phase.mode = 'loop';
    if (particles) scene.layers[0].particles.domain[1] *= 2;
    else scene.layers[0].model.featureIds.pop();
    assert.throws(() => workload(story, kind));
  });

test('size evidence must enforce all three thresholds', () => {
  const size = (kb) => ({ gzipBytes: kb * 1024, limit: kb * 1024, ok: true });
  const report = {
    budgets: {
      core: size(450),
      tiers: [{ ...size(200), path: 'vendor/tier-three.js' }],
      allTiers: { ...size(1200), gzipBytes: 650 * 1024 },
    },
  };
  assert.deepEqual(budgets(report), report.budgets);
  for (const entry of [report.budgets.core, report.budgets.tiers[0], report.budgets.allTiers]) {
    entry.limit++;
    assert.throws(() => budgets(report));
    entry.limit--;
  }
});
