// Static critic rules: pure functions over the compiled spec and the project's features.
// Each finding is a warning with a code, path, IDs and remedy; occlusion needs projected
// coordinates and stays in visual QA.
import type { Compiled, Diagnostic, ResolvedScale } from '@mapbard/schema';
import { contrastRatio } from './color.js';
import { formatUnit, resolveViewDisplay } from './display.js';

export type CriticFeature = { id: string; properties: Record<string, unknown> };
export type CriticInput = {
  compiled: Compiled;
  /** Features of every data resource, by resource ID, with resolved feature IDs. */
  features: Record<string, readonly CriticFeature[]>;
};

/** Graphical objects need 3:1 against what surrounds them (WCAG 2.2, 1.4.11). */
export const MIN_MARK_CONTRAST = 3;

type Scene = Compiled['scenes'][number];
type Layer = Scene['layers'][number];
type NumericColor = Extract<ResolvedScale, { kind: 'numeric-color' }>;

function warning(
  code: Diagnostic['code'],
  artifact: Diagnostic['artifact'],
  path: Diagnostic['path'],
  message: string,
  remedy: string,
  ids: Diagnostic['ids'] = {},
): Diagnostic {
  return { code, severity: 'warning', artifact, path, ids, message, remedy };
}

/** Reader-facing text with a source path, or its compiled path for derived labels. */
function readerText(compiled: Compiled) {
  const texts: { path: Diagnostic['path']; text: string; ids: Diagnostic['ids'] }[] = [];
  const sources = new Set<string>();
  compiled.scenes.forEach((scene, index) => {
    const ids = { sceneId: scene.id };
    texts.push({ path: ['scenes', index, 'title'], text: scene.title, ids });
    texts.push({ path: ['scenes', index, 'narration'], text: scene.narration, ids });
    if (scene.chapter)
      texts.push({ path: ['scenes', index, 'chapter', 'title'], text: scene.chapter.title, ids });
    scene.observations?.series.forEach(({ sourceId, observationLabel }, i) => {
      sources.add(sourceId);
      texts.push({
        path: ['scenes', index, 'observations', 'series', i, 'observationLabel'],
        text: observationLabel,
        ids: { ...ids, sourceId },
      });
    });
    scene.chart?.rows.forEach(({ featureId, label }, i) =>
      texts.push({
        path: ['scenes', index, 'chart', 'rows', i, 'label'],
        text: label,
        ids: { ...ids, featureId },
      }),
    );
    if (scene.chart?.kind === 'sparkline')
      texts.push({
        path: ['scenes', index, 'chart', 'orderLabel'],
        text: scene.chart.orderLabel,
        ids,
      });
    scene.annotations.forEach((annotation, item) =>
      texts.push({
        path: ['scenes', index, 'annotations', item, 'text'],
        text: annotation.text,
        ids,
      }),
    );
    scene.controls.forEach((control, item) =>
      texts.push({ path: ['scenes', index, 'controls', item, 'label'], text: control.label, ids }),
    );
  });
  for (const scale of compiled.scales) {
    const ids = { scaleId: scale.id };
    texts.push({ path: ['scales', scale.id, 'title'], text: scale.title, ids });
    if (scale.kind === 'category-color')
      scale.categories.forEach((category, item) =>
        texts.push({ path: ['scales', scale.id, 'categories', item], text: category.label, ids }),
      );
  }
  for (const resource of compiled.resources) {
    const ids = resource.kind === 'data' ? { sourceId: resource.id } : { assetId: resource.id };
    if (resource.kind === 'data' && sources.has(resource.id) && resource.qualification)
      texts.push({
        path: ['resources', resource.id, 'qualification'],
        text: resource.qualification,
        ids,
      });
    for (const field of ['name', 'caption', 'credit'] as const) {
      const text = resource[field];
      if (text) texts.push({ path: ['resources', resource.id, field], text, ids });
    }
  }
  return texts;
}

function textArtifact(path: Diagnostic['path']): Diagnostic['artifact'] {
  if (path[0] === 'resources') return 'project';
  if (path[2] === 'observations' || (path[2] === 'chart' && path[3] === 'rows')) return 'compiled';
  return 'narrative';
}

const SNAKE_CASE = /\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/;
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Raw identifiers: snake_case tokens, or project IDs with separators, in reader text. */
export function rawIdentifierRule(compiled: Compiled): Diagnostic[] {
  const known = new Set<string>();
  for (const scene of compiled.scenes) {
    known.add(scene.id);
    for (const layer of scene.layers) {
      known.add(layer.authoredLayerId);
      known.add(layer.sourceId);
      if (layer.attribute) known.add(layer.attribute);
    }
  }
  for (const resource of compiled.resources) known.add(resource.id);
  for (const scale of compiled.scales) known.add(scale.id);
  const ids = [...known].filter((id) => /[-_:]/.test(id)).sort((a, b) => b.length - a.length);
  const pattern = ids.length
    ? new RegExp(`(?<![\\w-])(?:${ids.map(escapeRegExp).join('|')})(?![\\w-])`)
    : undefined;
  const findings: Diagnostic[] = [];
  for (const { path, text, ids: owner } of readerText(compiled)) {
    const token = pattern?.exec(text)?.[0] ?? SNAKE_CASE.exec(text)?.[0];
    if (token)
      findings.push(
        warning(
          'TEXT_RAW_IDENTIFIER',
          textArtifact(path),
          path,
          `Reader-facing text shows the internal identifier "${token}".`,
          'Write it as words, or give the resource, attribute or scale a label or name.',
          owner,
        ),
      );
  }
  return findings;
}

/** Caret exponents are for data declarations; readers should see ft³/s, not ft^3/s. */
export function caretUnitRule(compiled: Compiled): Diagnostic[] {
  const findings: Diagnostic[] = [];
  for (const { path, text, ids } of readerText(compiled)) {
    const match = /\S*\^[+-]?\d+\S*/.exec(text);
    if (match)
      findings.push(
        warning(
          'TEXT_UNIT_UNFORMATTED',
          textArtifact(path),
          path,
          `Reader-facing text has an unformatted unit "${match[0]}".`,
          `Write "${formatUnit(match[0])}" instead.`,
          ids,
        ),
      );
  }
  return findings;
}

function classOf(scale: NumericColor, value: number): number {
  let index = 0;
  for (let edge = 1; edge < scale.colors.length; edge++)
    if (value >= scale.edges[edge]!) index = edge;
  return index;
}

function passes(layer: Layer, feature: CriticFeature): boolean {
  const filter = layer.filter;
  if (!filter) return true;
  const value = feature.properties[filter.attribute];
  if (typeof value !== typeof filter.value) return false;
  switch (filter.op) {
    case '==':
      return value === filter.value;
    case '!=':
      return value !== filter.value;
    case '<':
      return (value as number) < (filter.value as number);
    case '<=':
      return (value as number) <= (filter.value as number);
    case '>':
      return (value as number) > (filter.value as number);
    case '>=':
      return (value as number) >= (filter.value as number);
  }
}

function numericValues(input: CriticInput, layer: Layer): Map<string, number> {
  const values = new Map<string, number>();
  for (const feature of input.features[layer.sourceId] ?? []) {
    const value = layer.attribute ? feature.properties[layer.attribute] : undefined;
    if (typeof value === 'number' && Number.isFinite(value) && passes(layer, feature))
      values.set(feature.id, value);
  }
  return values;
}

/**
 * Story contrast hidden: features a scene's annotations name, or the same feature
 * compared across a shared scale, have different values but land in one class.
 */
export function hiddenContrastRule(input: CriticInput): Diagnostic[] {
  const { compiled } = input;
  const scales = new Map(compiled.scales.map((scale) => [scale.id, scale]));
  const findings: Diagnostic[] = [];
  compiled.scenes.forEach((scene, sceneIndex) => {
    for (const layer of scene.layers) {
      const scale = layer.scaleId ? scales.get(layer.scaleId) : undefined;
      if (scale?.kind !== 'numeric-color') continue;
      const named = new Set(
        scene.annotations.flatMap((annotation) =>
          annotation.target.kind === 'features' && annotation.target.sourceId === layer.sourceId
            ? annotation.target.featureIds
            : [],
        ),
      );
      const values = numericValues(input, layer);
      const compared = [...named].filter((id) => values.has(id));
      const distinct = new Set(compared.map((id) => values.get(id)));
      const classes = new Set(compared.map((id) => classOf(scale, values.get(id)!)));
      if (distinct.size > 1 && classes.size === 1)
        findings.push(
          warning(
            'ENCODING_CONTRAST_HIDDEN',
            'design',
            ['scenes', sceneIndex, 'annotations'],
            `The ${compared.length} annotated features have different values but share one colour class.`,
            'Use quantile, natural-breaks or manual breaks that separate them, or graduated symbols.',
            { sceneId: scene.id, layerId: layer.authoredLayerId, scaleId: scale.id },
          ),
        );
    }
  });
  for (const scale of compiled.scales) {
    if (scale.kind !== 'numeric-color' || scale.memberKeys.length < 2) continue;
    const perFeature = new Map<string, number[]>();
    for (const member of scale.memberKeys) {
      const layer = compiled.scenes
        .find((scene) => scene.id === member.sceneId)
        ?.layers.find((item) => item.authoredLayerId === member.layerId);
      if (!layer) continue;
      for (const [id, value] of numericValues(input, layer))
        perFeature.set(id, [...(perFeature.get(id) ?? []), value]);
    }
    const hidden = [...perFeature]
      .filter(([, values]) => values.length > 1 && new Set(values).size > 1)
      .filter(([, values]) => new Set(values.map((value) => classOf(scale, value))).size === 1)
      .map(([id]) => id)
      .sort();
    if (hidden.length)
      findings.push(
        warning(
          'ENCODING_CONTRAST_HIDDEN',
          'design',
          ['sharedScales', scale.id],
          `${hidden.length} feature${hidden.length === 1 ? ' changes' : 's change'} value between compared scenes but keep${hidden.length === 1 ? 's' : ''} the same colour class.`,
          'Choose class breaks that separate the compared values, or show them as graduated symbols.',
          { scaleId: scale.id, featureId: hidden[0] },
        ),
      );
  }
  return findings;
}

/** What a scale maps values to; two scales with one mapping draw equal values alike. */
function mapping(scale: ResolvedScale): string {
  switch (scale.kind) {
    case 'numeric-color':
      return JSON.stringify([scale.edges, scale.colors]);
    case 'category-color':
      return JSON.stringify(scale.categories.map((item) => [item.value, item.color]));
    case 'numeric-size':
      return JSON.stringify([scale.domain, scale.radiusRange]);
    case 'numeric-height':
      return JSON.stringify([scale.domain, scale.maxHeightMeters]);
    case 'numeric-width':
      return JSON.stringify([scale.domain, scale.maxWidth]);
  }
}

/** The same attribute compared across scenes should share one scale. */
export function inconsistentScaleRule(compiled: Compiled): Diagnostic[] {
  const scales = new Map(compiled.scales.map((scale) => [scale.id, scale]));
  const findings: Diagnostic[] = [];
  // Within a linked scene even identical mappings must reference the same scale.
  compiled.scenes.forEach((scene, index) => {
    const observations = scene.observations;
    if (!observations) return;
    const { scaleId, series } = observations;
    const scale = scales.get(scaleId);
    const conflict = series.find(
      ({ runtimeLayerId }) =>
        scene.layers.find((layer) => layer.runtimeId === runtimeLayerId)?.scaleId !== scaleId,
    );
    if (
      !conflict &&
      scale?.kind === 'numeric-size' &&
      scale.unit?.trim() &&
      scale.unitLabel === formatUnit(scale.unit) &&
      scale.domain[0] === 0 &&
      scale.radiusRange[0] === 0 &&
      (scale.domain[1] === 0 || scale.radiusRange[1] > 0)
    )
      return;
    const layer = scene.layers.find((item) => item.runtimeId === conflict?.runtimeLayerId);
    findings.push(
      warning(
        'SCALE_INCONSISTENT',
        'compiled',
        ['scenes', index, 'observations', 'scaleId'],
        'Linked measurements need one area scale with a matching display unit and a zero baseline.',
        'Assign the graduated layers to one shared size scale starting at zero and rebuild the story.',
        {
          sceneId: scene.id,
          scaleId,
          ...(layer && { layerId: layer.authoredLayerId, sourceId: layer.sourceId }),
        },
      ),
    );
  });
  const groups = new Map<string, { sceneId: string; layer: Layer }[]>();
  for (const scene of compiled.scenes)
    for (const layer of scene.layers) {
      const scale = layer.scaleId ? scales.get(layer.scaleId) : undefined;
      if (!scale || !layer.attribute) continue;
      const key = JSON.stringify([layer.attribute, scale.unit, scale.kind]);
      groups.set(key, [...(groups.get(key) ?? []), { sceneId: scene.id, layer }]);
    }
  for (const members of groups.values()) {
    const sceneIds = new Set(members.map((member) => member.sceneId));
    const scaleIds = [...new Set(members.map((member) => member.layer.scaleId!))];
    if (sceneIds.size < 2 || scaleIds.length < 2) continue;
    // Separate scales that resolved to one mapping (two hexbins of the same points) agree.
    if (new Set(scaleIds.map((id) => mapping(scales.get(id)!))).size < 2) continue;
    const first = members[0]!;
    // Hexbins aggregate into their own cells, so they cannot join a shared scale.
    const hexbins = members.every((member) => member.layer.technique === 'hexbin');
    findings.push(
      warning(
        'SCALE_INCONSISTENT',
        'design',
        ['sharedScales'],
        `${first.layer.attribute} is encoded on ${scaleIds.length} different scales across ${sceneIds.size} scenes, so equal colours or sizes can mean different values.`,
        hexbins
          ? 'Give these hexbin layers the same manual classification, so every scene uses one mapping.'
          : 'Add a shared scale with these layers as members, so every scene uses one mapping.',
        { sceneId: first.sceneId, layerId: first.layer.authoredLayerId },
      ),
    );
  }
  return findings;
}

/** Map marks on land and water, chart marks on the card, and view text on the card. */
export function paletteContrastRule(compiled: Compiled): Diagnostic[] {
  const scales = new Map(compiled.scales.map((scale) => [scale.id, scale]));
  const { colors } = compiled.theme;
  const findings: Diagnostic[] = [];
  compiled.scenes.forEach((scene, sceneIndex) => {
    const surface = scene.chart
      ? 'chart'
      : scene.comparison
        ? 'comparison'
        : scene.chapter
          ? 'chapter'
          : undefined;
    if (surface) {
      const ratio = contrastRatio(colors.ink, colors.card, colors.page);
      if (ratio !== undefined && ratio < 4.5)
        findings.push(
          warning(
            'PALETTE_CONTRAST_LOW',
            'narrative',
            ['scenes', sceneIndex, surface],
            `Text has ${ratio.toFixed(2)}:1 contrast against the card. Labels need 4.5:1.`,
            'Adjust the theme ink or card colour so labels remain readable.',
            { sceneId: scene.id },
          ),
        );
    }
    for (const layer of scene.layers) {
      if (layer.geometry === 'polygon') continue;
      const scale = layer.scaleId ? scales.get(layer.scaleId) : undefined;
      const marks =
        scale?.kind === 'numeric-color'
          ? scale.colors
          : scale?.kind === 'category-color'
            ? scale.categories.map((category) => category.color)
            : [layer.constant?.color ?? colors.accent];
      const grounds: [string, string][] = [['land', colors.land]];
      if (layer.geometry === 'point') grounds.push(['water', colors.water]);
      if (
        scene.chart &&
        scene.observations?.series.some((s) => s.runtimeLayerId === layer.runtimeId)
      )
        grounds.push(['card', colors.card]);
      let worst: { color: string; ground: string; ratio: number } | undefined;
      for (const color of marks)
        for (const [ground, background] of grounds) {
          const ratio = contrastRatio(
            color,
            background,
            ground === 'card' ? colors.page : undefined,
          );
          if (ratio !== undefined && ratio < MIN_MARK_CONTRAST && (!worst || ratio < worst.ratio))
            worst = { color, ground, ratio };
        }
      if (worst)
        findings.push(
          warning(
            'PALETTE_CONTRAST_LOW',
            'design',
            ['scenes', sceneIndex, 'layers', layer.authoredLayerId],
            `${worst.color} has ${worst.ratio.toFixed(2)}:1 contrast against the ${compiled.theme.preset} ${worst.ground} colour; marks need ${MIN_MARK_CONTRAST}:1.`,
            worst.ground === 'card'
              ? 'Choose a mark colour that contrasts with the chart card as well as land and water.'
              : 'Use darker (or, on a dark theme, lighter) colours, or a palette that starts away from the basemap colour.',
            {
              sceneId: scene.id,
              layerId: layer.authoredLayerId,
              ...(scale ? { scaleId: scale.id } : {}),
            },
          ),
        );
    }
  });
  return findings;
}

/** The phone the estimate is for: the visual QA phone viewport, in CSS pixels. */
export const REFERENCE_PHONE = { width: 390, height: 844 } as const;
// Mirrors the phone `.scene-card` padding in the renderer's style.css.
const SHEET_PADDING = { x: 18, y: 16 };
/** Average advance per character, in ems, spaces included; measured on the bundled fonts. */
const CHAR_EM = 0.52;
/** Heading line height and its bottom margin (em), and the gap between paragraphs (em). */
const HEADING = { lineHeight: 1.2, margin: 0.4 };
const PARAGRAPH_GAP = 0.8;

/** Lines a greedy word wrap takes for `text` in a column `columns` characters wide. */
function wrappedLines(text: string, columns: number): number {
  let lines = 0;
  let used = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const length = [...word].length;
    if (used && used + 1 + length <= columns) used += 1 + length;
    else {
      lines += Math.max(1, Math.ceil(length / columns));
      used = length > columns ? length % columns || columns : length;
    }
  }
  return lines;
}

/**
 * Text that would scroll inside the phone sheet: the card's height is estimated from
 * the layout's phone frame and the theme's type scale on the reference phone, with an
 * average character width, so it flags likely overflow rather than measuring it.
 */
export function textOverflowRule(compiled: Compiled): Diagnostic[] {
  const { phone } = compiled.layout;
  const { type } = compiled.theme;
  const reserve =
    phone.reserve.unit === 'vh'
      ? (phone.reserve.size * REFERENCE_PHONE.height) / 100
      : phone.reserve.size;
  const height = reserve - 2 * phone.gutter - 2 * SHEET_PADDING.y;
  const width =
    Math.min(phone.cardWidth, REFERENCE_PHONE.width - 2 * phone.gutter) - 2 * SHEET_PADDING.x;
  const body = type.basePx;
  const heading = type.basePx * type.ratio;
  const bodyLine = body * type.lineHeight;
  const findings: Diagnostic[] = [];
  compiled.scenes.forEach((scene, index) => {
    const headingColumns = Math.max(1, Math.floor(width / (heading * CHAR_EM)));
    if (
      scene.chapter &&
      wrappedLines(scene.chapter.title, headingColumns) * heading * HEADING.lineHeight >
        REFERENCE_PHONE.height - 2 * phone.gutter
    )
      findings.push(
        warning(
          'TEXT_OVERFLOW_LIKELY',
          'narrative',
          ['scenes', index, 'chapter', 'title'],
          'The chapter title may exceed a full phone viewport.',
          'Shorten the chapter title and keep supporting detail in the scene.',
          { sceneId: scene.id },
        ),
      );
    const titleLines = wrappedLines(scene.title, headingColumns);
    const paragraphs = scene.narration.split(/\n\s*\n/).filter((text) => text.trim());
    const columns = Math.max(1, Math.floor(width / (body * CHAR_EM)));
    const lines = paragraphs.reduce((sum, text) => sum + wrappedLines(text, columns), 0);
    // Lower bound on visible text. SVG sizing and font measurements belong to visual QA.
    const chart = scene.chart && resolveViewDisplay(compiled, scene);
    const chartLines = chart
      ? [
          `${chart.title} (${chart.unitLabel})`,
          chart.series.map((s) => s.observationLabel).join(' '),
          scene.chart?.kind === 'sparkline' ? scene.chart.orderLabel : '',
          ...chart.rows.flatMap((row) => [row.label, row.marks.map((m) => m.text).join(' ')]),
          ...new Set(chart.series.map((s) => s.qualification ?? '')),
        ].reduce((sum, text) => sum + wrappedLines(text, columns), 0)
      : 0;
    const needed =
      titleLines * heading * HEADING.lineHeight +
      heading * HEADING.margin +
      (lines + chartLines) * bodyLine +
      Math.max(0, paragraphs.length - 1) * body * PARAGRAPH_GAP;
    if (needed <= height) return;
    const fits = Math.floor(
      (height - titleLines * heading * HEADING.lineHeight - heading * HEADING.margin) / bodyLine,
    );
    findings.push(
      warning(
        'TEXT_OVERFLOW_LIKELY',
        'narrative',
        ['scenes', index, chart ? 'chart' : 'narration'],
        `${chart ? 'Narration and chart text need' : 'Narration needs'} about ${lines + chartLines} lines on a ${REFERENCE_PHONE.width} px wide phone, but the ${compiled.layout.template} sheet shows about ${Math.max(0, fits)} before it scrolls.`,
        chart
          ? 'Check the last row and credits on phones. Shorten prose or split the scene while retaining values, dates and qualifications.'
          : 'Tighten the narration or split the scene in two, keeping every value, date and qualification.',
        { sceneId: scene.id },
      ),
    );
  });
  return findings;
}

/** Whether a compiled layer draws heights: columns, extrusions, change columns, extruded hexbins. */
export function drawsHeight(layer: Layer): boolean {
  return (
    (layer.technique === 'model' &&
      !!layer.model?.parts.some((part) => part.dimension === 'height')) ||
    layer.technique === 'column' ||
    layer.technique === 'extrusion' ||
    (layer.technique === 'change' && layer.change?.form === 'height') ||
    (layer.technique === 'hexbin' && layer.heightScaleId !== undefined)
  );
}

/** 3D layers in a scene whose camera never pitches show only their tops, so height is unseen. */
export function depthUnseenRule(compiled: Compiled): Diagnostic[] {
  const findings: Diagnostic[] = [];
  compiled.scenes.forEach((scene, sceneIndex) => {
    const layer = scene.layers.find(drawsHeight);
    if (!layer) return;
    const track = scene.motion.camera;
    const pitched =
      track.final.pitch > 0 ||
      track.keyframes.some((frame) => frame.pitch > 0) ||
      (scene.camera.pitch ?? 0) > 0;
    if (pitched) return;
    findings.push(
      warning(
        'DEPTH_UNSEEN',
        'narrative',
        ['scenes', sceneIndex, 'camera'],
        `Layer ${layer.authoredLayerId} draws heights, but the camera in scene ${scene.id} never pitches, so readers see only the tops.`,
        'Pitch the camera (for example 45–60°), or use a flat form: graduated symbols, change symbols in size form or a flat hexbin.',
        { sceneId: scene.id, layerId: layer.authoredLayerId },
      ),
    );
  });
  return findings;
}

/** Ground area of a Web Mercator cell falls with cos² of latitude; past this it misleads. */
export const AREA_DISTORTION_LIMIT = 0.1;

function latitudes(geometry: unknown, out: number[]): void {
  if (!Array.isArray(geometry)) {
    const coordinates = (geometry as { coordinates?: unknown } | null)?.coordinates;
    if (coordinates !== undefined) latitudes(coordinates, out);
    return;
  }
  if (typeof geometry[0] === 'number' && typeof geometry[1] === 'number') out.push(geometry[1]);
  else for (const part of geometry) latitudes(part, out);
}

/**
 * Hexbin cells are equal in Web Mercator, so their ground area varies with cos² of latitude. A
 * count per cell then reads as a density that differs by region; flag a span over 10%.
 */
export function areaDistortedRule(compiled: Compiled): Diagnostic[] {
  const findings: Diagnostic[] = [];
  compiled.scenes.forEach((scene, sceneIndex) => {
    for (const layer of scene.layers) {
      if (layer.technique !== 'hexbin') continue;
      const source = compiled.derived.find((item) => item.id === layer.sourceId);
      const lats: number[] = [];
      for (const feature of source?.data.features ?? []) latitudes(feature.geometry, lats);
      if (!lats.length) continue;
      const south = Math.min(...lats);
      const north = Math.max(...lats);
      const nearest = south <= 0 && north >= 0 ? 0 : Math.min(Math.abs(south), Math.abs(north));
      const farthest = Math.max(Math.abs(south), Math.abs(north));
      const area = (lat: number) => Math.cos((lat * Math.PI) / 180) ** 2;
      const loss = 1 - area(farthest) / area(nearest);
      if (loss <= AREA_DISTORTION_LIMIT) continue;
      findings.push(
        warning(
          'ENCODING_AREA_DISTORTED',
          'narrative',
          ['scenes', sceneIndex, 'layers', layer.authoredLayerId, 'aggregate'],
          `Hexbin cells of layer ${layer.authoredLayerId} cover ${Math.round(loss * 100)}% less ground at ${farthest.toFixed(1)}° than at ${nearest.toFixed(1)}°, so equal counts do not mean equal densities.`,
          'Aggregate a region with a narrower latitude span (under 10% area change), or split it into scenes.',
          { sceneId: scene.id, layerId: layer.authoredLayerId },
        ),
      );
    }
  });
  return findings;
}

/** Check the entire camera flight, including its most crowded and closest views. */
export function particleRule(compiled: Compiled): Diagnostic[] {
  const findings: Diagnostic[] = [];
  compiled.scenes.forEach((scene, index) => {
    const camera = scene.motion.camera;
    const zooms = [
      scene.camera.zoom,
      camera.final.zoom,
      ...camera.keyframes.map((frame) => frame.zoom),
    ];
    const low = Math.min(...zooms);
    const high = Math.max(...zooms);
    scene.layers.forEach(({ particles, authoredLayerId }, layerIndex) => {
      if (!particles || particles.domain[1] === 0) return;
      const ids = { sceneId: scene.id, layerId: authoredLayerId };
      const diameter = 4 + Math.min(1, Math.max(0, (low - 8) / 1.4));
      const spacing = particles.spacingAtMaxPx * 2 ** (low - particles.referenceZoom);
      if (spacing < 2 * diameter)
        findings.push(
          warning(
            'PARTICLE_SATURATION',
            'narrative',
            ['scenes', index, 'layers', layerIndex, 'particles', 'spacingAtMaxPx'],
            'At the widest view, particles at maximum density may merge into a solid line.',
            'Increase spacingAtMaxPx across linked layers or zoom in until dots are two diameters apart.',
            ids,
          ),
        );
      if (high > 11)
        findings.push(
          warning(
            'PARTICLE_PATH_DETAIL',
            'narrative',
            ['scenes', index, 'camera'],
            'Above zoom 11 a generalised flow path can visibly diverge from its mapped channel.',
            'Verify the line against the basemap, use a more detailed path or zoom out.',
            ids,
          ),
        );
    });
  });
  return findings;
}

/** Run every static critic rule, in a fixed order. */
export function critique(input: CriticInput): Diagnostic[] {
  return [
    ...rawIdentifierRule(input.compiled),
    ...caretUnitRule(input.compiled),
    ...hiddenContrastRule(input),
    ...inconsistentScaleRule(input.compiled),
    ...paletteContrastRule(input.compiled),
    ...textOverflowRule(input.compiled),
    ...depthUnseenRule(input.compiled),
    ...areaDistortedRule(input.compiled),
    ...particleRule(input.compiled),
  ];
}
