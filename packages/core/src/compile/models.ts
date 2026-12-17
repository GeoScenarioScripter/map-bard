import type { V3Technique } from '@mapbard/schema';
import { pendingTechnique, type TechniqueCompiler } from './techniques.js';
import { matchesFilter } from './data.js';

export const MODELS_READY: readonly V3Technique[] = [];
export const compileModel: TechniqueCompiler = (input) => {
  const options = input.layer.model;
  if (!options) return pendingTechnique(input);
  const { assetId } = options;
  const error = (
    code:
      | 'REFERENCE_MISSING'
      | 'REFERENCE_AMBIGUOUS'
      | 'MEASUREMENT_INCOMPATIBLE'
      | 'VALUE_INVALID',
    field: string[],
    message: string,
  ) => ({
    diagnostics: [
      {
        code,
        severity: 'error' as const,
        artifact: 'narrative' as const,
        path: [...input.path, 'model', ...field],
        ids: { ...input.ids, assetId },
        message,
        remedy: 'Register a local model and bind unique named parts to positive lengths in metres.',
      },
    ],
  });
  const asset = input.project.models?.find((m) => m.resource.id === assetId);
  if (!asset) return error('REFERENCE_MISSING', ['assetId'], 'The model is not registered.');
  const eligible = input.features.filter((feature) =>
    matchesFilter(feature, input.context?.filter),
  );
  const attributes: string[] = [];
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
    attributes.push(attr);
  }
  let drawable = false;
  for (const feature of eligible) {
    let complete = true;
    for (const name of attributes) {
      const value = Object.hasOwn(feature.properties, name) ? feature.properties[name] : undefined;
      if (value == null) {
        complete = false;
        continue;
      }
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
        return error('VALUE_INVALID', ['parts'], 'Physical lengths must be finite and positive.');
    }
    if (complete) drawable = true;
  }
  if (!drawable)
    return error('VALUE_INVALID', [], 'No eligible model point has all required lengths.');
  return pendingTechnique({ ...input, ids: { ...input.ids, assetId } });
};
