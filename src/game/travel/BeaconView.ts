/**
 * A PHEROMONE BEACON: a weathered little stone, about as high as nine workers are long, that ants have marked with drops of
 * resin. By day the amber catches the sun, at night it glows a little by itself, and thin wisps of scent rise from it. One
 * stone in two draw calls, made here; no picture, no lamp.
 *
 * WHAT IS DRAWN IS WHAT IS CLIMBED: the stone is a few solids, and its skin is found by feeling for them from outside.
 *
 * Only the nearest one is ever there. An ant sees it from three metres, and from six there is nothing left of it.
 */
import * as THREE from 'three';
import { keepsColour } from '../scene/ownColour';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import { stableHash, valueNoise } from '../../engine/world/random';
import { nearSunLoop, SKY_SHARE } from '../ground/NearShadow';
import { SolidList } from '../ground/solidBox';
import { solidDistance, type Solid, type SolidSource } from '../ground/surface';
import { SEE_THROUGH } from '../settings';
import { normalize, tangent, v3, type Vec3 } from '../vec';
import { beaconNear } from './beacons';
import type { Beacon } from './contract';
import { HERE } from './travel';

/** cm from the eye: from the first on it thins out, at the second it is gone. */
const FADES = Object.freeze([300, 600] as const);
/** Nearer than this, cm, she may bump into it, throws a shade on her, or hides her. */
const CLOSE = 40;
const SALT = 0x5ce7;

// ---- The stone ------------------------------------------------------------------

/** Its own frame: cm, y up from the ground it stands in. It is longer below than anybody sees, for a slope. */
const lean = normalize(v3(0.14, 1, 0.07)), turned = normalize(tangent(v3(), v3(1, 0, 0.32), lean));
const STONE: readonly Solid[] = [
  { shape: 'slab', kind: 'rock', x: 0.05, y: 1.45, z: 0, hx: 0.78, hy: 2.15, hz: 0.42, up: lean, side: turned, round: 0.42 },
  { shape: 'capsule', kind: 'rock', ax: -0.55, ay: -0.3, az: 0.25, bx: -0.36, by: 2.35, bz: 0.16, ra: 1.05, rb: 0.6 },
  { shape: 'ellipsoid', kind: 'rock', x: 0.6, y: 0.1, z: -0.2, rx: 1.3, ry: 1.05, rz: 1.1, up: v3(0, 1, 0), side: v3(1, 0, 0) },
];
const CORE = v3(0, 1.4, 0);
/**
 * Which way from there a drop hangs, and how big it is, cm. Resin runs: three trails, each from a bigger drop down to smaller
 * ones and each from another height. Two alike side by side look like a pair of eyes.
 */
const DROPS: readonly (readonly [number, number, number, number])[] = [[0.34, 1.15, 0.94, 0.27], [0.42, 0.62, 0.91, 0.19], [0.37, 0.3, 0.93, 0.13], [0.44, 0.05, 0.9, 0.09], [0.42, 0.42, -0.91, 0.24], [0.52, 0.12, -0.86, 0.15], [0.47, -0.14, -0.88, 0.1], [-0.99, 0.86, -0.14, 0.2], [-1.0, 0.55, -0.05, 0.14], [-0.93, -0.02, -0.37, 0.21]];

const out = v3();
/** How far it is from the middle to the skin that way: from outside in, until something is there. */
function reach(dx: number, dy: number, dz: number): number {
  let far = 6;
  for (let i = 0; i < 40; i += 1) {
    let gap = Infinity;
    for (const s of STONE) gap = Math.min(gap, solidDistance(s, CORE.x + dx * far, CORE.y + dy * far, CORE.z + dz * far, out));
    if (gap < 1e-3) break;
    far -= gap;
  }
  return far;
}

const dropAt = ([x, y, z, r]: readonly [number, number, number, number]): Vec3 => {
  const d = normalize(v3(x, y, z)), far = reach(d.x, d.y, d.z) + r * 0.1;
  return v3(CORE.x + d.x * far, CORE.y + d.y * far, CORE.z + d.z * far);
};

const bare = (shape: THREE.BufferGeometry): THREE.BufferGeometry => {
  shape.deleteAttribute('uv');
  shape.deleteAttribute('normal');
  return mergeVertices(shape, 1e-4);
};

function stoneShape(): THREE.BufferGeometry {
  const stone = bare(new THREE.IcosahedronGeometry(1, 6)), at = stone.getAttribute('position') as THREE.BufferAttribute, d = v3();
  for (let i = 0; i < at.count; i += 1) {
    normalize(Object.assign(d, { x: at.getX(i), y: at.getY(i), z: at.getZ(i) }));
    // Weathered: pits of half a millimetre at the most, less than she feels.
    const far = reach(d.x, d.y, d.z) - 0.05 * valueNoise(d.x * 9 + d.y * 4, d.z * 9 - d.y * 5, SALT);
    at.setXYZ(i, CORE.x + d.x * far, CORE.y + d.y * far, CORE.z + d.z * far);
  }
  const drops = DROPS.map((drop) => {
    const p = dropAt(drop), r = drop[3];
    // Resin runs before it hardens.
    return bare(new THREE.SphereGeometry(1, 10, 8)).scale(r, r * 1.25, r).translate(p.x, p.y - r * 0.2, p.z);
  });
  const parts = [stone, ...drops].map((g, i) => {
    g.computeVertexNormals();
    g.setAttribute('aAmber', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(i === 0 ? 0 : 1), 1));
    return g;
  });
  const all = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return all;
}

const stoneSolids = (): Solid[] => [...STONE, ...DROPS.map((drop): Solid => {
  const p = dropAt(drop), r = drop[3];
  return { shape: 'ellipsoid', kind: 'rock', x: p.x, y: p.y - r * 0.2, z: p.z, rx: r, ry: r * 1.25, rz: r, up: v3(0, 1, 0), side: v3(1, 0, 0) };
})];

/** The same solid where the stone stands: turned round, bigger or smaller, and in the world. */
function stood(s: Solid, cos: number, sin: number, big: number, at: WorldPoint, height: number): Solid {
  const way = ({ x, y, z }: Vec3): Vec3 => v3(x * cos + z * sin, y, z * cos - x * sin);
  const put = (x: number, y: number, z: number): Vec3 => v3(at.wx + (x * cos + z * sin) * big, height + y * big, at.wz + (z * cos - x * sin) * big);
  if (s.shape === 'capsule') {
    const a = put(s.ax, s.ay, s.az), b = put(s.bx, s.by, s.bz);
    return { ...s, ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, ra: s.ra * big, rb: s.rb * big };
  }
  const p = put(s.x, s.y, s.z), turnedSo = { x: p.x, y: p.y, z: p.z, up: way(s.up), side: way(s.side) };
  return s.shape === 'slab' ? { ...s, ...turnedSo, hx: s.hx * big, hy: s.hy * big, hz: s.hz * big, round: s.round * big } : { ...s, ...turnedSo, rx: s.rx * big, ry: s.ry * big, rz: s.rz * big };
}

// ---- What it wears --------------------------------------------------------------

const NOISE = /* glsl */ `
float beaconHash( vec3 p ) { p = fract( p * vec3( 0.1031, 0.1130, 0.0973 ) ); p += dot( p, p.yzx + 33.33 ); return fract( ( p.x + p.y ) * p.z ); }
float beaconNoise( vec3 p ) {
  vec3 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( beaconHash( i ), beaconHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( beaconHash( i + vec3( 0, 1, 0 ) ), beaconHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( beaconHash( i + vec3( 0, 0, 1 ) ), beaconHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( beaconHash( i + vec3( 0, 1, 1 ) ), beaconHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}`;

function stoneSkin(uniforms: Record<'uGlow', THREE.IUniform<number>>): THREE.MeshPhongMaterial {
  const skin = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0xffffff, shininess: 90, transparent: true });
  skin.customProgramCacheKey = () => 'dominion:beacon:1';
  skin.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aAmber;\nvarying float vAmber;\nvarying vec3 vOn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAmber = aAmber;\nvOn = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vAmber;\nvarying vec3 vOn;\nuniform float uGlow;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float broad = beaconNoise( vOn * 1.7 + 3.0 ), fine = beaconNoise( vOn * 9.0 ), grain = beaconNoise( vOn * 34.0 );
// Grey basalt, soil halfway up it, and pale lichen in rounds on its upper half.
vec3 stone = mix( vec3( 0.17, 0.155, 0.14 ), vec3( 0.36, 0.335, 0.3 ), 0.45 * broad + 0.35 * fine + 0.2 * grain );
stone = mix( vec3( 0.25, 0.135, 0.075 ), stone, smoothstep( 0.1, 1.5, vOn.y + broad * 0.9 - 0.3 ) );
stone = mix( stone, vec3( 0.52, 0.5, 0.33 ), 0.75 * smoothstep( 0.62, 0.7, beaconNoise( vOn * 2.6 + 11.0 ) + 0.1 * grain ) * smoothstep( 1.0, 2.4, vOn.y ) );
diffuseColor.rgb = mix( stone, vec3( 0.42, 0.13, 0.012 ), vAmber );`)
      // Resin shines, and one looks a little way into it; the stone does neither.
      .replace('#include <specularmap_fragment>', 'float specularStrength = mix( 0.03, 0.9, vAmber );')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float into = saturate( dot( normal, normalize( vViewPosition ) ) );
// The way through it is longest in the middle, and what light there is comes back out of there, clouded a little.
totalEmissiveRadiance += vAmber * vec3( 1.0, 0.42, 0.06 ) * uGlow * ( 0.2 + 0.8 * into * into ) * ( 0.65 + 0.5 * beaconNoise( vOn * 7.0 ) );`)
      .replace('#include <lights_fragment_begin>', nearSunLoop('1.0'))
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${SKY_SHARE}`);
  };
  return skin;
}

/** How many wisps, of how many pieces each, how high they rise over the ground, cm, and round what they stand. */
const WISPS = 4, PIECES = 14, RISE = 11, FROM = 3.2;

/** Ribbons that turn to the eye, and in the same mesh one soft round of light that is only there at night. x: which side, y: how far up, z: which one. */
function wispShape(): THREE.BufferGeometry {
  const at: number[] = [], index: number[] = [];
  for (let w = 0; w <= WISPS; w += 1) {
    // The last one is the light: a single square.
    const pieces = w === WISPS ? 1 : PIECES;
    for (let i = 0; i <= pieces; i += 1) {
      const k = at.length / 3;
      at.push(-1, i / pieces, w, 1, i / pieces, w);
      if (i < pieces) index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  shape.setIndex(index);
  return shape;
}

const wispSkin = (uniforms: Record<'uGlow' | 'uDay' | 'uTime' | 'uThere', THREE.IUniform<number>>): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  name: 'beacon-wisps', uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
uniform float uTime;
varying vec3 vAt;
void main() {
  vAt = position;
  float t = position.y, one = position.z;
  if ( one > ${(WISPS - 0.5).toFixed(1)} ) {
    vec4 eye = modelViewMatrix * vec4( 0.0, 2.6, 0.0, 1.0 );
    eye.xy += vec2( position.x, t * 2.0 - 1.0 ) * 4.5;
    gl_Position = projectionMatrix * eye;
    return;
  }
  // Straight up at first, and swaying more the higher it is.
  // From far off they are a little higher and wider, or there would be less than a dot of them, and the scent is what leads her here.
  float a = one * 1.57 + 0.6, sway = t * t * 1.5, off = length( ( modelViewMatrix * vec4( 0.0, 3.0, 0.0, 1.0 ) ).xyz );
  vec3 mid = vec3( cos( a ) * 0.55, ${FROM.toFixed(2)} + t * ( ${(RISE - FROM).toFixed(2)} + 0.025 * off ) * ( 0.8 + 0.2 * sin( one * 5.0 ) ), sin( a ) * 0.4 );
  mid.x += sway * sin( t * 5.0 - uTime * 0.7 + one * 2.1 );
  mid.z += sway * cos( t * 4.2 - uTime * 0.55 + one * 1.3 );
  vec4 eye = modelViewMatrix * vec4( mid, 1.0 );
  eye.x += position.x * max( mix( 0.1, 0.5, t ), 0.003 * off );
  gl_Position = projectionMatrix * eye;
}`,
  fragmentShader: /* glsl */ `
uniform float uGlow, uDay, uTime, uThere;
varying vec3 vAt;
void main() {
  float across = 1.0 - vAt.x * vAt.x, much;
  vec3 tint;
  if ( vAt.z > ${(WISPS - 0.5).toFixed(1)} ) {
    float far = length( vec2( vAt.x, vAt.y * 2.0 - 1.0 ) );
    much = 0.55 * max( 0.0, uGlow - 0.28 ) * pow( max( 0.0, 1.0 - far ), 2.0 );
    tint = vec3( 1.0, 0.52, 0.12 );
  } else {
    float t = vAt.y;
    much = 0.5 * across * across * smoothstep( 0.0, 0.1, t ) * pow( 1.0 - t, 1.4 ) * ( 0.5 + 0.5 * sin( t * 11.0 - uTime * 1.3 + vAt.z * 2.4 ) * ( 1.0 - 0.5 * t ) );
    tint = mix( vec3( 0.5, 0.3, 0.1 ), vec3( 1.0, 0.86, 0.56 ), uDay );
  }
  gl_FragColor = vec4( tint, much * uThere );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
});

// ---- Where it stands ------------------------------------------------------------

export interface BeaconFrame {
  /** Hers: where her feet are. */
  readonly at: WorldPoint;
  readonly height: number;
  /** The camera, in the scene. */
  readonly eye: Vec3;
  /** Degrees over the horizon. */
  readonly sun: number;
  /** Nothing outside a nest is to be seen. */
  readonly under: boolean;
  readonly dt: number;
}

export class BeaconView implements SolidSource {
  readonly group = new THREE.Group();
  private readonly stone: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhongMaterial>;
  private readonly wisps: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms = { uGlow: { value: 0 }, uDay: { value: 1 }, uTime: { value: 0 }, uThere: { value: 0 } };
  private readonly parts = stoneSolids();
  private beacon: Beacon | null = null;
  private big = 1;
  private turn = 0;
  private height = NaN;
  private solids: SolidList | null = null;
  private readonly about: Solid[] = [];
  /** 1, or less while it stands between her and the camera. */
  private whole = 1;

  /** `among`: what else there is to climb. It is asked through this one, so whoever walks on both asks only here. */
  constructor(private readonly among: SolidSource, private readonly heightAt: (at: WorldPoint) => number) {
    const { uniforms } = this;
    this.group.name = 'beacon';
    this.stone = new THREE.Mesh(stoneShape(), stoneSkin(uniforms));
    this.stone.name = 'beacon-stone';
    this.stone.receiveShadow = true;
    this.wisps = keepsColour(new THREE.Mesh(wispShape(), wispSkin(uniforms)));
    this.wisps.name = 'beacon-wisps';
    this.wisps.frustumCulled = false;
    this.wisps.renderOrder = 1;
    this.group.add(this.stone, this.wisps);
    this.group.visible = false;
  }

  /** From her feet to its middle, or null when she isn't at one. */
  from({ at, height }: { readonly at: WorldPoint; readonly height: number }): Vec3 | null {
    this.stand(at);
    const { beacon } = this;
    return beacon === null || Math.hypot(beacon.at.wx - at.wx, beacon.at.wz - at.wz) > HERE ? null : v3(beacon.at.wx - at.wx, this.height + CORE.y * this.big - height, beacon.at.wz - at.wz);
  }

  /** What there is to climb near a point. The list is reused: read it now, don't keep it. */
  solidsNear(at: WorldPoint, height: number, reach: number): readonly Solid[] {
    const others = this.among.solidsNear(at, height, reach), { solids, about, beacon } = this;
    if (solids === null || beacon === null || Math.abs(at.wx - beacon.at.wx) > CLOSE || Math.abs(at.wz - beacon.at.wz) > CLOSE) return others;
    about.length = 0;
    solids.touching(at.wx - reach, height - reach, at.wz - reach, at.wx + reach, height + reach, at.wz + reach, about);
    if (about.length === 0) return others;
    for (let i = 0; i < others.length; i += 1) about.push(others[i]);
    return about;
  }

  /** The nearest one, on the ground as it is now: a finer piece of the survey may have come. */
  private stand(at: WorldPoint): void {
    const beacon = beaconNear(at, FADES[1] + CLOSE), height = beacon === null ? NaN : this.heightAt(beacon.at);
    if (beacon === this.beacon && (beacon === null || height === this.height)) return;
    this.beacon = beacon;
    this.height = height;
    this.solids = null;
    if (beacon === null) return;
    // No two are quite alike.
    this.big = 0.92 + 0.2 * stableHash(Math.round(beacon.at.wx), Math.round(beacon.at.wz), SALT);
    this.turn = stableHash(Math.round(beacon.at.wz), Math.round(beacon.at.wx), SALT) * Math.PI * 2;
    this.solids = new SolidList();
    const cos = Math.cos(this.turn), sin = Math.sin(this.turn);
    for (const s of this.parts) this.solids.add(stood(s, cos, sin, this.big, beacon.at, height));
  }

  /** Once a frame, when she and the camera are in their places. */
  update({ at, height, eye, sun, under, dt }: BeaconFrame): void {
    this.stand(at);
    const { beacon, group, stone, uniforms } = this;
    if (beacon === null || under) {
      group.visible = false;
      return;
    }
    const { lx, lz } = toLocal(beacon.at), off = Math.hypot(eye.x - lx, eye.y - this.height, eye.z - lz);
    const there = Math.min(1, Math.max(0, (FADES[1] - off) / (FADES[1] - FADES[0])));
    group.visible = there > 0;
    if (!group.visible) return;
    group.position.set(lx, this.height, lz);
    group.rotation.y = this.turn;
    group.scale.setScalar(this.big);
    const her = toLocal(at), close = Math.hypot(her.lx - lx, height - this.height, her.lz - lz) < CLOSE;
    this.whole += ((close && this.hides(eye, her.lx, height, her.lz, lx, lz) ? SEE_THROUGH.keep : 1) - this.whole) * (1 - Math.exp(-dt * SEE_THROUGH.speed));
    stone.material.opacity = there * this.whole;
    stone.castShadow = close && this.whole > 0.9;
    const day = Math.min(1, Math.max(0, (sun + 8) / 16));
    uniforms.uDay.value = day;
    uniforms.uGlow.value = 0.28 + 0.32 * (1 - day);
    uniforms.uThere.value = there * this.whole;
    // A whole number of turns of everything that sways, so that it can begin again without a jump: 0.7, 0.55 and 1.3 go into 40π.
    uniforms.uTime.value = (uniforms.uTime.value + dt) % (40 * Math.PI);
  }

  /** Is it between her and the camera? */
  private hides(eye: Vec3, x: number, y: number, z: number, lx: number, lz: number): boolean {
    const { beacon, solids } = this;
    if (beacon === null || solids === null) return false;
    // A little over her feet, up to the camera, in the world's own numbers.
    const dx = beacon.at.wx - lx, dz = beacon.at.wz - lz, long = Math.hypot(eye.x - x, eye.y - y, eye.z - z);
    for (let far = 0.4; far < long; far += 0.35) {
      const k = far / long, px = x + (eye.x - x) * k, py = y + 0.15 + (eye.y - y) * k, pz = z + (eye.z - z) * k;
      if (Math.hypot(px - lx, pz - lz) > 3.5) continue;
      for (let i = 0; i < STONE.length; i += 1) if (solidDistance(solids.solids[i], px + dx, py, pz + dz, out) < 0) return true;
    }
    return false;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const mesh of [this.stone, this.wisps]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  }
}
