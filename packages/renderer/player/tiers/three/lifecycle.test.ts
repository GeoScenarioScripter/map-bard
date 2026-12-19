import { afterEach, describe, it, expect, vi } from 'vitest';
import { readiness } from './readiness.js';
import { elevationQueue } from './elevation.js';

afterEach(() => {
  vi.useRealTimers();
});
describe('three readiness', () => {
  it('counts only completed unblocked frames and follows active bindings', async () => {
    const repaint = vi.fn();
    let reason: string | undefined = 'decode';
    const ready = readiness(repaint, () => reason, vi.fn());
    await ready.whenDrawn();
    ready.active(true);
    const done = vi.fn();
    const wait = ready.whenDrawn().then(done);
    ready.drew();
    ready.drew();
    reason = undefined;
    ready.drew();
    ready.active(false);
    ready.active(true);
    ready.drew();
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    ready.drew();
    await wait;
    expect(done).toHaveBeenCalledTimes(1);
    ready.dirty();
    const again = ready.whenDrawn();
    ready.dispose();
    await expect(again).rejects.toThrow('disposed');
  });
  it('times out once under a failed repaint and reports the blocked location', async () => {
    vi.useFakeTimers();
    const report = vi.fn(),
      repaint = vi.fn();
    const ready = readiness(repaint, () => 'terrain at 1,2', report);
    ready.active(true);
    const waits = [ready.whenDrawn(), ready.whenDrawn()];
    vi.advanceTimersByTime(9999);
    expect(report).not.toHaveBeenCalled();
    expect(repaint.mock.calls.length).toBeGreaterThan(10);
    vi.advanceTimersByTime(1);
    for (const wait of waits) await expect(wait).rejects.toThrow(/1,2/);
    expect(report).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

function sampleMap() {
  const listeners = new Map<string, (event?: unknown) => void>();
  let altitude: number | null = 0,
    zoom = 8;
  const map = {
    terrain: {},
    getZoom: () => zoom,
    queryTerrainElevation: vi.fn(() => altitude),
    triggerRepaint: vi.fn(),
    on: (key: string, fn: () => void) => listeners.set(key, fn),
    off: (key: string) => listeners.delete(key),
  };
  return {
    map: map as unknown as Parameters<typeof elevationQueue>[0],
    query: map.queryTerrainElevation,
    listeners,
    setHeight: (n: number | null) => {
      altitude = n;
    },
    zoom: (n: number) => {
      zoom = n;
      listeners.get('zoom')?.();
    },
  };
}
describe('shared elevation queue', () => {
  it('deduplicates, chunks and coalesces DEM and zoom changes without idle cycles', () => {
    const { map, query, listeners, zoom } = sampleMap();
    const a = new AbortController(),
      b = new AbortController(),
      receive = vi.fn();
    const queue = elevationQueue(map, vi.fn(), { now: () => 0 });
    queue.subscribe(
      Array.from({ length: 100 }, (_, i) => [i, 0]),
      receive,
      a.signal,
    );
    const duplicate = vi.fn();
    queue.subscribe(
      [
        [1, 0],
        [1, 0],
      ],
      duplicate,
      b.signal,
    );
    queue.frame();
    expect(query).toHaveBeenCalledTimes(96);
    expect(receive).not.toHaveBeenCalled();
    for (let i = 0; i < 20; i++) listeners.get('sourcedata')!({ sourceId: 'mb-terrain' });
    queue.frame();
    expect(duplicate).toHaveBeenCalledWith([0, 0]);
    expect(receive).toHaveBeenCalledTimes(1);
    b.abort();
    queue.frame();
    queue.frame();
    listeners.get('idle')!();
    queue.frame();
    queue.frame();
    expect(query).toHaveBeenCalledTimes(300);
    zoom(8.9);
    listeners.get('sourcedata')!({ sourceId: 'mb-hillshade' });
    for (let i = 0; i < 10; i++) {
      listeners.get('idle')!();
      queue.frame();
    }
    expect(query).toHaveBeenCalledTimes(300);
    expect(queue.pending()).toBeUndefined();
    zoom(9);
    expect(queue.pending()).toBeTruthy();
    queue.frame();
    a.abort();
    queue.frame();
    expect(query).toHaveBeenCalledTimes(396);
    expect(duplicate).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(0);
  });
  it('restarts a partial profile at idle without publishing stale elevations', () => {
    const { map, listeners, setHeight, query } = sampleMap();
    const receive = vi.fn();
    const queue = elevationQueue(map, vi.fn(), { now: () => 0 });
    queue.subscribe(
      Array.from({ length: 100 }, (_, i) => [i, 0]),
      receive,
      new AbortController().signal,
    );
    queue.frame();
    setHeight(12);
    listeners.get('idle')!();
    queue.frame();
    expect(query).toHaveBeenCalledTimes(192);
    expect(receive).not.toHaveBeenCalled();
    queue.frame();
    expect(receive).toHaveBeenCalledTimes(1);
    expect(receive).toHaveBeenCalledWith(Array(100).fill(12));
    expect(queue.pending()).toBeUndefined();
    queue.dispose();
  });
  it('retains the last complete sample through unavailable terrain and uses a time bound', () => {
    const { map, query, listeners, setHeight } = sampleMap();
    let time = 0;
    const queue = elevationQueue(map, vi.fn(), { now: () => (time += 2.5) });
    const receive = vi.fn();
    queue.subscribe(
      [
        [1, 2],
        [3, 4],
        [5, 6],
      ],
      receive,
      new AbortController().signal,
    );
    queue.frame();
    expect(query).toHaveBeenCalledTimes(2);
    queue.frame();
    expect(receive).toHaveBeenCalledWith([0, 0, 0]);
    setHeight(null);
    listeners.get('idle')!();
    queue.frame();
    queue.frame();
    expect(queue.pending()).toContain('1, 2');
    expect(receive).toHaveBeenCalledTimes(1);
    setHeight(12);
    listeners.get('sourcedata')!({ sourceId: 'mb-terrain' });
    queue.frame();
    queue.frame();
    expect(receive).toHaveBeenLastCalledWith([12, 12, 12]);
    queue.dispose();
    expect(listeners.size).toBe(0);
  });
  it('returns flat elevations without subscribing', () => {
    const { map, listeners } = sampleMap();
    Object.assign(map, { terrain: undefined });
    const receive = vi.fn();
    elevationQueue(map, vi.fn()).subscribe([[1, 2]], receive, new AbortController().signal);
    expect(receive).toHaveBeenCalledWith([0]);
    expect(listeners.size).toBe(0);
  });
});
