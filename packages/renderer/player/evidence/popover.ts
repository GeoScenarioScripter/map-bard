import type { EvidenceSpan } from '@mapbard/schema';
import type { CompiledStory, MapAdapter } from '../types.js';
import { renderTrace } from './trace.js';

type Anchor = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>;

/** Desktop placement. Prefer the free side of a card, then above or below the figure. */
export function position(
  anchor: Anchor,
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
) {
  const gap = 12;
  const clamp = (start: number, size: number, available: number) =>
    Math.max(gap, Math.min(start, available - size - gap));
  const { left, right, top, bottom } = anchor;
  const x =
    right + gap + width <= viewportWidth - gap
      ? right + gap
      : left >= width + 2 * gap
        ? left - gap - width
        : undefined;
  if (x !== undefined)
    return {
      left: clamp(x, width, viewportWidth),
      top: clamp((top + bottom - height) / 2, height, viewportHeight),
    };
  const above = top > viewportHeight - bottom;
  const room = (above ? top : viewportHeight - bottom) - 2 * gap;
  const maxHeight = Math.min(height, Math.max(160, room));
  return {
    left: clamp((left + right - width) / 2, width, viewportWidth),
    top: clamp(above ? top - gap - maxHeight : bottom + gap, maxHeight, viewportHeight),
    maxHeight,
  };
}

export function createPopover(story: CompiledStory, adapter: MapAdapter) {
  const dialog = document.createElement('dialog');
  dialog.className = 'mb-evidence-popover';
  dialog.setAttribute('aria-labelledby', 'mb-evidence-title');
  const header = document.createElement('header');
  const title = document.createElement('strong');
  title.id = 'mb-evidence-title';
  title.textContent = 'Evidence';
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.setAttribute('aria-label', 'Close evidence');
  dismiss.textContent = '×';
  const body = document.createElement('div');
  body.tabIndex = 0;
  body.setAttribute('role', 'region');
  body.setAttribute('aria-label', 'Calculation and observations');
  header.append(title, dismiss);
  dialog.append(header, body);
  document.body.append(dialog);
  let trigger: HTMLButtonElement | undefined;
  let stop: (() => void) | undefined;

  function close() {
    if (!trigger) return;
    const previous = trigger;
    trigger = undefined;
    stop?.();
    stop = undefined;
    window.removeEventListener('resize', place);
    previous.setAttribute('aria-expanded', 'false');
    dialog.close();
    previous.focus({ preventScroll: true });
    body.replaceChildren();
  }
  let previousBox: DOMRect | undefined;
  function follow() {
    const box = trigger?.getBoundingClientRect();
    if (
      !box ||
      (previousBox &&
        box.x === previousBox.x &&
        box.y === previousBox.y &&
        box.width === previousBox.width &&
        box.height === previousBox.height)
    )
      return;
    place();
  }
  function place() {
    if (!trigger) return;
    const anchor = trigger.getBoundingClientRect();
    previousBox = anchor;
    if (!anchor.width) return close();
    dialog.removeAttribute('style');
    if (matchMedia('(max-width: 720px)').matches) return;
    const box = dialog.getBoundingClientRect();
    const { left, top, maxHeight } = position(
      anchor,
      box.width,
      box.height,
      document.documentElement.clientWidth,
      innerHeight,
    );
    dialog.style.left = left + 'px';
    dialog.style.top = top + 'px';
    if (maxHeight !== undefined) dialog.style.maxHeight = maxHeight + 'px';
  }
  dismiss.addEventListener('click', close);
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') event.stopPropagation();
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  const isOutside = (event: MouseEvent) => {
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return (
      event.clientX < left ||
      event.clientX >= right ||
      event.clientY < top ||
      event.clientY >= bottom
    );
  };
  let backdropDown = false;
  dialog.addEventListener('pointerdown', (event) => {
    backdropDown = event.target === dialog && isOutside(event);
  });
  dialog.addEventListener('click', (event) => {
    const startedOutside = backdropDown;
    backdropDown = false;
    if (event.target !== dialog || !startedOutside) return;
    if (isOutside(event)) close();
  });
  return {
    close,
    open(button: HTMLButtonElement, span: EvidenceSpan) {
      close();
      try {
        renderTrace(story, span, body);
      } catch (error) {
        body.replaceChildren();
        const notice = document.createElement('p');
        notice.textContent =
          error instanceof Error ? error.message : 'Missing evidence. Rebuild this story.';
        body.append(notice);
      }
      trigger = button;
      button.setAttribute('aria-expanded', 'true');
      dialog.showModal();
      body.scrollTop = 0;
      window.addEventListener('resize', place);
      if (span.surface === 'annotation') stop = adapter.onFrame(follow);
      place();
    },
    dispose() {
      close();
      dialog.remove();
    },
  };
}
