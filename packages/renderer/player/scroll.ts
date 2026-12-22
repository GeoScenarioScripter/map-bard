import { addChapter, atChapter, type Chapter } from './chapter.js';

/** Scroll position in, active scene and progress out. Wheel, touch and keyboard all scroll the page, so they share this one path. */
export type SceneMetrics = {
  sceneId: string;
  /** Section top relative to the viewport, in CSS pixels. */
  top: number;
  /** Section height: the rest phase plus one sticky frame. */
  height: number;
  /** Height of the sticky frame that holds the card at rest (one viewport). */
  frame: number;
  /** Viewport fraction from the top that the section top crosses to make the scene active. */
  trigger: number;
  /** After a title, hold the incoming scene unarmed until its own trigger. */
  followsTitle?: boolean;
};

export type ScrollState = { sceneId: string; p: number; armed: boolean };

/**
 * A scene section is `scrollLength + 1` viewports tall and holds its card in
 * a one-viewport sticky frame. The card rests (sidecar centred, phones and
 * full-bleed in the bottom band) while the section top runs from 0 to
 * -scrollLength viewports: that is p = 0 to p = 1, clamped outside. Between
 * two rests lies one viewport of transit, the outgoing card leaving and the
 * incoming one arriving; the active scene switches when the incoming section
 * top crosses its `trigger` line (0.5: midway), and the camera hand-over
 * starts there. Before the first scene is active it is shown at p = 0, not
 * yet armed, so timed tracks wait; after the last it stays at p = 1.
 */
export function sceneProgress(
  scenes: readonly SceneMetrics[],
  viewportHeight: number,
): ScrollState | undefined {
  if (!scenes.length) return undefined;
  let current = -1;
  scenes.forEach((scene, index) => {
    if (
      scene.top <= scene.trigger * viewportHeight ||
      (scene.followsTitle && scene.top <= viewportHeight / 2)
    )
      current = index;
  });
  if (current < 0) return { sceneId: scenes[0]!.sceneId, p: 0, armed: false };
  const scene = scenes[current]!;
  const rest = Math.max(1, scene.height - scene.frame);
  return {
    sceneId: scene.sceneId,
    p: Math.max(0, Math.min(1, -scene.top / rest)),
    armed: scene.top <= scene.trigger * viewportHeight,
  };
}

type ScrollScope = {
  innerHeight: number;
  scrollY: number;
  addEventListener(type: string, listener: () => void, options?: AddEventListenerOptions): void;
  removeEventListener(type: string, listener: () => void): void;
  requestAnimationFrame?(callback: () => void): number;
  scrollTo?(options: { top: number; behavior?: 'instant' | 'auto' }): void;
};

export interface ScrollTarget {
  update(sceneId: string, p: number, armed: boolean): void;
}

/** Report the active scene and its progress to the player on every scroll frame. */
export function trackScenes(
  player: ScrollTarget,
  elements: readonly HTMLElement[],
  scenes: readonly { id: string; motion: { trigger: number }; chapter?: Chapter }[],
  scope: ScrollScope = globalThis as unknown as ScrollScope,
) {
  const byId = new Map(scenes.map((scene) => [scene.id, scene]));
  let number = 0;
  const tracked = elements.map((element) => {
    const sceneId = element.dataset.sceneId;
    if (!sceneId) throw new Error('Scene element is missing data-scene-id');
    const scene = byId.get(sceneId);
    if (!scene) throw new Error(`Scene element ${sceneId} has no compiled scene`);
    return {
      element,
      sceneId,
      trigger: scene.motion.trigger,
      chapter: scene.chapter ? addChapter(element, scene.chapter, ++number, measure) : undefined,
    };
  });
  const titles = tracked.filter(({ chapter }) => chapter);
  let title: ReturnType<typeof addChapter> | undefined;
  function showTitle(next: typeof title) {
    if (title === next) return;
    title?.section.classList.remove('is-active');
    title = next;
    if (title) {
      document.documentElement.dataset.mbChapter = title.captureId;
      title.section.classList.add('is-active');
      title.panel.scrollTop = 0;
      if (document.activeElement !== document.body) title.heading.focus({ preventScroll: true });
    } else delete document.documentElement.dataset.mbChapter;
  }
  let last = '';
  let scheduled = false;
  let pinned = false;
  let disposed = false;

  /** The sticky frame's height, measured so mobile viewport units and innerHeight cannot disagree. */
  function frameOf(element: HTMLElement): number {
    const frame = element.querySelector?.('.scene-sticky');
    const height = frame?.getBoundingClientRect().height;
    return height && height > 0 ? height : scope.innerHeight;
  }

  function measure(): void {
    if (pinned || disposed) return;
    const stop = titles.find(({ chapter }) => {
      const box = chapter!.section.getBoundingClientRect();
      return atChapter(box.top, box.bottom, scope.innerHeight);
    });
    showTitle(stop?.chapter);
    const state = stop
      ? { sceneId: stop.sceneId, p: 0, armed: false }
      : sceneProgress(
          tracked.map(({ element, sceneId, trigger, chapter }) => {
            const box = element.getBoundingClientRect();
            return {
              sceneId,
              top: box.top,
              height: box.height,
              frame: frameOf(element),
              trigger,
              followsTitle: !!chapter,
            };
          }),
          scope.innerHeight,
        );
    if (!state) return;
    const key = `${state.sceneId}\u0000${state.p.toFixed(4)}\u0000${state.armed}`;
    if (key === last) return;
    last = key;
    player.update(state.sceneId, state.p, state.armed);
  }

  function onScroll(): void {
    if (!scope.requestAnimationFrame) return measure();
    if (scheduled) return;
    scheduled = true;
    scope.requestAnimationFrame(() => {
      scheduled = false;
      measure();
    });
  }

  scope.addEventListener('scroll', onScroll, { passive: true });
  scope.addEventListener('resize', onScroll);
  measure();

  return {
    /** Re-read the scroll position now. */
    measure,
    chapterId: () => title?.captureId,
    /**
     * Capture only: scroll to where `sceneId` rests at progress `p` and stop
     * following scroll until `release`, so the caller can hold that state.
     */
    pin(sceneId: string, p: number): string {
      const entry = tracked.find(
        (item) => item.sceneId === sceneId || item.chapter?.captureId === sceneId,
      );
      if (!entry) throw new Error(`Unknown scene ${sceneId}`);
      pinned = true;
      const chapter = entry.chapter?.captureId === sceneId ? entry.chapter : undefined;
      showTitle(chapter);
      const box = (chapter?.section ?? entry.element).getBoundingClientRect();
      const rest = chapter ? 0 : Math.max(0, box.height - frameOf(entry.element));
      const top = scope.scrollY + box.top + Math.max(0, Math.min(1, p)) * rest;
      scope.scrollTo?.({ top: Math.max(0, top), behavior: 'instant' });
      return entry.sceneId;
    },
    release(): void {
      pinned = false;
      last = '';
      measure();
    },
    dispose(): void {
      disposed = true;
      showTitle(undefined);
      for (const { chapter } of titles) chapter?.section.remove();
      scope.removeEventListener('scroll', onScroll);
      scope.removeEventListener('resize', onScroll);
    },
  };
}
