import { describe, expect, it } from 'vitest';
import { resolveLayout } from '@mapbard/knowledge';
import { cameraPadding, reservedArea, zoomOffset } from './layout.js';

const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };

describe('cameraPadding', () => {
  it.each(['sidecar', 'overlay-cards'] as const)(
    'keeps the narrow %s map between the rail and scales without a linked view',
    (template) => {
      const layout = resolveLayout(template);
      const { gutter, reserve } = layout.desktop;
      const rail = { left: 464, right: 609, top: 32, bottom: 204 };
      const controls = { left: 474, right: 580, top: 785, bottom: 834 };
      for (const width of [641, 768]) {
        expect(cameraPadding(layout, { width, height: 844 }, rail, controls)).toEqual({
          left: reserve.size,
          right: gutter,
          top: rail.bottom + gutter,
          bottom: 844 - controls.top + gutter,
        });
      }
    },
  );

  it('keeps linked panels below a compact rail and above wrapped credits', () => {
    const sidecar = resolveLayout('sidecar');
    const narrow = { width: 641, height: 844 };
    const rail = { left: 464, right: 617, top: 24, bottom: 154 };
    const controls = { left: 440, right: 641, top: 765, bottom: 844 };
    expect(cameraPadding(sidecar, narrow, rail, controls, true)).toEqual({
      left: 440,
      top: 178,
      bottom: 103,
      right: 24,
    });
    expect(cameraPadding(resolveLayout('split'), narrow, rail, controls, true)).toEqual({
      left: 321,
      top: 178,
      bottom: 103,
      right: 24,
    });
    const wide = { width: 1440, height: 900 };
    const rightRail = { left: 1136, top: 24, right: 1416, bottom: 220 };
    expect(cameraPadding(sidecar, wide, rightRail, undefined, true)).toEqual({
      left: 440,
      top: 24,
      bottom: 24,
      right: 328,
    });
  });

  it('does not grow a short linked map into the sheet or the legend', () => {
    const short = { width: 600, height: 310 };
    const rail = { left: 12, right: 588, top: 12, bottom: 80 };
    const controls = { left: 12, right: 588, top: 149, bottom: 175 };
    const padding = cameraPadding(resolveLayout('split'), short, rail, controls, true);
    expect(padding.top).toBe(92);
    expect(padding.bottom).toBe(173);
    expect(short.height - padding.bottom - padding.top).toBeGreaterThan(0);
  });

  it('reserves half the viewport width above 640px and a 42vh sheet through 640px', () => {
    const layout = resolveLayout('split');
    expect(cameraPadding(layout, desktop).left).toBe(720);
    const wide = { width: 641, height: 844 };
    expect(reservedArea(layout, wide).right).toBe(320.5);
    expect(cameraPadding(layout, wide).left).toBe(321);
    const narrow = { width: 640, height: 844 };
    expect(reservedArea(layout, narrow).top).toBeCloseTo(844 * 0.58);
    expect(cameraPadding(layout, narrow).bottom).toBe(354);
  });

  it('reserves the sidecar column on desktop and the rail when it shows', () => {
    const layout = resolveLayout('sidecar');
    expect(cameraPadding(layout, desktop)).toEqual({ top: 24, right: 24, bottom: 24, left: 440 });
    const rail = { left: 1136, top: 24, right: 1416, bottom: 400 };
    expect(cameraPadding(layout, desktop, rail)).toEqual({
      top: 24,
      right: 328,
      bottom: 24,
      left: 440,
    });
  });

  it('reserves the bottom sheet and the top rail on phones', () => {
    const layout = resolveLayout('overlay-cards');
    const rail = { left: 12, top: 12, right: 378, bottom: 200 };
    expect(cameraPadding(layout, phone, rail)).toEqual({
      top: 212,
      right: 12,
      bottom: 354,
      left: 12,
    });
  });

  it('keeps the bottom map controls clear above a phone sheet, but not beside a sidecar', () => {
    const rail = { left: 12, top: 12, right: 378, bottom: 200 };
    const controls = { left: 12, top: 420, right: 378, bottom: 478 };
    expect(cameraPadding(resolveLayout('overlay-cards'), phone, rail, controls).bottom).toBe(436);
    expect(cameraPadding(resolveLayout('sidecar'), desktop, undefined, controls).bottom).toBe(24);
    const empty = { left: 12, top: 420, right: 12, bottom: 420 };
    expect(cameraPadding(resolveLayout('overlay-cards'), phone, rail, empty).bottom).toBe(354);
  });

  it('reserves the caption band for full-bleed and ignores an empty rail', () => {
    const layout = resolveLayout('full-bleed');
    const empty = { left: 1416, top: 24, right: 1416, bottom: 24 };
    expect(cameraPadding(layout, desktop, empty)).toEqual({
      top: 24,
      right: 24,
      bottom: 288,
      left: 24,
    });
  });

  it('always leaves the camera a visible area', () => {
    const layout = resolveLayout('sidecar');
    const padding = cameraPadding(
      layout,
      { width: 700, height: 300 },
      {
        left: 300,
        top: 0,
        right: 700,
        bottom: 300,
      },
    );
    expect(700 - padding.left - padding.right).toBeGreaterThanOrEqual(119);
    expect(padding.left).toBeGreaterThan(padding.right);
  });
});

describe('zoomOffset', () => {
  it('fits the split extent to the available height on short screens', () => {
    const layout = resolveLayout('split');
    const viewport = { width: 844, height: 390 };
    const actual = zoomOffset(layout, viewport, { left: 422, right: 24, top: 111, bottom: 81 });
    expect(actual).toBeCloseTo(Math.log2(198 / 852), 2);
  });
  it('keeps the authored zoom on the reference desktop and zooms out on phones', () => {
    const layout = resolveLayout('sidecar');
    const rail = { left: 1136, top: 24, right: 1416, bottom: 400 };
    expect(zoomOffset(layout, desktop, cameraPadding(layout, desktop, rail))).toBe(0);
    // A larger free area never zooms in.
    expect(zoomOffset(layout, desktop, cameraPadding(layout, desktop))).toBe(0);
    const phoneRail = { left: 12, top: 12, right: 378, bottom: 182 };
    const offset = zoomOffset(layout, phone, cameraPadding(layout, phone, phoneRail));
    // Free phone band 366 x 296 against the 672 x 852 reference: limited by height.
    expect(offset).toBeCloseTo(Math.log2(296 / 852), 2);
  });
});

describe('reservedArea', () => {
  it('returns the card column, caption band or bottom sheet that callouts avoid', () => {
    expect(reservedArea(resolveLayout('sidecar'), desktop)).toEqual({
      left: 0,
      top: 0,
      right: 440,
      bottom: 900,
    });
    expect(reservedArea(resolveLayout('full-bleed'), desktop)).toEqual({
      left: 0,
      top: 612,
      right: 1440,
      bottom: 900,
    });
    const sheet = reservedArea(resolveLayout('sidecar'), phone);
    expect(sheet).toMatchObject({ left: 0, right: 390, bottom: 844 });
    expect(sheet.top).toBeCloseTo(844 * 0.58);
  });
});
