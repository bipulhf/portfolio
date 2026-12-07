import {
  ACESFilmicToneMapping,
  Group,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { buildBoat, buildGhat } from "./journey-boat";
import { JOURNEY_STATIONS, STATION_SPACING } from "./journey-data";
import { buildLandmark, buildSign, type Animate } from "./journey-landmarks";
import { buildSky } from "./journey-sky";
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

export type JourneyEngine = Readonly<{
  /** Where the boat should sail to: 0 is the starting arch, N the last station. */
  setTarget: (stop: number) => void;
  dispose: () => void;
}>;

const STOPS = JOURNEY_STATIONS.length;

/** River z for a stop: the arch is stop 0 at z = 0, stations follow downstream. */
function stopZ(stop: number) {
  return -stop * STATION_SPACING;
}

function onBank(z: number, side: number, distance: number) {
  const x = riverX(z) + side * distance;
  return new Vector3(x, groundHeight(x, z), z);
}

/** Everything solid on the banks casts a shadow. */
function castShadows(object: Object3D) {
  object.traverse((child) => {
    child.castShadow = true;
  });
}

/** Turns something built facing +Z toward the river and the approaching boat. */
function faceRiver(object: Group, side: number) {
  object.rotation.y = side > 0 ? -Math.PI / 2 + 0.55 : Math.PI / 2 - 0.55;
}

export async function createJourneyEngine(
  canvas: HTMLCanvasElement,
  options: Readonly<{ compact: boolean; signal: AbortSignal }>,
): Promise<JourneyEngine> {
  const stage = createStage(options.signal);
  const renderer = new WebGLRenderer({
    canvas,
    antialias: !options.compact && window.devicePixelRatio < 2,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, options.compact ? 1.25 : 1.6));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  const shadows = !options.compact;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const world = new Group();
  scene.add(world);
  const camera = new PerspectiveCamera(56, 1, 0.1, 520);
  const length = worldLength(STOPS);
  const animations: Animate[] = [];

  try {
    await stage();
  } catch (error) {
    renderer.dispose();
    throw error;
  }

  world.add(buildGround(length, options.compact ? 0.6 : 1));
  const river = buildRiver(length, options.compact);
  world.add(river.mesh);
  const sky = buildSky(scene, renderer, { compact: options.compact, shadows });
  const boat = buildBoat(true);
  castShadows(boat);
  world.add(boat);

  const keepClear: Vector3[] = [];
  try {
    await buildBanks();
  } catch (error) {
    worldDisposables(scene);
    sky.dispose();
    renderer.dispose();
    throw error;
  }

  async function buildBanks() {
    await stage();
    const arch = buildLandmark("gate");
    arch.group.position.set(riverX(-6), WATER_LEVEL, -6);
    world.add(arch.group);
    const archSign = buildSign("gate", false);
    archSign.position.set(riverX(-6), 3.1, -5.8);
    world.add(archSign);

    for (let i = 0; i < STOPS; i++) {
      const station = JOURNEY_STATIONS[i];
      const z = stopZ(i + 1);

      const spot = onBank(z, station.side, 16);
      keepClear.push(spot);
      const landmark = buildLandmark(station.landmark);
      landmark.group.position.copy(spot);
      faceRiver(landmark.group, station.side);
      castShadows(landmark.group);
      world.add(landmark.group);
      animations.push(...landmark.animations);

      const ghat = buildGhat();
      ghat.position.copy(onBank(z + 4, station.side, 10.2));
      ghat.rotation.y = station.side > 0 ? 0 : Math.PI;
      castShadows(ghat);
      world.add(ghat);

      const sign = buildSign(station.id);
      sign.position.copy(onBank(z + 9, station.side, 10.4));
      faceRiver(sign, station.side);
      world.add(sign);

      if (i % 4 === 1) {
        const moored = buildBoat(false);
        moored.scale.setScalar(0.8);
        moored.position.set(riverX(z + 1) + station.side * 5.6, WATER_LEVEL, z + 1);
        moored.rotation.y = 0.25 * station.side;
        castShadows(moored);
        world.add(moored);
      }
      if (i % 3 === 2) await stage();
    }

    await stage();
    world.add(buildRiverside(length, options.compact));
    world.add(buildGrass(length, options.compact ? 1800 : 5200, keepClear));
    world.add(buildForest(length, options.compact ? 420 : 900, keepClear));
  }

  // ---- boat and camera ------------------------------------------------------
  let target = 0;
  let current = 0;
  let lookSide = 0;
  const focus = new Vector3();

  function sail(stop: number, time: number) {
    const z = stopZ(stop) + 10;
    const x = riverX(z);
    const ahead = riverX(z - 1) - x;
    boat.position.set(x, WATER_LEVEL + 0.04 + Math.sin(time * 1.3) * 0.06, z);
    boat.rotation.set(Math.sin(time * 1.1) * 0.02, Math.atan2(-ahead, 1), Math.sin(time * 0.9) * 0.035);

    const nearest = Math.round(stop);
    const station = JOURNEY_STATIONS[nearest - 1];
    const closeness = station ? 1 - Math.min(1, Math.abs(stop - nearest) * 2) : 0;
    lookSide += ((station ? station.side * closeness : 0) - lookSide) * 0.08;

    // Ride just behind and left of the boat, so it sits low and to the right.
    const cz = z + 9.5;
    camera.position.set(riverX(cz) - 2.6 - lookSide * 0.8, 4.8 + Math.sin(time * 1.3) * 0.04, cz);
    const lz = z - 16;
    focus.set(riverX(lz) + lookSide * 8, 1.6, lz);
    camera.lookAt(focus);

    sky.update(stop / STOPS, camera.position, time);
    river.update(time, sky.lightDirection, sky.lightColor, sky.horizon);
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

  // Lamps, fires and signs glow softly. Desktop only: mobile keeps one pass.
  // The pass runs before exposure, where the daylight sky is far brighter
  // than any lamp, so bloom only switches on as dusk falls.
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (!options.compact) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new Vector2(256, 256), 0, 0.45, 1.2);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  sail(0, 0);

  // ---- loop: full speed while sailing, ~30 fps when moored -------------------
  let last = performance.now();
  let idleFor = 0;
  let skip = false;

  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (document.hidden) return;

    const moving = Math.abs(target - current) > 0.0005;
    idleFor = moving ? 0 : idleFor + dt;
    if (!moving && idleFor > 1.5) {
      skip = !skip;
      if (skip) return;
    }

    current += (target - current) * (1 - Math.exp(-dt * 3));
    const time = now / 1000;
    for (const animate of animations) animate(time);
    sail(current, time);
    if (bloom) {
      bloom.strength = Math.max(0, sky.state.night - 0.2) * 0.9;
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
      renderer.setAnimationLoop(null);
      observer.disconnect();
      worldDisposables(scene);
      sky.dispose();
      composer?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
