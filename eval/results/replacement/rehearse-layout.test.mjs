import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { hash, repo } from '../../harness/inputs.mjs';
import {
  choose,
  development,
  rehearse,
  validateManifest,
  verifyOutcome,
} from './rehearse-layout.mjs';

test('only development identifiers are allowed before staging', () => {
  for (const task of ['T1', 'T2', 'T3']) assert(development(task));
  for (const task of ['T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T1/../T4', 'T1\n', '__proto__', ['T1']])
    assert.throws(() => development(task), /Development tasks/);
});

test('reject repository paths and existing external destinations before runtime access', async () => {
  await assert.rejects(rehearse(join(repo, 'out', 'development')), /outside all git/);
  await assert.rejects(rehearse(mkdtempSync(join(tmpdir(), 'development-'))), { code: 'EEXIST' });
});

function manifest() {
  const rows = [];
  for (const task of ['T1', 'T2', 'T3'])
    for (const condition of ['C1', 'C4'])
      for (const placement of ['beside', 'over']) {
        const paths = (view) =>
          [1, 2].map((index) => [task, condition, placement, view, index].join('-') + '.png');
        const desktop = paths('desktop'),
          phone = paths('phone');
        rows.push({
          task,
          condition,
          placement,
          phase: 'rehearsal',
          model: 'development',
          built: true,
          metadataOnly: true,
          repeat: placement === 'beside' ? 1 : 2,
          desktop,
          phone,
          reviewed: { desktop: desktop.map(hash), phone: phone.map(hash) },
        });
      }
  return rows;
}

test('each task, placement and family appears once with four globally distinct rasters', () => {
  validateManifest(manifest());
  for (const mutate of [
    (rows) => rows.pop(),
    (rows) => (rows[1] = rows[0]),
    (rows) => (rows[0].task = 'T6'),
    (rows) => (rows[0].phase = 'pilot'),
    (rows) => (rows[0].reviewed.phone[0] = rows[1].reviewed.phone[1]),
    (rows) => rows[1].desktop.pop(),
  ]) {
    const rows = manifest();
    mutate(rows);
    assert.throws(() => validateManifest(rows));
  }
});

function fixture() {
  const captures = [],
    visits = [];
  for (const width of [1440, 390])
    for (const protocol of ['file:', 'http:']) {
      const viewport = { width, height: width === 390 ? 844 : 900 };
      const interactions = [];
      visits.push({
        viewport,
        protocol,
        interactions,
        loaded: true,
        visible: true,
        errors: [],
        requests: [],
      });
      function add(state, scrollY) {
        captures.push({
          state,
          viewport,
          protocol,
          scrollY,
          sha256: hash([width, protocol, state, scrollY].join('-')),
          overflow: [],
          blocks: [
            {
              surface: state === 'popover' ? 'popover' : 'prose',
              text: 'USGS · Daily mean flow · ft³/s',
            },
          ],
          canvases: [{ drawnShare: 0.1 }],
        });
      }
      add('rest', 0);
      if (protocol === 'file:') {
        for (let i = 1; i <= 6; i++) add('scroll', i * 100);
        interactions.push({ ok: true, stateChanged: true, capture: captures.length });
        add('popover', 300);
      }
    }
  return { captures, visits, boot: true, offline: true };
}

test('sample both interior stops and reject missing, repeated or illegible review frames', () => {
  const { captures } = fixture();
  for (const pair of Object.values(choose('T1', captures)))
    assert.deepEqual(
      pair.map((c) => c.scrollY),
      [200, 400],
    );
  assert.throws(() =>
    choose(
      'T1',
      captures.filter((c) => c.state === 'rest'),
    ),
  );
  assert.throws(() =>
    choose(
      'T1',
      captures.map((c) => ({ ...c, sha256: 'same' })),
    ),
  );
  const sample = captures.find((c) => c.scrollY === 200);
  sample.canvases[0].drawnShare = 0;
  assert.throws(() => choose('T1', captures), /visible map/);
  sample.canvases[0].drawnShare = 0.1;
  sample.blocks[0].text = 'Daily mean flow';
  assert.throws(() => choose('T1', captures), /unit or source/);
});

test('browser gate checks both transports, both widths and real evidence state changes', () => {
  verifyOutcome('T1', fixture());
  for (const mutate of [
    (o) => (o.boot = false),
    (o) => (o.offline = false),
    (o) => o.visits[3].requests.push('remote'),
    (o) => o.visits[1].errors.push('error'),
    (o) => o.captures.at(-1).overflow.push('clipped'),
    (o) => (o.visits[2].interactions[0].stateChanged = false),
    (o) => (o.captures.find((c) => c.state === 'popover').blocks = []),
    (o) => (o.captures[0].canvases = []),
  ]) {
    const outcome = fixture();
    mutate(outcome);
    assert.throws(() => verifyOutcome('T1', outcome));
  }
});
