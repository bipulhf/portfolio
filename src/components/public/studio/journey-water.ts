import { CanvasTexture, Color, PlaneGeometry, RepeatWrapping, Vector3 } from "three";
import { Water } from "three/examples/jsm/objects/Water.js";
import { createRandom, riverX, WATER_LEVEL } from "./journey-world";

/**
 * A tileable normal map for the water, drawn on the spot so there is no
 * texture to download: a few wrapped sine waves plus fine noise, turned into
 * normals from their height differences.
 */
function waterNormals(size: number) {
  const height = new Float32Array(size * size);
  const tau = Math.PI * 2;
  const waves = [
    [1, 2, 0.5, 0.3],
    [3, -1, 0.35, 1.7],
    [-2, 5, 0.22, 4.1],
    [6, 3, 0.14, 2.2],
    [-7, -9, 0.08, 0.9],
    [11, -4, 0.06, 5.3],
  ] as const;
  // Wrapped value noise breaks up the regular bands the sines make.
  const random = createRandom(913);
  const lattice = new Map<number, Float32Array>();
  const octaves = [
    [4, 0.5],
    [8, 0.28],
    [16, 0.14],
    [32, 0.07],
  ] as const;
  for (const [cells] of octaves) lattice.set(cells, Float32Array.from({ length: cells * cells }, () => random() * 2 - 1));
  const tileNoise = (u: number, v: number, cells: number) => {
    const grid = lattice.get(cells) as Float32Array;
    const gx = u * cells;
    const gy = v * cells;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)];
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return top + (bottom - top) * sy;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      let h = 0;
      for (const [kx, ky, amp, phase] of waves) h += Math.sin(tau * (kx * u + ky * v) + phase) * amp * 0.45;
      for (const [cells, amp] of octaves) h += tileNoise(u, v, cells) * amp;
      height[y * size + x] = h;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D canvas unavailable");
  const image = context.createImageData(size, size);
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  const normal = new Vector3();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      normal.set((at(x - 1, y) - at(x + 1, y)) * 2.2, (at(x, y - 1) - at(x, y + 1)) * 2.2, 1).normalize();
      const i = (y * size + x) * 4;
      image.data[i] = (normal.x * 0.5 + 0.5) * 255;
      image.data[i + 1] = (normal.y * 0.5 + 0.5) * 255;
      image.data[i + 2] = (normal.z * 0.5 + 0.5) * 255;
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

export type River = Readonly<{
  mesh: Water;
  update: (time: number, sunDirection: Vector3, sunColor: Color, tint: Color) => void;
}>;

/** One reflective water plane under the whole river; the banks hide its edges. */
export function buildRiver(length: number, compact: boolean): River {
  // Water.js reflects about the mesh's local +Z, so the plane is built in XY
  // and the mesh is laid flat, not the geometry.
  const geometry = new PlaneGeometry(90, length + 200);

  const water = new Water(geometry, {
    textureWidth: compact ? 256 : 512,
    textureHeight: compact ? 256 : 512,
    waterNormals: waterNormals(256),
    sunDirection: new Vector3(0, 1, 0),
    sunColor: 0xffffff,
    waterColor: 0x1f4f5c,
    distortionScale: 0.9,
    fog: true,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.set(riverX(-length / 2), WATER_LEVEL, -length / 2);
  water.material.uniforms.size.value = 9;

  const waterColor = new Color("#173c40");
  return {
    mesh: water,
    update(time, sunDirection, sunColor, tint) {
      const uniforms = water.material.uniforms;
      uniforms.time.value = time * 0.35;
      uniforms.sunDirection.value.copy(sunDirection);
      uniforms.sunColor.value.copy(sunColor);
      uniforms.waterColor.value.copy(waterColor).lerp(tint, 0.18);
    },
  };
}
