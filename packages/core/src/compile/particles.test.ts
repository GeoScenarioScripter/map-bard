import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STAGE1_CAPABILITIES } from '@mapbard/knowledge';
import { parseCompiled, StoryV2Schema, type ParticleSource, type Result } from '@mapbard/schema';
import { loadProjectV2 } from '../project/format-v2.js';
import { compileProject } from './compile.js';
import { assignReaches, particleRoute } from './particles-route.js';

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.value;
}

async function fixture() {
  const root = resolve('../../fixtures/v3-foundation');
  const project = unwrap(await loadProjectV2(root + '/project'));
  const story = StoryV2Schema.parse(
    JSON.parse(readFileSync(root + '/story-particles.json', 'utf8')),
  );
  for (const [i, scene] of project.narrative.scenes.entries()) {
    scene.layers = story.scenes[i]!.layers.map(({ sourceId, ...layer }) => ({
      ...layer,
      id: 'line',
      dataSourceId: sourceId,
    }));
  }
  const [a, b] = project.narrative.scenes.map((s) => s.layers[0]!);
  const points = (id: string) =>
    (
      project.dataMap[id] as {
        features: {
          id: string;
          geometry: { coordinates: number[] };
          properties: { reading: number | null };
        }[];
      }
    ).features;
  return {
    a: a!,
    b: b!,
    first: points('first'),
    second: points('second'),
    project,
    compile: () => {
      for (const id of ['first', 'second']) {
        const bytes = new TextEncoder().encode(JSON.stringify(project.dataMap[id]));
        const digest = 'sha256:' + createHash('sha256').update(bytes).digest('hex');
        project.dataBytes.find((e) => e.id === id)!.bytes = bytes;
        project.project.resources.data.find((e) => e.id === id)!.sha256 = digest;
        project.input.resources.find((e) => e.id === id)!.sha256 = digest;
      }
      return compileProject(project, STAGE1_CAPABILITIES);
    },
  };
}

describe('particle paths', () => {
  it('chains unordered parts, records gaps in metres and clips through bends after reversing', () => {
    const path = particleRoute(
      [
        [
          [
            [0.04, 0],
            [0.03, 0],
          ],
          [
            [0, 0],
            [0.01, 0.01],
            [0.02, 0],
          ],
        ],
      ],
      true,
    )!;
    expect(path.bridges).toHaveLength(1);
    expect(path.bridges[0]!.fromMeters).toBeCloseTo(1113.2);
    expect(path.bridges[0]!.toMeters).toBeCloseTo(2226.4);
    const clipped = path.clip({ fromMeters: 556.6, toMeters: path.totalMeters });
    expect(clipped.slice(1)).toEqual([
      [0.03, 0],
      [0.02, 0],
      [0.01, 0.01],
      [0, 0],
    ]);
    expect(clipped[0]![0]).toBeCloseTo(0.035);
  });
  it('preserves a single line shorter than the multipart junction tolerance', () => {
    const route = particleRoute(
      [
        [
          [
            [0, 0],
            [0.0001, 0],
          ],
        ],
      ],
      false,
    );
    expect(route?.totalMeters).toBeCloseTo(11.132);
  });
  it('assigns nearest, preceding and following readings by travel distance, leaving unsupported ends blank', () => {
    const path = particleRoute(
      [
        [
          [
            [0, 0],
            [0.01, 0],
          ],
        ],
      ],
      false,
    )!;
    const gauges = [path.project('b', [0.008, 0]), path.project('a', [0.002, 0.001])];
    expect(gauges[1]!.offsetMeters).toBeCloseTo(110.54);
    for (const [rule, expected] of [
      ['nearest-gauge', [0, 50, 100]],
      ['upstream-gauge', [20, 80, 100]],
      ['downstream-gauge', [0, 20, 80]],
    ] as const) {
      const rows = assignReaches(rule, gauges, path.totalMeters)!;
      expect(rows.map((r) => r.observationId)).toEqual(['a', 'b']);
      expect(
        [rows[0]!.fromMeters, rows[0]!.toMeters, rows[1]!.toMeters].map((d) =>
          Math.round((d * 100) / path.totalMeters),
        ),
      ).toEqual(expected);
    }
  });
});

describe('particle compilation', () => {
  it('joins reordered gauges by ID, preserves seed and slots, and uses the first zoom', async () => {
    const { second, compile } = await fixture();
    second.reverse();
    const story = unwrap(parseCompiled(unwrap(compile())));
    const [a, b] = story.derived as ParticleSource[];
    expect(b!.inputs.map((i) => i.sourceId)).toEqual(['path', 'second', 'first']);
    expect(
      b!.data.features.map((f) => [
        f.properties.beforeValue,
        f.properties.value,
        f.properties.slots,
      ]),
    ).toEqual([
      [4, 2, 4],
      [2, 0, 4],
    ]);
    expect(b!.data.features.map((f) => f.properties.seed)).toEqual(
      a!.data.features.map((f) => f.properties.seed),
    );
    const layer = story.scenes[1]!.layers[0]!;
    expect(layer.particles).toMatchObject({
      domain: [0, 4],
      referenceZoom: 12,
      fromRuntimeId: story.scenes[0]!.layers[0]!.runtimeId,
    });
    expect(story.scenes[1]!.motion.layers.map((t) => t.property)).toEqual(
      expect.arrayContaining(['phase', 'morph']),
    );
  });
  it('shares a later peak and respects authored labels and units', async () => {
    const { project, second, compile } = await fixture();
    second[1]!.properties.reading = 20;
    for (const source of project.project.resources.data.filter((s) =>
      ['first', 'second'].includes(s.id),
    )) {
      source.attributes[0]!.label = 'Mean discharge';
      source.attributes[0]!.unit = 'ft^3/s';
    }
    for (const scene of unwrap(compile()).scenes) {
      const p = scene.layers[0]!.particles!;
      expect(p.domain).toEqual([0, 20]);
      expect(p.legend).toContain('Mean discharge (ft³/s)');
      expect(p.legend).toContain('illustrative');
    }
  });
  it('preserves zero, leaves null readings blank and warns on uncovered fractions', async () => {
    const { project, a, first, compile } = await fixture();
    delete project.narrative.scenes[1]!.layers[0]!.transition;
    a.particles!.density.reaches = [
      { from: 0, to: 0.3, observation: 'east' },
      { from: 0.4, to: 1, observation: 'west' },
    ];
    first[0]!.properties.reading = 0;
    first[1]!.properties.reading = null;
    const result = compile();
    const story = unwrap(result);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({ severity: 'warning', code: 'VALUE_INVALID' }),
    );
    expect(story.scenes[0]!.layers[0]!.particles!.domain).toEqual([0, 0]);
    expect(
      (story.derived[0] as ParticleSource).data.features.map((f) => f.properties.value),
    ).toEqual([0]);
  });
  it('diagnoses ambiguous projections, moved boundaries and missing readings', async () => {
    const { second, compile } = await fixture();
    second[1]!.geometry.coordinates = [-0.01, 0.003];
    expect(compile().diagnostics.some((d) => d.code === 'REFERENCE_AMBIGUOUS')).toBe(true);
    second[1]!.geometry.coordinates = [0, 0];
    expect(compile().diagnostics.some((d) => d.code === 'MEASUREMENT_INCOMPATIBLE')).toBe(true);
    second[1]!.geometry.coordinates = [0.01, 0];
    second[1]!.properties.reading = null;
    expect(compile()).toMatchObject({ ok: false });
    second[1]!.properties.reading = -2;
    expect(compile().diagnostics.some((d) => d.code === 'VALUE_INVALID')).toBe(true);
  });
  it('derives distinct phase durations from the longest reach and speed', async () => {
    const { a, compile } = await fixture();
    const durations = ['slow', 'medium', 'fast'].map((speed) => {
      a.particles!.speed = speed as 'slow' | 'medium' | 'fast';
      return unwrap(compile()).scenes[0]!.motion.layers.find((t) => t.property === 'phase')!
        .durationMs;
    });
    expect(durations).toEqual([3884, 1942, 971]);
  });
  it('charges a linked allocation once and enforces the story cap across independent layers', async () => {
    const { a, b, compile } = await fixture();
    a.particles!.spacingAtMaxPx = b.particles!.spacingAtMaxPx = 0.004;
    expect(compile().ok).toBe(true);
    delete b.transition;
    b.particles!.spacingAtMaxPx = 0.008;
    expect(compile().diagnostics).toContainEqual(
      expect.objectContaining({
        code: 'BUDGET_EXCEEDED',
        ids: expect.objectContaining({ sceneId: 'second', layerId: b.id }),
        path: ['scenes', 1, 'layers', 0, 'particles', 'spacingAtMaxPx'],
      }),
    );
  });
});
