import {
  BoxGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  type BufferGeometry,
  type Material,
} from "three";
import type { LandmarkKind } from "./journey-data";
import { surfaceBump } from "./journey-textures";

export type Animate = (time: number) => void;

type Kit = Readonly<{
  group: Group;
  animations: Animate[];
}>;

// One material per colour keeps draw state small and lets everything share.
const solidCache = new Map<string, MeshStandardMaterial>();
const glowCache = new Map<string, MeshBasicMaterial>();

function solid(color: string) {
  let material = solidCache.get(color);
  if (!material) {
    material = new MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, bumpMap: surfaceBump(), bumpScale: 0.6 });
    solidCache.set(color, material);
  }
  return material;
}

function glow(color: string) {
  let material = glowCache.get(color);
  if (!material) {
    // Brighter than white so the bloom pass picks lamps up at dusk and night.
    material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(2.2), toneMapped: false });
    glowCache.set(color, material);
  }
  return material;
}

function add(
  parent: Group,
  geometry: BufferGeometry,
  material: Material,
  x: number,
  y: number,
  z: number,
  rotationY = 0,
) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotationY;
  parent.add(mesh);
  return mesh;
}

function box(parent: Group, w: number, h: number, d: number, color: string, x: number, y: number, z: number) {
  return add(parent, new BoxGeometry(w, h, d), solid(color), x, y + h / 2, z);
}

function lit(parent: Group, w: number, h: number, d: number, color: string, x: number, y: number, z: number) {
  return add(parent, new BoxGeometry(w, h, d), glow(color), x, y, z);
}

/** A hipped roof: a four-sided pyramid squared to the walls below. */
function roof(parent: Group, w: number, h: number, d: number, color: string, x: number, y: number, z: number) {
  const geometry = new CylinderGeometry(0, 1, 1, 4, 1);
  geometry.rotateY(Math.PI / 4);
  geometry.scale(w * 0.72, h, d * 0.72);
  return add(parent, geometry, solid(color), x, y + h / 2, z);
}

function windowRow(parent: Group, count: number, width: number, y: number, z: number, color = "#ffd98a") {
  const gap = width / count;
  for (let i = 0; i < count; i++) {
    lit(parent, gap * 0.5, 0.55, 0.05, color, -width / 2 + gap * (i + 0.5), y, z);
  }
}

function person(parent: Group, x: number, z: number, color: string) {
  add(parent, new CylinderGeometry(0.16, 0.22, 0.7, 6), solid(color), x, 0.35, z);
  add(parent, new SphereGeometry(0.15, 8, 6), solid("#e2b48c"), x, 0.85, z);
}

// ---------------------------------------------------------------------------
// Signposts: short painted labels so every stop reads at a glance
// ---------------------------------------------------------------------------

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

function signTexture(title: string, subtitle: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 224;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#16202b";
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

export function buildSign(id: string, posts = true) {
  const [title, subtitle] = SIGNS[id] ?? [id, ""];
  const group = new Group();
  if (posts) {
    box(group, 0.18, 2.2, 0.18, "#5a3d28", -1.55, 0, 0);
    box(group, 0.18, 2.2, 0.18, "#5a3d28", 1.55, 0, 0);
  }
  const face = new MeshBasicMaterial({ map: signTexture(title, subtitle), toneMapped: false });
  add(group, new BoxGeometry(3.6, 1.58, 0.12), face, 0, 2.1, 0.05);
  return group;
}

// ---------------------------------------------------------------------------
// Landmarks. Each faces +Z; the engine turns it toward the river.
// ---------------------------------------------------------------------------

/** A bamboo arch across the river where the journey starts. */
function gate(kit: Kit) {
  const g = kit.group;
  box(g, 0.5, 8, 0.5, "#a7864f", -9.5, -1.6, 0);
  box(g, 0.5, 8, 0.5, "#a7864f", 9.5, -1.6, 0);
  box(g, 20, 0.4, 0.5, "#8a6a3a", 0, 6.1, 0);
  for (let i = 0; i < 19; i++) {
    add(g, new SphereGeometry(0.14, 6, 4), glow(i % 2 ? "#ffd98a" : "#ffb16b"), -9 + i, 5.85, 0.35);
  }
}

function campus(kit: Kit) {
  const g = kit.group;
  box(g, 11, 4.2, 5, "#efe4cf", 0, 0, 0);
  box(g, 11.4, 0.5, 5.4, "#b1563f", 0, 4.2, 0);
  windowRow(g, 7, 9.6, 1.4, 2.53);
  windowRow(g, 7, 9.6, 3, 2.53);
  box(g, 2.4, 9, 2.4, "#e8d9bd", 0, 0, 1.4);
  roof(g, 2.6, 2.2, 2.6, "#b1563f", 0, 9, 1.4);
  add(g, new CylinderGeometry(0.75, 0.75, 0.12, 20), solid("#fdfaf2"), 0, 7.2, 2.65).rotation.x = Math.PI / 2;
  box(g, 0.08, 0.6, 0.06, "#1f2438", 0, 7, 2.75);
  for (let i = 0; i < 4; i++) box(g, 4 - i * 0.6, 0.18, 0.5, "#cfc2a8", 0, i * 0.18, 3.1 + (3 - i) * 0.45);
  for (const x of [-4.2, 4.2]) add(g, new IcosahedronGeometry(1.3, 0), solid("#4f7d3f"), x, 1.6, 3.4);
}

function tent(kit: Kit) {
  const g = kit.group;
  const shell = new ConeGeometry(4.2, 4.4, 4, 1, true);
  shell.rotateY(Math.PI / 4);
  add(g, shell, new MeshStandardMaterial({ color: "#e07a4f", roughness: 0.85, side: DoubleSide }), 0, 2.2, 0);
  box(g, 3.2, 0.8, 1.2, "#7a5236", 0, 0, 2.4);
  for (const x of [-0.9, 0.2, 1.1]) {
    box(g, 0.7, 0.05, 0.5, "#30343f", x, 0.82, 2.3);
    const screen = lit(g, 0.66, 0.42, 0.04, "#8fd3ff", x, 1.08, 2.08);
    screen.rotation.x = -0.25;
  }
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    add(g, new SphereGeometry(0.1, 6, 4), glow(i % 3 ? "#ffe08a" : "#ff9f6b"), -4 + t * 8, 4.6 - Math.sin(t * Math.PI) * 0.8, 3.2);
  }
  box(g, 0.12, 4.8, 0.12, "#5a3d28", -4, 0, 3.2);
  box(g, 0.12, 4.8, 0.12, "#5a3d28", 4, 0, 3.2);
  person(g, -1.8, 3.2, "#3d5a80");
  person(g, 1.9, 3.4, "#d4512b");
}

function podium(kit: Kit) {
  const g = kit.group;
  box(g, 2.2, 2.4, 2, "#f4f1ea", 0, 0, 0);
  box(g, 2.2, 1.6, 2, "#e4e0d6", -2.2, 0, 0);
  box(g, 2.2, 1.1, 2, "#d8d3c6", 2.2, 0, 0);
  lit(g, 0.8, 0.8, 0.04, "#f4b518", 0, 1.3, 1.02);
  const cup = new LatheGeometry(
    [new Vector2(0, 0), new Vector2(0.45, 0), new Vector2(0.12, 0.25), new Vector2(0.1, 0.7), new Vector2(0.55, 1), new Vector2(0.62, 1.6), new Vector2(0, 1.6)],
    16,
  );
  const trophy = add(g, cup, new MeshStandardMaterial({ color: "#f2b632", emissive: new Color("#6b4a00") }), 0, 2.4, 0);
  kit.animations.push((time) => {
    trophy.rotation.y = time * 0.6;
  });
  box(g, 7.4, 0.2, 0.2, "#5a3d28", 0, 4.6, -1.2);
  for (let i = 0; i < 7; i++) {
    const flag = new ConeGeometry(0.35, 0.8, 3);
    flag.rotateZ(Math.PI);
    add(g, flag, solid(["#d4512b", "#f4b518", "#3d7fd0", "#4f8f5a"][i % 4]), -3.3 + i * 1.1, 4.3, -1.2);
  }
}

function tea(kit: Kit) {
  const g = kit.group;
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 9; i++) {
      add(g, new IcosahedronGeometry(0.55, 0), solid(row % 2 ? "#3f7a3a" : "#4c8a40"), -5 + i * 1.25, 0.35 + row * 0.55, -2 - row * 1.3);
    }
  }
  for (const x of [-5.5, 5.5]) {
    box(g, 0.2, 5, 0.2, "#6b4a32", x, 0, -3);
    add(g, new IcosahedronGeometry(1.5, 0), solid("#5f8f45"), x, 5.2, -3);
  }
  box(g, 5, 3, 3.4, "#f3efe6", 0, 0, 2.6);
  box(g, 5, 2.6, 3.4, "#dde7ee", 0, 3, 2.6);
  windowRow(g, 4, 4.2, 1.6, 4.32);
  windowRow(g, 4, 4.2, 4.3, 4.32, "#bfe6ff");
  box(g, 5.4, 0.3, 3.8, "#3a4152", 0, 5.6, 2.6);
}

function house(kit: Kit) {
  const g = kit.group;
  box(g, 6, 4, 4.4, "#f7f2e6", 0, 0, 0);
  for (const x of [-2.9, -1, 1, 2.9]) box(g, 0.18, 4, 0.1, "#4a3426", x, 0, 2.22);
  box(g, 6, 0.18, 0.1, "#4a3426", 0, 1.95, 2.22);
  roof(g, 6.8, 3, 5, "#8f3b2d", 0, 4, 0);
  windowRow(g, 3, 4.6, 1.1, 2.24);
  windowRow(g, 3, 4.6, 3, 2.24);
  const car = new Group();
  car.position.set(0.5, 0, 4.6);
  car.rotation.y = 0.35;
  box(car, 3.4, 0.7, 1.6, "#2f6fd1", 0, 0.32, 0);
  box(car, 1.9, 0.6, 1.4, "#2a5bb0", -0.2, 1.02, 0);
  lit(car, 1.7, 0.42, 1.42, "#cfe9ff", -0.2, 1.32, 0);
  for (const [x, z] of [[-1.1, 0.8], [1.1, 0.8], [-1.1, -0.8], [1.1, -0.8]]) {
    const wheel = add(car, new CylinderGeometry(0.36, 0.36, 0.3, 10), solid("#1d1f24"), x, 0.36, z);
    wheel.rotation.x = Math.PI / 2;
  }
  lit(car, 0.1, 0.18, 0.4, "#fff6c8", 1.72, 0.7, 0.45);
  lit(car, 0.1, 0.18, 0.4, "#fff6c8", 1.72, 0.7, -0.45);
  g.add(car);
}

function climate(kit: Kit) {
  const g = kit.group;
  add(g, new CylinderGeometry(0.22, 0.4, 11, 8), solid("#f4f6f8"), -3, 5.5, -1);
  box(g, 0.7, 0.6, 1.3, "#e8ecf0", -3, 11, -1);
  const rotor = new Group();
  rotor.position.set(-3, 11.3, -0.25);
  for (let i = 0; i < 3; i++) {
    const blade = new Mesh(new BoxGeometry(0.28, 4.6, 0.08), solid("#f4f6f8"));
    blade.position.y = 2.3;
    const arm = new Group();
    arm.rotation.z = (i * Math.PI * 2) / 3;
    arm.add(blade);
    rotor.add(arm);
  }
  g.add(rotor);
  kit.animations.push((time) => {
    rotor.rotation.z = time * 1.4;
  });
  add(g, new CylinderGeometry(0.12, 0.3, 8, 4), solid("#9aa3ad"), 3.2, 4, -1.5);
  add(g, new SphereGeometry(0.55, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), solid("#d9dde2"), 3.2, 6.6, -0.9).rotation.x = Math.PI / 2;
  const beacon = add(g, new SphereGeometry(0.16, 8, 6), glow("#ff4d4d"), 3.2, 8.1, -1.5);
  kit.animations.push((time) => {
    beacon.visible = Math.sin(time * 3) > 0;
  });
  for (const [x, z] of [[0, 2.5], [2.2, 3.4], [-1.6, 3.6]]) {
    box(g, 1.8, 1.4, 1.6, "#e9dcc4", x, 0, z);
    roof(g, 2.2, 1, 2, "#6c8d5a", x, 1.4, z);
  }
  const pond = new CylinderGeometry(2.4, 2.4, 0.08, 18);
  add(g, pond, new MeshStandardMaterial({ color: "#5aa3c9" }), -0.5, 0.05, -3.6);
}

function council(kit: Kit) {
  const g = kit.group;
  box(g, 12, 0.8, 6.4, "#d8d0bf", 0, 0, 0);
  box(g, 11, 4.6, 4.6, "#f3ede0", 0, 0.8, -0.6);
  for (let i = 0; i < 6; i++) {
    add(g, new CylinderGeometry(0.32, 0.36, 4.2, 10), solid("#fbf8f1"), -4.5 + i * 1.8, 3, 2.2);
  }
  box(g, 11.6, 0.5, 5.6, "#e7dfcd", 0, 5.2, 0);
  // A triangular prism along X with its apex up: the temple front.
  const pediment = new CylinderGeometry(1, 1, 1, 3, 1);
  pediment.rotateZ(Math.PI / 2);
  pediment.rotateX(-Math.PI / 2);
  pediment.scale(11.4, 1.6, 2.6);
  add(g, pediment, solid("#efe7d6"), 0, 6.5, 1.2);
  add(g, new SphereGeometry(1.8, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), solid("#b7c7cf"), 0, 5.7, -1.6);
  for (const x of [-5.4, 5.4]) lit(g, 0.6, 2.6, 0.05, "#2f5aa8", x, 3.4, 1.72);
}

function tower(kit: Kit) {
  const g = kit.group;
  box(g, 4, 14, 4, "#3e4d66", 0, 0, -1);
  for (let floor = 0; floor < 12; floor++) {
    lit(g, 3.4, 0.35, 0.05, floor % 3 ? "#9fd4ff" : "#ffe3a3", 0, 1 + floor * 1.1, 1.03);
  }
  box(g, 0.2, 2.4, 0.2, "#c9d1dc", 0, 14, -1);
  const tip = add(g, new SphereGeometry(0.2, 8, 6), glow("#ff5a5a"), 0, 16.5, -1);
  kit.animations.push((time) => {
    tip.visible = Math.sin(time * 2.4) > -0.2;
  });
  for (let i = 0; i < 3; i++) {
    const x = -5 + i * 1.6;
    box(g, 1.2, 2.2, 1.2, "#2b3445", x, 0, 2.6);
    lit(g, 0.8, 0.12, 0.05, "#5dff9f", x, 1.6, 3.22);
    lit(g, 0.8, 0.12, 0.05, "#5dff9f", x, 1.1, 3.22);
  }
  const ring = add(g, new TorusGeometry(1.2, 0.12, 8, 24), glow("#f4b518"), 4.6, 2.2, 2.8);
  kit.animations.push((time) => {
    ring.rotation.y = time * 0.9;
  });
}

function stage(kit: Kit) {
  const g = kit.group;
  box(g, 10, 1, 5, "#2b2f3a", 0, 0, 0);
  lit(g, 8, 4, 0.1, "#1f3a7a", 0, 3.2, -2.3);
  lit(g, 6.4, 0.5, 0.12, "#f4b518", 0, 4.8, -2.2);
  for (const x of [-5, 5]) box(g, 0.3, 6.5, 0.3, "#8b919c", x, 0, -2.2);
  box(g, 10.3, 0.3, 0.3, "#8b919c", 0, 6.5, -2.2);
  const lights = [0, 1, 2, 3, 4].map((i) => {
    const material = new MeshBasicMaterial({ color: "#ffffff" });
    const light = new Mesh(new ConeGeometry(0.28, 0.5, 8), material);
    light.position.set(-4 + i * 2, 6.2, -2);
    light.rotation.x = Math.PI;
    g.add(light);
    return material;
  });
  kit.animations.push((time) => {
    lights.forEach((material, i) => material.color.setHSL((time * 0.08 + i * 0.18) % 1, 0.85, 0.6));
  });
  const shirts = ["#d4512b", "#3d7fd0", "#f4b518", "#4f8f5a", "#8a5cc2", "#e07a9c"];
  for (let i = 0; i < 16; i++) {
    person(g, -4.5 + (i % 8) * 1.3 + (i > 7 ? 0.6 : 0), 4 + Math.floor(i / 8) * 1.2, shirts[i % shirts.length]);
  }
}

function workshop(kit: Kit) {
  const g = kit.group;
  box(g, 5.6, 3.2, 4.2, "#9b6a43", 0, 0, 0);
  for (let i = 0; i < 6; i++) box(g, 5.7, 0.08, 4.3, "#80542f", 0, 0.45 + i * 0.5, 0);
  roof(g, 6.6, 2.4, 5, "#4a3426", 0, 3.2, 0);
  box(g, 0.6, 2, 0.6, "#6d6f73", 1.6, 3.8, -0.8);
  lit(g, 1.2, 1, 0.05, "#ffc46b", -1.4, 1.7, 2.12);
  lit(g, 1.2, 1, 0.05, "#ffc46b", 1.4, 1.7, 2.12);
  lit(g, 1, 2, 0.05, "#ffdf9e", 0, 1, 2.12);
  box(g, 2.6, 0.9, 1, "#7a5236", 3.6, 0, 3);
  const screen = lit(g, 0.9, 0.55, 0.04, "#8fd3ff", 3.6, 1.3, 2.8);
  screen.rotation.x = -0.2;
}

function campfire(kit: Kit) {
  const g = kit.group;
  for (let i = 0; i < 5; i++) {
    const log = add(g, new CylinderGeometry(0.16, 0.16, 1.6, 6), solid("#5a3d28"), 0, 0.2, 0, (i * Math.PI) / 5);
    log.rotation.z = Math.PI / 2 - 0.25;
  }
  const flame = add(g, new ConeGeometry(0.55, 1.6, 7), glow("#ffb347"), 0, 1, 0);
  const core = add(g, new ConeGeometry(0.3, 1, 6), glow("#fff1a8"), 0, 0.8, 0);
  const light = new PointLight("#ffa552", 18, 16, 1.6);
  light.position.set(0, 1.6, 0);
  g.add(light);
  kit.animations.push((time) => {
    const flicker = 1 + Math.sin(time * 11) * 0.08 + Math.sin(time * 17.3) * 0.05;
    flame.scale.set(1, flicker, 1);
    core.scale.set(1, 2 - flicker, 1);
    light.intensity = 16 * flicker;
  });
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.4;
    const seat = add(g, new CylinderGeometry(0.4, 0.45, 0.5, 8), solid("#6b4a32"), Math.cos(angle) * 2.6, 0.25, Math.sin(angle) * 2.6);
    seat.rotation.y = angle;
  }
  const shell = new ConeGeometry(2.2, 2.6, 4, 1);
  shell.rotateY(Math.PI / 4);
  add(g, shell, solid("#3d7fd0"), -4.2, 1.3, -2.6);
  const lantern = add(g, new SphereGeometry(0.22, 8, 6), glow("#ffe7a8"), 3.6, 2.1, -1.6);
  box(g, 0.08, 2, 0.08, "#2b2f3a", 3.6, 0, -1.6);
  kit.animations.push((time) => {
    lantern.scale.setScalar(1 + Math.sin(time * 2) * 0.06);
  });
}

const BUILDERS: Readonly<Record<LandmarkKind, (kit: Kit) => void>> = {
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

export function buildLandmark(kind: LandmarkKind): Kit {
  const kit: Kit = { group: new Group(), animations: [] };
  BUILDERS[kind](kit);
  return kit;
}
