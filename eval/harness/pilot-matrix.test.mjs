import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { setImmediate } from 'node:timers';
import { digest, here, json, repo, save } from './inputs.mjs';
import { runMatrix } from './pilot-matrix.mjs';
import { resolveModel } from './transport.mjs';
import { referencePolicy } from './references.mjs';

function fixture(t, slot = 'P5') {
  const base = mkdtempSync(join(tmpdir(), 'matrix-'));
  const root = join(base, 'cohort');
  const path = join(base, 'run.json');
  const previous = process.env.MAPBARD_QUALIFICATION;
  process.env.MAPBARD_QUALIFICATION = base;
  t.after(() => {
    if (previous === undefined) delete process.env.MAPBARD_QUALIFICATION;
    else process.env.MAPBARD_QUALIFICATION = previous;
  });
  const model = resolveModel(slot);
  const q = {
    slot,
    model,
    phase: 'qualification',
    ...(slot === 'P7' && { arm: 'C1', ...referencePolicy(slot, 'C1', model) }),
    status: 'submitted',
    qualified: true,
    metered: true,
  };
  save(path, q);
  return { root, path, base, q, sha: digest(path) };
}

// Stub only the child-process boundary. No credential, runtime or model needed.
function workers(f, alter = () => {}) {
  const calls = [];
  let closed = 0;
  function launch(exe, args, options) {
    const [script, phase, slot, task, arm, repeat, dir] = args;
    const child = new EventEmitter();
    const index = calls.length;
    calls.push({
      exe,
      script,
      phase,
      slot,
      task,
      arm,
      repeat,
      dir,
      qualification: options.env.MAPBARD_QUALIFICATION,
      stdio: options.stdio,
      closed,
    });
    const r = {
      phase,
      slot,
      task,
      arm,
      repeat,
      model: f.q.model,
      ...(slot === 'P7' && referencePolicy(slot, arm, f.q.model)),
      qualification: f.sha,
      status: 'submitted',
      turns: [{ model: f.q.model.id }],
      integrity: true,
      metered: true,
      build: index !== 1,
    };
    const exit = { code: 0, signal: null };
    alter(index, r, exit);
    setImmediate(() => {
      mkdirSync(dir);
      save(join(dir, 'run.json'), r);
      closed++;
      child.emit('close', exit.code, exit.signal);
    });
    return child;
  }
  return { launch, calls };
}

for (const slot of ['P6', 'P7'])
  test(
    slot + ' dispatches T4 first in each period and preserves the original rotation',
    async (t) => {
      const f = fixture(t, slot);
      const { launch, calls } = workers(f);
      const report = await runMatrix(slot, f.root, f.sha, launch);
      assert.equal(report.status, 'complete');
      assert.equal(new Set(calls.map((c) => c.dir)).size, 25);
      for (const { period, cells } of report.periods) {
        assert.equal(calls[period * 5].task, 'T4');
        assert.equal(calls[period * 5].arm, ['C2', 'C2.5', 'C3', 'C4', 'C1'][period]);
        assert.deepEqual(
          cells.map((c) => c.arm),
          cells.map((_, i) => ['C1', 'C2', 'C2.5', 'C3', 'C4'][(i + period) % 5]),
        );
        assert.deepEqual(
          cells.map((c) => c.task),
          ['T1', 'T4', 'T5', 'T7', 'T8'],
        );
      }
    },
  );

test('P7 rejects a mismatched qualification and halts on a stale worker policy', async (t) => {
  const f = fixture(t, 'P7');
  const { launch, calls } = workers(f, (index, r) => {
    if (index === 0) r.release = '0.6.0';
  });
  save(f.path, { ...f.q, referenceVersion: 'v1' });
  await assert.rejects(runMatrix('P7', f.root, digest(f.path), launch), /qualification/);
  assert.equal(calls.length, 0);
  save(f.path, f.q);
  const report = await runMatrix('P7', f.root, f.sha, launch);
  assert.equal(report.status, 'halted');
  assert.equal(calls.length, 5);
  assert.equal(report.periods[0].cells[1].fault, 'missing-or-invalid-record');
});

test('launch five workers per period and retain all 25 cells, including failed builds', async (t) => {
  const f = fixture(t);
  const { launch, calls } = workers(f);
  const report = await runMatrix('P5', f.root, f.sha, launch);
  assert.equal(report.status, 'complete');
  assert.equal(report.periods[0].cells[1].build, false);
  assert.deepEqual(report, json(join(f.root, 'matrix.json')));
  const manifest = json(join(f.root, 'manifest.json'));
  assert.equal(new Set(manifest).size, 25);
  assert.equal(calls.length, 25);
  for (const [i, call] of calls.entries()) {
    const period = Math.floor(i / 5);
    const task = ['T1', 'T4', 'T5', 'T7', 'T8'][i % 5];
    const arm = ['C1', 'C2', 'C2.5', 'C3', 'C4'][(i + period) % 5];
    assert.deepEqual(call, {
      exe: process.execPath,
      script: join(here, 'run-ablation.mjs'),
      phase: 'pilot',
      task,
      arm,
      slot: 'P5',
      repeat: '1',
      dir: join(f.root, task + '-' + arm),
      qualification: f.base,
      stdio: 'ignore',
      closed: period * 5,
    });
    assert.equal(manifest[i], call.dir);
  }
  await assert.rejects(runMatrix('P5', f.root, f.sha, launch), /EEXIST/);
  assert.equal(calls.length, 25);
});

test('reject invalid qualification, slot and repository paths before launching', async (t) => {
  const f = fixture(t);
  const { launch, calls } = workers(f);
  for (const slot of ['P1', 'M1', 'P6', 'P7', 'P8', 'P2'])
    await assert.rejects(runMatrix(slot, f.root, f.sha, launch));
  await assert.rejects(runMatrix('P5', repo, f.sha, launch), /outside all git/);
  await assert.rejects(runMatrix('P5', f.root, '0'.repeat(64), launch), /digest/);
  for (const override of [
    { qualified: false },
    { metered: false },
    { model: resolveModel('P4') },
    { phase: 'pilot' },
  ]) {
    save(f.path, { ...f.q, ...override });
    await assert.rejects(runMatrix('P5', f.root, digest(f.path), launch), /qualification/);
  }
  assert(!existsSync(f.root));
  assert.deepEqual(calls, []);
});

test('finish the faulting period, log only safe summaries and never retry or mix models', async (t) => {
  const f = fixture(t);
  const { launch, calls } = workers(f, (index, r, exit) => {
    if (index === 5) {
      exit.code = 1;
      r.status = 'harness-fault';
      r.error = 'private error body';
    }
    if (index === 6) r.model = resolveModel('P4');
    if (index === 7) r.turns[0].model = 'different';
    if (index === 8) throw Error('private error body');
  });
  const report = await runMatrix('P5', f.root, f.sha, launch);
  assert.equal(calls.length, 10);
  assert.equal(report.status, 'halted');
  assert.equal(report.periods[1].cells[0].exitCode, 1);
  assert.deepEqual(
    report.periods[1].cells.map((c) => c.fault),
    ['worker', 'missing-or-invalid-record', 'missing-or-invalid-record', 'launch', null],
  );
  assert(!JSON.stringify(json(join(f.root, 'matrix.json'))).includes('private error body'));
  assert(!existsSync(join(f.root, 'manifest.json')));
});

test('halt if the qualification changes during a period', async (t) => {
  const f = fixture(t);
  const { launch, calls } = workers(f, (index) => {
    if (index === 3) save(f.path, { ...f.q, qualified: false });
  });
  const report = await runMatrix('P5', f.root, f.sha, launch);
  assert.equal(calls.length, 5);
  assert.equal(report.reason, 'qualification-changed');
});

test('halt if a worker recorded a different qualification digest', async (t) => {
  const f = fixture(t);
  const { launch, calls } = workers(f, (index, r) => {
    if (index === 0) r.qualification = '0'.repeat(64);
  });
  const report = await runMatrix('P5', f.root, f.sha, launch);
  assert.equal(calls.length, 5);
  assert.equal(report.periods[0].cells[0].fault, 'missing-or-invalid-record');
});
