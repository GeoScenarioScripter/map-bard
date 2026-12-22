import { describe, it, expect } from 'vitest';
import { fractionKey, hit, panelMarks, panelStates, type Comparison } from './geometry.js';
import { panelRects } from '../features.js';
import type { CompiledScene } from '../types.js';

const map = { x: 112, y: 39, width: 313, height: 240 };
const left = { id: 'a', runtimeLayerId: 'early' };
const right = { id: 'b', runtimeLayerId: 'late' };
const swipe: Comparison = { mode: 'swipe', panels: [left, right], initialFraction: 0.5 };
const points = [
  { x: 268.5, y: 120, layerId: 'early', featureId: 'USGS-01638500', radius: 17 },
  { x: 268.5, y: 120, layerId: 'late', featureId: 'USGS-01638500', radius: 6 },
  { x: 268.5, y: 120, layerId: 'context', featureId: 'context', radius: 3 },
];
function layout(comparison: Comparison, phone = false) {
  return { map, panels: panelRects({ comparison } as CompiledScene, map, phone) };
}

describe('comparison clip and pick in CSS pixels', () => {
  it('picks only the visible observation at the seam and both ends', () => {
    const panels = panelStates(swipe, layout(swipe), 0.5);
    const marks = panelMarks(panels, points);
    expect(marks).toHaveLength(2);
    expect(hit(panels, marks, 268, 120)?.panelId).toBe('a');
    expect(hit(panels, marks, 268.5, 120)?.panelId).toBe('b');
    expect(hit(panels, marks, 277, 120)).toBeUndefined();
    for (const [fraction, id] of [
      [0, 'b'],
      [1, 'a'],
    ] as const) {
      const states = panelStates(swipe, layout(swipe), fraction);
      expect(hit(states, marks, 268.5, 120)?.panelId).toBe(id);
      expect(states.find((p) => p.id !== id)?.clip.width).toBe(0);
    }
  });

  it('orders foreground observations and ignores zero-area and off-panel hits', () => {
    const panels = panelStates(swipe, layout(swipe), 1);
    const first = points[0]!;
    const marks = panelMarks(panels, [
      first,
      { ...first, featureId: 'small', radius: 3 },
      { ...first, featureId: 'zero', radius: 1 },
      { ...first, x: 112, featureId: 'edge' },
    ]);
    expect(hit(panels, marks, 268.5, 120)?.featureId).toBe('small');
    expect(hit(panels, marks, 111, 120)).toBeUndefined();
  });

  it.each([true, false])('translates a shared projection to every pane, phone=%s', (phone) => {
    const comparison: Comparison = { mode: 'synced', panels: [left, right] };
    const panels = panelStates(comparison, layout(comparison, phone), 0);
    const marks = panelMarks(
      panels,
      points.map((p) => ({ ...p, x: map.x + 40, y: map.y + 53 })),
    );
    for (const [i, p] of panels.entries()) {
      const { x, y } = p.bounds;
      expect(marks[i]).toMatchObject({ x: x + 40, y: y + 53 });
      expect(hit(panels, marks, x + 40, y + 53)?.panelId).toBe(p.id);
    }
  });

  it('keeps the divider within the map through keyboard sweeps', () => {
    let value = 0;
    for (let n = 0; n < 101; n++) value = fractionKey('ArrowRight', value)!;
    expect(value).toBe(1);
    expect(fractionKey('Home', value)).toBe(0);
    expect(fractionKey('End', 0)).toBe(1);
    expect(fractionKey('ArrowLeft', 0)).toBe(0);
    expect(fractionKey('Escape', value)).toBeUndefined();
  });
});
