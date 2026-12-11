import {
  CanvasTexture,
  Color,
  PlaneGeometry,
  RepeatWrapping,
  type Texture,
  Vector2,
  Vector3,
} from "three";
import { Water } from "three/examples/jsm/objects/Water.js";
import { createRandom, riverX, WATER_LEVEL } from "./journey-world";

/**
 * A tileable multi-octave normal map for river ripples, drawn procedurally
 * from wrapped directional swells and fine capillary noise.
 */
function waterNormals(size: number) {
  const height = new Float32Array(size * size);
  const tau = Math.PI * 2;
  const waves = [
    [1, 2, 0.48, 0.3],
    [3, -1, 0.34, 1.7],
    [-2, 5, 0.24, 4.1],
    [6, 3, 0.16, 2.2],
    [-7, -9, 0.1, 0.9],
    [11, -4, 0.08, 5.3],
    [-13, 8, 0.05, 2.7],
  ] as const;

  const random = createRandom(913);
  const octaves = [
    [4, 0.45],
    [8, 0.28],
    [16, 0.16],
    [32, 0.09],
    [64, 0.04],
  ] as const;
  const grids = octaves.map(([cells]) =>
    Float32Array.from({ length: cells * cells }, () => random() * 2 - 1),
  );

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0;
      for (let w = 0; w < waves.length; w++) {
        const [kx, ky, amp, phase] = waves[w];
        h += Math.sin(tau * (kx * u + ky * v) + phase) * amp * 0.45;
      }
      height[row + x] = h;
    }
  }

  const x0Arr = new Uint16Array(size);
  const x1Arr = new Uint16Array(size);
  const sxArr = new Float32Array(size);
  for (let o = 0; o < octaves.length; o++) {
    const [cells, amp] = octaves[o];
    const grid = grids[o];
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * cells;
      const x0 = Math.floor(gx);
      const fx = gx - x0;
      x0Arr[x] = x0 % cells;
      x1Arr[x] = (x0 + 1) % cells;
      sxArr[x] = fx * fx * (3 - 2 * fx);
    }
    for (let y = 0; y < size; y++) {
      const gy = (y / size) * cells;
      const y0 = Math.floor(gy);
      const fy = gy - y0;
      const sy = fy * fy * (3 - 2 * fy);
      const row0 = (y0 % cells) * cells;
      const row1 = ((y0 + 1) % cells) * cells;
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
        height[rowOut + x] += (top + (bottom - top) * sy) * amp;
      }
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D canvas unavailable");
  const image = context.createImageData(size, size);
  const data = image.data;
  const isPow2 = (size & (size - 1)) === 0;
  const mask = size - 1;
  const strength = size >= 256 ? 2.5 : 2.1;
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
      const i = (row + x) * 4;
      data[i] = (dx * invLen * 0.5 + 0.5) * 255;
      data[i + 1] = (dy * invLen * 0.5 + 0.5) * 255;
      data[i + 2] = (invLen * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 2;
  return texture;
}

export type River = Readonly<{
  mesh: Water;
  update: (
    time: number,
    sunDirection: Vector3,
    sunColor: Color,
    tint: Color,
    boatPos: Vector3,
    boatDir: Vector2,
    boatSpeed: number,
    night: number,
  ) => void;
  dispose: () => void;
}>;

/**
 * One reflective, shadow-receiving river plane with river-scale downstream ripples,
 * shallow-bank water coloration, shoreline meniscus foam, and dynamic Kelvin boat wake.
 */
export function buildRiver(
  length: number,
  compact: boolean,
  onMirrorPass: (mirroring: boolean) => void,
): River {
  const geometry = new PlaneGeometry(90, length + 200);
  const normalTexture = waterNormals(compact ? 128 : 256);

  const water = new Water(geometry, {
    textureWidth: compact ? 192 : 256,
    textureHeight: compact ? 192 : 256,
    waterNormals: normalTexture,
    sunDirection: new Vector3(0, 1, 0),
    sunColor: 0xffffff,
    waterColor: 0x1a4752,
    distortionScale: 1.5,
    fog: true,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.set(riverX(-length / 2), WATER_LEVEL, -length / 2);
  water.receiveShadow = true;

  // World matrices were just updated at the start of renderer.render(), so skip
  // a redundant full-scene matrix traversal during the planar mirror pass.
  const baseOnBeforeRender = water.onBeforeRender;
  // Phones refresh the reflection every other frame. Skipped frames stay aligned
  // because the mirror's texture matrix is only updated along with its texture.
  const mirrorInterval = compact ? 2 : 1;
  let mirrorFrame = 0;
  water.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    if (mirrorFrame++ % mirrorInterval !== 0) return;
    const prevAutoUpdate = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false;
    onMirrorPass(true);
    try {
      baseOnBeforeRender.call(this, renderer, scene, camera, geometry, material, group);
    } finally {
      onMirrorPass(false);
      scene.matrixWorldAutoUpdate = prevAutoUpdate;
    }
  };

  const uniforms = water.material.uniforms;
  uniforms.size.value = 4.2;
  uniforms.uBoatPos = { value: new Vector3(0, 0, 10) };
  uniforms.uBoatDir = { value: new Vector2(0, -1) };
  uniforms.uBoatSpeed = { value: 0 };
  uniforms.uShallowColor = { value: new Color("#3a6354") };
  uniforms.uNight = { value: 0 };

  let fragment = water.material.fragmentShader;
  fragment = fragment
    .replace(
      "uniform vec3 waterColor;",
      `uniform vec3 waterColor;
uniform vec3 uBoatPos;
uniform vec2 uBoatDir;
uniform float uBoatSpeed;
uniform vec3 uShallowColor;
uniform float uNight;`,
    )
    .replace(
      /vec4 getNoise\( vec2 uv \) \{[\s\S]*?return noise \* 0\.5 - 1\.0;\s*\}/,
      `vec4 getNoise( vec2 uv ) {
					vec2 uv0 = ( uv / 28.0 ) + vec2( time * 0.014, -time * 0.042 );
					vec2 uv1 = ( uv / 19.0 ) + vec2( -time * 0.019, -time * 0.036 );
					vec2 uv2 = ( uv / 7.5 ) + vec2( time * 0.025, -time * 0.055 );
					vec2 uv3 = ( uv / 4.2 ) + vec2( -time * 0.021, -time * 0.048 );
					vec4 noise = texture2D( normalSampler, uv0 ) +
						texture2D( normalSampler, uv1 ) +
						texture2D( normalSampler, uv2 ) +
						texture2D( normalSampler, uv3 );
					return noise * 0.5 - 1.0;
				}`,
    )
    .replace(
      /void sunLight\([\s\S]*?\}\s*\n/,
      `void sunLight( const vec3 surfaceNormal, const vec3 eyeDirection, float shiny, float spec, float diffuse, inout vec3 diffuseColor, inout vec3 specularColor ) {
					vec3 reflection = normalize( reflect( -sunDirection, surfaceNormal ) );
					float direction = max( 0.0001, dot( eyeDirection, reflection ) );
					specularColor += ( pow( direction, shiny * 1.8 ) * 0.85 + pow( direction, shiny * 0.25 ) * 0.16 ) * sunColor * spec;
					diffuseColor += max( dot( sunDirection, surfaceNormal ), 0.0 ) * sunColor * diffuse;
				}
`,
    )
    .replace(
      "vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );",
      `vec3 surfaceNormal = normalize( noise.xzy * vec3( 1.5, 1.0, 1.5 ) );
					float riverC = sin( worldPosition.z * 0.045 ) * 7.0 + sin( worldPosition.z * 0.013 + 1.3 ) * 4.0;
					float shoreDist = abs( worldPosition.x - riverC );
					float shallow = smoothstep( 5.4, 9.2, shoreDist );
					float shoreEdge = 1.0 - abs( shoreDist - 8.15 ) / 0.85;
					float shoreFoam = clamp( shoreEdge, 0.0, 1.0 ) * smoothstep( 0.25, 0.82, sin( worldPosition.z * 1.4 + time * 1.8 + noise.x * 2.5 ) * 0.5 + 0.5 ) * 0.34;

					vec2 rel = worldPosition.xz - uBoatPos.xz;
					float wakeFoam = 0.0;
					if ( abs( rel.x ) < 16.0 && abs( rel.y ) < 30.0 ) {
						vec2 fwd = normalize( uBoatDir );
						vec2 right = vec2( -fwd.y, fwd.x );
						float along = -dot( rel, fwd );
						float across = dot( rel, right );
						float wakeStrength = clamp( 0.14 + uBoatSpeed * 0.72, 0.14, 1.0 );
						float inWakeZ = smoothstep( -3.1, -1.6, along ) * ( 1.0 - smoothstep( 12.0, 26.0, along ) );
						float armHalfWidth = 0.65 + max( 0.0, along + 2.5 ) * 0.32;
						float armDist = abs( across ) - armHalfWidth;
						float armWave = exp( -armDist * armDist * 2.4 ) * sin( armDist * 7.5 - time * 5.2 ) * inWakeZ * wakeStrength;
						float armCrest = exp( -armDist * armDist * 3.8 ) * inWakeZ * wakeStrength;
						float signAcross = across >= 0.0 ? 1.0 : -1.0;
						surfaceNormal.xz += right * ( signAcross * armWave * 0.36 );
						float ds = along - 3.35;
						float db = along + 3.15;
						float sternTurbulence = exp( -( ds * ds ) * 0.9 ) * exp( -across * across * 1.6 ) * wakeStrength;
						float bowFoam = exp( -( db * db ) * 3.2 ) * exp( -across * across * 3.5 ) * wakeStrength * 0.8;
						wakeFoam = clamp( armCrest * 0.55 + sternTurbulence * 0.65 + bowFoam, 0.0, 1.0 ) * ( 0.65 + 0.35 * clamp( noise.x + noise.y, 0.0, 1.0 ) );
						surfaceNormal = normalize( surfaceNormal );
					}`,
    )
    .replace(
      "vec3 scatter = max( 0.0, dot( surfaceNormal, eyeDirection ) ) * waterColor;",
      "vec3 scatter = max( 0.0, dot( surfaceNormal, eyeDirection ) ) * mix( waterColor, uShallowColor, shallow );",
    )
    .replace(
      "vec3 outgoingLight = albedo;",
      `vec3 foamTint = vec3( 0.88, 0.92, 0.94 ) * mix( 1.0, 0.28, uNight ) * ( 0.45 + 0.55 * sunColor );
					vec3 outgoingLight = mix( albedo, foamTint, clamp( wakeFoam + shoreFoam, 0.0, 0.85 ) );`,
    );

  water.material.fragmentShader = fragment;
  water.material.needsUpdate = true;

  const deepWater = new Color("#163d44");
  const shallowWater = new Color("#3a6354");

  return {
    mesh: water,
    update(time, sunDirection, sunColor, tint, boatPos, boatDir, boatSpeed, night) {
      uniforms.time.value = time * 0.55;
      uniforms.sunDirection.value.copy(sunDirection);
      uniforms.sunColor.value.copy(sunColor);
      (uniforms.waterColor.value as Color).copy(deepWater).lerp(tint, 0.22);
      (uniforms.uShallowColor.value as Color).copy(shallowWater).lerp(tint, 0.28);
      (uniforms.uBoatPos.value as Vector3).copy(boatPos);
      (uniforms.uBoatDir.value as Vector2).copy(boatDir);
      uniforms.uBoatSpeed.value = boatSpeed;
      uniforms.uNight.value = night;
    },
    dispose() {
      geometry.dispose();
      normalTexture.dispose();
      const mirrorTex = uniforms.mirrorSampler?.value as Texture | undefined;
      mirrorTex?.dispose();
      water.material.dispose();
    },
  };
}
