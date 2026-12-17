// Test-only compiled probes. The production compiler continues to reject V3 draws.
function layer(sceneId, id, sourceId) {
  return {
    sceneId,
    authoredLayerId: id,
    runtimeId: 'mb:' + sceneId.length + ':' + sceneId + ':' + id.length + ':' + id,
    sourceId,
  };
}
function ramp(runtimeLayerId, property) {
  return {
    runtimeLayerId,
    property,
    ...(property === 'phase' ? { mode: 'loop', durationMs: 2400 } : { mode: 'scrub' }),
    range: [0, 1],
    keyframes: [
      { at: 0, value: 0, easing: 'linear' },
      { at: 1, value: 1, easing: 'linear' },
    ],
    final: 1,
  };
}
function addFlow(story, scene, prior) {
  const sourceId = 'reaches-' + scene.id;
  const before = prior?.layers.find((l) => l.particles);
  const readings = before ? [2, 0] : [4, 2];
  const halfLength = (40075016.686 / 360) * 0.01;
  const digests = new Map(story.input.resources.map((r) => [r.id, r.sha256]));
  story.derived.push({
    id: sourceId,
    kind: 'particle-reaches',
    inputs: ['path', scene.id, ...(prior ? [prior.id] : [])].map((sourceId) => ({
      sourceId,
      sha256: digests.get(sourceId),
    })),
    parameters: {
      path: ['path/channel'],
      reverse: false,
      rule: 'nearest-gauge',
      densitySourceId: scene.id,
      attribute: 'reading',
      ...(prior ? { beforeSourceId: prior.id } : {}),
      totalMeters: 2 * halfLength,
      bridges: [],
      gaugeOffsets: ['west', 'east'].map((observationId) => ({ observationId, offsetMeters: 0 })),
    },
    data: {
      type: 'FeatureCollection',
      features: ['west', 'east'].map((id, i) => ({
        type: 'Feature',
        id,
        geometry: {
          type: 'LineString',
          coordinates: [
            [(i - 1) * 0.01, 0],
            [i * 0.01, 0],
          ],
        },
        properties: {
          observationId: id,
          fromMeters: i * halfLength,
          toMeters: (i + 1) * halfLength,
          value: readings[i],
          ...(prior ? { beforeValue: [4, 2][i] } : {}),
          slots: 4,
          seed: i ? 0.5 : 0,
        },
      })),
    },
  });
  const flow = {
    ...layer(scene.id, 'flow', sourceId),
    geometry: 'line',
    technique: 'flow-particles',
    backend: 'three',
    particles: {
      domain: [0, 4],
      unit: 'units',
      referenceZoom: 12,
      spacingAtMaxPx: 14.56,
      speed: 'medium',
      legend: 'Synthetic density in units from zero. Speed is illustrative.',
      ...(before ? { fromRuntimeId: before.runtimeId } : {}),
    },
  };
  scene.layers.push(flow);
  scene.motion.layers.push(ramp(flow.runtimeId, 'phase'));
  if (prior) scene.motion.layers.push(ramp(flow.runtimeId, 'morph'));
}

export function buildFixture(base, { kind = 'particles', model, deckFirst = false } = {}) {
  const story = globalThis.structuredClone(base);
  if (kind === 'particles') {
    story.scenes.forEach((scene, i) => addFlow(story, scene, story.scenes[i - 1]));
    return story;
  }
  if (!model || !['mixed', 'models'].includes(kind))
    throw Error('Provide a loaded panel and choose models or mixed.');
  const {
    resource: { id, attribution },
    sha256,
    profile,
  } = model;
  if (!story.input.resources.some((r) => r.id === id && r.sha256 === sha256))
    throw Error('Register the panel in the project snapshot before compiling the ordinary story.');
  story.models = [{ id, attribution, sha256, profile }];
  for (const scene of story.scenes) {
    const bindings = ['west', 'east'].map((feature, i) => ({
      ...layer(scene.id, 'model-' + feature, 'points'),
      geometry: 'point',
      technique: 'model',
      backend: 'three',
      model: { assetId: id, headingDegrees: i * 90, parts: [], featureIds: [feature] },
    }));
    if (kind === 'mixed') {
      const arc = {
        ...layer(scene.id, 'arc', 'path'),
        geometry: 'line',
        technique: 'arc',
        backend: 'deck',
        arc: {
          origin: '#33aaff',
          destination: '#cc5500',
          greatCircle: false,
          height: 0.25,
          width: 4,
        },
      };
      if (deckFirst) bindings.unshift(arc);
      else bindings.push(arc);
    }
    scene.layers.push(...bindings);
  }
  return story;
}
