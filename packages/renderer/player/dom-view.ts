import type { SceneView } from './types.js';

export interface DomViewHosts {
  scenes: readonly HTMLElement[];
  media: HTMLElement;
  controls: HTMLElement;
  legends: HTMLElement;
}

/** One observer per player. The rail includes the legend, media and notice.
 * Watch the containing controls since attribution can be replaced at runtime.
 * The next frame separates layout reads from any writes made by the player.
 */
export function observeLayout(scenes: readonly HTMLElement[], refit: () => void) {
  let scheduled: number | undefined;
  const controlHeights = new Map<Element, number>();
  const observer = new ResizeObserver((entries) => {
    let changed = false;
    for (const { target, contentRect } of entries) {
      // Zoom continuously changes scale width. Only the bottom controls'
      // combined height affects the map reserve.
      if (controlHeights.has(target)) {
        if (contentRect.height === controlHeights.get(target)) continue;
        controlHeights.set(target, contentRect.height);
      }
      changed = true;
    }
    if (!changed) return;
    if (scheduled !== undefined) return;
    scheduled = requestAnimationFrame(() => {
      scheduled = undefined;
      refit();
    });
  });
  document
    .querySelectorAll('#map .maplibregl-ctrl-bottom-right, #map .maplibregl-ctrl-bottom-left')
    .forEach((element) => {
      controlHeights.set(element, element.getBoundingClientRect().height);
      observer.observe(element);
    });
  const rail = document.querySelector('#mb-rail');
  if (rail) observer.observe(rail);
  for (const scene of scenes) {
    scene
      .querySelectorAll('.scene-card, .mb-chart')
      .forEach((element) => observer.observe(element));
  }
  return () => {
    observer.disconnect();
    if (scheduled !== undefined) cancelAnimationFrame(scheduled);
  };
}

export function sliderKeyValue(
  key: string,
  current: number,
  range: readonly [number, number],
): number | undefined {
  const [min, max] = range;
  if (key === 'Home') return min;
  if (key === 'End') return max;
  const unit = (max - min) / 100;
  const direction =
    key === 'ArrowRight' || key === 'ArrowUp' || key === 'PageUp'
      ? 1
      : key === 'ArrowLeft' || key === 'ArrowDown' || key === 'PageDown'
        ? -1
        : 0;
  if (!direction) return undefined;
  const step = key.startsWith('Page') ? unit * 10 : unit;
  return Math.min(max, Math.max(min, current + direction * step));
}

/** Scene text is authored by the page; only generated media markup enters innerHTML. */
export function createDomView(hosts: DomViewHosts): SceneView {
  return {
    showScene(scene, mediaHtml, onControl, legendHtml = '') {
      const root = document.documentElement;
      if (scene.comparison || scene.chart) root.dataset.mbLinked = scene.id;
      else delete root.dataset.mbLinked;
      const card = hosts.scenes
        .find((element) => element.dataset.sceneId === scene.id)
        ?.querySelector<HTMLElement>('.scene-card');
      // A new visit starts with the heading, even after scrolling a long chart.
      if (
        card &&
        (scene.comparison ||
          scene.chart ||
          ['chapter', 'split'].includes(root.dataset.mbLayout ?? ''))
      ) {
        card.scrollTop = 0;
        card.tabIndex = 0;
        card.setAttribute('aria-label', scene.title);
        card.setAttribute('role', 'region');
      }
      hosts.scenes.forEach((element) =>
        element.classList.toggle('is-active', element.dataset.sceneId === scene.id),
      );
      hosts.media.innerHTML = mediaHtml;
      hosts.legends.innerHTML = legendHtml;
      hosts.legends.querySelectorAll<HTMLElement>('[data-mb-color]').forEach((swatch) => {
        swatch.style.backgroundColor = swatch.dataset.mbColor ?? '';
      });
      hosts.legends.hidden = !legendHtml;
      hosts.controls.replaceChildren();
      hosts.controls.hidden = scene.controls.length === 0;
      const removeListeners: (() => void)[] = [];
      for (const control of scene.controls) {
        const label = document.createElement('label');
        label.className = 'mb-control';
        const name = document.createElement('span');
        name.className = 'mb-control-label';
        name.textContent = control.label;
        label.appendChild(name);
        const input = document.createElement('input');
        input.setAttribute('aria-label', control.label);
        input.className = 'mb-control-input';
        if (control.kind === 'toggle') {
          input.type = 'checkbox';
          input.checked = control.default === true;
          const handler = () => onControl(control.id, input.checked);
          input.addEventListener('change', handler);
          removeListeners.push(() => input.removeEventListener('change', handler));
        } else {
          input.type = 'range';
          input.min = String(control.range?.[0] ?? 0);
          input.max = String(control.range?.[1] ?? 1);
          input.step = 'any';
          input.value = String(control.default);
          const output = document.createElement('output');
          output.className = 'mb-control-value';
          output.value = input.value;
          const handler = () => {
            output.value = input.value;
            onControl(control.id, input.valueAsNumber);
          };
          const keyHandler = (event: KeyboardEvent) => {
            if (!control.range) return;
            const value = sliderKeyValue(event.key, input.valueAsNumber, control.range);
            if (value === undefined) return;
            event.preventDefault();
            input.value = String(value);
            handler();
          };
          input.addEventListener('input', handler);
          input.addEventListener('keydown', keyHandler);
          removeListeners.push(() => input.removeEventListener('input', handler));
          removeListeners.push(() => input.removeEventListener('keydown', keyHandler));
          label.appendChild(output);
        }
        label.appendChild(input);
        hosts.controls.appendChild(label);
      }
      return () => {
        delete root.dataset.mbLinked;
        card?.removeAttribute('tabindex');
        for (const remove of removeListeners) remove();
        hosts.controls.replaceChildren();
        hosts.legends.replaceChildren();
        hosts.legends.hidden = true;
      };
    },
    clear() {
      hosts.scenes.forEach((element) => element.classList.remove('is-active'));
      hosts.media.replaceChildren();
      hosts.controls.replaceChildren();
      hosts.controls.hidden = true;
      hosts.legends.replaceChildren();
      hosts.legends.hidden = true;
    },
  };
}
