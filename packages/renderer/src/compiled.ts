import { createHash } from 'node:crypto';
import {
  parseCompiled,
  PublicationInputsSchema,
  RenderCompiledOptionsSchema,
  type Compiled,
  type CompiledBundle,
  type Diagnostic,
  type PublicationInputs,
  type RenderCompiledOptions,
  type Result,
} from '@mapbard/schema';
import { FONT_FILES } from './fonts.js';

const unsafeScript = /[<>\u2028\u2029]/g;
const safeJson = (value: unknown): string =>
  JSON.stringify(value).replace(
    unsafeScript,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
// JSON keys are data. In an object literal, "__proto__" would instead set the
// prototype and silently lose an otherwise valid calculation or source ID.
function scriptPayload(value: unknown): string {
  const json = safeJson(value);
  return json.includes('"__proto__":') ? `JSON.parse(${safeJson(json)})` : json;
}
const escapeHtml = (value: string): string =>
  value.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  );

function issue(
  code: Diagnostic['code'],
  path: Diagnostic['path'],
  message: string,
  remedy: string,
  ids: Diagnostic['ids'] = {},
): Diagnostic {
  return { code, severity: 'error', artifact: 'export', path, ids, message, remedy };
}

function sha256(bytes: Uint8Array): string {
  return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function safePath(path: string): boolean {
  return (
    !path.startsWith('/') &&
    !path.includes('\\') &&
    !/^[A-Za-z]:/.test(path) &&
    path.split('/').every((part) => part !== '' && part !== '.' && part !== '..')
  );
}

const FALLBACK_STACKS = {
  serif: "Georgia, 'Times New Roman', serif",
  'sans-serif': "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
} as const;
const SHADOWS = {
  none: 'none',
  soft: '0 12px 34px rgba(0, 0, 0, 0.14)',
  strong: '0 18px 48px rgba(0, 0, 0, 0.42)',
} as const;

/** Renderer tiers the story's layers use; a story with none loads only the core. */
export function compiledTiers(compiled: Compiled): CompiledBundle['tiers'] {
  const backends = new Set(
    compiled.scenes.flatMap((scene) => scene.layers.map((layer) => layer.backend)),
  );
  return (['deck', 'three'] as const).filter((tier) => backends.has(tier));
}

/** Families the publication must ship in `fonts/`. */
export function bundledFonts(compiled: Compiled): string[] {
  const { display, body } = compiled.theme.fonts;
  return [...new Set([display, body].filter((font) => font.bundled).map((font) => font.family))];
}

/** Generated from resolved tokens; the schema already restricts colours and family names. */
export function themeCss(compiled: Compiled): string {
  const { colors, fonts, type, card } = compiled.theme;
  const faces = bundledFonts(compiled).map((family) => {
    const file = FONT_FILES[family];
    if (!file) throw new Error(`No bundled font file for ${family}`);
    return `@font-face{font-family:'${family}';src:url('${file.font[1]}') format('woff2');font-weight:100 900;font-style:normal;font-display:swap}`;
  });
  const stack = (font: Compiled['theme']['fonts']['display']) =>
    `'${font.family}', ${FALLBACK_STACKS[font.fallback]}`;
  const px = (value: number) => `${Math.round(value * 100) / 100}px`;
  const step = (power: number) => px(type.basePx * type.ratio ** power);
  const channels =
    colors.page.length < 7
      ? [1, 2, 3].map((i) => colors.page[i]!.repeat(2))
      : [1, 3, 5].map((i) => colors.page.slice(i, i + 2));
  const dark = channels.reduce((sum, hex) => sum + parseInt(hex, 16), 0) < 384;
  const vars: Record<string, string> = {
    'color-scheme': dark ? 'dark' : 'light',
    '--mb-page': colors.page,
    '--mb-ink': colors.ink,
    '--mb-muted': colors.muted,
    '--mb-accent': colors.accent,
    '--mb-card-bg': colors.card,
    '--mb-rule': colors.rule,
    '--mb-land': colors.land,
    '--mb-display': stack(fonts.display),
    '--mb-body': stack(fonts.body),
    '--mb-text-small': step(-1),
    '--mb-text-base': px(type.basePx),
    '--mb-text-h3': step(1),
    '--mb-text-h2': step(2),
    '--mb-text-h1-min': step(3),
    '--mb-text-h1-max': step(5),
    '--mb-line-height': String(type.lineHeight),
    '--mb-heading-weight': String(type.headingWeight),
    '--mb-card-radius': px(card.radius),
    '--mb-card-blur': px(card.blur),
    '--mb-card-shadow': SHADOWS[card.shadow],
    '--mb-card-rule-left': card.rule === 'left' ? '4px' : '1px',
    '--mb-card-rule-top': card.rule === 'top' ? '4px' : '1px',
    '--mb-card-rule-left-color': card.rule === 'left' ? colors.accent : colors.rule,
    '--mb-card-rule-top-color': card.rule === 'top' ? colors.accent : colors.rule,
  };
  const declarations = (entries: Record<string, string>) =>
    Object.entries(entries)
      .map(([name, value]) => `${name}:${value}`)
      .join(';');
  // Layout numbers come from the same compiled frames the player uses for camera padding.
  const frame = (value: Compiled['layout']['desktop']) => ({
    '--mb-card-width': px(value.cardWidth),
    '--mb-gutter': px(value.gutter),
    '--mb-reserve': `${value.reserve.size}${value.reserve.unit}`,
  });
  const { layout } = compiled;
  return [
    `/* Generated by MapBard from the ${compiled.theme.preset} theme and ${layout.template} layout. */`,
    ...faces,
    `:root{${declarations({ ...vars, ...frame(layout.desktop) })}}`,
    `@media (max-width: ${layout.phoneMaxWidth}px){:root{${declarations(frame(layout.phone))}}}`,
    '',
  ].join('\n');
}

/** Generate the page and its optional asset manifest together, in registration order. */
export function compiledPage(compiled: Compiled, options: RenderCompiledOptions = {}) {
  const tiers = compiledTiers(compiled);
  const features: NonNullable<CompiledBundle['features']> = [];
  if (compiled.scenes.some((scene) => scene.comparison)) features.push('compare');
  if (compiled.scenes.some((scene) => scene.chart)) features.push('charts');
  if (Object.keys(compiled.evidenceCatalog ?? {}).length) features.push('evidence');
  const styles = features
    .map((name) => '<link rel="stylesheet" href="vendor/style-' + name + '.css">')
    .join('');
  const compareHost = features.includes('compare') ? '<div id="mb-compare"></div>' : '';
  const scenes = compiled.scenes
    .map(
      (scene) =>
        // A scene is `scrollLength` + 1 viewports tall: its card rests for `scrollLength`, then transits.
        `<section class="scene" data-scene-id="${escapeHtml(scene.id)}" style="--mb-scroll-length: ${scene.motion.scrollLength}"><div class="scene-sticky"><div class="scene-card"><h2>${escapeHtml(scene.title)}</h2><div class="scene-narration">${scene.narration
          .split(/\n\s*\n/)
          .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
          .join(
            '',
          )}</div>${scene.chart ? `<div class="mb-chart" data-chart-scene="${escapeHtml(scene.id)}"></div>` : ''}</div></div></section>`,
    )
    .join('\n');
  const credits = compiled.resources
    .filter((resource) => resource.credit || resource.qualification)
    .map(
      (resource) =>
        `<li>${escapeHtml(resource.name ?? resource.id)}: ${escapeHtml(resource.credit ?? '')}${resource.qualification ? ` — ${escapeHtml(resource.qualification)}` : ''}</li>`,
    )
    .join('');
  const modelCredits = (compiled.models ?? [])
    .map(({ id, attribution }) => {
      const { url, label, creator, license, qualification, accessedAt } = attribution;
      const details = [creator, license, qualification, accessedAt]
        .filter(Boolean)
        .map((s) => escapeHtml(s!))
        .join(' — ');
      const safeUrl = /^https?:\/\//i.test(url) ? url : '';
      const linked = safeUrl
        ? '<a href="' +
          escapeHtml(safeUrl) +
          '" target="_blank" rel="noopener noreferrer">' +
          escapeHtml(label) +
          '</a>'
        : escapeHtml(label);
      return '<li>' + escapeHtml(id) + ': ' + linked + ' — ' + details + '</li>';
    })
    .join('');
  const modelScript = compiled.models ? '<script src="compiled-models.js"></script>' : '';
  // Tier scripts register with the player, so they load after it and before the app starts.
  const tierScripts = [...tiers, ...features]
    .map((tier) => `<script src="vendor/tier-${tier}.js"></script>`)
    .join('');
  const html = `<!doctype html>
<html lang="en" data-mb-theme="${compiled.theme.preset}" data-mb-layout="${compiled.layout.template}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(compiled.title)}</title><link rel="stylesheet" href="vendor/maplibre-gl.css"><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="theme.css">${styles}</head>
<body><div id="map" aria-label="Story map"></div>${compareHost}<div id="mb-rail" class="mb-rail"><aside id="legends" class="mb-legend-host" hidden></aside><aside id="controls" class="mb-controls" hidden></aside><aside id="media" class="mb-compiled-media"></aside></div><button id="mb-motion-toggle" class="mb-motion-toggle" type="button" aria-pressed="false" hidden>Pause animation</button>
<main id="story"><header class="mb-intro"><div class="mb-intro-panel"><h1>${escapeHtml(compiled.title)}</h1><p>${escapeHtml(compiled.intent)}</p><p class="mb-scroll-hint">Scroll to explore the story</p></div></header>
${scenes}<footer class="mb-outro"><div class="mb-intro-panel">${options.blindEvaluation === true ? '' : '<p>Made with MapBard.</p>'}${credits || modelCredits ? `<h2>Sources and qualifications</h2><ul>${credits}${modelCredits}</ul>` : ''}</div></footer></main>
<script src="vendor/maplibre-gl.js"></script><script src="vendor/maplibre-gl-worker.js"></script><script src="compiled-data.js"></script>${modelScript}<script src="player.js"></script>${tierScripts}<script src="compiled-app.js"></script></body></html>\n`;
  return { html, tiers, ...(features.length ? { features } : {}) };
}

// Evidence decorates the existing scene view and callout adapter only for bound stories.
const app = (evidence: boolean) => `(() => {
  'use strict';
  const payload = window.MAPBARD_COMPILED;
  const api = window.MapBardCompiledPlayer;
  const scenes = [...document.querySelectorAll('[data-scene-id]')];
  const root = document.documentElement;
  root.dataset.mbState = 'loading';
  const showError = (error) => {
    if(root.dataset.mbState === 'error') return;
    root.dataset.mbState = 'error';
    const panel = document.createElement('p');
    panel.setAttribute('role', 'alert');
    panel.textContent = 'Story playback failed: ' + String(error);
    panel.className = 'mb-playback-error';
    document.body.prepend(panel);
  };
  try {
    if (!payload || !api || !window.maplibregl || !window.MAPBARD_MAPLIBRE_WORKER || !scenes.length) throw new Error('Required player or story data is missing');
    api.checkFeatureScripts(payload.story);${
      evidence
        ? `
    if (!api.createEvidence) throw Error('Missing vendor/tier-evidence.js. Rebuild this story.');`
        : ''
    }
    const first = payload.story.scenes[0];
    const base = payload.story.basemap;
    const styles = typeof base === 'object' && base.provider !== 'none' ? base.styles : [];
    let styleIndex = 0;
    let ready = false;
    let switching = false;
    let cleanup;
    let attribution;
    let onSourceData;
    let timer;
    const notice = (message) => {
      let panel = document.querySelector('#mb-basemap-notice');
      if (!panel) { panel = document.createElement('p'); panel.id = 'mb-basemap-notice'; panel.setAttribute('role', 'status'); document.querySelector('#mb-rail').prepend(panel); }
      panel.textContent = message;
    };
    // Without an online style the map shows the theme's land colour, not a blank canvas.
    const emptyStyle = { version: 8, sources: {}, layers: [{ id: 'mb-background', type: 'background', paint: { 'background-color': payload.story.theme.colors.land } }] };
    // From file:// a worker script URL is blocked and so is a module worker from a Blob; a classic
    // worker from a Blob is not. MapLibre starts a classic worker when the URL ends in .cjs.
    maplibregl.setWorkerUrl(URL.createObjectURL(new Blob([window.MAPBARD_MAPLIBRE_WORKER], { type: 'text/javascript' })) + '#.cjs');
    const map = new maplibregl.Map({
      container: 'map', style: styles[0] ? styles[0].url : emptyStyle,
      center: first.camera.center, zoom: first.camera.zoom, attributionControl: false, maxPitch: 85,
    });
    map.scrollZoom.disable();
    // Map furniture follows the live camera: an auto scale bar, and a north arrow while rotated.
    const scales = ['metric', 'imperial'].map((unit) => {
      const control = new maplibregl.ScaleControl({ unit, maxWidth: 110 });
      map.addControl(control, 'bottom-left');
      return { control, unit };
    });
    if (base.terrain) {
      // A move can precede the terrain depth buffer for the new camera.
      // Refresh the centre-line unprojection once that frame has drawn.
      let pendingScale = true;
      map.on('moveend', () => { pendingScale = true; });
      map.on('sourcedata', (event) => { if (event.sourceId === 'mb-terrain') pendingScale = true; });
      map.on('render', () => {
        if (!pendingScale || !map.getTerrain()) return;
        pendingScale = false;
        for (const { control, unit } of scales) control.setUnit(unit);
      });
    }
    // Provider credits can wrap or expand after the style has loaded.
    const creditHeight = new ResizeObserver(([entry]) => {
      root.style.setProperty('--mb-credit-height', entry.contentRect.height + 'px');
    });
    creditHeight.observe(document.querySelector('#map .maplibregl-ctrl-bottom-right'));
    const north = document.createElement('div');
    north.className = 'maplibregl-ctrl mb-north';
    north.hidden = true;
    map.addControl({ onAdd: () => north, onRemove: () => north.remove() }, 'bottom-left');
    const failStyle = () => {
      if (switching || styleIndex >= styles.length) return;
      switching = true;
      clearTimeout(timer);
      if (cleanup) { cleanup(); cleanup = undefined; }
      root.dataset.mbState = 'loading';
      if (attribution) { map.removeControl(attribution); attribution = undefined; }
      if (onSourceData) { map.off('sourcedata', onSourceData); onSourceData = undefined; }
      ready = false;
      styleIndex++;
      if (styles[styleIndex]) { map.setStyle(styles[styleIndex].url); timer = setTimeout(failStyle, 12000); }
      else { notice('Online basemap unavailable; showing local story layers.'); map.setStyle(emptyStyle); }
      // The next style may fail too: its error must move on down the fallback chain.
      switching = false;
    };
    if (styles.length) timer = setTimeout(failStyle, 12000);
    map.on('style.load', () => {
      try {
        clearTimeout(timer);
        ready = true;
        const chosen = styles[styleIndex];
        // The provider is credited once: by the style's own sources, else by this line. Sources
        // that load their attribution from TileJSON only have it later, so it is redone then.
        let shownCredit;
        const showCredit = () => {
          const own = Object.keys(map.getStyle().sources || {}).map((id) => (map.getSource(id) || {}).attribution || '');
          const text = chosen ? api.providerCredit(chosen.attribution, own) : '';
          if (attribution && text === shownCredit) return;
          shownCredit = text;
          if (attribution) map.removeControl(attribution);
          const credit = document.createElement('span');
          credit.textContent = text;
          attribution = new maplibregl.AttributionControl(text ? { customAttribution: credit.innerHTML } : {});
          map.addControl(attribution);
        };
        showCredit();
        if (onSourceData) map.off('sourcedata', onSourceData);
        onSourceData = (event) => { if (event.sourceDataType === 'metadata') showCredit(); };
        map.on('sourcedata', onSourceData);
        // Labels, theme tint, terrain, hillshade, sky and projection; online parts only with a provider style.
        api.styleBasemap(map, base, Boolean(chosen));
        // Keep the camera target clear of the layout's card and the rail of panels.
        const rail = document.querySelector('#mb-rail');
        // Attribution and scale bars only: the north arrow and pause button come and go mid-flight.
        const bottomControls = () => {
          const boxes = [...document.querySelectorAll('#map .maplibregl-ctrl-attrib, #map .maplibregl-ctrl-scale')]
            .map((element) => element.getBoundingClientRect())
            .filter((box) => box.width > 0 && box.height > 0);
          if (!boxes.length) return undefined;
          return {
            left: Math.min(...boxes.map((box) => box.left)), top: Math.min(...boxes.map((box) => box.top)),
            right: Math.max(...boxes.map((box) => box.right)), bottom: Math.max(...boxes.map((box) => box.bottom)),
          };
        };
        const frame = () => {
          const viewport = { width: innerWidth, height: innerHeight };
          const padding = api.cameraPadding(payload.story.layout, viewport, rail.getBoundingClientRect(), bottomControls(), Boolean(root.dataset.mbLinked));
          return { padding, zoomOffset: api.zoomOffset(payload.story.layout, viewport, padding) };
        };
        // Callout labels keep clear of the card area, the rail and the map controls.
        const obstacles = () => [
          api.reservedArea(payload.story.layout, { width: innerWidth, height: innerHeight }),
          ...[rail, ...document.querySelectorAll('#map .maplibregl-ctrl, #mb-motion-toggle')]
            .map((element) => element.getBoundingClientRect())
            .filter((box) => box.width > 0 && box.height > 0),
        ];
        const adapter = api.createMapLibreAdapter(payload.story, payload.data, map, maplibregl, { frame, obstacles, models:window.MAPBARD_MODELS, onError:showError });
        const view = api.createDomView({ scenes, media: document.querySelector('#media'), controls: document.querySelector('#controls'), legends: document.querySelector('#legends') });
        // Looping motion always gets a visible pause control (WCAG 2.2.2).
        const toggle = document.querySelector('#mb-motion-toggle');
        const onMotionChange = (status) => {
          toggle.hidden = !status.loop;
          toggle.setAttribute('aria-pressed', String(status.paused));
          toggle.textContent = status.paused ? 'Play animation' : 'Pause animation';
        };
        const chartHost = scene => scenes.find(el => el.dataset.sceneId === scene.id)?.querySelector('.mb-chart');
        const features = {
          map, data: payload.data, onError: showError,
          host: (scene, name) => name === 'compare' ? document.querySelector('#mb-compare') : chartHost(scene),
          layout: scene => {
            const { left, top, right, bottom } = frame().padding;
            const area = { x: left, y: top, width: innerWidth - left - right, height: innerHeight - top - bottom };
            const chart = chartHost(scene)?.getBoundingClientRect();
            return { map: area, panels: api.panelRects(scene, area, innerWidth <= payload.story.layout.phoneMaxWidth), chart };
          },
        };
        ${
          evidence
            ? `const reader = api.createEvidence(payload.story, scenes, adapter, view);
        `
            : ''
        }const player = api.createPlayer(payload.story, ${evidence ? 'reader.adapter, reader.view' : 'adapter, view'}, { reducedMotion: () => matchMedia('(prefers-reduced-motion: reduce)').matches, onMotionChange, features });
        const onToggle = () => player.setPaused(!player.isPaused());
        toggle.addEventListener('click', onToggle);
        player.enter(first.id);
        const tracker = api.trackScenes({
          update: (...args) => {
            try { player.update(...args); }
            catch (error) { showError(error); }
          },
        }, scenes, payload.story.scenes);
        const stopNorth = api.createNorthArrow(north, adapter);
        // Readiness hook for visual QA and the workbench; reading it never changes playback.
        const linked = payload.story.scenes.some(s => s.comparison || s.chart || s.chapter) || payload.story.layout.template === 'split';
        const idle = async () => {
          if (linked) {
            await document.fonts.ready;
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          }
          await api.whenMapIdle(map);
          await adapter.whenDrawn();
          await player.whenIdle();
          if (root.dataset.mbState === 'error') throw Error('Story playback failed');
        };
        const story = {
          sceneIds: payload.story.scenes.map((scene) => scene.id),
          activeSceneId: () => player.activeSceneId(),
          progress: () => player.progress(),
          paused: () => player.isPaused(),
          chapterId: tracker.chapterId,
          panels: () => tracker.chapterId() ? [] : player.panels(),
          selection: () => tracker.chapterId() ? null : player.selection(),
          // Shown point symbols as viewport circles, so QA can check symbols without a callout.
          symbols: () => {
            if (tracker.chapterId()) return [];
            const marks = player.panelSymbols();
            if (marks) return marks;
            const box = map.getContainer().getBoundingClientRect();
            return adapter.drawnSymbols().map((symbol) => ({ ...symbol, x: symbol.x + box.left, y: symbol.y + box.top }));
          },
          // Idle also waits for each renderer tier's first drawn frame.
          whenIdle: idle,
        };
        // Capture pages opt in before load; only they may hold a scene at a chosen progress.
        if (window.MAPBARD_CAPTURE === true) {
          ${
            evidence
              ? `story.openEvidence = reader.openEvidence;
          story.closeEvidence = reader.closeEvidence;
          `
              : ''
          }story.seek = (id, p = 0) => {${
            evidence
              ? `
            reader.closeEvidence();`
              : ''
          }
            const sceneId = tracker.pin(id, p);
            player.seek(sceneId, tracker.chapterId() ? 0 : p);
            adapter.invalidate();
          };
          story.setFraction = player.setFraction;
          story.select = player.select;
          story.release = () => tracker.release();
        }
        window.MapBardStory = Object.freeze(story);
        const refit = () => { adapter.refit(); player.resize(); };
        const stopLayout = linked ? api.observeLayout(scenes, refit) : undefined;
        addEventListener('resize', refit);
        // The title and credits panels own the screen: hide the rail while either crosses its middle.
        const framing = new Set();
        const bookends = new IntersectionObserver((entries) => {
          for (const entry of entries) entry.isIntersecting ? framing.add(entry.target) : framing.delete(entry.target);
          root.toggleAttribute('data-mb-bookend', framing.size > 0);
        }, { rootMargin: '-50% 0px -50% 0px' });
        document.querySelectorAll('.mb-intro, .mb-outro').forEach((element) => bookends.observe(element));
        cleanup = () => { stopLayout?.(); tracker.dispose(); stopNorth(); toggle.removeEventListener('click', onToggle); toggle.hidden = true; bookends.disconnect(); removeEventListener('resize', refit); player.dispose(); ${evidence ? 'reader.dispose(); ' : ''}adapter.dispose(); delete window.MapBardStory; };
        switching = false;
        const current = cleanup;
        const markReady = () => {
          if (cleanup === current && root.dataset.mbState !== 'error') root.dataset.mbState = 'ready';
        };
        if (linked) idle().then(markReady, error => { if (cleanup === current) showError(error); });
        else markReady();
      } catch (error) { showError(error); map.remove(); }
    });
    // Only a style that fails to load moves down the fallback chain. A tile that fails once the
    // style is up (a terrain or vector tile) leaves a gap, not a reason to switch providers.
    map.on('error', (event) => { if (!ready && styles.length && styleIndex < styles.length) failStyle(); else if (ready && !event.tile) console.error(event.error || 'Map error'); });
    addEventListener('pagehide', () => { clearTimeout(timer); if (cleanup) cleanup(); map.remove(); }, { once: true });
  } catch (error) { showError(error); }
})();\n`;

type Layer = Compiled['scenes'][number]['layers'][number];

function matches(properties: Record<string, unknown>, filter: Layer['filter']) {
  if (!filter) return true;
  const { attribute, op, value } = filter;
  const raw = properties[attribute];
  if (!Object.hasOwn(properties, attribute) || typeof raw !== typeof value) return false;
  const actual = raw as typeof value;
  switch (op) {
    case '==':
      return actual === value;
    case '!=':
      return actual !== value;
    case '<':
      return actual < value;
    case '>':
      return actual > value;
    case '<=':
      return actual <= value;
    case '>=':
      return actual >= value;
  }
}

// IDs may select a subset, but never an absent, repeated or out-of-order feature.
// The declared key is authoritative, even for names inherited by ordinary objects.
function validModelFeatures(features: unknown[], layer: Layer): boolean {
  const { featureIds, featureIdProperty, parts } = layer.model!;
  const wanted = new Set(featureIds);
  const seen = new Set<string>();
  let index = 0;
  for (const entry of features) {
    if (
      !entry ||
      typeof entry !== 'object' ||
      !('type' in entry) ||
      entry.type !== 'Feature' ||
      !('properties' in entry) ||
      !entry.properties ||
      typeof entry.properties !== 'object' ||
      Array.isArray(entry.properties)
    )
      return false;
    const props = entry.properties as Record<string, unknown>;
    const raw =
      featureIdProperty === undefined
        ? 'id' in entry
          ? entry.id
          : undefined
        : Object.hasOwn(props, featureIdProperty)
          ? props[featureIdProperty]
          : undefined;
    if (typeof raw !== 'string' && !Number.isSafeInteger(raw)) return false;
    const id = String(raw);
    if (seen.has(id)) return false;
    seen.add(id);
    if (!wanted.has(id)) continue;
    if (featureIds[index++] !== id || !matches(props, layer.filter)) return false;
    const point = 'geometry' in entry ? entry.geometry : undefined;
    if (
      !point ||
      typeof point !== 'object' ||
      !('type' in point) ||
      point.type !== 'Point' ||
      !('coordinates' in point) ||
      !Array.isArray(point.coordinates) ||
      point.coordinates.length < 2 ||
      !point.coordinates.every(Number.isFinite)
    )
      return false;
    for (const { attribute } of parts) {
      const value = props[attribute];
      if (
        !Object.hasOwn(props, attribute) ||
        typeof value !== 'number' ||
        !Number.isFinite(value) ||
        value <= 0
      )
        return false;
    }
  }
  return index === wanted.size;
}

/** Pure publication generation. The caller supplies a fresh input snapshot and exact data bytes. */
export function renderCompiled(
  compiled: Compiled,
  publication: PublicationInputs,
  options: RenderCompiledOptions = {},
): Result<CompiledBundle> {
  const parsed = parseCompiled(compiled);
  if (!parsed.ok) return parsed;
  if (
    !PublicationInputsSchema.safeParse(publication).success ||
    !RenderCompiledOptionsSchema.safeParse(options).success
  ) {
    return {
      ok: false,
      diagnostics: [
        issue(
          'VALUE_INVALID',
          [],
          'Publication inputs do not match the compiled contract.',
          'Recompile and provide validated publication inputs.',
        ),
      ],
    };
  }
  const diagnostics: Diagnostic[] = [];
  if (JSON.stringify(publication.currentInput) !== JSON.stringify(compiled.input))
    diagnostics.push(
      issue(
        'INPUT_STALE',
        ['currentInput'],
        'Authored project input differs from this compilation.',
        'Reload and recompile the current project.',
      ),
    );
  const expected = new Map(compiled.input.resources.map((item) => [item.id, item.sha256]));
  const dataResources = compiled.resources.filter((item) => item.kind === 'data');
  const data = new Map<string, unknown>();
  if (
    publication.dataBytes.length !== dataResources.length ||
    new Set(publication.dataBytes.map((item) => item.id)).size !== publication.dataBytes.length
  )
    diagnostics.push(
      issue(
        'INPUT_STALE',
        ['dataBytes'],
        'Data byte membership differs from compiled resources.',
        'Reload and recompile the current data.',
      ),
    );
  for (const resource of dataResources) {
    const item = publication.dataBytes.find((entry) => entry.id === resource.id);
    if (!item || sha256(item.bytes) !== expected.get(resource.id)) {
      diagnostics.push(
        issue(
          'INPUT_STALE',
          ['dataBytes'],
          'Data bytes differ from the compilation.',
          'Reload and recompile this source.',
          { sourceId: resource.id },
        ),
      );
      continue;
    }
    try {
      const value: unknown = JSON.parse(
        new TextDecoder('utf-8', { fatal: true }).decode(item.bytes),
      );
      if (
        !value ||
        typeof value !== 'object' ||
        !('type' in value) ||
        value.type !== 'FeatureCollection' ||
        !('features' in value) ||
        !Array.isArray(value.features)
      )
        throw new Error('Not GeoJSON');
      data.set(resource.id, value);
    } catch {
      diagnostics.push(
        issue(
          'VALUE_INVALID',
          ['dataBytes'],
          'Compiled source is not a GeoJSON FeatureCollection.',
          'Supply valid GeoJSON bytes and recompile.',
          { sourceId: resource.id },
        ),
      );
    }
  }
  // Derived sources ship beside the resources; each must come from the bytes compiled here.
  for (const source of compiled.derived) {
    if (source.inputs.some((input) => expected.get(input.sourceId) !== input.sha256))
      diagnostics.push(
        issue(
          'INPUT_STALE',
          ['derived'],
          'A derived source was computed from other data than this compilation.',
          'Recompile the project.',
          { sourceId: source.id },
        ),
      );
    else data.set(source.id, source.data);
  }
  compiled.models?.forEach(({ id, attribution }, index) => {
    if (attribution.license !== 'CC0-1.0')
      diagnostics.push(
        issue(
          'CAPABILITY_UNSUPPORTED',
          ['models', index, 'attribution', 'license'],
          'Model licence is not approved for publication.',
          'Use a verified CC0-1.0 model.',
          { assetId: id },
        ),
      );
  });
  const table = new Map(compiled.models?.map((row) => [row.id, row]));
  const buffers = new Map<string, Uint8Array>();
  function stale(assetId: string) {
    diagnostics.push(
      issue(
        'INPUT_STALE',
        ['modelBytes'],
        'Model byte membership or digest differs from the compilation.',
        'Reload the model and supply each referenced model exactly once.',
        { assetId },
      ),
    );
  }
  for (const { id, bytes } of publication.modelBytes ?? []) {
    const row = table.get(id);
    if (
      !row ||
      buffers.has(id) ||
      row.profile.bytes !== bytes.byteLength ||
      row.sha256 !== sha256(bytes)
    )
      stale(id);
    buffers.set(id, bytes);
  }
  for (const { id, sha256: digest } of table.values()) {
    if (
      !buffers.has(id) ||
      !publication.currentInput.resources.some((row) => row.id === id && row.sha256 === digest)
    )
      stale(id);
  }
  compiled.scenes.forEach((scene, i) =>
    scene.layers.forEach((layer, j) => {
      if (!layer.model) return;
      const source = data.get(layer.sourceId) as { features: unknown[] } | undefined;
      if (source && !validModelFeatures(source.features, layer)) {
        diagnostics.push(
          issue(
            'VALUE_INVALID',
            ['scenes', i, 'layers', j, 'model', 'featureIds'],
            'Model feature IDs are not eligible points in source order.',
            'Check the source ID field, point geometry, layer filter and metre attributes, then recompile.',
            {
              sceneId: scene.id,
              layerId: layer.authoredLayerId,
              assetId: layer.model.assetId,
              sourceId: layer.sourceId,
            },
          ),
        );
      }
    }),
  );
  const localMedia = compiled.resources.filter((item) => item.kind !== 'data' && item.bundlePath);
  if (
    publication.assets.length !== localMedia.length ||
    new Set(publication.assets.map((item) => item.id)).size !== publication.assets.length
  )
    diagnostics.push(
      issue(
        'RESOURCE_MISSING',
        ['assets'],
        'Local asset membership differs from compiled resources.',
        'Reload the project assets.',
      ),
    );
  for (const resource of compiled.resources) {
    const path = resource.bundlePath;
    if (path && !safePath(path))
      diagnostics.push(
        issue(
          'ASSET_PATH_INVALID',
          ['resources'],
          'Compiled bundle path is unsafe.',
          'Use a project-relative path without traversal.',
          { assetId: resource.id },
        ),
      );
    if (resource.kind !== 'data' && Boolean(path) === Boolean(resource.remoteUrl))
      diagnostics.push(
        issue(
          'VALUE_INVALID',
          ['resources'],
          'Media must have exactly one local or remote location.',
          'Recompile this media resource.',
          { assetId: resource.id },
        ),
      );
    if (
      resource.posterId &&
      !compiled.resources.some((item) => item.id === resource.posterId && item.kind === 'image')
    )
      diagnostics.push(
        issue(
          'REFERENCE_MISSING',
          ['resources'],
          'Video poster does not refer to an image resource.',
          'Register the poster image and recompile.',
          { assetId: resource.id },
        ),
      );
  }
  for (const resource of localMedia) {
    const asset = publication.assets.find((item) => item.id === resource.id);
    if (
      !asset ||
      asset.bundlePath !== resource.bundlePath ||
      asset.sha256 !== expected.get(resource.id)
    )
      diagnostics.push(
        issue(
          'INPUT_STALE',
          ['assets'],
          'Local media declaration differs from the compilation.',
          'Reload and recompile this asset.',
          { assetId: resource.id },
        ),
      );
  }
  const basemapNetwork =
    typeof compiled.basemap === 'object' && compiled.basemap.provider !== 'none'
      ? [
          ...compiled.basemap.styles.map((style) => style.url),
          ...(compiled.basemap.terrain ? [compiled.basemap.terrain.tiles] : []),
        ]
      : [];
  const expectedNetwork = [
    ...new Set([
      ...compiled.resources.flatMap((resource) => (resource.remoteUrl ? [resource.remoteUrl] : [])),
      ...basemapNetwork,
    ]),
  ].sort();
  if (
    JSON.stringify(expectedNetwork) !== JSON.stringify(compiled.requiredNetwork) ||
    expectedNetwork.some((url) => !/^https?:\/\//i.test(url))
  )
    diagnostics.push(
      issue(
        'VALUE_INVALID',
        ['requiredNetwork'],
        'Remote dependencies are not declared consistently.',
        'Recompile with explicit HTTP(S) media dependencies.',
      ),
    );
  if (diagnostics.length) return { ok: false, diagnostics };
  const payload = Object.fromEntries(data);
  const models = compiled.models?.map(({ id, sha256 }) => ({
    id,
    sha256,
    base64: Buffer.from(buffers.get(id)!).toString('base64'),
  }));
  const { html, ...scripts } = compiledPage(compiled, options);
  const files = {
    ...(models
      ? { 'compiled-models.js': 'window.MAPBARD_MODELS = ' + safeJson(models) + ';\n' }
      : {}),
    'index.html': html,
    'compiled-data.js': `window.MAPBARD_COMPILED = ${scriptPayload({ story: compiled, data: payload })};\n`,
    'compiled-app.js': app(scripts.features?.includes('evidence') ?? false),
    'theme.css': themeCss(compiled),
  };
  return {
    ok: true,
    value: {
      files,
      ...(models ? { modelIds: models.map((m) => m.id) } : {}),
      mediaCopies: publication.assets,
      fonts: bundledFonts(compiled),
      ...scripts,
      input: compiled.input,
      diagnostics: [],
      requiredNetwork: compiled.requiredNetwork,
    },
    diagnostics: [],
  };
}
