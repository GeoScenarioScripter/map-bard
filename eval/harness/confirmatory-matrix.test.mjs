import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, appendFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cellId, execute, matrix, offlineDrift } from './confirmatory-matrix.mjs';
import { save } from './inputs.mjs';
import { generate } from './transport.mjs';

test('the 31-task design includes the matched comparison and no pilot slots', async () => {
  const rows = matrix();
  assert.equal(rows.length, 3906);
  assert.equal(new Set(rows.map(cellId)).size, rows.length);
  assert.equal(rows.filter((r) => r.repeat === '1').length, 1302);
  assert.equal(rows.filter((r) => r.arm === 'C2.5').length, 186);
  assert(rows.every((r) => r.phase === 'confirmatory' && r.release === '0.6.2'));
  await assert.rejects(
    generate({
      slot: 'M1',
      messages: [
        { role: 'system', content: 's' },
        { role: 'user', content: 'u' },
      ],
    }),
    /confirmatory transport locked/,
  );
});
test('resume checks receipts and never retries ambiguous, altered or faulty runs', async () => {
  const root = mkdtempSync(join(tmpdir(), 'matrix-'));
  const cells = matrix().slice(0, 3);
  const delays = [];
  const dispatch = async (spec, dir) => {
    mkdirSync(dir);
    save(join(dir, 'run.json'), {
      ...spec,
      integrity: true,
      before: {},
      after: {},
      status: 'submitted',
      build: spec.arm === 'C1',
      publication: spec.arm === 'C1' ? {} : null,
    });
  };
  const opts = { dispatch, sleep: (ms) => delays.push(ms) };
  await execute(cells.slice(0, 1), root, opts);
  const paths = await execute(cells, root, opts);
  assert.deepEqual(delays, [30000, 30000, 30000]);
  let replays = 0;
  const replay = (dir, out) => {
    replays++;
    mkdirSync(out);
    save(join(out, 'drift.json'), {
      ...cells[0],
      rebuild: true,
      blocked: false,
      drift: { value: 'supported' },
    });
  };
  for (let i = 0; i < 2; i++) {
    const rows = await offlineDrift(root, join(root, 'drift'), { cells, replay });
    assert.equal(rows[0].fresh, 1);
    assert.equal(rows[1].blocked, null);
    assert.equal(rows[2].reason, 'no-baseline-publication');
  }
  assert.equal(replays, 1);
  assert.match(
    readFileSync(join(root, 'drift', 'drift.csv'), 'utf8'),
    /confirmatory,T1,M1,C2,1,NA,NA,no-baseline-publication/,
  );
  appendFileSync(join(paths[1], 'run.json'), ' ');
  await assert.rejects(execute(cells, root, opts), /Changed run/);
  const next = matrix().slice(3, 4);
  await assert.rejects(
    execute(next, root, {
      ...opts,
      dispatch: () => {
        throw Error('disconnect');
      },
    }),
    /disconnect/,
  );
  await assert.rejects(execute(next, root, opts), /Unresolved prior/);
  await assert.rejects(execute(next, root, { ...opts, intervalMs: 0 }));
});
