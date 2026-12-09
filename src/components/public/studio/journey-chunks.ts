import { InstancedMesh, Matrix4, type Object3D, Color } from "three";

/**
 * Splits every InstancedMesh under `root` into spatial cells so the camera,
 * the water's mirror camera and the sun's shadow camera can frustum-cull them.
 * A single instanced mesh spanning the whole river is never culled, so every
 * tree and grass clump would otherwise be drawn in all three passes each frame.
 * Geometry and material stay shared; only the instance buffers are split.
 */
export function chunkInstances(root: Object3D, cellOf: (x: number, z: number) => string) {
  const sources: InstancedMesh[] = [];
  root.traverse((object) => {
    if ((object as InstancedMesh).isInstancedMesh) sources.push(object as InstancedMesh);
  });

  const matrix = new Matrix4();
  const color = new Color();

  for (const source of sources) {
    const parent = source.parent;
    if (!parent) continue;

    const cells = new Map<string, number[]>();
    for (let i = 0; i < source.count; i++) {
      source.getMatrixAt(i, matrix);
      const key = cellOf(matrix.elements[12], matrix.elements[14]);
      const ids = cells.get(key);
      if (ids) ids.push(i);
      else cells.set(key, [i]);
    }
    if (cells.size <= 1) continue;

    for (const ids of cells.values()) {
      const part = new InstancedMesh(source.geometry, source.material, ids.length);
      ids.forEach((from, to) => {
        source.getMatrixAt(from, matrix);
        part.setMatrixAt(to, matrix);
        if (source.instanceColor) {
          source.getColorAt(from, color);
          part.setColorAt(to, color);
        }
      });
      part.castShadow = source.castShadow;
      part.receiveShadow = source.receiveShadow;
      part.layers.mask = source.layers.mask;
      part.renderOrder = source.renderOrder;
      part.frustumCulled = source.frustumCulled;
      part.userData = source.userData;
      part.position.copy(source.position);
      part.quaternion.copy(source.quaternion);
      part.scale.copy(source.scale);
      part.computeBoundingSphere();
      parent.add(part);
    }

    parent.remove(source);
    source.dispose();
  }
  return root;
}
