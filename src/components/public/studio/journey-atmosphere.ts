import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  type Color,
  ConeGeometry,
  DoubleSide,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  Vector3,
} from "three";
import type { TextureBank } from "./journey-textures";
import { createRandom, riverX } from "./journey-world";

export type AtmosphereRig = Readonly<{
  group: Group;
  update: (
    time: number,
    cameraPos: Vector3,
    night: number,
    elevation: number,
    progress: number,
    horizonColor: Color,
  ) => void;
  dispose: () => void;
}>;

type Bird = {
  root: Group;
  leftWing: Mesh;
  rightWing: Mesh;
  phase: number;
  speed: number;
  baseX: number;
  baseY: number;
  zOffset: number;
  radiusX: number;
  radiusZ: number;
};

type MistWisp = {
  sprite: Sprite;
  zOffset: number;
  xOffset: number;
  y: number;
  driftSpeed: number;
  phase: number;
  baseScale: number;
};

export function buildAtmosphere(textures: TextureBank, compact: boolean): AtmosphereRig {
  const random = createRandom(8842);
  const group = new Group();

  // 1. Soaring daytime river egrets (layer 1 so water reflections skip them)
  const birdGroup = new Group();
  birdGroup.layers.set(1);
  const birdMat = new MeshStandardMaterial({
    color: "#f7f8fa",
    roughness: 0.65,
    side: DoubleSide,
  });
  const bodyGeo = new ConeGeometry(0.06, 0.42, 5);
  bodyGeo.rotateX(Math.PI / 2);
  const wingGeo = new PlaneGeometry(0.46, 0.16);
  wingGeo.rotateX(-Math.PI / 2);
  wingGeo.translate(0.23, 0, 0);

  const rightWingGeo = wingGeo.clone();
  rightWingGeo.scale(-1, 1, 1);

  const birdCount = compact ? 6 : 10;
  const birds: Bird[] = [];
  for (let i = 0; i < birdCount; i++) {
    const root = new Group();
    root.layers.set(1);
    const body = new Mesh(bodyGeo, birdMat);
    const leftWing = new Mesh(wingGeo, birdMat);
    const rightWing = new Mesh(rightWingGeo, birdMat);
    body.layers.set(1);
    leftWing.layers.set(1);
    rightWing.layers.set(1);
    root.add(body, leftWing, rightWing);
    birdGroup.add(root);
    birds.push({
      root,
      leftWing,
      rightWing,
      phase: random() * Math.PI * 2,
      speed: 0.25 + random() * 0.22,
      baseX: (random() - 0.5) * 26,
      baseY: 10.5 + random() * 11,
      zOffset: -24 - random() * 44,
      radiusX: 5 + random() * 9,
      radiusZ: 4 + random() * 8,
    });
  }
  group.add(birdGroup);

  // 2. Golden fireflies & sunlit dust motes (GPU wrapped around camera, layer 1)
  const moteCount = compact ? 70 : 140;
  const motePos = new Float32Array(moteCount * 3);
  const motePhase = new Float32Array(moteCount);
  const moteSize = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    const side = random() < 0.5 ? -1 : 1;
    motePos[i * 3] = side * (6.5 + random() * 11);
    motePos[i * 3 + 1] = 0.5 + random() * 4.5;
    motePos[i * 3 + 2] = -random() * 64;
    motePhase[i] = random() * Math.PI * 2;
    moteSize[i] = (0.36 + random() * 0.44) * Math.min(window.devicePixelRatio || 1, 1.6);
  }

  const moteGeo = new BufferGeometry();
  moteGeo.setAttribute("position", new BufferAttribute(motePos, 3));
  moteGeo.setAttribute("aPhase", new BufferAttribute(motePhase, 1));
  moteGeo.setAttribute("aSize", new BufferAttribute(moteSize, 1));

  const moteUniforms = {
    uTime: { value: 0 },
    uCameraZ: { value: 0 },
    uStrength: { value: 0 },
    uNight: { value: 0 },
  };
  const moteMat = new ShaderMaterial({
    uniforms: moteUniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
      attribute float aPhase;
      attribute float aSize;
      varying float vPulse;
      uniform float uTime;
      uniform float uCameraZ;
      void main() {
        float span = 64.0;
        float relZ = position.z - (uCameraZ - 48.0);
        float wrappedZ = (uCameraZ - 48.0) + (relZ - span * floor(relZ / span));
        float riverC = sin(wrappedZ * 0.045) * 7.0 + sin(wrappedZ * 0.013 + 1.3) * 4.0;
        vec3 p = vec3(
          riverC + position.x + sin(uTime * 0.9 + aPhase) * 0.7,
          position.y + cos(uTime * 1.15 + aPhase * 1.7) * 0.45,
          wrappedZ
        );
        float pSin = 0.5 + 0.5 * sin(uTime * 2.4 + aPhase * 3.1);
        vPulse = 0.35 + 0.65 * pSin * pSin;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * (220.0 / max(1.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying float vPulse;
      uniform float uStrength;
      uniform float uNight;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float glow = exp(-d * d * 18.0);
        vec3 firefly = vec3(1.0, 0.82, 0.32) * 2.2;
        vec3 dust = vec3(1.0, 0.9, 0.72) * 0.95;
        vec3 col = mix(dust, firefly, smoothstep(0.15, 0.65, uNight));
        gl_FragColor = vec4(col, glow * vPulse * uStrength);
      }
    `,
  });
  const motes = new Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  motes.layers.set(1);
  group.add(motes);

  // 3. Low drifting dawn & twilight river mist (layer 1 so mirror reflections stay crisp)
  const mistCount = compact ? 8 : 14;
  const mistGroup = new Group();
  mistGroup.layers.set(1);
  const mistMat = new SpriteMaterial({
    map: textures.softGlow,
    color: "#e6dcd2",
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const mistWisps: MistWisp[] = [];
  for (let i = 0; i < mistCount; i++) {
    const sprite = new Sprite(mistMat);
    sprite.layers.set(1);
    mistGroup.add(sprite);
    mistWisps.push({
      sprite,
      zOffset: -random() * 52,
      xOffset: (random() - 0.5) * 18,
      y: 0.65 + random() * 1.5,
      driftSpeed: 0.3 + random() * 0.45,
      phase: random() * Math.PI * 2,
      baseScale: 9 + random() * 9,
    });
  }
  group.add(mistGroup);

  return {
    group,
    update(time, cameraPos, night, elevation, progress, horizonColor) {
      // Soaring daytime river egrets
      birdGroup.visible = night < 0.65;
      if (birdGroup.visible) {
        const fade = 1 - MathUtils.smoothstep(night, 0.35, 0.65);
        for (const b of birds) {
          const angle = time * b.speed + b.phase;
          const x = riverX(cameraPos.z + b.zOffset) + b.baseX + Math.cos(angle) * b.radiusX;
          const z = cameraPos.z + b.zOffset + Math.sin(angle * 2) * b.radiusZ * 0.5;
          const y = b.baseY + Math.sin(angle * 1.5) * 1.1;
          b.root.position.set(x, y, z);
          b.root.scale.setScalar(fade);
          const dx = -Math.sin(angle) * b.radiusX * b.speed;
          const dz = Math.cos(angle * 2) * b.radiusZ * b.speed;
          b.root.rotation.y = Math.atan2(dx, dz);
          const flap = Math.sin(time * 5.2 + b.phase) * 0.42;
          b.leftWing.rotation.z = flap;
          b.rightWing.rotation.z = -flap;
        }
      }

      // Fireflies at dusk/night + golden-hour sunlit motes
      const fireflyStrength = MathUtils.smoothstep(night, 0.2, 0.72) * 0.9;
      const goldenHourStrength =
        (1 - MathUtils.smoothstep(elevation, 6, 16)) * (1 - MathUtils.smoothstep(night, 0.1, 0.4)) * 0.26;
      const moteStrength = Math.max(fireflyStrength, goldenHourStrength);
      motes.visible = moteStrength > 0.01;
      moteUniforms.uTime.value = time;
      moteUniforms.uCameraZ.value = cameraPos.z;
      moteUniforms.uStrength.value = moteStrength;
      moteUniforms.uNight.value = night;

      // Low river mist at dawn and twilight
      const dawnMist = 1 - MathUtils.smoothstep(progress, 0.06, 0.25);
      const twilightMist = MathUtils.smoothstep(night, 0.2, 0.45) * (1 - MathUtils.smoothstep(night, 0.68, 0.85));
      const mistOpacity = Math.max(dawnMist, twilightMist) * 0.08;
      const showMist = mistOpacity > 0.01;
      mistGroup.visible = showMist;
      if (showMist) {
        mistMat.opacity = mistOpacity;
        mistMat.color.copy(horizonColor);
        for (const w of mistWisps) {
          const span = 52;
          const relZ = w.zOffset - (cameraPos.z - 42);
          const z = cameraPos.z - 42 + (relZ - span * Math.floor(relZ / span));
          const x = riverX(z) + w.xOffset + Math.sin(time * w.driftSpeed + w.phase) * 2.2;
          w.sprite.position.set(x, w.y, z);
          w.sprite.scale.set(w.baseScale * 1.4, w.baseScale * 0.42, 1);
        }
      }
    },
    dispose() {
      bodyGeo.dispose();
      wingGeo.dispose();
      rightWingGeo.dispose();
      birdMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      mistMat.dispose();
    },
  };
}
