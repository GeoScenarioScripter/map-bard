import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { digest, read, save } from '../../harness/inputs.mjs';
import { gallery } from './gallery.mjs';

test('gallery includes missing cells, preserves PNG bytes and rejects injected labels', (t) => {
  const base = mkdtempSync(join(tmpdir(), 'mb-gallery-test-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'inputs'),
    out = join(base, 'output');
  const dir = join(root, 'T4-C1');
  mkdirSync(join(dir, 'screens'), { recursive: true });
  const matrix = join(root, 'matrix.json');
  save(matrix, {});
  const rows = ['T4', 'T1', 'T5', 'T7', 'T8'].flatMap((task) =>
    ['C1', 'C2', 'C2.5', 'C3', 'C4'].map((arm) => ({ task, arm, turns: 1 })),
  );
  const summary = {
    matrixSha256: digest(matrix),
    cohort: 'pilot-v6',
    finished: true,
    faults: 0,
    rows,
  };
  const screen = '0000.png';
  const file = join(dir, 'screens', screen);
  const viewport = { width: 390, height: 844 };
  writeFileSync(file, PNG.sync.write(new PNG(viewport)));
  const record = join(dir, 'outcome.json');
  const setState = (state) => {
    save(record, {
      captures: [{ screen, protocol: 'file:', state, viewport }],
      ignored: '<script>evil()</script>',
    });
    Object.assign(rows[0], { frames: 1, outcomeSha256: digest(record) });
  };
  setState('rest');
  assert.equal(gallery(root, out, summary), 1);
  assert.equal(digest(file), digest(join(out, 'T4-C1', screen)));
  assert.doesNotMatch(read(join(out, 'index.html')), /<script/i);
  assert.match(read(join(out, 'T8-C4.html')), /No browser captures/);
  assert.throws(() => gallery(root, out, summary), /EEXIST/);
  setState('<script>');
  assert.throws(() => gallery(root, join(base, 'unsafe'), summary), { operator: 'match' });
});
