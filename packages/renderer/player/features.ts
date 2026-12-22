import type { CompiledScene, CompiledStory, MapAdapter } from './types.js';
import type { Map as MapLibreMap } from 'maplibre-gl';

/** Optional scene features are independent of the layer backend registry. */
export type FeatureName = 'compare' | 'charts';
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
  update(progress: number): void;
  resize(layout: FeatureLayout): void;
  setSelection(target: FeatureSelection | null): void;
  /** Resolves after the current draw and layout settle. Rejects on required surface failure. */
  whenIdle(): Promise<void>;
  dispose(): void;
}

export type FeatureFactory = (context: FeatureContext) => MountedFeature;
