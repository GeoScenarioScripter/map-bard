import type { RefinementCtx } from 'zod';
import type { Compiled } from './compiled.js';
import { PARTICLE_SLOT_LIMIT, type ParticleSource } from './particles.js';

type Layer = Compiled['scenes'][number]['layers'][number];
type Path = (string | number)[];
type Linked = { layer: Layer; source: ParticleSource; scene: number };

function compatible(previous: Linked, layer: Layer, source: ParticleSource): boolean {
  const p = previous.layer.particles!,
    next = layer.particles!;
  const a = previous.source.parameters,
    b = source.parameters;
  if (
    a.densitySourceId !== b.beforeSourceId ||
    a.reverse !== b.reverse ||
    a.attribute !== b.attribute ||
    a.totalMeters !== b.totalMeters ||
    JSON.stringify(a.path) !== JSON.stringify(b.path) ||
    JSON.stringify(a.rule) !== JSON.stringify(b.rule) ||
    p.unit !== next.unit ||
    p.referenceZoom !== next.referenceZoom ||
    p.spacingAtMaxPx !== next.spacingAtMaxPx ||
    p.domain[1] !== next.domain[1]
  )
    return false;
  const reaches = previous.source.data.features;
  return (
    reaches.length === source.data.features.length &&
    reaches.every((before, i) => {
      const after = source.data.features[i]!;
      const left = before.properties,
        right = after.properties;
      return (
        before.id === after.id &&
        left.observationId === right.observationId &&
        left.fromMeters === right.fromMeters &&
        left.toMeters === right.toMeters &&
        left.value === right.beforeValue &&
        left.slots === right.slots &&
        left.seed === right.seed &&
        JSON.stringify(before.geometry) === JSON.stringify(after.geometry)
      );
    })
  );
}

/** Validate direct publication callers as well as compiled artifacts read through parseCompiled. */
export function validateCompiledLayers(story: Compiled, ctx: RefinementCtx): void {
  const issue = (path: Path, message: string) => ctx.addIssue({ code: 'custom', path, message });
  const data = new Set(story.resources.filter((r) => r.kind === 'data').map((r) => r.id));
  const ids = new Set(story.resources.map((r) => r.id));
  const hashes = new Map(story.input.resources.map((r) => [r.id, r.sha256]));
  if (hashes.size !== story.input.resources.length || ids.size !== story.resources.length)
    issue(['resources'], 'Repeated resource ID.');
  const models = new Map(story.models?.map((m) => [m.id, m]));
  const images = new Set(
    story.resources.filter((row) => row.kind === 'image').map((row) => row.id),
  );
  story.resources.forEach((row, i) => {
    if (row.posterId && !images.has(row.posterId))
      issue(['resources', i, 'posterId'], 'Use an image for a video poster.');
  });
  const used = new Set<string>();
  story.models?.forEach(({ id, sha256 }, i) => {
    if (ids.has(id) || hashes.get(id) !== sha256 || (i > 0 && story.models![i - 1]!.id >= id))
      issue(['models', i], 'Models need unique sorted IDs with matching snapshot digests.');
  });
  const reaches = new Map<string, ParticleSource>();
  const usedReaches = new Set<string>();
  story.derived.forEach((source, index) => {
    const path = ['derived', index, 'inputs'];
    if (source.inputs.some((r) => !data.has(r.sourceId)))
      issue(path, 'Derived sources require data inputs.');
    if (source.kind !== 'particle-reaches') return;
    reaches.set(source.id, source);
    const p = source.parameters;
    const expected = new Set([p.densitySourceId, ...(p.beforeSourceId ? [p.beforeSourceId] : [])]);
    for (const ref of p.path) {
      const id = [...data]
        .filter((id) => ref.startsWith(id + '/'))
        .sort((a, b) => b.length - a.length)[0];
      if (!id || ref.length === id.length + 1)
        issue(path, 'Particle paths must reference registered data.');
      else expected.add(id);
    }
    if (
      source.inputs.length !== expected.size ||
      source.inputs.some((r) => !expected.delete(r.sourceId) || hashes.get(r.sourceId) !== r.sha256)
    )
      issue(path, 'Include each particle input once with its snapshot digest.');
  });
  const base = story.basemap;
  const globe = base !== 'neutral' && base.projection === 'globe';
  const terrain = base !== 'neutral' && 'terrain' in base && base.terrain;
  const previous = new Map<string, Linked>();
  const sceneIds = new Set<string>();
  let slots = 0;
  story.scenes.forEach((scene, si) => {
    const path = ['scenes', si];
    if (sceneIds.has(scene.id)) issue([...path, 'id'], 'Scene ID must be unique.');
    sceneIds.add(scene.id);
    const layers = new Map(scene.layers.map((layer) => [layer.runtimeId, layer]));
    if (layers.size !== scene.layers.length)
      issue([...path, 'layers'], 'Duplicate runtime layer ID.');
    const media = new Set(story.resources.filter((r) => r.kind !== 'data').map((r) => r.id));
    if ([...scene.media, ...scene.mediaAnchors].some((r) => !media.has(r.assetId)))
      issue([...path, 'media'], 'Scene media requires an image or video.');
    scene.layers.forEach((layer, li) => {
      const at = [...path, 'layers', li];
      const {
        model,
        particles,
        technique,
        backend,
        sourceId,
        authoredLayerId: id,
        runtimeId,
      } = layer;
      if (
        layer.sceneId !== scene.id ||
        runtimeId !== 'mb:' + scene.id.length + ':' + scene.id + ':' + id.length + ':' + id
      )
        issue([...at, 'runtimeId'], 'Inconsistent layer identity.');
      if ((backend !== 'maplibre' && globe) || (backend === 'deck' && terrain))
        issue([...at, 'backend'], 'Unsupported projection or terrain for this tier.');
      const source = reaches.get(sourceId);
      if (
        (technique === 'model') !== !!model ||
        (technique === 'flow-particles') !== !!particles ||
        !!particles !== !!source
      )
        issue(at, 'Technique, source and option blocks must agree.');
      if (backend !== 'three') return;
      if (
        story.contractVersions.project === '0.1.0' ||
        layer.column ||
        layer.morph ||
        layer.change ||
        layer.attribute ||
        layer.scaleId ||
        layer.colorScaleId ||
        layer.heightScaleId ||
        layer.outline ||
        layer.constant?.color !== undefined ||
        layer.constant?.radius !== undefined
      )
        issue(at, 'Three layers take only their own options and opacity in format 0.2 or later.');
      if (model) {
        used.add(model.assetId);
        const asset = models.get(model.assetId);
        if (!asset || !data.has(sourceId) || layer.geometry !== 'point')
          issue([...at, 'model'], 'Models need a registered model and point data.');
        else
          for (const part of model.parts) {
            const nodes = asset.profile.namedNodes.filter((node) => node.name === part.name);
            if (nodes.length !== 1 || nodes[0]!.index !== part.nodeIndex)
              issue(
                [...at, 'model', 'parts'],
                'Bind exactly one reachable node with matching name and index.',
              );
          }
      }
      if (particles && source) {
        usedReaches.add(source.id);
        if (layer.geometry !== 'line' || layer.filter)
          issue(at, 'Particles need unfiltered lines.');
        if (!!particles.fromRuntimeId !== !!source.parameters.beforeSourceId)
          issue(at, 'Supply the source and runtime ID of the previous layer together.');
        if (particles.fromRuntimeId) {
          const old = previous.get(particles.fromRuntimeId);
          if (!old || old.scene >= si || !compatible(old, layer, source))
            issue(
              [...at, 'particles', 'fromRuntimeId'],
              'Link a compatible particle layer from an earlier scene.',
            );
        }
        for (const { properties: r } of source.data.features) {
          if (Math.max(r.value, r.beforeValue ?? 0) > particles.domain[1])
            issue(at, 'Particle values exceed the shared domain.');
          if (!particles.fromRuntimeId) slots += r.slots;
        }
        previous.set(runtimeId, { layer, source, scene: si });
      }
    });
    scene.motion.layers.forEach((track, i) => {
      const layer = layers.get(track.runtimeLayerId);
      const property = track.property;
      const canSpin = layer?.particles || layer?.model?.parts.some((part) => part.spinAxis);
      if (
        !layer ||
        (property === 'phase' && !canSpin) ||
        (layer.backend === 'three' &&
          (track.stagger ||
            !(
              property === 'phase' ||
              property === 'opacity' ||
              (property === 'morph' && layer.particles?.fromRuntimeId)
            )))
      )
        issue([...path, 'motion', 'layers', i], 'Invalid layer track or target.');
    });
    scene.controls.forEach((control, i) => {
      const target = layers.get(control.runtimeLayerId);
      if (
        control.sceneId !== scene.id ||
        !target ||
        (target.backend === 'three' && control.property === 'radius') ||
        (control.property === 'opacity' &&
          scene.motion.layers.some(
            (t) => t.runtimeLayerId === control.runtimeLayerId && t.property === 'opacity',
          ))
      )
        issue(
          [...path, 'controls', i],
          'Control has an unsupported target or conflicts with a motion track.',
        );
    });
  });
  if (used.size !== models.size) issue(['models'], 'Only publish referenced models.');
  if (usedReaches.size !== reaches.size || slots > PARTICLE_SLOT_LIMIT)
    issue(['derived'], 'Use only referenced particle sources within the shared 50,000 slot limit.');
}
