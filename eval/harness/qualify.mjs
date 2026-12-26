import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { author } from './author.mjs';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { instructions, kit, runtime } from './broker.mjs';
import { image } from './docker.mjs';
import {
  digest,
  external,
  hash,
  here,
  inventory,
  json,
  read,
  save,
  verifyRelease,
} from './inputs.mjs';
import { resolveModel } from './transport.mjs';
import { authorDocs, referencePolicy, referenceText } from './references.mjs';

const neutral = join(here, 'neutral');
const source = 'raw/stops.json';
const diagnostic = 'Stop latitude outside ±90°';

// At zoom 11 the stops are 0.025° east and west of the viewport center.
function verifyFrame(file, width, height) {
  const bytes = readFileSync(file);
  const frame = PNG.sync.read(bytes);
  assert.deepEqual([frame.width, frame.height], [width, height]);
  const offset = Math.round((0.025 / 360) * 512 * 2 ** 11);
  for (const dx of [-offset, 0, offset]) {
    const i = 4 * ((height / 2) * width + width / 2 + dx);
    const rgb = dx === 0 ? [19, 119, 114] : [236, 81, 63];
    assert(
      rgb.every((v, j) => Math.abs(frame.data[i + j] - v) <= 3),
      'missing route or stop',
    );
  }
  return hash(bytes);
}

// Rebuild the initial prompt without exposing any files from the submitted project.
function verifyNeutralPrompt(root, dir) {
  const work = mkdtempSync(external(join(tmpdir(), 'mapbard-neutral-')));
  try {
    cpSync(neutral, work, { recursive: true });
    const docs = authorDocs('P7', 'C1', kit('C1', dir, work));
    const expected = { docs, messages: instructions(work, docs) };
    assert.deepEqual(json(join(root, 'prompt.json')), expected, 'wrong qualification prompt');
    return inventory(work);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

export function verifyQualification(report, root, dir = process.env.MAPBARD_RUNTIME) {
  const { turns, before } = report;
  if (report.slot === 'P6' || report.slot === 'P7') {
    assert.equal(report.arm, 'C1');
    const policy = referencePolicy(report.slot, report.arm, report.model);
    for (const [key, expected] of Object.entries(policy)) assert.equal(report[key], expected);
    if (report.slot === 'P7') {
      assert.deepEqual(report.model, resolveModel('P7'));
      assert.deepEqual(before, verifyNeutralPrompt(root, external(dir)));
    } else {
      const { docs, messages } = json(join(root, 'prompt.json'));
      assert.equal(docs['syntax.md'], referenceText('C1'));
      assert(docs['guide.md'].endsWith(docs['syntax.md']));
      assert(messages[0].role === 'system' && messages[0].content.endsWith(docs['guide.md']));
    }
  }
  const finish = turns.at(-1);
  assert(report.status === 'submitted' && finish?.action?.tool === 'finish', 'no submission');
  const input = read(join(neutral, source));
  const stops = JSON.parse(input);
  const fixed = stops.map(({ name, coordinates: [lat, lon] }) => ({
    name,
    coordinates: [lon, lat],
  }));
  const readTurn = turns.find(
    (t) => t.action?.tool === 'read' && t.action.path === source && t.feedback === input,
  );
  assert(readTurn, 'missing source read');
  const writes = turns.filter((t) => t.action?.tool === 'write' && t.feedback === 'Saved route.js');
  const checks = turns.filter((t) => t.action?.tool === 'check');
  const failed = checks.find((t) => t.feedback?.includes(diagnostic));
  const passed = checks.at(-1);
  assert(failed && passed.turn > failed.turn, 'missing diagnosis or recheck');
  const failure = json(join(root, 'tool-' + failed.turn, 'result.json'));
  assert(
    failure.ok === false &&
      failure.observations.length === 2 &&
      failure.observations.every((o) => o.errors.some((e) => e.includes(diagnostic))),
    'missing browser diagnostic',
  );
  const initial = writes.findLast((t) => t.turn < failed.turn);
  const repair = writes.at(-1);
  assert(
    initial?.turn > readTurn.turn && repair.turn > failed.turn && repair.turn < passed.turn,
    'expected read, write, diagnosed check, repair, passing check and finish in order',
  );

  // Restrict the checked page to the trusted fixture and a data-only assignment.
  // A model cannot replace the map with an imitation or change it after check.
  for (const [write, check, expected] of [
    [initial, failed, stops],
    [repair, passed, fixed],
  ]) {
    const content = write.action.content;
    const match = /^\s*window\.route\s*=\s*(\[.*\])\s*;\s*$/s.exec(content);
    assert(match, 'route.js must be one JSON assignment');
    assert.deepEqual(JSON.parse(match[1]), expected);
    const snapshot = inventory(join(root, 'snapshot-' + check.snapshot));
    assert.deepEqual(snapshot, { ...before, 'route.js': hash(content) });
  }
  const submitted = { ...before, 'route.js': hash(repair.action.content) };
  assert.deepEqual(inventory(join(root, 'snapshot-' + finish.snapshot)), submitted);
  assert.deepEqual(inventory(join(root, 'project')), submitted);
  const result = json(join(root, 'tool-' + passed.turn, 'result.json'));
  assert(result.ok && result.observations.length === 2, 'last check failed');
  const screens = {};
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    const observation = result.observations.find((o) => o.width === width);
    assert(observation?.height === height && !observation.errors.length);
    const { dom } = observation;
    assert(
      dom.innerWidth === width && dom.canvases === 1 && dom.text.includes('Orchid → Lantern'),
      'missing rendered features',
    );
    const path = 'tool-' + passed.turn + '/' + width + '.png';
    screens[path] = verifyFrame(join(root, path), width, height);
  }
  return screens;
}

export async function qualify(slot, destination) {
  assert.match(slot, /^P[2-7]$/);
  const root = external(destination);
  mkdirSync(root);
  const arm = 'C1';
  const work = join(root, 'project');
  const report = {
    phase: 'qualification',
    slot,
    arm,
    image,
    qualified: false,
    turns: [],
    transforms: [],
    inputTokens: 0,
    outputTokens: 0,
    usd: null,
    status: 'running',
  };
  const record = () => save(join(root, 'run.json'), report);
  try {
    report.model = resolveModel(slot);
    Object.assign(report, referencePolicy(slot, arm, report.model));
    const dir = runtime(report.release);
    report.archives = verifyRelease(dir, report.release);
    report.installed = digest(join(dir, 'installed.json'));
    report.vendor = digest(join(dir, 'vendor.json'));
    cpSync(neutral, work, { recursive: true });
    const docs = authorDocs(slot, arm, kit(arm, dir, work));
    report.before = inventory(work);
    const messages = instructions(work, docs);
    save(join(root, 'prompt.json'), { docs, messages });
    record();
    await author({ report, work, arm, docs, messages, root, record });
    report.screens = verifyQualification(report, root, dir);
    report.qualified = true;
    return report;
  } catch (error) {
    if (report.status === 'running') report.status = 'harness-fault';
    report.error = error.message;
    throw error;
  } finally {
    record();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { slot, qualified, screens } = await qualify(...process.argv.slice(2));
  process.stdout.write(JSON.stringify({ slot, qualified, screens }) + '\n');
}
