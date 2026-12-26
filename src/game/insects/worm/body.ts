/**
 * THE WORM'S BODY, worked out and not modelled: a tube of rings, as an earthworm is. How thick it is from head to tail, its
 * grooves, the belt a grown one has (three rings grown together, smooth and pale: rings 14 to 16 of Amynthas, the worm under
 * Kauaʻi's leaves), and its colours, dark above and pale below. One set of points for every worm and for all its lighter
 * shapes, which only leave points out.
 *
 * In the model it lies straight along z, its head at 0, in cm, as big as the worm of the species table. Its joints are laid
 * by `crawl.ts`; every point hangs on the two it lies between, so the skin follows them without a crease.
 */
import * as THREE from 'three';
import { hash01 } from '../../../engine/fauna/motion';
import { WORM } from '../../settings';

/** Where the first ring begins and the last one ends: in front of and behind them it is only rounded off. Shares of its length. */
const FIRST = 0.008, LAST = 0.994;
/** How deep the grooves are, a share of how thick it is. */
const GROOVE = 0.055;
/** Points along each ring, from groove to groove. */
const STEPS = [0, 0.2, 0.5, 0.8];
/** How many times the skin's pictures go round it, and how many rings there are on one. */
export const ROUND = 4, RINGS = 4;

const smooth = (lo: number, hi: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** How thick it is so far down its length, 0..1: its radius without the grooves, cm. */
export function radiusAt(s: number): number {
  const { thick } = WORM, head = mix(0.5, 1, smooth(0, 0.1, s)), tail = mix(1, 0.5, smooth(0.86, 1, s));
  const front = s < FIRST * 2 ? Math.sqrt(Math.max(0, 1 - (1 - s / (FIRST * 2)) ** 2)) : 1, end = s > 0.985 ? Math.sqrt(Math.max(0, 1 - ((s - 0.985) / 0.015) ** 2)) : 1;
  return thick * head * tail * front * end;
}

/** Which ring that is, and how far into it: 3.5 is the middle of the fourth. */
export const ringAt = (s: number): number => ((s - FIRST) / (LAST - FIRST)) * WORM.segments;
const placeOf = (ring: number): number => FIRST + (ring / WORM.segments) * (LAST - FIRST);
const inBelt = (ring: number): number => smooth(WORM.belt - 1.05, WORM.belt - 0.9, ring) * (1 - smooth(WORM.belt + 1.9, WORM.belt + 2.05, ring));

/** 1 on a ring's back .. less in the groove before it. The belt has none. */
function bulge(ring: number): number {
  if (ring <= 0 || ring >= WORM.segments) return 1 - GROOVE;
  const u = ring - Math.floor(ring);
  return 1 - GROOVE * ((1 + Math.cos(u * Math.PI * 2)) / 2) ** 4 * (1 - inBelt(ring));
}

const BACK = new THREE.Color(0x8a4d42), BELLY = new THREE.Color(0xdba695), BELT = new THREE.Color(0xd9b091), FRONT = new THREE.Color(0x6a3335), VEIN = new THREE.Color(0x55232a);

/** Its colour there. `up`: 1 along its back .. -1 under its belly. */
export function colourAt(s: number, up: number, out: THREE.Color): THREE.Color {
  const ring = ringAt(s), belt = inBelt(ring), own = hash01(Math.floor(ring), 7) - 0.5;
  out.copy(BELLY).lerp(BACK, smooth(-0.55, 0.45, up));
  // The front is darkest, the tail lets a little light through.
  out.lerp(FRONT, 0.55 * (1 - smooth(0.02, 0.12, s)) * smooth(-0.6, 0.3, up));
  out.lerp(BELLY, 0.25 * smooth(0.8, 1, s));
  // The big vein along its back.
  out.lerp(VEIN, 0.45 * smooth(0.965, 0.995, up) * (1 - belt));
  out.lerp(BELT, 0.8 * belt);
  return out.multiplyScalar((1 + own * 0.14) * (0.72 + 0.28 * smooth(1 - GROOVE, 1 - GROOVE * 0.4, bulge(ring))));
}

/** A cut end is round and smooth, and a little paler than the skin: linear, and how far it stands out, a share of how thick the worm is there. */
const FLESH = new THREE.Color(0xd8a594), STANDS = 0.42;
/** The most ends one worm shows. */
export const MOST_ENDS = 10;

/** The rounded ends of what is left of a worm, as many as there can be, each on a joint of its own: 1 wide, z out of it. With everything a worm's own points have, so that the same skin fits. */
export function wormEnds(): THREE.BufferGeometry {
  const rings = 5, sides = 16, position: number[] = [], normal: number[] = [], uv: number[] = [], colour: number[] = [], joint: number[] = [], weight: number[] = [], index: number[] = [];
  for (let end = 0; end < MOST_ENDS; end += 1) {
    const first = position.length / 3;
    for (let k = 0; k <= rings; k += 1) {
      for (let i = 0; i <= sides; i += 1) {
        const a = (i / sides) * Math.PI * 2, b = (k / rings) * Math.PI * 0.5, x = Math.cos(a) * Math.cos(b), y = Math.sin(a) * Math.cos(b), z = Math.sin(b), l = Math.hypot(x * STANDS, y * STANDS, z), shade = 0.82 + 0.18 * z;
        position.push(x, y, z * STANDS);
        normal.push((x * STANDS) / l, (y * STANDS) / l, z / l);
        // Between a groove and the row of bristles, where the skin is smooth.
        uv.push(0.3 + x * 0.05, 0.06 + y * 0.02);
        colour.push(FLESH.r * shade, FLESH.g * shade, FLESH.b * shade);
        joint.push(end, 0, 0, 0);
        weight.push(1, 0, 0, 0);
        if (k === rings || i === sides) continue;
        const o = first + k * (sides + 1) + i, p = o + sides + 1;
        index.push(o, o + 1, p, o + 1, p + 1, p);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', colour, 3], ['skinWeight', weight, 4]] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  geometry.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(joint, 4));
  geometry.setIndex(index);
  return geometry;
}

export interface WormShapes {
  /** The whole shape, and lighter ones. */
  readonly levels: readonly THREE.BufferGeometry[];
  /** For a skeleton: where each joint is at rest, the other way round. */
  readonly inverses: readonly THREE.Matrix4[];
}

export function wormShapes(): WormShapes {
  const { long, joints, segments, sides } = WORM, around = sides + 1;
  const places: number[] = [0, 0.0008, 0.0028, 0.0055];
  /** The rows of points that stand on the middle of a ring. */
  const middles: number[] = [];
  for (let ring = 0; ring < segments; ring += 1) {
    for (const u of STEPS) {
      if (u === 0.5) middles.push(places.length);
      places.push(placeOf(ring + u));
    }
  }
  places.push(LAST, 0.9965, 0.9988, 1);
  const rows = places.length, position = new Float32Array(rows * around * 3), normal = new Float32Array(rows * around * 3), uv = new Float32Array(rows * around * 2), colour = new Float32Array(rows * around * 3);
  const joint = new Uint8Array(rows * around * 4), weight = new Float32Array(rows * around * 4), tint = new THREE.Color();
  const thickAt = (s: number): number => radiusAt(s) * bulge(ringAt(s));
  places.forEach((s, row) => {
    const r = thickAt(s), d = 0.0004, a = Math.max(0, s - d), b = Math.min(1, s + d), lean = (thickAt(b) - thickAt(a)) / ((b - a) * long);
    const on = Math.min(joints - 2, Math.floor(s * (joints - 1))), far = s * (joints - 1) - on;
    for (let side = 0; side < around; side += 1) {
      const o = row * around + side, angle = (side / sides) * Math.PI * 2 - Math.PI / 2, cos = Math.cos(angle), up = Math.sin(angle);
      position.set([cos * r, up * r, s * long], o * 3);
      const l = Math.hypot(1, lean), tip = r < 1e-6;
      normal.set(tip ? [0, 0, s < 0.5 ? -1 : 1] : [cos / l, up / l, -lean / l], o * 3);
      uv.set([(side / sides) * ROUND, ringAt(s) / RINGS], o * 2);
      colourAt(s, up, tint).toArray(colour, o * 3);
      joint.set([on, on + 1, 0, 0], o * 4);
      weight.set([1 - far, far, 0, 0], o * 4);
    }
  });
  const weave = (some: readonly number[], every: number): number[] => {
    const out: number[] = [];
    for (let i = 0; i + 1 < some.length; i += 1) {
      for (let side = 0; side < sides; side += every) {
        const a = some[i] * around + side, b = a + every, c = some[i + 1] * around + side, d = c + every;
        out.push(a, b, c, b, d, c);
      }
    }
    return out;
  };
  const last = rows - 1, thinned = (every: number): number[] => [0, 2, ...middles.filter((_, i) => i % every === 0), last - 2, last];
  const shade = weave(thinned(2), 1), lists = [weave(places.map((_, i) => i), 1), weave(thinned(1), 2), weave(thinned(4), 2)];
  const attributes: Record<string, THREE.BufferAttribute> = {
    position: new THREE.BufferAttribute(position, 3), normal: new THREE.BufferAttribute(normal, 3), uv: new THREE.BufferAttribute(uv, 2), color: new THREE.BufferAttribute(colour, 3),
    skinIndex: new THREE.BufferAttribute(joint, 4), skinWeight: new THREE.BufferAttribute(weight, 4),
  };
  const levels = lists.map((list) => {
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array([...list, ...shade]), 1));
    geometry.setDrawRange(0, list.length);
    // For `castShade`: which of the triangles throw the shadow.
    geometry.userData.shade = { seen: list.length, count: shade.length };
    return geometry;
  });
  return { levels, inverses: Array.from({ length: joints }, (_, i) => new THREE.Matrix4().makeTranslation(0, 0, (-i / (joints - 1)) * long)) };
}
