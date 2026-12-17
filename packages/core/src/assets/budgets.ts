import type {
  Compiled,
  CompiledModel,
  Diagnostic,
  LoadedModel,
  ModelProfile,
  ModelResource,
  Result,
} from '@mapbard/schema';
import { failure } from '../project/types.js';

const limits = {
  file: [2 ** 21, 2 ** 23, 'GLB bytes'],
  triangles: [50_000, 250_000, 'triangles per instance'],
  texture: [2048, 4096, 'pixels on the largest texture side'],
  embedded: [2 ** 23, 2 ** 24, 'embedded bytes'],
  drawn: [1_000_000, 4_000_000, 'drawn triangles'],
} as const;

function budget(
  metric: keyof typeof limits,
  value: number,
  ids: Diagnostic['ids'],
  index: number,
): Diagnostic[] {
  const [warn, error, unit] = limits[metric];
  if (Number.isSafeInteger(value) && value <= warn) return [];
  const over = !Number.isSafeInteger(value) || value > error;
  return [
    {
      ...failure(
        'ASSET_BUDGET_EXCEEDED',
        metric === 'drawn' ? 'narrative' : 'project',
        metric === 'drawn' ? ['scenes', index, 'layers'] : ['resources', 'models', index],
        `${value} ${unit} exceeds the ${over ? 'hard' : 'warning'} limit of ${over ? error : warn}.`,
        metric === 'drawn'
          ? 'Reduce the instance count or simplify meshes in this scene.'
          : 'Simplify the model, compress geometry with meshopt or downsample embedded images.',
        ids,
      ),
      severity: over ? 'error' : 'warning',
    },
  ];
}

export function checkFileSize(bytes: number, assetId: string, index: number): Diagnostic[] {
  return budget('file', bytes, { assetId }, index);
}

export function checkModelResource(
  resource: ModelResource,
  index: number,
  profile?: ModelProfile,
): Diagnostic[] {
  const { id: assetId, attribution } = resource;
  const diagnostic = (code: Diagnostic['code'], field: string, message: string) =>
    failure(
      code,
      'project',
      ['resources', 'models', index, 'attribution', field],
      message,
      'Provide a real source label, HTTP(S) URL and verified CC0-1.0 licence.',
      { assetId },
    );
  const diagnostics: Diagnostic[] = [];
  if (!attribution.license.trim())
    diagnostics.push(
      diagnostic('ASSET_LICENSE_MISSING', 'license', 'A model needs an SPDX licence.'),
    );
  else if (attribution.license !== 'CC0-1.0')
    diagnostics.push(
      diagnostic('CAPABILITY_UNSUPPORTED', 'license', 'Only CC0-1.0 models are supported.'),
    );
  if (!attribution.label.trim() || attribution.label.trim() === 'Attribution pending')
    diagnostics.push(diagnostic('VALUE_INVALID', 'label', 'A model needs a source credit.'));
  if (!/^https?:\/\//i.test(attribution.url) || !URL.canParse(attribution.url))
    diagnostics.push(diagnostic('VALUE_INVALID', 'url', 'A model needs a source URL.'));
  if (profile) {
    const side = profile.textures.reduce((n, t) => Math.max(n, t.width, t.height), 0);
    diagnostics.push(
      ...checkFileSize(profile.bytes, assetId, index),
      ...budget('triangles', profile.triangles, { assetId }, index),
      ...budget('texture', side, { assetId }, index),
    );
  }
  return diagnostics;
}

/** Count model bytes once per ID and sum visible instances within each scene, not across scenes. */
export function collectCompiledModels(
  models: LoadedModel[],
  scenes: Compiled['scenes'],
): Result<CompiledModel[]> {
  const byId = new Map(models.map((m, i) => [m.resource.id, { model: m, index: i }]));
  const rows = new Map<string, CompiledModel>();
  const diagnostics: Diagnostic[] = [];
  let bytes = 0;
  let peak = 0;
  let peakIds: Diagnostic['ids'] = {};
  let peakIndex = 0;
  let lastIndex = 0;
  scenes.forEach((scene, si) => {
    let drawn = 0;
    scene.layers.forEach((layer, li) => {
      if (!layer.model) return;
      const { assetId, featureIds } = layer.model;
      const ids = { assetId, sceneId: scene.id, layerId: layer.authoredLayerId };
      const entry = byId.get(assetId);
      if (!entry) {
        diagnostics.push(
          failure(
            'REFERENCE_MISSING',
            'narrative',
            ['scenes', si, 'layers', li, 'model', 'assetId'],
            'Model is not registered.',
            'Register the local GLB or correct assetId.',
            ids,
          ),
        );
        return;
      }
      const { resource, profile, sha256 } = entry.model;
      if (!rows.has(assetId)) {
        rows.set(assetId, { id: assetId, sha256, profile, attribution: resource.attribution });
        bytes += profile.bytes;
        lastIndex = entry.index;
      }
      drawn += profile.triangles * featureIds.length;
      if (drawn > peak) {
        peak = drawn;
        peakIds = ids;
        peakIndex = si;
      }
    });
  });
  if (rows.size)
    diagnostics.push(
      ...budget('embedded', bytes, { assetId: models[lastIndex]!.resource.id }, lastIndex),
    );
  diagnostics.push(...budget('drawn', peak, peakIds, peakIndex));
  return diagnostics.some((d) => d.severity === 'error')
    ? { ok: false, diagnostics }
    : {
        ok: true,
        value: [...rows.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
        diagnostics,
      };
}
