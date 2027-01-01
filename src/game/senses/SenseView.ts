/**
 * HOW HER SENSE LOOKS: as scent does in this game (`trail/TrailView.ts`), small lights and mist that are there on bright sand and at night, soft and slow. Nothing in it is a line, a grid or a beam, and nothing is
 * seen through anything: what stands before it hides it, as it hides everything else.
 *
 *   a TRAIL     lights along it, with a wave of brightness that runs toward where it leads. The fresher, the more of them
 *   a WHIFF     mist that hangs about it and rises, and a few lights that drift from there toward her feelers. In the open its picture stands over it, and hidden there is only the mist, and more of it
 *   a MARK      a ring of smoke round somebody, closed round a friend, in three pieces round a stranger, jagged round an enemy, and its sign over it
 *   a TREMOR    ripples in what she stands on, right beside her, that come in from about that side, one after the other
 *
 * It comes from near to far, within a second, and goes evenly. Two draws, one for what stays where it is and is laid anew a few times a second, and one for whoever is alive and moves; one skin for both.
 */
import * as THREE from 'three';
import { keepsColour } from '../scene/ownColour';
import { world, type WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import { stableHash } from '../../engine/world/random';
import type { Stance } from '../aim/contract';
import { TONES } from '../aim/style';
import type { Vec3 } from '../vec';
import { FEELERS, REACH, type Mark, type Scent, type Smells, type Whiff } from './contract';
import { MANY, placeOf, signOf, signOfSmell, signs, type Sign } from './signs';

/** What one small square can be. */
const LIGHT = 0, MOTE = 1, MIST = 2, RING = 3, SIGN = 4, RIPPLE = 5;
/** Numbers to a square: where it is and one of its own; which way it goes and what it is; its colour and how strong it is; how big, the least of the way from the eye, a number that goes with what it is, and since when. */
const STRIDE = 16;
/** Room for so many. */
const FIELD = 900, ALIVE = 64;
/** Which colour everything has that isn't somebody. Food and water have those of the crosshair. */
const SMELLS: Readonly<Record<Smells, string>> = { food: TONES.use, water: TONES.water, home: TONES.friend, alarm: TONES.foe, hole: TONES.neutral, mark: TONES.foe };
const RINGS: Readonly<Record<Stance, number>> = { friend: 0, neutral: 1, foe: 2, use: 0, water: 0, asleep: 1 };

/** All in her lengths, unless it says otherwise. A trail: so many lights and puffs to a cm, how big, and how far beside the line. */
const TRAIL = { dots: 4, puffs: 0.45, dot: 0.034, puff: 0.5, side: 0.3, lift: 0.12 } as const;
/** A whiff: puffs, and lights that drift; how far those come of the way to her, and how much farther out the mist hangs than what smells is wide, cm. */
const WHIFF = { puffs: 4, motes: 6, comes: 0.42, round: 0.5 } as const;
/** The rings of a ripple, from the inmost out: so near that they are in the picture wherever it comes from. Pieces to each, on so much to either side of where it comes from, rad. And seconds it takes to come in. */
export const RIPPLE_RINGS = Object.freeze([1.5, 2.15, 2.8, 3.45, 4.1]);
const RIPPLES = { pieces: 7, aside: 0.56, takes: 1.3 } as const;
/** However far off somebody is, the ring round her is so much of the way from the eye. */
const RING_LEAST = 0.042;

const vertexShader = /* glsl */ `
attribute vec4 aAt, aGo, aTint, aHow;
uniform float uTime, uThere, uFront, uLong;
uniform vec3 uHer;
varying vec2 vAt;
varying vec4 vTint, vHow;
void main() {
  float seed = aAt.w, kind = aGo.w, n = aHow.z, there = aTint.w * uThere, turn = fract( uTime * ( 0.14 + 0.08 * seed ) + seed * 7.0 ), far = distance( aAt.xyz, uHer );
  // From near to far as it comes, and at the end of her reach it thins out.
  there *= smoothstep( 0.0, 5.0, uFront - far ) * ( 1.0 - smoothstep( ${(REACH - 4).toFixed(1)}, ${REACH.toFixed(1)}, far ) ) * smoothstep( 0.0, 0.45, uTime - aHow.w );
  // Round her own feet a trail is clear.
  if ( kind < 0.5 || ( kind > 1.5 && kind < 2.5 && n > 0.5 ) ) there *= smoothstep( 1.4 * uLong, 4.5 * uLong, far );
  vec3 at = aAt.xyz;
  float wide = aHow.x, spread = 1.0;
  if ( kind < 0.5 ) {
    // A light on a trail only hovers, and a wave of brightness runs through them.
    float wave = 0.5 + 0.5 * sin( n * 0.75 - uTime * 4.0 );
    at += aGo.xyz * sin( uTime * 1.7 + seed * 40.0 );
    there *= 0.34 + 0.66 * wave * wave;
    wide *= 0.85 + 0.35 * wave;
    spread = 3.0;
  } else if ( kind < 1.5 ) {
    at += aGo.xyz * turn + vec3( sin( uTime * 0.9 + seed * 31.0 ), sin( uTime * 1.3 + seed * 17.0 ), cos( uTime * 0.8 + seed * 23.0 ) ) * uLong * 0.12;
    there *= sin( turn * 3.1416 );
    spread = 3.0;
  } else if ( kind < 2.5 ) {
    at += aGo.xyz * turn;
    there *= sin( turn * 3.1416 );
    wide *= 0.75 + 0.55 * turn;
  } else if ( kind > 4.5 ) {
    // n: 0 the inmost ring of the ripple, 1 the outmost.
    float t = ( uTime - aHow.w ) / ${RIPPLES.takes.toFixed(2)}, front = 1.3 - 1.7 * t, off = ( n - front ) / 0.26;
    there = aTint.w * uThere * exp( -off * off ) * step( t, 1.0 ) * ( 0.45 + 0.55 * seed );
    at.y += 0.022 * uLong * sin( uTime * 52.0 + n * 9.0 );
  }
  vec4 eye = modelViewMatrix * vec4( at, 1.0 );
  // No smaller in the picture than can be seen, and right before the eye no bigger than suits it.
  float off = max( length( eye.xyz ), 1e-3 ), most = kind < 1.5 ? 0.0075 : kind > 3.5 && kind < 4.5 ? 0.05 : 0.3, half_ = min( max( wide, aHow.y * off ), max( aHow.y, most ) * off ) * spread;
  // How much of the picture it takes up. What is right before her needs no thick ring round it, and there mist would be a fog.
  float big = smoothstep( 0.05, 0.3, half_ / off );
  if ( kind < 2.5 || kind > 4.5 ) there *= smoothstep( uLong * 0.8, uLong * 3.0, off );
  if ( kind > 1.5 && kind < 2.5 ) there *= 1.0 - 0.72 * big;
  if ( kind > 2.5 && kind < 4.5 ) {
    // It is drawn as if it were a little nearer than what it is round, or the ground would cut it in half; and as big as before. A sign hangs over that.
    float nearer = 1.0 - min( 0.35, 4.0 * half_ / off );
    eye.xyz *= nearer;
    half_ *= nearer;
    if ( kind > 3.5 ) eye.y += max( aGo.x, aGo.y * off ) * nearer + half_ * ( 1.0 + 0.06 * sin( uTime * 2.2 + seed * 6.0 ) );
  }
  if ( kind > 4.5 ) {
    // A piece of a ring runs along the ground, as far as the next ones on either side. It lies flat, so the lower the eye the thinner it is.
    half_ *= clamp( 1.6 * abs( dot( eye.xyz, viewMatrix[ 1 ].xyz ) ) / off, 0.3, 1.0 );
    vec3 runs = ( modelViewMatrix * vec4( aGo.xyz, 0.0 ) ).xyz;
    vec2 way = runs.xy - eye.xy * ( runs.z / eye.z );
    float long_ = max( length( way ), 1e-5 );
    way /= long_;
    eye.xy += way * position.x * long_ + vec2( -way.y, way.x ) * position.y * half_;
  } else eye.xy += position.xy * half_;
  vAt = position.xy;
  vTint = vec4( aTint.rgb, there );
  vHow = vec4( kind, n, seed, big );
  gl_Position = there > 0.004 ? projectionMatrix * eye : vec4( 2.0, 2.0, 2.0, 1.0 );
}`;

const fragmentShader = /* glsl */ `
uniform sampler2D uSigns;
uniform float uTime;
varying vec2 vAt;
varying vec4 vTint, vHow;
void main() {
  float r2 = dot( vAt, vAt ), kind = vHow.x, all = vTint.a, solid = 0.0, light = 0.0, dark = 0.0;
  if ( kind > 3.5 && kind < 4.5 ) {
    vec4 b = texture2D( uSigns, vec2( ( vHow.y + vAt.x * 0.5 + 0.5 ) / ${MANY.toFixed(1)}, vAt.y * 0.5 + 0.5 ) );
    // White is its colour, and the dark round it stays dark.
    gl_FragColor = vec4( mix( vTint.rgb, vec3( 1.0 ), 0.16 ) * b.r * b.a, b.a * ( 0.55 + 0.45 * b.r ) ) * all;
    #include <colorspace_fragment>
    return;
  }
  if ( ( kind > 1.5 && kind < 2.5 ) || kind > 4.5 ) {
    // Mist and ripples take away about as much of what is behind them as they give, or many of them before a bright sky would burn out to white, and what is weak wouldn't look it.
    if ( kind < 2.5 ) {
      float soft = max( 0.0, 1.0 - r2 );
      solid = dark = 0.68 * soft * soft;
    } else {
      // Two that lie over one another by half come to a whole one.
      float c = cos( vAt.x * 1.5708 ), y2 = vAt.y * vAt.y, there = c * c * ( 1.0 - y2 );
      solid = ( 0.85 * exp( -y2 * 4.0 ) + 0.3 * exp( -y2 * 2.0 ) ) * there;
      dark = ( 0.6 * exp( -y2 * 4.0 ) + 0.25 ) * there;
    }
    gl_FragColor = vec4( linearToOutputTexel( vec4( vTint.rgb, 1.0 ) ).rgb * solid, dark ) * all;
    return;
  }
  if ( r2 > 1.0 ) discard;
  else if ( kind > 2.5 && kind < 3.5 ) {
    // Smoke that goes slowly round: its ring wanders, and is thicker here and thinner there.
    float r = sqrt( r2 ), seed = vHow.z * 6.2832, a = atan( vAt.y, vAt.x ), b = a + uTime * ( vHow.z > 0.5 ? 0.22 : -0.22 );
    float at = 0.72 + 0.035 * sin( b * 3.0 + seed ) + 0.025 * sin( b * 5.0 - uTime * 0.8 + seed ), thick = ( 0.095 + 0.04 * sin( b * 2.0 + uTime * 0.7 + seed ) ) * ( 1.0 - 0.62 * vHow.w ), there = 1.0 - 0.6 * vHow.w;
    if ( vHow.y > 1.5 ) at += 0.17 * ( abs( fract( b * 1.2732 ) - 0.5 ) * 2.0 - 0.5 );
    else if ( vHow.y > 0.5 ) there *= smoothstep( 0.1, 0.2, abs( fract( b * 0.4775 ) - 0.5 ) );
    float d = ( r - at ) / thick;
    solid = 0.72 * exp( -d * d * 1.7 ) * there;
    light = 0.3 * exp( -d * d * 0.5 ) * there;
    dark = 0.3 * exp( -d * d * 0.35 ) * there;
    float rim = 1.0 - smoothstep( 0.9, 1.0, r );
    solid *= rim;
    light *= rim;
    dark *= rim;
  } else {
    solid = 1.0 - smoothstep( 0.06, 0.15, r2 );
    light = 0.5 * pow( 1.0 - r2, 3.0 );
    dark = 0.34 * pow( 1.0 - r2, 2.0 );
  }
  // As on every trail: what is solid covers, so it is seen on bright sand, and what glows is seen in the dark. Round it the ground is a little darker, or a yellow light on yellow sand would be lost.
  gl_FragColor = vec4( mix( vTint.rgb, vec3( 1.0 ), kind > 1.5 ? 0.06 : 0.3 ) * solid + vTint.rgb * light, min( 1.0, solid * 0.95 + light * 0.35 + dark ) ) * all;
  #include <colorspace_fragment>
}`;

const tint = new THREE.Color(), tints = new Map<string, readonly [number, number, number]>();
/** A colour as the chip reckons with it. */
function rgbOf(hex: string): readonly [number, number, number] {
  let rgb = tints.get(hex);
  if (rgb === undefined) tints.set(hex, rgb = [tint.set(hex).r, tint.g, tint.b]);
  return rgb;
}
function wordOf(name: string): number {
  let h = 0x811c_9dc5;
  for (let i = 0; i < name.length; i += 1) h = Math.imul(h ^ name.charCodeAt(i), 0x0100_0193);
  return h | 0;
}

/** Many small squares that face the eye, counted from a place of their own. */
class Squares {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly data: Float32Array;
  private readonly buffer: THREE.InstancedInterleavedBuffer;
  private from: WorldPoint = world(0, 0);
  private high = 0;
  count = 0;

  constructor(readonly room: number, material: THREE.ShaderMaterial, name: string) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    this.data = new Float32Array(room * STRIDE);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
    ['aAt', 'aGo', 'aTint', 'aHow'].forEach((what, i) => geometry.setAttribute(what, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    geometry.instanceCount = 0;
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Everything is laid anew, and counted from here. */
  begin(at: WorldPoint, high: number): void {
    this.from = at;
    this.high = high;
    this.count = 0;
  }

  put(kind: number, x: number, y: number, z: number, seed: number, gx: number, gy: number, gz: number, [r, g, b]: readonly [number, number, number], strong: number, wide: number, least: number, n: number, since: number): void {
    const { data, count, from, high } = this, o = count * STRIDE;
    if (count >= this.room || strong <= 0) return;
    data[o] = x - from.wx;
    data[o + 1] = y - high;
    data[o + 2] = z - from.wz;
    data[o + 3] = seed;
    data[o + 4] = gx;
    data[o + 5] = gy;
    data[o + 6] = gz;
    data[o + 7] = kind;
    data[o + 8] = r;
    data[o + 9] = g;
    data[o + 10] = b;
    data[o + 11] = strong;
    data[o + 12] = wide;
    data[o + 13] = least;
    data[o + 14] = n;
    data[o + 15] = since;
    this.count = count + 1;
  }

  end(): void {
    this.mesh.geometry.instanceCount = this.count;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.count * STRIDE);
    this.buffer.needsUpdate = true;
  }

  /** Where it is drawn in this frame. */
  place(): void {
    const { lx, lz } = toLocal(this.from);
    this.mesh.position.set(lx, this.high, lz);
  }

  /** Where she is, counted from the same place. */
  her({ x, y, z }: Vec3, out: THREE.Vector3): void {
    out.set(x - this.from.wx, y - this.high, z - this.from.wz);
  }
}

/** One piece of a ripple, where it lies: x = wx, y = height, z = wz, a little over the ground; how it runs along that, from its middle to the middle of the next; and which ring it is of, 0 the inmost .. 1. */
export interface Ripplet {
  readonly at: Vec3;
  readonly runs: Vec3;
  readonly ring: number;
}
interface Ripple {
  readonly pieces: readonly Ripplet[];
  readonly stance: Stance;
  readonly strong: number;
  readonly since: number;
}

/** Where the pieces of a ripple are to lie, flat, in her lengths from her: `x` toward where it comes from, `z` across that, and which ring it is of. The same for every one of them, ring by ring. */
export const RIPPLE_PIECES: readonly { readonly x: number; readonly z: number; readonly ring: number }[] = Object.freeze(RIPPLE_RINGS.flatMap((far, ring) => Array.from({ length: RIPPLES.pieces }, (_, i) => {
  const turn = ((2 * i) / (RIPPLES.pieces - 1) - 1) * RIPPLES.aside;
  return { x: Math.cos(turn) * far, z: Math.sin(turn) * far, ring: ring / (RIPPLE_RINGS.length - 1) };
})));

/** Seconds one of them is to be seen. */
export const RIPPLE_TAKES = RIPPLES.takes;

export class SenseView {
  readonly group = keepsColour(new THREE.Group());
  private readonly signs = signs();
  private readonly skins: readonly [THREE.ShaderMaterial, THREE.ShaderMaterial];
  private readonly field: Squares;
  private readonly alive: Squares;
  private time = 0;
  private ripples: Ripple[] = [];
  /** Since when each of them has been there, by its name. */
  private since = new Map<string, number>();
  /** Whoever is or was marked a moment ago, and how much of her mark is there. */
  private readonly marked = new Map<string, { mark: Mark; there: number; since: number }>();

  constructor() {
    const skin = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({
      name: 'sense', vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 }, uThere: { value: 0 }, uFront: { value: 0 }, uLong: { value: 0.45 }, uHer: { value: new THREE.Vector3() }, uSigns: { value: this.signs } },
      // The colours come with their share already in them.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.skins = [skin(), skin()];
    this.field = new Squares(FIELD, this.skins[0], 'sense');
    this.alive = new Squares(ALIVE, this.skins[1], 'sense, whoever is alive');
    this.field.mesh.renderOrder = 2;
    this.alive.mesh.renderOrder = 3;
    this.group.name = 'sense';
    this.group.add(this.field.mesh, this.alive.mesh);
  }

  /** She puts her feelers down: nothing is left of the last time. */
  begin(): void {
    this.time = 0;
    this.ripples = [];
    this.since.clear();
    this.marked.clear();
    for (const s of [this.field, this.alive]) {
      s.begin(world(0, 0), 0);
      s.end();
    }
  }

  /** A few times a second: all there is but those who are alive. `her`: x = wx, y = height, z = wz. `length`: hers, cm; all of it is as big as suits her. */
  lay(her: Vec3, length: number, whiffs: readonly Whiff[], scents: readonly Scent[]): void {
    const { field, time } = this, since = new Map<string, number>(), from = (name: string): number => {
      const at = this.since.get(name) ?? time;
      since.set(name, at);
      return at;
    };
    this.ripples = this.ripples.filter((r) => time - r.since < RIPPLES.takes);
    field.begin(world(her.x, her.z), her.y);
    // What matters most is laid first, for the room there is has an end.
    for (const r of this.ripples) this.layRipple(r, length);
    for (const w of whiffs) this.layWhiff(w, her, length, from(`whiff ${w.name}`));
    for (const s of scents) this.layScent(s, length, from(`trail ${s.name}`));
    field.end();
    this.since = since;
  }

  /** Something stirs. */
  ripple(pieces: readonly Ripplet[], stance: Stance, strong: number): void {
    this.ripples.push({ pieces, stance, strong, since: this.time });
  }

  private layRipple({ pieces, stance, strong, since }: Ripple, length: number): void {
    const rgb = rgbOf(TONES[stance]), wide = 0.21 * length * (0.55 + 0.6 * strong);
    for (const { at, runs, ring } of pieces) this.field.put(RIPPLE, at.x, at.y, at.z, stableHash(Math.round(at.x * 50), Math.round(at.z * 50), 7), runs.x, runs.y, runs.z, rgb, 0.16 + 0.84 * strong, wide, 0.007, ring, since);
  }

  private layWhiff({ name, smells, at, wide, open, strong }: Whiff, her: Vec3, length: number, since: number): void {
    const { field } = this, rgb = rgbOf(SMELLS[smells]), word = wordOf(name), h = (k: number, q: number): number => stableHash(word, k, q), out = wide + WHIFF.round * length, x = her.x - at.x, y = her.y - at.y, z = her.z - at.z;
    const many = Math.round(WHIFF.puffs * (open ? 1 : 1.5)), puff = Math.max(0.5 * length, 0.5 * out);
    for (let k = 0; k < many; k += 1) {
      const turn = 2 * Math.PI * ((k + h(k, 1)) / many), off = out * Math.sqrt(h(k, 2)) * 0.8, up = out * (0.1 + 0.4 * h(k, 3));
      field.put(MIST, at.x + Math.cos(turn) * off, at.y + up, at.z + Math.sin(turn) * off, h(k, 4), 0.1 * x, 0.9 * puff + 0.05 * y, 0.1 * z, rgb, strong * (open ? 0.6 : 0.9), puff * (0.7 + 0.6 * h(k, 5)), 0.02, 0, since);
    }
    for (let k = 0; k < WHIFF.motes; k += 1) {
      const turn = 2 * Math.PI * h(k, 6), off = out * Math.sqrt(h(k, 7)) * 0.7, comes = WHIFF.comes * (0.7 + 0.6 * h(k, 8));
      field.put(MOTE, at.x + Math.cos(turn) * off, at.y + 0.3 * out * h(k, 9), at.z + Math.sin(turn) * off, h(k, 10), x * comes, y * comes + 0.8 * length, z * comes, rgb, strong * 0.8, 0.036 * length * (0.7 + 0.6 * h(k, 11)), 0.0015, 0, since);
    }
    if (open) this.sign(field, signOfSmell(smells), at, [wide, 0], rgb, strong, length, h(0, 12), since);
  }

  private layScent({ name, smells, line, from, strong }: Scent, length: number, since: number): void {
    const { field } = this, rgb = rgbOf(SMELLS[smells]), word = wordOf(name), h = (k: number, q: number): number => stableHash(word, k, q), many = 0.45 + 0.55 * strong;
    let along = from;
    for (let i = 1; i < line.length; i += 1) {
      const a = line[i - 1].at, { at: b, up } = line[i], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, long = Math.hypot(dx, dy, dz);
      if (long < 1e-6) continue;
      let sx = up.y * dz - up.z * dy, sy = up.z * dx - up.x * dz, sz = up.x * dy - up.y * dx;
      const across = Math.hypot(sx, sy, sz) || 1;
      sx /= across;
      sy /= across;
      sz /= across;
      for (const [kind, each] of [[LIGHT, TRAIL.dots], [MIST, TRAIL.puffs]] as const) for (let k = Math.ceil(along * each); k < (along + long) * each; k += 1) {
        // Each has its own place on the trail, and is there or isn't, whatever else of it is near just now.
        const q = kind * 20;
        if (h(k, q) > many) continue;
        const t = (k / each - along) / long, side = (h(k, q + 1) + h(k, q + 2) - 1) * TRAIL.side * length, lift = (TRAIL.lift + (kind === MIST ? 0.12 : 0.08 * h(k, q + 3))) * length, x = a.x + dx * t + sx * side + up.x * lift, y = a.y + dy * t + sy * side + up.y * lift, z = a.z + dz * t + sz * side + up.z * lift;
        if (kind === LIGHT) field.put(LIGHT, x, y, z, h(k, q + 4), up.x * 0.03 * length, up.y * 0.03 * length, up.z * 0.03 * length, rgb, 0.4 + 0.6 * strong, TRAIL.dot * length * (0.65 + 0.7 * h(k, q + 5)), 0.0018, k / each, since);
        else field.put(MIST, x, y, z, h(k, q + 4), up.x * 0.6 * length, up.y * 0.6 * length, up.z * 0.6 * length, rgb, 0.3 + 0.35 * strong, TRAIL.puff * length, 0.012, 1, since);
      }
      along += long;
    }
  }

  /** Over it, as big as suits how far off it is. `round`: how high what it hangs over is, cm, and the least of the way from the eye. */
  private sign(into: Squares, sign: Sign, at: Vec3, [round, least]: readonly [number, number], rgb: readonly [number, number, number], strong: number, length: number, seed: number, since: number): void {
    into.put(SIGN, at.x, at.y, at.z, seed, round, least, 0, rgb, 0.45 + 0.55 * strong, 0.34 * length, 0.027, placeOf(sign), since);
  }

  /** Once a frame. `there`: how much of all of it, 0..1. `age`: seconds since she put her feelers down. `marks`: whoever is in the open, where they are now. */
  update(her: Vec3, length: number, there: number, age: number, marks: readonly Mark[], dt: number): void {
    this.time += dt;
    const { group, field, alive, marked, time } = this;
    group.visible = there > 0;
    if (!group.visible) return;
    for (const mark of marks) {
      const m = marked.get(mark.name);
      if (m === undefined) marked.set(mark.name, { mark, there: 0, since: time });
      else m.mark = mark;
    }
    alive.begin(world(her.x, her.z), her.y);
    for (const [name, m] of marked) {
      // Gone out of sight it stays where it was last seen, and fades there.
      m.there = Math.min(1, Math.max(0, m.there + (marks.some((o) => o.name === name) ? dt : -dt) / 0.45));
      if (m.there <= 0) marked.delete(name);
      else this.layMark(m.mark, m.there, length, m.since);
    }
    alive.end();
    for (const [i, squares] of [field, alive].entries()) {
      const { uniforms: u } = this.skins[i];
      squares.mesh.visible = squares.count > 0;
      squares.place();
      squares.her(her, u.uHer.value as THREE.Vector3);
      u.uTime.value = time;
      u.uThere.value = there;
      u.uLong.value = length;
      u.uFront.value = (age / FEELERS.comes) * (REACH + 5);
    }
  }

  private layMark({ name, stance, at, round }: Mark, there: number, length: number, since: number): void {
    const rgb = rgbOf(TONES[stance]), word = wordOf(name), h = (k: number): number => stableHash(word, k, 9), wide = Math.max(round * 1.5, 0.45 * length);
    for (let k = 0; k < 2; k += 1) this.alive.put(MIST, at.x + (h(k) - 0.5) * wide, at.y + 0.2 * wide, at.z + (h(k + 4) - 0.5) * wide, h(k + 8), 0, wide * 0.9, 0, rgb, 0.5 * there, wide * 0.8, 0.014, 0, since);
    this.alive.put(RING, at.x, at.y, at.z, h(12), 0, 0, 0, rgb, 0.9 * there, wide, RING_LEAST, RINGS[stance], since);
    this.sign(this.alive, signOf(stance), at, [wide * 0.86, RING_LEAST * 0.86], rgb, there, length, h(13), since);
  }

  /** How many small squares there are just now, for the reports and the tests. */
  get count(): number {
    return this.group.visible ? this.field.count + this.alive.count : 0;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.signs.dispose();
    for (const s of this.skins) s.dispose();
    for (const s of [this.field, this.alive]) s.mesh.geometry.dispose();
  }
}
