import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
  Vector3,
  type WebGLRenderer,
} from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import type { TextureBank } from "./journey-textures";
import { createRandom, riverX } from "./journey-world";

// The journey runs from dawn (2022) through a bright day to moonlit night (today).
type SkyKey = Readonly<{
  at: number;
  /** Sun elevation above the horizon, in degrees. */
  elevation: number;
  turbidity: number;
  rayleigh: number;
  fog: string;
  fogDensity: number;
  groundColor: string;
  light: string;
  sun: number;
  ambient: number;
  exposure: number;
  clouds: number;
  night: number;
}>;

const SKY_KEYS: readonly SkyKey[] = [
  { at: 0, elevation: 3.2, turbidity: 6.5, rayleigh: 2.8, fog: "#dfc1a6", fogDensity: 0.0082, groundColor: "#544838", light: "#ffc99c", sun: 1.8, ambient: 0.55, exposure: 0.52, clouds: 0.36, night: 0 },
  { at: 0.22, elevation: 24, turbidity: 3.0, rayleigh: 1.35, fog: "#c5d6e1", fogDensity: 0.0046, groundColor: "#465832", light: "#fff3e2", sun: 2.75, ambient: 0.72, exposure: 0.5, clouds: 0.42, night: 0 },
  { at: 0.55, elevation: 54, turbidity: 2.2, rayleigh: 1.05, fog: "#cadbe4", fogDensity: 0.0036, groundColor: "#4d6134", light: "#ffffff", sun: 3.1, ambient: 0.82, exposure: 0.46, clouds: 0.38, night: 0 },
  { at: 0.76, elevation: 13, turbidity: 4.8, rayleigh: 2.0, fog: "#d9be9f", fogDensity: 0.0054, groundColor: "#524c34", light: "#ffd3a1", sun: 2.4, ambient: 0.64, exposure: 0.5, clouds: 0.46, night: 0 },
  { at: 0.88, elevation: 0.8, turbidity: 8.6, rayleigh: 3.5, fog: "#916b73", fogDensity: 0.0072, groundColor: "#382c32", light: "#ff9b64", sun: 1.4, ambient: 0.45, exposure: 0.6, clouds: 0.42, night: 0.3 },
  { at: 1, elevation: -2.5, turbidity: 3.0, rayleigh: 3.2, fog: "#192644", fogDensity: 0.0056, groundColor: "#141d33", light: "#b2c3ff", sun: 0.88, ambient: 0.52, exposure: 1.08, clouds: 0.14, night: 1 },
];

const SUN_AZIMUTH = Math.PI - 0.45;

export type SkyRig = Readonly<{
  update: (progress: number, camera: Vector3, time: number) => void;
  /** Visual light direction (sun or moon), for water specular highlights. */
  lightDirection: Vector3;
  lightColor: Color;
  /** 0 by day, 1 at full night, plus current sun elevation; read after update(). */
  state: { night: number; elevation: number };
  /** Tint for the water: the fog colour near the horizon. */
  horizon: Color;
  /** Where the shadow-casting light centers its shadow box. */
  sunLight: DirectionalLight;
  dispose: () => void;
}>;

export function buildSky(
  scene: Scene,
  renderer: WebGLRenderer,
  textures: TextureBank,
  options: Readonly<{ compact: boolean; shadows: boolean }>,
): SkyRig {
  const sky = new Sky();
  sky.scale.setScalar(460);
  sky.frustumCulled = false;
  const uniforms = sky.material.uniforms;
  uniforms.mieCoefficient.value = 0.004;
  uniforms.mieDirectionalG.value = 0.82;
  uniforms.cloudScale.value = 0.00018;
  uniforms.cloudSpeed.value = 0.00012;
  uniforms.cloudDensity.value = 0.46;
  uniforms.cloudElevation.value = 0.55;

  // Multi-temperature twinkling star dome
  const starCount = options.compact ? 650 : 1050;
  const starPositions = new Float32Array(starCount * 3);
  const starSizes = new Float32Array(starCount);
  const starColors = new Float32Array(starCount * 3);
  const starPhases = new Float32Array(starCount);
  const starTemps = [new Color("#ffe4be"), new Color("#ffffff"), new Color("#bfd7ff")];
  const random = createRandom(77);
  const pr = renderer.getPixelRatio();

  for (let i = 0; i < starCount; i++) {
    const theta = random() * Math.PI * 2;
    const phi = Math.acos(0.08 + random() * 0.92);
    starPositions.set(
      [Math.sin(phi) * Math.cos(theta) * 200, Math.cos(phi) * 200, Math.sin(phi) * Math.sin(theta) * 200],
      i * 3,
    );
    starSizes[i] = (1.6 + Math.pow(random(), 2.2) * 3.0) * pr;
    const col = starTemps[Math.floor(random() * starTemps.length)];
    col.toArray(starColors, i * 3);
    starPhases[i] = random();
  }

  const starGeometry = new BufferGeometry();
  starGeometry.setAttribute("position", new BufferAttribute(starPositions, 3));
  starGeometry.setAttribute("aSize", new BufferAttribute(starSizes, 1));
  starGeometry.setAttribute("aColor", new BufferAttribute(starColors, 3));
  starGeometry.setAttribute("aPhase", new BufferAttribute(starPhases, 1));

  const starUniforms = { uTime: { value: 0 }, uOpacity: { value: 0 } };
  const starMaterial = new ShaderMaterial({
    uniforms: starUniforms,
    transparent: true,
    depthWrite: false,
    fog: false,
    vertexShader: `
      attribute float aSize;
      attribute vec3 aColor;
      attribute float aPhase;
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uTime;
      void main() {
        vColor = aColor;
        vTwinkle = 0.68 + 0.32 * sin(uTime * (1.2 + mod(aPhase, 1.8)) + aPhase * 6.2831);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;
      uniform float uOpacity;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float alpha = smoothstep(0.5, 0.08, d) * vTwinkle * uOpacity;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
  });
  const stars = new Points(starGeometry, starMaterial);

  // Cratered lunar disc + atmospheric radial glow halo
  const moonMat = new MeshBasicMaterial({
    map: textures.moon,
    color: "#eef2ff",
    fog: false,
    transparent: true,
  });
  const moon = new Mesh(new SphereGeometry(3.4, 24, 16), moonMat);
  const moonHaloMat = new SpriteMaterial({
    map: textures.softGlow,
    color: "#b8ccff",
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const moonHalo = new Sprite(moonHaloMat);
  moonHalo.scale.setScalar(26);

  // Moonlit indigo night sky gradient dome
  const nightUniforms = { opacity: { value: 0 } };
  const nightDome = new Mesh(
    new SphereGeometry(210, 24, 12),
    new ShaderMaterial({
      uniforms: nightUniforms,
      side: BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
      vertexShader:
        "varying float vHeight; void main() { vHeight = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader:
        "uniform float opacity; varying float vHeight; void main() { float t = smoothstep(-0.02, 0.6, vHeight); vec3 c = mix(vec3(0.10, 0.16, 0.30), vec3(0.014, 0.028, 0.075), t); gl_FragColor = vec4(c, opacity); }",
    }),
  );
  nightDome.renderOrder = -1;
  nightDome.frustumCulled = false;

  const hemi = new HemisphereLight("#cfe3ff", "#4d5a35", 0.7);
  const sunLight = new DirectionalLight("#ffffff", 2.5);
  if (options.shadows) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.radius = 2.5;
    const box = sunLight.shadow.camera;
    box.left = -36;
    box.right = 36;
    box.top = 36;
    box.bottom = -36;
    box.near = 10;
    box.far = 220;
    sunLight.shadow.bias = -0.0003;
    sunLight.shadow.normalBias = 0.035;
  }

  const fog = new FogExp2("#d9b9a0", 0.006);
  scene.fog = fog;
  scene.add(sky, nightDome, stars, moon, moonHalo, hemi, sunLight, sunLight.target);

  // Image-based lighting from the physical sky
  const pmrem = new PMREMGenerator(renderer);
  const envScene = new Scene();
  const envSky = new Sky();
  envSky.scale.setScalar(100);
  envScene.add(envSky);
  let envTarget: ReturnType<PMREMGenerator["fromScene"]> | null = null;
  let envAt = -1;
  const envStep = options.compact ? 0.08 : 0.04;

  function refreshEnvironment(progress: number) {
    const bucket = Math.round(progress / envStep);
    if (bucket === envAt) return;
    envAt = bucket;
    for (const key of ["turbidity", "rayleigh", "mieCoefficient", "mieDirectionalG", "sunPosition"] as const) {
      const source = uniforms[key].value as number | Vector3;
      if (typeof source === "number") envSky.material.uniforms[key].value = source;
      else (envSky.material.uniforms[key].value as Vector3).copy(source);
    }
    envSky.material.uniforms.cloudCoverage.value = 0;
    envSky.material.uniforms.showSunDisc.value = 0;
    const next = pmrem.fromScene(envScene, 0.04, 0.1, 200, { size: options.compact ? 64 : 128 });
    envTarget?.dispose();
    envTarget = next;
    scene.environment = next.texture as Texture;
  }

  const sunDirection = new Vector3();
  const lightDirection = new Vector3();
  const shadowLightDir = new Vector3();
  const lightColor = new Color();
  const horizon = new Color();
  const a = new Color();
  const b = new Color();
  const moonDirection = new Vector3().setFromSphericalCoords(1, MathUtils.degToRad(90 - 32), Math.PI + 0.35);

  function pick(progress: number) {
    const index = SKY_KEYS.findIndex((key) => key.at >= progress);
    const upper = SKY_KEYS[index <= 0 ? 0 : index];
    const lower = SKY_KEYS[index <= 0 ? 0 : index - 1];
    const span = upper.at - lower.at || 1;
    const t = MathUtils.clamp((progress - lower.at) / span, 0, 1);
    const mix = (select: (key: SkyKey) => number) => MathUtils.lerp(select(lower), select(upper), t);
    const color = (select: (key: SkyKey) => string, out: Color) =>
      out.copy(a.set(select(lower))).lerp(b.set(select(upper)), t);
    return { mix, color };
  }

  const state = { night: 0, elevation: 3.2 };
  return {
    state,
    lightDirection,
    lightColor,
    horizon,
    sunLight,
    update(progress, camera, time) {
      const p = MathUtils.clamp(progress, 0, 1);
      const { mix, color } = pick(p);
      const elevation = mix((k) => k.elevation);
      const night = mix((k) => k.night);
      state.night = night;
      state.elevation = elevation;

      sunDirection.setFromSphericalCoords(1, MathUtils.degToRad(90 - elevation), SUN_AZIMUTH);
      uniforms.sunPosition.value.copy(sunDirection);
      uniforms.showSunDisc.value = elevation > -0.5 ? 1 : 0;
      uniforms.turbidity.value = mix((k) => k.turbidity);
      uniforms.rayleigh.value = mix((k) => k.rayleigh);
      uniforms.cloudCoverage.value = mix((k) => k.clouds);
      uniforms.time.value = time;
      renderer.toneMappingExposure = mix((k) => k.exposure);

      color((k) => k.fog, fog.color);
      fog.density = mix((k) => k.fogDensity);
      horizon.copy(fog.color);
      color((k) => k.light, lightColor);

      // Visual light direction for water highlights vs clamped minimum angle for shadow stability
      lightDirection.copy(night > 0.6 ? moonDirection : sunDirection);
      if (lightDirection.y < 0.05) lightDirection.y = 0.05;
      lightDirection.normalize();

      shadowLightDir.copy(lightDirection);
      if (shadowLightDir.y < 0.22) shadowLightDir.y = 0.22;
      shadowLightDir.normalize();

      sunLight.color.copy(lightColor);
      sunLight.intensity = mix((k) => k.sun);
      const targetZ = camera.z - 16;
      sunLight.target.position.set(riverX(targetZ), 0, targetZ);
      sunLight.position.copy(sunLight.target.position).addScaledVector(shadowLightDir, 110);

      hemi.intensity = mix((k) => k.ambient);
      hemi.color.copy(lightColor).lerp(fog.color, 0.5);
      color((k) => k.groundColor, hemi.groundColor);
      scene.environmentIntensity = 0.22 + (1 - night) * 0.28;

      sky.position.copy(camera);
      nightDome.position.copy(camera);
      nightUniforms.opacity.value = MathUtils.smoothstep(night, 0.15, 0.85) * 0.92;

      stars.position.copy(camera);
      starUniforms.uTime.value = time;
      starUniforms.uOpacity.value = night;
      stars.visible = night > 0.02;

      const moonAlpha = MathUtils.smoothstep(night, 0.28, 0.82);
      moon.position.copy(camera).addScaledVector(moonDirection, 190);
      moon.lookAt(camera);
      moonMat.opacity = moonAlpha;
      moon.visible = night > 0.28;

      moonHalo.position.copy(moon.position);
      moonHaloMat.opacity = moonAlpha * 0.42;
      moonHalo.visible = night > 0.28;

      refreshEnvironment(p);
    },
    dispose() {
      envTarget?.dispose();
      pmrem.dispose();
      envSky.geometry.dispose();
      envSky.material.dispose();
      moonHaloMat.dispose();
    },
  };
}
