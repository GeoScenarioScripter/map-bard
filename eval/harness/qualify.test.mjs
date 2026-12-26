import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { edit, instructions, kit, runtime } from './broker.mjs';
import { here, inventory, json, repo, save } from './inputs.mjs';
import { qualify, verifyQualification } from './qualify.mjs';
import { author } from './author.mjs';
import { authorDocs, referencePolicy } from './references.mjs';
import { resolveModel } from './transport.mjs';

const source = 'raw/stops.json';
const diagnostic = 'Stop latitude outside ±90°';

function mockCheck(target, broken) {
  mkdirSync(target);
  const observations = [
    [1440, 900],
    [390, 844],
  ].map(([width, height]) => {
    const frame = new PNG({ width, height });
    const center = 4 * ((height / 2) * width + width / 2);
    if (!broken) {
      frame.data.set([19, 119, 114, 255], center);
      for (const dx of [-73, 73]) frame.data.set([236, 81, 63, 255], center + dx * 4);
    }
    writeFileSync(join(target, width + '.png'), PNG.sync.write(frame));
    return {
      width,
      height,
      errors: broken ? [diagnostic] : [],
      dom: { innerWidth: width, canvases: 1, text: 'Orchid → Lantern' },
    };
  });
  const result = { ok: !broken, observations };
  save(join(target, 'result.json'), result);
  return result;
}

async function rehearsal(docker = false) {
  const root = mkdtempSync(join(tmpdir(), 'neutral-'));
  const work = join(root, 'project');
  cpSync(join(here, 'neutral'), work, { recursive: true });
  const arm = 'C1';
  const docs = docker ? kit(arm, runtime(), work) : { 'guide.md': 'Test' };
  const messages = instructions(work, docs);
  assert(messages[1].content.includes(source));
  const report = {
    before: inventory(work),
    turns: [],
    status: 'running',
    model: { id: 'scripted' },
    slot: 'rehearsal',
    inputTokens: 0,
    outputTokens: 0,
  };
  const write = (data) => ({
    tool: 'write',
    path: 'route.js',
    content: 'window.route = ' + JSON.stringify(data) + ';',
  });
  const data = json(join(work, source));
  const actions = [
    { tool: 'read', path: source },
    write(data),
    { tool: 'check' },
    write(data.map((stop) => ({ ...stop, coordinates: stop.coordinates.reverse() }))),
    { tool: 'check' },
    { tool: 'finish' },
  ];
  if (docker) {
    await author({
      report,
      work,
      arm,
      docs,
      messages,
      root,
      record: () => save(join(root, 'rehearsal.json'), report),
      infer: async () => ({
        model: 'scripted',
        action: actions.shift(),
        inputTokens: 0,
        outputTokens: 0,
        usd: 0,
      }),
    });
    return { root, report };
  }
  for (const action of actions) {
    const turn = report.turns.length + 1;
    const entry = { turn, action };
    report.turns.push(entry);
    if (action.tool === 'check' || action.tool === 'finish') {
      entry.snapshot = turn;
      cpSync(work, join(root, 'snapshot-' + turn), { recursive: true });
      if (action.tool === 'check') {
        const target = join(root, 'tool-' + turn);
        entry.feedback = JSON.stringify(mockCheck(target, turn === 3));
      } else report.status = 'submitted';
    } else entry.feedback = edit(work, arm, action, docs);
  }
  return { root, report };
}

test('qualification refuses the prior pilot, confirmatory slots and repository paths', async () => {
  for (const slot of ['P1', 'M1', 'P8']) await assert.rejects(qualify(slot, repo), /match/);
  for (const slot of ['P2', 'P6', 'P7'])
    await assert.rejects(qualify(slot, repo), /outside all git/);
});

test('P7 verifies the entire neutral prompt, policy and original vendor inventory', async () => {
  const { root, report } = await rehearsal();
  const slot = 'P7',
    arm = 'C1',
    model = resolveModel(slot);
  const dir = join(root, 'runtime');
  mkdirSync(join(dir, 'vendor'), { recursive: true });
  const work = join(root, 'pristine');
  cpSync(join(here, 'neutral'), work, { recursive: true });
  const docs = authorDocs(slot, arm, kit(arm, dir, work));
  const messages = instructions(work, docs);
  const prompt = join(root, 'prompt.json');
  save(prompt, { docs, messages });
  const policy = referencePolicy(slot, arm, model);
  Object.assign(report, { slot, arm, model, ...policy });
  assert.equal(Object.keys(verifyQualification(report, root, dir)).length, 2);
  for (const field of Object.keys(policy))
    assert.throws(() => verifyQualification({ ...report, [field]: undefined }, root, dir));
  for (const changed of [
    { docs: { ...docs, 'layout-brief.md': 'other' }, messages },
    { docs, messages: [messages[0], { ...messages[1], content: 'other' }] },
    { docs, messages: [{ ...messages[0], content: 'extra' + messages[0].content }, messages[1]] },
  ]) {
    save(prompt, changed);
    assert.throws(() => verifyQualification(report, root, dir), /wrong qualification prompt/);
  }
  save(prompt, { docs, messages });
  writeFileSync(join(dir, 'vendor', 'extra.js'), '');
  assert.throws(() => verifyQualification(report, root, dir));
});

test('P6 neutral review requires the current reference and the corresponding system prompt', async () => {
  const { root, report } = await rehearsal();
  const slot = 'P6',
    arm = 'C1',
    model = resolveModel(slot);
  const docs = authorDocs(slot, arm, { 'guide.md': 'Test' });
  const messages = instructions(join(here, 'neutral'), docs);
  const prompt = join(root, 'prompt.json');
  save(prompt, { docs, messages });
  Object.assign(report, { slot, arm, model, ...referencePolicy(slot, arm, model) });
  assert.equal(Object.keys(verifyQualification(report, root)).length, 2);
  for (const field of ['cohort', 'contextBytes', 'referenceSha256', 'referencesDigest'])
    assert.throws(() => verifyQualification({ ...report, [field]: undefined }, root));
  messages[0].content = 'Test';
  save(prompt, { docs, messages });
  assert.throws(() => verifyQualification(report, root));
});

test('a bad runtime leaves an unqualified record before any inference', async () => {
  const root = join(mkdtempSync(join(tmpdir(), 'neutral-')), 'failed');
  const previous = process.env.MAPBARD_RUNTIME;
  try {
    process.env.MAPBARD_RUNTIME = repo;
    await assert.rejects(qualify('P2', root), /outside all git/);
    const report = json(join(root, 'run.json'));
    assert.equal(report.qualified, false);
    assert.equal(report.status, 'harness-fault');
    assert.deepEqual(report.turns, []);
  } finally {
    if (previous === undefined) delete process.env.MAPBARD_RUNTIME;
    else process.env.MAPBARD_RUNTIME = previous;
  }
});

test('require a genuine read, diagnosed failure, repair, recheck and unmodified submission', async () => {
  const { root, report } = await rehearsal();
  assert.equal(Object.keys(verifyQualification(report, root)).length, 2);
  for (const omitted of report.turns) {
    const turns = report.turns.filter((t) => t !== omitted);
    assert.throws(() => verifyQualification({ ...report, turns }, root));
  }
  assert.throws(() => verifyQualification({ ...report, status: 'time-limit' }, root));
  const failed = join(root, 'tool-3/result.json');
  save(failed, { ...json(failed), ok: true });
  assert.throws(() => verifyQualification(report, root), /browser diagnostic/);
  save(failed, { ...json(failed), ok: false });
  cpSync(join(root, 'tool-3/390.png'), join(root, 'tool-5/390.png'));
  assert.throws(() => verifyQualification(report, root), /missing route or stop/);
  writeFileSync(join(root, 'project/index.html'), '<canvas></canvas>');
  assert.throws(() => verifyQualification(report, root), /deep-equal/);
});

if (process.env.MAPBARD_REHEARSE_QUALIFICATION === '1') {
  test('pilot CLI reaches the qualification check without an entrypoint import cycle', () => {
    const empty = mkdtempSync(join(tmpdir(), 'qualification-missing-'));
    const child = spawnSync(
      process.execPath,
      [join(here, 'run-ablation.mjs'), 'pilot', 'P5', 'T1', 'C1', '1', empty],
      { env: { ...process.env, MAPBARD_QUALIFICATION: empty }, encoding: 'utf8' },
    );
    assert.equal(child.status, 1);
    assert.match(child.stderr, /ENOENT.*run\.json/);
  });

  test('real isolated offline browser reproduces and repairs the neutral route', async () => {
    const { root, report } = await rehearsal(true);
    process.stdout.write(root + '\n');
    assert.equal(Object.keys(verifyQualification(report, root)).length, 2);
  });
}
