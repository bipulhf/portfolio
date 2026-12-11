import {
  BufferAttribute,
  Color,
  type InstancedMesh,
  type Material,
  type Mesh,
  MeshLambertMaterial,
  MeshStandardMaterial,
  type Object3D,
  type PerspectiveCamera,
  type Scene,
  type Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";

// Phones run the same world through a cheaper path: diffuse-only shading, far
// fewer draw calls, and every shader compiled before the voyage starts.

/** Multiplies a mesh's flat material colour into its own copy of the geometry. */
function bakeColor(mesh: Mesh, color: Color, hasVertexColors: boolean) {
  const geometry = mesh.geometry.clone();
  const count = geometry.getAttribute("position").count;
  const existing = hasVertexColors ? geometry.getAttribute("color") : undefined;
  const baked = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    baked[i * 3] = color.r * (existing ? existing.getX(i) : 1);
    baked[i * 3 + 1] = color.g * (existing ? existing.getY(i) : 1);
    baked[i * 3 + 2] = color.b * (existing ? existing.getZ(i) : 1);
  }
  geometry.setAttribute("color", new BufferAttribute(baked, 3));
  mesh.geometry = geometry;
}

/**
 * Returns a function that swaps PBR materials under a root for Lambert ones.
 * Colours of solid meshes move into vertex colours, so everything sharing a
 * texture shares one material and `mergeStaticMeshes` can fold it into one draw.
 * Glowing materials are left alone: their intensity is animated by reference.
 */
export function createMaterialSimplifier() {
  const solids = new Map<string, MeshLambertMaterial>();
  const converted = new Map<Material, MeshLambertMaterial>();

  function solidFor(source: MeshStandardMaterial) {
    const key = `${source.map?.uuid ?? "flat"}:${source.side}:${source.alphaTest}`;
    let material = solids.get(key);
    if (!material) {
      material = new MeshLambertMaterial({
        map: source.map,
        side: source.side,
        alphaTest: source.alphaTest,
        vertexColors: true,
      });
      solids.set(key, material);
    }
    return material;
  }

  /** One-to-one conversion that keeps shader patches (wind, wet shoreline). */
  function convert(source: MeshStandardMaterial) {
    let material = converted.get(source);
    if (!material) {
      material = new MeshLambertMaterial({
        color: source.color,
        map: source.map,
        side: source.side,
        alphaTest: source.alphaTest,
        vertexColors: source.vertexColors,
        transparent: source.transparent,
        opacity: source.opacity,
        depthWrite: source.depthWrite,
      });
      material.onBeforeCompile = source.onBeforeCompile;
      material.customProgramCacheKey = source.customProgramCacheKey;
      converted.set(source, material);
    }
    return material;
  }

  return (root: Object3D) => {
    root.traverse((object) => {
      const mesh = object as Mesh;
      const source = mesh.material;
      if (!mesh.isMesh || !(source instanceof MeshStandardMaterial)) return;
      if (source.emissive.getHex() !== 0) return;

      const patched = Object.hasOwn(source, "onBeforeCompile");
      if ((mesh as InstancedMesh).isInstancedMesh || patched || source.transparent) {
        mesh.material = convert(source);
        return;
      }
      bakeColor(mesh, source.color, source.vertexColors);
      mesh.material = solidFor(source);
    });
  };
}

/**
 * Compiles every shader and uploads every texture while the loader is still up,
 * so landmarks do not stall the frame the first time they scroll into view.
 */
export async function warmUpScene(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
  const textures = new Set<Texture>();
  scene.traverse((object) => {
    const material = (object as Mesh).material as Partial<MeshStandardMaterial> | undefined;
    if (material?.map) textures.add(material.map);
    if (material?.emissiveMap) textures.add(material.emissiveMap);
  });
  for (const texture of textures) renderer.initTexture(texture);

  // The water's mirror pass renders to a texture, which needs its own variants.
  const offscreen = new WebGLRenderTarget(1, 1);
  renderer.setRenderTarget(offscreen);
  renderer.compile(scene, camera);
  renderer.setRenderTarget(null);
  offscreen.dispose();
  await renderer.compileAsync(scene, camera);
}

const MIN_FRAME_MS = 10.5; // 120 Hz panels draw at 60, 60 and 90 Hz panels are untouched
const REST_FRAME_MS = 30;
const SLOW_FRAME = 1 / 48;

/**
 * Frame pacing for phones. Skips surplus frames on fast panels, rests at about
 * 30 fps while the boat is still so the device stays cool, and reports the
 * resolution scale to drop to when sailing cannot keep up. If the lowest
 * resolution is still slow it holds a steady 30 fps instead of an uneven rate.
 */
export function createMobilePacer(minPixelRatio: number) {
  let warmup = 0.8;
  let time = 0;
  let frames = 0;
  let measured = false;
  let locked = false;
  let wasResting = false;

  return {
    shouldSkip(elapsedMs: number, moving: boolean) {
      const resting = measured && !moving;
      return elapsedMs < (locked || resting ? REST_FRAME_MS : MIN_FRAME_MS);
    },
    /** Returns a new pixel ratio, or null to keep the current one. */
    sample(dt: number, moving: boolean, pixelRatio: number): number | null {
      const resting = measured && !moving;
      // The first frame after a rest still carries the resting interval.
      const skip = locked || resting || wasResting;
      wasResting = resting;
      if (skip) return null;
      if (warmup > 0) {
        warmup -= dt;
        return null;
      }
      time += dt;
      frames++;
      if (time < 0.7) return null;
      const average = time / frames;
      time = 0;
      frames = 0;
      if (average <= SLOW_FRAME) {
        measured = true;
        return null;
      }
      if (pixelRatio <= minPixelRatio) {
        measured = true;
        locked = true;
        return null;
      }
      // Cost follows pixel count, so aim for the budget in one or two steps.
      const scale = Math.max(0.7, Math.min(0.9, Math.sqrt(1 / 60 / average)));
      return Math.max(minPixelRatio, pixelRatio * scale);
    },
  };
}
