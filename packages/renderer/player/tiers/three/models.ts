import type { CompiledModelLayer } from '@mapbard/schema';
import {
  Box3,
  DataTexture,
  FloatType,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  NoColorSpace,
  RGBAFormat,
  Vector3,
  type MeshStandardMaterial,
  type Object3D,
} from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { projectModels } from './model-bounds.js';
import type { DrawFactory } from './three-tier.js';
import type { Location } from './elevation.js';

type Point = {
  id?: string | number;
  geometry: { coordinates: Location };
  properties: Record<string, number>;
};
type Part = CompiledModelLayer['parts'][number];

function selected(data: unknown, model: CompiledModelLayer) {
  // Publication validated unique IDs, source order, Point and all bound values.
  const points: Point[] = [];
  const key = model.featureIdProperty;
  for (const feature of (data as { features: Point[] }).features) {
    const id = key === undefined ? feature.id : feature.properties[key];
    if (String(id) === model.featureIds[points.length]) points.push(feature);
  }
  if (points.length !== model.featureIds.length) throw Error('Missing model points');
  return points;
}

/** glTF has +Y up and +Z forward. Heading increases clockwise from north. */
function heading(degrees: number) {
  const h = (degrees * Math.PI) / 180;
  const c = Math.cos(h),
    s = Math.sin(h);
  return new Matrix4().set(-c, 0, s, 0, s, 0, c, 0, 0, 1, 0, 0, 0, 0, 0, 1);
}

type Joint = {
  part: Part;
  frame: Matrix4;
  inverse: Matrix4;
  reference: number;
  spin?: { index: number; axis: Vector3 };
};

// A frame is rigid, so metre lengths are measured after GLB transforms,
// including scale added by a quantizer. Keep the original node pivot.
function joint(node: Object3D, part: Part): Joint {
  const frame = new Matrix4().extractRotation(node.matrixWorld).copyPosition(node.matrixWorld);
  const inverse = frame.clone().invert();
  const field = part.dimension + 'M';
  let reference: unknown = node.userData.mapbard?.[field];
  const bounds = new Box3();
  node.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const geometry = child.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    bounds.union(
      geometry.boundingBox
        .clone()
        .applyMatrix4(new Matrix4().multiplyMatrices(inverse, child.matrixWorld)),
    );
  });
  if (bounds.isEmpty()) throw Error('Empty model part: ' + part.name);
  if (reference === undefined) {
    const size = bounds.getSize(new Vector3());
    reference = part.dimension === 'height' ? size.y : Math.max(size.x, size.y, size.z);
  }
  if (typeof reference !== 'number' || !Number.isFinite(reference) || reference <= 0)
    throw Error('Invalid reference ' + field + ' for ' + part.name);
  return { part, frame, inverse, reference };
}

// A nested binding follows its parent's resized attachment point but
// retains its own measured length. Unbound geometry inherits the scale.
function fit(chain: Joint[], point: Point, record: (index: number, pivot: Vector3) => void) {
  const fitted = new Matrix4();
  for (const { part, frame, inverse, reference, spin } of chain) {
    const pivot = new Vector3().setFromMatrixPosition(frame).applyMatrix4(fitted);
    if (spin) record(spin.index, pivot);
    const k = point.properties[part.attribute]! / reference;
    fitted
      .copy(frame)
      .setPosition(pivot)
      .scale(part.dimension === 'height' ? new Vector3(1, k, 1) : new Vector3(k, k, k))
      .multiply(inverse);
  }
  return fitted;
}

type Spin = NonNullable<Joint['spin']>;

// Rotate positions and normals in the same local east/north/up frame after
// instance scaling. Each spinning ancestor has its own pivot. The texture is
// populated on placement, never on a phase tick. The camera is projection-only.
function animate(
  material: MeshLambertMaterial,
  phase: { value: number },
  pivots: DataTexture,
  spins: Spin[],
) {
  material.customProgramCacheKey = () => 'model-spin-' + spins.length;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.mbPhase = phase;
    shader.uniforms.mbPivots = { value: pivots };
    shader.uniforms.mbAxes = { value: spins.map((s) => s.axis) };
    shader.uniforms.mbRows = { value: spins.map((s) => s.index) };
    shader.vertexShader =
      `
      uniform float mbPhase;
      uniform highp sampler2D mbPivots;
      uniform vec3 mbAxes[${spins.length}];
      uniform int mbRows[${spins.length}];
      vec3 spin(vec3 v, vec3 axis, float c, float s) {
        return v*c + cross(axis,v)*s + axis*dot(axis,v)*(1.0-c);
      }
    ` +
      shader.vertexShader
        .replace(
          '#include <defaultnormal_vertex>',
          `
       #include <defaultnormal_vertex>
       float c=cos(mbPhase), s=sin(mbPhase);
       for(int i=0;i<${spins.length};i++) {
         transformedNormal=spin(transformedNormal,mbAxes[i],c,s);
       }
    `,
        )
        .replace(
          '#include <project_vertex>',
          `
       vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
       int w=textureSize(mbPivots,0).x;
       for(int i=0;i<${spins.length};i++) {
         int n=mbRows[i]+gl_InstanceID;
         vec3 pivot=texelFetch(mbPivots,ivec2(n%w,n/w),0).xyz;
         mvPosition.xyz=pivot+spin(mvPosition.xyz-pivot,mbAxes[i],c,s);
       }
       mvPosition=modelViewMatrix*mvPosition;
       gl_Position=projectionMatrix*mvPosition;
    `,
        );
  };
}

function rig(gltf: GLTF, model: CompiledModelLayer, orientation: Matrix4) {
  gltf.scene.updateMatrixWorld(true);
  const nodes = new Map<number, Object3D>();
  gltf.scene.traverse((node) => {
    const index = gltf.parser.associations.get(node)?.nodes;
    if (index !== undefined) nodes.set(index, node);
  });
  const joints = new Map<Object3D, Joint>();
  let count = 0;
  for (const part of model.parts) {
    const node = nodes.get(part.nodeIndex);
    if (!node) throw Error('Missing model part: ' + part.name);
    const binding = joint(node, part);
    if (part.spinAxis) {
      const axis = new Vector3();
      axis[part.spinAxis] = 1;
      axis.transformDirection(binding.frame).transformDirection(orientation);
      binding.spin = { index: count, axis };
      count += model.featureIds.length;
    }
    joints.set(node, binding);
  }
  const width = Math.min(count, 2048);
  const height = count ? Math.ceil(count / width) : 0;
  const pixels = new Float32Array(width * height * 4);
  const pivots = count ? new DataTexture(pixels, width, height, RGBAFormat, FloatType) : undefined;
  return { joints, pixels, pivots };
}

export const models: DrawFactory = async ({ layer, data, origin, load, sample, signal }) => {
  const model = layer.model!;
  const points = selected(data, model);
  const gltf = await load(model.assetId, signal);
  signal.throwIfAborted();
  const group = new Group();
  const orientation = heading(model.headingDegrees);
  const { joints, pixels, pivots } = rig(gltf, model, orientation);
  const phase = { value: 0 };
  const meshes: {
    mesh: InstancedMesh<Mesh['geometry'], MeshLambertMaterial>;
    source: Mesh;
    chain: Joint[];
    spins: Spin[];
    alpha: number;
    blend: boolean;
  }[] = [];
  gltf.scene.traverse((source) => {
    if (!(source instanceof Mesh)) return;
    const chain: Joint[] = [];
    for (let node: Object3D | null = source; node; node = node.parent) {
      const binding = joints.get(node);
      if (binding) chain.unshift(binding);
    }
    const base = source.material as MeshStandardMaterial;
    // Sample the authored texels directly in the same space as the lights.
    if (base.map) base.map.colorSpace = NoColorSpace;
    const material = new MeshLambertMaterial({
      color: base.color,
      map: base.map,
      vertexColors: base.vertexColors,
      flatShading: !source.geometry.hasAttribute('normal'),
      side: base.side,
      opacity: base.opacity,
      transparent: base.transparent,
      alphaTest: base.alphaTest,
      depthWrite: base.depthWrite,
    });
    const spins = chain.flatMap((j) => (j.spin ? [j.spin] : [])).reverse();
    if (pivots && spins.length) animate(material, phase, pivots, spins);
    const mesh = new InstancedMesh(source.geometry, material, points.length);
    // Until the first complete DEM sample arrives, the instance matrices
    // are identities and would place every object at the scene origin.
    mesh.count = 0;
    group.add(mesh);
    meshes.push({ mesh, source, chain, spins, alpha: base.opacity, blend: base.transparent });
  });
  const positions = points.map(
    ({ geometry }): Location => [geometry.coordinates[0], geometry.coordinates[1]],
  );
  sample(
    positions,
    (heights) => {
      for (let i = 0; i < points.length; i++) {
        const point = points[i]!;
        const p = origin.position(positions[i]!, heights[i]);
        const placement = orientation
          .clone()
          .scale(new Vector3(p.k, p.k, p.k))
          .setPosition(p.x, p.y, p.z);
        for (const { mesh, source, chain } of meshes) {
          const fitted = fit(chain, point, (index, pivot) => {
            pivot
              .clone()
              .applyMatrix4(placement)
              .toArray(pixels, 4 * (index + i));
          });
          mesh.setMatrixAt(i, placement.clone().multiply(fitted).multiply(source.matrixWorld));
        }
      }
      if (pivots) pivots.needsUpdate = true;
      for (const { mesh } of meshes) {
        mesh.count = points.length;
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    signal,
  );

  return {
    group,
    modelBounds(projection, width, height) {
      return projectModels(
        layer.runtimeId,
        model.featureIds,
        meshes,
        pixels,
        phase.value,
        projection,
        width,
        height,
      );
    },
    update({ opacity, phase: turn }) {
      phase.value = turn * 2 * Math.PI;
      for (const { mesh, alpha, blend } of meshes) {
        mesh.material.opacity = alpha * opacity;
        const transparent = blend || opacity < 1;
        if (mesh.material.transparent !== transparent) {
          mesh.material.transparent = transparent;
          mesh.material.needsUpdate = true;
        }
        mesh.visible = opacity > 0;
      }
    },
    dispose() {
      pivots?.dispose();
      for (const { mesh } of meshes) {
        mesh.dispose();
        mesh.material.dispose();
      }
    },
  };
};
