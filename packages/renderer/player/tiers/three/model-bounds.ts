import {
  Matrix4,
  Vector3,
  Vector4,
  type InstancedMesh,
  type MeshLambertMaterial,
  type BufferGeometry,
} from 'three';
import type { ModelBounds } from '../../types.js';

type Primitive = {
  mesh: InstancedMesh<BufferGeometry, MeshLambertMaterial>;
  spins: readonly { index: number; axis: Vector3 }[];
};

/** Mirror the shader's pivot order on demand. Project the actual vertices:
 * rotating a local bounding box would inflate slender, asymmetric blades.
 * The camera contains the complete MapLibre transform, including padding.
 */
export function projectModels(
  layerId: string,
  featureIds: readonly string[],
  meshes: readonly Primitive[],
  pivots: Float32Array,
  angle: number,
  projection: Matrix4,
  width: number,
  height: number,
): ModelBounds[] {
  const result: ModelBounds[] = [];
  const matrix = new Matrix4(),
    rotation = new Matrix4(),
    translation = new Matrix4();
  const pivot = new Vector3(),
    clip = new Vector4();
  for (let i = 0; i < featureIds.length; i++) {
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    for (const { mesh, spins } of meshes) {
      if (i >= mesh.count || !mesh.visible || mesh.material.opacity <= 0.05) continue;
      mesh.getMatrixAt(i, matrix);
      for (const { index, axis } of spins) {
        pivot.fromArray(pivots, (index + i) * 4);
        rotation.makeRotationAxis(axis, angle).setPosition(pivot);
        rotation.multiply(translation.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
        matrix.premultiply(rotation);
      }
      matrix.premultiply(projection);
      const position = mesh.geometry.getAttribute('position');
      const index = mesh.geometry.index;
      const count = index?.count ?? position.count;
      for (let j = 0; j < count; j++) {
        const k = index ? index.getX(j) : j;
        clip.set(position.getX(k), position.getY(k), position.getZ(k), 1).applyMatrix4(matrix);
        if (clip.w <= 0 || Math.abs(clip.z) > clip.w) continue;
        const x = ((1 + clip.x / clip.w) * width) / 2;
        const y = ((1 - clip.y / clip.w) * height) / 2;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
    if (
      right <= left ||
      bottom <= top ||
      right <= 0 ||
      left >= width ||
      bottom <= 0 ||
      top >= height
    )
      continue;
    result.push({
      layerId,
      featureId: featureIds[i]!,
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      width: right - left,
      height: bottom - top,
      radius: Math.hypot(right - left, bottom - top) / 2,
    });
  }
  return result;
}
