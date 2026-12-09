import {
  AdditiveBlending,
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from "three";
import type { LandmarkKind } from "./journey-data";
import type { TextureBank } from "./journey-textures";

export type Animate = (time: number) => void;

export type Kit = Readonly<{
  group: Group;
  animations: Animate[];
  lampLocalPos?: Vector3;
}>;

type MutableKit = {
  group: Group;
  animations: Animate[];
  lampLocalPos?: Vector3;
};

export type LandmarkFactory = Readonly<{
  buildLandmark: (kind: LandmarkKind) => Kit;
  buildSign: (id: string, posts?: boolean) => Group;
  lanternMaterials: MeshStandardMaterial[];
  updateLighting: (night: number) => void;
}>;

const SIGNS: Readonly<Record<string, readonly [string, string]>> = {
  gate: ["Md. Shahiduzzaman Bipul", "The river · 2022 to today"],
  campus: ["SUST", "CSE · 2022"],
  "first-hackathons": ["First hackathons", "2023"],
  codesamurai: ["CodeSamurai", "8th of 100+"],
  "infancyit-trainee": ["InfancyIT", "Sylhet · 2024"],
  "leading-university": ["LU Hackathon", "Champions · 2024"],
  "app-concept": ["app-concept GmbH", "Germany · 2024"],
  hacktheai: ["HackTheAI · Solvio", "Runner-up · 2025"],
  oxfam: ["Climate Action", "Champions · 2025"],
  council: ["InfancyIT", "Full-stack · 2026"],
  apyz: ["APYZ Ventures", "2026"],
  carnival: ["CSE Carnival", "Organizer · 2026"],
  "own-products": ["The workshop", "Jotno · Tick & Taka"],
  today: ["Let's collaborate", "Say hello"],
};

const UP = new Vector3(0, 1, 0);

function signTexture(title: string, subtitle: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 224;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#141d28";
    ctx.fillRect(0, 0, 512, 224);
    ctx.strokeStyle = "#f4b518";
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 204);
    ctx.fillStyle = "#f7f3ea";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let size = 62;
    ctx.font = `700 ${size}px system-ui, sans-serif`;
    while (ctx.measureText(title).width > 440 && size > 30) {
      size -= 2;
      ctx.font = `700 ${size}px system-ui, sans-serif`;
    }
    ctx.fillText(title, 256, 92);
    ctx.fillStyle = "#f4b518";
    ctx.font = "600 34px system-ui, sans-serif";
    ctx.fillText(subtitle, 256, 160);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Creates an isolated per-session factory of PBR architectural landmarks and signposts. */
export function createLandmarkFactory(textures: TextureBank): LandmarkFactory {
  const materialCache = new Map<string, Material>();
  const lanternMaterials: MeshStandardMaterial[] = [];
  const windowMaterials: MeshStandardMaterial[] = [];
  const signFaceMaterials: MeshStandardMaterial[] = [];

  function cached<T extends Material>(key: string, create: () => T): T {
    let mat = materialCache.get(key) as T | undefined;
    if (!mat) {
      mat = create();
      materialCache.set(key, mat);
    }
    return mat;
  }

  const plaster = (color: string) =>
    cached(`plaster:${color}`, () => {
      const m = new MeshStandardMaterial({
        color,
        map: textures.plaster.map,
        normalMap: textures.plaster.normalMap,
        roughnessMap: textures.plaster.roughnessMap,
        roughness: 0.9,
      });
      m.normalScale.set(0.8, 0.8);
      return m;
    });

  const brick = (color: string) =>
    cached(`brick:${color}`, () => {
      const m = new MeshStandardMaterial({
        color,
        map: textures.brick.map,
        normalMap: textures.brick.normalMap,
        roughnessMap: textures.brick.roughnessMap,
        roughness: 0.88,
      });
      m.normalScale.set(1.1, 1.1);
      return m;
    });

  const wood = (color: string) =>
    cached(`wood:${color}`, () => {
      const m = new MeshStandardMaterial({
        color,
        map: textures.wood.map,
        normalMap: textures.wood.normalMap,
        roughnessMap: textures.wood.roughnessMap,
        roughness: 0.84,
      });
      return m;
    });

  const stone = (color: string) =>
    cached(`stone:${color}`, () => {
      const m = new MeshStandardMaterial({
        color,
        map: textures.stone.map,
        normalMap: textures.stone.normalMap,
        roughnessMap: textures.stone.roughnessMap,
        roughness: 0.86,
      });
      return m;
    });

  const fabric = (color: string) =>
    cached(`fabric:${color}`, () =>
      new MeshStandardMaterial({
        color,
        normalMap: textures.cloth.normalMap,
        roughness: 0.9,
        side: DoubleSide,
      }),
    );

  const roofTile = (color: string) =>
    cached(`roof:${color}`, () =>
      new MeshStandardMaterial({
        color,
        normalMap: textures.corrugated.normalMap,
        roughnessMap: textures.corrugated.roughnessMap,
        roughness: 0.72,
        metalness: 0.14,
      }),
    );

  const metal = (color: string, roughness = 0.3) =>
    cached(`metal:${color}:${roughness}`, () =>
      new MeshStandardMaterial({
        color,
        metalness: 0.85,
        roughness,
      }),
    );

  const carPaint = (color: string) =>
    cached(`car:${color}`, () =>
      new MeshStandardMaterial({
        color,
        metalness: 0.6,
        roughness: 0.16,
        envMapIntensity: 1.5,
      }),
    );

  const glassWindow = (nightColor = "#ffd78a") =>
    cached(`glass:${nightColor}`, () => {
      const m = new MeshStandardMaterial({
        color: "#223142",
        map: textures.windowGlass,
        emissive: nightColor,
        emissiveMap: textures.windowGlass,
        emissiveIntensity: 0.04,
        roughness: 0.08,
        metalness: 0.2,
        envMapIntensity: 1.6,
      });
      windowMaterials.push(m);
      return m;
    });

  const lanternBulb = (color: string) =>
    cached(`bulb:${color}`, () => {
      const m = new MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.35,
        roughness: 0.2,
      });
      lanternMaterials.push(m);
      return m;
    });

  const foliageCardMat = () =>
    cached("landmark:foliage", () =>
      new MeshStandardMaterial({
        map: textures.leafCluster,
        alphaTest: 0.45,
        side: DoubleSide,
        roughness: 0.8,
        color: "#edf4df",
      }),
    );

  function add(
    parent: Group,
    geometry: BufferGeometry,
    material: Material,
    x: number,
    y: number,
    z: number,
    rotationY = 0,
    castShadow = true,
  ) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotationY;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    if (!castShadow) mesh.userData.noShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function box(
    parent: Group,
    w: number,
    h: number,
    d: number,
    material: Material,
    x: number,
    y: number,
    z: number,
    castShadow = true,
  ) {
    return add(parent, new BoxGeometry(w, h, d), material, x, y + h / 2, z, 0, castShadow);
  }

  function strut(
    parent: Group,
    p1: Vector3,
    p2: Vector3,
    radius: number,
    material: Material,
    castShadow = true,
  ) {
    const dir = p2.clone().sub(p1);
    const len = dir.length();
    const mid = p1.clone().add(p2).multiplyScalar(0.5);
    const mesh = add(parent, new CylinderGeometry(radius, radius, len, 6), material, mid.x, mid.y, mid.z, 0, castShadow);
    mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
    return mesh;
  }

  function framedWindow(
    parent: Group,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    frameMat: Material,
    nightColor = "#ffd78a",
  ) {
    box(parent, w + 0.14, h + 0.14, 0.1, frameMat, x, y - h / 2 - 0.07, z - 0.01);
    box(parent, w + 0.22, 0.08, 0.18, stone("#cfc7b4"), x, y - h / 2 - 0.12, z + 0.03);
    add(parent, new BoxGeometry(w, h, 0.06), glassWindow(nightColor), x, y, z + 0.02, 0, false);
  }

  function windowRow(
    parent: Group,
    count: number,
    width: number,
    y: number,
    z: number,
    frameMat: Material,
    nightColor = "#ffd78a",
  ) {
    const gap = width / count;
    for (let i = 0; i < count; i++) {
      framedWindow(parent, gap * 0.52, 0.68, -width / 2 + gap * (i + 0.5), y, z, frameMat, nightColor);
    }
  }

  function hipRoof(
    parent: Group,
    w: number,
    h: number,
    d: number,
    material: Material,
    x: number,
    y: number,
    z: number,
  ) {
    const geometry = new CylinderGeometry(0, 1, 1, 4, 1);
    geometry.rotateY(Math.PI / 4);
    geometry.scale(w * 0.74, h, d * 0.74);
    return add(parent, geometry, material, x, y + h / 2, z);
  }

  function gableRoof(
    parent: Group,
    w: number,
    h: number,
    d: number,
    material: Material,
    x: number,
    y: number,
    z: number,
  ) {
    const prism = new CylinderGeometry(1, 1, 1, 3, 1);
    prism.rotateZ(Math.PI / 2);
    prism.rotateX(-Math.PI / 2);
    prism.scale(w, h * 0.68, d * 0.58);
    return add(parent, prism, material, x, y + h * 0.34, z);
  }

  function catenaryCable(
    parent: Group,
    p1: Vector3,
    p2: Vector3,
    sag: number,
    segments: number,
    radius: number,
    material: Material,
    onPoint?: (pt: Vector3, idx: number) => void,
  ) {
    const pts: Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = p1.clone().lerp(p2, t);
      p.y -= 4 * sag * t * (1 - t);
      pts.push(p);
    }
    for (let i = 0; i < segments; i++) {
      strut(parent, pts[i], pts[i + 1], radius, material, false);
    }
    if (onPoint) {
      for (let i = 1; i < segments; i++) onPoint(pts[i], i);
    }
  }

  function person(parent: Group, x: number, z: number, shirtColor: string) {
    add(parent, new CylinderGeometry(0.15, 0.21, 0.72, 8), fabric(shirtColor), x, 0.36, z);
    add(parent, new SphereGeometry(0.14, 10, 8), plaster("#d4a57c"), x, 0.86, z);
  }

  function shrub(parent: Group, x: number, y: number, z: number, scale = 1) {
    const g = new Group();
    g.position.set(x, y, z);
    const cardMat = foliageCardMat();
    for (let i = 0; i < 4; i++) {
      const card = add(g, new PlaneGeometry(1.4 * scale, 1.2 * scale), cardMat, 0, 0.55 * scale, 0, (i / 4) * Math.PI);
      card.rotation.x = (i % 2 === 0 ? 1 : -1) * 0.22;
    }
    parent.add(g);
  }

  // ---- Signposts -----------------------------------------------------------

  function buildSign(id: string, posts = true) {
    const [title, subtitle] = SIGNS[id] ?? [id, ""];
    const group = new Group();
    const postMat = wood("#553823");
    if (posts) {
      box(group, 0.16, 2.5, 0.16, postMat, -1.72, 0, 0);
      box(group, 0.16, 2.5, 0.16, postMat, 1.72, 0, 0);
      box(group, 3.85, 0.14, 0.24, postMat, 0, 2.94, 0);
      gableRoof(group, 4.1, 0.65, 0.55, roofTile("#5e422c"), 0, 3.06, 0);
    }
    // Timber backing frame
    box(group, 3.74, 1.7, 0.14, postMat, 0, 1.26, 0);
    const tex = textures.track(signTexture(title, subtitle));
    const face = new MeshStandardMaterial({
      map: tex,
      emissive: "#fff4d6",
      emissiveMap: tex,
      emissiveIntensity: 0.08,
      roughness: 0.55,
      metalness: 0.05,
    });
    signFaceMaterials.push(face);
    add(group, new BoxGeometry(3.52, 1.52, 0.04), face, 0, 2.11, 0.07, 0, false);

    // Small brass hood lamp above plaque
    box(group, 0.28, 0.08, 0.18, metal("#353942", 0.35), 0, 2.9, 0.26, false);
    add(group, new SphereGeometry(0.06, 8, 6), lanternBulb("#ffda8e"), 0, 2.86, 0.28, 0, false);
    return group;
  }

  // ---- Landmarks -----------------------------------------------------------

  function gate(kit: MutableKit) {
    const g = kit.group;
    const bamboo = wood("#9a7742");
    const lash = wood("#462f1d");
    const masonry = stone("#8d8778");

    // Stone river footings & twin braced pillars
    for (const side of [-1, 1]) {
      const px = side * 9.5;
      add(g, new CylinderGeometry(0.7, 0.95, 2.1, 8), masonry, px, -0.75, 0);
      add(g, new CylinderGeometry(0.24, 0.32, 7.6, 8), bamboo, px - side * 0.28, 3.3, -0.25);
      add(g, new CylinderGeometry(0.24, 0.32, 7.6, 8), bamboo, px + side * 0.28, 3.3, 0.25);
      strut(g, new Vector3(px - side * 0.28, 1.8, -0.25), new Vector3(px + side * 0.28, 5.2, 0.25), 0.1, lash);
    }

    // Lintel & woven ornamental header beam
    box(g, 20.6, 0.45, 0.65, lash, 0, 6.2, 0);
    box(g, 19.8, 0.72, 0.45, plaster("#b88e4f"), 0, 5.45, 0);
    gableRoof(g, 21.2, 0.85, 1.1, roofTile("#7c5330"), 0, 6.62, 0);

    // Drooping catenary cable with hanging brass lanterns
    catenaryCable(
      g,
      new Vector3(-9.1, 5.65, 0.32),
      new Vector3(9.1, 5.65, 0.32),
      0.85,
      16,
      0.018,
      metal("#22262e", 0.5),
      (pt, idx) => {
        if (idx % 2 === 0) {
          add(g, new CylinderGeometry(0.012, 0.012, 0.18, 4), metal("#22262e", 0.5), pt.x, pt.y - 0.09, pt.z, 0, false);
          add(g, new SphereGeometry(0.11, 8, 6), lanternBulb("#ffd98a"), pt.x, pt.y - 0.22, pt.z, 0, false);
        }
      },
    );
    kit.lampLocalPos = new Vector3(0, 4.8, 0.4);
  }

  function campus(kit: MutableKit) {
    const g = kit.group;
    const wallBrick = brick("#aa4f3c");
    const wallCream = plaster("#efe5d2");
    const trim = stone("#d4cab6");
    const roofMat = roofTile("#9c4430");

    // Main academic block with recessed veranda arches
    box(g, 11.4, 2.2, 5.2, wallBrick, 0, 0, 0);
    box(g, 11.4, 2.2, 5.2, wallCream, 0, 2.2, 0);
    for (let i = -2; i <= 2; i++) {
      add(g, new CylinderGeometry(0.16, 0.19, 2.2, 8), trim, i * 2.1, 1.1, 2.66);
    }
    box(g, 11.8, 0.24, 5.6, trim, 0, 4.4, 0);
    hipRoof(g, 12.2, 1.4, 5.9, roofMat, 0, 4.64, 0);

    windowRow(g, 6, 9.8, 1.25, 2.6, wood("#3d2a1c"));
    windowRow(g, 6, 9.8, 3.3, 2.6, wood("#3d2a1c"));

    // Multi-tier university clock tower
    box(g, 2.7, 9.2, 2.7, wallCream, 0, 0, 1.45);
    box(g, 2.95, 0.3, 2.95, trim, 0, 4.6, 1.45);
    box(g, 2.95, 0.35, 2.95, trim, 0, 8.95, 1.45);
    hipRoof(g, 3.1, 2.4, 3.1, roofMat, 0, 9.3, 1.45);

    const clockMat = new MeshStandardMaterial({ map: textures.clockFace, roughness: 0.45 });
    const dial = add(g, new CylinderGeometry(0.84, 0.84, 0.1, 24), clockMat, 0, 7.25, 2.82);
    dial.rotation.x = Math.PI / 2;

    // Stone entrance steps with flank cheek walls
    for (let i = 0; i < 4; i++) {
      box(g, 4.2 - i * 0.5, 0.2, 0.52, trim, 0, i * 0.2, 3.05 + (3 - i) * 0.48);
    }
    for (const sx of [-4.4, 4.4]) shrub(g, sx, 0, 3.5, 1.1);
    kit.lampLocalPos = new Vector3(0, 3.2, 3.6);
  }

  function tent(kit: MutableKit) {
    const g = kit.group;
    const canvas = fabric("#d97145");
    const timber = wood("#6d482d");
    const iron = metal("#2d323b", 0.45);

    // Tensioned pitched canvas pavilion + ridge pole & corner guy ropes
    const shell = new ConeGeometry(4.3, 4.4, 4, 1, true);
    shell.rotateY(Math.PI / 4);
    add(g, shell, canvas, 0, 2.25, 0);
    add(g, new CylinderGeometry(0.08, 0.1, 4.7, 7), timber, 0, 2.35, 0);
    for (const [gx, gz] of [[-3.8, 3.2], [3.8, 3.2], [-3.8, -3.2], [3.8, -3.2]]) {
      strut(g, new Vector3(gx * 0.72, 2.1, gz * 0.72), new Vector3(gx * 1.12, 0.05, gz * 1.12), 0.018, fabric("#c4b496"), false);
    }

    // Timber workbench with thin open laptops
    box(g, 3.5, 0.09, 1.25, timber, 0, 0.78, 2.45);
    for (const lx of [-1.55, 1.55]) {
      for (const lz of [1.95, 2.95]) box(g, 0.09, 0.78, 0.09, timber, lx, 0, lz);
    }
    const screenMat = new MeshStandardMaterial({
      map: textures.laptopScreen,
      emissive: "#89d0ff",
      emissiveMap: textures.laptopScreen,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    });
    for (const x of [-0.95, 0.1, 1.05]) {
      box(g, 0.62, 0.03, 0.44, metal("#353944", 0.35), x, 0.87, 2.35);
      const lid = add(g, new BoxGeometry(0.62, 0.4, 0.025), metal("#262a33", 0.35), x, 1.07, 2.12);
      lid.rotation.x = -0.25;
      const scr = add(g, new PlaneGeometry(0.56, 0.34), screenMat, x, 1.07, 2.14, 0, false);
      scr.rotation.x = -0.25;
    }

    // Twin front poles with catenary Edison string lights
    box(g, 0.12, 4.7, 0.12, timber, -4, 0, 3.3);
    box(g, 0.12, 4.7, 0.12, timber, 4, 0, 3.3);
    catenaryCable(
      g,
      new Vector3(-4, 4.5, 3.3),
      new Vector3(4, 4.5, 3.3),
      0.7,
      12,
      0.014,
      iron,
      (pt) => {
        add(g, new SphereGeometry(0.08, 8, 6), lanternBulb("#ffe08a"), pt.x, pt.y - 0.08, pt.z, 0, false);
      },
    );

    person(g, -1.9, 3.25, "#3d5a80");
    person(g, 2.0, 3.45, "#d4512b");
    kit.lampLocalPos = new Vector3(0, 3.2, 2.8);
  }

  function podium(kit: MutableKit) {
    const g = kit.group;
    const marble = stone("#ebe6da");
    const slate = stone("#d4cec0");
    const brass = metal("#d4a437", 0.24);
    const gold = metal("#f2b632", 0.16);
    const walnut = wood("#4d3221");

    // Chamfered 3-tier podium with brass plinth trim
    box(g, 2.3, 2.4, 2.1, marble, 0, 0, 0);
    box(g, 2.4, 0.12, 2.2, brass, 0, 2.36, 0);
    box(g, 2.2, 1.65, 2.0, slate, -2.25, 0, 0);
    box(g, 2.2, 1.15, 2.0, slate, 2.25, 0, 0);
    add(g, new BoxGeometry(0.75, 0.75, 0.04), brass, 0, 1.35, 1.07);

    // Metallic gold trophy with handles on walnut pedestal
    const trophyGroup = new Group();
    trophyGroup.userData.dynamic = true;
    trophyGroup.position.set(0, 2.48, 0);
    box(trophyGroup, 0.88, 0.22, 0.88, walnut, 0, 0, 0);
    add(trophyGroup, new CylinderGeometry(0.16, 0.32, 0.55, 14), gold, 0, 0.48, 0);
    add(trophyGroup, new SphereGeometry(0.42, 16, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), gold, 0, 1.05, 0);
    for (const side of [-1, 1]) {
      const handle = add(trophyGroup, new TorusGeometry(0.24, 0.04, 8, 14, Math.PI), gold, side * 0.42, 0.98, 0);
      handle.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    }
    g.add(trophyGroup);
    kit.animations.push((time) => {
      trophyGroup.rotation.y = time * 0.55;
    });

    // Timber poles & catenary bunting
    box(g, 0.14, 4.7, 0.14, walnut, -3.7, 0, -1.2);
    box(g, 0.14, 4.7, 0.14, walnut, 3.7, 0, -1.2);
    const flagColors = ["#c94a29", "#eab23b", "#3875c4", "#488955"];
    catenaryCable(
      g,
      new Vector3(-3.7, 4.55, -1.2),
      new Vector3(3.7, 4.55, -1.2),
      0.55,
      9,
      0.015,
      walnut,
      (pt, idx) => {
        const flag = new ConeGeometry(0.32, 0.72, 3);
        flag.rotateZ(Math.PI);
        add(g, flag, fabric(flagColors[idx % flagColors.length]), pt.x, pt.y - 0.36, pt.z);
      },
    );
    kit.lampLocalPos = new Vector3(0, 3.6, 1.4);
  }

  function tea(kit: MutableKit) {
    const g = kit.group;
    const teaDark = new MeshStandardMaterial({
      color: "#386f33",
      normalMap: textures.ground.normalMap,
      roughness: 0.82,
    });
    const teaLight = new MeshStandardMaterial({
      color: "#4a863e",
      normalMap: textures.ground.normalMap,
      roughness: 0.78,
    });

    // Sculpted continuous undulating tea-garden terrace ridges
    for (let row = 0; row < 5; row++) {
      const geo = new BoxGeometry(11.4, 0.72, 1.18, 16, 1, 2);
      const pos = geo.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i);
        const py = pos.getY(i);
        const wave = Math.sin(px * 0.75 + row * 1.3) * 0.12 + Math.cos(px * 1.4 - row) * 0.06;
        if (py > 0) pos.setY(i, py + wave);
      }
      geo.computeVertexNormals();
      add(g, geo, row % 2 ? teaDark : teaLight, 0, 0.34 + row * 0.52, -2.0 - row * 1.35);
    }

    // Wide-crowned tea-estate shade trees
    for (const x of [-5.5, 5.5]) {
      add(g, new CylinderGeometry(0.16, 0.24, 5.2, 8), wood("#5f422b"), x, 2.6, -3.2);
      for (let c = 0; c < 5; c++) {
        const card = add(g, new PlaneGeometry(3.2, 2.2), foliageCardMat(), x, 5.3, -3.2, (c / 5) * Math.PI);
        card.rotation.x = 0.25;
      }
    }

    // Modern concrete-and-glass Sylhet studio office
    box(g, 5.2, 3.0, 3.5, plaster("#f1ece2"), 0, 0, 2.7);
    box(g, 5.2, 2.6, 3.5, plaster("#dce5ec"), 0, 3.0, 2.7);
    windowRow(g, 4, 4.3, 1.55, 4.46, metal("#2e3542", 0.35));
    windowRow(g, 4, 4.3, 4.3, 4.46, metal("#2e3542", 0.35), "#bfe6ff");
    box(g, 5.6, 0.26, 3.9, metal("#384050", 0.4), 0, 5.6, 2.7);
    box(g, 5.3, 0.08, 0.8, metal("#3b4250", 0.35), 0, 3.0, 4.65);
    box(g, 5.3, 0.75, 0.06, glassWindow("#cfe9ff"), 0, 3.08, 5.02, false);
    kit.lampLocalPos = new Vector3(0, 2.8, 4.4);
  }

  function house(kit: MutableKit) {
    const g = kit.group;
    const stucco = plaster("#f6f0e4");
    const beam = wood("#453022");
    const tile = roofTile("#8b382a");

    // German half-timbered (Fachwerk) house
    box(g, 6.2, 4.1, 4.5, stucco, 0, 0, 0);
    for (const x of [-3.0, -1.0, 1.0, 3.0]) box(g, 0.2, 4.1, 0.14, beam, x, 0, 2.24);
    box(g, 6.24, 0.2, 0.14, beam, 0, 1.98, 2.24);
    // Diagonal timber braces
    for (const side of [-1, 1]) {
      strut(g, new Vector3(side * 2.95, 2.05, 2.28), new Vector3(side * 1.05, 4.0, 2.28), 0.075, beam);
    }
    gableRoof(g, 6.9, 3.1, 5.2, tile, 0, 4.1, 0);
    box(g, 0.65, 1.8, 0.65, brick("#8d3c2d"), -1.8, 4.8, -0.6);
    windowRow(g, 3, 4.6, 1.05, 2.28, beam);
    windowRow(g, 3, 4.6, 3.05, 2.28, beam);

    // Realistic contoured German sedan (ExtrudeGeometry silhouette)
    const car = new Group();
    car.position.set(0.4, 0, 4.75);
    car.rotation.y = 0.34;

    const bodyShape = new Shape();
    bodyShape.moveTo(-1.72, 0.28);
    bodyShape.lineTo(1.74, 0.28);
    bodyShape.lineTo(1.78, 0.56);
    bodyShape.lineTo(1.62, 0.78);
    bodyShape.lineTo(0.86, 0.88);
    bodyShape.lineTo(0.32, 1.38);
    bodyShape.lineTo(-0.76, 1.38);
    bodyShape.lineTo(-1.38, 0.92);
    bodyShape.lineTo(-1.74, 0.84);
    bodyShape.closePath();

    const bodyGeo = new ExtrudeGeometry(bodyShape, {
      depth: 1.54,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    bodyGeo.translate(0, 0, -0.77);
    add(car, bodyGeo, carPaint("#2358b3"), 0, 0, 0);

    // Tinted glass cabin strip
    const cabinGlass = new MeshStandardMaterial({
      color: "#1a2838",
      emissive: "#a4d4ff",
      emissiveIntensity: 0.1,
      roughness: 0.06,
      metalness: 0.25,
      envMapIntensity: 1.8,
    });
    windowMaterials.push(cabinGlass);
    add(car, new BoxGeometry(1.52, 0.38, 1.48), cabinGlass, -0.22, 1.14, 0, 0, false);

    // Alloy wheels & rubber tires
    const tireMat = new MeshStandardMaterial({ color: "#191c22", roughness: 0.88 });
    const rimMat = metal("#d0d6df", 0.22);
    for (const [wx, wz] of [[-1.08, 0.78], [1.08, 0.78], [-1.08, -0.78], [1.08, -0.78]]) {
      const tire = add(car, new CylinderGeometry(0.35, 0.35, 0.24, 16), tireMat, wx, 0.35, wz);
      tire.rotation.x = Math.PI / 2;
      const rim = add(car, new CylinderGeometry(0.21, 0.21, 0.26, 10), rimMat, wx, 0.35, wz, 0, false);
      rim.rotation.x = Math.PI / 2;
    }

    // Chrome grille, LED headlights & ruby taillights
    box(car, 0.06, 0.22, 0.76, metal("#d2d8e2", 0.2), 1.81, 0.42, 0, false);
    for (const lz of [-0.52, 0.52]) {
      add(car, new BoxGeometry(0.06, 0.14, 0.28), lanternBulb("#fff5d4"), 1.81, 0.64, lz, 0, false);
      add(car, new BoxGeometry(0.06, 0.12, 0.28), lanternBulb("#ff3b3b"), -1.78, 0.66, lz, 0, false);
    }

    g.add(car);
    kit.lampLocalPos = new Vector3(0, 2.6, 2.4);
  }

  function climate(kit: MutableKit) {
    const g = kit.group;
    const fiberglass = metal("#eef2f6", 0.35);
    const steel = metal("#8e98a4", 0.4);

    // Sleek tapered wind turbine with aerodynamic rotor
    add(g, new CylinderGeometry(0.18, 0.42, 11.2, 12), fiberglass, -3, 5.6, -1);
    box(g, 0.68, 0.62, 1.35, fiberglass, -3, 11.1, -1);
    const rotor = new Group();
    rotor.userData.dynamic = true;
    rotor.position.set(-3, 11.4, -0.22);
    const spinner = add(rotor, new ConeGeometry(0.26, 0.55, 12), fiberglass, 0, 0, 0.18, 0, false);
    spinner.rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const bladeGeo = new ConeGeometry(0.2, 4.6, 6);
      bladeGeo.scale(1, 1, 0.22);
      bladeGeo.translate(0, 2.35, 0);
      const blade = new Mesh(bladeGeo, fiberglass);
      blade.castShadow = true;
      const arm = new Group();
      arm.rotation.z = (i * Math.PI * 2) / 3;
      arm.add(blade);
      rotor.add(arm);
    }
    g.add(rotor);
    kit.animations.push((time) => {
      rotor.rotation.z = time * 1.35;
    });

    // Open-frame 4-leg cross-braced steel lattice telecom tower
    const tx = 3.2;
    const tz = -1.5;
    const baseHalf = 0.72;
    const topHalf = 0.22;
    const hTower = 8.4;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    for (const [cx, cz] of corners) {
      strut(g, new Vector3(tx + cx * baseHalf, 0, tz + cz * baseHalf), new Vector3(tx + cx * topHalf, hTower, tz + cz * topHalf), 0.045, steel);
    }
    for (let tier = 0; tier < 4; tier++) {
      const y0 = (tier / 4) * hTower;
      const y1 = ((tier + 1) / 4) * hTower;
      const w0 = baseHalf + (topHalf - baseHalf) * (tier / 4);
      const w1 = baseHalf + (topHalf - baseHalf) * ((tier + 1) / 4);
      for (let side = 0; side < 4; side++) {
        const [ax, az] = corners[side];
        const [bx, bz] = corners[(side + 1) % 4];
        strut(g, new Vector3(tx + ax * w0, y0, tz + az * w0), new Vector3(tx + bx * w1, y1, tz + bz * w1), 0.025, steel, false);
        strut(g, new Vector3(tx + bx * w0, y0, tz + bz * w0), new Vector3(tx + ax * w1, y1, tz + az * w1), 0.025, steel, false);
      }
    }
    const dish = add(g, new SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), fiberglass, tx, 6.7, tz + 0.45);
    dish.rotation.x = Math.PI / 2;
    const beacon = add(g, new SphereGeometry(0.15, 8, 6), lanternBulb("#ff4d4d"), tx, hTower + 0.15, tz, 0, false);
    beacon.userData.dynamic = true;
    kit.animations.push((time) => {
      beacon.visible = Math.sin(time * 3) > 0;
    });

    // Bangladeshi corrugated-tin & woven-bamboo homesteads (tin-er ghor)
    const bambooWall = plaster("#dfcda8");
    const tinRoof = roofTile("#6f8b6d");
    const postWood = wood("#553924");
    for (const [hx, hz] of [[0, 2.6], [2.4, 3.5], [-1.9, 3.7]]) {
      box(g, 1.9, 1.38, 1.65, bambooWall, hx, 0, hz);
      gableRoof(g, 2.25, 0.95, 2.05, tinRoof, hx, 1.38, hz);
      box(g, 0.07, 1.38, 0.07, postWood, hx - 0.85, 0, hz + 0.84);
      box(g, 0.07, 1.38, 0.07, postWood, hx + 0.85, 0, hz + 0.84);
    }

    // Stone-rimmed natural pond (pukur)
    add(g, new TorusGeometry(2.45, 0.18, 6, 20), stone("#7d786a"), -0.5, 0.08, -3.6).rotation.x = Math.PI / 2;
    add(
      g,
      new CylinderGeometry(2.35, 2.35, 0.08, 20),
      new MeshStandardMaterial({ color: "#2b6c84", roughness: 0.12, metalness: 0.18 }),
      -0.5,
      0.06,
      -3.6,
      0,
      false,
    );
    kit.lampLocalPos = new Vector3(0, 1.8, 3.4);
  }

  function council(kit: MutableKit) {
    const g = kit.group;
    const plinth = stone("#d4ccb9");
    const stucco = plaster("#f3ede0");
    const colMat = plaster("#fbf8f1");
    const domeMat = metal("#648e87", 0.36);
    const gold = metal("#dfb040", 0.25);

    box(g, 12.4, 0.85, 6.6, plinth, 0, 0, 0);
    box(g, 11.2, 4.7, 4.7, stucco, 0, 0.85, -0.6);

    // 6 classical columns with plinth bases & capitals
    for (let i = 0; i < 6; i++) {
      const cx = -4.5 + i * 1.8;
      box(g, 0.85, 0.26, 0.85, plinth, cx, 0.85, 2.22);
      add(g, new CylinderGeometry(0.28, 0.34, 4.05, 12), colMat, cx, 3.12, 2.22);
      box(g, 0.82, 0.24, 0.82, plinth, cx, 5.1, 2.22);
    }

    // Entablature & recessed tympanum pediment
    box(g, 11.8, 0.52, 5.8, plinth, 0, 5.34, 0);
    gableRoof(g, 11.5, 1.75, 2.7, stucco, 0, 5.86, 1.25);

    // Ribbed verdigris copper dome with brass finial
    add(g, new SphereGeometry(1.9, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMat, 0, 5.86, -1.6);
    add(g, new CylinderGeometry(0.05, 0.12, 0.9, 8), gold, 0, 8.15, -1.6);

    // Tall recessed windows & civic banners
    windowRow(g, 5, 8.2, 3.1, 1.78, plinth, "#ffe2a0");
    for (const bx of [-5.45, 5.45]) {
      box(g, 0.65, 2.6, 0.08, fabric("#244c8e"), bx, 2.2, 1.78);
    }
    kit.lampLocalPos = new Vector3(0, 3.8, 3.2);
  }

  function tower(kit: MutableKit) {
    const g = kit.group;
    const steel = metal("#36455a", 0.32);
    const mullion = metal("#7a889c", 0.28);

    // Architectural glass-and-steel skyscraper
    box(g, 4.1, 14.2, 4.1, steel, 0, 0, -1);
    for (let floor = 0; floor < 12; floor++) {
      const fy = 1.05 + floor * 1.08;
      box(g, 4.24, 0.16, 4.24, mullion, 0, fy - 0.38, -1);
      add(
        g,
        new BoxGeometry(3.65, 0.58, 0.08),
        glassWindow(floor % 3 ? "#9fd4ff" : "#ffe3a3"),
        0,
        fy,
        1.06,
        0,
        false,
      );
    }
    for (const mx of [-1.4, 0, 1.4]) box(g, 0.1, 14.1, 0.12, mullion, mx, 0, 1.08);

    // Rooftop mechanical penthouse & aviation spire
    box(g, 2.4, 1.1, 2.4, steel, 0, 14.2, -1);
    box(g, 0.18, 2.5, 0.18, mullion, 0, 15.3, -1);
    const tip = add(g, new SphereGeometry(0.18, 8, 6), lanternBulb("#ff5a5a"), 0, 17.9, -1, 0, false);
    tip.userData.dynamic = true;
    kit.animations.push((time) => {
      tip.visible = Math.sin(time * 2.4) > -0.2;
    });

    // Server rack pavilion with status LEDs
    for (let i = 0; i < 3; i++) {
      const x = -5 + i * 1.6;
      box(g, 1.2, 2.2, 1.2, metal("#242c3c", 0.4), x, 0, 2.6);
      add(g, new BoxGeometry(0.8, 0.12, 0.05), lanternBulb("#5dff9f"), x, 1.6, 3.22, 0, false);
      add(g, new BoxGeometry(0.8, 0.12, 0.05), lanternBulb("#5dff9f"), x, 1.1, 3.22, 0, false);
    }

    // Brushed-gold kinetic ring sculpture on stone plinth
    box(g, 1.4, 0.5, 1.4, stone("#aba69a"), 4.6, 0, 2.8);
    const ring = add(g, new TorusGeometry(1.15, 0.11, 10, 28), metal("#eab438", 0.2), 4.6, 2.25, 2.8);
    ring.userData.dynamic = true;
    kit.animations.push((time) => {
      ring.rotation.y = time * 0.9;
    });
    kit.lampLocalPos = new Vector3(0, 3.2, 2.8);
  }

  function stage(kit: MutableKit) {
    const g = kit.group;
    const deck = metal("#252933", 0.72);
    const truss = metal("#96a0ab", 0.34);

    // Stage deck & steps
    box(g, 10.2, 1.0, 5.2, deck, 0, 0, 0);
    box(g, 2.6, 0.5, 0.9, deck, 0, 0, 2.95);

    // High-res LED stage backdrop
    const ledMat = new MeshStandardMaterial({
      map: textures.stageScreen,
      emissive: "#ffffff",
      emissiveMap: textures.stageScreen,
      emissiveIntensity: 0.85,
      roughness: 0.35,
    });
    add(g, new BoxGeometry(8.2, 4.1, 0.14), ledMat, 0, 3.25, -2.25, 0, false);

    // Open aluminum truss rig
    for (const tx of [-5.0, 5.0]) {
      box(g, 0.28, 6.6, 0.28, truss, tx, 0, -2.2);
      // Speaker cabinet stacks
      box(g, 1.1, 1.9, 0.9, metal("#1c1f26", 0.65), tx > 0 ? tx - 0.9 : tx + 0.9, 1.0, -0.9);
    }
    box(g, 10.4, 0.3, 0.3, truss, 0, 6.5, -2.2);

    // Moving-head spotlights with soft translucent volumetric cones
    const beamMaterials: MeshBasicMaterial[] = [];
    const lightHeads: MeshBasicMaterial[] = [];
    for (let i = 0; i < 5; i++) {
      const lx = -4 + i * 2;
      const headMat = new MeshBasicMaterial({ color: "#ffd98a" });
      lightHeads.push(headMat);
      const lamp = add(g, new ConeGeometry(0.24, 0.46, 10), headMat, lx, 6.22, -2.0, 0, false);
      lamp.userData.dynamic = true;
      lamp.rotation.x = Math.PI;

      const beamMat = new MeshBasicMaterial({
        color: "#ffd98a",
        transparent: true,
        opacity: 0.08,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      beamMaterials.push(beamMat);
      const beam = add(g, new ConeGeometry(1.45, 5.4, 14, 1, true), beamMat, lx, 3.45, -1.2, 0, false);
      beam.userData.dynamic = true;
      beam.rotation.x = -0.28;
    }

    kit.animations.push((time) => {
      for (let i = 0; i < 5; i++) {
        const hue = (time * 0.07 + i * 0.18) % 1;
        lightHeads[i].color.setHSL(hue, 0.85, 0.62);
        beamMaterials[i].color.setHSL(hue, 0.85, 0.6);
        beamMaterials[i].opacity = 0.055 + Math.sin(time * 2.1 + i) * 0.025;
      }
    });

    const shirts = ["#c84d2c", "#3a76c2", "#dfa634", "#478552", "#7d54b5", "#d26f8f"];
    for (let i = 0; i < 16; i++) {
      person(g, -4.5 + (i % 8) * 1.3 + (i > 7 ? 0.6 : 0), 4.1 + Math.floor(i / 8) * 1.15, shirts[i % shirts.length]);
    }
    kit.lampLocalPos = new Vector3(0, 4.2, 1.5);
  }

  function workshop(kit: MutableKit) {
    const g = kit.group;
    const timber = wood("#8e603b");
    const wainscot = brick("#954836");
    const darkBeam = wood("#47301f");
    const shingle = roofTile("#423024");

    // Cabin with lower brick wainscoting, wood siding & overhanging shingled roof
    box(g, 5.7, 1.1, 4.3, wainscot, 0, 0, 0);
    box(g, 5.6, 2.15, 4.2, timber, 0, 1.1, 0);
    gableRoof(g, 6.7, 2.5, 5.1, shingle, 0, 3.25, 0);

    // Front timber porch deck & posts
    box(g, 5.6, 0.22, 1.35, darkBeam, 0, 0, 2.75);
    for (const px of [-2.5, 2.5]) box(g, 0.14, 3.1, 0.14, darkBeam, px, 0.2, 3.3);

    // Brick chimney with rising translucent smoke wisps
    box(g, 0.68, 2.2, 0.68, wainscot, 1.65, 3.7, -0.75);
    const smokeSprites: Sprite[] = [];
    for (let i = 0; i < 4; i++) {
      const sMat = new SpriteMaterial({
        map: textures.softGlow,
        color: "#d4dae2",
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
      });
      const sp = new Sprite(sMat);
      sp.position.set(1.65, 6.2 + i * 0.85, -0.75);
      sp.scale.setScalar(0.85 + i * 0.3);
      sp.userData.noShadow = true;
      g.add(sp);
      smokeSprites.push(sp);
    }
    kit.animations.push((time) => {
      for (let i = 0; i < smokeSprites.length; i++) {
        const phase = (time * 0.28 + i * 0.25) % 1;
        const sp = smokeSprites[i];
        sp.position.set(1.65 + Math.sin(time * 1.1 + i) * 0.22 + phase * 0.35, 5.95 + phase * 3.1, -0.75);
        sp.scale.setScalar(0.65 + phase * 1.45);
        sp.material.opacity = Math.sin(phase * Math.PI) * 0.24;
      }
    });

    // Warm paned cabin windows & door
    framedWindow(g, 1.15, 0.95, -1.45, 1.85, 2.12, darkBeam, "#ffc46b");
    framedWindow(g, 1.15, 0.95, 1.45, 1.85, 2.12, darkBeam, "#ffc46b");
    box(g, 1.0, 2.05, 0.1, darkBeam, 0, 0.22, 2.12);
    framedWindow(g, 0.6, 0.72, 0, 1.6, 2.17, darkBeam, "#ffdf9e");

    // Outdoor workbench with glowing laptop/monitor & brass desk lamp
    box(g, 2.6, 0.08, 1.0, timber, 3.6, 0.85, 3.0);
    for (const lx of [2.5, 4.7]) box(g, 0.09, 0.85, 0.8, darkBeam, lx, 0, 3.0);
    const scrMat = new MeshStandardMaterial({
      map: textures.laptopScreen,
      emissive: "#8fd3ff",
      emissiveMap: textures.laptopScreen,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    });
    const scr = add(g, new BoxGeometry(0.92, 0.56, 0.04), scrMat, 3.6, 1.24, 2.8, 0, false);
    scr.rotation.x = -0.18;
    add(g, new CylinderGeometry(0.03, 0.05, 0.55, 6), metal("#b88e3d", 0.28), 4.45, 1.2, 2.85, 0, false);
    add(g, new SphereGeometry(0.08, 8, 6), lanternBulb("#ffe29a"), 4.35, 1.46, 2.9, 0, false);

    kit.lampLocalPos = new Vector3(2.8, 2.2, 2.8);
  }

  function campfire(kit: MutableKit) {
    const g = kit.group;
    const riverStone = stone("#7c776b");
    const charredLog = wood("#362519");

    // Natural river-stone ring & charred firewood logs
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      add(g, new SphereGeometry(0.24 + (i % 2) * 0.06, 7, 6), riverStone, Math.cos(a) * 1.15, 0.14, Math.sin(a) * 1.15);
    }
    for (let i = 0; i < 6; i++) {
      const log = add(g, new CylinderGeometry(0.14, 0.16, 1.65, 7), charredLog, 0, 0.22, 0, (i * Math.PI) / 3);
      log.rotation.z = Math.PI / 2 - 0.32;
    }

    // Glowing ember coal bed
    add(g, new CylinderGeometry(0.65, 0.72, 0.12, 12), lanternBulb("#ff5a1f"), 0, 0.08, 0, 0, false);

    // Layered animated organic flame shader on crossed vertical planes
    const flameUniforms = { uTime: { value: 0 } };
    const flameMat = new ShaderMaterial({
      uniforms: flameUniforms,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 p = position;
          float sway = sin(uTime * 5.2 + uv.y * 5.0 + p.z * 3.0) * 0.14 * uv.y;
          p.x += sway;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          float x = (vUv.x - 0.5) * 2.0;
          float y = vUv.y;
          float wobble = sin(y * 9.0 - uTime * 7.5) * 0.14 + sin(y * 15.0 - uTime * 11.0) * 0.06;
          float width = (1.0 - y) * 0.85;
          float dist = abs(x + wobble * y) / max(0.05, width);
          float alpha = smoothstep(1.0, 0.15, dist) * smoothstep(0.0, 0.14, y) * smoothstep(1.0, 0.45, y);
          vec3 col = mix(vec3(1.0, 0.38, 0.08), vec3(1.0, 0.92, 0.55), smoothstep(0.05, 0.5, 1.0 - dist) * (1.0 - y * 0.5));
          gl_FragColor = vec4(col * 1.9, alpha * 0.88);
        }
      `,
    });
    const flamePlaneA = add(g, new PlaneGeometry(1.35, 1.85, 4, 8), flameMat, 0, 1.02, 0, 0, false);
    const flamePlaneB = add(g, new PlaneGeometry(1.35, 1.85, 4, 8), flameMat, 0, 1.02, 0, Math.PI / 2, false);
    flamePlaneA.userData.noShadow = true;
    flamePlaneB.userData.noShadow = true;
    flamePlaneA.userData.dynamic = true;
    flamePlaneB.userData.dynamic = true;

    // Rising glowing sparks
    const sparkSprites: Sprite[] = [];
    for (let i = 0; i < 6; i++) {
      const sm = new SpriteMaterial({
        map: textures.softGlow,
        color: "#ffba4a",
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const sp = new Sprite(sm);
      sp.scale.setScalar(0.18);
      sp.userData.noShadow = true;
      g.add(sp);
      sparkSprites.push(sp);
    }

    kit.animations.push((time) => {
      flameUniforms.uTime.value = time;
      for (let i = 0; i < sparkSprites.length; i++) {
        const p = (time * 0.55 + i / sparkSprites.length) % 1;
        const angle = i * 1.9 + time * 1.2;
        const sp = sparkSprites[i];
        sp.position.set(Math.cos(angle) * (0.2 + p * 0.45), 0.55 + p * 2.5, Math.sin(angle) * (0.2 + p * 0.45));
        sp.material.opacity = Math.sin(p * Math.PI) * 0.9;
      }
    });

    // Timber log benches around the fire
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2 + 0.45;
      const seat = add(
        g,
        new BoxGeometry(1.3, 0.34, 0.45),
        wood("#6a4a30"),
        Math.cos(angle) * 2.65,
        0.25,
        Math.sin(angle) * 2.65,
      );
      seat.rotation.y = -angle + Math.PI / 2;
    }

    // Pitched A-frame canvas tent with ridge pole & vertical end poles
    const tentMat = fabric("#3671ba");
    const tentGroup = new Group();
    tentGroup.position.set(-4.1, 0, -2.6);
    tentGroup.rotation.y = 0.45;
    gableRoof(tentGroup, 2.7, 2.4, 3.1, tentMat, 0, 0, 0);
    const poleMat = wood("#553924");
    add(tentGroup, new CylinderGeometry(0.05, 0.05, 2.9, 6), poleMat, 0, 2.42, 0).rotation.z = Math.PI / 2;
    for (const px of [-1.4, 1.4]) {
      add(tentGroup, new CylinderGeometry(0.05, 0.06, 2.42, 6), poleMat, px, 1.21, 0);
    }
    g.add(tentGroup);

    // Hanging brass shepherd's-hook lantern
    const hookMat = metal("#282d36", 0.4);
    box(g, 0.07, 2.25, 0.07, hookMat, 3.6, 0, -1.6);
    box(g, 0.45, 0.06, 0.06, hookMat, 3.4, 2.22, -1.6);
    add(g, new SphereGeometry(0.18, 10, 8), lanternBulb("#ffe4a0"), 3.22, 2.02, -1.6, 0, false);

    kit.lampLocalPos = new Vector3(0, 1.6, 0);
  }

  const BUILDERS: Readonly<Record<LandmarkKind, (kit: MutableKit) => void>> = {
    gate,
    campus,
    tent,
    podium,
    tea,
    house,
    climate,
    council,
    tower,
    stage,
    workshop,
    campfire,
  };

  return {
    lanternMaterials,
    buildSign,
    buildLandmark(kind: LandmarkKind): Kit {
      const kit: MutableKit = { group: new Group(), animations: [] };
      BUILDERS[kind](kit);
      return kit;
    },
    updateLighting(night: number) {
      const lampIntensity = 0.35 + night * 2.85;
      const winIntensity = 0.04 + night * 1.81;
      const signIntensity = 0.06 + night * 0.49;
      for (const m of lanternMaterials) m.emissiveIntensity = lampIntensity;
      for (const m of windowMaterials) m.emissiveIntensity = winIntensity;
      for (const m of signFaceMaterials) m.emissiveIntensity = signIntensity;
    },
  };
}
