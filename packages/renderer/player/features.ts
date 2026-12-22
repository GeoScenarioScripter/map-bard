import type { CompiledScene, CompiledStory, MapAdapter } from './types.js';
import type { Mark, Panel } from './comparison/geometry.js';
import type { Map as MapLibreMap } from 'maplibre-gl';

/** Optional scene features are independent of the layer backend registry. */
export type FeatureName = import('@mapbard/schema').SceneFeature;
export type FeatureSelection = {
  runtimeLayerId: string;
  featureId: string;
  pinned: boolean;
};
export type FeatureRect = { x: number; y: number; width: number; height: number };
export type FeatureLayout = {
  map: FeatureRect;
  panels: readonly FeatureRect[];
  chart?: FeatureRect;
};

export interface FeatureContext {
  story: CompiledStory;
  scene: CompiledScene;
  host: HTMLElement;
  map: MapLibreMap;
  adapter: MapAdapter;
  data: Readonly<Record<string, unknown>>;
  /** Aborted on rollback or exit, before disposal. */
  signal: AbortSignal;
  select(target: FeatureSelection | null): void;
  onError(error: Error): void;
}

export interface MountedFeature {
  panels?(): Panel[];
  symbols?(): Mark[];
  setFraction?(fraction: number): void;
  update(progress: number): void;
  resize(layout: FeatureLayout): void;
  setSelection(target: FeatureSelection | null): void;
  /** Resolves after the current draw and layout settle. Rejects on required surface failure. */
  whenIdle(): Promise<void>;
  dispose(): void;
}

export type FeatureFactory = (context: FeatureContext) => MountedFeature;

const factories = new Map<FeatureName, FeatureFactory>();

/** CSS pixels in viewport coordinates. Swipe clips one projection in two. */
export function panelRects(scene: CompiledScene, map: FeatureRect, phone: boolean): FeatureRect[] {
  const comparison = scene.comparison;
  if (!comparison) return [];
  if (comparison.mode === 'swipe') return [map, map];
  const count = comparison.panels.length;
  const columns = phone && count === 2 ? 1 : 2;
  const width = map.width / columns;
  const height = map.height / Math.ceil(count / columns);
  return comparison.panels.map((_, index) => ({
    x: map.x + (index % columns) * width,
    y: map.y + Math.floor(index / columns) * height,
    width,
    height,
  }));
}

/** Called once by each optional classic script after the core player loads. */
export function registerFeature(name: FeatureName, factory: FeatureFactory): void {
  if (factories.has(name)) throw new Error(`Scene feature ${name} is already registered`);
  factories.set(name, factory);
}

/** Refuse incomplete publications before a late scene can fail during scroll. */
export function checkFeatureScripts(story: CompiledStory) {
  for (const scene of story.scenes) {
    if (scene.comparison && !factories.has('compare'))
      throw Error('Missing vendor/tier-compare.js. Rebuild this story.');
    if (scene.chart && !factories.has('charts'))
      throw Error('Missing vendor/tier-charts.js. Rebuild this story.');
  }
}

export interface FeatureEnvironment extends Pick<FeatureContext, 'map' | 'data' | 'onError'> {
  host(scene: CompiledScene, name: FeatureName): HTMLElement | null;
  layout(scene: CompiledScene): FeatureLayout;
}

/** One lifetime per visit, including when scrolling back to the same scene. */
export function mountSceneFeatures(
  story: CompiledStory,
  scene: CompiledScene,
  adapter: MapAdapter,
  environment?: FeatureEnvironment,
) {
  if (!scene.comparison && !scene.chart) return;
  if (!environment) throw new Error(`Missing feature environment for scene ${scene.id}`);
  const names: FeatureName[] = [];
  if (scene.comparison) names.push('compare');
  if (scene.chart) names.push('charts');
  // Preflight every host and registration before a factory can start drawing.
  const entries = names.map((name) => {
    const factory = factories.get(name);
    if (!factory) throw new Error(`Scene feature ${name} is not loaded`);
    const host = environment.host(scene, name);
    if (!host) throw new Error(`Missing ${name} host for scene ${scene.id}`);
    return { factory, host };
  });
  const controller = new AbortController();
  const { signal } = controller;
  const mounted: MountedFeature[] = [];
  let failure: Error | undefined;
  // A failed or removed surface may never draw again. Release callers already waiting on it.
  const waiting = new Set<() => void>();
  const stopWaiting = () => {
    for (const resolve of waiting) resolve();
  };
  const onError = (error: Error) => {
    if (signal.aborted || failure) return;
    failure = error;
    stopWaiting();
    environment.onError(error);
  };
  const dispatch = (send: (feature: MountedFeature) => void) => {
    try {
      for (const feature of mounted) {
        if (signal.aborted || failure) return;
        send(feature);
      }
    } catch (error) {
      onError(error instanceof Error ? error : new Error(String(error)));
    }
  };
  let selected: FeatureSelection | null = null;
  const select = (target: FeatureSelection | null) => {
    if (signal.aborted || failure) return;
    if (
      target &&
      !scene.observations?.series.some(
        (series) =>
          series.runtimeLayerId === target.runtimeLayerId &&
          series.points.some((point) => point.featureId === target.featureId),
      )
    ) {
      onError(new Error(`Unknown selection in scene ${scene.id}`));
      return;
    }
    if (selected?.pinned && target && !target.pinned) return;
    selected = target ? { ...target } : null;
    dispatch((feature) => feature.setSelection(selected));
  };
  const resize = () => {
    let layout: FeatureLayout | undefined;
    dispatch((feature) => feature.resize((layout ??= environment.layout(scene))));
  };
  const dispose = () => {
    if (signal.aborted) return;
    controller.abort();
    stopWaiting();
    for (const feature of mounted.reverse()) {
      try {
        feature.dispose();
      } catch (error) {
        environment.onError(error instanceof Error ? error : new Error(String(error)));
      }
    }
    for (const { host } of entries) host.replaceChildren();
  };
  try {
    for (const { factory, host } of entries) {
      mounted.push(
        factory({
          story,
          scene,
          host,
          adapter,
          signal,
          select,
          onError,
          map: environment.map,
          data: environment.data,
        }),
      );
      if (failure) throw failure;
    }
    resize();
    if (failure) throw failure;
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    update(progress: number) {
      dispatch((feature) => feature.update(progress));
    },
    resize,
    select,
    selection() {
      if (!selected) return null;
      const { runtimeLayerId } = selected;
      const series = scene.observations!.series.find((s) => s.runtimeLayerId === runtimeLayerId)!;
      const panel = scene.comparison?.panels.find((p) => p.runtimeLayerId === runtimeLayerId);
      return { ...selected, sceneId: scene.id, sourceId: series.sourceId, panelId: panel?.id };
    },
    panels: () => mounted[0]?.panels?.() ?? [],
    symbols: () => mounted[0]?.symbols?.(),
    setFraction(fraction: number) {
      if (!mounted[0]?.setFraction || scene.comparison?.mode !== 'swipe')
        throw Error('No active swipe');
      mounted[0].setFraction(fraction);
    },
    async whenIdle() {
      if (signal.aborted) return;
      if (failure) throw failure;
      let finish!: () => void;
      const stopped = new Promise<void>((resolve) => {
        finish = resolve;
      });
      waiting.add(finish);
      try {
        await Promise.race([stopped, Promise.all(mounted.map((feature) => feature.whenIdle()))]);
      } catch (error) {
        if (signal.aborted) return;
        onError(error instanceof Error ? error : new Error(String(error)));
      } finally {
        waiting.delete(finish);
      }
      if (failure) throw failure;
    },
    dispose,
  };
}
