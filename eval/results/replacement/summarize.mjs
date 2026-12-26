// Public counts and digests only. Failed and incomplete matrices never become a pass.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import {
  digest,
  external,
  here,
  inventory,
  json,
  read,
  stage,
  verifyCorpus,
  verifyRelease,
} from '../../harness/inputs.mjs';
import { image } from '../../harness/docker.mjs';
import { plan } from '../../harness/run-ablation.mjs';
import { instructions, kit, runtime } from '../../harness/broker.mjs';
import { verifyQualification } from '../../harness/qualify.mjs';
import { resolveModel } from '../../harness/transport.mjs';
import {
  withReference,
  referencesDigest,
  candidateReferencesDigest,
} from '../../harness/references.mjs';
import { windowMessages } from '../../harness/window.mjs';

const sum = (rows, key) => rows.reduce((total, r) => total + r[key], 0);

function verifyCohort(matrix, release) {
  const { slot, model } = matrix;
  if (slot === 'P6') {
    const trial = json(new URL('./capacity.json', import.meta.url));
    assert.equal(trial.contextBytes, 98304);
    assert.equal(trial.referencesDigest, referencesDigest);
    assert.deepEqual(model, { ...trial.model, transcriptBytes: trial.contextBytes });
  } else {
    assert.deepEqual(model, resolveModel('P7'));
    assert.equal(model.release, '0.6.1');
    assert.equal(model.referenceVersion, 'v2');
    assert.equal(model.transcriptBytes, 98304);
  }
  const dir = runtime(model.release);
  const root = external(process.env.MAPBARD_QUALIFICATION);
  const path = join(root, 'run.json');
  assert.equal(digest(path), matrix.qualificationSha256);
  const q = json(path);
  assert.equal(q.phase, 'qualification');
  assert.equal(q.slot, slot);
  assert.deepEqual(q.model, matrix.model);
  assert.deepEqual(q.archives, release);
  assert.equal(q.image, image);
  assert.equal(q.installed, digest(join(dir, 'installed.json')));
  assert.equal(q.vendor, digest(join(dir, 'vendor.json')));
  assert(q.qualified === true && q.metered === true);
  assert.deepEqual(q.screens, verifyQualification(q, root));
  const prompt = json(join(root, 'prompt.json'));
  assert.deepEqual(prompt, initialPrompt(slot, dir, null, 'C1'), 'wrong qualification prompt');
  verifyWindow(prompt.messages, q);
  return dir;
}

// Recreate only the initial files. Never replay a model action or modify the archive.
export function initialPrompt(slot, dir, task, arm) {
  assert(slot === 'P6' || slot === 'P7');
  const temporary = mkdtempSync(external(join(tmpdir(), 'mapbard-prompt-')));
  try {
    const work = join(temporary, 'project');
    if (task === null) cpSync(join(here, 'neutral'), work, { recursive: true });
    else stage(task, work);
    const docs = withReference(kit(arm, dir, work), arm, slot === 'P7' ? 'v2' : 'v1');
    return { docs, messages: instructions(work, docs) };
  } finally {
    rmSync(temporary, { recursive: true });
  }
}

// Reconstruct the UTF-8 window from the prompt and recorded feedback alone.
// The final request can have no reply when cancellation reaches the provider.
export function verifyWindow(messages, run) {
  assert.equal(run.contextBytes, 98304);
  const history = messages.slice();
  let truncatedRequests = 0;
  for (const [i, t] of run.turns.entries()) {
    assert.equal(t.turn, i + 1);
    if (t.action === undefined) {
      assert((t.deadline || run.status === 'harness-fault') && i === run.turns.length - 1);
      assert(t.inputTokens === undefined && t.outputTokens === undefined);
      break;
    }
    assert.equal(t.model, run.model.id);
    assert(t.deadline || Number.isSafeInteger(t.dispatchedMs));
    assert.equal(t.usd, null);
    assert(
      Number.isSafeInteger(t.inputTokens) &&
        Number.isSafeInteger(t.outputTokens) &&
        t.outputTokens >= 0,
    );
    assert(
      Number.isSafeInteger(t.cachedTokens) &&
        t.cachedTokens >= 0 &&
        t.cachedTokens <= t.inputTokens,
    );
    const { truncatedPairs } = windowMessages(history, run.contextBytes);
    assert.equal(t.truncatedPairs, truncatedPairs, 'transcript eviction mismatch');
    if (truncatedPairs) truncatedRequests++;
    if (i === run.turns.length - 1) break;
    assert(!t.deadline && typeof t.feedback === 'string' && t.feedback.length <= 5000);
    history.push(
      { role: 'assistant', content: JSON.stringify(t.action) },
      { role: 'user', content: t.feedback + '\nTurns left: ' + (25 - t.turn) },
    );
  }
  return truncatedRequests;
}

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
  assert.match(slot, /^P[2-7]$/);
  assert.equal(matrix.phase, 'pilot');
  assert(periods.length <= 5);
  const v7 = slot === 'P7';
  const replay = slot === 'P6' || v7;
  const release = verifyRelease(archives, v7 ? '0.6.1' : '0.6.0');
  const runtimeDir = replay && verifyCohort(matrix, release);
  const installed = v7
    ? digest(join(runtimeDir, 'installed.json'))
    : '3c7e529873f276d1fa3fb39a6be6527e12e1157feeb3278d9d0aedc19c58c0fb';
  const vendor = v7
    ? digest(join(runtimeDir, 'vendor.json'))
    : '9543f76ea4ab17c22d2e86865c04384301d01213d855ab45d927a57bc4068b51';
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
      assert.equal(r.installed, installed);
      assert.equal(r.vendor, vendor);
      const { taskDir, hashes } = verifyCorpus(task);
      assert.deepEqual(r.before, hashes);
      assert.deepEqual(r.after, hashes);
      assert(r.integrity);
      const prompt = join(dir, 'prompt.json');
      const archived = json(prompt);
      if (replay)
        assert.deepEqual(
          archived,
          initialPrompt(slot, runtimeDir, task, arm),
          'wrong pilot prompt',
        );
      const { messages } = archived;
      const submitted = messages[1].content;
      assert.equal(
        submitted.split('\nAvailable files\n')[0],
        read(join(taskDir, 'intent.md')) + '\n' + read(join(taskDir, 'quality-brief.md')),
      );
      assert.equal(Date.parse(r.cutoffAt) - Date.parse(r.startedAt), 900000);
      assert.equal(r.overrunMs, Math.max(0, r.authorMs - 900000));
      assert(r.turns.length > 0 && r.turns.length <= 25);
      if (replay && !cell.fault) {
        assert.equal(cell.fault, null);
        assert.equal(cell.exitCode, 0);
        assert.equal(cell.signal, null);
        assert.equal(cell.turns, r.turns.length);
        assert(['submitted', 'turn-limit', 'time-limit'].includes(r.status));
        for (const key of ['metered', 'inputTokens', 'outputTokens', 'authorMs', 'build'])
          assert.equal(cell[key], r[key]);
      }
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
        if (replay && arm === 'C1') {
          const vendor = json(join(runtimeDir, 'vendor.json'));
          for (const [file, sha] of Object.entries(vendor)) {
            assert.equal(r.final['vendor/' + file], sha);
            if (r.publication) assert.equal(r.publication['vendor/' + file], sha);
          }
        }
        assert.equal(!!outcome, !!r.publication);
        if (r.publication)
          assert.deepEqual(inventory(join(dir, 'terminal/publication')), r.publication);
      }
      if (outcome) assert.equal(outcome.visits.length, 4);
      rows.push({
        task,
        arm,
        ...(replay && {
          referenceSha256: r.referenceSha256,
          truncatedRequests: verifyWindow(messages, r),
        }),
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
    ...(replay && {
      cohort: v7 ? 'pilot-v7' : 'pilot-v6',
      protocol: v7 ? 'pilot-v7' : 'pilot-v6',
      contextBytes: matrix.model.transcriptBytes,
      referencesDigest: v7 ? candidateReferencesDigest : referencesDigest,
      ...(v7 && { release: '0.6.1', referenceVersion: 'v2', archives: release, installed, vendor }),
      truncatedRequests: sum(rows, 'truncatedRequests'),
    }),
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
