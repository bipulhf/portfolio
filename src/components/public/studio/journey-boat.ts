import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  type BufferGeometry,
  type Material,
} from "three";

const wood = new MeshStandardMaterial({ color: "#5b3a24", roughness: 0.85 });
const plank = new MeshStandardMaterial({ color: "#8a6142", roughness: 0.85 });
const straw = new MeshStandardMaterial({ color: "#c79a55", roughness: 0.85, side: DoubleSide });
const stone = new MeshStandardMaterial({ color: "#cfc6b4", roughness: 0.85 });
const lampGlow = new MeshBasicMaterial({ color: new Color("#ffd98a").multiplyScalar(2.2), toneMapped: false });
const sailColors = ["#d4512b", "#e9b949", "#e7dcc6", "#b8452a"].map(
  (color) => new MeshStandardMaterial({ color, roughness: 0.85, side: DoubleSide }),
);

function part(parent: Group, geometry: BufferGeometry, material: Material, x: number, y: number, z: number) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/**
 * A country boat (nouka): curved wooden hull, a bamboo-and-straw canopy and,
 * on the travelling boat, a patched sail. It faces -Z.
 */
export function buildBoat(withSail: boolean) {
  const boat = new Group();

  const hull = new SphereGeometry(1, 14, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  hull.scale(0.95, 0.6, 3.1);
  part(boat, hull, wood, 0, 0.3, 0);
  part(boat, new BoxGeometry(1.7, 0.08, 5.2), plank, 0, 0.3, 0);

  for (const end of [-1, 1]) {
    const tip = new CylinderGeometry(0.05, 0.16, 1.1, 5);
    const mesh = part(boat, tip, wood, 0, 0.62, end * 3.05);
    mesh.rotation.x = end * -0.75;
  }

  // Half a cylinder along the hull, arching upward.
  const canopy = new CylinderGeometry(0.78, 0.78, 1.9, 10, 1, true, -Math.PI / 2, Math.PI);
  canopy.rotateX(-Math.PI / 2);
  part(boat, canopy, straw, 0, 0.34, 0.5);
  part(boat, new SphereGeometry(0.1, 8, 6), lampGlow, 0, 0.95, -0.55);

  if (withSail) {
    part(boat, new CylinderGeometry(0.05, 0.06, 4.4, 6), wood, 0, 2.5, -1.3);
    part(boat, new BoxGeometry(0.04, 0.04, 2.2), wood, 0, 4.2, -1.1).rotation.x = 0.08;
    const patches = 4;
    for (let i = 0; i < patches; i++) {
      const patch = part(boat, new BoxGeometry(0.03, 0.62, 2), sailColors[i % sailColors.length], 0.06, 3.85 - i * 0.62, -1.1);
      patch.rotation.x = 0.08;
    }
  }

  return boat;
}

/** A ghat: stone steps down the bank and a wooden pier with a lamp. Faces -X (the river). */
export function buildGhat() {
  const ghat = new Group();
  for (let i = 0; i < 5; i++) {
    part(ghat, new BoxGeometry(1, 0.35, 3.4), stone, -i * 0.9, 0.35 - i * 0.35, 0);
  }
  part(ghat, new BoxGeometry(3.6, 0.16, 1.5), plank, -4.6, 0.32, 2.4);
  for (const x of [-3.1, -4.6, -6.1]) {
    for (const z of [1.75, 3.05]) part(ghat, new CylinderGeometry(0.1, 0.1, 2, 5), wood, x, -0.6, z);
  }
  part(ghat, new CylinderGeometry(0.05, 0.05, 2.4, 5), wood, -6.2, 1.5, 2.4);
  part(ghat, new SphereGeometry(0.17, 8, 6), lampGlow, -6.2, 2.75, 2.4);
  return ghat;
}
