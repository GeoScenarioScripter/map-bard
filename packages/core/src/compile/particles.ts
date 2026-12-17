import { formatUnit, humanizeId } from '@mapbard/knowledge';
import {
  PARTICLE_SLOT_LIMIT,
  type Diagnostic,
  type LayerBinding,
  type ParticleSource,
  type V3Technique,
} from '@mapbard/schema';
import {
  defaultMorphTrack,
  derivedSourceId,
  groundMetresPerPixel,
  moduleIssue,
  rawGeometry,
  requireContext,
} from './change.js';
import { featurePoints } from './data.js';
import { lineParts, type Position } from './geometry.js';
import { featureSource } from './motion.js';
import { assignReaches, particleRoute } from './particles-route.js';
import {
  runtimeId,
  pendingTechnique,
  type TechniqueCompiler,
  type TechniqueInput,
} from './techniques.js';

export const PARTICLES_READY: readonly V3Technique[] = ['flow-particles'];

type Member = { layer: LayerBinding; zoom: number };

/** Forward scan means no cycle traversal. Branches from the same period also share
 * its camera and the maximum over all periods, even if the peak comes last. */
function comparison(input: TechniqueInput) {
  const roots = new Map<string, Member>();
  const members = new Map<string, Member>();
  for (const scene of input.project.narrative.scenes) {
    for (const layer of scene.layers) {
      if (layer.technique !== 'flow-particles' || !layer.particles) continue;
      const from = layer.transition?.from;
      const id = runtimeId(scene.id, layer.id);
      const entry = { layer, zoom: scene.camera.zoom };
      const start = from ? roots.get(runtimeId(from.sceneId, from.layerId ?? layer.id)) : entry;
      if (!start || (from && from.sceneId === scene.id)) continue;
      roots.set(id, start);
      members.set(id, entry);
    }
  }
  const root = roots.get(runtimeId(input.sceneId, input.layer.id));
  if (!root) return;
  const from = input.layer.transition?.from;
  const fromRuntimeId = from ? runtimeId(from.sceneId, from.layerId ?? input.layer.id) : undefined;
  const prior = fromRuntimeId ? members.get(fromRuntimeId)?.layer.particles : undefined;
  const family = [...members]
    .filter(([id]) => roots.get(id) === root)
    .map(([, m]) => m.layer.particles!);
  return { referenceZoom: root.zoom, family, prior, fromRuntimeId };
}

export const compileParticles: TechniqueCompiler = (input) => {
  const { particles, transition } = input.layer;
  if (!particles) return pendingTechnique(input);
  const context = requireContext(input);
  context.capability('flow.particles', [...input.path, 'technique']);
  const diagnostics: Diagnostic[] = [];
  const error = (
    code: Diagnostic['code'],
    field: Diagnostic['path'],
    message: string,
    remedy = 'Use an ordered line path and matching point observations with nonnegative ratio quantities and common units.',
  ) => ({ diagnostics: [moduleIssue(input, code, [...input.path, ...field], message, remedy)] });
  const sources = input.project.project.resources.data;
  const ids = sources.map((s) => s.id);
  const lines: Position[][][] = [];
  for (const [index, ref] of particles.path.entries()) {
    const id = featureSource(ref, ids);
    const feature =
      id === input.resource.id &&
      input.features.find((f) => f.id === ref.slice(id.length + 1) && f.geometry === 'line');
    if (!feature)
      return error(
        'REFERENCE_MISSING',
        ['particles', 'path', index],
        'Particle path must reference a line in the layer source.',
      );
    lines.push(
      lineParts(
        rawGeometry(context, input.resource.id, feature.index) as Parameters<typeof lineParts>[0],
      ),
    );
  }
  const reverse = particles.reverse ?? false;
  const route = particleRoute(lines, reverse);
  if (!route)
    return error(
      'VALUE_INVALID',
      ['particles', 'path'],
      'No usable Mercator travel path.',
      'Use distinct endpoints and regional lines that do not cross the antimeridian.',
    );
  const { density } = particles;
  const source = sources.find((s) => s.id === density.sourceId);
  const attr = source?.attributes.find((a) => a.name === density.attribute);
  if (!source || !attr)
    return error(
      'REFERENCE_MISSING',
      ['particles', 'density'],
      'Missing observation source or attribute.',
    );
  if (
    attr.role !== 'quantity' ||
    attr.level !== 'ratio' ||
    attr.observedType !== 'number' ||
    !attr.unit?.trim()
  )
    return error(
      'MEASUREMENT_INCOMPATIBLE',
      ['particles', 'density', 'attribute'],
      'Density requires a numeric ratio quantity with units.',
    );

  const link = comparison(input);
  const prior = link?.prior;
  const where = ['transition', 'from'];
  if (!link || (transition && !prior))
    return error('REFERENCE_MISSING', where, 'Link an earlier particle layer.');
  const oldSource = sources.find((s) => s.id === prior?.density.sourceId);
  const spacingAtMaxPx = particles.spacingAtMaxPx ?? 12;
  if (prior) {
    const unit = oldSource?.attributes.find((a) => a.name === prior.density.attribute)?.unit;
    if (
      unit !== attr.unit ||
      prior.density.attribute !== density.attribute ||
      JSON.stringify(prior.path) !== JSON.stringify(particles.path) ||
      !!prior.reverse !== reverse ||
      JSON.stringify(prior.density.reaches) !== JSON.stringify(density.reaches) ||
      (prior.spacingAtMaxPx ?? 12) !== spacingAtMaxPx
    )
      return error(
        'MEASUREMENT_INCOMPATIBLE',
        where,
        'Linked particle paths, reaches, spacing and quantities must agree.',
      );
    context.capability('motion.morph', [...input.path, 'transition']);
  }
  const explicit = Array.isArray(density.reaches)
    ? new Set(density.reaches.map((row) => row.observation))
    : undefined;
  function observations(id: string) {
    const rows = new Map<string, number | null>();
    const gauges = [];
    for (const point of context.featuresOf(id)) {
      if (explicit && !explicit.has(point.id)) continue;
      const [at] = featurePoints(input.project, id, point);
      if (
        !at ||
        (rawGeometry(context, id, point.index) as { type: string }).type !== 'Point' ||
        Math.abs(at[0]) > 180 ||
        Math.abs(at[1]) > 90 ||
        rows.has(point.id)
      )
        return;
      const value = Object.hasOwn(point.properties, density.attribute)
        ? point.properties[density.attribute]
        : null;
      if (value != null && (typeof value !== 'number' || !Number.isFinite(value) || value < 0))
        return { invalid: point.id } as const;
      rows.set(point.id, value ?? null);
      gauges.push(route!.project(point.id, at));
    }
    if (!rows.size || (explicit && explicit.size !== rows.size)) return;
    const reaches = assignReaches(density.reaches, gauges, route!.totalMeters);
    const offsets = gauges.map(({ observationId, offsetMeters }) => ({
      observationId,
      offsetMeters,
    }));
    return { rows, reaches, offsets };
  }
  const now = observations(source.id);
  const field = ['particles', 'density', 'reaches'];
  if (!now)
    return error('REFERENCE_MISSING', field, 'Expected point observations with the declared IDs.');
  if (now.invalid !== undefined)
    return error(
      'VALUE_INVALID',
      ['particles', 'density'],
      `Invalid particle reading at ${now.invalid}.`,
    );
  if (!now.reaches)
    return error(
      'REFERENCE_AMBIGUOUS',
      field,
      'Two observations project to the same point along the path.',
      'Use explicit disjoint reach fractions or choose observations with different positions.',
    );
  const old = oldSource && observations(oldSource.id);
  if (
    prior &&
    (!old?.rows ||
      old.rows.size !== now.rows.size ||
      [...now.rows.keys()].some((id) => !old.rows.has(id)))
  )
    return error('REFERENCE_MISSING', where, 'A matched reach lacks a before observation.');
  if (old && JSON.stringify(old.reaches) !== JSON.stringify(now.reaches))
    return error(
      'MEASUREMENT_INCOMPATIBLE',
      where,
      'The gauge IDs and reach boundaries must agree across linked layers.',
    );

  const covered = new Set(now.reaches.map((r) => r.observationId));
  let maximum = 0;
  for (const period of link.family) {
    for (const point of context.featuresOf(period.density.sourceId)) {
      const value = point.properties[density.attribute];
      if (covered.has(point.id) && typeof value === 'number' && Number.isFinite(value))
        maximum = Math.max(maximum, value);
    }
  }
  const { referenceZoom } = link;
  const { totalMeters, bridges } = route;
  const features: ParticleSource['data']['features'] = [];
  let end = 0,
    missing = 0,
    slotsUsed = 0;
  let metresPerSlot: number | undefined;
  let longest = 0;
  for (const [index, reach] of now.reaches.entries()) {
    const { fromMeters, toMeters, observationId } = reach;
    if (fromMeters > end) missing++;
    end = toMeters;
    const value = now.rows.get(observationId);
    const beforeValue = old?.rows?.get(observationId);
    if (link.family.length > 1 && (value == null || (prior && beforeValue == null)))
      return error(
        'VALUE_INVALID',
        prior ? where : field,
        `Missing reading for compared reach ${observationId}.`,
      );
    if (value == null) {
      missing++;
      continue;
    }
    const coordinates = route.clip(reach);
    if (coordinates.length < 2 || toMeters <= fromMeters)
      return error(
        'VALUE_INVALID',
        field,
        'Reach has no representable length.',
        'Widen the reach interval.',
      );
    longest = Math.max(longest, toMeters - fromMeters);
    // One reference latitude keeps the number per ground km uniform along the path.
    metresPerSlot ??= groundMetresPerPixel(referenceZoom, coordinates[0]![1]) * spacingAtMaxPx;
    // A spacing rounded to hundredths of a pixel can leave a <0.001-slot remainder.
    const slots = Math.max(1, Math.ceil((toMeters - fromMeters) / metresPerSlot - 0.001));
    slotsUsed += slots;
    if (slotsUsed > PARTICLE_SLOT_LIMIT)
      return error(
        'BUDGET_EXCEEDED',
        ['particles', 'spacingAtMaxPx'],
        'Particle plan exceeds the 50,000-slot story limit.',
        'Increase spacingAtMaxPx or shorten the path.',
      );
    features.push({
      type: 'Feature',
      id: `reach-${index}`,
      geometry: { type: 'LineString', coordinates },
      properties: {
        ...reach,
        value,
        ...(beforeValue != null ? { beforeValue } : {}),
        slots,
        seed: (index * 0.7548776662466927) % 1,
      },
    });
  }
  if (end < totalMeters) missing++;
  if (missing)
    diagnostics.push({
      ...moduleIssue(
        input,
        'VALUE_INVALID',
        [...input.path, ...field],
        `${missing} unassigned or unobserved stretch${missing === 1 ? '' : 'es'} left empty.`,
        'Check coverage and null readings. Supply observations only where measured.',
      ),
      severity: 'warning',
    });
  const id = derivedSourceId('particle-reaches', input.sceneId, input.layer.id);
  const inputs = [input.resource, source, ...(oldSource ? [oldSource] : [])]
    .filter((s, i, all) => i === all.findIndex((t) => t.id === s.id))
    .map(({ id: sourceId, sha256 }) => ({ sourceId, sha256 }));
  const speed = particles.speed ?? 'medium';
  const pixelsPerSecond = { slow: 15, medium: 30, fast: 60 }[speed];
  const pixelLength =
    longest / groundMetresPerPixel(referenceZoom, features[0]?.geometry.coordinates[0]?.[1] ?? 0);
  const legend = `Particle density ∝ ${attr.label?.trim() || humanizeId(attr.name).toLowerCase()} (${formatUnit(attr.unit)}), from 0. Direction and speed are illustrative.`;
  return {
    diagnostics,
    particleCycleMs: Math.max(1, Math.round((1000 * Math.max(15, pixelLength)) / pixelsPerSecond)),
    layer: {
      sourceId: id,
      particles: {
        domain: [0, maximum],
        unit: attr.unit,
        referenceZoom,
        spacingAtMaxPx,
        speed,
        legend,
        ...(link.fromRuntimeId ? { fromRuntimeId: link.fromRuntimeId } : {}),
      },
    },
    derived: [
      {
        id,
        kind: 'particle-reaches',
        inputs,
        parameters: {
          path: particles.path,
          reverse,
          rule: density.reaches,
          densitySourceId: source.id,
          attribute: density.attribute,
          ...(oldSource ? { beforeSourceId: oldSource.id } : {}),
          totalMeters,
          bridges,
          gaugeOffsets: now.offsets,
        },
        data: { type: 'FeatureCollection', features },
      },
    ],
    ...(prior ? { defaultTracks: [defaultMorphTrack()] } : {}),
  };
};
