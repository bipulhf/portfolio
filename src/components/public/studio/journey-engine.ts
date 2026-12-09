import {
  ACESFilmicToneMapping,
  Group,
  HalfFloatType,
  type Mesh,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PointLight,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { buildAtmosphere } from "./journey-atmosphere";
import { buildBoat, buildGhat, GHAT_LAMP_LOCAL, type BoatRig } from "./journey-boat";
import { chunkInstances } from "./journey-chunks";
import { JOURNEY_STATIONS, STATION_SPACING } from "./journey-data";
import { createLandmarkFactory, type Animate } from "./journey-landmarks";
import { buildSky } from "./journey-sky";
import { createTextureBank } from "./journey-textures";
import { buildRiver } from "./journey-water";
import {
  buildForest,
  buildGrass,
  buildGround,
  buildRiverside,
  groundHeight,
  riverX,
  WATER_LEVEL,
  worldDisposables,
  worldLength,
} from "./journey-world";
import { createStage } from "./schedule";

export type JourneyProgress = Readonly<{
  label: string;
  progress: number;
}>;

export type JourneyEngine = Readonly<{
  /** Where the boat should sail to: 0 is the starting arch, N the last station. */
  setTarget: (stop: number) => void;
  dispose: () => void;
}>;

const STOPS = JOURNEY_STATIONS.length;
const UP = new Vector3(0, 1, 0);

const FinalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 col = texture2D(tDiffuse, vUv);
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * 0.28;
      float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      vec3 rgb = max(col.rgb, vec3(0.0)) * clamp(vig, 0.84, 1.0) + dither;
      gl_FragColor = vec4(rgb, 1.0);
    }
  `,
};

/** River z for a stop: the arch is stop 0 at z = 0, stations follow downstream. */
function stopZ(stop: number) {
  return -stop * STATION_SPACING;
}

function onBank(z: number, side: number, distance: number) {
  const x = riverX(z) + side * distance;
  return new Vector3(x, groundHeight(x, z), z);
}

/** Enables shadow casting & receiving only on solid opaque / alpha-tested meshes. */
function configureShadows(object: Object3D) {
  object.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh || mesh.userData.noShadow) return;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (!mat || mat.transparent || mat.type === "MeshBasicMaterial" || mat.type === "ShaderMaterial") return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
}

/** Turns something built facing +Z toward the river and the approaching boat. */
function faceRiver(object: Group, side: number) {
  object.rotation.y = side > 0 ? -Math.PI / 2 + 0.55 : Math.PI / 2 - 0.55;
}

export async function createJourneyEngine(
  canvas: HTMLCanvasElement,
  options: Readonly<{
    compact: boolean;
    signal: AbortSignal;
    onProgress?: (update: JourneyProgress) => void;
  }>,
): Promise<JourneyEngine> {
  const stage = createStage(options.signal);
  const renderer = new WebGLRenderer({
    canvas,
    antialias: !options.compact && window.devicePixelRatio < 2,
    powerPreference: "high-performance",
  });
  // MSAA already smooths desktop edges, so supersampling past 1.35 mostly costs fill rate.
  const maxPixelRatio = Math.min(window.devicePixelRatio, options.compact ? 1.25 : 1.35);
  const minPixelRatio = Math.min(maxPixelRatio, options.compact ? 0.75 : 0.9);
  let pixelRatio = maxPixelRatio;
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  const shadows = !options.compact;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const world = new Group();
  scene.add(world);
  const camera = new PerspectiveCamera(56, 1, 0.1, 520);
  // Render layer 0 (reflected world) and layer 1 (grass, mist) on main camera;
  // Water's reflection mirror camera only renders layer 0.
  camera.layers.enable(1);

  const length = worldLength(STOPS);
  const animations: Animate[] = [];
  const windTime = { value: 0 };

  try {
    options.onProgress?.({ label: "Crafting river & textures…", progress: 25 });
    await stage();
  } catch (error) {
    renderer.dispose();
    throw error;
  }

  const textures = createTextureBank(options.compact);
  const landmarks = createLandmarkFactory(textures);

  world.add(buildGround(length, options.compact ? 0.6 : 1, textures));
  const river = buildRiver(length, options.compact);
  world.add(river.mesh);
  const sky = buildSky(scene, renderer, textures, { compact: options.compact, shadows });
  const atmosphere = buildAtmosphere(textures, options.compact);
  scene.add(atmosphere.group);

  const boat = buildBoat(true, textures);
  configureShadows(boat.group);
  world.add(boat.group);

  // Two pooled roving point lights follow the nearest ghat and landmark lamps at dusk/night.
  const rovingGhatLight = new PointLight("#ffb866", 0, 22, 1.7);
  const rovingLandmarkLight = new PointLight("#ffb866", 0, 26, 1.6);
  scene.add(rovingGhatLight, rovingLandmarkLight);

  const ghatLamps: Vector3[] = [];
  const landmarkLamps: Vector3[] = [];
  const mooredBoats: BoatRig[] = [];
  const keepClear: Vector3[] = [];

  try {
    options.onProgress?.({ label: "Building boat & landmarks…", progress: 50 });
    await buildBanks();
  } catch (error) {
    atmosphere.dispose();
    river.dispose();
    worldDisposables(scene);
    textures.dispose();
    sky.dispose();
    renderer.dispose();
    throw error;
  }

  async function buildBanks() {
    await stage();
    const arch = landmarks.buildLandmark("gate");
    arch.group.position.set(riverX(-6), WATER_LEVEL, -6);
    configureShadows(arch.group);
    world.add(arch.group);
    if (arch.lampLocalPos) {
      landmarkLamps.push(arch.lampLocalPos.clone().add(arch.group.position));
    }
    const archSign = landmarks.buildSign("gate", false);
    archSign.position.set(riverX(-6), 3.1, -5.8);
    world.add(archSign);

    for (let i = 0; i < STOPS; i++) {
      const station = JOURNEY_STATIONS[i];
      const z = stopZ(i + 1);

      const spot = onBank(z, station.side, 16);
      keepClear.push(spot);
      const landmark = landmarks.buildLandmark(station.landmark);
      landmark.group.position.copy(spot);
      faceRiver(landmark.group, station.side);
      configureShadows(landmark.group);
      world.add(landmark.group);
      animations.push(...landmark.animations);
      if (landmark.lampLocalPos) {
        landmarkLamps.push(
          landmark.lampLocalPos.clone().applyAxisAngle(UP, landmark.group.rotation.y).add(landmark.group.position),
        );
      }

      const ghat = buildGhat(textures, landmarks.lanternMaterials);
      ghat.position.copy(onBank(z + 4, station.side, 10.2));
      ghat.rotation.y = station.side > 0 ? 0 : Math.PI;
      configureShadows(ghat);
      world.add(ghat);
      ghatLamps.push(GHAT_LAMP_LOCAL.clone().applyAxisAngle(UP, ghat.rotation.y).add(ghat.position));

      const sign = landmarks.buildSign(station.id);
      sign.position.copy(onBank(z + 9, station.side, 10.4));
      faceRiver(sign, station.side);
      configureShadows(sign);
      world.add(sign);

      if (i % 4 === 1) {
        const moored = buildBoat(false, textures);
        moored.group.scale.setScalar(0.8);
        moored.group.position.set(riverX(z + 1) + station.side * 5.6, WATER_LEVEL, z + 1);
        moored.group.rotation.y = 0.25 * station.side;
        configureShadows(moored.group);
        world.add(moored.group);
        mooredBoats.push(moored);
      }
      if (i % 3 === 2) await stage();
    }

    options.onProgress?.({ label: "Planting riverbanks…", progress: 78 });
    await stage();
    const vegetation = new Group();
    vegetation.add(
      buildRiverside(length, options.compact, textures, windTime),
      buildGrass(length, options.compact ? 1800 : 5200, keepClear, windTime),
      buildForest(length, options.compact ? 420 : 900, keepClear, textures, windTime),
    );
    // One cell per bank per stretch of river, so each pass only draws nearby foliage.
    chunkInstances(vegetation, (x, z) => `${Math.floor(z / 44)}:${x > riverX(z) ? 1 : 0}`);
    world.add(vegetation);
  }

  // ---- boat, camera, lighting & atmosphere ----------------------------------
  let target = 0;
  let current = 0;
  let lookSide = 0;
  let boatSpeed = 0;
  let pointerX = 0;
  let pointerY = 0;
  let smoothPtrX = 0;
  let smoothPtrY = 0;
  const focus = new Vector3();
  const boatDir = new Vector2(0, -1);

  function onPointerMove(e: PointerEvent) {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    pointerX = (e.clientX / w) * 2 - 1;
    pointerY = (e.clientY / h) * 2 - 1;
  }
  window.addEventListener("pointermove", onPointerMove, { passive: true });

  function updateRovingLight(light: PointLight, lamps: readonly Vector3[], z: number, night: number, maxIntensity: number) {
    if (lamps.length === 0 || night <= 0.02) {
      light.intensity = 0;
      return;
    }
    let best = lamps[0];
    let bestDist = Math.abs(best.z - z);
    for (let i = 1; i < lamps.length; i++) {
      const d = Math.abs(lamps[i].z - z);
      if (d < bestDist) {
        bestDist = d;
        best = lamps[i];
      }
    }
    light.position.copy(best);
    const distFade = Math.max(0, 1 - bestDist / 26);
    light.intensity = night * maxIntensity * distFade;
  }

  function sail(stop: number, time: number, settled: boolean) {
    const z = stopZ(stop) + 10;
    const x = riverX(z);
    const ahead = riverX(z - 1) - x;
    const bob = Math.sin(time * 1.35) * 0.055 + Math.cos(time * 2.4) * 0.018;
    const bankRoll = Math.sin(time * 0.9) * 0.032 - ahead * 0.08;
    const bowPitch = Math.sin(time * 1.1) * 0.02 + Math.min(0.05, boatSpeed * 0.025);

    boat.group.position.set(x, WATER_LEVEL + 0.03 + bob, z);
    boat.group.rotation.set(bowPitch, Math.atan2(-ahead, 1), bankRoll);
    boatDir.set(ahead, -1).normalize();

    const nearest = Math.round(stop);
    const station = JOURNEY_STATIONS[nearest - 1];
    const closeness = station ? 1 - Math.min(1, Math.abs(stop - nearest) * 2) : 0;
    lookSide += ((station ? station.side * closeness : 0) - lookSide) * 0.08;

    smoothPtrX += (pointerX - smoothPtrX) * 0.05;
    smoothPtrY += (pointerY - smoothPtrY) * 0.05;

    // Ride just behind and left of the boat, with gentle pointer parallax.
    const cz = z + 9.5;
    camera.position.set(
      riverX(cz) - 2.6 - lookSide * 0.8 + smoothPtrX * 0.55,
      4.8 + bob * 0.7 - smoothPtrY * 0.22,
      cz,
    );
    const lz = z - 16;
    focus.set(riverX(lz) + lookSide * 8 + smoothPtrX * 0.35, 1.6 - smoothPtrY * 0.15, lz);
    camera.lookAt(focus);

    sky.update(stop / STOPS, camera.position, time, settled);
    const night = sky.state.night;
    landmarks.updateLighting(night);
    boat.update(time, boatSpeed, night);
    for (const moored of mooredBoats) moored.update(time, 0, night);
    updateRovingLight(rovingGhatLight, ghatLamps, z, night, 14);
    updateRovingLight(rovingLandmarkLight, landmarkLamps, z, night, 16);

    river.update(time, sky.lightDirection, sky.lightColor, sky.horizon, boat.group.position, boatDir, boatSpeed, night);
    atmosphere.update(time, camera.position, night, sky.state.elevation, stop / STOPS, sky.horizon);
  }

  // Desktop MSAA + bloom + display-space vignette/dither; mobile keeps one direct pass.
  let composer: EffectComposer | null = null;
  let composerTarget: WebGLRenderTarget | null = null;
  let bloom: UnrealBloomPass | null = null;
  let outputPass: OutputPass | null = null;
  let gradePass: ShaderPass | null = null;

  if (!options.compact) {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    composerTarget = new WebGLRenderTarget(width, height, {
      type: HalfFloatType,
      samples: renderer.capabilities.isWebGL2 ? 4 : 0,
    });
    composer = new EffectComposer(renderer, composerTarget);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new Vector2(256, 256), 0, 0.5, 1.25);
    bloom.enabled = false;
    composer.addPass(bloom);
    outputPass = new OutputPass();
    composer.addPass(outputPass);
    gradePass = new ShaderPass(FinalGradeShader);
    composer.addPass(gradePass);
  }

  function resize() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    composer?.setPixelRatio(renderer.getPixelRatio());
    composer?.setSize(width, height);
    camera.aspect = width / height;
    camera.fov = width < 700 ? 68 : 56;
    camera.updateProjectionMatrix();
  }

  options.onProgress?.({ label: "Starting river voyage…", progress: 95 });
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  sail(0, 0, true);
  if (composer) composer.render(0);
  else renderer.render(scene, camera);
  options.onProgress?.({ label: "Ready to sail", progress: 100 });

  // ---- loop: full speed while sailing, ~30 fps when moored -------------------
  let last = performance.now();
  let idleFor = 0;
  let skip = false;
  // Adaptive resolution: if full-rate frames stay under ~45 fps, step the pixel ratio down.
  let warmup = 3;
  let sampleTime = 0;
  let sampleFrames = 0;

  function sampleFrameRate(dt: number) {
    if (warmup > 0) {
      warmup -= dt;
      return;
    }
    sampleTime += dt;
    sampleFrames++;
    if (sampleTime < 2) return;
    const slow = sampleTime / sampleFrames > 1 / 45;
    sampleTime = 0;
    sampleFrames = 0;
    if (!slow || pixelRatio <= minPixelRatio) return;
    pixelRatio = Math.max(minPixelRatio, pixelRatio - 0.15);
    renderer.setPixelRatio(pixelRatio);
    resize();
  }

  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (document.hidden) return;

    const moving = Math.abs(target - current) > 0.0005;
    // Pointer parallax moves the camera too, so it keeps the loop at full rate while it eases.
    const easing = Math.abs(pointerX - smoothPtrX) + Math.abs(pointerY - smoothPtrY) > 0.004;
    idleFor = moving || easing ? 0 : idleFor + dt;
    const throttled = idleFor > 1.5;
    if (throttled) {
      skip = !skip;
      if (skip) return;
    } else {
      sampleFrameRate(dt);
    }

    const prevCurrent = current;
    current += (target - current) * (1 - Math.exp(-dt * 3));
    const instSpeed = Math.abs(current - prevCurrent) / Math.max(dt, 0.001);
    boatSpeed += (Math.min(3.5, instSpeed) - boatSpeed) * (1 - Math.exp(-dt * 6));

    const time = now / 1000;
    windTime.value = time;
    for (const animate of animations) animate(time);
    sail(current, time, !moving);
    if (bloom) {
      bloom.strength = Math.max(0, sky.state.night - 0.22) * 0.65;
      bloom.enabled = bloom.strength > 0.01;
    }
    if (composer) composer.render(dt);
    else renderer.render(scene, camera);
  });

  return {
    setTarget(stop) {
      target = Math.min(STOPS, Math.max(0, stop));
    },
    dispose() {
      window.removeEventListener("pointermove", onPointerMove);
      renderer.setAnimationLoop(null);
      observer.disconnect();
      atmosphere.dispose();
      river.dispose();
      sky.dispose();
      textures.dispose();
      worldDisposables(scene);
      bloom?.dispose();
      outputPass?.dispose();
      gradePass?.dispose();
      composer?.dispose();
      composerTarget?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
