import assert from 'node:assert/strict';
import process from 'node:process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { plan } from '../../harness/run-ablation.mjs';
import { image } from '../../harness/docker.mjs';
import {
  digest,
  external,
  inventory,
  json,
  read,
  verifyCorpus,
  verifyRelease,
} from '../../harness/inputs.mjs';

const base = external(process.argv[2]);
const rows = [];
const slots = ['C1', 'C2', 'C2.5', 'C3', 'C4'];
const tasks = ['T1', 'T4', 'T5', 'T7', 'T8'];
const archives = verifyRelease(process.env.MAPBARD_ARCHIVES);
const reads = new Map();
const sum = (arr) => arr.reduce((a, b) => a + b, 0);
const actions = new Map();
for (let period = 0; period < 5; period++)
  for (const [i, task] of tasks.entries()) {
    const arm = slots[(i + period) % 5];
    const dir = join(base, task + '-' + arm);
    const path = join(dir, 'run.json');
    if (!existsSync(path)) continue;
    const r = json(path);
    if (r.status === 'running') continue;
    const spec = plan('pilot', 'P1', task, arm, '1');
    for (const [key, value] of Object.entries(spec)) assert.deepEqual(r[key], value);
    assert.deepEqual(r.archives, archives);
    assert.equal(r.image, image);
    assert.equal(r.installed, '3c7e529873f276d1fa3fb39a6be6527e12e1157feeb3278d9d0aedc19c58c0fb');
    assert.equal(r.vendor, '9543f76ea4ab17c22d2e86865c04384301d01213d855ab45d927a57bc4068b51');
    const { taskDir, author } = verifyCorpus(task);
    const expected = Object.fromEntries(
      author.map((f) => [f.replace(/^data\//, 'raw/'), digest(join(taskDir, f))]),
    );
    assert.deepEqual(r.before, expected);
    assert.deepEqual(r.after, expected);
    assert(r.integrity);
    const supplied = json(join(dir, 'prompt.json')).messages[1].content.split(
      '\nAvailable files\n',
    )[0];
    assert.equal(
      supplied,
      read(join(taskDir, 'intent.md')) + '\n' + read(join(taskDir, 'quality-brief.md')),
    );
    if (reads.has(task)) assert.equal(supplied, reads.get(task));
    reads.set(task, supplied);
    const fault = r.status === 'harness-fault';
    if (!fault) {
      assert(['submitted', 'time-limit', 'turn-limit'].includes(r.status));
      assert.deepEqual(inventory(join(dir, 'final')), r.final);
      if (r.publication)
        assert.deepEqual(inventory(join(dir, 'terminal/publication')), r.publication);
      assert(r.turns.length > 0 && r.turns.length <= 25);
    }
    const metered = r.turns.filter((t) => Number.isInteger(t.inputTokens));
    for (const t of metered) {
      const name = ['read', 'write', 'transform', 'check', 'explain', 'finish'].includes(
        t.action.tool,
      )
        ? t.action.tool
        : 'invalid';
      actions.set(name, (actions.get(name) ?? 0) + 1);
    }
    assert(metered.every((t) => t.model === spec.model.id && t.usd === 0));
    for (const name of ['inputTokens', 'outputTokens', 'usd'])
      assert.equal(r[name], sum(metered.map((t) => t[name])));
    const checks = readdirSync(dir)
      .filter((f) => /^(?:terminal|tool-\d+)$/.test(f))
      .map((f) => join(dir, f, 'result.json'))
      .filter(existsSync)
      .map(json);
    const codes = checks.flatMap((c) =>
      (c.calls ?? []).flatMap((call) => call.diagnostics.map((d) => d.code)),
    );
    const out = join(dir, 'outcome.json');
    const result = existsSync(out) ? json(out) : null;
    if (!fault) assert.equal(!!result, !!r.publication);
    const interactions = result?.visits.flatMap((v) => v.interactions) ?? [];
    rows.push({
      task,
      arm,
      status: r.status,
      turns: r.turns.length,
      meteredTurns: metered.length,
      reportedInput: r.inputTokens,
      reportedOutput: r.outputTokens,
      apiUsd: r.usd,
      authorMs: r.authorMs ?? null,
      build: r.build ?? null,
      boot: result?.boot ?? null,
      offline: result?.offline ?? null,
      frames: result?.captures.length ?? 0,
      events: interactions.length,
      stateChanges: interactions.filter((x) => x.stateChanged).length,
      savedChecksIncludingTerminal: checks.length,
      cliInvocations: sum(checks.map((c) => c.calls?.length ?? 0)),
      lintFindings: codes.filter((c) => c.startsWith('CLAIM_NUMBER_')).length,
      malformed: sum(checks.map((c) => c.malformed?.length ?? 0)),
      recordSha256: digest(path),
      promptSha256: digest(join(dir, 'prompt.json')),
      terminalSha256: fault ? null : digest(join(dir, 'terminal/result.json')),
      outcomeSha256: result ? digest(out) : null,
    });
  }
const finished = rows.length === 25;
const faults = rows.filter((r) => r.status === 'harness-fault').length;
process.stdout.write(
  JSON.stringify(
    {
      phase: 'pilot',
      slot: 'P1',
      expected: 25,
      recorded: rows.length,
      finished,
      loggedHarnessFaults: faults,
      successfulBuilds: rows.filter((r) => r.build).length,
      partialMetering: rows.filter((r) => r.turns !== r.meteredTurns).length,
      reportedInput: sum(rows.map((r) => r.reportedInput)),
      reportedOutput: sum(rows.map((r) => r.reportedOutput)),
      completedActions: Object.fromEntries(actions),
      rows,
    },
    null,
    2,
  ) + '\n',
);
if (!finished || faults) process.exitCode = 1;
