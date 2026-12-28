import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { digest, external, hash, here, read, save } from './inputs.mjs';
import { resolveModel } from './transport.mjs';
import { referencePolicy } from './references.mjs';

const tasks = ['T1', 'T4', 'T5', 'T7', 'T8'];
const arms = ['C1', 'C2', 'C2.5', 'C3', 'C4'];
const terminal = ['submitted', 'turn-limit', 'time-limit'];

// Keep raw provider output, generated files and exception text out of the log.
async function cell(spec, root, qualification, launch) {
  const { task, arm, slot, model } = spec;
  const dir = join(root, task + '-' + arm);
  const row = { task, arm, exitCode: null, signal: null, fault: 'launch' };
  try {
    const child = launch(
      process.execPath,
      [join(here, 'run-ablation.mjs'), 'pilot', slot, task, arm, '1', dir],
      {
        env: { ...process.env, MAPBARD_QUALIFICATION: qualification },
        windowsHide: true,
        stdio: 'ignore',
      },
    );
    await new Promise((done, fail) => {
      child.once('error', fail);
      child.once('close', (code, signal) => {
        row.exitCode = code;
        row.signal = signal;
        done();
      });
    });
    row.fault = 'missing-or-invalid-record';
    const raw = read(join(dir, 'run.json'));
    row.recordSha256 = hash(raw);
    const r = JSON.parse(raw);
    if (
      r.phase !== 'pilot' ||
      r.qualification !== spec.qualificationSha256 ||
      r.slot !== slot ||
      r.task !== task ||
      r.arm !== arm ||
      r.repeat !== '1' ||
      !isDeepStrictEqual(r.model, model) ||
      (slot === 'P7' && !matchesPolicy(r, arm, model)) ||
      !Array.isArray(r.turns) ||
      r.turns.some((t) => t.model !== undefined && t.model !== model.id)
    )
      return row;
    row.status = [...terminal, 'transport-fault', 'harness-fault', 'running'].includes(r.status)
      ? r.status
      : null;
    row.turns = r.turns.length;
    row.build = typeof r.build === 'boolean' ? r.build : null;
    row.metered = r.metered === true;
    for (const key of ['authorMs', 'inputTokens', 'outputTokens'])
      row[key] = Number.isSafeInteger(r[key]) ? r[key] : null;
    if (row.exitCode !== 0 || row.signal || !terminal.includes(row.status)) row.fault = 'worker';
    else if (r.integrity === true && row.build !== null && row.turns > 0 && row.turns <= 25)
      row.fault = null;
  } catch {
    // Preserve failures alongside the other four exits before stopping.
  }
  return row;
}

function matchesPolicy(record, arm, model) {
  return Object.entries(referencePolicy('P7', arm, model)).every(
    ([key, value]) => record[key] === value,
  );
}

export async function runMatrix(
  slot,
  destination,
  qualificationSha256,
  launch = spawn,
  { concurrency = 5 } = {},
) {
  assert(Number.isInteger(concurrency) && concurrency >= 1 && concurrency <= 5);
  assert.match(slot, /^P[2-7]$/);
  assert.match(qualificationSha256, /^[a-f0-9]{64}$/);
  assert(process.env.MAPBARD_QUALIFICATION, 'missing MAPBARD_QUALIFICATION');
  const qualification = external(process.env.MAPBARD_QUALIFICATION);
  const path = join(qualification, 'run.json');
  const raw = read(path);
  assert.equal(hash(raw), qualificationSha256, 'qualification digest mismatch');
  const q = JSON.parse(raw);
  const model = resolveModel(slot);
  assert(
    q.phase === 'qualification' &&
      q.slot === slot &&
      q.qualified === true &&
      q.metered === true &&
      q.status === 'submitted' &&
      (slot !== 'P7' || (q.arm === 'C1' && matchesPolicy(q, 'C1', model))) &&
      isDeepStrictEqual(q.model, model),
    'qualification does not match the selected slot and model',
  );
  const root = external(destination);
  mkdirSync(root);
  const report = {
    phase: 'pilot',
    slot,
    model,
    qualificationSha256,
    status: 'running',
    periods: [],
  };
  const record = () => save(join(root, 'matrix.json'), report);
  record();
  for (let period = 0; period < arms.length; period++) {
    // P6 and P7 dispatch the earthquake story first without changing the Latin
    // rotation or the canonical task order of the archived period.
    const order =
      slot === 'P6' || slot === 'P7' ? ['T4', ...tasks.filter((task) => task !== 'T4')] : tasks;
    const cells = [];
    for (let i = 0; i < order.length; i += concurrency) {
      const batch = order.slice(i, i + concurrency);
      cells.push(
        ...(await Promise.all(
          batch.map((task) =>
            cell(
              {
                task,
                arm: arms[(tasks.indexOf(task) + period) % arms.length],
                slot,
                model,
                qualificationSha256,
              },
              root,
              qualification,
              launch,
            ),
          ),
        )),
      );
    }
    cells.sort((a, b) => tasks.indexOf(a.task) - tasks.indexOf(b.task));
    report.periods.push({ period, cells });
    let unchanged = false;
    try {
      unchanged = digest(path) === qualificationSha256;
    } catch {
      // A deleted qualification must also stop the cohort.
    }
    if (!unchanged || cells.some((c) => c.fault)) {
      report.status = 'halted';
      report.reason = unchanged ? 'cell-fault' : 'qualification-changed';
      record();
      return report;
    }
    record();
  }
  save(
    join(root, 'manifest.json'),
    report.periods.flatMap(({ cells }) =>
      cells.map(({ task, arm }) => join(root, task + '-' + arm)),
    ),
  );
  report.status = 'complete';
  record();
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let concurrency = 5;
  const flagIndex = args.indexOf('--concurrency');
  if (flagIndex !== -1) {
    concurrency = Number(args.splice(flagIndex, 2)[1]);
  }
  const [slot, root, sha] = args;
  const report = await runMatrix(slot, root, sha, spawn, { concurrency });
  process.stdout.write(JSON.stringify(report) + '\n');
  if (report.status !== 'complete') process.exitCode = 1;
}
