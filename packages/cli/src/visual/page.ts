/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
// Functions that run inside the captured page. Playwright serialises them, so each one is
// self-contained: no imports, no references to module scope.
import type { Callout, Named, Rect, SymbolCircle } from './occlusion.js';
import type { Position } from './phase.js';

type Panel = { id: string; runtimeLayerId: string; clip: Rect; bounds: Rect };

type Story = {
  seek(sceneId: string, p: number): void;
  release(): void;
  setFraction(fraction: number): void;
  select(target: NonNullable<Position['selection']> | null): void;
  chapterId?(): string | undefined;
  selection?(): Position['selection'] | null;
  panels?(): Panel[];
  whenIdle(): Promise<void>;
  openEvidence(id: string, surface: string): void;
  closeEvidence(): void;
  progress(): { sceneId: string; p: number } | undefined;
  symbols?(): {
    layerId: string;
    x: number;
    y: number;
    radius: number;
    width?: number;
    height?: number;
    featureId?: string;
    panelId?: string;
  }[];
};

export type PageGeometry = {
  targets: Named[];
  panels: Named[];
  controls: Named[];
  callouts: Callout[];
  occluders: Named[];
  symbols: SymbolCircle[];
  views: Panel[];
  chapterId?: string;
  selection?: Position['selection'] | null;
};

/** Collect overlay geometry in the page; only rendered, nonempty elements count. */
export function collectRects(): PageGeometry {
  const story = (window as unknown as { MapBardStory: Story }).MapBardStory;
  const views = story.panels?.() ?? [];
  const chapterId = story.chapterId?.();
  const selection = story.selection?.();
  const visible = (element: Element | null) => {
    if (
      !element ||
      element.closest('[hidden]') ||
      getComputedStyle(element).visibility === 'hidden'
    )
      return undefined;
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0
      ? { x: box.x, y: box.y, width: box.width, height: box.height }
      : undefined;
  };
  const present = <T extends { rect?: unknown }>(item: T): item is T & { rect: Named['rect'] } =>
    item.rect !== undefined;
  // Callouts: the label's real rect and the halo rings around the symbols it points at.
  const marks = document.querySelectorAll('.mb-callout-mark');
  const callouts = [...document.querySelectorAll<HTMLElement>('.mb-callout')]
    .map((label, index) => {
      const id = label.dataset.calloutId || `callout-${index}`;
      const mark = marks[index];
      const halos = mark
        ? [...mark.querySelectorAll('.mb-callout-halo, .mb-callout-dot')]
            .map((circle) => circle.getBoundingClientRect())
            .filter((box) => box.width > 0)
            .map((box) => ({
              x: box.x + box.width / 2,
              y: box.y + box.height / 2,
              r: box.width / 2,
            }))
        : [];
      return { id, rect: label.hidden ? undefined : visible(label), halos };
    })
    .filter(present);
  const targets = [
    ...callouts.flatMap((callout) =>
      callout.halos.map((halo, index) => ({
        id: `${callout.id}#${index}`,
        rect: { x: halo.x - halo.r, y: halo.y - halo.r, width: 2 * halo.r, height: 2 * halo.r },
      })),
    ),
    ...[...document.querySelectorAll('.mb-marker')].map((element, index) => ({
      id: element.getAttribute('aria-label') || `marker-${index}`,
      rect: visible(element),
    })),
  ].filter(present);
  const media = document.querySelector('#media');
  const panels = (
    [
      ['scene-card', document.querySelector('.scene.is-active .scene-card')],
      ['chapter-title', document.querySelector('.mb-chapter.is-active .mb-chapter-panel')],
      ['legend', document.querySelector('#legends')],
      ['controls', document.querySelector('#controls')],
      ['media', media && media.childElementCount ? media : null],
      ['basemap-notice', document.querySelector('#mb-basemap-notice')],
    ] as const
  )
    .map(([id, element]) => ({ id, rect: visible(element) }))
    .filter(present);
  // Labels sit under the story and map controls, so those hide them too. The story only
  // counts when it paints a background (the sidecar column), not as a transparent scroller.
  const column = document.querySelector('#story');
  const opaque =
    column && !/rgba\(.*,\s*0\)|transparent/.test(getComputedStyle(column).backgroundColor);
  const controlName = (element: Element) =>
    element.id === 'mb-motion-toggle'
      ? 'motion-toggle'
      : element.classList.contains('maplibregl-ctrl-attrib')
        ? 'map-attribution'
        : element.classList.contains('maplibregl-ctrl-scale')
          ? 'scale-bar'
          : element.classList.contains('mb-north')
            ? 'north-arrow'
            : 'map-control';
  const controls = [
    ...document.querySelectorAll(
      '#map .maplibregl-ctrl, #mb-motion-toggle, #mb-compare :is(.mb-period,.mb-reset,.mb-zoom-step)',
    ),
  ]
    .map((element, index) => ({
      id: `${element.closest('#mb-compare') ? element.classList[0] : controlName(element)}-${index}`,
      rect: visible(element),
    }))
    .filter(present);
  const occluders = [
    ...panels,
    ...(opaque ? [{ id: 'story-column', rect: visible(column) }] : []),
    ...controls,
  ].filter(present);
  // Shown point symbols that no callout points at (a callout's halo already rings the others).
  const halos = callouts.flatMap((callout) => callout.halos);
  const symbols = (story.symbols ? story.symbols() : [])
    // A halo covers only the anchor of a model, never the full object.
    .filter(
      (symbol) =>
        symbol.width !== undefined ||
        !halos.some((halo) => Math.hypot(halo.x - symbol.x, halo.y - symbol.y) < 2),
    )
    .map((symbol, index) => ({
      id: `${symbol.panelId ? symbol.panelId + '/' : ''}${symbol.layerId}#${symbol.featureId ?? index}`,
      clip: views.find(
        (view) => view.id === symbol.panelId && view.runtimeLayerId === symbol.layerId,
      )?.clip,
      ...(symbol.width !== undefined &&
        symbol.height !== undefined && {
          bounds: {
            x: symbol.x - symbol.width / 2,
            y: symbol.y - symbol.height / 2,
            width: symbol.width,
            height: symbol.height,
          },
        }),
      x: symbol.x,
      y: symbol.y,
      r: symbol.radius,
    }));
  return { targets, panels, controls, callouts, occluders, symbols, views, chapterId, selection };
}

/** Capture only: jump to a scene position with timed tracks settled. */
export function seekStory({
  sceneId,
  p,
  selection,
  fraction,
}: Position & { sceneId: string }): void {
  const story = (window as unknown as { MapBardStory: Story }).MapBardStory;
  story.seek(sceneId, p);
  if (fraction !== undefined) story.setFraction(fraction);
  if (selection) story.select(selection);
}

export function releaseStory(initialFraction: number | undefined): void {
  const story = (window as unknown as { MapBardStory: Story }).MapBardStory;
  if (story.selection?.()) story.select(null);
  if (initialFraction !== undefined) story.setFraction(initialFraction);
  story.release();
}

/** The footer may lie below the viewport but its credits must remain rendered. */
export function missingCredits(expected: string[]): string[] {
  const credits = [...document.querySelectorAll<HTMLElement>('.mb-outro li')]
    .filter((el) => el.offsetHeight && getComputedStyle(el).visibility === 'visible')
    .map((el) => el.textContent ?? '');
  return expected.filter((item) => !credits.some((text) => text.includes(item)));
}

/** True once MapLibre is idle, false when `timeout` ms pass first. */
export function waitIdle(timeout: number): Promise<boolean> {
  return Promise.race([
    (window as unknown as { MapBardStory: Story }).MapBardStory.whenIdle().then(() => true),
    new Promise<boolean>((done) => setTimeout(() => done(false), timeout)),
  ]);
}

export function shownProgress(): { sceneId: string; p: number } | undefined {
  return (window as unknown as { MapBardStory: Story }).MapBardStory.progress();
}

/** Opt in to the capture-only seek before the story starts. */
export function enableCapture(): void {
  (window as unknown as { MAPBARD_CAPTURE: boolean }).MAPBARD_CAPTURE = true;
}

/** Pick a rendered chip from this scene only. Some annotations fade with progress. */
export function openEvidence(targets: { calculationId: string; surface: string }[]) {
  const story = (window as unknown as { MapBardStory: Story }).MapBardStory;
  const chips = [
    ...document.querySelectorAll<HTMLElement>(
      '.scene.is-active .mb-evidence-chip, .mb-callout .mb-evidence-chip, #legends .mb-evidence-chip',
    ),
  ];
  const target = targets.find(({ calculationId, surface }) =>
    chips.some(
      (chip) =>
        chip.dataset.calculationId === calculationId &&
        chip.dataset.surface === surface &&
        chip.getClientRects().length &&
        getComputedStyle(chip).visibility === 'visible',
    ),
  );
  if (!target) throw Error('No visible evidence chip for this scene');
  story.openEvidence(target.calculationId, target.surface);
  const dialog = document.querySelector('dialog.mb-evidence-popover[open]');
  const trigger = chips.find((chip) => chip.getAttribute('aria-expanded') === 'true');
  if (
    !dialog ||
    trigger?.dataset.calculationId !== target.calculationId ||
    trigger.dataset.surface !== target.surface ||
    !dialog.contains(document.activeElement)
  )
    throw Error('Evidence dialog failed to open or receive focus');
  const box = dialog.getBoundingClientRect();
  return {
    ...target,
    contained:
      box.width > 0 &&
      box.height > 0 &&
      box.left >= 0 &&
      box.top >= 0 &&
      box.right <= innerWidth &&
      box.bottom <= innerHeight,
  };
}

export function evidenceDismissed(target: { calculationId: string; surface: string }) {
  const active = document.activeElement;
  const closed =
    !document.querySelector('dialog.mb-evidence-popover[open]') &&
    active instanceof HTMLButtonElement &&
    active.matches('.mb-evidence-chip[aria-expanded="false"]') &&
    active.dataset.calculationId === target.calculationId &&
    active.dataset.surface === target.surface;
  (window as unknown as { MapBardStory: Story }).MapBardStory.closeEvidence();
  return closed;
}
