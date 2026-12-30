/**
 * THE SKY, WORKED OUT AND NOT PHOTOGRAPHED: Galaxy Defenders: Motherlands' own
 * (`proceduralSky.ts`), its colours and its shader, brought over because Joshua
 * likes it better than the pictures. Every pixel is worked out from the way it
 * looks: the blend up from the horizon, the sun and its glow, the moon, the
 * stars, clouds that drift. Nothing is downloaded.
 *
 * What is different here is who moves it. There a slider sets the hour and a
 * storm is on or off; here the sun is the real one over Kauaʻi, and the clouds
 * and the gloom come from the weather. Its northern lights, alien bands and
 * lightning stayed behind.
 *
 * It is only the sky. What lights the ground is `engine/sky/skyLook.ts`, as before.
 */
import * as THREE from 'three';
import { FROM_FLAT_SKY_GLSL } from '../../engine/sky/flatSky';
import { FLAT_SKY_VERTEX } from '../../engine/sky/SkyMirror';
import { sunVector, type OwnDome } from '../../engine/sky/SkyView';
import type { SunPosition } from '../../engine/world/weather/solar';
import type { WeatherNow } from '../../engine/world/weather/weather';

/** One stop on the way from night to day, by the sun's height: its direction's y, 1 straight up. */
interface Stop {
  readonly sunY: number;
  readonly zenith: number;
  readonly horizon: number;
  /** Round the sun, and along the horizon on its side. */
  readonly glow: number;
  readonly glowAmount: number;
  readonly sun: number;
  readonly fog: number;
  readonly cloudLit: number;
  readonly cloudShade: number;
  readonly stars: number;
}

/** Colours as a paint program shows them. Between stops everything is blended by the sun's height. */
const STOPS: readonly Stop[] = [
  { sunY: -0.3, zenith: 0x050a20, horizon: 0x16224a, glow: 0x000000, glowAmount: 0, sun: 0xffffff, fog: 0x121a33, cloudLit: 0x3a4466, cloudShade: 0x151b30, stars: 1 },
  { sunY: -0.08, zenith: 0x1c2260, horizon: 0x7a4a86, glow: 0xc06a8a, glowAmount: 0.5, sun: 0xff8a5a, fog: 0x3a3060, cloudLit: 0x8a6a9a, cloudShade: 0x2a2440, stars: 0.45 },
  { sunY: 0.04, zenith: 0x4a4aa5, horizon: 0xff8a4c, glow: 0xff6a3a, glowAmount: 1, sun: 0xffa060, fog: 0xd9927a, cloudLit: 0xff9a6a, cloudShade: 0x6a4a7a, stars: 0 },
  { sunY: 0.2, zenith: 0x2f5fb8, horizon: 0xf3c99a, glow: 0xffb070, glowAmount: 0.6, sun: 0xffe0b0, fog: 0xd8c8b4, cloudLit: 0xffe2c2, cloudShade: 0xa8a4c0, stars: 0 },
  { sunY: 0.45, zenith: 0x1e63c8, horizon: 0xa8d6ee, glow: 0xfff4d6, glowAmount: 0.25, sun: 0xfff8e8, fog: 0xbcc6cc, cloudLit: 0xffffff, cloudShade: 0xb8c4d6, stars: 0 },
];

/** A downpour's colours, blended in by how much of one there is. */
const STORM = { zenith: 0x4a5568, horizon: 0x7d8796, fog: 0x6b7686, cloudLit: 0x9aa4b4, cloudShade: 0x3a4250 } as const;
/** How much of a storm a sky closed over with dry cloud is. */
const OVERCAST = 0.45;
/** The rim is the haze's colour with this much of the horizon's in it, */
const RIM_OF_HORIZON = 0.5;
/** and reaches this high, in the direction's y: no higher, or it lies as a dark band under a sunset's glow. */
const RIM_HIGH = 0.012;

/** Clouds from edge to edge. */
const SHUT = 1.45;

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (t: number): number => t * t * (3 - 2 * t);

/**
 * How much of the sky the clouds are given for a reported cover. A clear day
 * keeps a few soft ones, a third covered is what they were drawn to look best
 * at, and a sky reported shut has no blue left in it, which takes more than 1.
 */
export function cloudsFor(cover: number): number {
  const c = clamp01(cover);
  return c < 0.3 ? 0.2 + (c / 0.3) * 0.15 : 0.35 + ((c - 0.3) / 0.7) * (SHUT - 0.35);
}

/** 0 fair, 1 a downpour. Cloud alone never gets past `OVERCAST`. */
export function stormOf(now: WeatherNow): number {
  const cover = clamp01((now.cloud - 0.5) / 0.4) * OVERCAST;
  return 1 - (1 - cover) * Math.exp(-Math.max(0, now.rainMmHr) / 4);
}

const col = (): { value: THREE.Color } => ({ value: new THREE.Color() });
const num = (): { value: number } => ({ value: 0 });
const vec = (): { value: THREE.Vector3 } => ({ value: new THREE.Vector3() });

const VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
  // The box's corners are directions: the camera turns it and never moves it.
  vDirection = position;
  vec4 at = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = at.xyww;
}`;

const FRAGMENT = /* glsl */ `
#include <common>
uniform vec3 uZenith, uHorizon, uRim, uGlow, uSun, uSunDir, uMoonDir, uCloudLit, uCloudShade;
uniform float uGlowAmount, uStars, uMoon, uCloud, uStorm, uTime, uWhole;
#ifdef FLAT
// The same sky laid out flat, for water to mirror (engine/sky/flatSky.ts).
varying vec2 vUv;
${FROM_FLAT_SKY_GLSL}
#else
varying vec3 vDirection;
#endif

float h3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float h2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float n2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.02 + 13.1; a *= 0.5; } return s / 0.9375; }

void main() {
  #ifdef FLAT
  vec3 d = fromFlatSky(vUv);
  #else
  vec3 d = normalize(vDirection);
  #endif
  float y = d.y;
  vec3 col = mix(uHorizon, uZenith, pow(clamp(y, 0.0, 1.0), 0.55));
  // The sun's glow, round it and along the horizon on its side.
  float toSun = dot(d, uSunDir);
  float near = max(toSun, 0.0);
  col += uGlow * (pow(near, 5.0) * 0.5 + pow(near, 40.0) * 0.6) * uGlowAmount;
  vec2 flatD = normalize(d.xz + 1e-5), flatSun = normalize(uSunDir.xz + 1e-5);
  col += uGlow * pow(max(dot(flatD, flatSun), 0.0), 3.0) * exp(-max(y, 0.0) * 6.0) * smoothstep(-0.15, 0.0, y) * uGlowAmount * 0.55;
  col *= 1.0 - 0.25 * uStorm;
  // Stars: about one cell of the sky in forty holds one, each with its own brightness. A dot of the flat sky is wider than a
  // star, so there they would come and go as it is painted; rippled water wouldn't show them anyway.
  #ifndef FLAT
  if (uStars * uWhole > 0.01 && y > 0.0) {
    vec3 p = d * 260.0;
    vec3 cell = floor(p);
    float r = h3(cell);
    if (r > 0.975) {
      vec3 at = vec3(h3(cell + 1.7), h3(cell + 5.3), h3(cell + 9.1)) * 0.6 + 0.2;
      float dist = length(fract(p) - at);
      float twinkle = 0.65 + 0.35 * sin(uTime * (1.3 + r * 3.0) + r * 80.0);
      col += vec3(0.85, 0.9, 1.0) * smoothstep(0.3, 0.0, dist) * (0.6 + 1.2 * (r - 0.975) / 0.025) * twinkle * uStars * smoothstep(0.0, 0.2, y);
    }
  }
  #endif
  // The moon: a pale disc with darker seas, and a soft glow round it.
  if (uMoon * uWhole > 0.01) {
    float m = dot(d, uMoonDir);
    float disc = smoothstep(0.99955, 0.99968, m);
    vec3 side = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)) + 1e-5);
    vec3 upOn = cross(side, uMoonDir);
    vec2 onMoon = vec2(dot(d, side), dot(d, upOn)) * 2200.0;
    vec3 face = vec3(0.86, 0.88, 0.94) * (0.72 + 0.28 * n2(onMoon * 0.08 + 3.0));
    col = mix(col, face, disc * uMoon);
    col += vec3(0.45, 0.55, 0.85) * pow(max(m, 0.0), 600.0) * 0.22 * uMoon;
  }
  float disc = smoothstep(0.99962, 0.99978, toSun);
  col = mix(col, uSun * 1.6, disc * smoothstep(-0.03, 0.02, uSunDir.y) * (1.0 - 0.85 * uStorm) * uWhole);
  // Clouds: noise laid on a ceiling overhead, drifting, lit toward the sun and darker in the thick of them.
  if (uCloud > 0.01 && y > 0.0) {
    vec2 uv = d.xz / (y + 0.12) * 0.9 + uTime * vec2(0.006, 0.002);
    float n = fbm(uv * 1.2);
    float edge = mix(0.66, 0.18, uCloud);
    float c = smoothstep(edge, edge + 0.22, n) * smoothstep(0.0, 0.1, y);
    float lit = clamp(0.5 + 0.5 * pow(near, 2.0) - (n - edge) * 0.9, 0.0, 1.0);
    col = mix(col, mix(uCloudShade, uCloudLit, lit), c * 0.92);
  }
  // The rim, and all that is under it, is what the haze fades to.
  col = mix(uRim, col, smoothstep(0.0, ${RIM_HIGH.toFixed(3)}, y));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export class DrawnSky implements OwnDome {
  readonly mesh: THREE.Mesh;
  /** What the fog fades to. */
  readonly rim: THREE.Color;

  readonly uniforms = {
    uZenith: col(), uHorizon: col(), uRim: col(), uGlow: col(), uSun: col(), uCloudLit: col(), uCloudShade: col(),
    uSunDir: vec(), uMoonDir: vec(),
    uGlowAmount: num(), uStars: num(), uMoon: num(), uCloud: num(), uStorm: num(), uTime: num(),
    /** 1: all of it. 0: without the sun's disc, the moon and the stars, for a small picture of it that couldn't hold them (`shineSky.ts`). */
    uWhole: { value: 1 },
  };
  private readonly material: THREE.ShaderMaterial;
  /** The same sky painted flat (`engine/sky/SkyMirror.ts`): one shader and one set of numbers, so what water mirrors is what stands overhead. */
  readonly flat: THREE.ShaderMaterial;
  private readonly fog = new THREE.Color();
  private readonly a = new THREE.Color();
  private readonly b = new THREE.Color();

  constructor() {
    this.rim = this.uniforms.uRim.value;
    this.material = new THREE.ShaderMaterial({
      name: 'drawn-sky', uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
    });
    this.flat = new THREE.ShaderMaterial({
      name: 'drawn-sky-flat', uniforms: this.uniforms, vertexShader: FLAT_SKY_VERTEX, fragmentShader: FRAGMENT, defines: { FLAT: '' },
      depthTest: false, depthWrite: false, fog: false, toneMapped: false,
    });
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.material);
    this.mesh.name = 'drawn-sky';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1e9;
    this.mesh.matrixAutoUpdate = false;
    // It is behind everything, so the near picture (`scene/TwoPass.ts`) must not draw it over the far one.
    this.mesh.layers.disable(0);
  }

  /** The sky for where the sun is and what the weather is doing. `dt` moves the clouds. */
  update(sun: SunPosition, now: WeatherNow, dt: number): void {
    const u = this.uniforms;
    const at = sunVector(sun.azimuth, sun.elevation, u.uSunDir.value);
    // The moon is about opposite, and a little off so it isn't straight overhead at midnight.
    u.uMoonDir.value.set(-at.x + 0.25, -at.y + 0.15, -at.z - 0.2).normalize();

    let i = 0;
    while (i < STOPS.length - 2 && at.y > STOPS[i + 1].sunY) i += 1;
    const from = STOPS[i], to = STOPS[i + 1];
    const t = smooth(clamp01((at.y - from.sunY) / (to.sunY - from.sunY)));
    const night = 1 - smooth(clamp01((at.y + 0.1) / 0.22));
    const storm = stormOf(now);
    const { a, b } = this;
    const mix = (out: THREE.Color, p: number, q: number): THREE.Color => out.copy(a.set(p)).lerp(b.set(q), t);
    // A storm at night is dark, not gray.
    const gloom = (out: THREE.Color, dark: number, k: number): THREE.Color => out.lerp(a.set(dark).multiplyScalar(1 - 0.75 * night), k * storm);

    gloom(mix(u.uZenith.value, from.zenith, to.zenith), STORM.zenith, 0.75);
    gloom(mix(u.uHorizon.value, from.horizon, to.horizon), STORM.horizon, 0.75);
    gloom(mix(this.fog, from.fog, to.fog), STORM.fog, 0.6);
    gloom(mix(u.uCloudLit.value, from.cloudLit, to.cloudLit), STORM.cloudLit, 0.8);
    gloom(mix(u.uCloudShade.value, from.cloudShade, to.cloudShade), STORM.cloudShade, 0.8);
    mix(u.uGlow.value, from.glow, to.glow);
    mix(u.uSun.value, from.sun, to.sun);
    this.rim.copy(this.fog).lerp(u.uHorizon.value, RIM_OF_HORIZON);
    u.uGlowAmount.value = (from.glowAmount + (to.glowAmount - from.glowAmount) * t) * (1 - 0.8 * storm);
    u.uStars.value = (from.stars + (to.stars - from.stars) * t) * (1 - 0.9 * storm);
    u.uMoon.value = night * (1 - 0.85 * storm);
    u.uCloud.value = Math.max(cloudsFor(now.cloud), storm * SHUT);
    u.uStorm.value = storm;
    u.uTime.value += dt;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.flat.dispose();
  }
}
