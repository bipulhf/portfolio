import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace } from "three";
import { createRandom } from "./journey-world";

/**
 * Small textures drawn in the browser, so the scene gets surface detail
 * without downloading any image files.
 */

function tileableNoise(size: number, seed: number, octaves: readonly (readonly [number, number])[]) {
  const random = createRandom(seed);
  const values = new Float32Array(size * size);
  for (const [cells, amp] of octaves) {
    const grid = Float32Array.from({ length: cells * cells }, () => random());
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * cells;
        const gy = (y / size) * cells;
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        const fx = gx - x0;
        const fy = gy - y0;
        const sx = fx * fx * (3 - 2 * fx);
        const sy = fy * fy * (3 - 2 * fy);
        const at = (i: number, j: number) => grid[(j % cells) * cells + (i % cells)];
        const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
        const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
        values[y * size + x] += (top + (bottom - top) * sy) * amp;
      }
    }
  }
  return values;
}

function toTexture(size: number, paint: (i: number) => readonly [number, number, number]) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D canvas unavailable");
  const image = context.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const [r, g, b] = paint(i);
    image.data.set([r, g, b, 255], i * 4);
  }
  context.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

let groundCache: { map: CanvasTexture; bump: CanvasTexture } | null = null;

/** Grass and soil detail: a near-white tint map (vertex colours carry the hue) and a bump map. */
export function groundTextures() {
  if (groundCache) return groundCache;
  const size = 256;
  const random = createRandom(5150);
  const noise = tileableNoise(size, 12, [
    [8, 0.45],
    [32, 0.3],
    [128, 0.25],
  ]);
  const grain = Float32Array.from({ length: size * size }, () => random());
  const map = toTexture(size, (i) => {
    const v = 0.72 + noise[i] * 0.22 + (grain[i] - 0.5) * 0.12;
    const c = Math.max(0, Math.min(255, v * 255));
    return [c, Math.min(255, c * 1.02), c * 0.94];
  });
  map.colorSpace = SRGBColorSpace;
  const bump = toTexture(size, (i) => {
    const c = Math.max(0, Math.min(255, (noise[i] * 0.5 + grain[i] * 0.5) * 255));
    return [c, c, c];
  });
  bump.colorSpace = NoColorSpace;
  groundCache = { map, bump };
  return groundCache;
}

let surfaceCache: CanvasTexture | null = null;

/** Fine bumps for built surfaces (plaster, wood, cloth), so they don't read as flat plastic. */
export function surfaceBump() {
  if (surfaceCache) return surfaceCache;
  const size = 128;
  const noise = tileableNoise(size, 77, [
    [16, 0.5],
    [64, 0.5],
  ]);
  surfaceCache = toTexture(size, (i) => {
    const c = Math.max(0, Math.min(255, noise[i] * 255));
    return [c, c, c];
  });
  surfaceCache.colorSpace = NoColorSpace;
  return surfaceCache;
}
