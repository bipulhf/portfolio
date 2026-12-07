import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Scene,
} from "three";
import { STATION_SPACING } from "./journey-data";

// ---------------------------------------------------------------------------
// Road and terrain shape. Everything that stands on the ground asks these.
// ---------------------------------------------------------------------------

export function roadX(z: number) {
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
  const fromRoad = Math.abs(x - roadX(z));
  const rolling =
    valueNoise(x * 0.06, z * 0.06) * 3.2 + valueNoise(x * 0.17, z * 0.17) * 0.9;
  const valley = smoothstep(4.5, 18, fromRoad);
  const hills = Math.max(0, fromRoad - 34) * 0.32;
  return (rolling - 1.4) * valley + hills;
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
// Ground and road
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
  const grassLight = new Color("#8fb569");
  const grassDark = new Color("#557d45");
  const dirt = new Color("#c9a66b");
  const color = new Color();

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const y = groundHeight(x, z);
    position.setY(i, y);
    const shade = valueNoise(x * 0.11 + 7, z * 0.11);
    color.copy(grassDark).lerp(grassLight, shade * 0.8 + Math.min(1, Math.max(0, y * 0.06)) * 0.2);
    const fromRoad = Math.abs(x - roadX(z));
    color.lerp(dirt, 1 - smoothstep(2.2, 4.2, fromRoad));
    color.toArray(colors, i * 3);
  }

  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
}

function buildRoad(length: number) {
  const half = 1.7;
  const step = 1;
  const start = 40;
  const end = -length - 40;
  const rows = Math.ceil((start - end) / step) + 1;
  const vertices = new Float32Array(rows * 2 * 3);
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const z = start - r * step;
    const x = roadX(z);
    const ahead = roadX(z - 0.5);
    const angle = Math.atan2(ahead - x, 0.5);
    const nx = Math.cos(angle) * half;
    const nz = Math.sin(angle) * half;
    vertices.set([x - nx, groundHeight(x - nx, z + nz) + 0.06, z + nz], r * 6);
    vertices.set([x + nx, groundHeight(x + nx, z - nz) + 0.06, z - nz], r * 6 + 3);
    if (r > 0) {
      const a = (r - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new Mesh(geometry, new MeshLambertMaterial({ color: "#d9bc86" }));
}

// ---------------------------------------------------------------------------
// Trees: two instanced shapes, scattered away from the road and landmarks
// ---------------------------------------------------------------------------

export function buildForest(
  length: number,
  count: number,
  keepClear: readonly Vector3[],
) {
  const random = createRandom(20260611);
  const group = new Group();
  const pineGeometry = new ConeGeometry(1.1, 3.2, 6);
  pineGeometry.translate(0, 2.6, 0);
  const roundGeometry = new IcosahedronGeometry(1.25, 0);
  roundGeometry.translate(0, 2.4, 0);
  const trunkGeometry = new CylinderGeometry(0.16, 0.22, 1.4, 5);
  trunkGeometry.translate(0, 0.7, 0);

  const foliageMaterial = new MeshLambertMaterial({ flatShading: true });
  const pines = new InstancedMesh(pineGeometry, foliageMaterial, count);
  const rounds = new InstancedMesh(roundGeometry, foliageMaterial, count);
  const trunks = new InstancedMesh(trunkGeometry, new MeshLambertMaterial({ color: "#6b4a32" }), count * 2);

  const matrix = new Matrix4();
  const quaternion = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const scale = new Vector3();
  const place = new Vector3();
  const tint = new Color();
  const greens = ["#3f6b3a", "#4f7d3f", "#5f8f45", "#2f5a3b", "#6d9a4a"].map((c) => new Color(c));
  let pineCount = 0;
  let roundCount = 0;
  let trunkCount = 0;

  for (let attempt = 0; attempt < count * 4 && pineCount + roundCount < count; attempt++) {
    const z = 30 - random() * (length + 110);
    const offset = (random() - 0.5) * 2 * (6 + random() * 70);
    const x = roadX(z) + offset;
    if (Math.abs(offset) < 8) continue;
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
// Sky, sun and stars, coloured by how far along the journey the camera is
// ---------------------------------------------------------------------------

type SkyKey = Readonly<{
  at: number;
  top: string;
  bottom: string;
  fog: string;
  sun: string;
  light: number;
  sunHeight: number;
  night: number;
}>;

const SKY_KEYS: readonly SkyKey[] = [
  { at: 0, top: "#33467a", bottom: "#f3ad84", fog: "#e8b796", sun: "#ffd2a6", light: 0.85, sunHeight: 0.06, night: 0 },
  { at: 0.22, top: "#4a86d0", bottom: "#cfe5f6", fog: "#cfe1ec", sun: "#fff1d8", light: 1.1, sunHeight: 0.45, night: 0 },
  { at: 0.55, top: "#3c7bcc", bottom: "#deedf9", fog: "#d6e5ee", sun: "#ffffff", light: 1.2, sunHeight: 0.7, night: 0 },
  { at: 0.76, top: "#3b4d8c", bottom: "#f4bf7c", fog: "#e6b98d", sun: "#ffc27c", light: 1, sunHeight: 0.22, night: 0 },
  { at: 0.88, top: "#1f2453", bottom: "#e0727c", fog: "#9b6b82", sun: "#ff8d5e", light: 0.7, sunHeight: 0.03, night: 0.35 },
  { at: 1, top: "#070b1f", bottom: "#1c2a50", fog: "#19223f", sun: "#cdd8ff", light: 0.45, sunHeight: 0.42, night: 1 },
];

export type SkyRig = Readonly<{
  update: (progress: number, camera: Vector3) => void;
}>;

export function buildSky(scene: Scene): SkyRig {
  const uniforms = {
    top: { value: new Color() },
    bottom: { value: new Color() },
  };
  const dome = new Mesh(
    new SphereGeometry(420, 24, 12),
    new ShaderMaterial({
      uniforms,
      side: BackSide,
      depthWrite: false,
      fog: false,
      vertexShader:
        "varying float vHeight; void main() { vHeight = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader:
        "uniform vec3 top; uniform vec3 bottom; varying float vHeight; void main() { float t = smoothstep(-0.05, 0.55, vHeight); gl_FragColor = vec4(mix(bottom, top, t), 1.0); }",
    }),
  );
  dome.renderOrder = -1;

  const sunMaterial = new MeshBasicMaterial({ fog: false });
  const sun = new Mesh(new SphereGeometry(9, 16, 12), sunMaterial);

  const starCount = 700;
  const starPositions = new Float32Array(starCount * 3);
  const random = createRandom(77);
  for (let i = 0; i < starCount; i++) {
    const theta = random() * Math.PI * 2;
    const phi = Math.acos(0.15 + random() * 0.85);
    starPositions.set(
      [Math.sin(phi) * Math.cos(theta) * 380, Math.cos(phi) * 380, Math.sin(phi) * Math.sin(theta) * 380],
      i * 3,
    );
  }
  const starGeometry = new BufferGeometry();
  starGeometry.setAttribute("position", new BufferAttribute(starPositions, 3));
  const starMaterial = new PointsMaterial({ color: "#ffffff", size: 1.6, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false });
  const stars = new Points(starGeometry, starMaterial);

  const hemi = new HemisphereLight("#ffffff", "#5b6b3f", 1);
  const sunLight = new DirectionalLight("#ffffff", 1.4);
  scene.fog = new Fog("#ffffff", 34, 175);
  scene.add(dome, sun, stars, hemi, sunLight, sunLight.target);

  const a = new Color();
  const b = new Color();
  const WHITE = new Color("#ffffff");

  function mixKey(progress: number, pick: (key: SkyKey) => string, out: Color) {
    const index = SKY_KEYS.findIndex((key) => key.at >= progress);
    const upper = SKY_KEYS[Math.max(0, index === -1 ? SKY_KEYS.length - 1 : index)];
    const lower = SKY_KEYS[Math.max(0, (index === -1 ? SKY_KEYS.length : index) - 1)] ?? upper;
    const span = upper.at - lower.at || 1;
    const t = Math.min(1, Math.max(0, (progress - lower.at) / span));
    a.set(pick(lower));
    b.set(pick(upper));
    out.lerpColors(a, b, t);
    return { lower, upper, t };
  }

  return {
    update(progress, camera) {
      const p = Math.min(1, Math.max(0, progress));
      mixKey(p, (k) => k.top, uniforms.top.value);
      mixKey(p, (k) => k.bottom, uniforms.bottom.value);
      const fog = scene.fog as Fog;
      mixKey(p, (k) => k.fog, fog.color);
      const { lower, upper, t } = mixKey(p, (k) => k.sun, sunMaterial.color);
      const mix = (x: number, y: number) => x + (y - x) * t;
      const light = mix(lower.light, upper.light);
      const height = mix(lower.sunHeight, upper.sunHeight);
      const night = mix(lower.night, upper.night);

      dome.position.copy(camera);
      stars.position.copy(camera);
      starMaterial.opacity = night;
      stars.visible = night > 0.02;
      sun.position.set(camera.x + 60, camera.y + 12 + height * 190, camera.z - 300);
      sunLight.position.set(camera.x + 40, 30 + height * 120, camera.z - 60);
      sunLight.target.position.set(camera.x, 0, camera.z - 20);
      sunLight.color.copy(sunMaterial.color);
      sunLight.intensity = light * 1.35;
      hemi.intensity = 0.55 + light * 0.5;
      hemi.color.copy(uniforms.top.value).lerp(WHITE, 0.55);
    },
  };
}

// ---------------------------------------------------------------------------
// Static ground pieces
// ---------------------------------------------------------------------------

export function buildGround(length: number, detail: number) {
  const group = new Group();
  group.add(buildTerrain(length, detail), buildRoad(length));
  return group;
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
