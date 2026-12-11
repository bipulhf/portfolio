import {
  ACESFilmicToneMapping,
  Group,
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
} from "three";
import { buildAtmosphere } from "./journey-atmosphere";
import { buildBoat, buildGhat, GHAT_LAMP_LOCAL, type BoatRig } from "./journey-boat";
import { chunkInstances, mergeStaticMeshes } from "./journey-chunks";
import { JOURNEY_STATIONS, STATION_SPACING } from "./journey-data";
import { createLandmarkFactory, type Animate } from "./journey-landmarks";
import { buildSky } from "./journey-sky";
import { createTextureBank } from "./journey-textures";
import { buildRiver } from "./journey-water";
import { createMaterialSimplifier, createMobilePacer, warmUpScene } from "./journey-mobile";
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
  setPaused: (paused: boolean) => void;
  dispose: () => void;
}>;

const STOPS = JOURNEY_STATIONS.length;
const UP = new Vector3(0, 1, 0);
/** On phones, props further ahead than this are left out of the water reflection. */
const MIRROR_AHEAD = 60;

type Cullable = Readonly<{
  object: Object3D;
  minZ: number;
  maxZ: number;
  maxAhead: number;
  maxBehind: number;
}>;

type StationAnimations = Readonly<{
  object: Object3D;
  animations: readonly Animate[];
}>;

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
    antialias: !options.compact,
    powerPreference: "high-performance",
  });
  // Native hardware MSAA smooths edges, so supersampling past 1.35 mostly costs fill rate.
  const maxPixelRatio = Math.min(window.devicePixelRatio, options.compact ? 1.15 : 1.35);
  const minPixelRatio = Math.min(maxPixelRatio, options.compact ? 0.6 : 0.85);
  let pixelRatio = maxPixelRatio;
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  const shadows = !options.compact;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  const world = new Group();
  scene.add(world);
  const camera = new PerspectiveCamera(56, 1, 0.25, 260);
  // Render layer 0 (reflected world) and layer 1 (grass, reeds, mist, birds) on main camera;
  // Water's reflection mirror camera only renders layer 0.
  camera.layers.enable(1);

  const length = worldLength(STOPS);
  const simplify = options.compact ? createMaterialSimplifier() : null;
  // Phones pull the far cull planes in; the sky rig thickens the haze to match.
  const landmarkAhead = options.compact ? 130 : 220;

  /** Final pass for a finished static prop: materials, shadows, then merged draws. */
  function finishProp(object: Object3D) {
    simplify?.(object);
    configureShadows(object);
    mergeStaticMeshes(object);
  }

  const windTime = { value: 0 };
  const cullables: Cullable[] = [];
  const mirrorSkips: Object3D[] = [];
  const stationAnimations: StationAnimations[] = [];

  try {
    options.onProgress?.({ label: "Crafting river & textures…", progress: 25 });
    await stage();
  } catch (error) {
    renderer.dispose();
    throw error;
  }

  const textures = createTextureBank(options.compact);
  const landmarks = createLandmarkFactory(textures);

  const ground = buildGround(length, options.compact ? 0.6 : 1, textures);
  simplify?.(ground);
  world.add(ground);
  const river = buildRiver(length, options.compact, (mirroring) => {
    if (!options.compact) return;
    // Only props close enough to read in the ripples are worth drawing twice.
    for (const item of mirrorSkips) item.visible = !mirroring;
  });
  world.add(river.mesh);
  const sky = buildSky(scene, renderer, textures, { compact: options.compact, shadows });
  const atmosphere = buildAtmosphere(textures, options.compact);
  simplify?.(atmosphere.group);
  scene.add(atmosphere.group);

  const boat = buildBoat(true, textures);
  finishProp(boat.group);
  world.add(boat.group);

  // Two pooled roving point lights follow the nearest ghat and landmark lamps at dusk/night.
  const rovingGhatLight = new PointLight("#ffb866", 0, 22, 1.7);
  const rovingLandmarkLight = new PointLight("#ffb866", 0, 26, 1.6);
  scene.add(rovingLandmarkLight);
  // Every light is paid for by every lit pixel, so phones keep only the landmark lamp.
  if (!options.compact) scene.add(rovingGhatLight);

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
    finishProp(arch.group);
    arch.group.position.set(riverX(-6), WATER_LEVEL, -6);
    world.add(arch.group);
    cullables.push({ object: arch.group, minZ: -12, maxZ: 0, maxAhead: landmarkAhead, maxBehind: 24 });
    if (arch.animations.length) {
      stationAnimations.push({ object: arch.group, animations: arch.animations });
    }
    if (arch.lampLocalPos) {
      landmarkLamps.push(arch.lampLocalPos.clone().add(arch.group.position));
    }

    const archSign = landmarks.buildSign("gate", false);
    finishProp(archSign);
    archSign.position.set(riverX(-6), 3.1, -5.8);
    world.add(archSign);
    cullables.push({ object: archSign, minZ: -10, maxZ: -2, maxAhead: landmarkAhead, maxBehind: 24 });

    for (let i = 0; i < STOPS; i++) {
      const station = JOURNEY_STATIONS[i];
      const z = stopZ(i + 1);

      const spot = onBank(z, station.side, 16);
      keepClear.push(spot);
      const landmark = landmarks.buildLandmark(station.landmark);
      finishProp(landmark.group);
      landmark.group.position.copy(spot);
      faceRiver(landmark.group, station.side);
      world.add(landmark.group);
      cullables.push({ object: landmark.group, minZ: z - 10, maxZ: z + 10, maxAhead: landmarkAhead, maxBehind: 24 });
      if (landmark.animations.length) {
        stationAnimations.push({ object: landmark.group, animations: landmark.animations });
      }
      if (landmark.lampLocalPos) {
        landmarkLamps.push(
          landmark.lampLocalPos.clone().applyAxisAngle(UP, landmark.group.rotation.y).add(landmark.group.position),
        );
      }

      const ghat = buildGhat(textures, landmarks.lanternMaterials);
      finishProp(ghat);
      ghat.position.copy(onBank(z + 4, station.side, 10.2));
      ghat.rotation.y = station.side > 0 ? 0 : Math.PI;
      world.add(ghat);
      cullables.push({ object: ghat, minZ: z - 4, maxZ: z + 10, maxAhead: landmarkAhead, maxBehind: 24 });
      ghatLamps.push(GHAT_LAMP_LOCAL.clone().applyAxisAngle(UP, ghat.rotation.y).add(ghat.position));

      const sign = landmarks.buildSign(station.id);
      finishProp(sign);
      sign.position.copy(onBank(z + 9, station.side, 10.4));
      faceRiver(sign, station.side);
      world.add(sign);
      cullables.push({ object: sign, minZ: z + 6, maxZ: z + 12, maxAhead: landmarkAhead, maxBehind: 24 });

      if (i % 4 === 1) {
        const moored = buildBoat(false, textures);
        finishProp(moored.group);
        moored.group.scale.setScalar(0.8);
        moored.group.position.set(riverX(z + 1) + station.side * 5.6, WATER_LEVEL, z + 1);
        moored.group.rotation.y = 0.25 * station.side;
        world.add(moored.group);
        cullables.push({ object: moored.group, minZ: z - 3, maxZ: z + 5, maxAhead: landmarkAhead, maxBehind: 24 });
        mooredBoats.push(moored);
      }
      if (i % 3 === 2) await stage();
    }

    options.onProgress?.({ label: "Planting riverbanks…", progress: 78 });
    await stage();
    const riverside = buildRiverside(length, options.compact, textures, windTime);
    const grass = buildGrass(length, options.compact ? 1100 : 2800, keepClear, windTime);
    const forest = buildForest(length, options.compact ? 340 : 680, keepClear, textures, windTime);
    const vegetation = new Group();
    vegetation.add(riverside, grass, forest);
    simplify?.(vegetation);

    for (const chunk of chunkInstances(riverside, 48)) {
      cullables.push({ ...chunk, maxAhead: options.compact ? 80 : 125, maxBehind: 16 });
    }
    for (const chunk of chunkInstances(grass, 48)) {
      cullables.push({ ...chunk, maxAhead: options.compact ? 60 : 85, maxBehind: 14 });
    }
    for (const chunk of chunkInstances(forest, 48)) {
      cullables.push({ ...chunk, maxAhead: options.compact ? 150 : 215, maxBehind: 20 });
    }
    world.add(vegetation);
  }

  // ---- boat, camera, lighting & atmosphere ----------------------------------
  let target = 0;
  let current = 0;
  let paused = false;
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

  function sail(stop: number, time: number, dt: number, settled: boolean) {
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
    const sideAlpha = dt > 0 ? 1 - Math.exp(-dt * 6.5) : 1;
    const ptrAlpha = dt > 0 ? 1 - Math.exp(-dt * 8) : 1;
    lookSide += ((station ? station.side * closeness : 0) - lookSide) * sideAlpha;

    smoothPtrX += (pointerX - smoothPtrX) * ptrAlpha;
    smoothPtrY += (pointerY - smoothPtrY) * ptrAlpha;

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

    // Distance-cull Z-bands and landmarks against the active camera Z.
    mirrorSkips.length = 0;
    for (let i = 0; i < cullables.length; i++) {
      const item = cullables[i];
      item.object.visible = item.maxZ >= cz - item.maxAhead && item.minZ <= cz + item.maxBehind;
      if (item.object.visible && item.maxZ < cz - MIRROR_AHEAD) mirrorSkips.push(item.object);
    }

    sky.update(stop / STOPS, camera.position, time, settled);
    const night = sky.state.night;
    landmarks.updateLighting(night);
    boat.update(time, boatSpeed, night);
    for (let i = 0; i < mooredBoats.length; i++) {
      const moored = mooredBoats[i];
      if (moored.group.visible) moored.update(time, 0, night);
    }
    updateRovingLight(rovingGhatLight, ghatLamps, z, night, 14);
    updateRovingLight(rovingLandmarkLight, landmarkLamps, z, night, 16);
    if (stop > STOPS - 0.65 && night > 0.1) {
      const flicker = 1 + Math.sin(time * 11) * 0.09 + Math.sin(time * 17.3) * 0.06;
      rovingLandmarkLight.intensity *= flicker;
    }

    river.update(time, sky.lightDirection, sky.lightColor, sky.horizon, boat.group.position, boatDir, boatSpeed, night);
    atmosphere.update(time, camera.position, night, sky.state.elevation, stop / STOPS, sky.horizon);
  }

  function resize() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width < 700 ? 68 : 56;
    camera.updateProjectionMatrix();
  }

  options.onProgress?.({ label: "Starting river voyage…", progress: 95 });
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  sail(0, 0, 0, true);
  for (let i = 0; i < stationAnimations.length; i++) {
    const entry = stationAnimations[i];
    if (!entry.object.visible) continue;
    for (const animate of entry.animations) animate(0);
  }
  if (shadows) renderer.shadowMap.needsUpdate = true;
  if (options.compact) await warmUpScene(renderer, scene, camera);
  renderer.render(scene, camera);
  options.onProgress?.({ label: "Ready to sail", progress: 100 });

  // ---- loop: full refresh rate, adaptive resolution, on-demand shadows ----
  let last = performance.now();
  let shadowIdleFrames = 0;
  let warmup = 1.2;
  let sampleTime = 0;
  let sampleFrames = 0;
  const pacer = options.compact ? createMobilePacer(minPixelRatio) : null;

  function applyPixelRatio(next: number) {
    pixelRatio = next;
    renderer.setPixelRatio(pixelRatio);
    resize();
  }

  function sampleFrameRate(dt: number) {
    if (pixelRatio <= minPixelRatio) return;
    if (warmup > 0) {
      warmup -= dt;
      return;
    }
    sampleTime += dt;
    sampleFrames++;
    if (sampleTime < 1.5) return;
    const slow = sampleTime / sampleFrames > 1 / 48;
    sampleTime = 0;
    sampleFrames = 0;
    if (!slow) return;
    applyPixelRatio(Math.max(minPixelRatio, pixelRatio - 0.15));
  }

  renderer.setAnimationLoop((now) => {
    const diff = target - current;
    const moving = Math.abs(diff) > 0.0005;
    if (pacer?.shouldSkip(now - last, moving)) return;
    const rawDt = (now - last) / 1000;
    last = now;
    if (document.hidden || paused) return;
    const dt = Math.min(0.1, Math.max(0, rawDt));

    if (pacer) {
      const next = pacer.sample(dt, moving, pixelRatio);
      if (next !== null) applyPixelRatio(next);
    } else {
      sampleFrameRate(dt);
    }

    const prevCurrent = current;
    if (!moving) {
      current = target;
    } else {
      current += diff * (1 - Math.exp(-dt * 8.5));
    }
    const instSpeed = Math.abs(current - prevCurrent) / Math.max(dt, 0.001);
    boatSpeed += (Math.min(3.5, instSpeed) - boatSpeed) * (1 - Math.exp(-dt * 6));

    const time = now / 1000;
    windTime.value = time;
    sail(current, time, dt, !moving);
    for (let i = 0; i < stationAnimations.length; i++) {
      const entry = stationAnimations[i];
      if (!entry.object.visible) continue;
      for (const animate of entry.animations) animate(time);
    }

    if (shadows) {
      if (moving || shadowIdleFrames >= 3) {
        renderer.shadowMap.needsUpdate = true;
        shadowIdleFrames = 0;
      } else {
        shadowIdleFrames++;
      }
    }

    renderer.render(scene, camera);
  });

  return {
    setTarget(stop) {
      target = Math.min(STOPS, Math.max(0, stop));
    },
    setPaused(nextPaused) {
      // Called on every scroll event, so only a real resume may reset the clock.
      if (paused && !nextPaused) last = performance.now();
      paused = nextPaused;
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
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
