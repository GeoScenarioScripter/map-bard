import { describe, expect, it } from 'vitest';
import {
  symbolFindings,
  calloutFindings,
  circleDepth,
  occlusionFindings,
  overlapArea,
} from './occlusion.js';

const rect = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const viewport = { width: 1000, height: 800 };

describe('visual QA occlusion geometry', () => {
  const station = { id: 'left/flow#rocks', x: 101, y: 100, r: 10, clip: rect(0, 0, 100, 200) };
  it('ignores only the portion outside the owning panel, including a fully closed swipe pane', () => {
    const panels = [{ id: 'badge', rect: rect(100, 90, 40, 20) }];
    const callouts = [{ id: 'other-pane', rect: panels[0]!.rect, halos: [] }];
    const symbols = [station, { ...station, x: 115 }, { ...station, clip: rect(0, 0, 0, 200) }];
    expect(symbolFindings({ viewport, symbols, panels, callouts })).toEqual([]);
  });

  it('fails a covered visible station even when the divider hides its centre', () => {
    const panels = [{ id: 'badge', rect: rect(97, 90, 3, 20) }];
    expect(symbolFindings({ viewport, symbols: [station], panels })).toEqual([
      { kind: 'symbol-occluded', symbol: station.id, by: 'badge', covered: 0.33 },
    ]);
  });
  it('measures overlap and ignores touching edges', () => {
    expect(overlapArea(rect(0, 0, 10, 10), rect(5, 5, 10, 10))).toBe(25);
    expect(overlapArea(rect(0, 0, 10, 10), rect(10, 0, 10, 10))).toBe(0);
  });

  it('reports covered, offscreen and edge-clipped targets and overlapping panels', () => {
    const findings = occlusionFindings({
      viewport,
      targets: [
        { id: 'hancock', rect: rect(100, 100, 20, 20) },
        { id: 'grazed', rect: rect(497, 100, 20, 20) },
        { id: 'away', rect: rect(1200, 100, 20, 20) },
        { id: 'edge', rect: rect(-10, 600, 20, 20) },
        { id: 'inside-edge', rect: rect(982, 600, 20, 20) },
      ],
      panels: [
        { id: 'card', rect: rect(50, 50, 450, 400) },
        { id: 'legend', rect: rect(400, 400, 200, 100) },
      ],
    });
    expect(findings).toEqual([
      { kind: 'target-occluded', target: 'hancock', by: 'card', covered: 1 },
      { kind: 'target-offscreen', target: 'away', outside: 1 },
      { kind: 'target-offscreen', target: 'edge', outside: 0.5 },
      { kind: 'panel-overlap', panels: ['card', 'legend'], area: 5000 },
    ]);
  });

  it('checks a model rectangle against panels, controls and labels', () => {
    const symbols = [{ id: 'farm#west', x: 50, y: 110, r: 101, bounds: rect(40, 10, 20, 200) }];
    const controls = [{ id: 'scale', rect: rect(40, 170, 20, 40) }];
    const panels = [{ id: 'near', rect: rect(61, 10, 300, 200) }];
    const callouts = [
      { id: 'clear', rect: rect(0, 50, 39, 40), halos: [] },
      { id: 'corner', rect: rect(59, 7, 30, 10), halos: [] },
    ];
    expect(symbolFindings({ viewport, symbols, panels, controls, callouts })).toEqual([
      { kind: 'symbol-occluded', symbol: 'farm#west', by: 'scale', covered: 0.2 },
      { kind: 'callout-covers-symbol', symbol: 'farm#west', callout: 'corner', depth: 1 },
    ]);
  });

  it('reports targets under map controls without pairing controls with panels', () => {
    const findings = occlusionFindings({
      viewport,
      targets: [{ id: 'hancock#0', rect: rect(240, 430, 26, 26) }],
      panels: [{ id: 'scene-card', rect: rect(0, 400, 200, 400) }],
      controls: [{ id: 'map-attribution-3', rect: rect(138, 416, 242, 64) }],
    });
    expect(findings).toEqual([
      { kind: 'target-occluded', target: 'hancock#0', by: 'map-attribution-3', covered: 1 },
    ]);
  });

  it('measures how far a circle reaches into a rect', () => {
    expect(circleDepth({ x: 15, y: 5, r: 8 }, rect(0, 0, 10, 10))).toBe(3);
    expect(circleDepth({ x: 30, y: 5, r: 8 }, rect(0, 0, 10, 10))).toBe(-12);
  });

  it('reports callout labels that are clipped, covered, overlapping or over a target', () => {
    const halo = (x: number, y: number, r = 10) => ({ x, y, r });
    const findings = calloutFindings({
      viewport,
      callouts: [
        { id: 'clean', rect: rect(520, 100, 150, 30), halos: [halo(500, 115)] },
        { id: 'edge', rect: rect(900, 300, 150, 30), halos: [halo(880, 315)] },
        { id: 'under-card', rect: rect(420, 600, 150, 30), halos: [halo(600, 615)] },
        { id: 'stacked', rect: rect(560, 120, 150, 30), halos: [halo(740, 135)] },
        { id: 'on-own-symbol', rect: rect(200, 500, 150, 30), halos: [halo(205, 515, 6)] },
      ],
      occluders: [{ id: 'scene-card', rect: rect(0, 560, 450, 240) }],
    });
    expect(findings).toEqual([
      { kind: 'callout-overlap', callouts: ['clean', 'stacked'], area: 1100 },
      { kind: 'callout-offscreen', callout: 'edge', area: 1500 },
      { kind: 'callout-occluded', callout: 'under-card', by: 'scene-card', area: 900 },
      {
        kind: 'callout-covers-target',
        callout: 'on-own-symbol',
        target: 'on-own-symbol#0',
        depth: 6,
      },
    ]);
  });
});
