import { describe, it, vi, expect } from 'vitest';
import { Group } from 'three';
import type { CompiledLayer } from '../../types.js';
import type { TierContext } from '../../tiers.js';
import { createThreeTier, type DrawFactory } from './three-tier.js';
import { customLayer } from './adapter.js';

vi.mock('./adapter.js', () => ({
  originTransform: vi.fn(),
  customLayer: vi.fn((_map, _origin, hooks) => ({ scene: new Group(), dispose: hooks.removed })),
}));

const context = () =>
  ({
    map: { triggerRepaint: vi.fn() },
    data: { points: {} },
    story: { theme: { light: {} }, scenes: [{ id: 's', camera: { center: [0, 0] } }] },
    MercatorCoordinate: {},
    onError: vi.fn(),
  }) as unknown as TierContext;
const layer = {
  sceneId: 's',
  sourceId: 'points',
  runtimeId: 'model1',
  model: { parts: [] },
  technique: 'model',
} as unknown as CompiledLayer;
const output = () => ({ group: new Group(), update: vi.fn(), dispose: vi.fn() });
describe('three binding lifetime', () => {
  it('shares one scene, applies pending controls and rejects unsupported tracks', async () => {
    vi.mocked(customLayer).mockClear();
    const west = output(),
      east = output();
    const factory: DrawFactory = ({ layer }) => (layer.runtimeId === 'model1' ? west : east);
    const addLights = vi.fn();
    const ctx = context();
    const tier = createThreeTier({ particles: factory, models: factory, addLights })(ctx);
    tier.bindLayer(layer);
    expect(() => tier.bindLayer(layer)).toThrow(/Cannot bind/);
    tier.bindLayer({ ...layer, runtimeId: 'model2' });
    expect(addLights).toHaveBeenCalledTimes(1);
    expect(addLights).toHaveBeenCalledWith(expect.any(Group), ctx.story.theme.light);
    expect(customLayer).toHaveBeenCalledTimes(1);
    tier.setControl('model1', 'visibility', false);
    tier.setControl('model1', 'opacity', 0.5);
    tier.setLayerProperty('model1', 'opacity', 0.5);
    expect(() => tier.setLayerProperty('model1', 'phase', 1)).toThrow(/Unsupported/);
    expect(() => tier.staggerCount('model1', { delayMs: 1, order: 'data' })).toThrow(
      /cannot stagger/,
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(west.update).toHaveBeenCalledWith(expect.objectContaining({ opacity: 0.25 }));
    expect(west.group.visible).toBe(false);
    expect(west.group.frustumCulled).toBe(false);
    expect(east.group.visible).toBe(true);
    tier.unbindLayer('model1');
    expect(west.dispose).toHaveBeenCalledTimes(1);
    expect(east.dispose).not.toHaveBeenCalled();
    tier.dispose();
    tier.dispose();
    expect(east.dispose).toHaveBeenCalledTimes(1);
  });
  it('never attaches a cancelled draw to a new binding with the same ID', async () => {
    const stale = output(),
      current = output();
    const ctx = context();
    let resolve!: (draw: ReturnType<typeof output>) => void;
    const pending = new Promise<ReturnType<typeof output>>((done) => (resolve = done));
    const factory = vi.fn<DrawFactory>(() => current).mockImplementationOnce(() => pending);
    const tier = createThreeTier({ particles: factory, models: factory })(ctx);
    tier.bindLayer(layer);
    await Promise.resolve();
    tier.unbindLayer('model1');
    tier.bindLayer(layer);
    resolve(stale);
    await new Promise((done) => setTimeout(done, 0));
    expect(stale.dispose).toHaveBeenCalledTimes(1);
    expect(stale.update).not.toHaveBeenCalled();
    expect(current.update).toHaveBeenCalledTimes(1);
    expect(ctx.onError).not.toHaveBeenCalled();
    tier.dispose();
  });
});
