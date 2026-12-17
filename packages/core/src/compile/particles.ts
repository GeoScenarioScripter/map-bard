import type { V3Technique } from '@mapbard/schema';
import { pendingTechnique, type TechniqueCompiler } from './techniques.js';
import { featureSource } from './motion.js';

export const PARTICLES_READY: readonly V3Technique[] = [];
export const compileParticles: TechniqueCompiler = (input) => {
  const { particles, transition } = input.layer;
  if (!particles) return pendingTechnique(input);
  const error = (
    code: 'REFERENCE_MISSING' | 'MEASUREMENT_INCOMPATIBLE' | 'VALUE_INVALID',
    field: (number | string)[],
    message: string,
  ) => ({
    diagnostics: [
      {
        code,
        severity: 'error' as const,
        artifact: 'narrative' as const,
        path: [...input.path, ...field],
        ids: input.ids,
        message,
        remedy:
          'Use an ordered line path and matching point observations with nonnegative ratio quantities and common units.',
      },
    ],
  });
  const sources = input.project.project.resources.data;
  for (const [index, ref] of particles.path.entries()) {
    const id = featureSource(
      ref,
      sources.map((s) => s.id),
    );
    if (
      id !== input.resource.id ||
      !input.features.some((f) => f.id === ref.slice(id.length + 1) && f.geometry === 'line')
    )
      return error(
        'REFERENCE_MISSING',
        ['particles', 'path', index],
        'Particle path must reference a line in the layer source.',
      );
  }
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
  const points = input.context?.featuresOf(source.id) ?? [];
  const explicit = Array.isArray(density.reaches) ? density.reaches : undefined;
  const selected = explicit ? new Set(explicit.map((row) => row.observation)) : undefined;
  const ids = new Set(points.map((f) => f.id));
  if (
    !points.length ||
    points.some((f) => f.geometry !== 'point') ||
    explicit?.some((row) => !ids.has(row.observation))
  )
    return error(
      'REFERENCE_MISSING',
      ['particles', 'density', 'reaches'],
      'Expected point observations with the declared IDs.',
    );
  for (const point of points) {
    if (selected && !selected.has(point.id)) continue;
    const value = Object.hasOwn(point.properties, attr.name)
      ? point.properties[attr.name]
      : undefined;
    if (value == null && !transition) continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0)
      return error('VALUE_INVALID', ['particles', 'density'], 'Invalid particle reading.');
  }
  if (transition) {
    const { scenes } = input.project.narrative;
    const from = transition.from;
    const prior = scenes
      .slice(
        0,
        scenes.findIndex((s) => s.id === input.sceneId),
      )
      .find((s) => s.id === from.sceneId)
      ?.layers.find((l) => l.id === (from.layerId ?? input.layer.id));
    const before = prior?.particles;
    if (!before || prior?.technique !== 'flow-particles')
      return error('REFERENCE_MISSING', ['transition', 'from'], 'Link an earlier particle layer.');
    const unit = sources
      .find((s) => s.id === before.density.sourceId)
      ?.attributes.find((a) => a.name === before.density.attribute)?.unit;
    if (
      unit !== attr.unit ||
      before.density.attribute !== density.attribute ||
      JSON.stringify(before.path) !== JSON.stringify(particles.path) ||
      !!before.reverse !== !!particles.reverse ||
      JSON.stringify(before.density.reaches) !== JSON.stringify(density.reaches) ||
      (before.spacingAtMaxPx ?? 12) !== (particles.spacingAtMaxPx ?? 12)
    )
      return error(
        'MEASUREMENT_INCOMPATIBLE',
        ['transition', 'from'],
        'Linked particle paths, reaches, spacing and quantities must agree.',
      );
    const oldPoints = input.context?.featuresOf(before.density.sourceId) ?? [];
    const oldValues = new Map(oldPoints.map((point) => [point.id, point.properties[attr.name]]));
    if (
      (!selected && oldValues.size !== ids.size) ||
      [...(selected ?? ids)].some((id) => typeof oldValues.get(id) !== 'number')
    )
      return error(
        'REFERENCE_MISSING',
        ['transition', 'from'],
        'A matched reach lacks a before observation.',
      );
  }
  return pendingTechnique(input);
};
