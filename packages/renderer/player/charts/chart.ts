import { resolveViewDisplay } from '@mapbard/knowledge/display';
import type { FeatureContext, FeatureSelection, MountedFeature } from '../features.js';
import type { CompiledScene, CompiledStory } from '../types.js';
import { linkMap } from './map.js';

export function chartData(story: CompiledStory, scene: CompiledScene) {
  const display = resolveViewDisplay(story, scene);
  const scale = story.scales.find((s) => s.id === scene.observations?.scaleId);
  if (!display || scale?.kind !== 'numeric-size' || !scene.chart)
    throw Error(`Missing chart measurements in scene ${scene.id}`);
  const max = scale.domain[1];
  const series = display.series.map((item, i) => ({
    ...item,
    panelId: scene.comparison?.panels[i]?.id,
  }));
  return {
    title: display.title,
    series,
    rows: display.rows.map(({ featureId, label, marks }) => {
      const samples = marks.map(({ text, value }, i) => ({
        ...series[i]!,
        text,
        fraction: max > 0 ? value / max : 0,
      }));
      const readings = samples.map((m) => `${m.observationLabel}, ${m.text}`);
      return { featureId, label, samples, name: [label, ...readings].join('. ') };
    }),
  };
}

type Row = ReturnType<typeof chartData>['rows'][number];
type Sample = Row['samples'][number];

function mark<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string>) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  return el;
}

function span(className: string, text: string) {
  const el = document.createElement('span');
  el.className = className;
  el.textContent = text;
  return el;
}

function identify(el: HTMLElement | SVGElement, sample: Sample) {
  el.dataset.layerId = sample.runtimeLayerId;
  el.dataset.sourceId = sample.sourceId;
  if (sample.panelId) el.dataset.panelId = sample.panelId;
}

function reading(sample: Sample, bar: boolean) {
  const el = span('mb-chart-reading', '');
  identify(el, sample);
  el.append(span('mb-chart-period', sample.observationLabel));
  if (bar) {
    const svg = mark('svg', { 'aria-hidden': 'true' });
    svg.append(mark('rect', { width: `${sample.fraction * 100}%`, height: '100%' }));
    el.append(svg);
  }
  el.append(span('mb-chart-value', sample.text));
  return el;
}

// Each feature has its own trace and HTML values. Close y positions on
// neighbouring traces cannot obscure either endpoint's label.
function trace(samples: Sample[]) {
  const svg = mark('svg', { 'aria-hidden': 'true', class: 'mb-chart-trace' });
  const points = samples.map(({ fraction }, index) => ({
    x: `${(100 * index) / (samples.length - 1)}%`,
    y: `${100 * (1 - fraction)}%`,
  }));
  for (const [i, { x, y }] of points.entries()) {
    const previous = points[i - 1];
    if (previous) svg.append(mark('line', { x1: previous.x, y1: previous.y, x2: x, y2: y }));
  }
  for (const [i, { x, y }] of points.entries()) {
    const dot = mark('circle', { cx: x, cy: y, r: '3' });
    identify(dot, samples[i]!);
    svg.append(dot);
  }
  return svg;
}

function button(row: Row, bar: boolean) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'mb-chart-row';
  el.dataset.featureId = row.featureId;
  el.setAttribute('aria-label', row.name);
  el.setAttribute('aria-pressed', 'false');
  el.append(span('mb-chart-label', row.label));
  if (!bar) el.append(trace(row.samples));
  const readings = span('mb-chart-readings', '');
  if (!bar && row.samples.length === 2) readings.classList.add('mb-chart-columns');
  for (const sample of row.samples) readings.append(reading(sample, bar));
  el.append(readings);
  return el;
}

export function mountChart(context: FeatureContext): MountedFeature {
  const { story, scene, host, signal, select } = context;
  const { title, series, rows } = chartData(story, scene);
  const chart = scene.chart!;
  const figure = document.createElement('figure');
  figure.className = 'mb-chart-figure';
  figure.dataset.kind = chart.kind;
  const caption = document.createElement('figcaption');
  caption.textContent = title;
  if (chart.kind === 'sparkline') caption.append(span('mb-chart-order', chart.orderLabel));
  figure.append(caption);
  const status = span('mb-chart-status', '');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-atomic', 'true');

  let active: FeatureSelection | null = null;
  const buttons = new Map<string, HTMLButtonElement>();
  for (const row of rows) {
    const el = button(row, chart.kind === 'bar');
    const { featureId } = row;
    buttons.set(featureId, el);
    const preview = () => {
      if (!active?.pinned)
        select({ runtimeLayerId: series[0]!.runtimeLayerId, featureId, pinned: false });
    };
    const clear = () => {
      if (active?.featureId === featureId && !active.pinned) select(null);
    };
    el.addEventListener(
      'pointerenter',
      (event) => {
        if (event.pointerType !== 'touch') preview();
      },
      { signal },
    );
    el.addEventListener('pointerleave', clear, { signal });
    el.addEventListener('pointercancel', clear, { signal });
    el.addEventListener('focus', preview, { signal });
    el.addEventListener('blur', clear, { signal });
    el.addEventListener(
      'click',
      (event) => {
        const target =
          event.target instanceof Element ? event.target.closest('[data-layer-id]') : null;
        const runtimeLayerId = target?.getAttribute('data-layer-id') ?? series[0]!.runtimeLayerId;
        select({ runtimeLayerId, featureId, pinned: true });
      },
      { signal },
    );
    figure.append(el);
  }
  figure.append(status);
  for (const source of series) {
    if (source.qualification)
      figure.append(span('mb-chart-note', `${source.observationLabel} — ${source.qualification}`));
  }
  document.addEventListener(
    'keydown',
    (event) => {
      if (
        event.key === 'Escape' &&
        active &&
        !document.querySelector('dialog.mb-evidence-popover[open]')
      )
        select(null);
    },
    { signal },
  );
  host.append(figure);

  // Comparison owns clip-aware picking and the cue when it is present.
  const map = scene.comparison ? undefined : linkMap(context, buttons);
  return {
    update() {},
    resize() {
      map?.draw();
    },
    setSelection(selection) {
      active =
        selection && series.some((s) => s.runtimeLayerId === selection.runtimeLayerId)
          ? selection
          : null;
      let announcement = '';
      for (const [id, el] of buttons) {
        const selected = active?.featureId === id;
        const pinned = selected && active!.pinned;
        el.classList.toggle('is-selected', selected);
        el.setAttribute('aria-pressed', String(pinned));
        if (pinned) announcement = el.getAttribute('aria-label')!;
      }
      if (announcement !== status.textContent) status.textContent = announcement;
      map?.setSelection(active);
    },
    async whenIdle() {
      await document.fonts.ready;
    },
    dispose() {
      map?.dispose();
      figure.remove();
    },
  };
}
