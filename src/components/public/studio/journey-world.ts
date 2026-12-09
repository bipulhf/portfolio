import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  type Scene,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { STATION_SPACING } from "./journey-data";
import type { TextureBank } from "./journey-textures";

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
  const bank = -1.6 + 2.25 * smoothstep(6, 10.5, fromRiver);
  const rolling =
    valueNoise(x * 0.055, z * 0.055) * 2.5 + valueNoise(x * 0.16, z * 0.16) * 0.65;
  const inland = smoothstep(12, 26, fromRiver);
  // Gently level the landmark corridor (~16 units from river center) so buildings sit squarely.
  const padDamp = 1 - 0.72 * Math.exp(-Math.pow((fromRiver - 16) / 3.8, 2));
  const distant = Math.max(0, fromRiver - 34);
  const foothills =
    distant * 0.16 +
    smoothstep(34, 92, fromRiver) *
      (valueNoise(x * 0.032 + 13, z * 0.032 - 5) * 9.5 +
        valueNoise(x * 0.078 - 7, z * 0.078 + 9) * 3.4);
  return bank + rolling * inland * padDamp + foothills;
}

/** A small seeded random source so the world is the same on every visit. */
export function createRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function worldLength(stationCount: number) {
  return (stationCount + 1) * STATION_SPACING;
}

/** Converts all geometries to a uniform non-indexed attribute layout, merges them, and disposes intermediates. */
export function safeMerge(parts: BufferGeometry[]): BufferGeometry {
  if (parts.length === 0) throw new Error("Cannot merge zero geometries");
  const normalized = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const keepColor = normalized.every((g) => Boolean(g.getAttribute("color")));

  for (const g of normalized) {
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    if (!g.getAttribute("uv")) {
      const count = g.getAttribute("position").count;
      g.setAttribute("uv", new BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key === "position" || key === "normal" || key === "uv") continue;
      if (key === "color" && keepColor) continue;
      g.deleteAttribute(key);
    }
  }

  const merged = mergeGeometries(normalized, false);
  for (const part of parts) part.dispose();
  for (const part of normalized) {
    if (!parts.includes(part)) part.dispose();
  }
  if (!merged) throw new Error("Failed to merge geometry parts");
  return merged;
}

export type WindOptions = Readonly<{
  minY: number;
  strength: number;
  maxBend: number;
  key: string;
}>;

/** Patches a MeshStandardMaterial with GPU travelling-gust wind sway (instanced & non-instanced safe). */
export function applyWindShader(
  material: MeshStandardMaterial,
  windTime: { value: number },
  opts: WindOptions,
) {
  material.customProgramCacheKey = () => opts.key;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uWindTime;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
#ifdef USE_INSTANCING
  vec3 windAnchor = instanceMatrix[3].xyz;
#else
  vec3 windAnchor = vec3(0.0);
#endif
float windHeight = max(0.0, transformed.y - ${opts.minY.toFixed(3)});
float windAmount = min(${opts.maxBend.toFixed(3)}, windHeight * ${opts.strength.toFixed(4)});
vec3 windPos = windAnchor + transformed;
float gust = sin(uWindTime * 1.65 + windPos.z * 0.14 + windPos.x * 0.11) * 0.65
           + sin(uWindTime * 3.1 + windPos.x * 0.42 - windPos.z * 0.25) * 0.35;
transformed.x += gust * windAmount;
transformed.z += cos(uWindTime * 1.35 + windPos.z * 0.19) * 0.45 * windAmount;`,
      );
  };
  return material;
}

// ---------------------------------------------------------------------------
// River-aligned Terrain with Wet Shoreline Glistening
// ---------------------------------------------------------------------------

function buildTerrain(length: number, detail: number, textures: TextureBank) {
  const cols = Math.max(36, Math.round(92 * detail));
  const rows = Math.max(60, Math.round((length / 1.8) * detail));
  // Increasing Z across rows keeps PlaneGeometry's (a, b, d) winding facing +Y.
  const zStart = -length - 105;
  const zEnd = 45;

  const geometry = new PlaneGeometry(1, 1, cols, rows);
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const z = zStart + (zEnd - zStart) * v;
    const center = riverX(z);
    for (let c = 0; c <= cols; c++) {
      const idx = r * (cols + 1) + c;
      const u = (c / cols) * 2 - 1; // [-1, 1]
      // High density along riverbanks (~0.55m spacing), wider out toward distant foothills
      const lateral = Math.sign(u) * (Math.abs(u) * 22 + Math.pow(Math.abs(u), 2.8) * 105);
      const x = center + lateral;
      const y = groundHeight(x, z);
      position.setXYZ(idx, x, y, z);
      uv.setXY(idx, x / 8, z / 8);
    }
  }

  geometry.computeVertexNormals();
  const normal = geometry.getAttribute("normal");
  const colors = new Float32Array(position.count * 3);

  const grassLush = new Color("#5c7e38");
  const grassBright = new Color("#7f9a4b");
  const grassDeep = new Color("#345026");
  const dry = new Color("#9f9659");
  const clay = new Color("#785f42");
  const sand = new Color("#baa279");
  const silt = new Color("#3e3a2c");
  const color = new Color();

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const ny = normal.getY(i);

    const shade = valueNoise(x * 0.1 + 7, z * 0.1);
    const patch = valueNoise(x * 0.032 - 4, z * 0.032);
    color.copy(grassDeep).lerp(grassLush, shade * 0.72 + 0.2);
    color.lerp(grassBright, smoothstep(0.5, 0.9, shade) * 0.55);
    color.lerp(dry, Math.max(0, patch - 0.54) * 0.85);

    // Distant hills get darker forested tones
    const fromRiver = Math.abs(x - riverX(z));
    color.lerp(grassDeep, smoothstep(26, 68, fromRiver) * 0.55);
    color.offsetHSL(0, 0, (hash(x * 2.9, z * 2.3) - 0.5) * 0.03);

    // Bank slope darkening toward exposed earthy clay
    const steepness = 1 - Math.min(1, Math.max(0, (ny - 0.62) / 0.28));
    color.lerp(clay, steepness * 0.68 * smoothstep(-0.3, 1.8, y));

    // Shoreline sand and riverbed silt
    color.lerp(sand, 1 - smoothstep(0.32, 0.92, y));
    color.lerp(silt, 1 - smoothstep(-0.85, -0.15, y));
    color.toArray(colors, i * 3);
  }

  geometry.setAttribute("color", new BufferAttribute(colors, 3));

  const material = new MeshStandardMaterial({
    vertexColors: true,
    map: textures.ground.map,
    normalMap: textures.ground.normalMap,
    roughnessMap: textures.ground.roughnessMap,
    roughness: 0.95,
    metalness: 0,
  });
  material.normalScale.set(1.15, 1.15);
  material.customProgramCacheKey = () => "journey-wet-shore-terrain-v1";
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying float vWorldY;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vWorldY = (modelMatrix * vec4(transformed, 1.0)).y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying float vWorldY;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
float wetShore = 1.0 - smoothstep(-0.15, 0.48, vWorldY);
diffuseColor.rgb *= mix(1.0, 0.62, wetShore);`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
float wetRoughness = 1.0 - smoothstep(-0.15, 0.48, vWorldY);
roughnessFactor = mix(roughnessFactor, 0.24, wetRoughness);`,
      );
  };

  const mesh = new Mesh(geometry, material);
  mesh.receiveShadow = true;
  return mesh;
}

export function buildGround(length: number, detail: number, textures: TextureBank) {
  return buildTerrain(length, detail, textures);
}

// ---------------------------------------------------------------------------
// Riverside Flora & Boulders: Kashful Reeds, River Stones, Water Hyacinths
// ---------------------------------------------------------------------------

function buildBoulderGeometry(seed: number) {
  const geo = new IcosahedronGeometry(0.55, 1);
  const pos = geo.getAttribute("position");
  const random = createRandom(seed);
  const seen = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    let push = seen.get(key);
    if (!push) {
      push = [(random() - 0.5) * 0.24, (random() - 0.5) * 0.16, (random() - 0.5) * 0.24];
      seen.set(key, push);
    }
    pos.setXYZ(i, x + push[0], (y + push[1]) * 0.68, z + push[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildRiverside(
  length: number,
  compact: boolean,
  textures: TextureBank,
  windTime: { value: number },
) {
  const random = createRandom(4401);
  const group = new Group();

  // 1. Crossed curved kashful reed cards with GPU wind sway
  const reedCount = compact ? 190 : 480;
  const cardA = new PlaneGeometry(1.15, 2.05, 1, 4);
  cardA.translate(0, 1.02, 0);
  const posA = cardA.getAttribute("position");
  for (let i = 0; i < posA.count; i++) {
    const y = posA.getY(i);
    posA.setZ(i, Math.pow(y / 2.05, 2) * 0.22);
  }
  cardA.computeVertexNormals();
  const cardB = cardA.clone();
  cardB.rotateY(Math.PI * 0.5);
  const reedGeo = safeMerge([cardA, cardB]);

  const reedMat = applyWindShader(
    new MeshStandardMaterial({
      map: textures.kashful,
      alphaTest: 0.35,
      side: DoubleSide,
      roughness: 0.82,
      metalness: 0,
    }),
    windTime,
    { minY: 0.05, strength: 0.095, maxBend: 0.26, key: "journey-kashful-wind-v1" },
  );
  const reeds = new InstancedMesh(reedGeo, reedMat, reedCount);
  reeds.receiveShadow = true;

  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const spot = new Vector3();
  const scale = new Vector3();
  const tint = new Color();

  for (let i = 0; i < reedCount; i++) {
    const z = 40 - random() * (length + 80);
    const side = random() < 0.5 ? -1 : 1;
    const x = riverX(z) + side * (7.2 + random() * 3.1);
    spot.set(x, groundHeight(x, z) - 0.05, z);
    quaternion.setFromAxisAngle(up, random() * Math.PI * 2);
    const size = 0.72 + random() * 0.62;
    scale.set(size, size * (0.85 + random() * 0.4), size);
    reeds.setMatrixAt(i, matrix.compose(spot, quaternion, scale));
    tint.setRGB(0.88 + random() * 0.12, 0.9 + random() * 0.1, 0.85 + random() * 0.12);
    reeds.setColorAt(i, tint);
  }

  // 2. Weathered riverbank boulders & stones
  const stoneCount = compact ? 95 : 220;
  const boulderGeo = buildBoulderGeometry(5501);
  const bPos = boulderGeo.getAttribute("position");
  const bCols = new Float32Array(bPos.count * 3);
  for (let i = 0; i < bPos.count; i++) {
    const y = bPos.getY(i);
    const shade = smoothstep(-0.35, 0.2, y);
    const c = 0.52 + shade * 0.48;
    bCols[i * 3] = c;
    bCols[i * 3 + 1] = c * 0.99;
    bCols[i * 3 + 2] = c * 0.96;
  }
  boulderGeo.setAttribute("color", new BufferAttribute(bCols, 3));

  const boulderMat = new MeshStandardMaterial({
    map: textures.stone.map,
    normalMap: textures.stone.normalMap,
    roughnessMap: textures.stone.roughnessMap,
    roughness: 0.85,
    vertexColors: true,
  });
  const boulders = new InstancedMesh(boulderGeo, boulderMat, stoneCount);
  boulders.castShadow = true;
  boulders.receiveShadow = true;

  for (let i = 0; i < stoneCount; i++) {
    const z = 40 - random() * (length + 80);
    const side = random() < 0.5 ? -1 : 1;
    const x = riverX(z) + side * (7.3 + random() * 3.2);
    const y = groundHeight(x, z);
    spot.set(x, y + 0.05, z);
    quaternion.setFromAxisAngle(up, random() * Math.PI * 2);
    const sx = 0.45 + random() * 1.1;
    const sy = 0.35 + random() * 0.65;
    const sz = 0.45 + random() * 1.05;
    scale.set(sx, sy, sz);
    boulders.setMatrixAt(i, matrix.compose(spot, quaternion, scale));
    const gray = 0.72 + random() * 0.28;
    tint.setRGB(gray, gray * 0.98, gray * 0.94);
    boulders.setColorAt(i, tint);
  }

  // 3. Floating water hyacinth rosettes (kochuripana) with waxy leaves & blossom spikes
  const hyacinthCount = compact ? 85 : 190;
  const rosetteParts: BufferGeometry[] = [];
  for (let l = 0; l < 6; l++) {
    const angle = (l / 6) * Math.PI * 2 + (l % 2) * 0.2;
    const leaf = new CylinderGeometry(0.18, 0.08, 0.05, 6);
    leaf.scale(1.15, 1, 1.65);
    leaf.rotateX(-0.22);
    leaf.translate(0, 0.04, 0.24);
    leaf.rotateY(angle);
    rosetteParts.push(leaf);
  }
  const leafGeo = safeMerge(rosetteParts);
  const hyacinthMat = applyWindShader(
    new MeshStandardMaterial({
      color: "#3d7032",
      roughness: 0.34,
      metalness: 0.04,
    }),
    windTime,
    { minY: -0.5, strength: 0.04, maxBend: 0.05, key: "journey-hyacinth-bob-v1" },
  );
  const hyacinth = new InstancedMesh(leafGeo, hyacinthMat, hyacinthCount);
  hyacinth.receiveShadow = true;

  const bloomParts: BufferGeometry[] = [];
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    const petal = new IcosahedronGeometry(0.065, 0);
    petal.scale(0.85, 1.35, 0.85);
    petal.translate(Math.cos(a) * 0.04, 0.14 + (p % 2) * 0.04, Math.sin(a) * 0.04);
    bloomParts.push(petal);
  }
  const bloomGeo = safeMerge(bloomParts);
  const blooms = new InstancedMesh(
    bloomGeo,
    new MeshStandardMaterial({ color: "#b68ee8", roughness: 0.62 }),
    hyacinthCount,
  );

  for (let i = 0; i < hyacinthCount; i++) {
    const z = 40 - random() * (length + 80);
    const side = random() < 0.5 ? -1 : 1;
    const x = riverX(z) + side * (5.6 + random() * 2.1);
    const size = 0.45 + random() * 0.45;
    spot.set(x, WATER_LEVEL + 0.03, z);
    quaternion.setFromAxisAngle(up, random() * Math.PI * 2);
    scale.set(size, size, size);
    hyacinth.setMatrixAt(i, matrix.compose(spot, quaternion, scale));
    tint.setHSL(0.28 + (random() - 0.5) * 0.04, 0.42, 0.3 + random() * 0.08);
    hyacinth.setColorAt(i, tint);

    scale.setScalar(random() < 0.65 ? size : 0.001);
    blooms.setMatrixAt(i, matrix.compose(spot, quaternion, scale));
  }

  group.add(reeds, boulders, hyacinth, blooms);
  return group;
}

// ---------------------------------------------------------------------------
// Instanced Wind-Swaying Grass Clumps (Layer 1 so water reflections skip them)
// ---------------------------------------------------------------------------

export function buildGrass(
  length: number,
  count: number,
  keepClear: readonly Vector3[],
  windTime: { value: number },
) {
  const random = createRandom(6060);
  const blades: BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    // 2-segment arched tapered grass blade
    const h = 0.48 + random() * 0.34;
    const w = 0.042;
    const bend = 0.14 + random() * 0.12;
    const blade = new PlaneGeometry(w, h, 1, 2);
    blade.translate(0, h / 2, 0);
    const pos = blade.getAttribute("position");
    const cols = new Float32Array(pos.count * 3);
    for (let v = 0; v < pos.count; v++) {
      const y = pos.getY(v);
      const t = Math.max(0, Math.min(1, y / h));
      // Taper width toward tip & arch forward
      pos.setX(v, pos.getX(v) * (1 - t * 0.92));
      pos.setZ(v, Math.pow(t, 1.8) * bend);
      // Root-to-tip AO gradient
      const lum = 0.42 + t * 0.62;
      cols[v * 3] = lum;
      cols[v * 3 + 1] = lum * 1.03;
      cols[v * 3 + 2] = lum * 0.85;
    }
    blade.setAttribute("color", new BufferAttribute(cols, 3));
    blade.computeVertexNormals();
    blade.rotateY((i / 6) * Math.PI * 2 + (random() - 0.5) * 0.4);
    blade.translate(Math.cos(i * 2.1) * 0.16, 0, Math.sin(i * 2.1) * 0.16);
    blades.push(blade);
  }
  const clump = safeMerge(blades);
  const mat = applyWindShader(
    new MeshStandardMaterial({
      roughness: 0.82,
      metalness: 0,
      side: DoubleSide,
      vertexColors: true,
    }),
    windTime,
    { minY: 0.02, strength: 0.26, maxBend: 0.24, key: "journey-grass-wind-v1" },
  );

  const mesh = new InstancedMesh(clump, mat, count);
  mesh.receiveShadow = true;
  mesh.layers.set(1);

  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const place = new Vector3();
  const scale = new Vector3();
  const tint = new Color();
  const greens = ["#58742f", "#6e8438", "#47632a", "#7f8f45", "#8f8d4e"].map((c) => new Color(c));
  let placed = 0;

  for (let attempt = 0; attempt < count * 3 && placed < count; attempt++) {
    const z = 30 - random() * (length + 80);
    const side = random() < 0.5 ? -1 : 1;
    const offset = 9.2 + Math.pow(random(), 1.8) * 30;
    const x = riverX(z) + side * offset;
    const y = groundHeight(x, z);
    if (y < 0.18) continue;
    place.set(x, y - 0.04, z);
    if (keepClear.some((spot) => spot.distanceToSquared(place) < 32)) continue;
    quaternion.setFromAxisAngle(up, random() * Math.PI * 2);
    const size = 0.72 + random() * 0.85;
    scale.set(size, size * (0.8 + random() * 0.6), size);
    mesh.setMatrixAt(placed, matrix.compose(place, quaternion, scale));
    mesh.setColorAt(placed++, tint.copy(greens[Math.floor(random() * greens.length)]));
  }
  mesh.count = placed;
  return mesh;
}

// ---------------------------------------------------------------------------
// Realistic Foliage-Card Forest: Rain/Mango Trees, Riverbank Palms & Canopy Trees
// ---------------------------------------------------------------------------

/** Builds a crown of arched leaf cards with spherical outward normals & baked radial AO. */
function buildFoliageCrown(
  center: Vector3,
  radius: number,
  cardCount: number,
  cardSize: number,
  seed: number,
): BufferGeometry {
  const random = createRandom(seed);
  const cards: BufferGeometry[] = [];
  const outward = new Vector3();

  for (let i = 0; i < cardCount; i++) {
    const golden = Math.acos(1 - (2 * (i + 0.5)) / cardCount);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i + (random() - 0.5) * 0.35;
    const r = radius * (0.45 + 0.55 * Math.pow(random(), 0.45));
    const cx = center.x + Math.sin(golden) * Math.cos(theta) * r;
    const cy = center.y + Math.cos(golden) * r * 0.76;
    const cz = center.z + Math.sin(golden) * Math.sin(theta) * r;

    const card = new PlaneGeometry(cardSize, cardSize, 2, 2);
    const pos = card.getAttribute("position");
    for (let v = 0; v < pos.count; v++) {
      const px = pos.getX(v);
      const py = pos.getY(v);
      // Slight saucer arch so cards catch sunlight cleanly from every angle
      pos.setZ(v, -(px * px + py * py) * 0.25);
    }
    card.rotateX((random() - 0.5) * 1.4);
    card.rotateY(random() * Math.PI * 2);
    card.rotateZ((random() - 0.5) * 0.9);
    card.translate(cx, cy, cz);

    // Override normals radially outward from crown center for seamless volumetric shading,
    // and bake radial ambient occlusion into vertex colors.
    const cPos = card.getAttribute("position");
    const cNorm = card.getAttribute("normal");
    const colors = new Float32Array(cPos.count * 3);
    for (let v = 0; v < cPos.count; v++) {
      outward.set(cPos.getX(v) - center.x, (cPos.getY(v) - center.y) * 1.25, cPos.getZ(v) - center.z);
      const dist = outward.length() || 0.01;
      outward.divideScalar(dist);
      cNorm.setXYZ(v, outward.x, outward.y, outward.z);

      const radialAO = Math.min(1, 0.36 + (dist / (radius + cardSize * 0.35)) * 0.72);
      const topLift = Math.max(0, (cPos.getY(v) - (center.y - radius * 0.6)) / (radius * 1.6)) * 0.16;
      const lum = Math.min(1.06, radialAO + topLift);
      colors[v * 3] = lum * 0.95;
      colors[v * 3 + 1] = lum;
      colors[v * 3 + 2] = lum * 0.86;
    }
    card.setAttribute("color", new BufferAttribute(colors, 3));
    cards.push(card);
  }
  return safeMerge(cards);
}

function buildBroadleafTrunk() {
  const parts: BufferGeometry[] = [];
  const main = new CylinderGeometry(0.14, 0.28, 2.25, 7, 2);
  main.translate(0, 1.1, 0);
  const pos = main.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setX(i, pos.getX(i) + Math.sin(y * 1.1) * 0.08);
  }
  main.computeVertexNormals();
  parts.push(main);

  // 3 primary limbs forking into the canopy
  const limbs = [
    [0.52, -0.15, 0.45],
    [-0.48, 0.32, 0.55],
    [0.12, -0.5, -0.45],
  ] as const;
  for (const [rx, rz, lean] of limbs) {
    const limb = new CylinderGeometry(0.06, 0.12, 1.35, 5);
    limb.translate(0, 0.65, 0);
    limb.rotateX(rx);
    limb.rotateZ(rz + lean * 0.2);
    limb.translate(0, 1.95, 0);
    parts.push(limb);
  }
  return safeMerge(parts);
}

function buildPalmTrunk() {
  const segments = 7;
  const segH = 4.6 / segments;
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const rBottom = 0.2 - t0 * 0.09;
    const rTop = 0.2 - t1 * 0.09;
    const seg = new CylinderGeometry(rTop, rBottom, segH + 0.05, 7);
    const x0 = Math.pow(t0, 1.55) * 0.65;
    const x1 = Math.pow(t1, 1.55) * 0.65;
    seg.translate(0, segH / 2, 0);
    seg.rotateZ(-(x1 - x0) / segH);
    seg.translate(x0, i * segH, 0);
    parts.push(seg);
  }
  return safeMerge(parts);
}

function buildPalmCrown() {
  const fronds: BufferGeometry[] = [];
  const origin = new Vector3(0.65, 4.55, 0);
  const count = 10;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.18;
    const tier = i % 2 === 0 ? 0.28 : -0.12;
    const len = 2.05 + (i % 3) * 0.16;
    const frond = new PlaneGeometry(1.05, len, 2, 6);
    frond.translate(0, len * 0.5, 0);
    const pos = frond.getAttribute("position");
    const cols = new Float32Array(pos.count * 3);
    for (let v = 0; v < pos.count; v++) {
      const px = pos.getX(v);
      const py = pos.getY(v);
      const t = Math.max(0, Math.min(1, py / len));
      // Arched graceful droop + V-fold along midrib
      const droopZ = -Math.pow(t, 1.65) * 0.85 + Math.sin(t * Math.PI) * 0.18;
      const vFold = Math.abs(px) * 0.14;
      pos.setZ(v, droopZ - vFold);
      const shade = 0.68 + t * 0.34;
      cols[v * 3] = shade * 0.96;
      cols[v * 3 + 1] = shade;
      cols[v * 3 + 2] = shade * 0.84;
    }
    frond.setAttribute("color", new BufferAttribute(cols, 3));
    frond.computeVertexNormals();
    frond.rotateX(-Math.PI * 0.44 + tier);
    frond.rotateY(angle);
    frond.translate(origin.x, origin.y, origin.z);
    fronds.push(frond);
  }
  return safeMerge(fronds);
}

function buildCoconutCluster() {
  const nuts: BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const nut = new IcosahedronGeometry(0.14, 1);
    nut.translate(0.65 + Math.cos(a) * 0.16, 4.32 - (i % 2) * 0.08, Math.sin(a) * 0.16);
    nuts.push(nut);
  }
  return safeMerge(nuts);
}

export function buildForest(
  length: number,
  count: number,
  keepClear: readonly Vector3[],
  textures: TextureBank,
  windTime: { value: number },
) {
  const random = createRandom(20260611);
  const group = new Group();

  const barkMat = new MeshStandardMaterial({
    map: textures.bark.map,
    normalMap: textures.bark.normalMap,
    roughness: 0.95,
    metalness: 0,
  });
  const leafMat = applyWindShader(
    new MeshStandardMaterial({
      map: textures.leafCluster,
      alphaTest: 0.45,
      side: DoubleSide,
      roughness: 0.78,
      metalness: 0,
      vertexColors: true,
    }),
    windTime,
    { minY: 1.5, strength: 0.045, maxBend: 0.18, key: "journey-leaf-wind-v1" },
  );
  const palmMat = applyWindShader(
    new MeshStandardMaterial({
      map: textures.palmFrond,
      alphaTest: 0.4,
      side: DoubleSide,
      roughness: 0.62,
      metalness: 0,
      vertexColors: true,
    }),
    windTime,
    { minY: 3.4, strength: 0.08, maxBend: 0.25, key: "journey-palm-wind-v1" },
  );
  const nutMat = new MeshStandardMaterial({ color: "#3d5e24", roughness: 0.55 });

  // 1. Broadleaf rain/mango trees (~58%)
  const broadCap = Math.ceil(count * 0.64);
  const broadTrunkGeo = buildBroadleafTrunk();
  const broadCrownGeo = buildFoliageCrown(new Vector3(0, 3.05, 0), 1.65, 28, 1.55, 811);
  const broadTrunks = new InstancedMesh(broadTrunkGeo, barkMat, broadCap);
  const broadCrowns = new InstancedMesh(broadCrownGeo, leafMat, broadCap);

  // 2. Riverbank coconut / betel palms (~24%)
  const palmCap = Math.ceil(count * 0.32);
  const palmTrunkGeo = buildPalmTrunk();
  const palmCrownGeo = buildPalmCrown();
  const palmNutGeo = buildCoconutCluster();
  const palmTrunks = new InstancedMesh(palmTrunkGeo, barkMat, palmCap);
  const palmCrowns = new InstancedMesh(palmCrownGeo, palmMat, palmCap);
  const palmNuts = new InstancedMesh(palmNutGeo, nutMat, palmCap);

  // 3. Tall dense hillside canopy trees (~18%)
  const hillCap = Math.ceil(count * 0.28);
  const hillTrunkGeo = buildBroadleafTrunk();
  hillTrunkGeo.scale(1.15, 1.35, 1.15);
  const hillCrownA = buildFoliageCrown(new Vector3(0, 3.8, 0), 1.95, 22, 1.8, 912);
  const hillCrownB = buildFoliageCrown(new Vector3(0.45, 5.05, -0.25), 1.35, 14, 1.55, 913);
  const hillCrownGeo = safeMerge([hillCrownA, hillCrownB]);
  const hillTrunks = new InstancedMesh(hillTrunkGeo, barkMat, hillCap);
  const hillCrowns = new InstancedMesh(hillCrownGeo, leafMat, hillCap);

  for (const mesh of [
    broadTrunks,
    broadCrowns,
    palmTrunks,
    palmCrowns,
    palmNuts,
    hillTrunks,
    hillCrowns,
  ]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }

  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const scale = new Vector3();
  const place = new Vector3();
  const tint = new Color();
  const greens = ["#ffffff", "#f1f6de", "#dce9c9", "#faf0d4", "#cde2bd"].map((c) => new Color(c));

  let broadCount = 0;
  let palmCount = 0;
  let hillCount = 0;
  let total = 0;

  for (let attempt = 0; attempt < count * 5 && total < count; attempt++) {
    const z = 30 - random() * (length + 110);
    const side = random() < 0.5 ? -1 : 1;
    const dist = 12.2 + Math.pow(random(), 1.35) * 62;
    const x = riverX(z) + side * dist;
    place.set(x, 0, z);
    if (keepClear.some((spot) => spot.distanceToSquared(place) < 150)) continue;

    place.y = groundHeight(x, z) - 0.08;
    const size = 0.8 + random() * 0.72;
    scale.set(size, size * (0.88 + random() * 0.36), size);
    tint.copy(greens[Math.floor(random() * greens.length)]).offsetHSL(0, 0, (random() - 0.5) * 0.06);

    const roll = random();
    if (dist < 28 && roll < 0.42 && palmCount < palmCap) {
      // Lean coconut palms gracefully toward the river
      const faceToRiver = side > 0 ? Math.PI : 0;
      quaternion.setFromAxisAngle(up, faceToRiver + (random() - 0.5) * 0.9);
      matrix.compose(place, quaternion, scale);
      palmTrunks.setMatrixAt(palmCount, matrix);
      palmCrowns.setMatrixAt(palmCount, matrix);
      palmCrowns.setColorAt(palmCount, tint);
      palmNuts.setMatrixAt(palmCount++, matrix);
      total++;
    } else if (dist > 22 && roll > 0.62 && hillCount < hillCap) {
      quaternion.setFromAxisAngle(up, random() * Math.PI * 2);
      matrix.compose(place, quaternion, scale);
      hillTrunks.setMatrixAt(hillCount, matrix);
      hillCrowns.setMatrixAt(hillCount, matrix);
      hillCrowns.setColorAt(hillCount++, tint.clone().multiplyScalar(0.88));
      total++;
    } else if (broadCount < broadCap) {
      quaternion.setFromAxisAngle(up, random() * Math.PI * 2);
      matrix.compose(place, quaternion, scale);
      broadTrunks.setMatrixAt(broadCount, matrix);
      broadCrowns.setMatrixAt(broadCount, matrix);
      broadCrowns.setColorAt(broadCount++, tint);
      total++;
    }
  }

  broadTrunks.count = broadCount;
  broadCrowns.count = broadCount;
  palmTrunks.count = palmCount;
  palmCrowns.count = palmCount;
  palmNuts.count = palmCount;
  hillTrunks.count = hillCount;
  hillCrowns.count = hillCount;

  group.add(broadTrunks, broadCrowns, palmTrunks, palmCrowns, palmNuts, hillTrunks, hillCrowns);
  return group;
}

export function worldDisposables(root: Group | Scene) {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const material = mesh.material;
    if (Array.isArray(material)) {
      for (const m of material) {
        if (m) materials.add(m);
      }
    } else if (material) {
      materials.add(material);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
}
