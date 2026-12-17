import type { Map as LibreMap, MapSourceDataEvent } from 'maplibre-gl';

export type Location = readonly [number, number];
type Sample = { at: Location; users: number; value?: number };
type Subscription = { samples: Sample[]; receive: (meters: number[]) => void };

// A pass is immutable. DEM and zoom changes during it request at most one follow-up.
// Publish only complete profiles, so a slow refinement never tears a draped line.
export function elevationQueue(map: LibreMap, dirty: () => void, now = () => performance.now()) {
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
    final = false;
    refresh = true;
    dirty();
  }
  function release() {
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
    for (let count = 0; index < batch.length && count < 32; count++) {
      const sample = batch[index++]!;
      if (sample.users) {
        const value = map.queryTerrainElevation([sample.at[0], sample.at[1]]);
        sample.value = typeof value === 'number' && Number.isFinite(value) ? value : undefined;
        if (sample.value === undefined) missing ??= sample.at;
      }
      if (now() - start >= 2) break;
    }
    if (index === batch.length && !missing) {
      for (const { samples, receive } of subscribers) {
        if (samples.every((s) => s.value !== undefined)) receive(samples.map((s) => s.value!));
      }
    }
    if (index < batch.length || refresh) map.triggerRepaint();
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
