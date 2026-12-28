import type { Map as LibreMap, MapSourceDataEvent } from 'maplibre-gl';

export type Location = readonly [number, number];
type Sample = { at: Location; users: number; value?: number };
type Subscription = { samples: Sample[]; receive: (meters: number[]) => void };

// A pass is immutable. DEM and zoom changes during it request at most one follow-up.
// Publish only complete profiles, so a slow refinement never tears a draped line.
export function elevationQueue(
  map: LibreMap,
  dirty: () => void,
  options: {
    now?: () => number;
    request?: (callback: FrameRequestCallback) => number;
    fail?: (error: Error) => void;
  } = {},
) {
  const {
    now = () => performance.now(),
    request = globalThis.requestAnimationFrame?.bind(globalThis),
  } = options;
  // During movement, yield to drawing after each slice. Once MapLibre
  // settles, let the final profile progress independently of GPU speed.
  let cancel: (() => void) | undefined;
  function schedule() {
    if (cancel || !request) return;
    const run = () => {
      cancel = undefined;
      try {
        frame();
      } catch (error) {
        options.fail?.(Error('Elevation sampling failed: ' + String(error)));
      }
    };
    if (final) {
      const id = request(run);
      cancel = () => cancelAnimationFrame(id);
    } else {
      const id = setTimeout(run, 0);
      cancel = () => clearTimeout(id);
    }
  }
  const cache = new Map<string, Sample>();
  const subscribers = new Set<Subscription>();
  let batch: Sample[] = [],
    index = 0,
    refresh = false,
    final = false,
    missing: Location | undefined;
  let zoom = 0;
  function changed() {
    refresh = final = true;
    schedule();
    dirty();
  }
  function source(event: MapSourceDataEvent) {
    if (event.sourceId === 'mb-terrain') changed();
  }
  function moved() {
    const next = Math.floor(map.getZoom());
    if (zoom !== next) {
      zoom = next;
      changed();
    }
  }
  function idle() {
    if (!final) return;
    // A partial pass spans older tile sets. Keep the last complete profile
    // on screen and start over with the settled tiles.
    index = batch.length;
    final = false;
    refresh = true;
    schedule();
    dirty();
  }
  function release() {
    cancel?.();
    cancel = undefined;
    map.off('sourcedata', source);
    map.off('zoom', moved);
    map.off('idle', idle);
    cache.clear();
    subscribers.clear();
    batch = [];
    index = 0;
    refresh = final = false;
    missing = undefined;
  }
  function subscribe(
    points: readonly Location[],
    receive: Subscription['receive'],
    signal: AbortSignal,
  ) {
    if (signal.aborted) return;
    if (!map.terrain || !points.length) {
      receive(points.map(() => 0));
      return;
    }
    if (!subscribers.size) {
      zoom = Math.floor(map.getZoom());
      map.on('sourcedata', source);
      map.on('zoom', moved);
      map.on('idle', idle);
    }
    const samples = points.map((at) => {
      const key = at.join(',');
      const sample = cache.get(key) ?? { at, users: 0 };
      sample.users++;
      cache.set(key, sample);
      return sample;
    });
    const subscription = { samples, receive };
    subscribers.add(subscription);
    signal.addEventListener(
      'abort',
      () => {
        if (!subscribers.delete(subscription)) return;
        for (const sample of samples) if (!--sample.users) cache.delete(sample.at.join(','));
        if (!subscribers.size) release();
        else changed();
      },
      { once: true },
    );
    changed();
  }
  function frame() {
    if (!subscribers.size) return;
    if (index === batch.length) {
      if (!refresh) return;
      batch = [...cache.values()];
      index = 0;
      refresh = false;
      missing = undefined;
    }
    const start = now();
    for (let count = 0; index < batch.length && count < 96; count++) {
      const sample = batch[index++]!;
      if (sample.users) {
        const value = map.queryTerrainElevation([sample.at[0], sample.at[1]]);
        sample.value = typeof value === 'number' && Number.isFinite(value) ? value : undefined;
        if (sample.value === undefined) missing ??= sample.at;
      }
      if (now() - start >= 5) break;
    }
    if (index === batch.length && !missing) {
      if (
        final &&
        typeof map.loaded === 'function' &&
        map.loaded() &&
        typeof map.isMoving === 'function' &&
        !map.isMoving()
      )
        final = false;
      for (const { samples, receive } of subscribers) {
        if (samples.every((s) => s.value !== undefined)) receive(samples.map((s) => s.value!));
      }
    }
    if (index === batch.length) dirty();
    if (index < batch.length || refresh) schedule();
  }
  return {
    subscribe,
    frame,
    pending() {
      return missing
        ? 'terrain at ' + missing.join(', ')
        : refresh || final || index < batch.length
          ? 'terrain refinement'
          : undefined;
    },
    dispose() {
      if (subscribers.size) release();
    },
  };
}
