import type { FeatureContext, FeatureSelection } from '../features.js';
import type { SymbolCircle } from '../types.js';

export function hitTest(symbols: SymbolCircle[], x: number, y: number) {
  // Later layers draw over earlier ones. Test the actual circle, including its outline.
  for (let i = symbols.length - 1; i >= 0; i--) {
    const symbol = symbols[i]!;
    if (Math.hypot(x - symbol.x, y - symbol.y) <= symbol.radius) return symbol;
  }
}

export function linkMap(
  { scene, map, adapter, signal, select }: FeatureContext,
  rows: ReadonlyMap<string, HTMLButtonElement>,
) {
  const layers = new Set(scene.observations!.series.map(({ runtimeLayerId }) => runtimeLayerId));
  const symbols = () =>
    adapter
      .drawnSymbols()
      .filter((s) => s.featureId !== undefined && rows.has(s.featureId) && layers.has(s.layerId));
  const container = map.getContainer();
  const canvas = map.getCanvas();
  const ring = document.createElement('div');
  ring.hidden = true;
  ring.className = 'mb-chart-cue';
  let active: FeatureSelection | null = null;
  function draw() {
    // Paired layers are co-located. Enclose the outermost circle with one cue.
    let outer: SymbolCircle | undefined;
    if (active) {
      for (const s of symbols()) {
        if (s.featureId === active.featureId && (!outer || s.radius > outer.radius)) outer = s;
      }
    }
    ring.hidden = !outer;
    if (!outer) return;
    ring.style.width = ring.style.height = `${2 * outer.radius + 10}px`;
    ring.style.left = `${outer.x}px`;
    ring.style.top = `${outer.y}px`;
  }
  const stop = adapter.onFrame(draw);
  container.append(ring);

  let preview = false;
  function leave() {
    if (preview && !active?.pinned) select(null);
    preview = false;
  }
  function pick(event: MouseEvent, pinned: boolean) {
    const { left, top } = container.getBoundingClientRect();
    const hit = hitTest(symbols(), event.clientX - left, event.clientY - top);
    if (!hit) return leave();
    select({ runtimeLayerId: hit.layerId, featureId: hit.featureId!, pinned });
    preview = !pinned;
  }
  canvas.addEventListener('click', (event) => pick(event, true), { signal });
  canvas.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType !== 'touch' && !event.buttons && !active?.pinned) pick(event, false);
    },
    { signal },
  );
  canvas.addEventListener('pointerleave', leave, { signal });
  canvas.addEventListener('pointercancel', leave, { signal });
  return {
    draw,
    setSelection(value: FeatureSelection | null) {
      active = value;
      preview = false;
      draw();
    },
    dispose() {
      stop();
      ring.remove();
    },
  };
}
