import assert from 'node:assert/strict';
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { edit, probe, transform } from './broker.mjs';
import { generate } from './transport.mjs';

export async function author({
  report,
  work,
  arm,
  docs,
  messages,
  root,
  record,
  infer = generate,
  budgetMs = 900000,
}) {
  const { slot, model } = report;
  const start = Date.now();
  report.startedAt = new Date(start).toISOString();
  report.cutoffAt = new Date(start + budgetMs).toISOString();
  report.usd = model.tier === 'pilot' && slot !== 'P1' ? null : 0;
  const remaining = () => budgetMs - (Date.now() - start);
  let checks = 0;
  try {
    for (let turn = 1; turn <= 25 && remaining() > 0; turn++) {
      const at = Date.now();
      const entry = { turn };
      report.turns.push(entry);
      try {
        const answer = await infer({
          slot,
          messages,
          signal: globalThis.AbortSignal.timeout(Math.max(1, remaining())),
        });
        assert.equal(answer.model, model.id);
        Object.assign(entry, answer, { latencyMs: Date.now() - at });
        for (const key of ['inputTokens', 'outputTokens']) report[key] += answer[key];
        if (answer.usd === null) report.usd = null;
        else if (report.usd !== null) report.usd += answer.usd;
        if (remaining() <= 0) {
          entry.deadline = true;
          break;
        }
        const { action } = answer;
        entry.dispatchedMs = Date.now() - start;
        let feedback;
        if (['check', 'explain', 'finish'].includes(action.tool)) {
          if (action.tool !== 'explain') {
            entry.snapshot = checks++;
            cpSync(work, join(root, 'snapshot-' + entry.snapshot), { recursive: true });
          }
          if (remaining() <= 0) {
            entry.deadline = true;
            break;
          }
          if (action.tool === 'finish') {
            report.status = 'submitted';
            break;
          }
          const result = probe({
            work,
            arm,
            operation: action.tool,
            id: action.tool === 'explain' ? action.path : undefined,
            target: join(root, 'tool-' + turn),
            timeout: remaining(),
          });
          feedback = JSON.stringify(result);
        } else if (action.tool === 'transform') {
          const result = transform(work, action.content, remaining(), remaining);
          if (result.ok) report.transforms.push(action.content);
          feedback = JSON.stringify(result);
        } else feedback = edit(work, arm, action, docs);
        if (remaining() <= 0) {
          entry.deadline = true;
          break;
        }
        entry.feedback = feedback.slice(0, 5000);
        messages.push(
          { role: 'assistant', content: JSON.stringify(action) },
          { role: 'user', content: entry.feedback + '\nTurns left: ' + (25 - turn) },
        );
      } catch (error) {
        if (
          remaining() > 0 ||
          (!['AbortError', 'TimeoutError'].includes(error.name) && error.code !== 'ETIMEDOUT')
        )
          throw error;
        entry.deadline = true;
        break;
      } finally {
        entry.wallMs = Date.now() - at;
        record();
      }
    }
  } finally {
    report.authorMs = Date.now() - start;
    report.overrunMs = Math.max(0, report.authorMs - budgetMs);
    report.inferenceMs = report.turns.reduce(
      (sum, turn) => sum + (Number.isInteger(turn.latencyMs) ? turn.latencyMs : 0),
      0,
    );
    report.transportFallbackTurns = report.turns.filter((turn) => turn.httpsFallback).length;
    report.metered = report.turns.every(
      (turn) => Number.isInteger(turn.inputTokens) && Number.isInteger(turn.outputTokens),
    );
    if (!report.metered) report.usd = null;
  }
  if (report.status === 'running') {
    const completedTurns = report.turns.filter((turn) => !turn.deadline);
    const degradedTransport =
      remaining() <= 0 &&
      completedTurns.length > 0 &&
      completedTurns.every((turn) => turn.httpsFallback);
    report.status = degradedTransport
      ? 'transport-fault'
      : remaining() <= 0
        ? 'time-limit'
        : 'turn-limit';
  }
}
