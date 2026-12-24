// Private metadata rehearsal only. Inspect the rasters independently before
// drawing any conclusions about visible leakage. Never issue this for ratings.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { digest, external, hash, inventory, json, save } from '../../harness/inputs.mjs';
import { build, pixels } from '../../rubric/blind-pack.mjs';
import { audit } from '../../rubric/neutrality.mjs';
import { summarize } from './summarize.mjs';

const views = [
  ['desktop', 1440, 900],
  ['phone', 390, 844],
];

function specimen(root, slot, row, blanks) {
  const { task, arm, recordSha256, outcomeSha256 } = row;
  assert.match(task, /^T[14578]$/);
  assert.match(arm, /^C(1|2|2\.5|3|4)$/);
  const dir = join(root, task + '-' + arm);
  assert.equal(digest(join(dir, 'run.json')), recordSha256);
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

export function auditPack(base, destination, summary) {
  const root = external(base);
  const dest = external(destination);
  assert.equal(digest(join(root, 'matrix.json')), summary.matrixSha256);
  assert.match(summary.slot, /^P[2-6]$/);
  if (summary.slot === 'P6') assert.equal(summary.cohort, 'pilot-v6');
  assert(summary.finished && !summary.faults && !summary.lateDispatches, 'invalid pilot matrix');
  mkdirSync(dest);
  const blanks = {};
  for (const [view, width, height] of views) {
    const frame = new PNG({ width, height });
    frame.data.fill(255);
    blanks[view] = join(dest, 'missing-' + view + '.png');
    writeFileSync(blanks[view], PNG.sync.write(frame, { colorType: 2 }));
  }
  const rows = summary.rows.map((row) => specimen(root, summary.slot, row, blanks));
  const pack = join(dest, 'pack');
  build(rows, pack, 'pilot');
  const checks = audit(pack);
  assert(checks.specimens === 25 && checks.images === 100 && checks.guesses === 3);
  const placeholderImages = rows.reduce((n, r) => n + r.missingFrames.length, 0);
  const result = {
    ...checks,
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
  const result = auditPack(base, destination, summarize(base, process.env.MAPBARD_ARCHIVES));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}
