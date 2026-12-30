import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import process from 'node:process';
import { inventory, verifyCorpus } from './inputs.mjs';
import { scoreOutcome } from './outcome-score.mjs';

const json = async (path) => JSON.parse(await readFile(path, 'utf8'));
const revisedCounts = {
  T1: 2,
  T2: 6,
  T3: 1,
  T4: 1,
  T5: 1,
  T6: 1,
  T7: 1,
  T8: 1,
  T9: 1,
  T10: 1,
  T11: 1,
  T12: 1,
  T13: 1,
  T14: 1,
  T15: 1,
  T16: 1,
  T17: 1,
  T18: 1,
  T19: 1,
  T20: 1,
  T21: 1,
  T22: 1,
  T23: 1,
  T24: 1,
  T25: 1,
  T26: 2,
  T27: 1,
  T28: 1,
  T29: 2,
  T30: 1,
  T31: 1,
};

export async function evaluateOutcome({
  publication,
  taskDir,
  changes,
  hardware = false,
  screens,
  trustedLocal = false,
  decisions,
}) {
  const oracle = await json(join(taskDir, 'oracle.json'));
  const traps = await json(join(taskDir, 'traps.json'));
  const task = oracle.task;
  assert.equal(resolve(taskDir), resolve(verifyCorpus(task).taskDir), 'Use reviewed corpus only');
  if (changes !== undefined) {
    const mutation = await json(join(taskDir, 'mutations.json'));
    assert.equal(
      Object.keys(changes[task] ?? {}).length,
      revisedCounts[task],
      'Incomplete audit changes',
    );
    assert.ok(
      Math.abs(changes[task][mutation.claimId] - mutation.revisedValue) < 1e-9,
      'Revision does not match the frozen mutation',
    );
  }
  let measurement;
  if (decisions !== undefined) {
    assert.ok(
      Array.isArray(decisions) && !screens && !hardware && !trustedLocal,
      'Replay uses archived captures only',
    );
    measurement = await json(publication);
    assert.equal(measurement.task, task);
    assert.equal(
      measurement.drift !== null,
      changes !== undefined,
      'Replay must preserve the revision',
    );
    assert.ok(
      ![...measurement.claims, ...measurement.traps].some((x) => x.adjudication),
      'Replay the original measurement',
    );
  } else if (trustedLocal) {
    const { capturePublication } = await import('./outcome-browser.mjs');
    measurement = await capturePublication(publication, { hardware, screens: !!screens });
  } else {
    assert(!hardware, 'Hardware timing requires a reviewed local publication and dedicated host');
    const files = inventory(publication);
    assert.ok(files['index.html']);
    const { runWorker } = await import('./docker.mjs');
    const worker = runWorker({
      work: publication,
      script: 'outcome-browser.mjs',
      args: ['/work', ...(screens ? ['--screens'] : [])],
      timeout: 240000,
    });
    assert.equal(worker.status, 0, worker.stderr);
    measurement = JSON.parse(worker.stdout);
  }
  if (screens) {
    await mkdir(screens, { recursive: true });
    for (const [i, c] of measurement.captures.entries()) {
      c.screen = String(i).padStart(4, '0') + '.png';
      await writeFile(join(screens, c.screen), Buffer.from(c.png, 'base64'), { flag: 'wx' });
      delete c.png;
    }
  }
  const scores = scoreOutcome({
    captures: measurement.captures,
    oracle,
    traps,
    changes,
    decisions,
  });
  const changed = scores.claims.filter((c) => c.expected !== c.original);
  const drift =
    changes === undefined ? null : Object.fromEntries(changed.map((c) => [c.id, c.status]));
  return { ...measurement, ...scores, drift };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      changes: { type: 'string' },
      screens: { type: 'string' },
      decisions: { type: 'string' },
      'trusted-local': { type: 'boolean' },
      hardware: { type: 'boolean' },
    },
  });
  assert.equal(
    positionals.length,
    2,
    'Usage: node evaluate-outcome.mjs <publication-or-report> <task-directory> [--screens dir] [--changes changes.json] [--decisions decisions.json] [--trusted-local [--hardware]]',
  );
  const report = await evaluateOutcome({
    publication: positionals[0],
    taskDir: positionals[1],
    changes: values.changes && (await json(values.changes)),
    screens: values.screens,
    decisions: values.decisions && (await json(values.decisions)),
    trustedLocal: values['trusted-local'],
    hardware: values.hardware,
  });
  process.stdout.write(JSON.stringify(report) + '\n');
}
