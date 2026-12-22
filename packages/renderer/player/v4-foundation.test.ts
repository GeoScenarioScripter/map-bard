import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { it, expect, vi } from 'vitest';
import { loadProjectV2 } from '@mapbard/core';
import { parseCompiled } from '@mapbard/schema';
import { compiledPage, renderCompiled } from '../src/compiled.js';
import {
  mountSceneFeatures,
  panelRects,
  registerFeature,
  type FeatureContext,
  type FeatureName,
} from './features.js';
import { createMapLibreAdapter } from './maplibre-adapter.js';
import { createPlayer } from './player.js';
import { POINT_STROKE } from './resolved-style.js';

const root = new URL('../../../fixtures/v4-foundation/', import.meta.url);
const parsed = parseCompiled(
  JSON.parse(readFileSync(new URL('compiled.expected.json', root), 'utf8')),
);
if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
const story = parsed.value;
const loaded = await loadProjectV2(fileURLToPath(root));
if (!loaded.ok) throw Error(JSON.stringify(loaded.diagnostics));
const project = loaded.value;
const map = {
  getStyle: () => ({ layers: [] }),
  getSource: () => undefined,
  getLayer: () => undefined,
  addSource: vi.fn(),
  addLayer: vi.fn(),
  project: ([x, y]: [number, number]) => ({ x, y }),
} as unknown as Parameters<typeof createMapLibreAdapter>[2];
function adapterFor(data: Record<string, unknown>) {
  return createMapLibreAdapter(story, data, map, {} as Parameters<typeof createMapLibreAdapter>[3]);
}

it('ships only the requested scripts internally and keeps both public entry points closed', () => {
  const page = compiledPage(story);
  expect(page.features).toEqual(['compare', 'charts']);
  expect(page.tiers).toEqual([]);
  expect(page.html).not.toContain('data-chart-scene="synced"');
  for (const [i, names] of [
    ['compare', 'charts'],
    ['compare'],
    ['charts'],
    ['compare', 'charts'],
  ].entries()) {
    const single = compiledPage({ ...story, scenes: [story.scenes[i]!] });
    expect(single.features).toEqual(names);
    expect(single.html.match(/vendor\/tier-\w+\.js/g)).toEqual(
      names.map((n) => 'vendor/tier-' + n + '.js'),
    );
  }
  const result = renderCompiled(story, {
    currentInput: project.input,
    dataBytes: project.dataBytes,
    assets: [],
  });
  expect(result.ok).toBe(false);
  expect(result.diagnostics.map((d) => d.code)).toEqual(Array(7).fill('CAPABILITY_UNSUPPORTED'));
  const adapter = adapterFor(project.dataMap);
  expect(() => createPlayer(story, adapter, { showScene: vi.fn(), clear: vi.fn() })).toThrow(
    /Unsupported scene view/,
  );
  adapter.dispose();
});

it('keeps symbol and selection identities across scenes, panels and reordered source features', async () => {
  const data = structuredClone(project.dataMap);
  // The same station has a different generated MapLibre index in the second source.
  const adapter = adapterFor(data);
  const mounts = new Map<FeatureName, ReturnType<typeof surface>>();
  function surface(ctx: FeatureContext) {
    return {
      ctx,
      update: vi.fn(),
      resize: vi.fn(),
      setSelection: vi.fn(),
      whenIdle: vi.fn(async () => {}),
      dispose: vi.fn(),
    };
  }
  for (const name of ['compare', 'charts'] as const)
    registerFeature(name, (ctx) => {
      const mounted = surface(ctx);
      mounts.set(name, mounted);
      return mounted;
    });
  const rect = { x: 0, y: 0, width: 720, height: 900 };
  const onError = vi.fn();
  for (const scene of [...story.scenes, story.scenes[0]!]) {
    mounts.clear();
    for (const layer of scene.layers) adapter.bindLayer(layer);
    const visit = mountSceneFeatures(story, scene, adapter, {
      data,
      map,
      onError,
      host: () => ({ replaceChildren: vi.fn() }) as unknown as HTMLElement,
      layout: (s) => ({ map: rect, panels: panelRects(s, rect, false), chart: rect }),
    })!;
    expect(mounts.has('compare')).toBe(Boolean(scene.comparison));
    expect(mounts.has('charts')).toBe(Boolean(scene.chart));
    visit.update(0.5);
    visit.resize();
    const symbols = adapter.drawnSymbols();
    const { series, scaleId } = scene.observations!;
    const scale = story.scales.find((s) => s.id === scaleId);
    if (scale?.kind !== 'numeric-size') throw Error('Expected an area scale');
    expect(symbols).toHaveLength(series.reduce((n, s) => n + s.points.length, 0));
    for (const [index, s] of series.entries()) {
      if (scene.comparison)
        expect(scene.comparison.panels[index]!.runtimeLayerId).toBe(s.runtimeLayerId);
      for (const point of s.points) {
        const symbol = symbols.find(
          (p) => p.layerId === s.runtimeLayerId && p.featureId === point.featureId,
        )!;
        expect([symbol.x, symbol.y]).toEqual(point.at);
        expect(symbol.radius - POINT_STROKE).toBeCloseTo(
          scale.radiusRange[1] * Math.sqrt(point.value / scale.domain[1]),
        );
        const target = {
          runtimeLayerId: symbol.layerId,
          featureId: symbol.featureId!,
          pinned: true,
        };
        (mounts.get('charts') ?? mounts.get('compare'))!.ctx.select(target);
        for (const m of mounts.values()) expect(m.setSelection).toHaveBeenLastCalledWith(target);
      }
    }
    await visit.whenIdle();
    visit.dispose();
    for (const m of mounts.values()) {
      expect(m.update).toHaveBeenCalledWith(0.5);
      expect(m.whenIdle).toHaveBeenCalledOnce();
      expect(m.ctx.signal.aborted).toBe(true);
      expect(m.dispose).toHaveBeenCalledOnce();
    }
    for (const layer of scene.layers) adapter.unbindLayer(layer.runtimeId);
    expect(adapter.drawnSymbols()).toEqual([]);
  }
  expect(onError).not.toHaveBeenCalled();
  adapter.dispose();
});

it('matches raw features by ID and rejects a changed reading even within the domain', () => {
  const data = structuredClone(project.dataMap);
  const source = data['potomac-2025'] as {
    features: { properties: { daily_mean_discharge: number } }[];
  };
  source.features.reverse();
  adapterFor(data).dispose();
  source.features[0]!.properties.daily_mean_discharge += 1;
  expect(() => adapterFor(data)).toThrow(/potomac-2025/);
});
