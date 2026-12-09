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
  const lattice = new Map<number, Float32Array>();
  const octaves = [
    [4, 0.45],
    [8, 0.28],
    [16, 0.16],
    [32, 0.09],
    [64, 0.04],
  ] as const;
  for (const [cells] of octaves) {
    lattice.set(
      cells,
      Float32Array.from({ length: cells * cells }, () => random() * 2 - 1),
    );
  }

  const tileNoise = (u: number, v: number, cells: number) => {
    const grid = lattice.get(cells) as Float32Array;
    const gx = u * cells;
    const gy = v * cells;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)];
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return top + (bottom - top) * sy;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      let h = 0;
      for (const [kx, ky, amp, phase] of waves) {
        h += Math.sin(tau * (kx * u + ky * v) + phase) * amp * 0.45;
      }
      for (const [cells, amp] of octaves) h += tileNoise(u, v, cells) * amp;
      height[y * size + x] = h;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D canvas unavailable");
  const image = context.createImageData(size, size);
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  const normal = new Vector3();
  const strength = size >= 512 ? 3.0 : 2.3;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      normal.set((at(x - 1, y) - at(x + 1, y)) * strength, (at(x, y - 1) - at(x, y + 1)) * strength, 1).normalize();
      const i = (y * size + x) * 4;
      image.data[i] = (normal.x * 0.5 + 0.5) * 255;
      image.data[i + 1] = (normal.y * 0.5 + 0.5) * 255;
      image.data[i + 2] = (normal.z * 0.5 + 0.5) * 255;
      image.data[i + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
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
export function buildRiver(length: number, compact: boolean): River {
  const geometry = new PlaneGeometry(90, length + 200);
  const normalTexture = waterNormals(compact ? 256 : 512);

  const water = new Water(geometry, {
    textureWidth: compact ? 256 : 512,
    textureHeight: compact ? 256 : 512,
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
					float wakeFoam = clamp( armCrest * 0.55 + sternTurbulence * 0.65 + bowFoam, 0.0, 1.0 ) * ( 0.65 + 0.35 * clamp( noise.x + noise.y, 0.0, 1.0 ) );
					surfaceNormal = normalize( surfaceNormal );`,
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
