import type {
  CalculationResult,
  Compiled,
  Diagnostic,
  EvidenceSpan,
  ValidatedProject,
} from '@mapbard/schema';
import type { CriticFeature, CriticInput } from './critic.js';

type Scene = Compiled['scenes'][number];
type Layer = Scene['layers'][number];
type Resource = ValidatedProject['project']['resources']['data'][number];
type Attribute = Resource['attributes'][number];

export function passesLayerFilter(layer: Layer, feature: CriticFeature): boolean {
  const filter = layer.filter;
  if (!filter) return true;
  if (!Object.hasOwn(feature.properties, filter.attribute)) return false;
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

// A morph's runtime source contains both old and new shapes. Look up the
// authored current observation for its measurement declaration and filter.
function measurement(project: ValidatedProject, layer: Layer) {
  const sourceId = layer.morph
    ? project.narrative.scenes
        .find((s) => s.id === layer.sceneId)
        ?.layers.find((l) => l.id === layer.authoredLayerId)?.dataSourceId
    : layer.sourceId;
  const source = project.project.resources.data.find((r) => r.id === sourceId);
  const attribute = source?.attributes.find((a) => a.name === layer.attribute);
  return { source, attribute };
}

function sceneFindings(input: CriticInput, scene: Scene, index: number): Diagnostic[] {
  const { compiled, project } = input;
  const findings: Diagnostic[] = [];
  const warn = (
    code: Diagnostic['code'],
    path: Diagnostic['path'],
    message: string,
    remedy: string,
    ids: Diagnostic['ids'] = {},
  ) =>
    findings.push({
      code,
      severity: 'warning',
      artifact: 'narrative',
      path: ['scenes', index, ...path],
      ids: { sceneId: scene.id, ...ids },
      message,
      remedy,
    });

  const { readerAgency, narrativeRole } = scene.discourse;
  const { process, relationship, mechanism } = scene.scenario ?? {};
  const mode = scene.comparison?.mode;
  const linkedChart = scene.chart && scene.observations;
  const controls = scene.controls.length > 0;
  if (readerAgency === 'open' && !controls && mode !== 'swipe' && mode !== 'synced' && !linkedChart)
    warn(
      'AGENCY_CONTROLS_MISSING',
      ['discourse', 'readerAgency'],
      'Open exploration has no interactive control.',
      'Add a layer control, swipe, synchronized maps or a linked chart, or choose guided reading.',
    );
  if (readerAgency === 'none' && controls)
    warn(
      'AGENCY_CONTROLS_MISSING',
      ['controls'],
      'The scene disables reader agency but offers layer controls.',
      'Remove the controls or allow guided or open reading.',
    );

  const hasScale = (scaleId: string) =>
    scene.layers.some((layer) =>
      [layer.scaleId, layer.colorScaleId, layer.heightScaleId].includes(scaleId),
    );
  const spans = (compiled.evidenceSpans ?? []).filter((span) =>
    span.surface === 'legend' ? hasScale(span.scaleId) : span.sceneId === scene.id,
  );
  const bound = (op: CalculationResult['op']) =>
    spans.some(
      (span) =>
        compiled.evidenceCatalog?.[span.calculationId]?.op === op &&
        (span.field === 'value' ||
          span.field === op ||
          (op === 'percent-change' && span.field === 'percent')),
    );
  const comparison = narrativeRole === 'compare' || relationship?.kind === 'comparison';
  if (
    comparison &&
    !mode &&
    !(linkedChart && linkedChart.series.length > 1) &&
    !scene.layers.some(
      (layer) => layer.technique === 'change' || layer.morph || layer.particles?.fromRuntimeId,
    ) &&
    !compiled.scales.some(
      (scale) =>
        hasScale(scale.id) &&
        scale.memberKeys.some((member) => member.sceneId === scene.id) &&
        scale.memberKeys.some((member) => member.sceneId !== scene.id),
    )
  )
    warn(
      'NARRATIVE_COMPARISON_UNENCODED',
      narrativeRole === 'compare' ? ['discourse', 'narrativeRole'] : ['scenario', 'relationship'],
      'The scene requests a comparison but provides no paired or shared encoding.',
      'Use a comparison view, multi-series chart, change, morph, linked particles or a scale shared across scenes.',
    );

  const kind = relationship?.kind;
  if (kind && kind !== 'comparison') {
    const encoded =
      kind === 'flow'
        ? scene.layers.some((layer) => ['arc', 'trip', 'flow-particles'].includes(layer.technique))
        : bound(kind) ||
          (kind === 'ratio' &&
            project &&
            scene.layers.some(
              (layer) => layer.attribute && measurement(project, layer).attribute?.denominator,
            ));
    if (!encoded)
      warn(
        'RELATIONSHIP_UNENCODED',
        ['scenario', 'relationship'],
        `The declared ${kind} relationship is missing from this scene.`,
        kind === 'flow'
          ? 'Show the flow with arcs, trips or particles.'
          : `Bind a ${kind} calculation to this scene or its legend.`,
      );
  }

  // 0.2 has no structured way to declare a temporal basis or an illustration.
  if (
    compiled.contractVersions.project === '0.3.0' &&
    !process?.illustrative &&
    !process?.temporalBasis
  ) {
    const paired = bound('change') || bound('percent-change');
    const dynamic = scene.layers.find(
      (layer) =>
        (layer.morph && !paired) ||
        layer.technique === 'flow-particles' ||
        (layer.technique === 'trip' && !layer.trip?.durationSeconds),
    );
    const supported =
      process?.kind === 'trend'
        ? bound('trend')
        : process?.kind === 'change'
          ? paired
          : scene.layers.some((layer) => layer.trip?.durationSeconds);
    if (dynamic || (process && !supported))
      warn(
        'PROCESS_EVIDENCE_INSUFFICIENT',
        ['scenario', 'process'],
        'The scene shows a process without a temporal basis or illustrative disclosure.',
        'Describe the observation periods in temporalBasis or disclose illustrative motion with illustrative set to true.',
        dynamic ? { layerId: dynamic.authoredLayerId } : {},
      );
  }
  if (mechanism === 'causal')
    warn(
      'QUALIFICATION_OMITTED',
      ['scenario', 'mechanism'],
      'The available observational calculations cannot establish a causal mechanism.',
      'Describe the association and its limitations, and set mechanism to association or descriptive.',
    );

  if (disconnected(input, scene))
    warn(
      'SPATIAL_EXTENT_DISCONNECTED',
      ['camera'],
      'The resting camera misses all active feature extents and annotation targets.',
      'Recenter or zoom out at the final camera position, or check layer filters and visibility.',
    );
  return findings;
}

// A calculation may appear on multiple surfaces. Report each ambiguous claim and each
// missing source qualification once per calculation, including legend-only bindings.
function evidenceFindings(input: CriticInput): Diagnostic[] {
  const { compiled, project } = input;
  if (!compiled.evidenceCatalog) return [];
  const findings: Diagnostic[] = [];
  const claims = new Map<string, EvidenceSpan>();
  for (const span of compiled.evidenceSpans ?? [])
    if (span.field === 'rank' || span.field === 'value') claims.set(span.calculationId, span);

  const qualifications = new Map(compiled.resources.map((r) => [r.id, r.qualification]));
  for (const source of project?.project.resources.data ?? [])
    if (source.attribution.qualification)
      qualifications.set(source.id, source.attribution.qualification);

  // Check the original station notes too, even if a trace lost both copies.
  const notes = new Map<string, Map<string, string>>();
  function rowNote(sourceId: string, featureId: string) {
    if (!notes.has(sourceId)) {
      const byId = new Map<string, string>();
      for (const row of input.features[sourceId] ?? []) {
        const note = row.properties.source_qualification;
        if (typeof note === 'string') byId.set(row.id, note);
      }
      notes.set(sourceId, byId);
    }
    return notes.get(sourceId)?.get(featureId);
  }

  for (const [calculationId, result] of Object.entries(compiled.evidenceCatalog)) {
    const span = claims.get(calculationId);
    const range = result.ambiguousRankRange;
    if (span && result.op === 'rank' && range && range[0] < range[1])
      findings.push({
        code: 'RANK_UNCERTAINTY_OVERLAP',
        severity: 'warning',
        artifact: 'compiled',
        path: ['evidenceCatalog', calculationId, 'rank'],
        ids: {
          calculationId,
          ...(span.surface === 'legend' ? { scaleId: span.scaleId } : { sceneId: span.sceneId }),
        },
        message: `Rank ${result.rank} is uncertain. Overlapping margins of error allow ranks ${range[0]}–${range[1]}.`,
        remedy:
          'Report the estimate and margin of error and explain the overlap instead of claiming a strict rank.',
      });
    const shown = new Set(result.qualifications.map((q) => q.trim()));
    const missing = new Set<string>();
    for (const { sourceId, featureId, qualification } of result.inputs) {
      const omitted = [
        qualifications.get(sourceId),
        qualification,
        featureId && rowNote(sourceId, featureId),
      ].find((q) => q?.trim() && !shown.has(q.trim()));
      if (!omitted || missing.has(sourceId)) continue;
      missing.add(sourceId);
      findings.push({
        code: 'QUALIFICATION_OMITTED',
        severity: 'warning',
        artifact: 'compiled',
        path: ['evidenceCatalog', calculationId, 'qualifications'],
        ids: { calculationId, sourceId, featureId },
        message: `The evidence for ${calculationId} omits a qualification from ${sourceId}.`,
        remedy:
          'Retain the source and observation qualifications when recomputing and publishing the calculation.',
        availableFacts: omitted,
      });
    }
  }
  return findings;
}

// Keep identity checks independent of array order. A source-scoped feature ID alone
// cannot establish an observation's identity in a second data resource.
function operand(
  input: CriticInput,
  source: Resource,
  ref: { sourceId: string; attribute: string },
) {
  const other = input.project?.project.resources.data.find((r) => r.id === ref.sourceId);
  const attribute = other?.attributes.find((a) => a.name === ref.attribute);
  if (
    !other ||
    !attribute ||
    attribute.role !== 'quantity' ||
    attribute.level !== 'ratio' ||
    attribute.observedType !== 'number'
  )
    return;
  if (ref.sourceId === source.id)
    return {
      unit: attribute.unit,
      read: (feature: CriticFeature) => feature.properties[ref.attribute],
    };

  const identifier = (resource: Resource) => {
    const keys = resource.attributes.filter((a) => a.role === 'identifier');
    return keys.length === 1 ? keys[0]!.name : undefined;
  };
  const key = identifier(source);
  if (!key || identifier(other) !== key) return;
  const rows = new Map<string, CriticFeature>();
  for (const resource of [source, other]) {
    const ids = new Set<unknown>();
    for (const row of input.features[resource.id] ?? []) {
      const id = row.properties[key];
      if ((typeof id !== 'string' && typeof id !== 'number') || id === '' || ids.has(id)) return;
      ids.add(id);
      if (resource === other) rows.set(row.id, row);
    }
  }
  return {
    unit: attribute.unit,
    read(feature: CriticFeature) {
      const row = rows.get(feature.id);
      if (row && row.properties[key] === feature.properties[key])
        return row.properties[ref.attribute];
    },
  };
}

function checkRatio(input: CriticInput, source: Resource, attribute: Attribute, layer: Layer) {
  const { numerator, denominator, multiplier = 1, name } = attribute;
  if (!denominator) return; // The compiler already rejects absent denominators.
  if (!numerator) return { reason: 'The denominator alone cannot verify a normalized value.' };
  if (
    attribute.additive ||
    [numerator, denominator].some((ref) => ref.sourceId === source.id && ref.attribute === name)
  )
    return { reason: 'The mapped quantity is additive or references itself.' };
  const top = operand(input, source, numerator);
  const bottom = operand(input, source, denominator);
  if (!top || !bottom || bottom.unit !== denominator.unit)
    return {
      reason:
        'The operands need ratio measurements, matching identifiers and a consistent denominator unit.',
    };

  for (const feature of input.features[source.id] ?? []) {
    const value = feature.properties[name];
    if (value == null || value === '' || !passesLayerFilter(layer, feature)) continue;
    const a = top.read(feature);
    const b = bottom.read(feature);
    const featureId = feature.id;
    if (
      typeof a !== 'number' ||
      !Number.isFinite(a) ||
      typeof b !== 'number' ||
      !Number.isFinite(b) ||
      b <= 0
    )
      return { featureId, reason: 'Missing or mismatched operands, or a nonpositive denominator.' };
    const expected = (a / b) * multiplier;
    if (
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      !Number.isFinite(expected) ||
      Math.abs(value - expected) > 1e-9 * Math.max(Math.abs(value), Math.abs(expected))
    )
      return {
        featureId,
        reason: `Expected ${a} / ${b} × ${multiplier} = ${expected}, found ${value}.`,
      };
  }
}

function denominatorFindings(input: CriticInput): Diagnostic[] {
  if (!input.project || input.compiled.contractVersions.project !== '0.3.0') return [];
  const data = input.project.project.resources.data;
  const findings: Diagnostic[] = [];
  for (const scene of input.compiled.scenes) {
    for (const layer of scene.layers) {
      if (!layer.attribute || layer.geometry !== 'polygon' || layer.technique === 'hexbin')
        continue;
      const { source, attribute: attr } = measurement(input.project, layer);
      if (!source || !attr?.denominator) continue;
      const authored =
        layer.morph &&
        input.project.design.scenes
          .find((s) => s.sceneId === scene.id)
          ?.layers.find((l) => l.layerId === layer.authoredLayerId);
      const problem = checkRatio(
        input,
        source,
        attr,
        authored ? { ...layer, filter: authored.filter } : layer,
      );
      if (!problem) continue;
      findings.push({
        code: 'DENOMINATOR_ARITHMETIC_MISMATCH',
        severity: 'error',
        artifact: 'project',
        path: [
          'resources',
          'data',
          data.indexOf(source),
          'attributes',
          source.attributes.indexOf(attr),
          'denominator',
        ],
        ids: {
          sceneId: scene.id,
          layerId: layer.authoredLayerId,
          sourceId: source.id,
          featureId: problem.featureId,
        },
        message: `Cannot verify polygon normalization of ${attr.name}. ${problem.reason}`,
        remedy:
          'Declare independent numerator and positive denominator columns, match feature identifiers, set the rate multiplier and supply the computed ratio. Use point symbols for raw counts.',
      });
    }
  }
  return findings;
}

// Conservative ground-plane frustum at the player's 1440 × 900 reference size.
// Only reject an extent if all vertices lie beyond a common edge. This keeps
// crossing lines and enclosing polygons even if no vertex is inside. Padding,
// terrain, 3D bounds and precise panel clips belong to projected visual QA.
function restFrame(compiled: Compiled, scene: Scene) {
  const camera = scene.comparison ? scene.camera : scene.motion.camera.final;
  const [lon, lat] = camera.center;
  const radians = Math.PI / 180;
  const bearing = (camera.bearing ?? 0) * radians;
  const pitch = (camera.pitch ?? 0) * radians;
  const world = 512 * 2 ** camera.zoom;
  const mercator = (latitude: number) =>
    Math.asinh(Math.tan(Math.min(85.051129, Math.max(-85.051129, latitude)) * radians)) /
    (2 * Math.PI);
  const origin = mercator(lat);

  function outside(lng: number, latitude: number) {
    const delta = lng - lon;
    const wrapped = delta - 360 * Math.round(delta / 360);
    // At low zoom the globe can show a whole hemisphere.
    if (
      typeof compiled.basemap === 'object' &&
      compiled.basemap.projection === 'globe' &&
      camera.zoom < 6
    ) {
      const cos =
        Math.sin(lat * radians) * Math.sin(latitude * radians) +
        Math.cos(lat * radians) * Math.cos(latitude * radians) * Math.cos(wrapped * radians);
      return cos < 0 ? 16 : 0;
    }
    const east = (wrapped * world) / 360;
    const north = (mercator(latitude) - origin) * world;
    const x = east * Math.cos(bearing) - north * Math.sin(bearing);
    const y = north * Math.cos(bearing) + east * Math.sin(bearing);
    const depth = 1 + (y * Math.sin(pitch)) / (1.5 * 900);
    if (depth <= 0) return 4;
    const vertical = y * Math.cos(pitch);
    return (
      (x < -720 * depth ? 1 : 0) |
      (x > 720 * depth ? 2 : 0) |
      (vertical < -450 * depth ? 4 : 0) |
      (vertical > 450 * depth ? 8 : 0)
    );
  }
  function mask(coordinates: unknown): number {
    if (!Array.isArray(coordinates)) return 31;
    if (typeof coordinates[0] === 'number' && typeof coordinates[1] === 'number')
      return outside(coordinates[0], coordinates[1]);
    let common = 31;
    for (const part of coordinates) {
      common &= mask(part);
      if (!common) break;
    }
    return common;
  }
  return (coordinates: unknown) => mask(coordinates) === 0;
}

function disconnected({ compiled, project }: CriticInput, scene: Scene): boolean {
  if (!scene.layers.length && !scene.annotations.length) return false;
  const intersects = restFrame(compiled, scene);
  if (
    scene.annotations.some((a) => intersects(a.at)) ||
    scene.callouts.some((c) => c.targets.some((t) => intersects(t.at)))
  )
    return false;
  for (const layer of scene.layers) {
    if (
      scene.controls.some(
        (c) => c.runtimeLayerId === layer.runtimeId && (c.default === false || c.default === 0),
      ) ||
      scene.motion.layers.some(
        (t) => t.runtimeLayerId === layer.runtimeId && t.property === 'opacity' && t.final === 0,
      ) ||
      layer.constant?.opacity === 0
    )
      continue;
    const series = scene.observations?.series.find((s) => s.runtimeLayerId === layer.runtimeId);
    if (series) {
      if (series.points.some((p) => intersects(p.at))) return false;
      continue;
    }
    const derived = compiled.derived.find((d) => d.id === layer.sourceId);
    if (derived) {
      if (
        derived.data.features.some((f) =>
          intersects((f.geometry as { coordinates?: unknown })?.coordinates),
        )
      )
        return false;
      continue;
    }
    const data = project?.dataMap[layer.sourceId];
    if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.features))
      return false; // Without raw geometry a disconnection cannot be established.
    const idMethod = project?.project.resources.data.find(
      (r) => r.id === layer.sourceId,
    )?.featureId;
    const ids = layer.model && new Set(layer.model.featureIds);
    for (const raw of data.features) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const { properties, geometry } = raw;
      if (
        !properties ||
        typeof properties !== 'object' ||
        Array.isArray(properties) ||
        !geometry ||
        typeof geometry !== 'object' ||
        Array.isArray(geometry)
      )
        continue;
      const id = String(idMethod?.method === 'property' ? properties[idMethod.property] : raw.id);
      if (ids && !ids.has(id)) continue;
      if (passesLayerFilter(layer, { id, properties }) && intersects(geometry.coordinates))
        return false;
    }
  }
  return true;
}

/** Deterministic checks over structured scene intent and bound evidence. */
export function scenarioCritic(input: CriticInput): Diagnostic[] {
  // Keep the original three-file contract's historical discourse semantics.
  if (input.compiled.contractVersions.project === '0.1.0') return [];
  return [
    ...input.compiled.scenes.flatMap((scene, index) => sceneFindings(input, scene, index)),
    ...denominatorFindings(input),
    ...evidenceFindings(input),
  ];
}
