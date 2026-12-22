import {
  chapterCaptureId,
  type Compiled,
  type Diagnostic,
  type Observations,
  type Result,
  type ValidatedProject,
} from '@mapbard/schema';
import { featurePoints, type Feature } from './data.js';

type Scene = Compiled['scenes'][number];
type Fields = Pick<Scene, 'chapter' | 'comparison' | 'chart' | 'observations'>;
export type ViewInput = {
  project: ValidatedProject;
  sceneIndex: number;
  scene: Scene;
  scales: Compiled['scales'];
  basemap: Compiled['basemap'];
  features: ReadonlyMap<string, readonly Feature[]>;
};

/** Combined scenes have one validated order shared by the panels and the chart. */
export function viewLayerIds({
  comparison,
  chart,
}: ValidatedProject['narrative']['scenes'][number]) {
  return comparison?.panels.map((p) => p.layerId) ?? chart?.layerIds ?? [];
}

export function viewFilterDiagnostic(
  sceneIndex: number,
  layerIndex: number,
  ids: Diagnostic['ids'],
): Diagnostic {
  return {
    severity: 'error',
    code: 'CAPABILITY_UNSUPPORTED',
    artifact: 'narrative',
    path: ['scenes', sceneIndex, 'layers', layerIndex, 'filter'],
    ids,
    message: 'Filtered views cannot guarantee matched targets.',
    remedy: 'Remove the filter or use separate scenes.',
  };
}

/** Resolve against checked layers and scales. */
export function resolveSceneViews({
  project,
  sceneIndex,
  scene,
  scales,
  basemap,
  features,
}: ViewInput): Result<Fields> {
  const authored = project.narrative.scenes[sceneIndex]!;
  const { comparison, chart, chapter } = authored;
  const value: Fields = chapter
    ? { chapter: { ...chapter, captureId: chapterCaptureId(scene.id) } }
    : {};
  const diagnostics: Diagnostic[] = [];
  const fail = (
    code: Diagnostic['code'],
    path: Diagnostic['path'],
    message: string,
    remedy: string,
    ids: Diagnostic['ids'] = {},
  ): Result<never> => ({
    ok: false,
    diagnostics: [
      {
        severity: 'error',
        artifact: 'narrative',
        path: ['scenes', sceneIndex, ...path],
        code,
        ids: { sceneId: scene.id, ...ids },
        message,
        remedy,
      },
    ],
  });
  if (!comparison && !chart) return { ok: true, value, diagnostics };
  if (
    comparison &&
    comparison.mode !== 'swipe' &&
    (scene.callouts.length || scene.mediaAnchors.length)
  )
    return fail(
      'CAPABILITY_UNSUPPORTED',
      ['comparison'],
      'An anchored annotation needs a single projection.',
      'Use swipe or move anchored annotations and media to a separate scene.',
    );
  const layerIds = viewLayerIds(authored);
  const view = comparison ? 'comparison' : 'chart';
  if (
    typeof basemap === 'string' ||
    basemap.projection !== 'mercator' ||
    (comparison && comparison.mode !== 'swipe' && basemap.provider !== 'none')
  )
    return fail(
      'CAPABILITY_UNSUPPORTED',
      [view],
      'This view needs Mercator. Synchronized and fixed panels require local flat context.',
      'Use a format 0.2 Mercator basemap with provider none, or use swipe for terrain.',
    );
  if (
    scene.camera.pitch ||
    scene.motion.camera.keyframes[0]?.pitch ||
    scene.motion.camera.keyframes.length !== 1 ||
    scene.motion.layers.length ||
    scene.controls.length
  )
    return fail(
      'CAPABILITY_UNSUPPORTED',
      [scene.controls.length ? 'controls' : scene.camera.pitch ? 'camera' : 'motion'],
      'This view needs a fixed top-down camera and static marks.',
      'Set pitch to zero and remove camera moves, layer tracks and controls.',
    );
  for (const [index, layer] of scene.layers.entries()) {
    const ids = { layerId: layer.authoredLayerId, sourceId: layer.sourceId };
    if (layer.filter)
      return {
        ok: false,
        diagnostics: [viewFilterDiagnostic(sceneIndex, index, { sceneId: scene.id, ...ids })],
      };
    if (
      !layerIds.includes(layer.authoredLayerId) &&
      (layer.attribute || layer.scaleId || !['point', 'line', 'fill'].includes(layer.technique))
    )
      return fail(
        'REFERENCE_AMBIGUOUS',
        ['layers', index],
        'Unassigned thematic layer in a linked scene.',
        'Use only constant point, line and fill context outside the named series.',
        ids,
      );
  }

  const series: Observations['series'] = [];
  const stations = new Map<string, { identity: unknown; at: [number, number] }>();
  const labels = new Map<string, string>();
  const selected = new Set(chart?.featureIds);
  let scaleId: string | undefined;
  let quantity: string | undefined;
  let identityColumn: string | undefined;
  for (const [i, layerId] of layerIds.entries()) {
    const path = comparison ? ['comparison', 'panels', i, 'layerId'] : ['chart', 'layerIds', i];
    const layer = scene.layers.find((l) => l.authoredLayerId === layerId);
    if (!layer)
      return fail('REFERENCE_MISSING', path, 'Missing view layer.', 'Use a layer in this scene.', {
        layerId,
      });
    const { sourceId, attribute } = layer;
    const ids = { layerId, sourceId };
    if (layer.technique !== 'graduated-symbol' || layer.geometry !== 'point' || !attribute)
      return fail(
        'CAPABILITY_UNSUPPORTED',
        path,
        'Only graduated points support linked views.',
        'Use a graduated-symbol layer encoding a ratio quantity by size.',
        ids,
      );
    const scale = scales.find((s) => s.id === layer.scaleId);
    if (
      scale?.kind !== 'numeric-size' ||
      scale.domain[0] !== 0 ||
      scale.radiusRange[0] !== 0 ||
      (scaleId && scaleId !== scale.id)
    )
      return fail(
        'SCALE_INCONSISTENT',
        path,
        'The observations do not share one zero-based size mapping.',
        'Bind all layers to one size scale from zero.',
        ids,
      );
    scaleId = scale.id;
    if (series.some((s) => s.sourceId === sourceId))
      return fail(
        'REFERENCE_AMBIGUOUS',
        path,
        'Two series name the same unfiltered source and quantity.',
        'Use a distinct data source for each observation.',
        ids,
      );
    const resource = project.project.resources.data.find((r) => r.id === sourceId)!;
    const declaration = resource.attributes.find((a) => a.name === attribute)!;
    const denominator = declaration.denominator;
    const key = JSON.stringify([
      attribute,
      declaration.unit,
      declaration.level,
      denominator?.sourceId,
      denominator?.attribute,
      denominator?.unit,
    ]);
    if (quantity && quantity !== key)
      return fail(
        'MEASUREMENT_INCOMPATIBLE',
        path,
        'The quantity or denominator differs across observations.',
        'Use the same attribute, unit, measurement level and denominator.',
        ids,
      );
    quantity = key;
    const period =
      project.design.sharedScales
        .find((s) => s.id === scale.id)
        ?.members.find((m) => m.sceneId === scene.id && m.layerId === layerId)?.observationLabel ??
      resource.observationLabel;
    if (
      !period?.trim() ||
      series.some((s) => s.observationLabel.trim() === period.trim()) ||
      (resource.observationLabel && period !== resource.observationLabel)
    )
      return fail(
        'VALUE_INVALID',
        path,
        'Missing, conflicting or repeated observation label.',
        'Give each series a distinct observationLabel matching its source.',
        ids,
      );

    const identifiers = resource.attributes.filter((a) => a.role === 'identifier');
    const identifier = identifiers[0]?.name;
    if (layerIds.length > 1 && (identifiers.length !== 1 || (i && identifier !== identityColumn)))
      return fail(
        'REFERENCE_AMBIGUOUS',
        path,
        'Source-scoped IDs cannot establish identity across observations.',
        'Declare one common identifier attribute on every source.',
        ids,
      );
    identityColumn = identifier;
    const labelAttribute = chart && 'labelAttribute' in chart ? chart.labelAttribute : undefined;
    if (
      labelAttribute &&
      !resource.attributes.some((a) => a.name === labelAttribute && a.observedType === 'string')
    )
      return fail(
        'REFERENCE_MISSING',
        ['chart', 'labelAttribute'],
        'The feature label is not a declared string attribute.',
        'Declare the label attribute on each source or supply labels keyed by feature ID.',
        ids,
      );

    const points: Observations['series'][number]['points'] = [];
    const matched = new Set<string>();
    const identities = new Set<unknown>();
    if (!features.get(sourceId)?.length)
      return fail(
        'REFERENCE_MISSING',
        path,
        'The series has no observations.',
        'Use a source containing matched points.',
        ids,
      );
    for (const feature of features.get(sourceId) ?? []) {
      const { id: featureId, properties } = feature;
      const target = { ...ids, featureId };
      const measure = properties[attribute];
      const positions = featurePoints(project, sourceId, feature);
      const at = positions[0];
      if (
        !at ||
        positions.length !== 1 ||
        typeof measure !== 'number' ||
        !Number.isFinite(measure) ||
        measure < 0
      )
        return fail(
          'VALUE_INVALID',
          path,
          'A linked mark lacks a single point or a finite nonnegative value.',
          'Supply one point with an observed magnitude for each feature.',
          target,
        );
      const identity = identifier ? properties[identifier] : undefined;
      const previous = stations.get(featureId);
      if (
        layerIds.length > 1 &&
        (identities.has(identity) ||
          !(typeof identity === 'string'
            ? identity.trim()
            : typeof identity === 'number' && Number.isSafeInteger(identity)))
      )
        return fail(
          'REFERENCE_AMBIGUOUS',
          path,
          'Missing or ambiguous identifier.',
          'Use distinct nonempty identifier values within each source.',
          target,
        );
      identities.add(identity);
      if (i && !previous)
        return fail(
          'REFERENCE_MISSING',
          path,
          'Unpaired observation.',
          'Match every feature ID across series.',
          target,
        );
      if (
        previous &&
        (previous.identity !== identity || previous.at[0] !== at[0] || previous.at[1] !== at[1])
      )
        return fail(
          'REFERENCE_AMBIGUOUS',
          path,
          'A repeated feature ID has conflicting identity or location.',
          'Verify the identifier and coordinates in both sources.',
          target,
        );
      stations.set(featureId, { identity, at });
      matched.add(featureId);
      if (chart && selected.has(featureId)) {
        const label =
          'labels' in chart ? chart.labels[featureId] : properties[chart.labelAttribute];
        if (
          typeof label !== 'string' ||
          !label.trim() ||
          (labels.has(featureId) && labels.get(featureId) !== label)
        )
          return fail(
            'VALUE_INVALID',
            ['chart', 'featureIds', chart.featureIds.indexOf(featureId)],
            'Missing or conflicting row label.',
            'Provide one readable, consistent label per feature.',
            target,
          );
        labels.set(featureId, label);
      }
      points.push({ featureId, at, value: measure });
    }
    for (const [index, featureId] of (chart?.featureIds ?? []).entries())
      if (!matched.has(featureId))
        return fail(
          'REFERENCE_MISSING',
          ['chart', 'featureIds', index],
          'Chart target is absent.',
          'Choose an observed feature present in all series.',
          { ...ids, featureId },
        );
    for (const featureId of stations.keys())
      if (!matched.has(featureId))
        return fail(
          'REFERENCE_MISSING',
          path,
          'Missing paired feature.',
          'Match every feature ID across series.',
          { ...ids, featureId },
        );
    series.push({
      runtimeLayerId: layer.runtimeId,
      sourceId,
      attribute,
      observationLabel: period,
      ...(resource.featureId.method === 'property' && {
        featureIdProperty: resource.featureId.property,
      }),
      points,
    });
  }
  value.observations = { scaleId: scaleId!, series };
  if (comparison) {
    const panels = comparison.panels.map(({ id }, i) => ({
      id,
      runtimeLayerId: series[i]!.runtimeLayerId,
    }));
    value.comparison = { ...comparison, panels };
  }
  if (chart) {
    const rows = chart.featureIds.map((featureId) => ({
      featureId,
      label: labels.get(featureId)!,
    }));
    value.chart =
      chart.kind === 'sparkline'
        ? { kind: chart.kind, rows, orderLabel: chart.orderLabel }
        : { kind: chart.kind, rows };
  }
  return { ok: true, value, diagnostics };
}
