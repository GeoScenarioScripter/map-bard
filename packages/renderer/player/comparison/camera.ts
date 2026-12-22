import type { Map as LibreMap, StyleSpecification } from 'maplibre-gl';
import type { FeatureContext, FeatureRect } from '../features.js';
import { zoomOffset, type Padding } from '../layout.js';
import { layerStyle } from '../resolved-style.js';
import { whenMapIdle } from '../idle.js';

export function localStyle({ story, scene, data }: FeatureContext): StyleSpecification {
  const { accent, labelHalo, land } = story.theme.colors;
  const common = scene.layers.filter(
    (layer) => !scene.comparison!.panels.some((p) => p.runtimeLayerId === layer.runtimeId),
  );
  return {
    version: 8,
    sources: Object.fromEntries(
      common.map((layer) => [
        layer.sourceId,
        { type: 'geojson', data: data[layer.sourceId], generateId: true },
      ]),
    ),
    layers: [
      { id: 'mb-background', type: 'background', paint: { 'background-color': land } },
      ...common.map((layer) => layerStyle(layer, undefined, accent, labelHalo)),
    ],
  } as StyleSpecification;
}

/** Only this controller writes the cameras. Neither map forwards its move events. */
export function comparisonCamera(ctx: FeatureContext, panes: HTMLElement[]) {
  const { map, scene, story, onError, signal } = ctx;
  const mode = scene.comparison!.mode;
  const canvas = map.getCanvas();
  const previousPadding = map.getPadding();
  const previousClip = canvas.style.clipPath;
  const previousEvents = canvas.style.pointerEvents;
  const activeHandlers = [
    map.keyboard,
    map.dragPan,
    map.dragRotate,
    map.touchZoomRotate,
    map.touchPitch,
    map.boxZoom,
    map.scrollZoom,
    map.doubleClickZoom,
  ].filter((handler) => handler.isEnabled());
  const copies: HTMLCanvasElement[] = [];
  let peer: LibreMap | undefined;
  let first: FeatureRect;
  let padding: Padding;
  let appliedZoom = 0;
  let baseZoom = 0;
  let zoomChange = 0;
  let center = scene.camera.center;
  let frame: number | undefined;
  let dx = 0,
    dy = 0,
    dz = 0;
  let disposed = false;

  function dispose() {
    disposed = true;
    if (frame !== undefined) cancelAnimationFrame(frame);
    if (padding) map.setPadding(previousPadding);
    canvas.style.clipPath = previousClip;
    canvas.style.pointerEvents = previousEvents;
    for (const handler of activeHandlers) handler.enable();
    peer?.remove();
    peer = undefined;
  }
  const contextLost = () =>
    onError(new Error('Comparison map WebGL context lost. Reload this story.'));
  // All interactions go through the panel surfaces. Keep the page scrollable.
  canvas.style.pointerEvents = 'none';
  for (const handler of activeHandlers) handler.disable();
  canvas.addEventListener('webglcontextlost', contextLost, { signal });
  try {
    if (mode === 'small-multiples') {
      for (const pane of panes.slice(1)) {
        const copy = document.createElement('canvas');
        copy.className = 'mb-local-copy';
        pane.prepend(copy);
        copies.push(copy);
      }
    }
  } catch (error) {
    dispose();
    throw error;
  }

  function apply() {
    if (mode === 'swipe') return;
    const target = {
      center,
      zoom: baseZoom + zoomChange,
      pitch: 0,
      bearing: scene.camera.bearing ?? 0,
    };
    map.jumpTo({ ...target, padding });
    appliedZoom = map.getZoom();
    peer?.jumpTo({ ...target, center: map.getCenter(), zoom: appliedZoom });
  }

  function resize(rect: FeatureRect) {
    if (mode === 'swipe') return;
    if (story.basemap !== 'neutral' && story.basemap.provider !== 'none')
      throw new Error('Multiple panels require a local flat map');
    first = rect;
    // Window resize can precede MapLibre's ResizeObserver. Use the same CSS
    // viewport as the panel layout and synchronize the backing canvas before
    // applying padding. A stale phone canvas can otherwise give negative insets.
    const container = map.getContainer();
    const viewport = { width: container.clientWidth, height: container.clientHeight };
    if (canvas.clientWidth !== viewport.width || canvas.clientHeight !== viewport.height)
      map.resize();
    padding = {
      left: first.x,
      top: first.y,
      right: viewport.width - first.x - first.width,
      bottom: viewport.height - first.y - first.height,
    };
    baseZoom = scene.camera.zoom + zoomOffset(story.layout, viewport, padding);
    canvas.style.clipPath = `inset(${padding.top}px ${padding.right}px ${padding.bottom}px ${padding.left}px)`;
    if (mode === 'synced') {
      if (!peer) {
        const container = document.createElement('div');
        container.className = 'mb-peer';
        panes[1]!.prepend(container);
        const Constructor = map.constructor as typeof LibreMap;
        peer = new Constructor({
          container,
          interactive: false,
          attributionControl: false,
          trackResize: false,
          style: localStyle(ctx),
          center,
          zoom: baseZoom,
        });
        peer.on('error', (event) => onError(event.error));
        peer.getCanvas().addEventListener('webglcontextlost', contextLost, { signal });
        peer.getCanvas().tabIndex = -1;
      } else peer.resize();
    }
    apply();
  }
  /** Called inside render, while the WebGL drawing buffer is available. */
  function copyLocal() {
    if (!copies.length || !first || disposed) return;
    const sx = canvas.width / canvas.clientWidth;
    const sy = canvas.height / canvas.clientHeight;
    for (const copy of copies) {
      const width = Math.round(first.width * sx),
        height = Math.round(first.height * sy);
      if (copy.width !== width || copy.height !== height) {
        copy.width = width;
        copy.height = height;
      }
      const drawing = copy.getContext('2d');
      if (!drawing) throw new Error('No canvas for local comparison');
      drawing.drawImage(
        canvas,
        first.x * sx,
        first.y * sy,
        first.width * sx,
        first.height * sy,
        0,
        0,
        width,
        height,
      );
    }
  }

  function flush() {
    frame = undefined;
    if (disposed || signal.aborted) return;
    const origin = map.project(map.getCenter());
    center = map.unproject([origin.x - dx, origin.y - dy]).toArray();
    const zoom = Math.min(map.getMaxZoom(), Math.max(map.getMinZoom(), baseZoom + zoomChange + dz));
    zoomChange = zoom - baseZoom;
    dx = dy = dz = 0;
    apply();
  }
  return {
    resize,
    copyLocal,
    dispose,
    update() {
      if (mode === 'swipe') return;
      const current = map.getPadding();
      if (
        current.right !== padding.right ||
        current.bottom !== padding.bottom ||
        map.getZoom() !== appliedZoom
      )
        apply();
    },
    move(x: number, y: number, z: number) {
      if (mode !== 'synced') return;
      dx += x;
      dy += y;
      dz += z;
      frame ??= requestAnimationFrame(flush);
    },
    reset() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      dx = dy = dz = zoomChange = 0;
      center = scene.camera.center;
      apply();
    },
    async whenIdle() {
      if (frame !== undefined) {
        cancelAnimationFrame(frame);
        flush();
        await whenMapIdle(map);
      }
      if (peer) {
        const second = peer;
        await whenMapIdle(second);
        if (disposed || signal.aborted) return;
        for (const point of scene.observations!.series[0]!.points) {
          const a = map.project(point.at),
            b = second.project(point.at);
          if (Math.hypot(a.x - first.x - b.x, a.y - first.y - b.y) > 1)
            throw new Error(
              'Synchronized panel projection drift exceeds one CSS pixel at ' + point.featureId,
            );
        }
      }
    },
  };
}
