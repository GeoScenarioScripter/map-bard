import type { CompiledModelLayer, Diagnostic, V3Technique } from '@mapbard/schema';
import { moduleIssue, rawGeometry, requireContext } from './change.js';
import type { TechniqueCompiler } from './techniques.js';
import { matchesFilter } from './data.js';

export const MODELS_READY: readonly V3Technique[] = ['model'];
export const compileModel: TechniqueCompiler = (input) => {
  const options = input.layer.model;
  if (!options)
    return {
      diagnostics: [
        moduleIssue(
          input,
          'CAPABILITY_UNSUPPORTED',
          [...input.path, 'model'],
          'Missing model options.',
          'Specify the registered assetId.',
        ),
      ],
    };
  const context = requireContext(input);
  context.capability('object.model', [...input.path, 'technique']);
  const { assetId } = options;
  const error = (
    code: Diagnostic['code'],
    field: string[],
    message: string,
    remedy = 'Register a local model and bind unique named parts to positive lengths in metres.',
  ) => ({
    diagnostics: [
      moduleIssue(input, code, [...input.path, 'model', ...field], message, remedy, { assetId }),
    ],
  });
  const asset = input.project.models?.find((m) => m.resource.id === assetId);
  if (!asset) return error('REFERENCE_MISSING', ['assetId'], 'The model is not registered.');
  const eligible = input.features.filter((feature) => matchesFilter(feature, context.filter));
  const parts: CompiledModelLayer['parts'] = [];
  for (const [name, part] of Object.entries(options.parts ?? {})) {
    const matches = asset.profile.namedNodes.filter((node) => node.name === name);
    if (matches.length !== 1)
      return error(
        matches.length ? 'REFERENCE_AMBIGUOUS' : 'REFERENCE_MISSING',
        ['parts', name],
        'A part must identify one reachable node.',
      );
    const attr = 'heightAttribute' in part ? part.heightAttribute : part.diameterAttribute;
    const declaration = input.resource.attributes.find((row) => row.name === attr);
    if (!declaration)
      return error('REFERENCE_MISSING', ['parts', name], 'Part dimension attribute is missing.');
    if (
      declaration.role !== 'quantity' ||
      declaration.level !== 'ratio' ||
      declaration.observedType !== 'number' ||
      declaration.unit !== 'm'
    )
      return error(
        'MEASUREMENT_INCOMPATIBLE',
        ['parts', name],
        'Use a numeric ratio quantity in metres.',
      );
    parts.push({
      nodeIndex: matches[0]!.index,
      name,
      attribute: attr,
      dimension: 'heightAttribute' in part ? 'height' : 'diameter',
      ...(part.spinAxis && { spinAxis: part.spinAxis }),
    });
  }
  const featureIds: string[] = [];
  let skipped: Diagnostic | undefined;
  for (const feature of eligible) {
    const geometry = rawGeometry(context, input.resource.id, feature.index);
    const ids = { assetId, featureId: feature.id };
    if (
      !geometry ||
      typeof geometry !== 'object' ||
      !('type' in geometry) ||
      geometry.type !== 'Point'
    )
      return {
        diagnostics: [
          moduleIssue(
            input,
            'CAPABILITY_UNSUPPORTED',
            ['features', feature.index, 'geometry'],
            'Each model instance requires one Point.',
            'Split multipart features into individual points with unique IDs.',
            ids,
            'data',
          ),
        ],
      };
    let complete = true;
    for (const { attribute } of parts) {
      const value = Object.hasOwn(feature.properties, attribute)
        ? feature.properties[attribute]
        : undefined;
      const path = ['features', feature.index, 'properties', attribute];
      if (value == null) {
        complete = false;
        skipped ??= moduleIssue(
          input,
          'MEASUREMENT_REQUIRED',
          path,
          'A model point lacks a part dimension.',
          'Supply all measured lengths in metres or filter out incomplete points.',
          ids,
          'data',
        );
      } else if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
        return {
          diagnostics: [
            moduleIssue(
              input,
              'VALUE_INVALID',
              path,
              'Physical lengths must be finite and positive.',
              'Use a positive measured length in metres.',
              ids,
              'data',
            ),
          ],
        };
      }
    }
    if (complete) featureIds.push(feature.id);
  }
  if (!featureIds.length && !skipped)
    return error(
      'VALUE_INVALID',
      [],
      'No eligible model points.',
      'Check the point source and the layer filter.',
    );
  const diagnostics: Diagnostic[] = [];
  if (skipped) {
    const missing = eligible.length - featureIds.length;
    skipped.severity = featureIds.length ? 'warning' : 'error';
    skipped.message = `Skipped ${missing} of ${eligible.length} model points because part dimensions were missing.`;
    skipped.counts = { missing, total: eligible.length };
    diagnostics.push(skipped);
    if (!featureIds.length) return { diagnostics };
  }
  const key = input.resource.featureId;
  return {
    diagnostics,
    layer: {
      model: {
        assetId,
        headingDegrees: options.headingDegrees ?? 0,
        parts,
        featureIds,
        ...(key.method === 'property' && { featureIdProperty: key.property }),
      },
    },
  };
};
