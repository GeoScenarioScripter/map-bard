import type {
  Compiled,
  LayerTrackProperty,
  Stagger,
  StaggeredTrackProperty,
} from '@mapbard/schema';

// Aliases derive from the public contract; no private consumer shape can drift.
export type CompiledStory = Compiled;
export type CompiledScene = Compiled['scenes'][number];
export type CompiledLayer = CompiledScene['layers'][number];
export type CompiledControl = CompiledScene['controls'][number];
export type CompiledResource = Compiled['resources'][number];
export type CompiledAnnotation = CompiledScene['annotations'][number];
export type SymbolCircle = {
  layerId: string;
  featureId?: string;
  x: number;
  y: number;
  radius: number;
};
/** CSS rectangle centred at x,y. Radius encloses it for circle-only clients. */
export type ModelBounds = SymbolCircle & { featureId: string; width: number; height: number };
export interface MarkerHandle {
  remove(): void;
}

/** The map owns physical layers and markers; the player owns their scene lifetime. */
export interface MapAdapter {
  setCamera(camera: CompiledScene['camera'], transition: 'cut' | 'ease' | 'fly'): void;
  bindLayer(layer: CompiledLayer): void;
  unbindLayer(runtimeId: string): void;
  addMarker(anchor: CompiledScene['mediaAnchors'][number], popupHtml: string): MarkerHandle;
  /** Runs after every rendered frame, including each frame of a camera move; returns an unsubscribe. */
  onFrame(listener: () => void): () => void;
  /** Screen position of a map coordinate, in CSS pixels from the map container's top left. */
  project(at: readonly [number, number]): { x: number; y: number };
  /**
   * Screen position of a point `heightMeters` above the ground (the terrain surface when there
   * is terrain), such as a column top. Falls back to the ground position on the globe.
   */
  projectAltitude(at: readonly [number, number], heightMeters: number): { x: number; y: number };
  setControl(
    runtimeLayerId: string,
    property: CompiledControl['property'],
    value: boolean | number,
  ): void;
  /** Draw a scene's callouts (label, leader, halo) and keep them placed on every frame. */
  showCallouts(scene: CompiledScene): MarkerHandle;
  /** Current map bearing in degrees, read live because camera tracks animate it. */
  bearing(): number;
  /** Apply a motion track value in [0, 1] to an active layer (opacity factor, reveal fraction, highlight strength). */
  setLayerProperty(runtimeLayerId: string, property: LayerTrackProperty, value: number): void;
  /** Features a staggered track starts one after another: the layer's drawn features. */
  staggerCount(runtimeLayerId: string, stagger: Stagger): number;
  /** Apply a staggered track: `valueAt(rank)` for each drawn feature in stagger order. */
  setLayerFeatureValues(
    runtimeLayerId: string,
    property: StaggeredTrackProperty,
    stagger: Stagger,
    valueAt: (rank: number) => number,
  ): void;
  /** Fade one callout of the shown scene; 0 hides it from readers and placement. */
  setCalloutOpacity(calloutId: string, value: number): void;
  /** Map CSS pixels. Columns report a base and top circle. Each model reports its projected bounds. */
  drawnSymbols(): (SymbolCircle | ModelBounds)[];
}

export interface SceneView {
  showScene(
    scene: CompiledScene,
    mediaHtml: string,
    onControl: (controlId: string, value: boolean | number) => void,
    legendHtml?: string,
  ): () => void;
  clear(): void;
}
