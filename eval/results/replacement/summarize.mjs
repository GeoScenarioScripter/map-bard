// Public counts and digests only. Failed and incomplete matrices never become a pass.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import {
  digest,
  external,
  inventory,
  json,
  read,
  verifyCorpus,
  verifyRelease,
} from '../../harness/inputs.mjs';
import { image } from '../../harness/docker.mjs';
import { plan } from '../../harness/run-ablation.mjs';

const sum = (rows, key) => rows.reduce((total, r) => total + r[key], 0);

// Count repeated identical successful reads. A read can be intentional, so
// report whether its most recent copy was evicted without assigning cause.
export function readHistory(turns) {
  const last = new Map();
  let repeated = 0;
  let evicted = 0;
  for (const t of turns) {
    if (
      t.action?.tool !== 'read' ||
      !t.feedback ||
      ['Invalid read', 'Missing or binary file'].includes(t.feedback)
    )
      continue;
    const id = JSON.stringify([t.action.path, t.action.offset ?? 0, t.feedback]);
    if (last.has(id)) {
      repeated++;
      if (last.get(id) <= t.truncatedPairs) evicted++;
    }
    last.set(id, t.turn);
  }
  return { repeated, evicted };
}

export function summarize(base, archives) {
  const root = external(base);
  const matrixPath = join(root, 'matrix.json');
  const matrix = json(matrixPath);
  const { slot, qualificationSha256, periods } = matrix;
  assert.match(slot, /^P[2-5]$/);
  assert.equal(matrix.phase, 'pilot');
  assert(periods.length <= 5);
  const release = verifyRelease(archives);
  const rows = [];
  const actions = {};
  for (const [p, { period, cells }] of periods.entries()) {
    assert.equal(p, period);
    assert.equal(cells.length, 5);
    for (const [i, cell] of cells.entries()) {
      const { arm, task } = cell;
      assert.equal(task, ['T1', 'T4', 'T5', 'T7', 'T8'][i]);
      assert.equal(arm, ['C1', 'C2', 'C2.5', 'C3', 'C4'][(i + p) % 5]);
      const dir = join(root, task + '-' + arm);
      const path = join(dir, 'run.json');
      assert.equal(digest(path), cell.recordSha256);
      const r = json(path);
      for (const [key, value] of Object.entries(plan('pilot', slot, task, arm, '1')))
        assert.deepEqual(r[key], value);
      assert.equal(r.qualification, qualificationSha256);
      assert.deepEqual(r.model, matrix.model);
      assert.deepEqual(r.archives, release);
      assert.equal(r.image, image);
      assert.equal(r.installed, '3c7e529873f276d1fa3fb39a6be6527e12e1157feeb3278d9d0aedc19c58c0fb');
      assert.equal(r.vendor, '9543f76ea4ab17c22d2e86865c04384301d01213d855ab45d927a57bc4068b51');
      const { taskDir, hashes } = verifyCorpus(task);
      assert.deepEqual(r.before, hashes);
      assert.deepEqual(r.after, hashes);
      assert(r.integrity);
      const prompt = join(dir, 'prompt.json');
      const submitted = json(prompt).messages[1].content;
      assert.equal(
        submitted.split('\nAvailable files\n')[0],
        read(join(taskDir, 'intent.md')) + '\n' + read(join(taskDir, 'quality-brief.md')),
      );
      assert.equal(Date.parse(r.cutoffAt) - Date.parse(r.startedAt), 900000);
      assert.equal(r.overrunMs, Math.max(0, r.authorMs - 900000));
      assert(r.turns.length > 0 && r.turns.length <= 25);
      const metered = r.turns.filter(
        (t) => Number.isInteger(t.inputTokens) && Number.isInteger(t.outputTokens),
      );
      for (const t of metered) {
        assert.equal(t.model, r.model.id);
        assert.equal(t.usd, null);
        const name = ['read', 'write', 'check', 'transform', 'explain', 'finish'].includes(
          t.action.tool,
        )
          ? t.action.tool
          : 'invalid';
        actions[name] = (actions[name] ?? 0) + 1;
      }
      assert.equal(r.metered, metered.length === r.turns.length);
      for (const k of ['inputTokens', 'outputTokens']) assert.equal(r[k], sum(metered, k));
      assert.equal(r.usd, null);
      const outcomePath = join(dir, 'outcome.json');
      const outcome = existsSync(outcomePath) ? json(outcomePath) : null;
      if (!cell.fault) {
        assert.equal(r.status, cell.status);
        assert.deepEqual(inventory(join(dir, 'final')), r.final);
        assert.equal(!!outcome, !!r.publication);
        if (r.publication)
          assert.deepEqual(inventory(join(dir, 'terminal/publication')), r.publication);
      }
      if (outcome) assert.equal(outcome.visits.length, 4);
      rows.push({
        task,
        arm,
        status: r.status,
        fault: cell.fault,
        turns: r.turns.length,
        unmetered: r.turns.length - metered.length,
        inputTokens: r.inputTokens,
        cachedInput: sum(metered, 'cachedTokens'),
        outputTokens: r.outputTokens,
        authorMs: r.authorMs,
        overrunMs: r.overrunMs,
        lateDispatches: r.turns.filter((t) => t.dispatchedMs >= 900000).length,
        ...readHistory(r.turns),
        checks: r.turns.filter((t) => t.action?.tool === 'check' && t.snapshot !== undefined)
          .length,
        build: r.build ?? null,
        boot: outcome?.boot ?? null,
        offline: outcome?.offline ?? null,
        frames: outcome?.captures.length ?? 0,
        stateChanges:
          outcome?.visits.flatMap((v) => v.interactions).filter((event) => event.stateChanged)
            .length ?? 0,
        recordSha256: cell.recordSha256,
        promptSha256: digest(prompt),
        outcomeSha256: outcome ? digest(outcomePath) : null,
      });
    }
  }
  const finished = matrix.status === 'complete';
  if (finished) assert.equal(rows.length, 25);
  return {
    phase: 'pilot',
    slot,
    qualificationSha256,
    matrixSha256: digest(matrixPath),
    finished,
    recorded: rows.length,
    faults: rows.filter((r) => r.fault).length,
    lateDispatches: sum(rows, 'lateDispatches'),
    successfulBuilds: rows.filter((r) => r.build).length,
    passedBrowserChecks: rows.filter((r) => r.build && r.boot && r.offline).length,
    repeated: sum(rows, 'repeated'),
    evicted: sum(rows, 'evicted'),
    reportedInput: sum(rows, 'inputTokens'),
    cachedInput: sum(rows, 'cachedInput'),
    reportedOutput: sum(rows, 'outputTokens'),
    unmetered: sum(rows, 'unmetered'),
    usd: null,
    actions,
    rows,
  };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const summary = summarize(process.argv[2], process.env.MAPBARD_ARCHIVES);
  process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
  if (!summary.finished || summary.faults || summary.lateDispatches) process.exitCode = 1;
}
