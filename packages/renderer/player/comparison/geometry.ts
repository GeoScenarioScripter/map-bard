import { POINT_STROKE } from '../resolved-style.js';
import type { FeatureLayout, FeatureRect } from '../features.js';
import type { CompiledScene, SymbolCircle } from '../types.js';

export type Comparison = NonNullable<CompiledScene['comparison']>;
export type Panel = Comparison['panels'][number] & { bounds: FeatureRect; clip: FeatureRect };
export type Mark = SymbolCircle & { panelId: string };

export function panelStates(
  comparison: Comparison,
  layout: FeatureLayout,
  fraction: number,
): Panel[] {
  if (layout.panels.length !== comparison.panels.length)
    throw new Error('Missing comparison panel geometry');
  return comparison.panels.map((panel, i) => {
    const bounds = { ...layout.panels[i]! };
    const clip = { ...bounds };
    if (comparison.mode === 'swipe') {
      const left = bounds.width * fraction;
      if (i === 0) clip.width = left;
      else {
        clip.x += left;
        clip.width -= left;
      }
    }
    return { ...panel, bounds, clip };
  });
}

export function contains(rect: FeatureRect, x: number, y: number) {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

/** Draw large first, pick small first. Context points never become observation targets. */
export function panelMarks(panels: Panel[], points: SymbolCircle[]): Mark[] {
  const origin = panels[0]!.bounds;
  return panels.flatMap(({ id, runtimeLayerId, bounds }) =>
    points
      .filter((p) => p.layerId === runtimeLayerId && p.featureId !== undefined)
      .sort((a, b) => b.radius - a.radius)
      .map((p) => ({
        ...p,
        panelId: id,
        x: p.x + (bounds.x - origin.x),
        y: p.y + (bounds.y - origin.y),
      })),
  );
}

export function hit(panels: Panel[], marks: Mark[], x: number, y: number) {
  const panel = panels.find((p) => contains(p.clip, x, y));
  if (!panel) return;
  for (let i = marks.length - 1; i >= 0; i--) {
    const mark = marks[i]!;
    if (
      mark.radius > POINT_STROKE &&
      mark.panelId === panel.id &&
      Math.hypot(mark.x - x, mark.y - y) <= mark.radius
    )
      return mark;
  }
}

export function fractionKey(key: string, fraction: number) {
  if (key === 'Home') return 0;
  if (key === 'End') return 1;
  const direction =
    key === 'ArrowRight' || key === 'ArrowUp'
      ? 1
      : key === 'ArrowLeft' || key === 'ArrowDown'
        ? -1
        : 0;
  if (direction) return Math.max(0, Math.min(1, (Math.round(fraction * 100) + direction) / 100));
}
