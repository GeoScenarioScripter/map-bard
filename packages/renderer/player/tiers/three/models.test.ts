import { describe, it, expect, vi } from 'vitest';
import {
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Scene,
  Vector3,
  type InstancedMesh,
  type Object3D,
  type MeshLambertMaterial,
  type DataTexture,
  type WebGLRenderer,
  type DirectionalLight,
  type HemisphereLight,
} from 'three';
import type { DrawFactory } from './three-tier.js';
import { models } from './models.js';
import { addLights } from './lights.js';

function fixture() {
  const scene = new Group();
  const material = new MeshStandardMaterial({ opacity: 0.75 });
  const tower = new Mesh(new BoxGeometry(4, 80, 4).translate(0, 40, 0), material);
  tower.userData.mapbard = { heightM: 80 };
  const nacelle = new Mesh(new BoxGeometry(2, 2, 8), material);
  nacelle.position.set(0, 80, 0);
  const rotor = new Group();
  rotor.position.set(0, 80, 4);
  rotor.userData.mapbard = { diameterM: 116 };
  const blade = new Mesh(new BoxGeometry(1, 58, 1).translate(0, 29, 0), material);
  rotor.add(blade);
  tower.add(nacelle, rotor);
  scene.add(tower);
  const associations = new Map<Object3D, { nodes: number }>([
    [tower, { nodes: 1 }],
    [rotor, { nodes: 3 }],
  ]);
  const points = [
    { key: 1, height: 65, span: 70.5 },
    { key: 2, height: 117, span: 158 },
  ];
  let sample!: (heights: number[]) => void;
  const input = {
    layer: {
      model: {
        assetId: 'test',
        headingDegrees: 90,
        featureIds: ['1', '2'],
        featureIdProperty: 'key',
        parts: [
          { nodeIndex: 1, name: 'tower', attribute: 'height', dimension: 'height' },
          { nodeIndex: 3, name: 'rotor', attribute: 'span', dimension: 'diameter', spinAxis: 'z' },
        ],
      },
    },
    data: {
      features: [
        { properties: { key: 0 } },
        ...points.map((properties, i) => ({ properties, geometry: { coordinates: [i, -2] } })),
      ],
    },
    signal: new AbortController().signal,
    load: async () => ({ scene, parser: { associations } }),
    sample: vi.fn((_points, receive) => {
      sample = receive;
    }),
    origin: { position: ([x, y]: number[], z: number) => ({ x, y, z, k: 1 }) },
  } as unknown as Parameters<DrawFactory>[0];
  return { input, points, terrain: (values: number[]) => sample(values), blade, rotor, material };
}

describe('true-scale models', () => {
  it('grounds two sizes, preserving independent rotor span and a heading-relative pivot through DEM updates', async () => {
    const { input, points, terrain } = fixture();
    const draw = await models(input);
    const meshes = draw.group.children as InstancedMesh[];
    expect(meshes.map((m) => m.count)).toEqual([0, 0, 0]);
    expect(input.sample).toHaveBeenCalledWith(
      [
        [0, -2],
        [1, -2],
      ],
      expect.any(Function),
      input.signal,
    );
    for (const heights of [
      [0, 0],
      [140, -5],
    ]) {
      terrain(heights);
      expect(meshes.map((m) => m.count)).toEqual([2, 2, 2]);
      for (const [i, { height, span }] of points.entries()) {
        const transform = (index: number, y = 0) => {
          const matrix = new Matrix4();
          meshes[index]!.getMatrixAt(i, matrix);
          return new Vector3(0, y, 0).applyMatrix4(matrix);
        };
        const z = heights[i]!;
        expect(transform(0).toArray()).toEqual([i, -2, z]);
        expect(transform(0, 80).z).toBeCloseTo(z + height);
        expect(transform(1).toArray()).toEqual([i, -2, z + height]);
        expect(transform(2).toArray()).toEqual([i + 4, -2, z + height]);
        expect(transform(2, 58).z).toBeCloseTo(z + height + span / 2);
      }
    }
    draw.dispose();
  });
  it('projects scale, spindle motion and terrain into CSS pixels on demand', async () => {
    const { input, terrain } = fixture();
    // Project east and up at two CSS pixels per physical metre.
    input.layer.model!.headingDegrees = 0;
    input.layer.runtimeId = 'farm';
    const draw = await models(input);
    const projection = new Matrix4().set(
      0.01,
      0,
      0,
      0,
      0,
      0,
      0.01,
      -0.95,
      0,
      0.01,
      0,
      0,
      0,
      0,
      0,
      1,
    );
    const boxes = () => draw.modelBounds!(projection, 400, 400);
    expect(boxes()).toEqual([]);
    terrain([0, 0]);
    const [west, east] = boxes();
    expect(west).toMatchObject({ layerId: 'farm', featureId: '1' });
    expect(west!.height).toBeCloseTo((65 + 70.5 / 2) * 2);
    expect(east!.height).toBeCloseTo((117 + 158 / 2) * 2);
    terrain([10, 20]);
    expect(boxes()[0]!.y).toBeCloseTo(west!.y - 20);
    const state = { visible: true, baseOpacity: 1, factor: 1, morph: 1, phase: 0.25 };
    draw.update({ ...state, opacity: 1 });
    expect(boxes()[0]!.width).toBeCloseTo((70.5 / 2 + 2) * 2);
    draw.update({ ...state, opacity: 0 });
    expect(boxes()).toEqual([]);
    draw.update({ ...state, opacity: 1 });
    projection.elements[12] = 4;
    expect(boxes()).toEqual([]);
    projection.elements[12] = 0;
    projection.elements[15] = -1;
    expect(boxes()).toEqual([]);
    draw.dispose();
  });
  it('animates around the joint without uploading matrices per tick and only disposes owned resources', async () => {
    const { input, terrain, blade, material } = fixture();
    const draw = await models(input);
    terrain([1, 2]);
    const mesh = draw.group.children[2] as InstancedMesh<Mesh['geometry'], MeshLambertMaterial>;
    const shader = {
      uniforms: {},
      vertexShader: '#include <defaultnormal_vertex>\n#include <project_vertex>',
    };
    mesh.material.onBeforeCompile(
      shader as Parameters<MeshLambertMaterial['onBeforeCompile']>[0],
      {} as WebGLRenderer,
    );
    expect(shader.vertexShader).toContain('gl_InstanceID');
    const { mbPivots, mbPhase, mbAxes } = shader.uniforms as {
      mbPivots: { value: DataTexture };
      mbPhase: { value: number };
      mbAxes: { value: Vector3[] };
    };
    const dispose = [mbPivots.value, mesh.material, mesh].map((v) => vi.spyOn(v, 'dispose'));
    const borrowed = [material, blade.geometry].map((v) => vi.spyOn(v, 'dispose'));
    expect(Array.from(mbPivots.value.image.data)).toEqual([4, -2, 66, 0, 5, -2, 119, 0]);
    expect(mbAxes.value[0]!.x).toBeCloseTo(1);
    const version = mesh.instanceMatrix.version;
    const state = { visible: true, baseOpacity: 1, factor: 1, morph: 1 };
    draw.update({ ...state, phase: 0.25, opacity: 0.5 });
    expect(mbPhase.value).toBeCloseTo(Math.PI / 2);
    expect(mesh.material.opacity).toBe(0.375);
    expect(mesh.material.transparent).toBe(true);
    draw.update({ ...state, phase: 0, opacity: 1 });
    expect(mesh.material.transparent).toBe(false);
    expect(mbPhase.value).toBe(0);
    expect(mesh.instanceMatrix.version).toBe(version);
    draw.dispose();
    for (const spy of dispose) expect(spy).toHaveBeenCalledTimes(1);
    for (const spy of borrowed) expect(spy).not.toHaveBeenCalled();
  });
  it('uses physical bounding dimensions without extras and diagnoses impossible dimensions', async () => {
    const { input, terrain, rotor } = fixture();
    delete rotor.userData.mapbard;
    const draw = await models(input);
    terrain([0, 0]);
    const matrix = new Matrix4();
    (draw.group.children[2] as InstancedMesh).getMatrixAt(0, matrix);
    expect(new Vector3(0, 58, 0).applyMatrix4(matrix).z).toBeCloseTo(65 + 70.5);
    draw.dispose();
    rotor.userData.mapbard = { diameterM: 0 };
    await expect(models(input)).rejects.toThrow(/Invalid reference diameterM/);
  });
  it('maps a compass light to a directional and constant hemisphere contribution', () => {
    const scene = new Scene();
    addLights(scene, { azimuth: 90, altitude: 30, intensity: 0.4, color: '#e3e3e3' });
    const [sun, sky] = scene.children as [DirectionalLight, HemisphereLight];
    expect(sun.position.x).toBeCloseTo(Math.sqrt(0.75));
    expect(sun.position.y).toBeCloseTo(0);
    expect(sun.position.z).toBeCloseTo(0.5);
    expect(sun.intensity).toBeCloseTo(Math.PI * 1.15 * 0.4);
    expect(sky.intensity).toBeCloseTo(Math.PI * 0.6);
    expect(sky.groundColor.equals(sky.color)).toBe(true);
    expect(sky.color.equals(sun.color)).toBe(true);
  });
});
