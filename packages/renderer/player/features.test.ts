import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { FeatureContext, FeatureEnvironment, MountedFeature } from './features.js';
import { panelRects } from './features.js';
import type { CompiledStory, MapAdapter } from './types.js';

const story = JSON.parse(
  readFileSync(
    new URL('../../../fixtures/two-period/compiled.expected.json', import.meta.url),
    'utf8',
  ),
) as CompiledStory;
const series = ['before', 'after'].map((id, i) => ({
  runtimeLayerId: id,
  sourceId: id,
  attribute: 'reading',
  observationLabel: id,
  points: [{ featureId: 'site', at: [0, 0] as [number, number], value: i }],
}));
const scene = {
  ...story.scenes[0]!,
  observations: { scaleId: 'scale', series },
  comparison: {
    mode: 'swipe' as const,
    initialFraction: 0.5,
    panels: series.map(({ runtimeLayerId }) => ({ id: runtimeLayerId, runtimeLayerId })),
  },
  chart: { kind: 'bar' as const, rows: [{ featureId: 'site', label: 'Station' }] },
};
const map = { x: 10, y: 20, width: 321, height: 500 };
const target = { runtimeLayerId: 'after', featureId: 'site', pinned: true };

function surface() {
  return {
    update: vi.fn(),
    resize: vi.fn(),
    setSelection: vi.fn(),
    whenIdle: vi.fn(async (): Promise<void> => {}),
    dispose: vi.fn(),
  } satisfies MountedFeature;
}

async function harness() {
  vi.resetModules();
  const { registerFeature, mountSceneFeatures } = await import('./features.js');
  const compare = surface(),
    charts = surface();
  const contexts: FeatureContext[] = [];
  const layout = { map, panels: [map, map], chart: map };
  const host = { replaceChildren: vi.fn() };
  const env = {
    map: {} as FeatureEnvironment['map'],
    data: {},
    onError: vi.fn(),
    layout: vi.fn(() => layout),
    host: vi.fn((): HTMLElement | null => host as unknown as HTMLElement),
  };
  const mount = () => mountSceneFeatures(story, scene, {} as MapAdapter, env)!;
  registerFeature('compare', (ctx) => {
    contexts.push(ctx);
    return compare;
  });
  const registerCharts = () =>
    registerFeature('charts', (ctx) => {
      contexts.push(ctx);
      return charts;
    });
  return { mount, registerFeature, registerCharts, compare, charts, env, layout, host, contexts };
}

describe('active scene features', () => {
  it('preflights all hosts and registrations, including duplicate scripts', async () => {
    const h = await harness();
    expect(h.mount).toThrow(/charts is not loaded/);
    h.registerCharts();
    expect(h.registerCharts).toThrow(/already registered/);
    h.env.host.mockReturnValueOnce(null);
    expect(h.mount).toThrow(/Missing compare host/);
    expect(h.contexts).toHaveLength(0);
  });

  it('mounts only requested features and forwards layout, updates, selection and clearing', async () => {
    const h = await harness();
    h.registerCharts();
    const visit = h.mount();
    expect(h.contexts.map((ctx) => ctx.scene)).toEqual([scene, scene]);
    visit.update(0.4);
    visit.resize();
    h.contexts[1]!.select(target);
    const snapshot = visit.selection()!;
    expect(snapshot).toMatchObject({
      ...target,
      sceneId: scene.id,
      sourceId: 'after',
      panelId: 'after',
    });
    snapshot.featureId = 'changed';
    h.contexts[0]!.select({ ...target, pinned: false });
    expect(visit.selection()?.featureId).toBe(target.featureId);
    h.contexts[0]!.select(null);
    expect(visit.selection()).toBeNull();
    for (const surface of [h.compare, h.charts]) {
      expect(surface.update).toHaveBeenCalledWith(0.4);
      expect(surface.resize).toHaveBeenCalledTimes(2);
      expect(surface.resize).toHaveBeenCalledWith(h.layout);
      expect(surface.setSelection.mock.calls).toEqual([[target], [null]]);
    }
    h.contexts[1]!.select({ ...target, runtimeLayerId: 'another-scene' });
    expect(h.env.onError).toHaveBeenCalledOnce();
    await expect(visit.whenIdle()).rejects.toThrow(/Unknown selection/);
    expect(h.compare.setSelection).toHaveBeenCalledTimes(2);
  });

  it('aborts before rollback, cleans partial DOM and disposes even if another cleanup throws', async () => {
    const h = await harness();
    h.registerFeature('charts', (ctx) => {
      h.contexts.push(ctx);
      throw Error('bad mount');
    });
    h.compare.dispose.mockImplementation(() => {
      expect(h.contexts[0]!.signal.aborted).toBe(true);
      throw Error('bad cleanup');
    });
    expect(h.mount).toThrow('bad mount');
    expect(h.contexts[1]!.signal.aborted).toBe(true);
    expect(h.env.onError).toHaveBeenCalledWith(Error('bad cleanup'));
    expect(h.compare.dispose).toHaveBeenCalledOnce();
    expect(h.host.replaceChildren).toHaveBeenCalledTimes(2);
  });

  it('releases outstanding waits on exit and ignores callbacks from earlier visits', async () => {
    const h = await harness();
    h.registerCharts();
    h.charts.whenIdle.mockReturnValueOnce(new Promise<void>(() => {}));
    const visit = h.mount();
    const waiting = visit.whenIdle();
    visit.dispose();
    visit.dispose();
    await waiting;
    h.mount();
    visit.update(0.3);
    visit.resize();
    h.contexts[0]!.select(target);
    h.contexts[1]!.onError(Error('late'));
    expect(h.env.onError).not.toHaveBeenCalled();
    for (const surface of [h.compare, h.charts]) {
      expect(surface.dispose).toHaveBeenCalledOnce();
      expect(surface.update).not.toHaveBeenCalled();
      expect(surface.resize).toHaveBeenCalledTimes(2);
      expect(surface.setSelection).not.toHaveBeenCalled();
    }
  });

  it('awaits both draws and reports rejection to the host and idle caller', async () => {
    const h = await harness();
    h.registerCharts();
    let reject!: (error: Error) => void;
    h.charts.whenIdle.mockReturnValueOnce(
      new Promise<void>((_, fail) => {
        reject = fail;
      }),
    );
    const visit = h.mount();
    const pending = visit.whenIdle();
    expect(h.compare.whenIdle).toHaveBeenCalledOnce();
    reject(Error('draw'));
    await expect(pending).rejects.toThrow('draw');
    expect(h.env.onError).toHaveBeenCalledWith(Error('draw'));
    await expect(visit.whenIdle()).rejects.toThrow('draw');
  });

  it.each(['update', 'resize', 'setSelection'] as const)(
    'reports synchronous %s failure once and stops dispatch',
    async (method) => {
      const h = await harness();
      h.registerCharts();
      const visit = h.mount();
      h.compare[method].mockImplementationOnce(() => {
        throw Error(method);
      });
      if (method === 'update') visit.update(0.25);
      else if (method === 'resize') visit.resize();
      else h.contexts[0]!.select(target);
      visit.update(0.75);
      visit.resize();
      h.contexts[0]!.select(null);
      expect(h.env.onError).toHaveBeenCalledOnce();
      await expect(visit.whenIdle()).rejects.toThrow(method);
      expect(h.charts.update).not.toHaveBeenCalled();
      expect(h.charts.resize).toHaveBeenCalledOnce();
      expect(h.charts.setSelection).not.toHaveBeenCalled();
    },
  );

  it('propagates an asynchronous required failure while draw is pending', async () => {
    const h = await harness();
    h.registerCharts();
    h.charts.whenIdle.mockReturnValueOnce(new Promise<void>(() => {}));
    const pending = h.mount().whenIdle();
    h.contexts[0]!.onError(Error('lost'));
    await expect(pending).rejects.toThrow('lost');
  });

  it('uses shared swipe bounds, equal synced panes and row-major multiple slots', () => {
    expect(panelRects(scene, map, true)).toEqual([map, map]);
    const pair = { ...scene, comparison: { ...scene.comparison, mode: 'synced' as const } };
    expect(panelRects(pair, map, false)).toEqual([
      { ...map, width: 160.5 },
      { ...map, x: 170.5, width: 160.5 },
    ]);
    expect(panelRects(pair, map, true)).toEqual([
      { ...map, height: 250 },
      { ...map, y: 270, height: 250 },
    ]);
    const panels = [...scene.comparison.panels, ...scene.comparison.panels];
    expect(
      panelRects({ ...scene, comparison: { mode: 'small-multiples', panels } }, map, true)[3],
    ).toEqual({ x: 170.5, y: 270, width: 160.5, height: 250 });
  });
});
