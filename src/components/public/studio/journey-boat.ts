import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector3,
} from "three";
import type { TextureBank } from "./journey-textures";

type BoatMaterials = Readonly<{
  hullWood: MeshStandardMaterial;
  plankMat: MeshStandardMaterial;
  darkWood: MeshStandardMaterial;
  bambooMat: MeshStandardMaterial;
  thatchMat: MeshStandardMaterial;
  brassMat: MeshStandardMaterial;
  ironMat: MeshStandardMaterial;
  ropeMat: MeshStandardMaterial;
  harikenGlass: MeshStandardMaterial;
  sailMat: MeshStandardMaterial;
  kurtaMat: MeshStandardMaterial;
  lungiMat: MeshStandardMaterial;
  skinMat: MeshStandardMaterial;
}>;

type GhatMaterials = Readonly<{
  stoneMat: MeshStandardMaterial;
  wetStoneMat: MeshStandardMaterial;
  plankMat: MeshStandardMaterial;
  pilingMat: MeshStandardMaterial;
  ironMat: MeshStandardMaterial;
  lampGlass: MeshStandardMaterial;
}>;

const boatMaterialCache = new WeakMap<TextureBank, BoatMaterials>();
const ghatMaterialCache = new WeakMap<TextureBank, GhatMaterials>();

function getBoatMaterials(textures: TextureBank): BoatMaterials {
  let mats = boatMaterialCache.get(textures);
  if (mats) return mats;

  mats = {
    hullWood: new MeshStandardMaterial({
      color: "#6b472b",
      map: textures.wood.map,
      normalMap: textures.wood.normalMap,
      roughnessMap: textures.wood.roughnessMap,
      roughness: 0.82,
      vertexColors: true,
    }),
    plankMat: new MeshStandardMaterial({
      color: "#8f6544",
      map: textures.wood.map,
      normalMap: textures.wood.normalMap,
      roughness: 0.84,
    }),
    darkWood: new MeshStandardMaterial({
      color: "#3f2918",
      map: textures.wood.map,
      roughness: 0.88,
    }),
    bambooMat: new MeshStandardMaterial({
      color: "#b78d4a",
      map: textures.wood.map,
      normalMap: textures.wood.normalMap,
      roughness: 0.78,
    }),
    thatchMat: new MeshStandardMaterial({
      color: "#fff3dc",
      map: textures.thatch.map,
      normalMap: textures.thatch.normalMap,
      roughness: 0.9,
      side: DoubleSide,
    }),
    brassMat: new MeshStandardMaterial({
      color: "#c99a42",
      metalness: 0.86,
      roughness: 0.26,
    }),
    ironMat: new MeshStandardMaterial({
      color: "#2b2f36",
      metalness: 0.8,
      roughness: 0.42,
    }),
    ropeMat: new MeshStandardMaterial({
      color: "#b59a6a",
      roughness: 0.94,
    }),
    harikenGlass: new MeshStandardMaterial({
      color: "#fff1cc",
      emissive: "#ffaa44",
      emissiveIntensity: 0.3,
      roughness: 0.2,
      metalness: 0.05,
    }),
    sailMat: new MeshStandardMaterial({
      map: textures.sail.map,
      normalMap: textures.sail.normalMap,
      roughness: 0.88,
      metalness: 0,
      side: DoubleSide,
    }),
    kurtaMat: new MeshStandardMaterial({ color: "#d6cfc2", roughness: 0.9 }),
    lungiMat: new MeshStandardMaterial({ color: "#2d4862", roughness: 0.9 }),
    skinMat: new MeshStandardMaterial({ color: "#9c6b49", roughness: 0.8 }),
  };
  boatMaterialCache.set(textures, mats);
  return mats;
}

function getGhatMaterials(textures: TextureBank, lanternMaterials: MeshStandardMaterial[]): GhatMaterials {
  let mats = ghatMaterialCache.get(textures);
  if (mats) {
    if (!lanternMaterials.includes(mats.lampGlass)) {
      lanternMaterials.push(mats.lampGlass);
    }
    return mats;
  }

  const lampGlass = new MeshStandardMaterial({
    color: "#fff0c8",
    emissive: "#ffb85c",
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });
  lanternMaterials.push(lampGlass);

  mats = {
    stoneMat: new MeshStandardMaterial({
      color: "#cbc2b0",
      map: textures.stone.map,
      normalMap: textures.stone.normalMap,
      roughnessMap: textures.stone.roughnessMap,
      roughness: 0.84,
    }),
    wetStoneMat: new MeshStandardMaterial({
      color: "#6d6a5e",
      map: textures.stone.map,
      normalMap: textures.stone.normalMap,
      roughness: 0.34,
    }),
    plankMat: new MeshStandardMaterial({
      color: "#825c3e",
      map: textures.wood.map,
      normalMap: textures.wood.normalMap,
      roughness: 0.85,
    }),
    pilingMat: new MeshStandardMaterial({
      color: "#4a3220",
      map: textures.wood.map,
      roughness: 0.9,
    }),
    ironMat: new MeshStandardMaterial({
      color: "#22272f",
      metalness: 0.82,
      roughness: 0.35,
    }),
    lampGlass,
  };
  ghatMaterialCache.set(textures, mats);
  return mats;
}

export type BoatRig = Readonly<{
  group: Group;
  lanternLight: PointLight | null;
  update: (time: number, speed: number, night: number) => void;
}>;

export const GHAT_LAMP_LOCAL = new Vector3(-6.2, 2.75, 2.4);

function addPart(
  parent: Group,
  geometry: BufferGeometry,
  material: Material,
  x: number,
  y: number,
  z: number,
  shadowCast = true,
) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadowCast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Parametric lofted double-ended Bengali country boat (nouka) hull:
 * flat-chined belly, flared wooden strakes, upturned pointed bow & stern,
 * hollow interior, longitudinal UVs, and tarred-waterline vertex darkening.
 */
function buildHullGeometry(): BufferGeometry {
  const zStations = 28;
  const length = 6.9;

  // Normalized half-cross-section curve (u from 0 = keel to 1 = gunwale)
  // Profile ring goes clockwise looking toward +Z:
  // outer starboard -> keel -> outer port -> inner port -> inner floor -> inner starboard
  const profilePoints: Array<readonly [number, number, boolean]> = [
    [1.0, 1.0, false], // starboard outer gunwale
    [0.92, 0.56, false],
    [0.72, 0.22, false],
    [0.36, 0.04, false],
    [0.0, 0.0, false], // keel
    [-0.36, 0.04, false],
    [-0.72, 0.22, false],
    [-0.92, 0.56, false],
    [-1.0, 1.0, false], // port outer gunwale
    [-0.92, 1.02, true], // port inner gunwale lip
    [-0.84, 0.6, true],
    [-0.64, 0.28, true],
    [-0.28, 0.14, true],
    [0.0, 0.11, true], // inner floor center
    [0.28, 0.14, true],
    [0.64, 0.28, true],
    [0.84, 0.6, true],
    [0.92, 1.02, true], // starboard inner gunwale lip
  ];

  const ringCount = profilePoints.length;
  const cols = ringCount + 1;
  const positions = new Float32Array((zStations + 1) * cols * 3);
  const uvs = new Float32Array((zStations + 1) * cols * 2);
  const colors = new Float32Array((zStations + 1) * cols * 3);

  for (let s = 0; s <= zStations; s++) {
    const t = s / zStations; // 0 = bow (-Z), 1 = stern (+Z)
    const u = t * 2 - 1; // [-1, 1]
    const z = u * (length * 0.5);

    // Beam tapers gracefully to sharp pointed stemposts at both ends
    const beam = 1.05 * Math.pow(Math.max(0.004, 1 - u * u), 0.72);
    // Rocker curves upward gently toward bow & stern tips
    const rocker = Math.pow(Math.abs(u), 2.5) * 0.52;
    const gunwaleHeight = 0.56 + Math.pow(Math.abs(u), 2.2) * 0.34;
    const keelY = -0.18 + rocker;

    for (let p = 0; p < cols; p++) {
      const [px, py, isInner] = profilePoints[p % ringCount];
      const idx = s * cols + p;
      const x = px * beam;
      const y = keelY + py * (gunwaleHeight - keelY * 0.45);
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;

      uvs[idx * 2] = p / ringCount;
      uvs[idx * 2 + 1] = t * 2.5;

      // Waterline coal-tar/wetness darkening below y = 0.24, plus subtle inner bilge shadow
      const wet = Math.max(0, Math.min(1, (0.24 - y) / 0.32));
      const tar = isInner ? 0.82 : 1 - wet * 0.52;
      colors[idx * 3] = tar;
      colors[idx * 3 + 1] = tar * (isInner ? 0.98 : 1 - wet * 0.08);
      colors[idx * 3 + 2] = tar * (isInner ? 0.94 : 1 - wet * 0.12);
    }
  }

  const indices: number[] = [];
  for (let s = 0; s < zStations; s++) {
    for (let p = 0; p < ringCount; p++) {
      const a = s * cols + p;
      const b = (s + 1) * cols + p;
      const c = (s + 1) * cols + (p + 1);
      const d = s * cols + (p + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Builds a thick arched woven-bamboo canopy (chhoi) shell. */
function buildCanopyGeometry(): BufferGeometry {
  const arcSegs = 14;
  const lenSegs = 6;
  const len = 1.95;
  const radius = 0.78;
  const thickness = 0.045;

  // Closed arch cross-section: outer arc (-PI/2 to +PI/2) then inner arc back
  const halfPts = arcSegs + 1;
  const totalPts = halfPts * 2;
  const cols = totalPts + 1;
  const positions = new Float32Array((lenSegs + 1) * cols * 3);
  const uvs = new Float32Array((lenSegs + 1) * cols * 2);

  for (let s = 0; s <= lenSegs; s++) {
    const t = s / lenSegs;
    const z = (t - 0.5) * len;
    const crownDrop = Math.pow((t - 0.5) * 2, 2) * 0.035;
    for (let p = 0; p < cols; p++) {
      const idx = s * cols + p;
      const wrapped = p % totalPts;
      const isInner = wrapped >= halfPts;
      const k = isInner ? totalPts - 1 - wrapped : wrapped;
      const a = -Math.PI / 2 + (k / arcSegs) * Math.PI;
      const r = isInner ? radius - thickness : radius;
      const x = Math.sin(a) * r;
      const y = Math.cos(a) * r * 0.86 - crownDrop;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = k / arcSegs;
      uvs[idx * 2 + 1] = t * 1.4;
    }
  }

  const indices: number[] = [];
  for (let s = 0; s < lenSegs; s++) {
    for (let p = 0; p < totalPts; p++) {
      const a = s * cols + p;
      const b = (s + 1) * cols + p;
      const c = (s + 1) * cols + (p + 1);
      const d = s * cols + (p + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A traditional country boat (nouka) facing -Z, with a lofted wooden hull,
 * woven bamboo chhoi canopy, swinging brass hariken lantern, patched billowing sail,
 * steering oar and seated boatman.
 */
export function buildBoat(withSail: boolean, textures: TextureBank): BoatRig {
  const boat = new Group();
  const {
    hullWood,
    plankMat,
    darkWood,
    bambooMat,
    thatchMat,
    brassMat,
    ironMat,
    ropeMat,
    harikenGlass,
    sailMat,
    kurtaMat,
    lungiMat,
    skinMat,
  } = getBoatMaterials(textures);

  // 1. Lofted wooden hull & inner ribs/floorboards/thwarts
  addPart(boat, buildHullGeometry(), hullWood, 0, 0.14, 0);
  addPart(boat, new BoxGeometry(0.62, 0.04, 2.65), plankMat, 0, 0.24, 0);
  for (const bz of [-1.75, -0.85, 0.1, 1.05, 1.9]) {
    const span = bz === -1.75 || bz === 1.9 ? 1.15 : 1.56;
    addPart(boat, new BoxGeometry(span, 0.06, 0.24), plankMat, 0, 0.44, bz);
  }

  // Mooring ring & coiled hemp rope at bow, plus bamboo punting pole (logi)
  const bowRing = addPart(boat, new TorusGeometry(0.09, 0.022, 6, 12), ironMat, 0, 0.76, -3.15);
  bowRing.rotation.y = Math.PI / 2;
  const ropeCoil = addPart(boat, new TorusGeometry(0.18, 0.045, 7, 14), ropeMat, 0.18, 0.48, -2.05);
  ropeCoil.rotation.x = Math.PI / 2;
  const logi = addPart(boat, new CylinderGeometry(0.032, 0.045, 4.9, 6), bambooMat, -0.78, 0.62, 0.2);
  logi.rotation.x = Math.PI / 2 - 0.03;

  // 2. Woven bamboo canopy (chhoi) & dark bamboo structural ribs
  const canopyGroup = new Group();
  canopyGroup.position.set(0, 0.44, 0.48);
  addPart(canopyGroup, buildCanopyGeometry(), thatchMat, 0, 0, 0);
  for (const rz of [-0.9, -0.45, 0, 0.45, 0.9]) {
    const rib = addPart(canopyGroup, new TorusGeometry(0.79, 0.022, 5, 14, Math.PI), darkWood, 0, 0, rz);
    rib.scale.set(1, 0.86, 1);
  }
  boat.add(canopyGroup);

  // 3. Swinging brass hariken lantern suspended in front of the canopy
  const lanternPivot = new Group();
  lanternPivot.userData.dynamic = true;
  lanternPivot.position.set(0, 1.04, -0.62);
  addPart(lanternPivot, new CylinderGeometry(0.015, 0.015, 0.14, 5), ironMat, 0, -0.06, 0, false);
  addPart(lanternPivot, new ConeGeometry(0.11, 0.08, 10), brassMat, 0, -0.14, 0, false);
  addPart(lanternPivot, new SphereGeometry(0.075, 10, 8), harikenGlass, 0, -0.22, 0, false);
  addPart(lanternPivot, new CylinderGeometry(0.09, 0.1, 0.07, 10), brassMat, 0, -0.31, 0, false);
  boat.add(lanternPivot);

  // Arm bracket holding the lantern
  const bracket = addPart(boat, new CylinderGeometry(0.022, 0.028, 0.34, 6), darkWood, 0, 1.06, -0.48, false);
  bracket.rotation.x = Math.PI / 2 - 0.18;

  let lanternLight: PointLight | null = null;
  let lanternHalo: Sprite | null = null;
  let lanternHaloMat: SpriteMaterial | null = null;
  if (withSail) {
    lanternLight = new PointLight("#ffb35c", 0, 14, 1.7);
    lanternLight.position.set(0, -0.24, 0);
    lanternPivot.add(lanternLight);

    lanternHaloMat = new SpriteMaterial({
      map: textures.softGlow,
      color: "#ffbe66",
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    lanternHalo = new Sprite(lanternHaloMat);
    lanternHalo.position.set(0, -0.22, 0);
    lanternHalo.scale.setScalar(1.4);
    lanternHalo.layers.set(1);
    lanternHalo.visible = false;
    lanternPivot.add(lanternHalo);
  }

  // 4. Billowing patched sail, bamboo mast, rigging stays, steering oar & seated boatman
  let sailMesh: Mesh | null = null;
  let oarPivot: Group | null = null;
  let boatmanGroup: Group | null = null;

  if (withSail) {
    // Tapered bamboo mast & spars
    addPart(boat, new CylinderGeometry(0.042, 0.068, 4.45, 8), bambooMat, 0, 2.38, -1.28);
    const upperYard = addPart(boat, new CylinderGeometry(0.032, 0.038, 2.35, 7), bambooMat, 0, 4.22, -1.16);
    upperYard.rotation.x = Math.PI / 2 + 0.08;
    const lowerBoom = addPart(boat, new CylinderGeometry(0.028, 0.034, 2.3, 7), bambooMat, 0, 1.38, -1.14);
    lowerBoom.rotation.x = Math.PI / 2 + 0.04;

    // Taut rigging stays & halyards
    const staySpecs: Array<[Vector3, Vector3]> = [
      [new Vector3(0, 4.42, -1.28), new Vector3(0, 0.78, -3.12)],
      [new Vector3(0, 4.35, -1.28), new Vector3(0.86, 0.62, -0.55)],
      [new Vector3(0, 4.35, -1.28), new Vector3(-0.86, 0.62, -0.55)],
      [new Vector3(0, 1.38, -0.1), new Vector3(0.65, 0.48, 1.3)],
    ];
    for (const [p1, p2] of staySpecs) {
      const dir = p2.clone().sub(p1);
      const len = dir.length();
      const mid = p1.clone().add(p2).multiplyScalar(0.5);
      const rope = addPart(boat, new CylinderGeometry(0.01, 0.01, len, 4), ropeMat, mid.x, mid.y, mid.z, false);
      rope.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize());
    }

    // Subdivided billowing sailcloth
    const sailGeo = new PlaneGeometry(2.15, 2.75, 14, 16);
    const sPos = sailGeo.getAttribute("position");
    for (let i = 0; i < sPos.count; i++) {
      const u = sPos.getX(i) / 2.15 + 0.5; // [0, 1]
      const v = sPos.getY(i) / 2.75 + 0.5; // [0, 1]
      const belly = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.42;
      sPos.setZ(i, belly);
    }
    sailGeo.computeVertexNormals();
    sailMesh = addPart(boat, sailGeo, sailMat, 0.06, 2.8, -1.15);
    sailMesh.userData.dynamic = true;
    sailMesh.rotation.y = Math.PI / 2 + 0.14;
    sailMesh.rotation.x = 0.04;

    // Stern steering oar (boitha)
    oarPivot = new Group();
    oarPivot.userData.dynamic = true;
    oarPivot.position.set(0.46, 0.58, 2.38);
    const shaft = addPart(oarPivot, new CylinderGeometry(0.026, 0.032, 2.1, 6), bambooMat, 0, -0.55, 0.55);
    shaft.rotation.x = 0.68;
    const blade = addPart(oarPivot, new BoxGeometry(0.18, 0.72, 0.03), darkWood, 0, -1.32, 1.12);
    blade.rotation.x = 0.68;
    boat.add(oarPivot);

    // Traditional boatman silhouette seated at stern wearing a conical woven mathal hat
    boatmanGroup = new Group();
    boatmanGroup.userData.dynamic = true;
    boatmanGroup.position.set(0.18, 0.48, 2.02);
    addPart(boatmanGroup, new CylinderGeometry(0.2, 0.24, 0.34, 8), lungiMat, 0, 0.16, 0);
    addPart(boatmanGroup, new CylinderGeometry(0.16, 0.21, 0.42, 8), kurtaMat, 0, 0.48, 0);
    addPart(boatmanGroup, new SphereGeometry(0.12, 10, 8), skinMat, 0, 0.78, -0.02);
    // Woven bamboo mathal hat
    addPart(boatmanGroup, new ConeGeometry(0.32, 0.18, 12), thatchMat, 0, 0.9, -0.02);
    // Right arm reaching toward the steering oar
    const arm = addPart(boatmanGroup, new CylinderGeometry(0.042, 0.048, 0.44, 6), kurtaMat, 0.18, 0.48, 0.14);
    arm.rotation.z = -0.55;
    arm.rotation.x = 0.52;
    boat.add(boatmanGroup);
  }

  return {
    group: boat,
    lanternLight,
    update(time, speed, night) {
      lanternPivot.rotation.z = Math.sin(time * 1.65) * 0.065;
      lanternPivot.rotation.x = Math.cos(time * 1.2) * 0.04;
      const glow = 0.25 + night * 2.9;
      harikenGlass.emissiveIntensity = glow;
      if (lanternLight) {
        lanternLight.intensity = night * 14 * (0.94 + Math.sin(time * 9.5) * 0.06);
      }
      if (lanternHalo && lanternHaloMat) {
        const showHalo = night > 0.12;
        lanternHalo.visible = showHalo;
        if (showHalo) lanternHaloMat.opacity = night * 0.42;
      }
      if (sailMesh) {
        const breeze = 1 + Math.sin(time * 2.1) * 0.06 + Math.min(0.28, speed * 0.22);
        sailMesh.scale.z = breeze;
      }
      if (oarPivot) {
        const stroke = 0.7 + Math.min(2.2, speed * 1.4);
        oarPivot.rotation.z = Math.sin(time * stroke) * (0.08 + Math.min(0.16, speed * 0.09));
        oarPivot.rotation.x = Math.cos(time * stroke) * 0.06;
      }
      if (boatmanGroup) {
        boatmanGroup.rotation.x = Math.sin(time * 1.2) * (0.04 + Math.min(0.06, speed * 0.04));
      }
    },
  };
}

/**
 * A riverside stone ghat: mossy cut-stone steps with cheek walls, wet waterline steps,
 * spaced timber jetty on pilings, mooring bollard, and ornate cast-iron lamppost.
 */
export function buildGhat(textures: TextureBank, lanternMaterials: MeshStandardMaterial[]) {
  const ghat = new Group();
  const { stoneMat, wetStoneMat, plankMat, pilingMat, ironMat, lampGlass } = getGhatMaterials(
    textures,
    lanternMaterials,
  );

  // Stepped mossy cut-stone staircase descending into the water
  for (let i = 0; i < 6; i++) {
    const y = 0.42 - i * 0.32;
    const mat = y < 0.05 ? wetStoneMat : stoneMat;
    addPart(ghat, new BoxGeometry(1.05, 0.34, 3.4), mat, -i * 0.86, y, 0);
  }
  // Flanking stone cheek walls
  for (const side of [-1.85, 1.85]) {
    addPart(ghat, new BoxGeometry(4.6, 0.85, 0.34), stoneMat, -1.8, 0.15, side);
  }

  // Timber-plank jetty deck with spaced boards on pilings
  for (let i = 0; i < 7; i++) {
    addPart(ghat, new BoxGeometry(0.46, 0.12, 1.65), plankMat, -3.1 - i * 0.54, 0.36, 2.4);
  }
  for (const bx of [-3.1, -6.2]) {
    addPart(ghat, new BoxGeometry(3.5, 0.12, 0.14), pilingMat, -4.65, 0.24, bx === -3.1 ? 1.75 : 3.05);
  }
  for (const x of [-3.1, -4.65, -6.2]) {
    for (const z of [1.75, 3.05]) {
      addPart(ghat, new CylinderGeometry(0.09, 0.11, 2.1, 7), pilingMat, x, -0.65, z);
    }
  }
  // Mooring bollard
  addPart(ghat, new CylinderGeometry(0.11, 0.13, 0.55, 8), pilingMat, -5.85, 0.62, 1.85);

  // Ornate cast-iron lamppost at pier head
  addPart(ghat, new CylinderGeometry(0.11, 0.16, 0.35, 8), ironMat, -6.2, 0.54, 2.4);
  addPart(ghat, new CylinderGeometry(0.05, 0.08, 2.15, 8), ironMat, -6.2, 1.65, 2.4);
  addPart(ghat, new SphereGeometry(0.15, 10, 8), lampGlass, -6.2, 2.75, 2.4, false);
  addPart(ghat, new ConeGeometry(0.24, 0.18, 6), ironMat, -6.2, 2.94, 2.4);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    addPart(
      ghat,
      new CylinderGeometry(0.012, 0.012, 0.32, 4),
      ironMat,
      -6.2 + Math.cos(a) * 0.15,
      2.75,
      2.4 + Math.sin(a) * 0.15,
      false,
    );
  }

  return ghat;
}
