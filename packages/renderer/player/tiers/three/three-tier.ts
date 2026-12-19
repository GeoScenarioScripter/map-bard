import type { ResolvedTheme } from '@mapbard/schema';
import type { Map as LibreMap } from 'maplibre-gl';
import type { Group, Scene, Matrix4 } from 'three';
import type { TierFactory } from '../../tiers.js';
import type { CompiledLayer, ModelBounds } from '../../types.js';
import { modelCache } from './assets.js';
import { customLayer, originTransform } from './adapter.js';
import { elevationQueue } from './elevation.js';
import { readiness } from './readiness.js';

type State = {
  visible: boolean;
  baseOpacity: number;
  factor: number;
  phase: number;
  morph: number;
};
type Draw = {
  group: Group;
  modelBounds?: (projection: Matrix4, width: number, height: number) => ModelBounds[];
  update: (state: Readonly<State> & { opacity: number }) => void;
  dispose: () => void;
};
export type DrawFactory = (options: {
  layer: CompiledLayer;
  data: unknown;
  theme: ResolvedTheme;
  map: Pick<LibreMap, 'getZoom' | 'getCanvas' | 'getTerrain'>;
  origin: ReturnType<typeof originTransform>;
  sample: ReturnType<typeof elevationQueue>['subscribe'];
  load: ReturnType<typeof modelCache>;
  repaint: () => void;
  signal: AbortSignal;
}) => Draw | Promise<Draw>;
type Binding = { abort: AbortController; layer: CompiledLayer; draw?: Draw; state: State };

export function createThreeTier(factories: {
  models: DrawFactory;
  particles: DrawFactory;
  addLights?: (scene: Scene, light: ResolvedTheme['light']) => void;
}): TierFactory {
  return ({ map, story, data, models, MercatorCoordinate, onError }) => {
    if (!MercatorCoordinate) throw Error('Three requires MercatorCoordinate');
    const bindings = new Map<string, Binding>();
    const load = modelCache(models ?? []);
    let adapter: ReturnType<typeof customLayer> | undefined;
    let disposed = false;
    function blocked(): string | undefined {
      for (const [id, b] of bindings) if (!b.draw) return 'loading ' + id;
      return terrain.pending();
    }
    const repaint = () => map.triggerRepaint();
    const ready = readiness(repaint, blocked, (error) => onError?.(error));
    const terrain = elevationQueue(map, ready.dirty, { fail: ready.fail });
    function entry(id: string) {
      const b = bindings.get(id);
      if (!b) throw Error('Missing three binding ' + id);
      return b;
    }
    function release(b: Binding) {
      b.abort.abort();
      b.draw?.group.removeFromParent();
      b.draw?.dispose();
    }
    function removed() {
      adapter = undefined;
      for (const b of bindings.values()) release(b);
      bindings.clear();
      terrain.dispose();
      ready.active(false);
    }
    function failure(b: Binding, error: unknown) {
      if (!b.abort.signal.aborted)
        ready.fail(Error(b.layer.technique + ' ' + b.layer.runtimeId + ': ' + String(error)));
    }
    function update(b: Binding) {
      if (!b.draw) return;
      const { state, draw } = b;
      draw.group.visible = state.visible;
      try {
        draw.update({ ...state, opacity: state.baseOpacity * state.factor });
      } catch (error) {
        failure(b, error);
      }
    }
    function stagger(): never {
      throw Error('Three layers cannot stagger');
    }
    return {
      bindLayer(layer) {
        const id = layer.runtimeId;
        if (disposed || bindings.has(id)) throw Error('Cannot bind three layer ' + id);
        const scene = story.scenes.find((s) => s.id === layer.sceneId);
        if (!scene || !Object.hasOwn(data, layer.sourceId))
          throw Error('Missing scene or source for ' + id);
        const origin = originTransform(MercatorCoordinate, scene.camera.center);
        if (!adapter) {
          adapter = customLayer(map, origin, {
            drew: ready.drew,
            removed,
            error: ready.fail,
          });
          factories.addLights?.(adapter.scene, story.theme.light);
        }
        const b: Binding = {
          layer,
          abort: new AbortController(),
          state: {
            visible: true,
            baseOpacity: layer.constant?.opacity ?? 1,
            factor: 1,
            phase: 0,
            morph: 1,
          },
        };
        const { signal } = b.abort;
        bindings.set(id, b);
        ready.active(true);
        const factory = layer.model ? factories.models : factories.particles;
        // The factory may throw before returning a promise. Both paths use the
        // same reporter.
        void Promise.resolve()
          .then(() => {
            if (signal.aborted) return;
            return factory({
              layer,
              data: data[layer.sourceId],
              theme: story.theme,
              map,
              origin,
              sample: terrain.subscribe,
              load,
              repaint: () => {
                if (!signal.aborted) ready.dirty();
              },
              signal,
            });
          })
          .then((draw) => {
            if (!draw) return;
            if (signal.aborted || !adapter) {
              draw.dispose();
              return;
            }
            b.draw = draw;
            draw.group.traverse((child) => {
              child.frustumCulled = false;
            });
            adapter.scene.add(draw.group);
            update(b);
            ready.dirty();
          })
          .catch((error) => failure(b, error));
      },
      unbindLayer(id) {
        const b = bindings.get(id);
        if (!b) return;
        bindings.delete(id);
        release(b);
        if (!bindings.size) adapter?.dispose();
        else ready.dirty();
      },
      setControl(id, property, value) {
        const b = entry(id);
        if (property === 'opacity' && typeof value === 'number') b.state.baseOpacity = value;
        else if (property === 'visibility' && typeof value === 'boolean') b.state.visible = value;
        else throw Error('Unsupported three control ' + property);
        update(b);
        ready.dirty();
      },
      setLayerProperty(id, property, value) {
        const b = entry(id);
        if (property === 'opacity') b.state.factor = value;
        else if (
          property === 'phase' &&
          (b.layer.particles || b.layer.model?.parts.some((p) => p.spinAxis))
        )
          b.state.phase = value % 1;
        else if (property === 'morph' && b.layer.particles?.fromRuntimeId) b.state.morph = value;
        else throw Error('Unsupported three track ' + property);
        update(b);
        // A loop advances even while terrain loads. Avoid forcing a full
        // map render for each tick of a still-incomplete elevation pass.
        // Camera and tile changes still draw, as does the completed profile.
        if (property === 'phase') {
          if (!terrain.pending()) repaint();
        } else ready.dirty();
      },
      staggerCount: stagger,
      setLayerFeatureValues: stagger,
      modelBounds() {
        const projection = adapter?.projection();
        if (!projection) return [];
        const { clientWidth, clientHeight } = map.getCanvas();
        const bounds: ModelBounds[] = [];
        for (const { draw } of bindings.values()) {
          if (draw?.group.visible && draw.modelBounds)
            for (const box of draw.modelBounds(projection, clientWidth, clientHeight))
              bounds.push(box);
        }
        return bounds;
      },
      invalidate: ready.dirty,
      whenDrawn: ready.whenDrawn,
      dispose() {
        if (disposed) return;
        disposed = true;
        ready.dispose();
        adapter?.dispose();
      },
    };
  };
}
