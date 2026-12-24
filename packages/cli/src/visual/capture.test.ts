import { describe, expect, it, vi } from 'vitest';
import { PNG } from 'pngjs';
import { flatTerrainTile, tileUrlPattern, viewFindings, sceneEvidence } from './capture.js';
import { readFileSync } from 'node:fs';
import { scenePositions, screenshotKey, type CaptureScene } from './phase.js';
import { missingCredits, releaseStory, seekStory } from './page.js';

const fixture = new URL(
  '../../../../fixtures/v4-foundation/compiled.expected.json',
  import.meta.url,
);
const scenes: CaptureScene[] = JSON.parse(readFileSync(fixture, 'utf8')).scenes;
const swipe = scenes[0]!;
it('limits evidence captures to the active scene and its visible scales', () => {
  const scaleId = swipe.layers!.find((layer) => layer.scaleId)!.scaleId!;
  const fields = { field: 'value', calculationId: 'sample', start: 0, end: 1 } as const;
  const legend = { surface: 'legend', scaleId, ...fields } as const;
  const title = { surface: 'title', sceneId: swipe.id, ...fields } as const;
  const story = {
    scenes,
    evidenceSpans: [legend, title, { ...legend, scaleId: 'other' }, { ...title, sceneId: 'other' }],
  };
  expect(sceneEvidence(story, swipe)).toEqual([legend, title]);
  expect(screenshotKey(swipe.id, { capture: true, p: 0.5, state: 'evidence' }, 'phone')).toBe(
    'swipe-p50-evidence-phone.png',
  );
});
const keys = (scene: CaptureScene) =>
  scenePositions(scene).map((position) => screenshotKey(scene.id, position, 'phone'));

it('flags omitted source qualifications even when another credit is visible', () => {
  vi.stubGlobal('document', {
    querySelectorAll: () => [
      { offsetHeight: 20, textContent: 'USGS' },
      { offsetHeight: 0, textContent: 'Station-local mean' },
    ],
  });
  vi.stubGlobal('getComputedStyle', () => ({ visibility: 'visible' }));
  try {
    expect(missingCredits(['USGS', 'Station-local mean'])).toEqual(['Station-local mean']);
  } finally {
    vi.unstubAllGlobals();
  }
});
it('adds distinct title, swipe and pin keys without recapturing the default', () => {
  expect(keys(swipe)).toEqual([
    'swipe-p0-title-phone.png',
    'swipe-p0-phone.png',
    'swipe-p50-phone.png',
    'swipe-p50-divider-0-phone.png',
    'swipe-p50-divider-100-phone.png',
    'swipe-p50-selected-phone.png',
    'swipe-p100-phone.png',
  ]);
  const scene = structuredClone(swipe);
  if (scene.comparison?.mode !== 'swipe') throw Error('fixture');
  scene.comparison.initialFraction = 0.25;
  expect(keys(scene)).toContain('swipe-p50-divider-50-phone.png');
  expect(keys(scenes[2]!)).toContain('slope-p50-selected-phone.png');
  expect(keys(scenes[1]!)).not.toContain('synced-p50-selected-phone.png');
});

it('pins a verified row after seeking and restores the authored divider before release', () => {
  const calls: unknown[] = [];
  const story = {
    seek: (...args: unknown[]) => calls.push(args),
    select: (target: unknown) => calls.push(target),
    setFraction: (value: number) => calls.push(value),
    release: () => calls.push('release'),
    selection: () => true,
  };
  vi.stubGlobal('window', { MapBardStory: story });
  try {
    seekStory({ ...scenePositions(swipe).find((s) => s.state === 'selected')!, sceneId: swipe.id });
    releaseStory(0.25);
    expect(calls).toEqual([
      ['swipe', 0.5],
      0.5,
      { runtimeLayerId: 'mb:5:swipe:7:marks-0', featureId: 'USGS-01638500', pinned: true },
      null,
      0.25,
      'release',
    ]);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('fails an unobserved title, omitted panel and missing pin', () => {
  const empty = {
    targets: [],
    panels: [],
    controls: [],
    callouts: [],
    occluders: [],
    symbols: [],
    views: [],
  };
  const title = scenePositions(swipe)[0]!;
  expect(viewFindings(swipe, title, empty)).toContainEqual({
    kind: 'view-mismatch',
    detail: 'chapter heading missing',
  });
  const selected = scenePositions(swipe).find((s) => s.selection)!;
  const messages = viewFindings(swipe, selected, empty);
  expect(messages).toContainEqual({ kind: 'view-mismatch', detail: 'expected 2 panels, found 0' });
  expect(messages).toContainEqual({
    kind: 'view-mismatch',
    detail: 'missing pin on USGS-01638500',
  });
});

describe('stub terrain', () => {
  it('matches the tile URLs of a template and nothing else', () => {
    const pattern = tileUrlPattern('https://tiles.mapterhorn.com/{z}/{x}/{y}.webp');
    expect(pattern.test('https://tiles.mapterhorn.com/6/19/25.webp')).toBe(true);
    expect(pattern.test('https://tiles.mapterhorn.com/6/19/25.webp?v=2')).toBe(true);
    expect(pattern.test('https://tiles.mapterhorn.com/6/19/25.png')).toBe(false);
    expect(pattern.test('https://tiles.mapterhorn.com/a/19/25.webp')).toBe(false);
    expect(pattern.test('https://tiles.openfreemap.org/6/19/25.webp')).toBe(false);
  });

  it('draws a sea-level terrarium tile at the source tile size', () => {
    const tile = PNG.sync.read(flatTerrainTile(512));
    expect([tile.width, tile.height]).toEqual([512, 512]);
    const [r, g, b] = tile.data;
    // terrarium: height = r * 256 + g + b / 256 - 32768
    expect(r! * 256 + g! + b! / 256 - 32768).toBe(0);
    expect(new Set(tile.data).size).toBeLessThanOrEqual(3);
  });
});
