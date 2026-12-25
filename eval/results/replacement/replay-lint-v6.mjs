// Retrospective workspace regression only. Never execute archived code or edit a snapshot.
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { compileProject, loadProjectV3, refreshProjectLockV3 } from '@mapbard/core';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { digest, json, verifyCorpus, inventory } from '../../harness/inputs.mjs';

const base = process.argv[2];
const report = base + '-lint.json';
assert.equal(digest(report), '3ca8a28c02a3770322d9c45c67f514fe418ca566bc73a73b6c7603ff9de0d285');
const { attempts, totals, matrixSha256 } = json(report);
assert.equal(digest(join(base, 'matrix.json')), matrixSha256);
let alerts = 0;
let reached = 0;
const scratch = mkdtempSync(join(tmpdir(), 'mb-replay-'));
const corpora = new Map();
try {
  for (const a of attempts) {
    if (!a.reached) {
      assert.equal(a.reason, 'lock-rejected');
      continue;
    }
    const task = a.project.split('-')[0];
    if (!corpora.has(task)) corpora.set(task, verifyCorpus(task).hashes);
    const src = join(base, a.project, a.snapshot);
    const files = inventory(src);
    for (const [file, sha] of Object.entries(corpora.get(task))) assert.equal(files[file], sha);
    const lock = join(base, a.project, a.target, 'mapbard.lock.json');
    assert.equal(digest(lock), a.lockSha256);
    const dir = join(scratch, String(reached));
    cpSync(src, dir, { recursive: true });
    const fresh = await refreshProjectLockV3(dir);
    assert(fresh.ok, JSON.stringify(fresh.diagnostics));
    assert.deepEqual(fresh.value.inputs, a.inputs);
    assert.deepEqual(fresh.value.calculations, json(lock).calculations);
    const loaded = await loadProjectV3(dir);
    assert(loaded.ok, JSON.stringify(loaded.diagnostics));
    const result = compileProject(loaded.value, STAGE1_CAPABILITIES);
    const flags = result.diagnostics.filter((d) => d.code.startsWith('CLAIM_NUMBER_'));
    assert(result.ok || flags.length, JSON.stringify(result.diagnostics));
    reached++;
    alerts += flags.length;
    for (const d of flags)
      process.stderr.write([a.project, a.target, d.code, d.message].join(' ') + '\n');
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
assert.equal(reached, totals.reached);
process.stdout.write(
  JSON.stringify({
    reached,
    originalChecks: totals.opportunities,
    originalAlerts: totals.alerts.raw,
    alerts,
  }) + '\n',
);
assert.equal(alerts, 0);
