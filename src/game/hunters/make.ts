/**
 * BODIES OUT OF NUMBERS: what the spider and the beetle are put together from. Everything on them is one of four things: a round shape that runs from a front to an end (`loft`), a ball, a thorn, or a hair. Each is told as a
 * function, so it can be made with many points for close by and with few for farther off, and is the same shape: that is how a lighter one comes about here. Which way every point faces is worked out from the same function.
 *
 * A point hangs on one joint and no more. Insects and spiders are stiff pieces with joints between them, and so are these.
 *
 * IT IS TOLD FIRST AND MADE AFTERWARDS (`work`), a row of points and a few hairs at a time, so that whoever has it made can stop anywhere (`steps.ts`).
 *
 * WHAT A POINT KNOWS, beside its colour (`aLook`, four numbers from 0 to 1): which of the skin's two reliefs it wears, how it shines, how much of the second colour there is (a spider's white hair, the dust on a beetle), and
 * how far from head to end of the body it is, for what is eaten of a dead one (`skin.ts`). That last is 0 on everything that isn't the trunk. All a point knows takes 44 bytes.
 *
 * Pure but for three's geometry.
 */
import * as THREE from 'three';
import { stableHash } from '../../engine/world/random';
import { normalize, set, v3, type Vec3 } from '../vec';
import type { Rig } from './rig';
import type { Steps } from './steps';

export interface Paint {
  r: number;
  g: number;
  b: number;
  /** 0 the first relief .. 1 the second. */
  relief: number;
  /** 0 dull .. 1 wet. */
  gloss: number;
  /** How much of the second colour. */
  second: number;
}

/** What it looks like somewhere: `v` along the shape, `a` round it, `p` where that is while the animal stands, and `n` the way out. */
export type Painter = (out: Paint, v: number, a: number, p: Readonly<Vec3>, n: Readonly<Vec3>) => void;

export interface Loft {
  /** The joint it hangs on. */
  readonly on: number;
  /** Where a point of it is: `v` 0 its front .. 1 its end, `a` round it from its left over its back, rad. In the animal's frame while it stands, or, with `own`, in the joint's own three ways. */
  readonly at: (out: Vec3, v: number, a: number) => void;
  readonly own?: boolean;
  /** Points along it and round it, for the finest. */
  readonly rows: number;
  readonly sides: number;
  /** Where along it the rows are, for a number from 0 to 1. Left out: closer together at both ends. */
  readonly spaced?: (t: number) => number;
  /** Where round it the points are, 0..1 of the way round, beginning under its belly. Left out: evenly. */
  readonly angles?: readonly number[];
  /** Or so much closer together under its belly than on its back, on the lighter shapes too: 0 evenly .. 1. */
  readonly crowds?: number;
  /** How big one of the skin's pictures is on it, cm: they are laid out from the middle of its back, true to size, and meet under its belly. Or, with two numbers, how often they go round it and along it: then a groove runs from end to end. */
  readonly tile: number | readonly [number, number];
  readonly paint: Painter;
  /** Part of the trunk: what is eaten of that shows on it. */
  readonly trunk?: boolean;
  /** So many times as fine as everything else on a lighter shape, for what has its marks in its points. Left out: once. */
  readonly keeps?: number;
  /** It is a pipe, open at both ends: on the lightest shapes those two are all there is of it. */
  readonly pipe?: boolean;
}

export interface Hairs {
  readonly many: number;
  /** How long and how wide at the root, cm. */
  readonly long: number;
  readonly wide: number;
  /** 0 straight out .. 1 flat along the skin, toward its end. Less than 0: toward its front. */
  readonly lies: number;
  /** Where there are any, 0..1. Left out: everywhere. */
  readonly where?: (v: number, a: number, p: Readonly<Vec3>) => number;
  readonly paint: Painter;
  readonly seed: number;
  /** Seen from farther off as well: so few of them are left at each step (`fine`). */
  readonly keeps?: boolean;
}

const TURN = Math.PI * 2;
/** Under this a shape is only ever seen from so far off that a leg with three sides is as good as one with four. */
const FAR_OFF = 0.08;
/** Where round a shape its points begin: under its belly. */
const BELOW = -Math.PI / 2;
const MAGNIFIED = 1000;
const EVEN = (t: number): number => t;
const ENDS = (t: number): number => 0.45 * t + 0.55 * (0.5 - 0.5 * Math.cos(Math.PI * t));

/** Where in a picture a hair is: always at the same spot. */
const CALM = [0.5, 0.5] as const;
/** So many hairs are made at a stretch. */
const TUFT = 12;

type Numbers = Float64Array | Float32Array | Uint32Array | Uint8Array;

/** A list of numbers that has room for more, and is copied in one go. */
class Grows<T extends Numbers> {
  length = 0;

  constructor(public all: T) {}

  /** Room for `n` more. */
  room(n: number): void {
    if (this.length + n <= this.all.length) return;
    const more = new (this.all.constructor as new (length: number) => T)(Math.max(this.length + n, this.all.length * 2));
    more.set(this.all.subarray(0, this.length));
    this.all = more;
  }

  get done(): T {
    return this.all.subarray(0, this.length) as T;
  }
}

export class Make {
  private readonly position = new Grows(new Float64Array(3072));
  private readonly normal = new Grows(new Float32Array(3072));
  private readonly uv = new Grows(new Float64Array(2048));
  private readonly colour = new Grows(new Float32Array(3072));
  private readonly look = new Grows(new Uint8Array(4096));
  private readonly joint = new Grows(new Uint8Array(1024));
  private readonly index = new Grows(new Uint32Array(6144));
  private readonly paint: Paint = { r: 0, g: 0, b: 0, relief: 0, gloss: 0, second: 0 };
  /** What has been told and isn't made yet, in the order it was told in. */
  private readonly told: (() => Steps<void>)[] = [];

  /** `rest`: its joints as it stands. `fine`: 1 everything there is, and less for a lighter one. `front`, `end`: from where to where its trunk goes, along z. */
  constructor(private readonly rest: Rig, readonly fine: number, private readonly front: number, private readonly end: number) {}

  get triangles(): number {
    return this.index.length / 3;
  }

  private put(on: number, p: Readonly<Vec3>, n: Readonly<Vec3>, u: number, v: number, trunk: boolean): number {
    const { paint, position, normal, uv, colour, look, joint } = this, along = trunk ? Math.min(1, Math.max(0.01, (this.front - p.z) / (this.front - this.end))) : 0, i = joint.length;
    position.room(3);
    normal.room(3);
    uv.room(2);
    colour.room(3);
    look.room(4);
    joint.room(1);
    position.all.set([p.x, p.y, p.z], i * 3);
    normal.all.set([n.x, n.y, n.z], i * 3);
    uv.all[i * 2] = u;
    uv.all[i * 2 + 1] = v;
    colour.all.set([paint.r, paint.g, paint.b], i * 3);
    look.all.set([byte(paint.relief), byte(paint.gloss), byte(paint.second), byte(along)], i * 4);
    joint.all[i] = on;
    position.length = normal.length = colour.length = i * 3 + 3;
    uv.length = i * 2 + 2;
    look.length = i * 4 + 4;
    joint.length = i + 1;
    return i;
  }

  private face(a: number, b: number, c: number): void {
    const { index } = this;
    index.room(3);
    index.all[index.length] = a;
    index.all[index.length + 1] = b;
    index.all[index.length + 2] = c;
    index.length += 3;
  }

  /** Everything that has been told, made. */
  *work(): Steps<void> {
    for (const does of this.told.splice(0)) yield* does();
  }

  /** A point of a shape where the animal stands, and the way out there. */
  private spot({ on, at, own }: Loft, v: number, a: number, p: Vec3, n: Vec3): void {
    // At the very ends there is no way round, so the way out is asked for a little before that.
    const w = Math.min(0.996, Math.max(0.004, v)), d = 0.0015;
    at(ahead, Math.min(1, w + d), a);
    at(behind, Math.max(0, w - d), a);
    at(left, w, a + 0.01);
    at(right, w, a - 0.01);
    // On a small ball these are next to nothing, and have to be told from nothing.
    const ux = (ahead.x - behind.x) * MAGNIFIED, uy = (ahead.y - behind.y) * MAGNIFIED, uz = (ahead.z - behind.z) * MAGNIFIED, vx = (left.x - right.x) * MAGNIFIED, vy = (left.y - right.y) * MAGNIFIED, vz = (left.z - right.z) * MAGNIFIED;
    set(n, uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    normalize(n);
    at(p, v, a);
    if (own === true) this.stand(on, p, n);
  }

  /** From a joint's own three ways to the animal's, as it stands. */
  private stand(on: number, p: Vec3, n: Vec3): void {
    const { r, p: at } = this.rest, o = on * 9, k = on * 3;
    set(p, at[k] + r[o] * p.x + r[o + 3] * p.y + r[o + 6] * p.z, at[k + 1] + r[o + 1] * p.x + r[o + 4] * p.y + r[o + 7] * p.z, at[k + 2] + r[o + 2] * p.x + r[o + 5] * p.y + r[o + 8] * p.z);
    set(n, r[o] * n.x + r[o + 3] * n.y + r[o + 6] * n.z, r[o + 1] * n.x + r[o + 4] * n.y + r[o + 7] * n.z, r[o + 2] * n.x + r[o + 5] * n.y + r[o + 8] * n.z);
  }

  loft(l: Loft): void {
    this.told.push(() => this.lofted(l));
  }

  private *lofted(l: Loft): Steps<void> {
    const { fine } = this, spaced = l.spaced ?? ENDS, thin = Math.min(1, Math.sqrt(fine * (l.keeps ?? 1))), least = fine < FAR_OFF ? 3 : 4, rows = Math.max(l.pipe === true ? least - 2 : least - 1, Math.round(l.rows * thin)), sides = Math.max(least, Math.round(l.sides * thin));
    const angles = l.angles !== undefined && fine >= 1 ? l.angles : Array.from({ length: sides + 1 }, (_, i) => (l.crowds === undefined ? i / sides : i / sides - (l.crowds * Math.sin((i / sides) * TURN)) / TURN)), around = angles.length, first = this.joint.length;
    // Which side out is, is asked once, in the middle of it: a shape may be told either way round.
    this.spot(l, 0.5, 0.3, here, out);
    l.at(middle, 0.5, 0.3 + Math.PI);
    if (l.own === true) this.stand(l.on, middle, set(spare, 0, 0, 1));
    const flip = (here.x - middle.x) * out.x + (here.y - middle.y) * out.y + (here.z - middle.z) * out.z < 0;
    const { tile } = l, back = angles.reduce((best, t, i) => (Math.abs(t - 0.5) < Math.abs(angles[best] - 0.5) ? i : best), 0);
    let gone = 0;
    for (let j = 0; j <= rows; j += 1) {
      const v = spaced(j / rows), row = this.joint.length;
      for (const t of angles) {
        const a = t * TURN + BELOW;
        this.spot(l, v, a, here, out);
        if (flip) set(out, -out.x, -out.y, -out.z);
        l.paint(this.paint, v, a, here, out);
        this.put(l.on, here, out, typeof tile === 'number' ? 0 : t * tile[0], typeof tile === 'number' ? 0 : v * tile[1], l.trunk === true);
      }
      if (typeof tile === 'number') {
        const position = this.position.all, uv = this.uv.all, apart = (p: number, q: number): number => Math.hypot(position[p * 3] - position[q * 3], position[p * 3 + 1] - position[q * 3 + 1], position[p * 3 + 2] - position[q * 3 + 2]);
        if (j > 0) gone += apart(row + back, row + back - around) / tile;
        for (let i = back + 1; i < around; i += 1) uv[(row + i) * 2] = uv[(row + i - 1) * 2] + apart(row + i, row + i - 1) / tile;
        for (let i = back - 1; i >= 0; i -= 1) uv[(row + i) * 2] = uv[(row + i + 1) * 2] - apart(row + i, row + i + 1) / tile;
        for (let i = 0; i < around; i += 1) uv[(row + i) * 2 + 1] = gone;
      }
      yield;
    }
    const position = this.position.all, far = (a: number, b: number): boolean => Math.abs(position[a * 3] - position[b * 3]) + Math.abs(position[a * 3 + 1] - position[b * 3 + 1]) + Math.abs(position[a * 3 + 2] - position[b * 3 + 2]) > 1e-7;
    const face = (a: number, b: number, c: number): void => {
      if (far(a, b) && far(b, c) && far(c, a)) flip ? this.face(a, c, b) : this.face(a, b, c);
    };
    for (let j = 0; j < rows; j += 1) {
      for (let i = 0; i + 1 < around; i += 1) {
        const a = first + j * around + i, b = a + 1, c = a + around, d = c + 1;
        face(a, c, b);
        face(b, c, d);
      }
    }
    yield;
  }

  /** A ball, or an egg: `r` its half sizes. In the joint's own three ways with `own`. `until`: so much of the way from its front to its end there is of it: an eye has no back, or that would be seen from inside a shell that is open. */
  ball(on: number, at: readonly number[], r: readonly number[], sides: number, paint: Painter, { own = false, trunk = false, tile = 0.2, until = 1 } = {}): void {
    this.loft({
      on, own, trunk, rows: Math.max(4, Math.round((sides * until) / 2)), sides, tile, spaced: EVEN, paint,
      at: (p, v, a) => {
        const s = Math.sin(v * until * Math.PI);
        set(p, at[0] + r[0] * s * Math.cos(a), at[1] + r[1] * s * Math.sin(a), at[2] + r[2] * Math.cos(v * until * Math.PI));
      },
    });
  }

  /** A thorn with three sides, from one point to another, bent by `bend` at half its way. */
  thorn(on: number, from: Readonly<Vec3>, to: Readonly<Vec3>, wide: number, paint: Painter, { own = false, trunk = false, bend = null as Readonly<Vec3> | null } = {}): void {
    const mx = (from.x + to.x) / 2 + (bend?.x ?? 0), my = (from.y + to.y) / 2 + (bend?.y ?? 0), mz = (from.z + to.z) / 2 + (bend?.z ?? 0);
    this.loft({
      on, own, trunk, rows: bend === null ? 2 : 4, sides: 4, tile: 0.2, spaced: EVEN, paint,
      at: (p, v, a) => {
        const u = 1 - v, x = u * u * from.x + 2 * u * v * mx + v * v * to.x, y = u * u * from.y + 2 * u * v * my + v * v * to.y, z = u * u * from.z + 2 * u * v * mz + v * v * to.z;
        normalize(set(ahead2, to.x - from.x, to.y - from.y, to.z - from.z));
        if (Math.abs(ahead2.y) < 0.9) normalize(set(side2, ahead2.z, 0, -ahead2.x));
        else normalize(set(side2, 0, ahead2.z, -ahead2.y));
        const r = wide * (1 - v * 0.97), ux = ahead2.y * side2.z - ahead2.z * side2.y, uy = ahead2.z * side2.x - ahead2.x * side2.z, uz = ahead2.x * side2.y - ahead2.y * side2.x, c = Math.cos(a) * r, s = Math.sin(a) * r;
        set(p, x + side2.x * c + ux * s, y + side2.y * c + uy * s, z + side2.z * c + uz * s);
      },
    });
  }

  /** Hair on a shape: one narrow triangle each. They are lit like the skin they grow out of, or every one of them would glitter by itself. */
  hairs(l: Loft, h: Hairs): void {
    this.told.push(() => this.haired(l, h));
  }

  private *haired(l: Loft, h: Hairs): Steps<void> {
    const { fine } = this, share = fine >= 1 ? 1 : h.keeps === true ? fine * 0.8 : fine > 0.3 ? fine * 0.55 : 0, many = Math.round(h.many * share), wider = share > 0 ? Math.min(2.2, 1 / Math.sqrt(share)) : 1;
    this.spot(l, 0.5, 0.3, here, out);
    l.at(middle, 0.5, 0.3 + Math.PI);
    if (l.own === true) this.stand(l.on, middle, set(spare, 0, 0, 1));
    const flip = (here.x - middle.x) * out.x + (here.y - middle.y) * out.y + (here.z - middle.z) * out.z < 0;
    for (let i = 0; i < many; i += 1) {
      if (i % TUFT === TUFT - 1) yield;
      // Spread evenly, and yet in no pattern.
      const v = 0.03 + 0.94 * ((i * 0.754877666 + stableHash(h.seed, 0, 5)) % 1), a = ((i * 0.569840291 + stableHash(h.seed, 0, 6)) % 1) * TURN, own = (n: number): number => stableHash(h.seed, i, n);
      this.spot(l, v, a, here, out);
      if (flip) set(out, -out.x, -out.y, -out.z);
      if (h.where !== undefined && h.where(v, a, here) <= own(1)) continue;
      // Toward the end of the shape, along its skin.
      l.at(ahead2, Math.min(1, v + 0.02), a);
      if (l.own === true) this.stand(l.on, ahead2, set(spare, 0, 0, 1));
      normalize(set(ahead2, ahead2.x - here.x, ahead2.y - here.y, ahead2.z - here.z), v3(0, 0, -1));
      set(side2, out.y * ahead2.z - out.z * ahead2.y, out.z * ahead2.x - out.x * ahead2.z, out.x * ahead2.y - out.y * ahead2.x);
      const lies = Math.max(-0.97, Math.min(0.97, h.lies * (0.75 + 0.5 * own(2)))), sways = (own(3) - 0.5) * 0.7, up = Math.sqrt(1 - lies * lies), long = h.long * (0.6 + 0.8 * own(4)), w = h.wide * 0.5 * wider;
      const dx = out.x * up + ahead2.x * lies + side2.x * sways, dy = out.y * up + ahead2.y * lies + side2.y * sways, dz = out.z * up + ahead2.z * lies + side2.z * sways;
      h.paint(this.paint, v, a, here, out);
      const trunk = l.trunk === true, turn = own(7) * Math.PI, c = Math.cos(turn) * w, s = Math.sin(turn) * w;
      // Its root is a little in the skin, and its flat side looks anywhere, so that some of them are always seen broad.
      const bx = side2.x * c + ahead2.x * s, by = side2.y * c + ahead2.y * s, bz = side2.z * c + ahead2.z * s, first = this.joint.length, root = 0.004;
      set(spare, here.x - out.x * root + bx, here.y - out.y * root + by, here.z - out.z * root + bz);
      this.put(l.on, spare, out, CALM[0], CALM[1], trunk);
      set(spare, here.x - out.x * root - bx, here.y - out.y * root - by, here.z - out.z * root - bz);
      this.put(l.on, spare, out, CALM[0], CALM[1], trunk);
      set(spare, here.x + dx * long, here.y + dy * long, here.z + dz * long);
      this.put(l.on, spare, out, CALM[0], CALM[1], trunk);
      this.face(first, first + 1, first + 2);
    }
    yield;
  }

  /**
   * All of it as one geometry, with the triangles of `shade` after its own: those throw the shadow (`castShade` in `engine/fauna/detail.ts`).
   *
   * What needs no more is told in whole numbers of one or two bytes: the way out, the colour (`aTint`, linear), and how much a point hangs on its joint, which is all or nothing. Each is as long as a multiple of four bytes, or some chips
   * would make a longer copy of it for themselves.
   */
  *done(shade: Make | null): Steps<THREE.BufferGeometry> {
    yield* this.work();
    if (shade !== null) yield* shade.work();
    const parts = shade === null ? [this] : [this, shade], points = parts.reduce((n, p) => n + p.joint.length, 0), geometry = new THREE.BufferGeometry();
    const put = (name: string, size: number, into: Float32Array | Uint8Array, of: (m: Make) => ArrayLike<number>, share = false): void => {
      let at = 0;
      for (const m of parts) {
        into.set(of(m), at);
        at += m.joint.length * size;
      }
      geometry.setAttribute(name, new THREE.BufferAttribute(into, size, share));
    };
    /** Three numbers of every point as shares of the most a whole number can be, and a fourth that says nothing. */
    const three = (name: string, into: Int8Array | Uint16Array, most: number, of: (m: Make) => ArrayLike<number>): void => {
      let o = 0;
      for (const m of parts) for (let from = of(m), i = 0; i < from.length; i += 3, o += 4) {
        into[o] = Math.round(from[i] * most);
        into[o + 1] = Math.round(from[i + 1] * most);
        into[o + 2] = Math.round(from[i + 2] * most);
      }
      geometry.setAttribute(name, new THREE.BufferAttribute(into, 4, true));
    };
    put('position', 3, new Float32Array(points * 3), (m) => m.position.done);
    put('uv', 2, new Float32Array(points * 2), (m) => m.uv.done);
    put('aLook', 4, new Uint8Array(points * 4), (m) => m.look.done, true);
    yield;
    three('normal', new Int8Array(points * 4), 127, (m) => m.normal.done);
    yield;
    three('aTint', new Uint16Array(points * 4), 65_535, (m) => m.colour.done);
    yield;
    const joints = new Uint8Array(points * 4), weights = new Uint8Array(points * 4), seen = this.index.length, own = this.joint.length, all = seen + (shade?.index.length ?? 0), index = points > 65_535 ? new Uint32Array(all) : new Uint16Array(all);
    let i = 0;
    for (const { joint } of parts) for (let k = 0; k < joint.length; k += 1, i += 4) {
      joints[i] = joint.all[k];
      weights[i] = 255;
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(joints, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
    yield;
    index.set(this.index.done);
    if (shade !== null) for (let k = 0; k < shade.index.length; k += 1) index[seen + k] = shade.index.all[k] + own;
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.setDrawRange(0, seen);
    geometry.userData.shade = { seen, count: shade?.index.length ?? 0 };
    return geometry;
  }
}

const byte = (v: number): number => Math.round(255 * Math.min(1, Math.max(0, v)));

/** All the shapes of one animal, the finest first, each with the triangles that throw its shadow. `shape`: one of them, told as fine as that. */
export function* shapesOf(shape: (fine: number) => Make, fine: readonly number[], shade: number): Steps<THREE.BufferGeometry[]> {
  const shades = shape(shade), all: THREE.BufferGeometry[] = [];
  for (const f of fine) all.push(yield* shape(f).done(shades));
  return all;
}
const ahead = v3(), behind = v3(), left = v3(), right = v3(), here = v3(), out = v3(), middle = v3(), spare = v3(), ahead2 = v3(), side2 = v3();

// ---- Shapes that run along a body ------------------------------------------------------------

/** A soft line through a table: rows of a place and what holds there, the places going up or down. */
export function through(table: readonly (readonly number[])[]): (at: number, of: number) => number {
  const rows = table[0][0] <= table[table.length - 1][0] ? table : [...table].reverse(), last = rows.length - 1;
  return (at, of) => {
    let i = 0;
    while (i < last - 1 && at > rows[i + 1][0]) i += 1;
    const b = rows[i], c = rows[i + 1], a = rows[Math.max(0, i - 1)], d = rows[Math.min(last, i + 2)], w = c[0] - b[0], t = Math.min(1, Math.max(0, (at - b[0]) / w));
    // How steep it is at a row follows from the rows beside it, and it never swings past them.
    const lean = (p: readonly number[], q: readonly number[], r: readonly number[]): number => {
      const e = q[0] - p[0], f = r[0] - q[0], g = e === 0 ? 0 : (q[of] - p[of]) / e, h = f === 0 ? 0 : (r[of] - q[of]) / f;
      return e === 0 ? h : f === 0 ? g : g * h <= 0 ? 0 : (3 * (e + f)) / ((2 * f + e) / g + (f + 2 * e) / h);
    };
    const m = lean(a, b, c) * w, n = lean(b, c, d) * w, t2 = t * t, t3 = t2 * t;
    return b[of] * (2 * t3 - 3 * t2 + 1) + m * (t3 - 2 * t2 + t) + c[of] * (3 * t2 - 2 * t3) + n * (t3 - t2);
  };
}

/** A piece of a trunk. Each row of `rows`: z; half as wide as it is; how high its edge is, where it is widest; how much its back is higher than that, and its belly lower. */
export interface Trunk {
  readonly rows: readonly (readonly [number, number, number, number, number])[];
  /** Over so much of its length each end is rounded off, cm: the front, and the end. */
  readonly round: readonly [number, number];
  /** How square it is across: 1 round, less squarer, more pinched. At its edge, on its back, and under its belly. */
  readonly square?: readonly [number, number, number];
  /** How much farther ahead its sides are than its middle, cm: at the front, and at the end. */
  readonly sweeps?: readonly [number, number];
}

const rounded = (t: number): number => (t >= 1 ? 1 : t <= 0 ? 0 : Math.sqrt(1 - (1 - t) * (1 - t)));
const power = (v: number, e: number): number => (v < 0 ? -1 : 1) * Math.abs(v) ** e;

/** Where a point of such a piece is, for `Loft.at`. */
export function trunkAt({ rows, round: [first, last], square: [edge, back, belly] = [1, 1, 1], sweeps: [ahead0, ahead1] = [0, 0] }: Trunk): (out: Vec3, v: number, a: number) => void {
  const f = through(rows), z0 = rows[0][0], z1 = rows[rows.length - 1][0], long = z0 - z1;
  return (out, v, a) => {
    const far = v * long, z = z0 - far, r = rounded(far / first) * rounded((long - far) / last), wide = f(z, 1) * r, s = Math.sin(a), x = wide * power(Math.cos(a), edge), aside = f(z, 1) > 0 ? x / f(z, 1) : 0;
    const high = s >= 0 ? f(z, 3) * r * s ** back : -f(z, 4) * r * (-s) ** belly;
    set(out, x, f(z, 2) + high, z + (ahead0 * (1 - v) + ahead1 * v) * aside * aside);
  };
}

/** A piece of a leg or a feeler, along its joint's own z: each row how far along it that is, how wide, and how thick up and down, cm; and how much it is bowed up in the middle. */
export function limbAt(rows: readonly (readonly [number, number, number])[], round: readonly [number, number], bow = 0): (out: Vec3, v: number, a: number) => void {
  const f = through(rows), z0 = rows[0][0], long = rows[rows.length - 1][0] - z0;
  return (out, v, a) => {
    const far = v * long, z = z0 + far, r = rounded(far / round[0]) * rounded((long - far) / round[1]);
    set(out, f(z, 1) * r * Math.cos(a), f(z, 2) * r * Math.sin(a) + bow * 4 * v * (1 - v), z);
  };
}

/** The same colour all over. */
export const plain = (r: number, g: number, b: number, gloss: number, relief = 0, second = 0): Painter => (out) => {
  out.r = r;
  out.g = g;
  out.b = b;
  out.gloss = gloss;
  out.relief = relief;
  out.second = second;
};

export const smooth = (lo: number, hi: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};
