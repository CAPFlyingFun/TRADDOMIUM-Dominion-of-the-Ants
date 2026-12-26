/**
 * THE MARKS IN THE WORLD, over what the guide has found: a ring on the ground, a beam that is seen over the grass from far
 * off, and a badge with the picture of what is there. Each sort has its colour, the same as on the compass, and what is to
 * be done there its own ring: jaws that close for something to take, honeycomb for a place to go to, two arms going round
 * for something to climb.
 *
 * A mark leads her there and then makes way: right beside it she sees the thing itself. What stands before it covers most
 * of it but not all, so she isn't lost behind a leaf.
 *
 * One small shape for all of them, drawn twice for each: as much as can be seen of it, and faintly all of it.
 */
import * as THREE from 'three';
import type { WorldPoint } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import { hexagon, ICONS } from '../controls/icons';
import { MOST_PINNED } from '../controls/pins';
import { GUIDE } from '../settings';
import type { Vec3 } from '../vec';
import { farTo, TINTS, type Aim, type MarkShape, type Sort, type Standing } from './aims';

const SORTS: readonly Sort[] = ['water', 'food', 'seed', 'climb'];
const SHAPES: Readonly<Record<MarkShape, number>> = { take: 0, go: 1, top: 2 };
/** Dots to a badge, both ways. */
const DOTS = 128;
/** How much of a mark is seen through what covers it. */
const COVERED = 0.3;
/** Seconds it takes to come and to go. */
const COMES = 0.35;

// ---- The badges ------------------------------------------------------------------

/** One of `ICONS`, drawn into a square. */
function drawIcon(c: CanvasRenderingContext2D, svg: string, x: number, y: number, size: number, tint: string): void {
  c.save();
  c.translate(x, y);
  c.scale(size / 24, size / 24);
  c.lineCap = c.lineJoin = 'round';
  for (const [tag] of svg.matchAll(/<path [^>]*>/g)) {
    const is = (name: string): string | null => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1] ?? null, path = new Path2D(is('d') ?? ''), colour = (v: string | null): string => (v === null || v === 'currentColor' ? tint : v);
    c.globalAlpha = Number(is('opacity') ?? is('stroke-opacity') ?? 1);
    if (is('fill') !== 'none') {
      c.fillStyle = colour(is('fill'));
      c.fill(path);
    }
    if (is('stroke') !== null) {
      c.strokeStyle = colour(is('stroke'));
      c.lineWidth = Number(is('stroke-width') ?? 1);
      c.stroke(path);
    }
  }
  c.restore();
}

/** All of them side by side: a plate like the buttons', a rim and a point in its colour, and what is there. */
function badges(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  canvas.width = DOTS * SORTS.length;
  canvas.height = DOTS;
  if (c !== null) SORTS.forEach((sort, i) => {
    const tint = TINTS[sort], wide = DOTS * 0.68, high = DOTS * 0.76, left = i * DOTS + (DOTS - wide) / 2, top = DOTS * 0.03;
    c.save();
    c.translate(left, top);
    const plate = new Path2D(hexagon(wide, high));
    c.fillStyle = 'rgba(26, 17, 10, 0.86)';
    c.fill(plate);
    c.strokeStyle = tint;
    c.lineWidth = DOTS * 0.045;
    c.stroke(plate);
    c.restore();
    c.fillStyle = tint;
    c.beginPath();
    c.moveTo(i * DOTS + DOTS * 0.4, DOTS * 0.83);
    c.lineTo(i * DOTS + DOTS * 0.5, DOTS * 0.87);
    c.lineTo(i * DOTS + DOTS * 0.6, DOTS * 0.83);
    c.lineTo(i * DOTS + DOTS * 0.5, DOTS * 0.99);
    c.fill();
    const size = DOTS * 0.42;
    drawIcon(c, ICONS[sort], i * DOTS + (DOTS - size) / 2, top + (high - size) / 2, size, tint);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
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
    vec4 b = texture2D( uBadges, vec2( ( uSort + vAt.x * 0.5 + 0.5 ) / ${SORTS.length.toFixed(1)}, vAt.y * 0.5 + 0.5 ) );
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
  aim: Aim | null;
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

export class MarkView {
  readonly group = new THREE.Group();
  private readonly shape = shape();
  private readonly badges = badges();
  private readonly marks: readonly Mark[];
  private time = 0;

  constructor(private readonly heightAt: (at: WorldPoint) => number) {
    this.group.name = 'quest marks';
    this.marks = Array.from({ length: MOST_PINNED }, () => this.mark());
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
    return { group, uniforms, skins, aim: null, there: 0 };
  }

  /** Once a frame, when she and the camera are in their places. */
  update({ aims, her, eye, dt }: MarkFrame): void {
    // Whole turns of all that goes round, so that it can begin again without a jump.
    this.time = (this.time + dt) % (40 * Math.PI);
    this.marks.forEach((mark, i) => {
      const aim = i < aims.length ? aims[i] : null;
      // Two that lead through the same mouth share one mark.
      const twice = aim !== null && aims.findIndex((a) => Math.hypot(a.at.wx - aim.at.wx, a.at.wz - aim.at.wz) < 0.5) < i;
      this.show(mark, twice ? null : aim, her, eye, dt);
    });
  }

  private show(mark: Mark, aim: Aim | null, her: Standing, eye: Vec3, dt: number): void {
    const { group, uniforms: u } = mark;
    // Another one: this one goes first.
    const stays = aim !== null && mark.aim !== null && aim.sort === mark.aim.sort && aim.shape === mark.aim.shape && Math.hypot(aim.at.wx - mark.aim.at.wx, aim.at.wz - mark.aim.at.wz) < 1;
    if (stays || (mark.there <= 0 && aim !== null)) this.dress(mark, aim as Aim);
    mark.there = Math.min(1, Math.max(0, mark.there + (stays || mark.aim === aim ? dt : -dt) / COMES));
    if (mark.there <= 0) mark.aim = null;
    const now = mark.aim;
    if (now === null) {
      group.visible = false;
      return;
    }
    const { lx, lz } = toLocal(now.at), off = Math.hypot(eye.x - lx, eye.y - now.height, eye.z - lz), far = farTo(her, now);
    // One that she has gone past would lie right under the camera, as big as the picture.
    const seen = mark.there * (1 - between(GUIDE.reach, off)) * between(GUIDE.eye, off - now.round), clear = between(GUIDE.near, far - now.round);
    group.visible = seen > 0;
    if (!group.visible) return;
    group.position.set(lx, now.height - (now.shape === 'take' ? now.round * 0.7 : 0), lz);
    const { ring, beam, badge, share } = GUIDE;
    u.uTime.value = this.time;
    u.uRing.value = Math.max(ring + now.round, share.ring * off);
    u.uBeam.value.set(Math.max(beam[0], share.beam * off), beam[1] + 0.12 * off);
    const half = Math.max(badge, share.badge * off);
    u.uBadge.value.set(half, now.round * 1.7 + 0.25 + half * 1.1);
    // From close by the beam is a haze before everything, and the ring is what counts.
    u.uThere.value.set(seen * (0.35 + 0.65 * clear), seen * clear * (0.25 + 0.75 * between([10, 60], off)), seen * clear);
  }

  private dress(mark: Mark, aim: Aim): void {
    const { uniforms: u } = mark;
    if (mark.aim === aim) return;
    mark.aim = aim;
    u.uTint.value.set(TINTS[aim.sort]);
    u.uSort.value = SORTS.indexOf(aim.sort);
    u.uShape.value = SHAPES[aim.shape];
    // On top of a blade there is no ground to lie on.
    const { wx, wz } = aim.at, d = GUIDE.ring, h = (x: number, z: number): number => this.heightAt({ wx: wx + x, wz: wz + z } as WorldPoint);
    if (aim.shape === 'top' || Math.abs(h(0, 0) - aim.height) > 2) u.uSlope.value.set(0, 0);
    else u.uSlope.value.set((h(d, 0) - h(-d, 0)) / (2 * d), (h(0, d) - h(0, -d)) / (2 * d));
  }

  dispose(): void {
    this.group.removeFromParent();
    this.shape.dispose();
    this.badges.dispose();
    for (const { skins } of this.marks) for (const s of skins) s.dispose();
  }
}
