import type {
  FeatureContext,
  FeatureLayout,
  FeatureSelection,
  MountedFeature,
} from '../features.js';
import { POINT_STROKE } from '../resolved-style.js';
import { comparisonCamera } from './camera.js';
import {
  contains,
  fractionKey,
  hit,
  panelMarks,
  panelStates,
  type Mark,
  type Panel,
} from './geometry.js';

const svgNS = 'http://www.w3.org/2000/svg';
function element<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  className: string,
) {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

export interface MountedComparison extends MountedFeature {
  panels(): Panel[];
  symbols(): Mark[];
  setFraction(value: number): void;
}

export function mountComparison(ctx: FeatureContext): MountedComparison {
  const { scene, host, map, adapter, select, signal } = ctx;
  const comparison = scene.comparison!;
  const swipe = comparison.mode === 'swipe',
    synced = comparison.mode === 'synced';
  let fraction = comparison.mode === 'swipe' ? comparison.initialFraction : 0;
  let layout: FeatureLayout;
  let panels: Panel[] = [];
  let marks: Mark[] = [];
  let selection: FeatureSelection | null = null;
  const root = element(host, 'div', 'mb-comparison');
  root.dataset.mode = comparison.mode;
  const views = comparison.panels.map(({ id, runtimeLayerId }, i) => {
    const label = scene.observations!.series.find(
      (s) => s.runtimeLayerId === runtimeLayerId,
    )!.observationLabel;
    const layer = scene.layers.find((layer) => layer.runtimeId === runtimeLayerId)!;
    const pane = element(root, 'div', 'mb-pane');
    pane.dataset.panelId = id;
    pane.setAttribute('role', 'group');
    pane.setAttribute('aria-label', label);
    if (synced) {
      pane.tabIndex = 0;
      pane.setAttribute(
        'aria-label',
        label + '. Arrow keys pan both maps. Plus and minus zoom. Home resets.',
      );
    }
    const svg = document.createElementNS(svgNS, 'svg');
    svg.classList.add('mb-marks');
    svg.setAttribute('aria-hidden', 'true');
    pane.append(svg);
    const badge = element(pane, 'span', 'mb-period');
    badge.textContent = label;
    if (swipe && i === 1) badge.classList.add('mb-period-right');
    return { pane, badge, svg, layer, label };
  });
  const divider = swipe ? element(root, 'div', 'mb-divider') : undefined;
  if (divider) {
    divider.tabIndex = 0;
    divider.setAttribute('role', 'slider');
    divider.setAttribute('aria-label', 'Reveal ' + views[0]!.label + ' from the left');
    divider.setAttribute('aria-valuemin', '0');
    divider.setAttribute('aria-valuemax', '100');
    divider.addEventListener(
      'keydown',
      (event) => {
        const value = fractionKey(event.key, fraction);
        if (value === undefined) return;
        event.preventDefault();
        setFraction(value);
      },
      { signal },
    );
  }
  const camera = comparisonCamera(
    ctx,
    views.map((v) => v.pane),
  );

  function drawSelection() {
    for (const view of views) view.pane.querySelector('.mb-pick')?.remove();
    if (!selection) return;
    for (const mark of marks) {
      if (mark.featureId !== selection.featureId) continue;
      const i = panels.findIndex((p) => p.id === mark.panelId);
      const { bounds, clip } = panels[i]!;
      // Exactly one ring across the swipe seam, on the date owning the centre.
      if (!contains(clip, mark.x, mark.y)) continue;
      const ring = element(views[i]!.pane, 'span', 'mb-pick');
      const size = mark.radius * 2 + 10;
      Object.assign(ring.style, {
        left: mark.x - bounds.x + 'px',
        top: mark.y - bounds.y + 'px',
        width: size + 'px',
        height: size + 'px',
      });
    }
  }
  function draw() {
    if (!panels.length) return;
    const box = map.getContainer().getBoundingClientRect();
    marks = panelMarks(
      panels,
      adapter.drawnSymbols().map((p) => ({ ...p, x: p.x + box.left, y: p.y + box.top })),
    );
    for (const { svg, layer } of views) {
      svg.replaceChildren();
      svg.setAttribute('fill', layer.constant?.color ?? ctx.story.theme.colors.accent);
      svg.setAttribute('fill-opacity', String(layer.constant?.opacity ?? 0.85));
      svg.setAttribute('stroke', ctx.story.theme.colors.labelHalo);
    }
    for (const mark of marks) {
      const i = panels.findIndex((p) => p.id === mark.panelId);
      const bounds = panels[i]!.bounds;
      if (mark.radius <= POINT_STROKE) continue;
      const circle = document.createElementNS(svgNS, 'circle');
      circle.dataset.featureId = mark.featureId!;
      circle.setAttribute('cx', String(mark.x - bounds.x));
      circle.setAttribute('cy', String(mark.y - bounds.y));
      const radius = Math.max(0, mark.radius - POINT_STROKE);
      // Match the outer MapLibre stroke without inflating the encoded area.
      circle.setAttribute('r', String(radius));
      circle.setAttribute('stroke-width', String(2 * POINT_STROKE));
      circle.setAttribute('paint-order', 'stroke');
      views[i]!.svg.append(circle);
    }
    drawSelection();
  }

  function setFraction(value: number) {
    if (!divider) throw new Error('No swipe divider in this scene');
    if (!Number.isFinite(value) || value < 0 || value > 1)
      throw new Error('Swipe fraction must be between 0 and 1');
    fraction = value;
    panels = panelStates(comparison, layout, fraction);
    const { x, y, width, height } = layout.map;
    Object.assign(divider.style, {
      left: x + width * fraction + 'px',
      top: y + 'px',
      height: height + 'px',
    });
    // Keep the grip and its focus outline inside the free map even at the
    // endpoints. The line and picking boundary stay at the true fraction.
    const gripWidth = Math.min(96, Math.max(0, width - 12));
    divider.style.setProperty('--mb-grip-width', gripWidth + 'px');
    const edge = Math.min(gripWidth / 2 + 6, width / 2);
    const offset =
      Math.max(0, edge - width * fraction) - Math.max(0, edge - width * (1 - fraction));
    divider.style.setProperty('--mb-grip-offset', offset + 'px');
    const percent = Math.round(value * 100);
    divider.setAttribute('aria-valuenow', String(percent));
    divider.setAttribute(
      'aria-valuetext',
      views[0]!.label + ' ' + percent + '%, ' + views[1]!.label + ' ' + (100 - percent) + '%',
    );
    for (const [i, { svg, badge }] of views.entries()) {
      svg.style.clipPath =
        i === 0 ? `inset(0 ${width * (1 - value)}px 0 0)` : `inset(0 0 0 ${width * value}px)`;
      badge.dataset.visible = String(panels[i]!.clip.width > 0);
    }
    drawSelection();
  }

  if (synced) {
    const zoom = element(views[0]!.pane, 'div', 'mb-zoom');
    for (const step of [-1, 1]) {
      const button = element(zoom, 'button', 'mb-zoom-step');
      button.type = 'button';
      button.textContent = step === 1 ? '+' : '−';
      button.setAttribute('aria-label', step === 1 ? 'Zoom both maps in' : 'Zoom both maps out');
      button.addEventListener('click', () => camera.move(0, 0, step), { signal });
    }
    const reset = element(views[1]!.pane, 'button', 'mb-reset');
    reset.type = 'button';
    reset.textContent = 'Reset';
    reset.setAttribute('aria-label', 'Reset both maps');
    reset.addEventListener('click', camera.reset, { signal });
    for (const { pane } of views) {
      pane.addEventListener(
        'keydown',
        (e) => {
          const steps: Record<string, [number, number, number]> = {
            ArrowLeft: [40, 0, 0],
            ArrowRight: [-40, 0, 0],
            ArrowUp: [0, 40, 0],
            ArrowDown: [0, -40, 0],
            '+': [0, 0, 1],
            '=': [0, 0, 1],
            '-': [0, 0, -1],
          };
          if (e.key === 'Home') camera.reset();
          else if (Object.hasOwn(steps, e.key)) camera.move(...steps[e.key]!);
          else return;
          e.preventDefault();
        },
        { signal },
      );
      pane.addEventListener(
        'wheel',
        (e) => {
          if (!e.ctrlKey && !e.shiftKey && document.activeElement !== pane) return;
          e.preventDefault();
          camera.move(0, 0, -Math.sign(e.deltaY) * 0.25);
        },
        { signal, passive: false },
      );
    }
  }

  let drag:
    | { id: number; x: number; y: number; start: number; moving: boolean; slider: boolean }
    | undefined;
  let preview = false;
  root.addEventListener(
    'pointerdown',
    (event) => {
      if (drag || event.button !== 0 || event.target instanceof HTMLButtonElement) return;
      const slider = event.target === divider;
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        start: fraction,
        moving: false,
        slider,
      };
      (event.target as HTMLElement).setPointerCapture(event.pointerId);
    },
    { signal },
  );
  root.addEventListener(
    'pointermove',
    (e) => {
      if (drag) {
        if (e.pointerId !== drag.id) return;
        const dx = e.clientX - drag.x,
          dy = e.clientY - drag.y;
        if (!drag.moving && Math.hypot(dx, dy) < 5) return;
        drag.moving = true;
        if (drag.slider) {
          if (Math.abs(dx) >= Math.abs(dy))
            setFraction(Math.min(1, Math.max(0, drag.start + dx / layout.map.width)));
        } else if (synced) {
          camera.move(dx, dy, 0);
          drag.x = e.clientX;
          drag.y = e.clientY;
        }
        return;
      }
      if (selection?.pinned || e.pointerType === 'touch') return;
      const found = hit(panels, marks, e.clientX, e.clientY);
      if (found)
        select({ runtimeLayerId: found.layerId, featureId: found.featureId!, pinned: false });
      else if (preview) select(null);
      preview = !!found;
    },
    { signal },
  );
  root.addEventListener(
    'pointerleave',
    () => {
      if (preview && !selection?.pinned) select(null);
      preview = false;
    },
    { signal },
  );
  root.addEventListener(
    'pointerup',
    (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const tap = !drag.moving && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5;
      drag = undefined;
      if (!tap) return;
      const found = hit(panels, marks, e.clientX, e.clientY);
      if (found)
        select({ runtimeLayerId: found.layerId, featureId: found.featureId!, pinned: true });
    },
    { signal },
  );
  const cancel = (e: PointerEvent) => {
    if (e.pointerId !== drag?.id) return;
    if (drag.slider) setFraction(drag.start);
    drag = undefined;
  };
  root.addEventListener('pointercancel', cancel, { signal });
  root.addEventListener('lostpointercapture', cancel, { signal });
  if (!scene.chart)
    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && !document.querySelector('dialog.mb-evidence-popover[open]'))
          select(null);
      },
      { signal },
    );

  const redraw = () => {
    if (signal.aborted) return;
    try {
      camera.copyLocal();
      draw();
    } catch (error) {
      ctx.onError(error instanceof Error ? error : Error(String(error)));
    }
  };
  function dispose() {
    map.off('render', redraw);
    camera.dispose();
    root.remove();
  }
  try {
    for (const { runtimeLayerId } of comparison.panels)
      map.setLayoutProperty(runtimeLayerId, 'visibility', 'none');
    map.on('render', redraw);
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    resize(next) {
      layout = next;
      panels = panelStates(comparison, layout, fraction);
      for (const [i, { bounds }] of panels.entries()) {
        const { x, y, width, height } = bounds;
        Object.assign(views[i]!.pane.style, {
          left: x + 'px',
          top: y + 'px',
          width: width + 'px',
          height: height + 'px',
        });
      }
      camera.resize(panels[0]!.bounds);
      if (divider) setFraction(fraction);
      draw();
    },
    update: camera.update,
    setSelection(target) {
      selection = target;
      drawSelection();
    },
    setFraction,
    panels: () => structuredClone(panels),
    symbols: () => structuredClone(marks),
    whenIdle: camera.whenIdle,
    dispose,
  };
}
