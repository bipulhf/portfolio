import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Points,
  PointsMaterial,
  Scene,
  ShaderMaterial,
  BackSide,
  SphereGeometry,
  Vector3,
  type Texture,
  type WebGLRenderer,
} from "three";
import { Sky } from "three/examples/jsm/objects/Sky.js";
import { createRandom } from "./journey-world";

// The journey runs from dawn (2022) through a bright day to night (today).
type SkyKey = Readonly<{
  at: number;
  /** Sun elevation above the horizon, in degrees. */
  elevation: number;
  turbidity: number;
  rayleigh: number;
  fog: string;
  light: string;
  sun: number;
  ambient: number;
  exposure: number;
  clouds: number;
  night: number;
}>;

const SKY_KEYS: readonly SkyKey[] = [
  { at: 0, elevation: 2.5, turbidity: 7, rayleigh: 2.6, fog: "#d9b9a0", light: "#ffc79a", sun: 1.6, ambient: 0.5, exposure: 0.52, clouds: 0.35, night: 0 },
  { at: 0.22, elevation: 22, turbidity: 3.2, rayleigh: 1.4, fog: "#c3d4df", light: "#fff1df", sun: 2.6, ambient: 0.7, exposure: 0.5, clouds: 0.42, night: 0 },
  { at: 0.55, elevation: 52, turbidity: 2.4, rayleigh: 1.1, fog: "#c9d8e2", light: "#ffffff", sun: 3, ambient: 0.8, exposure: 0.46, clouds: 0.38, night: 0 },
  { at: 0.76, elevation: 12, turbidity: 5, rayleigh: 2, fog: "#d8bc9c", light: "#ffd2a0", sun: 2.3, ambient: 0.62, exposure: 0.5, clouds: 0.45, night: 0 },
  { at: 0.88, elevation: 0.6, turbidity: 9, rayleigh: 3.4, fog: "#8e6a72", light: "#ff9a62", sun: 1.3, ambient: 0.42, exposure: 0.6, clouds: 0.4, night: 0.3 },
  { at: 1, elevation: -2.2, turbidity: 3, rayleigh: 3.2, fog: "#1b2a4a", light: "#a9bbff", sun: 0.8, ambient: 0.5, exposure: 1.1, clouds: 0.12, night: 1 },
];

const SUN_AZIMUTH = Math.PI - 0.45;

export type SkyRig = Readonly<{
  update: (progress: number, camera: Vector3, time: number) => void;
  /** Light direction (sun, or moon at night), for the water's highlights. */
  lightDirection: Vector3;
  lightColor: Color;
  /** 0 by day, 1 at full night; read after update(). */
  state: { night: number };
  /** Tint for the water: the fog colour near the horizon. */
  horizon: Color;
  /** Where the shadow-casting light should centre its shadow box. */
  sunLight: DirectionalLight;
  dispose: () => void;
}>;

export function buildSky(
  scene: Scene,
  renderer: WebGLRenderer,
  options: Readonly<{ compact: boolean; shadows: boolean }>,
): SkyRig {
  const sky = new Sky();
  sky.scale.setScalar(450);
  sky.frustumCulled = false;
  const uniforms = sky.material.uniforms;
  uniforms.mieCoefficient.value = 0.004;
  uniforms.mieDirectionalG.value = 0.82;
  uniforms.cloudScale.value = 0.00018;
  uniforms.cloudSpeed.value = 0.00012;
  uniforms.cloudDensity.value = 0.45;

  // Stars and the moon fade in for the last stretch.
  const starCount = 900;
  const starPositions = new Float32Array(starCount * 3);
  const random = createRandom(77);
  for (let i = 0; i < starCount; i++) {
    const theta = random() * Math.PI * 2;
    const phi = Math.acos(0.08 + random() * 0.92);
    starPositions.set(
      [Math.sin(phi) * Math.cos(theta) * 200, Math.cos(phi) * 200, Math.sin(phi) * Math.sin(theta) * 200],
      i * 3,
    );
  }
  const starGeometry = new BufferGeometry();
  starGeometry.setAttribute("position", new BufferAttribute(starPositions, 3));
  const starMaterial = new PointsMaterial({ color: "#ffffff", size: 1.5, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false });
  const stars = new Points(starGeometry, starMaterial);
  const moon = new Mesh(new SphereGeometry(3.2, 20, 14), new MeshBasicMaterial({ color: "#e9eeff", fog: false, transparent: true }));

  // The physical sky goes black once the sun is down; a blue gradient over
  // it gives the night a real moonlit colour.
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
        "uniform float opacity; varying float vHeight; void main() { float t = smoothstep(-0.02, 0.6, vHeight); vec3 c = mix(vec3(0.11, 0.17, 0.32), vec3(0.015, 0.03, 0.08), t); gl_FragColor = vec4(c, opacity); }",
    }),
  );
  nightDome.renderOrder = -1;
  nightDome.frustumCulled = false;

  const hemi = new HemisphereLight("#cfe3ff", "#4d5a35", 0.7);
  const sunLight = new DirectionalLight("#ffffff", 2.5);
  if (options.shadows) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    const box = sunLight.shadow.camera;
    box.left = -42;
    box.right = 42;
    box.top = 42;
    box.bottom = -42;
    box.near = 1;
    box.far = 260;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.04;
  }
  scene.fog = new Fog("#ffffff", 45, 230);
  scene.add(sky, nightDome, stars, moon, hemi, sunLight, sunLight.target);

  // Image-based lighting from the same sky, so materials pick up its colour.
  // Rebuilt only when the sky has moved on noticeably.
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
    const color = (select: (key: SkyKey) => string, out: Color) => out.copy(a.set(select(lower))).lerp(b.set(select(upper)), t);
    return { mix, color };
  }

  const state = { night: 0 };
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

      sunDirection.setFromSphericalCoords(1, MathUtils.degToRad(90 - elevation), SUN_AZIMUTH);
      uniforms.sunPosition.value.copy(sunDirection);
      uniforms.showSunDisc.value = elevation > -0.5 ? 1 : 0;
      uniforms.turbidity.value = mix((k) => k.turbidity);
      uniforms.rayleigh.value = mix((k) => k.rayleigh);
      uniforms.cloudCoverage.value = mix((k) => k.clouds);
      uniforms.time.value = time;
      renderer.toneMappingExposure = mix((k) => k.exposure);

      const fog = scene.fog as Fog;
      color((k) => k.fog, fog.color);
      horizon.copy(fog.color);
      color((k) => k.light, lightColor);

      // The sun lights the day; once it sets the moon takes over.
      lightDirection.copy(night > 0.6 ? moonDirection : sunDirection);
      if (lightDirection.y < 0.05) lightDirection.y = 0.05;
      lightDirection.normalize();
      sunLight.color.copy(lightColor);
      sunLight.intensity = mix((k) => k.sun);
      sunLight.target.position.set(camera.x, 0, camera.z - 18);
      sunLight.position.copy(sunLight.target.position).addScaledVector(lightDirection, 120);
      hemi.intensity = mix((k) => k.ambient);
      hemi.color.copy(lightColor).lerp(fog.color, 0.5);
      scene.environmentIntensity = 0.2 + (1 - night) * 0.25;

      sky.position.copy(camera);
      nightDome.position.copy(camera);
      nightUniforms.opacity.value = MathUtils.smoothstep(night, 0.15, 0.85) * 0.92;
      stars.position.copy(camera);
      starMaterial.opacity = night;
      stars.visible = night > 0.02;
      moon.position.copy(camera).addScaledVector(moonDirection, 190);
      moon.material.opacity = MathUtils.smoothstep(night, 0.3, 0.8);
      moon.visible = night > 0.3;

      refreshEnvironment(p);
    },
    dispose() {
      envTarget?.dispose();
      pmrem.dispose();
      envSky.geometry.dispose();
      envSky.material.dispose();
    },
  };
}
