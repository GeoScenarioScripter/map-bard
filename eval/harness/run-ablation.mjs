import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, cpSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { image } from './docker.mjs';
import { edit, instructions, kit, modes, probe, runtime, transform } from './broker.mjs';
import {
  external,
  digest,
  inventory,
  json,
  repo,
  save,
  stage,
  verifyCorpus,
  verifyRelease,
} from './inputs.mjs';
import { generate, resolveModel } from './transport.mjs';
import { evaluateOutcome } from './evaluate-outcome.mjs';

export function plan(phase, slot, task, arm, repeat) {
  assert(['pilot', 'confirmatory'].includes(phase));
  assert.match(task, /^T[1-9]$/);
  assert(Object.hasOwn(modes, arm));
  if (phase === 'pilot') {
    assert.match(slot, /^P[1-5]$/);
    assert(['T1', 'T4', 'T5', 'T7', 'T8'].includes(task));
    assert.equal(repeat, '1');
  } else {
    assert.match(slot, /^M[1-6]$/);
    assert.match(repeat, /^[123]$/);
    assert(arm !== 'C2.5' || ['M1', 'M2'].includes(slot));
  }
  return {
    phase,
    slot,
    task,
    arm,
    repeat,
    model: resolveModel(slot),
    pilotDomain: ['T1', 'T4', 'T5', 'T7', 'T8'].includes(task),
  };
}

function requireProtocol() {
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
  assert.equal(process.env.MAPBARD_PROTOCOL, 'eval-protocol-v1');
  assert.equal(git('rev-parse', 'refs/tags/eval-protocol-v1^{commit}'), git('rev-parse', 'HEAD'));
  assert.equal(git('status', '--porcelain', '--', 'eval', 'docs/m3-eval'), '');
}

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
        if (report.usd !== null) report.usd += answer.usd;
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
    report.metered = report.turns.every(
      (turn) => Number.isInteger(turn.inputTokens) && Number.isInteger(turn.outputTokens),
    );
    if (!report.metered) report.usd = null;
  }
  if (report.status === 'running') report.status = remaining() <= 0 ? 'time-limit' : 'turn-limit';
}

export async function run(spec, destination) {
  assert.deepEqual(spec, plan(spec.phase, spec.slot, spec.task, spec.arm, spec.repeat));
  if (spec.phase === 'confirmatory') requireProtocol();
  const { task, arm } = spec;
  const { taskDir } = verifyCorpus(task);
  const dir = runtime();
  let qualification;
  if (spec.phase === 'pilot' && spec.slot !== 'P1') {
    const { verifyQualification } = await import('./qualify.mjs');
    const path = external(process.env.MAPBARD_QUALIFICATION);
    const file = join(path, 'run.json');
    const q = json(file);
    assert.equal(q.phase, 'qualification');
    assert.equal(q.slot, spec.slot);
    assert.deepEqual(q.model, spec.model);
    assert.equal(q.image, image);
    assert.equal(q.installed, digest(join(dir, 'installed.json')));
    assert.equal(q.vendor, digest(join(dir, 'vendor.json')));
    assert(q.qualified && q.metered);
    assert.deepEqual(q.screens, verifyQualification(q, path));
    qualification = digest(file);
  }
  const root = external(destination);
  mkdirSync(root);
  const work = join(root, 'project');
  const before = stage(task, work);
  const docs = kit(arm, dir, work);
  const messages = instructions(work, docs);
  save(join(root, 'prompt.json'), { docs, messages });
  const report = {
    ...spec,
    qualification,
    image,
    archives: verifyRelease(dir),
    installed: digest(join(dir, 'installed.json')),
    vendor: digest(join(dir, 'vendor.json')),
    before,
    turns: [],
    transforms: [],
    inputTokens: 0,
    outputTokens: 0,
    usd: 0,
    status: 'running',
  };
  const record = () => save(join(root, 'run.json'), report);
  record();
  try {
    await author({ report, work, arm, docs, messages, root, record });
    // Terminal evaluation is outside author time. Never return it to a model.
    const target = join(root, 'terminal');
    cpSync(work, join(root, 'final'), { recursive: true });
    report.final = inventory(join(root, 'final'));
    const built = probe({ work, arm, target, operation: 'build' });
    report.build = built.ok;
    if (existsSync(join(target, 'mapbard.lock.json')))
      report.lock = digest(join(target, 'mapbard.lock.json'));
    const publication = join(target, 'publication');
    if (existsSync(join(publication, 'index.html'))) {
      const outcome = await evaluateOutcome({
        publication,
        taskDir,
        screens: join(root, 'screens'),
      });
      save(join(root, 'outcome.json'), outcome);
      report.publication = inventory(publication);
    }
  } catch (error) {
    report.status = 'harness-fault';
    report.error = error.message;
    throw error;
  } finally {
    report.after = Object.fromEntries(
      Object.keys(before).map((path) => [
        path,
        existsSync(join(work, path)) ? digest(join(work, path)) : null,
      ]),
    );
    report.integrity = JSON.stringify(before) === JSON.stringify(report.after);
    if (!report.integrity) report.status = 'harness-fault';
    record();
    assert(report.integrity, 'input changed');
  }
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [phase, slot, task, arm, repeat, destination] = process.argv.slice(2);
  const result = await run(plan(phase, slot, task, arm, repeat), destination);
  process.stdout.write(
    JSON.stringify({
      phase,
      slot,
      task,
      arm,
      repeat,
      status: result.status,
      build: result.build,
      turns: result.turns.length,
      authorMs: result.authorMs,
      usd: result.usd,
    }) + '\n',
  );
}
