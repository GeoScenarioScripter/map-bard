import { expect, it, vi } from 'vitest';
import { observeLayout, sliderKeyValue } from './dom-view.js';

it('coalesces layout changes and ignores scale width while zooming', () => {
  const scale = { getBoundingClientRect: () => ({ height: 24 }) };
  const rail = {};
  const disconnect = vi.fn();
  let changed!: (
    entries: { target: object; contentRect: { height: number; width: number } }[],
  ) => void;
  let draw!: () => void;
  const request = vi.fn((callback: () => void) => {
    draw = callback;
    return 8;
  });
  const cancel = vi.fn();
  vi.stubGlobal('document', { querySelectorAll: () => [scale], querySelector: () => rail });
  vi.stubGlobal('requestAnimationFrame', request);
  vi.stubGlobal('cancelAnimationFrame', cancel);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: typeof changed) {
        changed = callback;
      }
      observe = vi.fn();
      disconnect = disconnect;
    },
  );
  try {
    const refit = vi.fn();
    const stop = observeLayout([], refit);
    changed([{ target: scale, contentRect: { height: 24, width: 150 } }]);
    expect(request).not.toHaveBeenCalled();
    changed([{ target: scale, contentRect: { height: 36, width: 150 } }]);
    changed([{ target: rail, contentRect: { height: 90, width: 150 } }]);
    expect(request).toHaveBeenCalledTimes(1);
    draw();
    expect(refit).toHaveBeenCalledTimes(1);
    changed([{ target: rail, contentRect: { height: 100, width: 150 } }]);
    stop();
    expect(disconnect).toHaveBeenCalledOnce();
    expect(cancel).toHaveBeenCalledWith(8);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('moves range controls by keyboard in bounded, readable increments', () => {
  expect(sliderKeyValue('ArrowRight', 0.8, [0, 1])).toBeCloseTo(0.81);
  expect(sliderKeyValue('ArrowLeft', 0, [0, 1])).toBe(0);
  expect(sliderKeyValue('PageDown', 0.8, [0, 1])).toBeCloseTo(0.7);
  expect(sliderKeyValue('Home', 0.8, [0, 1])).toBe(0);
  expect(sliderKeyValue('End', 0.8, [0, 1])).toBe(1);
  expect(sliderKeyValue('Tab', 0.8, [0, 1])).toBeUndefined();
});
