import { Group, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { JOURNEY_STATIONS, STATION_SPACING } from "./journey-data";
import { buildLandmark, buildSign, type Animate } from "./journey-landmarks";
import {
  buildForest,
  buildGround,
  buildSky,
  groundHeight,
  roadX,
  worldDisposables,
  worldLength,
} from "./journey-world";
import { createStage } from "./schedule";

export type JourneyEngine = Readonly<{
  /** Where the camera should travel to: 0 is the gate, N the last station. */
  setTarget: (stop: number) => void;
  dispose: () => void;
}>;

const STOPS = JOURNEY_STATIONS.length;

/** Road z for a stop: the gate is stop 0 at z = 0, stations follow. */
function stopZ(stop: number) {
  return -stop * STATION_SPACING;
}

function landmarkSpot(stop: number, side: number) {
  const z = stopZ(stop);
  const x = roadX(z) + side * 12;
  return new Vector3(x, groundHeight(x, z), z);
}

/** Turns a landmark (which faces +Z) toward the road and the approaching camera. */
function faceRoad(object: Group, side: number) {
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
  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, options.compact ? 1.25 : 1.6),
  );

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
  const sky = buildSky(scene);

  const spots: Vector3[] = [];
  try {
    await buildStations();
  } catch (error) {
    worldDisposables(scene);
    renderer.dispose();
    throw error;
  }

  async function buildStations() {
    await stage();
    const gate = buildLandmark("gate");
    gate.group.position.set(roadX(-5), groundHeight(roadX(-5), -5), -5);
    world.add(gate.group);
    const gateSign = buildSign("gate");
    gateSign.position.set(
      roadX(-2) + 3.6,
      groundHeight(roadX(-2) + 3.6, -2),
      -2,
    );
    gateSign.rotation.y = -0.35;
    world.add(gateSign);

    for (let i = 0; i < STOPS; i++) {
      const station = JOURNEY_STATIONS[i];
      const stop = i + 1;
      const spot = landmarkSpot(stop, station.side);
      spots.push(spot);
      const landmark = buildLandmark(station.landmark);
      landmark.group.position.copy(spot);
      faceRoad(landmark.group, station.side);
      world.add(landmark.group);
      animations.push(...landmark.animations);

      const z = stopZ(stop) + 7;
      const signX = roadX(z) + station.side * 3.6;
      const sign = buildSign(station.id);
      sign.position.set(signX, groundHeight(signX, z), z);
      faceRoad(sign, station.side);
      world.add(sign);
      if (i % 3 === 2) await stage();
    }

    await stage();
    world.add(buildForest(length, options.compact ? 420 : 900, spots));
  }

  // ---- camera rig --------------------------------------------------------
  let target = 0;
  let current = 0;
  let lookSide = 0;
  const eye = new Vector3();
  const focus = new Vector3();

  function placeCamera(stop: number) {
    const z = stopZ(stop) + 17;
    const x = roadX(z);
    eye.set(x, groundHeight(x, z) + 2.8, z);

    const nearest = Math.round(stop);
    const station = JOURNEY_STATIONS[nearest - 1];
    const closeness = station
      ? 1 - Math.min(1, Math.abs(stop - nearest) * 2)
      : 0;
    const wantSide = station ? station.side * closeness : 0;
    lookSide += (wantSide - lookSide) * 0.08;

    const lz = z - 16;
    const lx = roadX(lz) + lookSide * 7.5;
    focus.set(lx, groundHeight(lx, lz) + 1.9, lz);
    camera.position.copy(eye);
    camera.lookAt(focus);
    sky.update(stop / STOPS, camera.position);
  }

  function resize() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width < 700 ? 68 : 56;
    camera.updateProjectionMatrix();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  placeCamera(0);

  // ---- loop: full speed while travelling, ~30 fps when parked -------------
  let last = performance.now();
  let idleFor = 0;
  let frameSkip = false;

  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (document.hidden) return;

    const moving = Math.abs(target - current) > 0.0005;
    idleFor = moving ? 0 : idleFor + dt;
    if (!moving && idleFor > 1.5) {
      frameSkip = !frameSkip;
      if (frameSkip) return;
    }

    current += (target - current) * (1 - Math.exp(-dt * 3.2));
    const time = now / 1000;
    for (const animate of animations) animate(time);
    placeCamera(current);
    renderer.render(scene, camera);
  });

  return {
    setTarget(stop) {
      target = Math.min(STOPS, Math.max(0, stop));
    },
    dispose() {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      worldDisposables(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
