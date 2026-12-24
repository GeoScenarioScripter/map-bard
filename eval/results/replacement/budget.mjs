// Recompute request sizes without contacting a provider or executing any action.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { external, json } from '../../harness/inputs.mjs';
import { withReference, referencesDigest } from '../../harness/references.mjs';
import { windowMessages } from '../../harness/window.mjs';
import { summarize } from './summarize.mjs';

export function replay({ messages }, run) {
  const history = messages.slice();
  const next = messages.map((m) => ({ ...m }));
  next[0].content = withReference({ 'guide.md': next[0].content }, run.arm)['guide.md'];
  next[1].content += '\nsyntax.md';
  let observedBytes = 0,
    revisedBytes = 0,
    revisedTruncations = 0;
  for (const t of run.turns) {
    const prior = windowMessages(history);
    if (t.truncatedPairs !== undefined) assert.equal(t.truncatedPairs, prior.truncatedPairs);
    const revised = windowMessages(next, 98304);
    observedBytes += Buffer.byteLength(JSON.stringify(prior.kept));
    revisedBytes += Buffer.byteLength(JSON.stringify(revised.kept));
    if (revised.truncatedPairs) revisedTruncations++;
    if (t.feedback !== undefined) {
      const pair = [
        { role: 'assistant', content: JSON.stringify(t.action) },
        { role: 'user', content: t.feedback + '\nTurns left: ' + (25 - t.turn) },
      ];
      history.push(...pair);
      next.push(...pair);
    }
  }
  return { observedBytes, revisedBytes, revisedTruncations };
}

export function budget(base, archives) {
  const summary = summarize(base, archives);
  assert.equal(summary.slot, 'P5');
  const rows = summary.rows.map((row) => {
    const path = join(external(base), row.task + '-' + row.arm);
    const replayed = replay(json(join(path, 'prompt.json')), json(join(path, 'run.json')));
    return { task: row.task, arm: row.arm, ...replayed };
  });
  const sum = (key) => rows.reduce((total, r) => total + r[key], 0);
  const additionalBytes = sum('revisedBytes') - sum('observedBytes');
  return {
    matrixSha256: summary.matrixSha256,
    referencesDigest,
    completed: rows.length,
    observedInput: summary.reportedInput,
    cachedInput: summary.cachedInput,
    observedOutput: summary.reportedOutput,
    unmetered: summary.unmetered,
    additionalBytes,
    revisedTruncations: sum('revisedTruncations'),
    // A sensitivity calculation on identical actions, never a bill or quota estimate.
    inputAtFourBytesPerAddedToken: summary.reportedInput + Math.ceil(additionalBytes / 4),
    inputAtThreeBytesPerAddedToken: summary.reportedInput + Math.ceil(additionalBytes / 3),
  };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.stdout.write(
    JSON.stringify(budget(process.argv[2], process.env.MAPBARD_ARCHIVES), null, 2) + '\n',
  );
}
