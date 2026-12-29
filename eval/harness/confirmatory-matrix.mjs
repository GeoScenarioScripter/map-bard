// Generate plans without reading task contents. Execute one explicitly selected slot at a time.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { corpusDigest, digest, external, hash, json } from './inputs.mjs';
import { plan, run, requireProtocol } from './run-ablation.mjs';
import { drift, summarizeDriftRow, auditChanges } from './run-drift.mjs';
import { modes } from './broker.mjs';

export const slots = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10'];
export const cellId = ({ slot, task, arm, repeat }) => [slot, task, arm, repeat].join('-');

export function matrix() {
  const cells = [];
  for (const repeat of ['1', '2', '3'])
    for (let n = 1; n <= 13; n++)
      for (const slot of slots) {
        const arms = Object.keys(modes).filter(
          (a) => a !== 'C2.5' || slot === 'M1' || slot === 'M2',
        );
        // Rotate which arm goes first across tasks and repeats.
        const start = (n + Number(repeat) - 2) % arms.length;
        for (const arm of [...arms.slice(start), ...arms.slice(0, start)])
          cells.push(plan('confirmatory', slot, 'T' + n, arm, repeat));
      }
  return cells;
}

const fingerprint = (spec) => hash(JSON.stringify([corpusDigest, spec]));
function record(dir, spec) {
  const path = join(dir, 'run.json');
  assert(
    existsSync(path),
    'Incomplete run. Preserve and adjudicate before resuming ' + cellId(spec),
  );
  const r = json(path);
  for (const [k, v] of Object.entries(spec)) assert.deepEqual(r[k], v, 'Run mismatch ' + k);
  assert(
    ['submitted', 'time-limit', 'turn-limit'].includes(r.status) && r.integrity,
    'Unresolved fault ' + cellId(spec),
  );
  assert.deepEqual(r.before, r.after);
  assert.equal(typeof r.build, 'boolean');
  return { fingerprint: fingerprint(spec), run: digest(path) };
}

function seal(path, data) {
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
}

// A missing completion receipt after dispatch is ambiguous. Never silently buy another run.
export async function execute(
  cells,
  root,
  { intervalMs = 30000, dispatch = run, sleep = delay } = {},
) {
  assert(Number.isSafeInteger(intervalMs) && intervalMs >= 1000);
  mkdirSync(root, { recursive: true });
  const completed = [];
  for (const spec of cells) {
    const dir = join(root, cellId(spec));
    const receipt = dir + '.complete.json';
    if (existsSync(receipt)) {
      assert.deepEqual(json(receipt), record(dir, spec), 'Changed run');
    } else {
      const claim = dir + '.started.json';
      assert(!existsSync(dir) && !existsSync(claim), 'Unresolved prior dispatch ' + cellId(spec));
      await sleep(intervalMs);
      seal(claim, { fingerprint: fingerprint(spec) });
      await dispatch(spec, dir);
      seal(receipt, record(dir, spec));
    }
    completed.push(dir);
  }
  return completed;
}

export async function offlineDrift(root, destination, { cells = matrix(), replay = drift } = {}) {
  const first = cells.filter((s) => s.repeat === '1');
  const sources = first.map((spec) => {
    const dir = join(root, cellId(spec));
    assert.deepEqual(json(dir + '.complete.json'), record(dir, spec));
    return { dir, spec, source: digest(join(dir, 'run.json')) };
  });
  mkdirSync(destination, { recursive: true });
  const rows = [];
  let changes;
  for (const { dir, spec, source } of sources) {
    const out = join(destination, cellId(spec));
    const receipt = out + '.complete.json';
    if (!existsSync(receipt)) {
      assert(!existsSync(out), 'Incomplete replay ' + cellId(spec));
      const r = json(join(dir, 'run.json'));
      if (r.build && r.publication) {
        if (replay === drift) changes ??= auditChanges();
        await replay(dir, out, changes);
      } else {
        mkdirSync(out);
        seal(join(out, 'drift.json'), { ...spec, reason: 'no-baseline-publication' });
      }
      seal(receipt, { source, report: digest(join(out, 'drift.json')) });
    }
    assert.deepEqual(json(receipt), { source, report: digest(join(out, 'drift.json')) });
    const report = json(join(out, 'drift.json'));
    assert.equal(cellId(report), cellId(spec));
    rows.push(summarizeDriftRow(report));
  }
  const fields = ['phase', 'task', 'model', 'condition', 'repeatId', 'blocked', 'fresh', 'reason'];
  const csv =
    [
      fields.join(','),
      ...rows.map((row) =>
        fields
          .map((field) => {
            const value = String(row[field] ?? 'NA');
            assert(!/[,\r\n"]/.test(value), 'Invalid drift field');
            return value;
          })
          .join(','),
      ),
    ].join('\n') + '\n';
  const file = join(destination, 'drift.csv');
  if (existsSync(file)) assert.equal(digest(file), hash(csv), 'Changed drift summary');
  else writeFileSync(file, csv, { flag: 'wx' });
  return rows;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const {
    values: { slot, execute: target, drift: source, out, interval },
  } = parseArgs({
    options: {
      slot: { type: 'string' },
      execute: { type: 'string' },
      drift: { type: 'string' },
      out: { type: 'string' },
      interval: { type: 'string' },
    },
  });
  assert(!slot || slots.includes(slot));
  const cells = matrix().filter((c) => !slot || c.slot === slot);
  let result;
  if (target !== undefined) {
    assert(
      slot && !source && !out && target && process.env.MAPBARD_MATRIX_SLOT === slot,
      'Select and authorize one slot',
    );
    assert(!cells[0].model.blocked, 'Blocked model pin');
    requireProtocol();
    // run() independently requires the exact clean tagged revision and provider authorization.
    result = await execute(cells, external(target), { intervalMs: Number(interval ?? 30000) });
  } else if (source !== undefined) {
    assert(!slot && source && out);
    result = await offlineDrift(external(source), external(out));
  } else
    result = {
      runs: cells.length,
      drift: cells.filter((c) => c.repeat === '1').length,
      cells: cells.map(cellId),
    };
  process.stdout.write(JSON.stringify(result) + '\n');
}
