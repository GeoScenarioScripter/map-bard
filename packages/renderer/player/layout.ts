import type { CompiledStory } from './types.js';

export type Padding = { top: number; right: number; bottom: number; left: number };
export type Rect = { left: number; top: number; right: number; bottom: number };
type Layout = CompiledStory['layout'];

/** The map must keep at least this much unpadded width and height, in CSS pixels. */
const MIN_VIEW = 120;
/** Width of the right-hand rail; matches `.mb-rail` in runtime/style.css. */
export const RAIL_WIDTH = 280;
/** An authored zoom frames what a reader sees in this viewport's free map area. */
export const REFERENCE_VIEWPORT = { width: 1440, height: 900 } as const;

export function activeFrame(layout: Layout, width: number) {
  return width <= layout.phoneMaxWidth ? layout.phone : layout.desktop;
}

function reservePixels(
  { size, unit }: Layout['desktop']['reserve'],
  viewport: { width: number; height: number },
) {
  if (unit === 'px') return size;
  return ((unit === 'vw' ? viewport.width : viewport.height) * size) / 100;
}

/** Screen rectangle the active layout keeps for its card, column or sheet. */
export function reservedArea(layout: Layout, viewport: { width: number; height: number }): Rect {
  const frame = activeFrame(layout, viewport.width);
  const size = reservePixels(frame.reserve, viewport);
  return frame.reserve.edge === 'left'
    ? { left: 0, top: 0, right: Math.min(size, viewport.width), bottom: viewport.height }
    : {
        left: 0,
        top: Math.max(0, viewport.height - size),
        right: viewport.width,
        bottom: viewport.height,
      };
}

/**
 * Camera padding for the active layout frame: the reserved card edge, plus the
 * measured rail of legends, controls and media when it shows anything. When the
 * card sits along the bottom, the map's bottom controls (attribution, scale bars)
 * stack above it and are reserved too. The camera centre and fit targets then
 * fall in the uncovered part of the map.
 */
export function cameraPadding(
  layout: Layout,
  viewport: { width: number; height: number },
  rail?: Rect,
  controls?: Rect,
  linked = false,
): Padding {
  const frame = activeFrame(layout, viewport.width);
  const gutter = frame.gutter;
  const padding: Padding = { top: gutter, right: gutter, bottom: gutter, left: gutter };
  const reserve = reservePixels(frame.reserve, viewport);
  padding[frame.reserve.edge] = Math.max(padding[frame.reserve.edge], reserve);
  // The sidecar and floating card also stack their rail above the map
  // just past the phone breakpoint. Keep this in sync with runtime/style.css.
  const compactColumn = frame.reserve.edge === 'left' && viewport.width <= 768;
  if (rail && rail.right > rail.left && rail.bottom > rail.top) {
    // In a narrow desktop window a second column would consume the entire
    // remaining map. Keep the rail above the map as in runtime/style.css.
    if (
      frame.rail === 'right' &&
      !compactColumn &&
      !((linked || layout.template === 'chapter') && viewport.width <= 1000)
    )
      padding.right = Math.max(padding.right, viewport.width - rail.left + gutter);
    else padding.top = Math.max(padding.top, rail.bottom + gutter);
  }
  if (
    (linked ||
      compactColumn ||
      layout.template === 'split' ||
      layout.template === 'chapter' ||
      frame.reserve.edge === 'bottom') &&
    controls &&
    controls.right > controls.left &&
    controls.bottom > controls.top
  )
    padding.bottom = Math.max(padding.bottom, viewport.height - controls.top + gutter);
  // Very small or very wide panels must not leave the camera without a view.
  for (const [low, high, size] of [
    ['left', 'right', viewport.width],
    ['top', 'bottom', viewport.height],
  ] as const) {
    // Never reduce the linked-scene reserve to satisfy the preferred minimum.
    // A short landscape viewport can have less than 120px free above the sheet.
    const minimum = linked ? 2 : MIN_VIEW;
    const excess = padding[low] + padding[high] + minimum - size;
    if (excess > 0) {
      const total = padding[low] + padding[high];
      padding[low] = Math.max(0, padding[low] - (excess * padding[low]) / total);
      padding[high] = Math.max(0, padding[high] - (excess * padding[high]) / total);
    }
  }
  return {
    top: Math.round(padding.top),
    right: Math.round(padding.right),
    bottom: Math.round(padding.bottom),
    left: Math.round(padding.left),
  };
}

/**
 * Zoom change that keeps the authored extent visible when the free map area is
 * smaller than in the reference desktop viewport (a phone, a narrow window or a
 * tall rail). It never zooms in, so large screens see at least the authored view.
 */
export function zoomOffset(
  layout: Layout,
  viewport: { width: number; height: number },
  padding: Padding,
): number {
  const { width, height } = REFERENCE_VIEWPORT;
  const gutter = layout.desktop.gutter;
  // A split rail sits above the map. Treating it as a full-height column
  // collapses the reference height and clips marks in short viewports.
  const reference = cameraPadding(
    layout,
    REFERENCE_VIEWPORT,
    layout.desktop.rail === 'top'
      ? undefined
      : {
          left: width - gutter - RAIL_WIDTH,
          top: gutter,
          right: width - gutter,
          bottom: height - gutter,
        },
  );
  const scale = Math.min(
    (viewport.width - padding.left - padding.right) / (width - reference.left - reference.right),
    (viewport.height - padding.top - padding.bottom) / (height - reference.top - reference.bottom),
    1,
  );
  return scale > 0 ? Math.round(Math.log2(scale) * 1000) / 1000 : 0;
}
