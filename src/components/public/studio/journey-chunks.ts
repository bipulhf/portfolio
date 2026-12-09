import {
  type BufferGeometry,
  Color,
  type Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  type Points,
  type Sprite,
} from "three";
import { safeMerge } from "./journey-world";

export type ZBandChunk = Readonly<{
  object: InstancedMesh;
  minZ: number;
  maxZ: number;
}>;

const BAND_PADDING = 4;

/**
 * Splits every InstancedMesh under `root` into Z-axis river bands so the camera,
 * the water's mirror camera, and the sun's shadow camera can frustum-cull and
 * distance-cull them. Geometry and material stay shared; only instance buffers split.
 */
export function chunkInstances(root: Object3D, bandSize: number): ZBandChunk[] {
  const sources: InstancedMesh[] = [];
  root.traverse((object) => {
    if ((object as InstancedMesh).isInstancedMesh) sources.push(object as InstancedMesh);
  });

  const matrix = new Matrix4();
  const color = new Color();
  const chunks: ZBandChunk[] = [];

  for (const source of sources) {
    const parent = source.parent;
    if (!parent || source.count === 0) continue;

    const cells = new Map<number, { ids: number[]; minZ: number; maxZ: number }>();
    let totalMinZ = Infinity;
    let totalMaxZ = -Infinity;

    for (let i = 0; i < source.count; i++) {
      source.getMatrixAt(i, matrix);
      const z = matrix.elements[14] + source.position.z;
      if (z < totalMinZ) totalMinZ = z;
      if (z > totalMaxZ) totalMaxZ = z;
      const key = Math.floor(z / bandSize);
      const cell = cells.get(key);
      if (cell) {
        cell.ids.push(i);
        if (z < cell.minZ) cell.minZ = z;
        if (z > cell.maxZ) cell.maxZ = z;
      } else {
        cells.set(key, { ids: [i], minZ: z, maxZ: z });
      }
    }

    if (cells.size <= 1) {
      source.computeBoundingSphere();
      chunks.push({
        object: source,
        minZ: totalMinZ - BAND_PADDING,
        maxZ: totalMaxZ + BAND_PADDING,
      });
      continue;
    }

    for (const cell of cells.values()) {
      const part = new InstancedMesh(source.geometry, source.material, cell.ids.length);
      for (let to = 0; to < cell.ids.length; to++) {
        const from = cell.ids[to];
        source.getMatrixAt(from, matrix);
        part.setMatrixAt(to, matrix);
        if (source.instanceColor) {
          source.getColorAt(from, color);
          part.setColorAt(to, color);
        }
      }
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
      chunks.push({
        object: part,
        minZ: cell.minZ - BAND_PADDING,
        maxZ: cell.maxZ + BAND_PADDING,
      });
    }

    parent.remove(source);
    source.dispose();
  }

  return chunks;
}

/**
 * Merges static meshes within `root` by material and render flags to cut draw calls
 * on landmarks, ghats, signs, and boats. Subtrees marked `userData.dynamic = true`
 * are skipped so animations and dynamic transforms keep working.
 */
export function mergeStaticMeshes(root: Object3D): void {
  root.updateMatrixWorld(true);

  const candidates: Mesh[] = [];
  const survivingGeometries = new Set<BufferGeometry>();

  function collectSurviving(node: Object3D) {
    const asMesh = node as Mesh;
    if (asMesh.isMesh && asMesh.geometry) survivingGeometries.add(asMesh.geometry);
    for (const child of node.children) collectSurviving(child);
  }

  function visit(node: Object3D) {
    if (node.userData.dynamic === true) {
      collectSurviving(node);
      return;
    }

    const mesh = node as Mesh;
    const isSpecial =
      (node as InstancedMesh).isInstancedMesh ||
      (node as Sprite).isSprite ||
      (node as Points).isPoints;

    if (mesh.isMesh && !isSpecial) {
      const mat = mesh.material;
      if (
        mat &&
        !Array.isArray(mat) &&
        mesh.geometry &&
        mesh.matrixWorld.determinant() > 0
      ) {
        candidates.push(mesh);
      } else if (mesh.geometry) {
        survivingGeometries.add(mesh.geometry);
      }
    }

    for (const child of node.children) visit(child);
  }

  for (const child of root.children) visit(child);

  if (candidates.length < 2) return;

  const matIds = new Map<Material, number>();
  let nextMatId = 1;
  const buckets = new Map<string, Mesh[]>();

  for (const mesh of candidates) {
    const mat = mesh.material as Material;
    let id = matIds.get(mat);
    if (!id) {
      id = nextMatId++;
      matIds.set(mat, id);
    }
    const key = `${id}:${mesh.castShadow ? 1 : 0}:${mesh.receiveShadow ? 1 : 0}:${mesh.layers.mask}:${mesh.userData.noShadow ? 1 : 0}`;
    const list = buckets.get(key);
    if (list) list.push(mesh);
    else buckets.set(key, [mesh]);
  }

  const unmergedToRemove: Mesh[] = [];
  for (const list of buckets.values()) {
    if (list.length < 2) {
      for (const m of list) survivingGeometries.add(m.geometry);
      continue;
    }

    const clones: BufferGeometry[] = [];
    for (const mesh of list) {
      const clone = mesh.geometry.clone();
      clone.applyMatrix4(mesh.matrixWorld);
      clones.push(clone);
    }

    const rep = list[0];
    const mergedGeo = safeMerge(clones);
    const merged = new Mesh(mergedGeo, rep.material);
    merged.castShadow = rep.castShadow;
    merged.receiveShadow = rep.receiveShadow;
    merged.layers.mask = rep.layers.mask;
    if (rep.userData.noShadow) merged.userData.noShadow = true;
    root.add(merged);

    for (const mesh of list) unmergedToRemove.push(mesh);
  }

  const disposedGeometries = new Set<BufferGeometry>();
  for (const mesh of unmergedToRemove) {
    mesh.parent?.remove(mesh);
    if (!survivingGeometries.has(mesh.geometry) && !disposedGeometries.has(mesh.geometry)) {
      disposedGeometries.add(mesh.geometry);
      mesh.geometry.dispose();
    }
  }

  function pruneEmptyGroups(node: Object3D) {
    for (let i = node.children.length - 1; i >= 0; i--) {
      const child = node.children[i];
      if (child.userData.dynamic === true) continue;
      pruneEmptyGroups(child);
      if ((child as Group).isGroup && child.children.length === 0) {
        node.remove(child);
      }
    }
  }

  pruneEmptyGroups(root);
}
