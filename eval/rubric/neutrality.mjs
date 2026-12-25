import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { FLAT_DEM } from '../../tests/browser.mjs';
import { sha256 } from '../reader-study/pages.mjs';
import { build, pixels, credits, select } from './blind-pack.mjs';

export function audit(root) {
  const key = JSON.parse(readFileSync(join(root, 'private.json')));
  const entries = Object.entries(key);
  if (entries.some(([, row]) => row.phase === 'pilot')) select(Object.values(key), 'pilot');
  const rehearsal = entries.some(([, row]) => row.phase === 'rehearsal');
  if (rehearsal) select(Object.values(key), 'rehearsal', true);
  const dir = join(root, 'review');
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  assert.equal(
    readFileSync(join(dir, 'CREDITS.md'), 'utf8'),
    credits(rehearsal ? 'rehearsal' : undefined),
  );
  if (rehearsal) {
    assert.match(html, /Save inspection/);
    assert.doesNotMatch(html, /Save ratings|Record scores|rehearsal|development/i);
  }
  const files = ['index.html', 'CREDITS.md'];
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
  assert.doesNotMatch(
    html,
    /\b(?:M[1-6]|P[1-6]|T[1-9]|C[1-4](?:\.5)?|mapbard|pilot|confirmatory|model|condition|coverage|raw|token|oracle|traps|private)\b/i,
  );
  const counts = {};
  for (const [id, row] of entries) {
    assert.match(id, uuid);
    assert.ok(html.includes(JSON.stringify({ id, files: row.files, guess: row.guess })));
    if (row.guess) counts[row.condition] = (counts[row.condition] ?? 0) + 1;
    const index = { desktop: 0, phone: 0 };
    for (const { file, view } of row.files) {
      assert.ok(file.endsWith('.png'));
      assert.match(file.slice(0, -4), uuid);
      files.push(file);
      const bytes = readFileSync(join(dir, file));
      assert.deepEqual(pixels(bytes), bytes);
      assert.equal(sha256(bytes), row.reviewed[view][index[view]++]);
    }
    for (const view of ['desktop', 'phone']) {
      assert(index[view] >= 2);
      assert.equal(index[view], row.reviewed[view].length);
    }
  }
  assert.deepEqual(readdirSync(dir).sort(), files.sort());
  const guesses = Object.values(counts).reduce((a, b) => a + b, 0);
  assert.equal(guesses, rehearsal ? 0 : Math.round(entries.length / 10));
  return {
    specimens: entries.length,
    images: files.length - 2,
    guesses,
    metadata: 'checked',
    visibleContent: 'requires separate reviewer inspection',
  };
}

// Identical featureless PNG fixtures deliberately exercise metadata only.
export function fixture(root) {
  mkdirSync(root);
  const path = join(root, 'MapBard-M1-C4-private.png');
  writeFileSync(path, FLAT_DEM);
  const frames = [path, path],
    hashes = frames.map(() => sha256(FLAT_DEM));
  const input = ['T1', 'T4', 'T5', 'T7', 'T8'].flatMap((task) =>
    ['C1', 'C2', 'C2.5', 'C3', 'C4'].map((condition) => ({
      phase: 'pilot',
      model: 'P1',
      task,
      condition,
      repeat: 1,
      coverage: 0,
      built: false,
      desktop: frames,
      phone: frames,
      reviewed: { desktop: hashes, phone: hashes },
      synthetic: true,
    })),
  );
  const dir = join(root, 'synthetic');
  build(input, dir, 'pilot', true);
  return { synthetic: true, ...audit(dir) };
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [mode, path] = process.argv.slice(2);
  assert.ok(['--synthetic', '--audit'].includes(mode));
  process.stdout.write(JSON.stringify(mode === '--synthetic' ? fixture(path) : audit(path)) + '\n');
}
