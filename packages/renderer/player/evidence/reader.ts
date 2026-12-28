import type { EvidenceSpan } from '@mapbard/schema';
import type { CompiledStory, MapAdapter, SceneView } from '../types.js';
import { createPopover } from './popover.js';

type Surface = EvidenceSpan['surface'];
type Segment = { text: string; span?: EvidenceSpan };

/** Split original strings, before HTML parsing can normalize CRLF or discard paragraph breaks. */
export function segments(text: string, spans: EvidenceSpan[]): Segment[] {
  const result: Segment[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start < cursor || span.end <= span.start || span.end > text.length)
      throw Error('Invalid evidence offsets. Rebuild this story.');
    if (span.start > cursor) result.push({ text: text.slice(cursor, span.start) });
    result.push({ span, text: text.slice(span.start, span.end) });
    cursor = span.end;
  }
  if (cursor < text.length) result.push({ text: text.slice(cursor) });
  return result;
}

export function createEvidence(
  story: CompiledStory,
  sections: HTMLElement[],
  adapter: MapAdapter,
  view: SceneView,
) {
  const groups = new Map<string, EvidenceSpan[]>();
  const key = (surface: Surface, id: string, annotation?: string) =>
    JSON.stringify([surface, id, annotation]);
  for (const span of story.evidenceSpans ?? []) {
    const id = key(
      span.surface,
      span.surface === 'legend' ? span.scaleId : span.sceneId,
      span.surface === 'annotation' ? span.annotationId : undefined,
    );
    const list = groups.get(id) ?? [];
    list.push(span);
    groups.set(id, list);
  }
  const popover = createPopover(story, adapter);
  const bindings = new WeakMap<HTMLButtonElement, EvidenceSpan>();
  const lifetime = new AbortController();
  const options = { signal: lifetime.signal };
  function hydrate(container: HTMLElement, text: string, spans: EvidenceSpan[]) {
    const narration = spans[0]!.surface === 'narration';
    container.replaceChildren();
    let parent = narration ? container.appendChild(document.createElement('p')) : container;
    for (const segment of segments(text, spans)) {
      const { span, text: value } = segment;
      if (!span) {
        const parts = narration ? value.split(/\n\s*\n/) : [value];
        parts.forEach((part, i) => {
          if (i) parent = container.appendChild(document.createElement('p'));
          parent.append(part);
        });
        continue;
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mb-evidence-chip';
      button.textContent = value;
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-label', value + ' — Show evidence');
      button.dataset.calculationId = span.calculationId;
      button.dataset.surface = span.surface;
      bindings.set(button, span);
      parent.append(button);
    }
  }
  // Callout buttons live in the map container. Stop its gesture and keyboard handlers
  // at the label so an activation doesn't also pan or zoom the map.
  function activate(event: Event) {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;
    const span = bindings.get(target);
    if (!span) return;
    event.stopPropagation();
    if (event.type === 'click') popover.open(target, span);
  }
  document.addEventListener('click', activate, options);
  for (const [i, scene] of story.scenes.entries()) {
    const section = sections[i]!;
    for (const surface of ['title', 'narration'] as const) {
      const spans = groups.get(key(surface, scene.id));
      if (spans)
        hydrate(
          section.querySelector<HTMLElement>(surface === 'title' ? 'h2' : '.scene-narration')!,
          scene[surface],
          spans,
        );
    }
  }

  // Match legendMarkup's ordered scale sections, never by title (two scales can
  // share a title and still refer to different calculations).
  const decoratedView: SceneView = {
    ...view,
    showScene(scene, ...args) {
      const dispose = view.showScene(scene, ...args);
      const ids = new Set(
        scene.layers.flatMap((layer) =>
          [layer.colorScaleId, layer.scaleId, layer.heightScaleId].filter(
            (id): id is string => !!id,
          ),
        ),
      );
      const legends = document.querySelectorAll<HTMLElement>('#legends .mb-legend');
      Array.from(ids).forEach((id, i) => {
        const spans = groups.get(key('legend', id));
        if (!spans) return;
        const scale = story.scales.find((scale) => scale.id === id)!;
        const legend = legends[i]!;
        // The base player elides repeated headings. Restore this scale's own
        // heading if needed so its evidence isn't lost.
        const heading = legend.querySelector('h3') ?? document.createElement('h3');
        hydrate(heading, scale.title, spans);
        if (scale.unitLabel) {
          const unit = document.createElement('span');
          unit.className = 'mb-legend-unit';
          unit.textContent = '(' + scale.unitLabel + ')';
          heading.append(' ', unit);
        }
        if (!heading.isConnected) legend.prepend(heading);
      });
      return () => {
        popover.close();
        dispose();
      };
    },
  };
  const decoratedMap: MapAdapter = {
    ...adapter,
    showCallouts(scene) {
      const handle = adapter.showCallouts(scene);
      document.querySelectorAll<HTMLElement>('.mb-callout').forEach((label) => {
        const spans = groups.get(key('annotation', scene.id, label.dataset.calloutId));
        if (!spans) return;
        hydrate(label, label.textContent!, spans);
        for (const event of [
          'click',
          'pointerdown',
          'mousedown',
          'dblclick',
          'touchstart',
          'keydown',
        ])
          label.addEventListener(event, activate);
      });
      return handle;
    },
  };
  return {
    adapter: decoratedMap,
    view: decoratedView,
    openEvidence(calculationId: string, surface?: Surface, occurrence = 0) {
      const buttons = document.querySelectorAll<HTMLButtonElement>(
        '.scene.is-active .mb-evidence-chip, .mb-callout .mb-evidence-chip, #legends .mb-evidence-chip',
      );
      const target = Array.from(buttons).filter((button) => {
        const span = bindings.get(button);
        return (
          span?.calculationId === calculationId &&
          (!surface || surface === span.surface) &&
          button.getClientRects().length &&
          getComputedStyle(button).visibility === 'visible'
        );
      })[occurrence];
      if (!target) throw Error('No visible evidence for ' + calculationId);
      popover.open(target, bindings.get(target)!);
    },
    closeEvidence: popover.close,
    dispose() {
      lifetime.abort();
      popover.dispose();
    },
  };
}
