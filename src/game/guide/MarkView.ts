/**
 * THE MARKS IN THE WORLD, over what the guide has found: a ring on the ground, a beam that is seen over the grass from far
 * off, and a badge with the picture of what is there. Each sort has its colour, the same as on the compass, and what is to
 * be done there its own ring: jaws that close for something to take, honeycomb for a place to go to, two arms going round
 * for something to climb.
 *
 * WHAT IS CLIMBED TO HAS TWO: over the top the badge that points at it, and round its foot the big ring, with the beam going up
 * from there (Joshua, 2026-12-26). The rim of a nest's mouth has only a fine line: she goes through the middle of it.
 *
 * A mark leads her there and then makes way: right beside it she sees the thing itself. What stands before it covers most
 * of it but not all, so she isn't lost behind a leaf.
 *
 * One small shape for all of them, drawn twice for each: as much as can be seen of it, and faintly all of it.
 */
import * as THREE from 'three';
import { keepsColour } from '../scene/ownColour';
import type { WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import { hexagon } from '../controls/icons';
import { PAINTED, type Painted } from '../controls/painted';
import { WAYPOINT_TINT } from '../map/waypoints';
import { MOST_PINNED } from '../controls/pins';
import { GUIDE, MAPS } from '../settings';
import type { Vec3 } from '../vec';
import { signsOf, type Look, type Sign } from './signs';
import { farTo, TINTS, type Aim, type Sort, type Standing } from './aims';

/** Those with a badge of their own, and those there is a way in or out for. */
const SORTS: readonly Sort[] = ['water', 'food', 'seed', 'climb', 'prey', 'explore'], WAYS: readonly Sort[] = [...SORTS, 'home'];
/** Which ring each has, and how much there is of its ring, its beam and its badge. */
const LOOKS: Readonly<Record<Look, { readonly ring: number; readonly has: readonly [number, number, number] }>> = {
  take: { ring: 0, has: [1, 1, 1] }, go: { ring: 1, has: [1, 1, 1] }, mouth: { ring: 3, has: [1, 0.8, 1] }, tip: { ring: 0, has: [0, 0, 1] }, high: { ring: 0, has: [1, 0, 1] }, foot: { ring: 2, has: [1, 1, 0] }, pin: { ring: 3, has: [1, 0.3, 1] },
};
/** Dots to a badge, both ways. */
const DOTS = 128;
/** How much of a mark is seen through what covers it. */
const COVERED = 0.3;
/** Seconds it takes to come and to go. */
const COMES = 0.35;

// ---- The badges ------------------------------------------------------------------

/** Which there are for quests: for each sort what is there, and then the mouth of a nest. */
const BADGES: readonly { readonly tint: string; readonly picture: Painted }[] = [...SORTS.map((sort) => ({ tint: TINTS[sort], picture: sort })), ...WAYS.map((sort) => ({ tint: TINTS[sort], picture: 'mouth' as const }))];
/** And after those, for what she tracks, every picture there is, in the colour of her pins. */
const PICTURES = Object.keys(PAINTED) as readonly Painted[], ALL = [...BADGES, ...PICTURES.map((picture) => ({ tint: WAYPOINT_TINT, picture }))], ACROSS = 8, DOWN = Math.ceil(ALL.length / ACROSS);
const badgeOf = ({ sort, look, pin }: Sign): number => (pin !== undefined ? BADGES.length + PICTURES.indexOf(pin.picture ?? 'place') : look === 'mouth' ? SORTS.length + WAYS.indexOf(sort) : SORTS.indexOf(sort));

/** All of them, `ACROSS` in a row: a plate like the buttons', with a rim and a point in the colour of its sort. */
function badges(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = DOTS * ACROSS;
  canvas.height = DOTS * DOWN;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  let waits = ALL.length;
  // Sent once all of them are painted, and not once for each.
  const done = (): void => {
    waits -= 1;
    if (waits === 0) texture.needsUpdate = true;
  };
  if (c !== null) ALL.forEach(({ tint, picture }, i) => {
    const wide = DOTS * 0.68, high = DOTS * 0.76, x = (i % ACROSS) * DOTS, y = Math.floor(i / ACROSS) * DOTS, top = DOTS * 0.03;
    c.save();
    c.translate(x + (DOTS - wide) / 2, y + top);
    const plate = new Path2D(hexagon(wide, high));
    c.fillStyle = 'rgba(26, 17, 10, 0.86)';
    c.fill(plate);
    c.strokeStyle = tint;
    c.lineWidth = DOTS * 0.045;
    c.stroke(plate);
    c.restore();
    c.fillStyle = tint;
    c.beginPath();
    c.moveTo(x + DOTS * 0.4, y + DOTS * 0.83);
    c.lineTo(x + DOTS * 0.5, y + DOTS * 0.87);
    c.lineTo(x + DOTS * 0.6, y + DOTS * 0.83);
    c.lineTo(x + DOTS * 0.5, y + DOTS * 0.99);
    c.fill();
    const size = DOTS * 0.46, image = new Image();
    image.onload = () => {
      c.drawImage(image, x + (DOTS - size) / 2, y + top + (high - size) / 2, size, size);
      done();
    };
    image.onerror = done;
    image.src = PAINTED[picture];
  });
  return texture;
}

// ---- The shape --------------------------------------------------------------------

/** Three squares, x and y from -1 to 1; z says which: 0 the ring, 1 the beam, 2 the badge. */
function shape(): THREE.BufferGeometry {
  const at: number[] = [], index: number[] = [];
  for (let part = 0; part < 3; part += 1) {
    const k = part * 4;
    at.push(-1, -1, part, 1, -1, part, -1, 1, part, 1, 1, part);
    index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
}

interface Uniforms extends Record<string, THREE.IUniform> {
  readonly uTint: THREE.IUniform<THREE.Color>;
  readonly uBadges: THREE.IUniform<THREE.Texture>;
  /** Which badge, and which ring. */
  readonly uSort: THREE.IUniform<number>;
  readonly uShape: THREE.IUniform<number>;
  readonly uTime: THREE.IUniform<number>;
  /** How much of the ring, the beam and the badge is there. */
  readonly uThere: THREE.IUniform<THREE.Vector3>;
  /** How big: the ring's radius, half the beam's width and its height, half the badge and how high it hangs, cm. */
  readonly uRing: THREE.IUniform<number>;
  readonly uBeam: THREE.IUniform<THREE.Vector2>;
  readonly uBadge: THREE.IUniform<THREE.Vector2>;
  /** How the ground goes there: up for each cm toward x and toward z. */
  readonly uSlope: THREE.IUniform<THREE.Vector2>;
}

const vertexShader = /* glsl */ `
uniform float uRing, uTime;
uniform vec2 uBeam, uBadge, uSlope;
varying vec3 vAt;
void main() {
  vAt = position;
  if ( position.z < 0.5 ) {
    vec2 p = position.xy * uRing;
    gl_Position = projectionMatrix * modelViewMatrix * vec4( p.x, dot( p, uSlope ) + 0.12 + 0.03 * uRing, p.y, 1.0 );
    return;
  }
  bool beam = position.z < 1.5;
  float up = beam ? ( position.y * 0.5 + 0.5 ) * uBeam.y : uBadge.y + 0.08 * uBadge.x * sin( uTime * 2.4 );
  vec4 eye = modelViewMatrix * vec4( 0.0, up, 0.0, 1.0 );
  if ( beam ) eye.x += position.x * uBeam.x;
  else eye.xy += position.xy * uBadge.x;
  gl_Position = projectionMatrix * eye;
}`;

const fragmentShader = /* glsl */ `
uniform vec3 uTint, uThere;
uniform sampler2D uBadges;
uniform float uSort, uShape, uTime, uAlpha;
varying vec3 vAt;

/** A line of this half width at 0, sharp to a dot, and the glow round it. */
float line( float d, float w ) { float e = fwidth( d ); return 1.0 - smoothstep( w - e * 0.5, w + e, abs( d ) ); }
float glow( float d, float w ) { return exp( -abs( d ) / w ); }
mat2 turn( float a ) { float s = sin( a ), c = cos( a ); return mat2( c, -s, s, c ); }

void main() {
  float solid = 0.0, light = 0.0;
  if ( vAt.z < 0.5 ) {
    vec2 p = vAt.xy;
    float r = length( p ), breath = 0.5 + 0.5 * sin( uTime * 2.4 );
    if ( uShape < 0.5 ) {
      // Six short jaws on a ring, that close a little and open again.
      solid = line( r - 0.86, 0.022 );
      light = 0.5 * glow( r - 0.86, 0.05 );
      vec2 q = turn( uTime * 0.25 ) * p;
      float a = mod( atan( q.y, q.x ), 1.0472 ) - 0.5236;
      vec2 j = r * vec2( sin( a ), cos( a ) );
      float in_ = 0.70 - 0.08 * breath, hook = j.y - in_ - 2.2 * j.x * j.x - 0.55 * abs( j.x );
      float some = ( 1.0 - smoothstep( 0.15, 0.17, abs( j.x ) ) ) * step( j.y, 0.86 );
      solid = max( solid, line( hook, 0.026 ) * some );
      light += 0.35 * glow( hook, 0.04 ) * some + 0.3 * exp( -r * r * 7.0 );
    } else if ( uShape < 1.5 ) {
      // Honeycomb: one cell round it, a band of short pieces that goes round, and a thin one inside.
      vec2 h = abs( p );
      float hex = max( h.x * 0.866 + h.y * 0.5, h.y );
      solid = max( line( hex - 0.84, 0.018 ), 0.8 * line( hex - 0.5, 0.012 ) );
      float a = atan( p.y, p.x ) * 2.8648 + uTime * 0.5, piece = smoothstep( 0.0, 0.06, fract( a ) ) * ( 1.0 - smoothstep( 0.55, 0.61, fract( a ) ) );
      solid = max( solid, line( hex - 0.68, 0.055 ) * piece );
      light = 0.5 * glow( hex - 0.84, 0.05 ) + 0.4 * glow( hex - 0.68, 0.07 ) * piece + 0.22 * exp( -r * r * 5.0 );
    } else if ( uShape > 2.5 ) {
      // The rim of a hole: a fine line, and three brighter pieces that go round on it.
      float a = fract( atan( p.y, p.x ) * 0.4775 - uTime * 0.08 ), piece = smoothstep( 0.0, 0.12, a ) * ( 1.0 - smoothstep( 0.22, 0.34, a ) );
      solid = line( r - 0.86, 0.008 ) * ( 0.45 + 0.55 * piece );
      light = glow( r - 0.86, 0.03 ) * ( 0.16 + 0.3 * piece );
    } else {
      // Two arms that run round it, thick ahead and thin behind, and a dotted ring.
      vec2 q = turn( -uTime * 1.1 ) * p;
      float a = mod( atan( q.y, q.x ), 3.14159 ) / 3.14159, arm = 0.045 * a * step( 0.25, a );
      solid = arm > 0.0 ? line( r - 0.86, arm ) : 0.0;
      light = 0.5 * glow( r - 0.86, 0.05 ) * a * step( 0.2, a );
      float dots = abs( fract( atan( p.y, p.x ) * 2.8648 ) - 0.5 );
      solid = max( solid, line( r - 0.62, 0.03 ) * ( 1.0 - smoothstep( 0.2, 0.26, dots ) ) );
      light += 0.35 * exp( -r * r * 9.0 );
    }
    float inside = 1.0 - smoothstep( 0.92, 1.0, max( abs( p.x ), abs( p.y ) ) );
    solid *= uThere.x;
    light *= uThere.x * inside;
  } else if ( vAt.z < 1.5 ) {
    float up = vAt.y * 0.5 + 0.5, across = 1.0 - vAt.x * vAt.x, fade = pow( 1.0 - up, 1.3 ) * smoothstep( 0.0, 0.03, up );
    // Light that rises in it.
    float rises = 0.75 + 0.25 * sin( up * 26.0 - uTime * 3.0 );
    solid = 0.5 * smoothstep( 0.86, 1.0, across ) * fade * uThere.y;
    light = 0.75 * across * across * fade * rises * uThere.y;
  } else {
    vec4 b = texture2D( uBadges, vec2( ( mod( uSort, ${ACROSS.toFixed(1)} ) + vAt.x * 0.5 + 0.5 ) / ${ACROSS.toFixed(1)}, 1.0 - ( floor( uSort / ${ACROSS.toFixed(1)} ) + 0.5 - vAt.y * 0.5 ) / ${DOWN.toFixed(1)} ) );
    gl_FragColor = vec4( b.rgb * b.a, b.a ) * uThere.z * uAlpha;
    #include <colorspace_fragment>
    return;
  }
  // Lines cover what is behind them, and their glow only adds to it a little: it is seen on bright sand and at night.
  gl_FragColor = vec4( mix( uTint, vec3( 1.0 ), 0.18 ) * solid + uTint * light, solid * 0.95 + light * 0.45 ) * uAlpha;
  #include <colorspace_fragment>
}`;

const skin = (uniforms: Uniforms, covered: boolean): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  name: 'guide-mark', vertexShader, fragmentShader, uniforms: { ...uniforms, uAlpha: { value: covered ? COVERED : 1 } },
  transparent: true, depthWrite: false, depthTest: !covered, side: THREE.DoubleSide, fog: false,
  // The colours come with their share already in them.
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
});

interface Mark {
  readonly group: THREE.Group;
  readonly uniforms: Uniforms;
  readonly skins: readonly THREE.ShaderMaterial[];
  sign: Sign | null;
  /** 0..1: it has come. */
  there: number;
}

export interface MarkFrame {
  readonly aims: readonly Aim[];
  readonly her: Standing;
  /** The camera, in the scene. */
  readonly eye: Vec3;
  readonly dt: number;
}

const between = ([a, b]: readonly [number, number], v: number): number => Math.min(1, Math.max(0, (v - a) / (b - a)));

/** The same mark, though the thing may have moved by a hair. */
const stays = (a: Sign, b: Sign): boolean => a.pin !== undefined || b.pin !== undefined ? a.pin?.id === b.pin?.id : a.sort === b.sort && a.look === b.look && Math.hypot(a.at.wx - b.at.wx, a.at.wz - b.at.wz) < 1;

export class MarkView {
  readonly group = keepsColour(new THREE.Group());
  private readonly shape = shape();
  private readonly badges = badges();
  private readonly marks: readonly Mark[];
  private time = 0;
  private aims: readonly Aim[] = [];
  private signs: readonly Sign[] = [];

  constructor(private readonly heightAt: (at: WorldPoint) => number) {
    this.group.name = 'quest marks';
    this.marks = Array.from({ length: MOST_PINNED * 2 + 1 + MAPS.waypoints }, () => this.mark());
  }

  private mark(): Mark {
    const uniforms: Uniforms = {
      uTint: { value: new THREE.Color() }, uBadges: { value: this.badges }, uSort: { value: 0 }, uShape: { value: 0 }, uTime: { value: 0 }, uThere: { value: new THREE.Vector3() },
      uRing: { value: 1 }, uBeam: { value: new THREE.Vector2() }, uBadge: { value: new THREE.Vector2() }, uSlope: { value: new THREE.Vector2() },
    };
    const group = new THREE.Group(), skins = [skin(uniforms, true), skin(uniforms, false)];
    for (const [i, material] of skins.entries()) {
      const mesh = new THREE.Mesh(this.shape, material);
      mesh.name = 'quest mark';
      mesh.frustumCulled = false;
      mesh.renderOrder = 3 + i;
      group.add(mesh);
    }
    group.visible = false;
    this.group.add(group);
    return { group, uniforms, skins, sign: null, there: 0 };
  }

  /** Once a frame, when she and the camera are in their places. */
  update({ aims, her, eye, dt }: MarkFrame): void {
    // Whole turns of all that goes round, so that it can begin again without a jump.
    this.time = (this.time + dt) % (40 * Math.PI);
    if (aims !== this.aims) {
      this.aims = aims;
      this.signs = signsOf(aims);
    }
    // Each keeps the mark it has, wherever in the list it comes now.
    const { signs, marks } = this, taken = new Set(marks.map(({ sign }) => (sign === null ? undefined : signs.find((s) => stays(s, sign)))));
    const waiting = signs.filter((s) => !taken.has(s));
    for (const mark of marks) {
      const mine = mark.sign === null ? undefined : signs.find((s) => stays(s, mark.sign as Sign));
      this.show(mark, mine ?? (mark.there <= 0 ? waiting.shift() ?? null : null), her, eye, dt);
    }
  }

  private show(mark: Mark, sign: Sign | null, her: Standing, eye: Vec3, dt: number): void {
    const { group, uniforms: u } = mark;
    if (sign !== null) this.dress(mark, sign);
    mark.there = Math.min(1, Math.max(0, mark.there + (sign !== null ? dt : -dt) / COMES));
    if (mark.there <= 0) mark.sign = null;
    const now = mark.sign;
    if (now === null) {
      group.visible = false;
      return;
    }
    const { lx, lz } = toLocal(now.at), off = Math.hypot(eye.x - lx, eye.y - now.height, eye.z - lz), far = farTo(her, now);
    // One that she has gone past would lie right under the camera, as big as the picture.
    const seen = mark.there * (1 - between(GUIDE.reach, off)) * between(GUIDE.eye, off - now.round), clear = between(GUIDE.near, far - now.round);
    group.visible = seen > 0;
    if (!group.visible) return;
    const { look } = now, { has } = LOOKS[look];
    group.position.set(lx, now.height - (look === 'take' || look === 'high' ? now.round * 0.7 : 0), lz);
    const { ring, beam, badge, share } = GUIDE;
    u.uTime.value = this.time;
    // The line round a hole is on its rim, however far off.
    u.uRing.value = look === 'mouth' ? now.round * 1.08 : look === 'pin' ? Math.max(0.3 + now.round * 1.2, share.ring * off) : Math.max(ring + now.round, share.ring * off * (look === 'foot' ? 1.6 : 1));
    u.uBeam.value.set(Math.max(beam[0], share.beam * off), Math.max(beam[1] + 0.12 * off, now.up));
    const half = Math.max(badge, share.badge * off);
    u.uBadge.value.set(half, now.round * 1.7 + 0.25 + half * 1.1);
    // From close by the beam is a haze before everything, and the ring is what counts.
    u.uThere.value.set(seen * has[0] * (0.35 + 0.65 * clear), seen * has[1] * clear * (0.25 + 0.75 * between([10, 60], off)), seen * has[2] * clear);
  }

  private dress(mark: Mark, sign: Sign): void {
    const { uniforms: u } = mark;
    if (mark.sign === sign) return;
    mark.sign = sign;
    u.uTint.value.set(sign.pin !== undefined ? WAYPOINT_TINT : TINTS[sign.sort]);
    u.uSort.value = badgeOf(sign);
    u.uShape.value = LOOKS[sign.look].ring;
    // High up there is no ground to lie on.
    const { wx, wz } = sign.at, d = GUIDE.ring, h = (x: number, z: number): number => this.heightAt({ wx: wx + x, wz: wz + z } as WorldPoint);
    if (Math.abs(h(0, 0) - sign.height) > 2) u.uSlope.value.set(0, 0);
    else u.uSlope.value.set((h(d, 0) - h(-d, 0)) / (2 * d), (h(0, d) - h(0, -d)) / (2 * d));
  }

  dispose(): void {
    this.group.removeFromParent();
    this.shape.dispose();
    this.badges.dispose();
    for (const { skins } of this.marks) for (const s of skins) s.dispose();
  }
}
