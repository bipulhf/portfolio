import {
  CanvasTexture,
  ClampToEdgeWrapping,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";
import { createRandom } from "./journey-world";

export type PbrSet = Readonly<{
  map: CanvasTexture;
  normalMap: CanvasTexture;
  roughnessMap?: CanvasTexture;
}>;

export type TextureBank = Readonly<{
  ground: PbrSet;
  wood: PbrSet;
  thatch: PbrSet;
  brick: PbrSet;
  plaster: PbrSet;
  stone: PbrSet;
  corrugated: Readonly<{ normalMap: CanvasTexture; roughnessMap: CanvasTexture }>;
  sail: PbrSet;
  cloth: Readonly<{ normalMap: CanvasTexture }>;
  bark: PbrSet;
  leafCluster: CanvasTexture;
  palmFrond: CanvasTexture;
  kashful: CanvasTexture;
  windowGlass: CanvasTexture;
  moon: CanvasTexture;
  softGlow: CanvasTexture;
  clockFace: CanvasTexture;
  stageScreen: CanvasTexture;
  laptopScreen: CanvasTexture;
  track: <T extends Texture>(texture: T) => T;
  dispose: () => void;
}>;

function clampByte(v: number) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function tileableNoise(
  size: number,
  seed: number,
  octaves: readonly (readonly [number, number])[],
  stretchX = 1,
  stretchY = 1,
) {
  const random = createRandom(seed);
  const values = new Float32Array(size * size);
  const x0Arr = new Uint16Array(size);
  const x1Arr = new Uint16Array(size);
  const sxArr = new Float32Array(size);
  let totalAmp = 0;
  for (const [cells, amp] of octaves) {
    totalAmp += amp;
    const cx = Math.max(2, Math.round(cells * stretchX));
    const cy = Math.max(2, Math.round(cells * stretchY));
    const grid = Float32Array.from({ length: cx * cy }, () => random());
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * cx;
      const x0 = Math.floor(gx);
      const fx = gx - x0;
      x0Arr[x] = x0;
      x1Arr[x] = (x0 + 1) % cx;
      sxArr[x] = fx * fx * (3 - 2 * fx);
    }
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * cy;
      const y0 = Math.floor(gy);
      const fy = gy - y0;
      const sy = fy * fy * (3 - 2 * fy);
      const y1 = (y0 + 1) % cy;
      const row0 = y0 * cx;
      const row1 = y1 * cx;
      const rowOut = y * size;
      for (let x = 0; x < size; x++) {
        const x0 = x0Arr[x];
        const x1 = x1Arr[x];
        const sx = sxArr[x];
        const a = grid[row0 + x0];
        const b = grid[row0 + x1];
        const c = grid[row1 + x0];
        const d = grid[row1 + x1];
        const top = a + (b - a) * sx;
        const bottom = c + (d - c) * sx;
        values[rowOut + x] += (top + (bottom - top) * sy) * amp;
      }
    }
  }
  if (totalAmp > 0) {
    for (let i = 0; i < values.length; i++) values[i] /= totalAmp;
  }
  return values;
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return { canvas, ctx };
}

function dataToTexture(
  size: number,
  fill: (data: Uint8ClampedArray, size: number) => void,
  srgb: boolean,
  repeat = true,
  anisotropy = 2,
) {
  const { canvas, ctx } = makeCanvas(size, size);
  const image = ctx.createImageData(size, size);
  fill(image.data, size);
  ctx.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  texture.wrapS = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  texture.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  texture.anisotropy = anisotropy;
  return texture;
}

/** Computes a tileable tangent-space normal map from a scalar height field via central differences. */
function heightToNormalMap(height: Float32Array, size: number, strength: number, anisotropy = 2): CanvasTexture {
  const isPow2 = (size & (size - 1)) === 0;
  const mask = size - 1;
  return dataToTexture(
    size,
    (data) => {
      for (let y = 0; y < size; y++) {
        const ym = isPow2 ? (y - 1) & mask : (y - 1 + size) % size;
        const yp = isPow2 ? (y + 1) & mask : (y + 1) % size;
        const row = y * size;
        const rowM = ym * size;
        const rowP = yp * size;
        for (let x = 0; x < size; x++) {
          const xm = isPow2 ? (x - 1) & mask : (x - 1 + size) % size;
          const xp = isPow2 ? (x + 1) & mask : (x + 1) % size;
          const dx = (height[row + xm] - height[row + xp]) * strength;
          const dy = (height[rowM + x] - height[rowP + x]) * strength;
          const invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);
          const o = (row + x) * 4;
          data[o] = (dx * invLen * 0.5 + 0.5) * 255;
          data[o + 1] = (dy * invLen * 0.5 + 0.5) * 255;
          data[o + 2] = (invLen * 0.5 + 0.5) * 255;
          data[o + 3] = 255;
        }
      }
    },
    false,
    true,
    anisotropy,
  );
}

/** Creates an isolated per-session bank of procedural PBR textures and disposes them cleanly on teardown. */
export function createTextureBank(compact: boolean): TextureBank {
  const tracked = new Set<Texture>();
  const track = <T extends Texture>(texture: T): T => {
    tracked.add(texture);
    return texture;
  };

  const size = compact ? 64 : 128;

  // 1. Ground: mottled soil/grass albedo + tangent normal + roughness
  function buildGround(): PbrSet {
    const random = createRandom(5150);
    const broad = tileableNoise(size, 12, [[6, 0.45], [18, 0.35], [48, 0.2]]);
    const fine = tileableNoise(size, 29, [[24, 0.5], [64, 0.5]]);
    const height = new Float32Array(size * size);
    const grain = Float32Array.from({ length: size * size }, () => random());
    for (let i = 0; i < height.length; i++) {
      height[i] = broad[i] * 0.55 + fine[i] * 0.35 + grain[i] * 0.1;
    }
    const map = track(
      dataToTexture(
        size,
        (data) => {
          for (let i = 0; i < height.length; i++) {
            const v = 0.76 + broad[i] * 0.18 + (grain[i] - 0.5) * 0.1;
            const lum = v * 255;
            const o = i * 4;
            data[o] = lum * 0.99;
            data[o + 1] = lum * 1.02;
            data[o + 2] = lum * 0.92;
            data[o + 3] = 255;
          }
        },
        true,
        true,
        4,
      ),
    );
    const normalMap = track(heightToNormalMap(height, size, 2.8, 4));
    const roughnessMap = track(
      dataToTexture(
        size,
        (data) => {
          for (let i = 0; i < height.length; i++) {
            const r = (0.82 + (1 - fine[i]) * 0.16) * 255;
            const o = i * 4;
            data[o] = r;
            data[o + 1] = r;
            data[o + 2] = r;
            data[o + 3] = 255;
          }
        },
        false,
      ),
    );
    return { map, normalMap, roughnessMap };
  }

  // 2. Wood: teak/sal timber grain with plank seams & subtle knots
  function buildWood(): PbrSet {
    const grainNoise = tileableNoise(size, 108, [[8, 0.4], [24, 0.35], [64, 0.25]], 0.25, 2.4);
    const detail = tileableNoise(size, 117, [[16, 0.5], [64, 0.5]], 0.5, 3);
    const height = new Float32Array(size * size);
    const plankCount = 4;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const plankIdx = Math.floor(u * plankCount);
        const plankPos = (u * plankCount) % 1;
        const seam = Math.min(plankPos, 1 - plankPos) < 0.025 ? 0 : 1;
        const offset = ((plankIdx * 0.37) % 1) * 18;
        const idx = y * size + x;
        const fibers = Math.sin((u * 46 + grainNoise[idx] * 3.8 + offset) * Math.PI * 2) * 0.5 + 0.5;
        const knot = Math.exp(-(((u - 0.38) * 11) ** 2 + ((v - 0.62) * 6) ** 2)) * 0.45;
        height[idx] = seam * (0.45 + fibers * 0.32 + detail[idx] * 0.23 - knot * 0.35);
      }
    }
    const map = track(
      dataToTexture(
        size,
        (data) => {
          for (let y = 0; y < size; y++) {
            const row = y * size;
            for (let x = 0; x < size; x++) {
              const i = row + x;
              const plankIdx = Math.floor((x / size) * plankCount);
              const plankTone = 0.92 + ((plankIdx * 17) % 5) * 0.035;
              const h = height[i];
              const shade = (0.72 + h * 0.28) * plankTone;
              const o = i * 4;
              data[o] = 242 * shade;
              data[o + 1] = 234 * shade;
              data[o + 2] = 224 * shade;
              data[o + 3] = 255;
            }
          }
        },
        true,
      ),
    );
    const normalMap = track(heightToNormalMap(height, size, 3.2));
    const roughnessMap = track(
      dataToTexture(
        size,
        (data) => {
          for (let i = 0; i < height.length; i++) {
            const r = (0.74 + (1 - height[i]) * 0.22) * 255;
            const o = i * 4;
            data[o] = r;
            data[o + 1] = r;
            data[o + 2] = r;
            data[o + 3] = 255;
          }
        },
        false,
      ),
    );
    return { map, normalMap, roughnessMap };
  }

  // 3. Thatch / Chhoi woven bamboo-mat herringbone cane weave
  function buildThatch(): PbrSet {
    const noise = tileableNoise(size, 303, [[16, 0.5], [48, 0.5]]);
    const height = new Float32Array(size * size);
    const freq = 14;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const cellX = Math.floor(u * freq);
        const cellY = Math.floor(v * freq);
        const fx = (u * freq) % 1;
        const fy = (v * freq) % 1;
        const warp = (cellX + cellY) % 2 === 0;
        const strand = warp
          ? Math.sin(fx * Math.PI) * (0.7 + 0.3 * Math.sin(fy * Math.PI))
          : Math.sin(fy * Math.PI) * (0.7 + 0.3 * Math.sin(fx * Math.PI));
        const idx = y * size + x;
        height[idx] = strand * 0.8 + noise[idx] * 0.2;
      }
    }
    const map = track(
      dataToTexture(
        size,
        (data) => {
          for (let i = 0; i < height.length; i++) {
            const v = 0.65 + height[i] * 0.35;
            const o = i * 4;
            data[o] = 225 * v;
            data[o + 1] = 195 * v;
            data[o + 2] = 138 * v;
            data[o + 3] = 255;
          }
        },
        true,
      ),
    );
    const normalMap = track(heightToNormalMap(height, size, 3.8));
    return { map, normalMap };
  }

  // 4. Brick: running-bond terracotta masonry with mortar recesses
  function buildBrick(): PbrSet {
    const noise = tileableNoise(size, 412, [[12, 0.5], [48, 0.5]]);
    const height = new Float32Array(size * size);
    const brickVariation = new Float32Array(size * size);
    const rows = 8;
    const cols = 4;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      const row = Math.floor(v * rows);
      const ry = (v * rows) % 1;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const shiftedU = (u + (row % 2) * (0.5 / cols)) % 1;
        const col = Math.floor(shiftedU * cols);
        const rx = (shiftedU * cols) % 1;
        const mortar = ry < 0.11 || ry > 0.93 || rx < 0.06 || rx > 0.94;
        const idx = y * size + x;
        const hash = Math.sin(row * 31.7 + col * 73.1) * 43758.5;
        const tone = hash - Math.floor(hash);
        brickVariation[idx] = mortar ? -1 : tone;
        height[idx] = mortar ? 0.18 + noise[idx] * 0.12 : 0.72 + noise[idx] * 0.22 + (tone - 0.5) * 0.08;
      }
    }
    const map = track(
      dataToTexture(
        size,
        (data) => {
          for (let i = 0; i < height.length; i++) {
            const v = brickVariation[i];
            const o = i * 4;
            if (v < 0) {
              const m = 206 + noise[i] * 22;
              data[o] = m;
              data[o + 1] = m * 0.98;
              data[o + 2] = m * 0.93;
            } else {
              const warmth = 0.84 + v * 0.18 + (noise[i] - 0.5) * 0.1;
              data[o] = 238 * warmth;
              data[o + 1] = 224 * warmth;
              data[o + 2] = 214 * warmth;
            }
            data[o + 3] = 255;
          }
        },
        true,
      ),
    );
    const normalMap = track(heightToNormalMap(height, size, 4.2));
    const roughnessMap = track(
      dataToTexture(
        size,
        (data) => {
          for (let i = 0; i < height.length; i++) {
            const r = brickVariation[i] < 0 ? 245 : (0.78 + (1 - noise[i]) * 0.16) * 255;
            const o = i * 4;
            data[o] = r;
            data[o + 1] = r;
            data[o + 2] = r;
            data[o + 3] = 255;
          }
        },
        false,
      ),
    );
    return { map, normalMap, roughnessMap };
  }

  // 5. Plaster: aged lime stucco with faint vertical weathering & micro-pitting
  function buildPlaster(): PbrSet {
    const pit = tileableNoise(size, 523, [[8, 0.35], [24, 0.35], [64, 0.3]]);
    const streak = tileableNoise(size, 529, [[6, 0.6], [18, 0.4]], 2.2, 0.4);
    const height = new Float32Array(size * size);
    for (let i = 0; i < height.length; i++) {
      height[i] = pit[i] * 0.75 + streak[i] * 0.25;
    }
    const map = track(
      dataToTexture(
        size,
        (data) => {
          for (let i = 0; i < height.length; i++) {
            const v = (0.86 + (pit[i] - 0.5) * 0.12 - streak[i] * 0.08) * 255;
            const o = i * 4;
            data[o] = v;
            data[o + 1] = v * 0.99;
            data[o + 2] = v * 0.96;
            data[o + 3] = 255;
          }
        },
        true,
      ),
    );
    const normalMap = track(heightToNormalMap(height, size, 1.8));
    const roughnessMap = track(
      dataToTexture(
        size,
        (data) => {
          for (let i = 0; i < height.length; i++) {
            const r = (0.8 + (1 - pit[i]) * 0.16) * 255;
            const o = i * 4;
            data[o] = r;
            data[o + 1] = r;
            data[o + 2] = r;
            data[o + 3] = 255;
          }
        },
        false,
      ),
    );
    return { map, normalMap, roughnessMap };
  }

  // 6. Stone: cut blocks with joints & mossy mottling
  function buildStone(): PbrSet {
    const noise = tileableNoise(size, 641, [[10, 0.4], [28, 0.35], [72, 0.25]]);
    const moss = tileableNoise(size, 647, [[6, 0.6], [16, 0.4]]);
    const height = new Float32Array(size * size);
    const isJoint = new Uint8Array(size * size);
    const rows = 5;
    const cols = 3;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      const row = Math.floor(v * rows);
      const ry = (v * rows) % 1;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const su = (u + (row % 2) * 0.17) % 1;
        const rx = (su * cols) % 1;
        const idx = y * size + x;
        const joint = ry < 0.07 || rx < 0.05;
        isJoint[idx] = joint ? 1 : 0;
        height[idx] = joint ? 0.2 + noise[idx] * 0.1 : 0.66 + noise[idx] * 0.34;
      }
    }
    const map = track(
      dataToTexture(
        size,
        (data) => {
          for (let i = 0; i < height.length; i++) {
            const m = Math.max(0, moss[i] - 0.56) * 1.4;
            const base = isJoint[i] ? 0.56 : 0.78 + noise[i] * 0.24;
            const o = i * 4;
            data[o] = 210 * base * (1 - m * 0.35);
            data[o + 1] = 205 * base * (1 + m * 0.05);
            data[o + 2] = 192 * base * (1 - m * 0.4);
            data[o + 3] = 255;
          }
        },
        true,
      ),
    );
    const normalMap = track(heightToNormalMap(height, size, 3.6));
    const roughnessMap = track(
      dataToTexture(
        size,
        (data) => {
          for (let i = 0; i < height.length; i++) {
            const r = (isJoint[i] ? 0.96 : 0.74 + (1 - noise[i]) * 0.22) * 255;
            const o = i * 4;
            data[o] = r;
            data[o + 1] = r;
            data[o + 2] = r;
            data[o + 3] = 255;
          }
        },
        false,
      ),
    );
    return { map, normalMap, roughnessMap };
  }

  // 7. Corrugated tin / ribbed roof tile
  function buildCorrugated() {
    const noise = tileableNoise(size, 709, [[12, 0.5], [40, 0.5]]);
    const height = new Float32Array(size * size);
    const ribs = 18;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = y * size + x;
        height[idx] = (Math.sin(u * ribs * Math.PI * 2) * 0.5 + 0.5) * 0.85 + noise[idx] * 0.15;
      }
    }
    const normalMap = track(heightToNormalMap(height, size, 4.5));
    const roughnessMap = track(
      dataToTexture(
        size,
        (data) => {
          for (let i = 0; i < height.length; i++) {
            const r = (0.48 + (1 - height[i]) * 0.24) * 255;
            const o = i * 4;
            data[o] = r;
            data[o + 1] = r;
            data[o + 2] = r;
            data[o + 3] = 255;
          }
        },
        false,
      ),
    );
    return { normalMap, roughnessMap };
  }

  // 8. Sail: authentic Bengali patched country-boat sailcloth
  function buildSail(): PbrSet {
    const s = 256;
    const { canvas, ctx } = makeCanvas(s, s);
    const weave = tileableNoise(s, 811, [[32, 0.5], [96, 0.5]]);

    const palette = ["#b94b2d", "#d4a143", "#3d5266", "#dfd2ba"];
    const rows = 4;
    const cols = 3;
    const rowH = s / rows;
    const colW = s / cols;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = palette[(r * 2 + c + (r % 2)) % palette.length];
        ctx.fillRect(c * colW, r * rowH, colW + 1, rowH + 1);
      }
    }

    // Subtle canvas weave & sun-bleached weathering
    const img = ctx.getImageData(0, 0, s, s);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const idx = y * s + x;
        const w = (Math.sin(x * 1.6) * 0.5 + Math.sin(y * 1.6) * 0.5) * 0.04;
        const sun = 0.92 + weave[idx] * 0.14 + w;
        const o = idx * 4;
        img.data[o] = clampByte(img.data[o] * sun);
        img.data[o + 1] = clampByte(img.data[o + 1] * sun);
        img.data[o + 2] = clampByte(img.data[o + 2] * sun);
      }
    }
    ctx.putImageData(img, 0, 0);

    // Double-stitched seams and reinforced edge hems
    ctx.strokeStyle = "rgba(42, 29, 20, 0.55)";
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    for (let r = 1; r < rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * rowH);
      ctx.lineTo(s, r * rowH);
      ctx.stroke();
    }
    for (let c = 1; c < cols; c++) {
      ctx.beginPath();
      ctx.moveTo(c * colW, 0);
      ctx.lineTo(c * colW, s);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = "#d5c6aa";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, s - 8, s - 8);

    const map = track(new CanvasTexture(canvas));
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 4;

    const fabricHeight = new Float32Array(s * s);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const idx = y * s + x;
        const warp = Math.sin(x * 1.2) * 0.3 + Math.sin(y * 1.2) * 0.3;
        fabricHeight[idx] = 0.5 + warp * 0.35 + weave[idx] * 0.3;
      }
    }
    const normalMap = track(heightToNormalMap(fabricHeight, s, 1.9));
    return { map, normalMap };
  }

  // 9. Fine woven canvas normal map for tents & flags
  function buildCloth() {
    const weave = tileableNoise(size, 907, [[24, 0.5], [72, 0.5]]);
    const height = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        height[idx] = 0.5 + Math.sin(x * 0.9) * 0.22 + Math.sin(y * 0.9) * 0.22 + (weave[idx] - 0.5) * 0.25;
      }
    }
    return { normalMap: track(heightToNormalMap(height, size, 1.7)) };
  }

  // 10. Bark: deep vertical furrowed tropical bark
  function buildBark(): PbrSet {
    const furrow = tileableNoise(size, 1013, [[10, 0.45], [28, 0.35], [64, 0.2]], 2.6, 0.35);
    const micro = tileableNoise(size, 1019, [[24, 0.6], [64, 0.4]]);
    const height = new Float32Array(size * size);
    for (let i = 0; i < height.length; i++) {
      const ridge = Math.pow(Math.max(0, furrow[i]), 1.35);
      height[i] = ridge * 0.78 + micro[i] * 0.22;
    }
    const map = track(
      dataToTexture(
        size,
        (data) => {
          for (let i = 0; i < height.length; i++) {
            const h = height[i];
            const tone = 0.48 + h * 0.55;
            const o = i * 4;
            data[o] = 112 * tone;
            data[o + 1] = 88 * tone;
            data[o + 2] = 68 * tone;
            data[o + 3] = 255;
          }
        },
        true,
      ),
    );
    const normalMap = track(heightToNormalMap(height, size, 4.4));
    return { map, normalMap };
  }

  // 11. Leaf cluster: 256x256 RGBA foliage card for alpha-tested broadleaf crowns
  function buildLeafCluster(): CanvasTexture {
    const s = 256;
    const { canvas, ctx } = makeCanvas(s, s);
    const random = createRandom(2029);
    ctx.clearRect(0, 0, s, s);

    // Fine dark inner twigs
    ctx.strokeStyle = "#3f2e1f";
    ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + random() * 0.5;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s * 0.5, s * 0.5);
      ctx.lineTo(s * 0.5 + Math.cos(angle) * 76, s * 0.5 + Math.sin(angle) * 76);
      ctx.stroke();
    }

    const leafPalette = ["#659442", "#74a44a", "#83b154", "#58863a", "#90bb5c"];
    for (let i = 0; i < 34; i++) {
      const angle = (i / 34) * Math.PI * 2 + (random() - 0.5) * 0.4;
      const dist = 16 + Math.sqrt(random()) * 76;
      const cx = s * 0.5 + Math.cos(angle) * dist;
      const cy = s * 0.5 + Math.sin(angle) * dist;
      const len = 24 + random() * 14;
      const wid = 11 + random() * 6;
      const rot = angle + (random() - 0.5) * 0.9;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.fillStyle = leafPalette[Math.floor(random() * leafPalette.length)];
      ctx.beginPath();
      ctx.moveTo(-len * 0.48, 0);
      ctx.quadraticCurveTo(0, -wid, len * 0.58, 0);
      ctx.quadraticCurveTo(0, wid, -len * 0.48, 0);
      ctx.closePath();
      ctx.fill();

      // Central midrib shading
      ctx.strokeStyle = "rgba(182, 212, 118, 0.38)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-len * 0.35, 0);
      ctx.lineTo(len * 0.46, 0);
      ctx.stroke();
      ctx.restore();
    }

    const texture = track(new CanvasTexture(canvas));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  // 12. Palm frond: 256x256 RGBA pinnate coconut/betel frond
  function buildPalmFrond(): CanvasTexture {
    const s = 256;
    const { canvas, ctx } = makeCanvas(s, s);
    ctx.clearRect(0, 0, s, s);

    // Central stem (rachis) along Y from bottom (250) to tip (12)
    const grad = ctx.createLinearGradient(0, s, 0, 10);
    grad.addColorStop(0, "#6c873e");
    grad.addColorStop(1, "#84a448");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s - 6);
    ctx.quadraticCurveTo(s * 0.51, s * 0.5, s * 0.5, 12);
    ctx.stroke();

    const pairs = 19;
    for (let i = 0; i < pairs; i++) {
      const t = i / (pairs - 1);
      const y = s - 22 - t * (s - 40);
      const span = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92) * 108 + 16;
      const droop = (1 - t) * 16 + 14;
      for (const side of [-1, 1]) {
        ctx.fillStyle = i % 2 === 0 ? "#649640" : "#77aa4b";
        ctx.beginPath();
        ctx.moveTo(s * 0.5, y);
        ctx.quadraticCurveTo(s * 0.5 + side * span * 0.55, y - droop * 0.9, s * 0.5 + side * span, y - droop * 0.15);
        ctx.quadraticCurveTo(s * 0.5 + side * span * 0.48, y - droop * 0.45 + 6, s * 0.5, y + 4);
        ctx.closePath();
        ctx.fill();
      }
    }

    const texture = track(new CanvasTexture(canvas));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  // 13. Kashful river reeds with silvery feathery plumes
  function buildKashful(): CanvasTexture {
    const w = 128;
    const h = 256;
    const { canvas, ctx } = makeCanvas(w, h);
    const random = createRandom(3049);
    ctx.clearRect(0, 0, w, h);

    // Tall arching green stalks and blades
    for (let i = 0; i < 9; i++) {
      const baseX = 24 + i * 10 + (random() - 0.5) * 6;
      const sway = (random() - 0.5) * 34;
      const tipY = 26 + random() * 64;
      ctx.strokeStyle = i % 2 ? "#6f863b" : "#577030";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(baseX, h);
      ctx.quadraticCurveTo(baseX + sway * 0.4, h * 0.52, baseX + sway, tipY);
      ctx.stroke();

      // Feathery silvery-white kashful plume on upper stalks
      if (i % 2 === 0) {
        const px = baseX + sway;
        const py = tipY + 12;
        for (let b = 0; b < 18; b++) {
          const bt = b / 18;
          const by = py + bt * 38;
          const spread = (1 - Math.abs(bt - 0.45) * 1.4) * 15 + 4;
          ctx.strokeStyle = b % 3 ? "rgba(244, 242, 236, 0.88)" : "rgba(218, 214, 206, 0.85)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(px - bt * sway * 0.15, by);
          ctx.lineTo(px - bt * sway * 0.15 + (b % 2 ? spread : -spread), by - 9);
          ctx.stroke();
        }
      }
    }

    const texture = track(new CanvasTexture(canvas));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  // 14. Architectural window glass pane grid with crisp dark mullions
  function buildWindowGlass(): CanvasTexture {
    const s = 128;
    const { canvas, ctx } = makeCanvas(s, s);
    const grad = ctx.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, "#d8e5f2");
    grad.addColorStop(0.55, "#b7cadc");
    grad.addColorStop(1, "#7b8fa3");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);

    // Subtle interior curtain/drape shade on top-left panes
    ctx.fillStyle = "rgba(40, 52, 68, 0.28)";
    ctx.fillRect(0, 0, s * 0.45, s);
    ctx.fillRect(0, 0, s, s * 0.25);

    // Mullion bars
    ctx.fillStyle = "#1c222b";
    ctx.fillRect(0, 0, s, 8);
    ctx.fillRect(0, s - 8, s, 8);
    ctx.fillRect(0, 0, 8, s);
    ctx.fillRect(s - 8, 0, 8, s);
    ctx.fillRect(s * 0.5 - 3, 0, 6, s);
    ctx.fillRect(0, s * 0.5 - 3, s, 6);

    const texture = track(new CanvasTexture(canvas));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  // 15. Cratered lunar surface with soft maria (tileable so spherical UV wraps seamlessly)
  function buildMoon(): CanvasTexture {
    const s = 128;
    const maria = tileableNoise(s, 771, [[4, 0.55], [10, 0.3], [24, 0.15]]);
    const craters = tileableNoise(s, 779, [[18, 0.5], [44, 0.5]]);
    const texture = track(
      dataToTexture(
        s,
        (data) => {
          for (let i = 0; i < maria.length; i++) {
            const mare = maria[i] < 0.47 ? 0.8 : 1;
            const shade = (0.86 + craters[i] * 0.14) * mare;
            const o = i * 4;
            data[o] = 238 * shade;
            data[o + 1] = 241 * shade;
            data[o + 2] = 250 * shade;
            data[o + 3] = 255;
          }
        },
        true,
        true,
      ),
    );
    return texture;
  }

  // 16. Soft radial Gaussian glow sprite (lunar halo, mist, smoke)
  function buildSoftGlow(): CanvasTexture {
    const s = 128;
    const { canvas, ctx } = makeCanvas(s, s);
    const grad = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, "rgba(255, 255, 255, 1)");
    grad.addColorStop(0.28, "rgba(255, 255, 255, 0.52)");
    grad.addColorStop(0.65, "rgba(255, 255, 255, 0.12)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
    const texture = track(new CanvasTexture(canvas));
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }

  // 17. University clock dial
  function buildClockFace(): CanvasTexture {
    const s = 256;
    const { canvas, ctx } = makeCanvas(s, s);
    const c = s / 2;
    ctx.fillStyle = "#5b4229";
    ctx.fillRect(0, 0, s, s);

    ctx.fillStyle = "#fbf6e9";
    ctx.beginPath();
    ctx.arc(c, c, c - 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#8a683a";
    ctx.lineWidth = 8;
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r1 = c - 34;
      const r2 = c - 20;
      ctx.strokeStyle = "#1f2438";
      ctx.lineWidth = i % 3 === 0 ? 5 : 2.5;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
      ctx.lineTo(c + Math.cos(a) * r2, c + Math.sin(a) * r2);
      ctx.stroke();
    }

    // Hour & minute hands (10:10)
    ctx.strokeStyle = "#181d2c";
    ctx.lineCap = "round";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c - 44, c - 24);
    ctx.stroke();
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c + 56, c - 44);
    ctx.stroke();

    ctx.fillStyle = "#8a683a";
    ctx.beginPath();
    ctx.arc(c, c, 8, 0, Math.PI * 2);
    ctx.fill();

    const texture = track(new CanvasTexture(canvas));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  // 18. Conference stage LED screen graphic
  function buildStageScreen(): CanvasTexture {
    const w = 512;
    const h = 256;
    const { canvas, ctx } = makeCanvas(w, h);
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#0b1936");
    bg.addColorStop(0.55, "#153063");
    bg.addColorStop(1, "#0b162d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Clean geometric circuit lines
    ctx.strokeStyle = "rgba(116, 186, 255, 0.25)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const y = 32 + i * 38;
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(100 + i * 14, y);
      ctx.lineTo(130 + i * 14, y + 18);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(w - 20, y);
      ctx.lineTo(w - 100 - i * 14, y);
      ctx.lineTo(w - 130 - i * 14, y - 16);
      ctx.stroke();
    }

    ctx.strokeStyle = "#f4b518";
    ctx.lineWidth = 5;
    ctx.strokeRect(18, 18, w - 36, h - 36);

    ctx.fillStyle = "#f4b518";
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("ANNUAL TECH SYMPOSIUM", w / 2, 82);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 44px system-ui, sans-serif";
    ctx.fillText("SUST CSE CARNIVAL", w / 2, 146);

    ctx.fillStyle = "#9fd4ff";
    ctx.font = "600 20px system-ui, sans-serif";
    ctx.fillText("2026 · FINALS & HACKATHON", w / 2, 194);

    const texture = track(new CanvasTexture(canvas));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  // 19. Dark IDE / terminal laptop screen
  function buildLaptopScreen(): CanvasTexture {
    const w = 128;
    const h = 96;
    const { canvas, ctx } = makeCanvas(w, h);
    ctx.fillStyle = "#0e1622";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#192536";
    ctx.fillRect(0, 0, 26, h);
    ctx.fillRect(0, 0, w, 12);

    const colors = ["#7dd3fc", "#fbbf24", "#6ee7b7", "#c4b5fd", "#fca5a5"];
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = colors[i % colors.length];
      const indent = (i % 3) * 8;
      const len = 26 + ((i * 19) % 52);
      ctx.fillRect(34 + indent, 18 + i * 7, len, 3.5);
    }

    const texture = track(new CanvasTexture(canvas));
    texture.colorSpace = SRGBColorSpace;
    return texture;
  }

  return {
    ground: buildGround(),
    wood: buildWood(),
    thatch: buildThatch(),
    brick: buildBrick(),
    plaster: buildPlaster(),
    stone: buildStone(),
    corrugated: buildCorrugated(),
    sail: buildSail(),
    cloth: buildCloth(),
    bark: buildBark(),
    leafCluster: buildLeafCluster(),
    palmFrond: buildPalmFrond(),
    kashful: buildKashful(),
    windowGlass: buildWindowGlass(),
    moon: buildMoon(),
    softGlow: buildSoftGlow(),
    clockFace: buildClockFace(),
    stageScreen: buildStageScreen(),
    laptopScreen: buildLaptopScreen(),
    track,
    dispose() {
      for (const texture of tracked) texture.dispose();
      tracked.clear();
    },
  };
}
