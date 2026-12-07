import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type Scene,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { STATION_SPACING } from "./journey-data";
import { groundTextures } from "./journey-textures";

// ---------------------------------------------------------------------------
// River and terrain shape. Everything on the banks asks these. The water
// surface sits at y = 0; the bed is carved below it.
// ---------------------------------------------------------------------------

export const WATER_LEVEL = 0;

export function riverX(z: number) {
  return Math.sin(z * 0.045) * 7 + Math.sin(z * 0.013 + 1.3) * 4;
}

function hash(x: number, z: number) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function valueNoise(x: number, z: number) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi);
  const b = hash(xi + 1, zi);
  const c = hash(xi, zi + 1);
  const d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function groundHeight(x: number, z: number) {
  const fromRiver = Math.abs(x - riverX(z));
  const bank = -1.6 + 2.2 * smoothstep(6, 10.5, fromRiver);
  const rolling =
    valueNoise(x * 0.06, z * 0.06) * 2.6 + valueNoise(x * 0.17, z * 0.17) * 0.7;
  const inland = smoothstep(12, 26, fromRiver);
  const hills = Math.max(0, fromRiver - 38) * 0.32;
  return bank + rolling * inland + hills;
}

/** A small seeded random source so the world is the same on every visit. */
export function createRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Ground
// ---------------------------------------------------------------------------

export function worldLength(stationCount: number) {
  return (stationCount + 1) * STATION_SPACING;
}

function buildTerrain(length: number, detail: number) {
  const width = 190;
  const depth = length + 150;
  const geometry = new PlaneGeometry(width, depth, Math.round(64 * detail), Math.round(length / 2.2 * detail));
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, -length / 2 + 20);

  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const grassLight = new Color("#7d9a4f");
  const grassDark = new Color("#3f5a2c");
  const dry = new Color("#9c9a5e");
  const sand = new Color("#b9a27a");
  const mud = new Color("#4d4836");
  const color = new Color();

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const y = groundHeight(x, z);
    position.setY(i, y);
    const shade = valueNoise(x * 0.11 + 7, z * 0.11);
    color.copy(grassDark).lerp(grassLight, shade * 0.8 + Math.min(1, Math.max(0, y * 0.06)) * 0.2);
    color.lerp(dry, Math.max(0, valueNoise(x * 0.03 - 4, z * 0.03) - 0.55) * 0.9);
    color.offsetHSL(0, 0, (hash(x * 3.1, z * 2.7) - 0.5) * 0.035);
    color.lerp(sand, 1 - smoothstep(0.35, 0.9, y));
    color.lerp(mud, 1 - smoothstep(-0.9, -0.2, y));
    color.toArray(colors, i * 3);
  }

  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const { map, bump } = groundTextures();
  map.repeat.set(width / 7, depth / 7);
  bump.repeat.copy(map.repeat);
  const mesh = new Mesh(
    geometry,
    new MeshStandardMaterial({ vertexColors: true, map, bumpMap: bump, bumpScale: 1.4, roughness: 0.97, metalness: 0 }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

/** Reeds on the banks and floating water hyacinth near the edges. */
export function buildRiverside(length: number, compact: boolean) {
  const random = createRandom(4401);
  const group = new Group();
  const reedCount = compact ? 260 : 620;
  const reeds = new InstancedMesh(new ConeGeometry(0.07, 1.4, 4), new MeshStandardMaterial({ color: "#7a8a45", roughness: 0.9 }), reedCount);
  const hyacinthCount = compact ? 90 : 200;
  const leafGeometry = new IcosahedronGeometry(0.45, 0);
  leafGeometry.scale(1, 0.32, 1);
  const hyacinth = new InstancedMesh(leafGeometry, new MeshStandardMaterial({ color: "#3f6e33", roughness: 0.55 }), hyacinthCount);
  const bloomGeometry = new IcosahedronGeometry(0.12, 0);
  const blooms = new InstancedMesh(bloomGeometry, new MeshStandardMaterial({ color: "#b892e6", roughness: 0.7 }), hyacinthCount);
  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const spot = new Vector3();
  const scale = new Vector3();
  const tilt = new Vector3();

  for (let i = 0; i < reedCount; i++) {
    const z = 40 - random() * (length + 80);
    const side = random() < 0.5 ? -1 : 1;
    const x = riverX(z) + side * (7.4 + random() * 2.6);
    spot.set(x, groundHeight(x, z) + 0.55, z);
    tilt.set(random() - 0.5, 0, random() - 0.5).normalize();
    quaternion.setFromAxisAngle(tilt, random() * 0.25);
    const size = 0.7 + random() * 0.7;
    scale.set(size, size, size);
    reeds.setMatrixAt(i, matrix.compose(spot, quaternion, scale));
  }

  for (let i = 0; i < hyacinthCount; i++) {
    const z = 40 - random() * (length + 80);
    const side = random() < 0.5 ? -1 : 1;
    const x = riverX(z) + side * (5.6 + random() * 2);
    const size = 0.4 + random() * 0.45;
    spot.set(x, WATER_LEVEL + 0.04, z);
    quaternion.setFromAxisAngle(new Vector3(0, 1, 0), random() * Math.PI);
    scale.set(size, size, size);
    hyacinth.setMatrixAt(i, matrix.compose(spot, quaternion, scale));
    spot.y += 0.16 * size;
    scale.setScalar(random() < 0.6 ? 1 : 0.001);
    blooms.setMatrixAt(i, matrix.compose(spot, quaternion, scale));
  }

  group.add(reeds, hyacinth, blooms);
  return group;
}

/** Lumpy noise on a shape's vertices so repeated trees don't look machined. */
function roughen(geometry: BufferGeometry, amount: number, seed: number) {
  const random = createRandom(seed);
  const position = geometry.getAttribute("position");
  const seen = new Map<string, [number, number, number]>();
  for (let i = 0; i < position.count; i++) {
    const key = `${position.getX(i).toFixed(3)},${position.getY(i).toFixed(3)},${position.getZ(i).toFixed(3)}`;
    let push = seen.get(key);
    if (!push) {
      push = [(random() - 0.5) * amount, (random() - 0.5) * amount, (random() - 0.5) * amount];
      seen.set(key, push);
    }
    position.setXYZ(i, position.getX(i) + push[0], position.getY(i) + push[1], position.getZ(i) + push[2]);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A conifer: four drooping tiers that narrow toward the top. */
function pineShape() {
  const tiers = [0, 1, 2, 3].map((i) => {
    const radius = 1.45 - i * 0.3;
    const tier = new ConeGeometry(radius, 1.7 - i * 0.15, 9, 1, true);
    tier.translate(0, 1.7 + i * 0.95, 0);
    return roughen(tier, 0.18, 31 + i);
  });
  const merged = mergeGeometries(tiers);
  if (!merged) throw new Error("Could not build the pine shape");
  merged.computeVertexNormals();
  return merged;
}

/** A broadleaf crown: three overlapping lumpy spheres. */
function canopyShape() {
  const parts = [
    [0, 2.7, 0, 1.25],
    [0.65, 2.35, 0.25, 0.9],
    [-0.55, 2.4, -0.3, 0.95],
  ].map(([x, y, z, r], i) => {
    const blob = new IcosahedronGeometry(r, 2);
    blob.translate(x, y, z);
    return roughen(blob, 0.22, 91 + i);
  });
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error("Could not build the canopy shape");
  return merged;
}

/** Clumps of grass blades along both banks, densest near the water. */
export function buildGrass(length: number, count: number, keepClear: readonly Vector3[]) {
  const random = createRandom(6060);
  const blades = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const blade = new ConeGeometry(0.035, 0.55 + random() * 0.35, 3, 1);
    blade.translate(0, 0.3, 0);
    blade.rotateZ((random() - 0.5) * 0.7);
    blade.rotateY((i / 7) * Math.PI * 2);
    blade.translate(Math.cos(i * 2.4) * 0.14, 0, Math.sin(i * 2.4) * 0.14);
    return blade;
  });
  const clump = mergeGeometries(blades);
  if (!clump) throw new Error("Could not build the grass clump");
  const mesh = new InstancedMesh(clump, new MeshStandardMaterial({ roughness: 0.85, metalness: 0 }), count);
  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const place = new Vector3();
  const scale = new Vector3();
  const tint = new Color();
  const greens = ["#56702f", "#6b7f36", "#47612a", "#7d8a44", "#8c8a4c"].map((c) => new Color(c));
  let placed = 0;

  for (let attempt = 0; attempt < count * 3 && placed < count; attempt++) {
    const z = 30 - random() * (length + 80);
    const side = random() < 0.5 ? -1 : 1;
    const offset = 9.2 + Math.pow(random(), 1.8) * 30;
    const x = riverX(z) + side * offset;
    const y = groundHeight(x, z);
    if (y < 0.15) continue;
    place.set(x, y - 0.03, z);
    if (keepClear.some((spot) => spot.distanceToSquared(place) < 30)) continue;
    quaternion.setFromAxisAngle(up, random() * Math.PI * 2);
    const size = 0.7 + random() * 0.8;
    scale.set(size, size * (0.8 + random() * 0.6), size);
    mesh.setMatrixAt(placed, matrix.compose(place, quaternion, scale));
    mesh.setColorAt(placed++, tint.copy(greens[Math.floor(random() * greens.length)]));
  }
  mesh.count = placed;
  return mesh;
}

// ---------------------------------------------------------------------------
// Trees: two instanced shapes, scattered away from the river and landmarks
// ---------------------------------------------------------------------------

export function buildForest(
  length: number,
  count: number,
  keepClear: readonly Vector3[],
) {
  const random = createRandom(20260611);
  const group = new Group();
  const pineGeometry = pineShape();
  const roundGeometry = canopyShape();
  const trunkGeometry = new CylinderGeometry(0.12, 0.24, 2, 7);
  trunkGeometry.translate(0, 1, 0);

  const foliageMaterial = new MeshStandardMaterial({ roughness: 0.88, metalness: 0 });
  const pines = new InstancedMesh(pineGeometry, foliageMaterial, count);
  const rounds = new InstancedMesh(roundGeometry, foliageMaterial, count);
  const trunks = new InstancedMesh(trunkGeometry, new MeshStandardMaterial({ color: "#4a3626", roughness: 1 }), count * 2);
  for (const mesh of [pines, rounds, trunks]) mesh.castShadow = true;

  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const scale = new Vector3();
  const place = new Vector3();
  const tint = new Color();
  const greens = ["#2f4f2a", "#3b5d2e", "#4a6b33", "#263f24", "#56743a"].map((c) => new Color(c));
  let pineCount = 0;
  let roundCount = 0;
  let trunkCount = 0;

  for (let attempt = 0; attempt < count * 4 && pineCount + roundCount < count; attempt++) {
    const z = 30 - random() * (length + 110);
    const offset = (random() - 0.5) * 2 * (6 + random() * 70);
    const x = riverX(z) + offset;
    if (Math.abs(offset) < 12) continue;
    place.set(x, 0, z);
    if (keepClear.some((spot) => spot.distanceToSquared(place) < 144)) continue;

    const size = 0.75 + random() * 0.8;
    place.y = groundHeight(x, z) - 0.05;
    quaternion.setFromAxisAngle(up, random() * Math.PI * 2);
    scale.set(size, size * (0.85 + random() * 0.4), size);
    matrix.compose(place, quaternion, scale);
    tint.copy(greens[Math.floor(random() * greens.length)]).offsetHSL(0, 0, (random() - 0.5) * 0.06);

    if (random() < 0.55) {
      pines.setMatrixAt(pineCount, matrix);
      pines.setColorAt(pineCount++, tint);
    } else {
      rounds.setMatrixAt(roundCount, matrix);
      rounds.setColorAt(roundCount++, tint);
    }
    trunks.setMatrixAt(trunkCount++, matrix);
  }

  pines.count = pineCount;
  rounds.count = roundCount;
  trunks.count = trunkCount;
  group.add(pines, rounds, trunks);
  return group;
}

// ---------------------------------------------------------------------------
// Static ground pieces
// ---------------------------------------------------------------------------

export function buildGround(length: number, detail: number) {
  return buildTerrain(length, detail);
}

export function worldDisposables(root: Group | Scene) {
  root.traverse((object) => {
    const mesh = object as Mesh;
    mesh.geometry?.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) material.forEach((m) => m.dispose());
    else material?.dispose();
  });
}
