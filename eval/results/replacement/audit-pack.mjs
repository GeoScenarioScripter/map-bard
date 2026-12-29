// Private metadata rehearsal only. Inspect the rasters independently before
// drawing any conclusions about visible leakage. Never issue this for ratings.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { digest, external, hash, inventory, json, save } from '../../harness/inputs.mjs';
import { candidateReferencesDigest, referenceText } from '../../harness/references.mjs';
import { build, pixels } from '../../rubric/blind-pack.mjs';
import { audit } from '../../rubric/neutrality.mjs';
import { summarize } from './summarize.mjs';

const views = [
  ['desktop', 1440, 900],
  ['phone', 390, 844],
];

// Inspect the already-visible DOM text from outcome-browser, never hidden
// markup. A leak blocks the sample instead of biasing it by picking again.
export function assertNeutralFrame(capture) {
  assert(Array.isArray(capture.blocks), 'Missing visible text audit');
  for (const { text } of capture.blocks) {
    assert.equal(typeof text, 'string', 'Invalid visible text block');
    assert(
      !/mapbard|\b(?:C[1-4]|M(?:10|[1-9])|P[1-7])\b/i.test(text),
      'Visible identifier in ' + capture.screen,
    );
  }
}

// Keep both transports in the boot audit. For visual review sample the same
// two interior scroll fractions in all arms, excluding interaction probes.
export function sequence(captures, width, digestOf) {
  const selected = sample(captures, width, digestOf);
  for (const capture of selected) if (capture) assertNeutralFrame(capture);
  return selected;
}

function sample(captures, width, digestOf) {
  const frames = captures.filter(
    (c) =>
      c.viewport.width === width && c.protocol === 'file:' && c.state === 'scroll' && c.scrollY > 0,
  );
  const max = Math.max(0, ...frames.map((c) => c.scrollY));
  const pairs = [];
  for (const a of frames)
    for (const b of frames) {
      if (a.scrollY >= b.scrollY) continue;
      pairs.push({
        a,
        b,
        distance: Math.abs(a.scrollY - max / 3) + Math.abs(b.scrollY - (2 * max) / 3),
      });
    }
  for (const { a, b } of pairs.sort((l, r) => l.distance - r.distance)) {
    if (digestOf(a) !== digestOf(b)) return [a, b];
  }
  const opening = captures.find(
    (c) => c.viewport.width === width && c.protocol === 'file:' && c.state === 'rest',
  );
  if (opening && frames[0] && digestOf(opening) !== digestOf(frames[0]))
    return [opening, frames[0]];
  return [frames[0] ?? opening, undefined];
}

function specimen(root, summary, row, blanks, sampling) {
  const { slot } = summary;
  const { task, arm, recordSha256, outcomeSha256 } = row;
  assert.match(task, /^T[14578]$/);
  assert.match(arm, /^C(1|2|2\.5|3|4)$/);
  const dir = join(root, task + '-' + arm);
  assert.equal(digest(join(dir, 'run.json')), recordSha256);
  if (slot === 'P7') {
    // summarize() verified the frozen archives and reconstructed every prompt.
    // Bind the captures to those same records, including the per-arm supplement.
    const run = json(join(dir, 'run.json'));
    assert.deepEqual([run.slot, run.task, run.arm], [slot, task, arm]);
    assert.deepEqual(run.archives, summary.archives);
    assert.equal(run.installed, summary.installed);
    assert.equal(run.vendor, summary.vendor);
    assert.equal(run.referenceSha256, hash(referenceText(arm, 'v2')));
    assert.equal(row.referenceSha256, run.referenceSha256);
    assert.equal(digest(join(dir, 'prompt.json')), row.promptSha256);
  }
  const screens = join(dir, 'screens');
  let captures = [];
  let files = {};
  if (outcomeSha256) {
    const path = join(dir, 'outcome.json');
    assert.equal(digest(path), outcomeSha256);
    const outcome = json(path);
    assert.equal(outcome.task, task);
    captures = outcome.captures;
    files = inventory(screens);
    assert.equal(Object.keys(files).length, captures.length);
    for (const [i, c] of captures.entries()) {
      assert.equal(c.screen, String(i).padStart(4, '0') + '.png');
      assert(Object.hasOwn(files, c.screen), 'missing archived screenshot');
      assert(['file:', 'http:'].includes(c.protocol));
      assert(views.some(([, w, h]) => w === c.viewport.width && h === c.viewport.height));
    }
  }
  const result = {
    phase: 'pilot',
    model: slot,
    task,
    condition: arm,
    repeat: 1,
    built: !!(row.build && row.boot && row.offline),
    recordSha256,
    outcomeSha256,
    screenshotsSha256: hash(JSON.stringify(files)),
    // The blind pack needs a numeric sort key and pixel checksums. There is
    // only one repeat. Neither value represents a human adjudication.
    coverage: 0,
    coverageAdjudicated: false,
    reviewed: {},
    visualReview: 'pending',
    metadataOnly: true,
    missingFrames: [],
  };
  for (const [view, width] of views) {
    if (sampling === 'sequence') {
      const hashes = new Map();
      const selected = sequence(captures, width, (c) => {
        if (!hashes.has(c.screen))
          hashes.set(c.screen, hash(pixels(readFileSync(join(screens, c.screen)))));
        return hashes.get(c.screen);
      });
      result[view] = selected.map((c, index) => {
        if (c) return join(screens, c.screen);
        result.missingFrames.push({ view, index });
        return blanks[view];
      });
    } else
      result[view] = ['file:', 'http:'].map((protocol) => {
        const rest = captures.filter(
          (c) => c.state === 'rest' && c.viewport.width === width && c.protocol === protocol,
        );
        assert(rest.length <= 1, 'duplicate rest frame');
        if (!rest.length) {
          result.missingFrames.push({ view, protocol });
          return blanks[view];
        }
        return join(screens, rest[0].screen);
      });
    result.reviewed[view] = result[view].map((path) => hash(pixels(readFileSync(path))));
  }
  result.missing = result.missingFrames.length === 4;
  return result;
}

export function auditPack(base, destination, summary, sampling = 'sequence') {
  assert(['sequence', 'openings'].includes(sampling));
  const root = external(base);
  const dest = external(destination);
  assert.equal(digest(join(root, 'matrix.json')), summary.matrixSha256);
  assert.match(summary.slot, /^P[2-7]$/);
  if (summary.slot === 'P6') assert.equal(summary.cohort, 'pilot-v6');
  if (summary.slot === 'P7') {
    assert.equal(summary.cohort, 'pilot-v7');
    assert.equal(summary.release, '0.6.1');
    assert.equal(summary.referenceVersion, 'v2');
    assert.equal(summary.referencesDigest, candidateReferencesDigest);
    assert.equal(summary.contextBytes, 98304);
    assert.equal(sampling, 'sequence');
    assert.equal(Object.keys(summary.archives).length, 5);
    for (const digest of [summary.installed, summary.vendor, ...Object.values(summary.archives)])
      assert.match(digest, /^[a-f0-9]{64}$/);
  }
  assert(summary.finished && !summary.faults && !summary.lateDispatches, 'invalid pilot matrix');
  mkdirSync(dest);
  const blanks = {};
  for (const [view, width, height] of views) {
    const frame = new PNG({ width, height });
    frame.data.fill(255);
    blanks[view] = join(dest, 'missing-' + view + '.png');
    writeFileSync(blanks[view], PNG.sync.write(frame, { colorType: 2 }));
  }
  const rows = summary.rows.map((row) => specimen(root, summary, row, blanks, sampling));
  const pack = join(dest, 'pack');
  build(rows, pack, 'pilot', true);
  const checks = audit(pack);
  assert(checks.specimens === 25 && checks.images === 100 && checks.guesses === 3);
  const placeholderImages = rows.reduce((n, r) => n + r.missingFrames.length, 0);
  const result = {
    ...checks,
    sampling,
    distinctImages: new Set(rows.flatMap((row) => Object.values(row.reviewed).flat())).size,
    matrixSha256: summary.matrixSha256,
    capturedImages: checks.images - placeholderImages,
    placeholderImages,
    placeholderSpecimens: rows.filter((r) => r.missing).length,
    partialSpecimens: rows.filter((r) => !r.missing && r.missingFrames.length).length,
    metadataOnly: true,
    ratings: false,
  };
  save(join(dest, 'summary.json'), result);
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [base, destination] = process.argv.slice(2);
  const result = auditPack(
    base,
    destination,
    summarize(base, process.env.MAPBARD_ARCHIVES),
    process.argv[4],
  );
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}
