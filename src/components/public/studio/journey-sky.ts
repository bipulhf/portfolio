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
  { at: 0, elevation: 7, turbidity: 4.5, rayleigh: 2.1, fog: "#b8a89a", fogDensity: 0.0046, groundColor: "#4b4336", light: "#ffd0a4", sun: 1.45, ambient: 0.5, exposure: 0.42, clouds: 0.36, night: 0 },
  { at: 0.22, elevation: 26, turbidity: 2.6, rayleigh: 1.3, fog: "#a8c4d6", fogDensity: 0.0036, groundColor: "#425330", light: "#fff0db", sun: 1.85, ambient: 0.56, exposure: 0.4, clouds: 0.42, night: 0 },
  { at: 0.55, elevation: 50, turbidity: 2.0, rayleigh: 1.05, fog: "#a9c5d8", fogDensity: 0.0034, groundColor: "#485b32", light: "#f8f6f0", sun: 2.0, ambient: 0.6, exposure: 0.38, clouds: 0.38, night: 0 },
  { at: 0.76, elevation: 15, turbidity: 3.8, rayleigh: 1.8, fog: "#c0aa92", fogDensity: 0.004, groundColor: "#4d4732", light: "#ffd09b", sun: 1.7, ambient: 0.52, exposure: 0.41, clouds: 0.45, night: 0 },
  { at: 0.88, elevation: 2.5, turbidity: 6.5, rayleigh: 2.9, fog: "#7e5e68", fogDensity: 0.0052, groundColor: "#352a30", light: "#ff9b64", sun: 1.15, ambient: 0.42, exposure: 0.52, clouds: 0.4, night: 0.3 },
  { at: 1, elevation: -2.5, turbidity: 3.0, rayleigh: 3.2, fog: "#192644", fogDensity: 0.0052, groundColor: "#141d33", light: "#b2c3ff", sun: 0.88, ambient: 0.5, exposure: 1.04, clouds: 0.14, night: 1 },
];

const SUN_AZIMUTH = Math.PI - 0.78;

export type SkyRig = Readonly<{
  /**
   * `settled` gates the image-based-lighting rebuild (a PMREM pass that stalls a
   * frame), so it only runs once the boat has stopped instead of mid-sail.
   */
  update: (progress: number, camera: Vector3, time: number, settled: boolean) => void;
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
  sky.scale.setScalar(420);
  sky.frustumCulled = false;
  // Render the sky dome after opaque world geometry so Early-Z skips occluded sky & cloud fragments.
  sky.renderOrder = 100;
  if (options.compact) {
    // The finest cloud octave is lost at phone size.
    sky.material.fragmentShader = sky.material.fragmentShader.replace("i < 4", "i < 3");
  }
  const uniforms = sky.material.uniforms;
  uniforms.mieCoefficient.value = 0.0022;
  uniforms.mieDirectionalG.value = 0.72;
  uniforms.cloudScale.value = 0.00018;
  uniforms.cloudSpeed.value = 0.00012;
  uniforms.cloudDensity.value = 0.46;
  uniforms.cloudElevation.value = 0.55;

  // Multi-temperature twinkling star dome
  const starCount = options.compact ? 450 : 750;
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
      [Math.sin(phi) * Math.cos(theta) * 210, Math.cos(phi) * 210, Math.sin(phi) * Math.sin(theta) * 210],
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
    new SphereGeometry(220, 20, 10),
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
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.radius = 1.5;
    const box = sunLight.shadow.camera;
    box.left = -30;
    box.right = 30;
    box.top = 30;
    box.bottom = -30;
    box.near = 20;
    box.far = 190;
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
  const envStep = 0.16;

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
    const next = pmrem.fromScene(envScene, 0.04, 0.1, 200, { size: 64 });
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

  // Thicker haze hides the shorter draw distance on phones.
  const hazeScale = options.compact ? 1.8 : 1;
  const state = { night: 0, elevation: 7 };
  return {
    state,
    lightDirection,
    lightColor,
    horizon,
    sunLight,
    update(progress, camera, time, settled) {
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
      fog.density = mix((k) => k.fogDensity) * hazeScale;
      horizon.copy(fog.color);
      color((k) => k.light, lightColor);

      // Visual light direction for water highlights vs clamped minimum angle for shadow stability
      lightDirection.copy(night > 0.6 ? moonDirection : sunDirection);
      if (lightDirection.y < 0.05) lightDirection.y = 0.05;
      lightDirection.normalize();

      shadowLightDir.copy(lightDirection);
      if (shadowLightDir.y < 0.28) shadowLightDir.y = 0.28;
      shadowLightDir.normalize();

      sunLight.color.copy(lightColor);
      sunLight.intensity = mix((k) => k.sun);
      const targetZ = camera.z - 16;
      sunLight.target.position.set(riverX(targetZ), 0, targetZ);
      sunLight.position.copy(sunLight.target.position).addScaledVector(shadowLightDir, 110);

      hemi.intensity = mix((k) => k.ambient);
      hemi.color.copy(lightColor).lerp(fog.color, 0.5);
      color((k) => k.groundColor, hemi.groundColor);
      if (options.compact) {
        // Stands in for the image-based lighting phones skip, which is mostly bright
        // daytime sky reaching every side of an object.
        hemi.intensity *= MathUtils.lerp(5.5, 1.9, night);
        hemi.groundColor.lerp(hemi.color, 0.4 * (1 - night));
      }
      scene.environmentIntensity = 0.2 + (1 - night) * 0.2;

      sky.position.copy(camera);
      nightDome.position.copy(camera);
      nightDome.visible = night > 0.15;
      nightUniforms.opacity.value = MathUtils.smoothstep(night, 0.15, 0.85) * 0.92;

      stars.position.copy(camera);
      starUniforms.uTime.value = time;
      starUniforms.uOpacity.value = night;
      stars.visible = night > 0.02;

      const moonAlpha = MathUtils.smoothstep(night, 0.28, 0.82);
      moon.position.copy(camera).addScaledVector(moonDirection, 200);
      moon.lookAt(camera);
      moonMat.opacity = moonAlpha;
      moon.visible = night > 0.28;

      moonHalo.position.copy(moon.position);
      moonHaloMat.opacity = moonAlpha * 0.42;
      moonHalo.visible = night > 0.28;

      if (!options.compact && (settled || envAt < 0)) refreshEnvironment(p);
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
