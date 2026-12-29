import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { PNG } from 'playwright-core/lib/utilsBundle';
import { digest, inventory, json, read, repo, save, hash } from '../../harness/inputs.mjs';
import { candidateReferencesDigest, referenceText } from '../../harness/references.mjs';
import { audit } from '../../rubric/neutrality.mjs';
import { auditPack, sequence } from './audit-pack.mjs';

// Rehearse the pack against synthetic rows in the shape returned by summarize().
function fixture() {
  const base = mkdtempSync(join(tmpdir(), 'inspection-'));
  const root = join(base, 'cohort');
  const dest = join(base, 'audit');
  mkdirSync(root);
  const rows = [];
  for (const task of ['T1', 'T4', 'T5', 'T7', 'T8']) {
    for (const arm of ['C1', 'C2', 'C2.5', 'C3', 'C4']) {
      const dir = join(root, task + '-' + arm);
      mkdirSync(dir);
      const run = join(dir, 'run.json');
      save(run, { task, arm });
      const row = { task, arm, recordSha256: digest(run), outcomeSha256: null, build: false };
      rows.push(row);
      if (rows.length > 2) continue;
      const screens = join(dir, 'screens');
      mkdirSync(screens);
      const captures = [];
      for (const [width, height] of [
        [1440, 900],
        [390, 844],
      ]) {
        for (const [state, protocol] of [
          ['rest', 'file:'],
          ['scroll', 'file:'],
          ['rest', 'http:'],
        ]) {
          if (arm === 'C2' && width === 390 && protocol === 'http:') continue;
          const screen = String(captures.length).padStart(4, '0') + '.png';
          const frame = new PNG({ width, height });
          frame.data.fill(255);
          frame.data[0] = captures.length;
          writeFileSync(join(screens, screen), PNG.sync.write(frame, { colorType: 2 }));
          captures.push({
            state,
            protocol,
            screen,
            viewport: { width, height },
            blocks: [{ text: 'Source credit' }],
            scrollY: state === 'scroll' ? 100 : 0,
          });
        }
      }
      const path = join(dir, 'outcome.json');
      save(path, { task, captures });
      row.outcomeSha256 = digest(path);
    }
  }
  const matrix = join(root, 'matrix.json');
  save(matrix, rows);
  const summary = {
    slot: 'P5',
    finished: true,
    faults: 0,
    lateDispatches: 0,
    rows,
    matrixSha256: digest(matrix),
  };
  return { root, dest, summary };
}

test('preserve failed renders, flag missing and partial outputs and verify the private pack', () => {
  const { root, dest, summary } = fixture();
  const originals = inventory(root);
  const result = auditPack(root, dest, summary, 'openings');
  assert.deepEqual(result, json(join(dest, 'summary.json')));
  assert.deepEqual(inventory(root), originals);
  assert.equal(result.capturedImages, 7);
  assert.equal(result.placeholderImages, 93);
  assert.equal(result.placeholderSpecimens, 23);
  assert.equal(result.partialSpecimens, 1);
  assert.equal(result.ratings, false);
  assert.match(result.visibleContent, /requires separate/);
  const pack = join(dest, 'pack');
  const key = Object.values(json(join(pack, 'private.json')));
  const complete = key.find((r) => !r.missingFrames.length);
  assert.equal(complete.built, false);
  assert.equal(complete.visualReview, 'pending');
  assert.equal(complete.coverageAdjudicated, false);
  assert.deepEqual(
    complete.files.map(
      ({ file }) => PNG.sync.read(readFileSync(join(pack, 'review', file))).data[0],
    ),
    [0, 2, 3, 5],
  );
  const partial = key.find((r) => !r.missing && r.missingFrames.length);
  assert.deepEqual(partial.missingFrames, [{ view: 'phone', protocol: 'http:' }]);
  for (const [view, width, height] of [
    ['desktop', 1440, 900],
    ['phone', 390, 844],
  ]) {
    const bytes = readFileSync(join(dest, 'missing-' + view + '.png'));
    assert.equal(bytes[25], 2);
    const frame = PNG.sync.read(bytes);
    assert.deepEqual([frame.width, frame.height], [width, height]);
    assert(frame.data.every((v) => v === 255));
  }
  assert.doesNotMatch(read(join(pack, 'review', 'index.html')), /missing|placeholder|P5|pending/);
  assert.throws(() => auditPack(root, dest, summary), /EEXIST/);
  writeFileSync(join(pack, 'review', complete.files[0].file), 'tampered');
  assert.throws(() => audit(pack));
});

test('review samples distinct interior frames without arm or interaction cues', () => {
  const frame = (scrollY, id, state = 'scroll', width = 390, protocol = 'file:') => ({
    scrollY,
    id,
    state,
    viewport: { width },
    protocol,
    blocks: [],
  });
  const frames = [
    frame(0, 0, 'rest'),
    frame(100, 1),
    frame(200, 1),
    frame(205, 2),
    frame(300, 3),
    frame(200, 4, 'popover'),
    frame(200, 5, 'scroll', 1440),
    frame(100, 6, 'scroll', 390, 'http:'),
  ];
  assert.deepEqual(
    sequence(frames, 390, (c) => c.id),
    [frames[1], frames[3]],
  );
  assert.deepEqual(
    sequence(frames, 390, () => 1),
    [frames[1], undefined],
  );
  assert.deepEqual(
    sequence(frames.slice(0, 1), 390, (c) => c.id),
    [frames[0], undefined],
  );
  assert.deepEqual(
    sequence(frames.slice(0, 2), 390, (c) => c.id),
    frames.slice(0, 2),
  );
});

test('screen selected visible DOM including short-story fallbacks without resampling', () => {
  const frame = (scrollY, text) => ({
    scrollY,
    state: scrollY > 0 ? 'scroll' : 'rest',
    viewport: { width: 390 },
    protocol: 'file:',
    screen: scrollY + '.png',
    blocks: [{ text }],
  });
  const frames = [
    frame(0, 'P100'),
    frame(100, 'M11'),
    frame(200, 'C12'),
    frame(300, 'Made with MapBard.'),
  ];
  const select = (captures) => sequence(captures, 390, (c) => c.screen);
  assert.deepEqual(select(frames), frames.slice(1, 3));
  for (const label of ['mApBaRd', 'C1', 'C2.5', 'C4', 'P1', 'P6', 'p7', 'M1', 'm6', 'M10']) {
    frames[2].blocks[0].text = 'Figure (' + label + ')';
    assert.throws(() => select(frames), /Visible identifier in 200\.png/);
  }
  assert.throws(() => select([frames[0], frames[3]]), /Visible identifier in 300\.png/);
  assert.throws(() => select([frame(0, 'Made with MapBard.')]), /Visible identifier/);
  assert.throws(() => select([{ ...frames[0], blocks: undefined }]), /Missing visible text/);
});

test('a selected branding leak in outcome.json blocks the inspection pack', () => {
  const { root, dest, summary } = fixture();
  const path = join(root, 'T1-C1', 'outcome.json');
  const outcome = json(path);
  outcome.captures[1].blocks.push({ text: 'Made with MapBard.' });
  save(path, outcome);
  summary.rows[0].outcomeSha256 = digest(path);
  assert.throws(() => auditPack(root, dest, summary), /Visible identifier in 0001\.png/);
});

test('reject changed records, unsafe frame names, incomplete runs and repository output', () => {
  const { root, dest, summary } = fixture();
  assert.throws(() => auditPack(root, repo, summary), /outside all git/);
  assert.throws(() => auditPack(root, dest, { ...summary, finished: false }), /invalid pilot/);
  const outcomePath = join(root, 'T1-C1', 'outcome.json');
  const outcome = json(outcomePath);
  outcome.captures[0].screen = '../outside.png';
  save(outcomePath, outcome);
  assert.throws(() => auditPack(root, dest, summary), /strictly equal/);
  summary.rows[0].outcomeSha256 = digest(outcomePath);
  assert.throws(() => auditPack(root, dest + '-unsafe', summary), /outside\.png/);
  save(join(root, 'T1-C1', 'run.json'), {});
  assert.throws(() => auditPack(root, dest + '-changed', summary), /strictly equal/);
});

test('replacement metadata rehearsals distinguish the revised cohort', () => {
  const { root, dest, summary } = fixture();
  summary.slot = 'P6';
  assert.throws(() => auditPack(root, dest, summary), /pilot-v6/);
  summary.cohort = 'pilot-v6';
  assert.equal(auditPack(root, dest, summary).specimens, 25);
  const key = Object.values(json(join(dest, 'pack/private.json')));
  assert(key.every((row) => row.model === 'P6'));
});

test('P7 inspection binds sequence frames to the audited runtime and prompt digests', () => {
  const { root, dest, summary } = fixture();
  const archives = Object.fromEntries(
    ['mapbard', 'core', 'schema', 'renderer', 'knowledge'].map((name) => [
      name + '-0.6.1.tgz',
      hash(name),
    ]),
  );
  const metadata = {
    slot: 'P7',
    cohort: 'pilot-v7',
    release: '0.6.1',
    referenceVersion: 'v2',
    contextBytes: 98304,
    referencesDigest: candidateReferencesDigest,
    archives,
    installed: hash('installed'),
    vendor: hash('vendor'),
  };
  Object.assign(summary, metadata);
  for (const row of summary.rows) {
    const { task, arm } = row;
    const dir = join(root, task + '-' + arm);
    const syntax = referenceText(arm, 'v2');
    row.referenceSha256 = hash(syntax);
    save(join(dir, 'run.json'), { ...metadata, task, arm, referenceSha256: row.referenceSha256 });
    row.recordSha256 = digest(join(dir, 'run.json'));
    save(join(dir, 'prompt.json'), { docs: { 'syntax.md': syntax } });
    row.promptSha256 = digest(join(dir, 'prompt.json'));
  }
  for (const edit of [
    { cohort: 'pilot-v6' },
    { release: '0.6.0' },
    { referenceVersion: 'v1' },
    { referencesDigest: hash('v1') },
    { contextBytes: 27000 },
  ])
    assert.throws(() => auditPack(root, dest, { ...summary, ...edit }));
  assert.throws(() => auditPack(root, dest, summary, 'openings'), /sequence/);
  const result = auditPack(root, dest, summary);
  assert.equal(result.sampling, 'sequence');
  assert.equal(result.images, 100);
  assert.doesNotMatch(read(join(dest, 'pack/review/index.html')), /\bP7\b/i);
  assert.throws(() => auditPack(root, dest + '-runtime', { ...summary, installed: hash('other') }));
  save(join(root, 'T1-C1/prompt.json'), {});
  assert.throws(() => auditPack(root, dest + '-prompt', summary));
});
