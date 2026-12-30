/**
 * ONE THING TAKEN OUT OF THE GROUND: a pebble, a crumb, a straw, a twig with its
 * bends, a scrap of leaf. The same numbers `things.ts` made it from, but told
 * from its own middle, so that it can be held, turned and laid down anywhere.
 *
 * ITS OWN FRAME: y is the side it lay on its back with, z runs along it if it is
 * long, and x is y × z. A `Place` says where its middle is and which way those
 * point.
 *
 * Pure.
 */
import { cross, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';
import { SCRAPS, SCRAP_THICK } from './scraps';
import { AT_EXTRA, AT_FOOT, AT_LOOK, BALL, LOOK, SCRAP, SHOOTS, STICK, STICK_TAPER, STRIDE, type SquareOfThings } from './things';

/** Where a thing is, cm, and which way up. `up` and `forward` are unit and square to each other. */
export interface Place {
  wx: number;
  height: number;
  wz: number;
  readonly up: Vec3;
  readonly forward: Vec3;
}

export const newPlace = (): Place => ({ wx: 0, height: 0, wz: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1) });

export interface Load {
  readonly name: string;
  /** The form of its first piece: `BALL`, `STICK` or one of the scraps. */
  readonly form: number;
  readonly look: number;
  readonly count: number;
  /** As in `SquareOfThings`, `STRIDE` numbers a piece, but in its own frame and from its middle. */
  readonly pieces: Float32Array;
  readonly forms: Uint8Array;
  /** Points on its outside, x, y, z one after another: enough to rest it on. */
  readonly points: readonly number[];
  /** How far its farthest point is from its middle, cm. */
  readonly size: number;
  readonly mg: number;
  /** Where it lies by nature. */
  readonly home: Place;
}

/** Grams to a cubic centimetre, by `LOOK`. Dry leaves and straw are mostly air. */
const DENSITY: Readonly<Record<number, number>> = Object.freeze({
  [LOOK.crumb]: 1.3, [LOOK.grain]: 2.6, [LOOK.stone]: 2.7, [LOOK.seed]: 1.1, [LOOK.wood]: 0.55, [LOOK.straw]: 0.3, [LOOK.leaf]: 0.3, [LOOK.shell]: 2.5, [LOOK.bark]: 0.45,
});

/** What it is called on the screen. */
const WORDS: Readonly<Record<number, string>> = Object.freeze({
  [LOOK.crumb]: 'soil', [LOOK.grain]: 'sand', [LOOK.stone]: 'pebble', [LOOK.seed]: 'seed', [LOOK.wood]: 'twig', [LOOK.straw]: 'straw', [LOOK.leaf]: 'leaf', [LOOK.shell]: 'shell', [LOOK.bark]: 'bark', [LOOK.meat]: 'meat',
});
export const wordOfLook = (look: number): string => WORDS[look] ?? 'thing';
export const wordOf = (load: Load): string => wordOfLook(load.look);

/** Can this sort of thing be picked up at all? Moss grows where it is. */
export const isPortable = (form: number, look: number): boolean => look !== LOOK.moss && (form === BALL || form === STICK || (form >= SCRAP && form < SHOOTS));

/** Does piece `i` go on where the one before it ended? */
function goesOn(sq: SquareOfThings, i: number): boolean {
  if (i <= 0 || i >= sq.count || sq.form[i] !== STICK || sq.form[i - 1] !== STICK) return false;
  const d = sq.data, o = i * STRIDE, p = o - STRIDE;
  return Math.abs(d[p + 9] + d[p + 3] - d[o + 9]) + Math.abs(d[p + 10] + d[p + 4] - d[o + 10]) + Math.abs(d[p + 11] + d[p + 5] - d[o + 11]) < 1e-3;
}

/** The first piece of the thing that piece `i` is part of. */
export function firstOf(sq: SquareOfThings, i: number): number {
  while (goesOn(sq, i)) i -= 1;
  return i;
}

/** How many pieces the thing that starts at `i` has. */
export function piecesFrom(sq: SquareOfThings, i: number): number {
  let n = 1;
  while (goesOn(sq, i + n)) n += 1;
  return n;
}

const side = v3(), a = v3(), b = v3();

/** From a thing's own frame to the world's, or the other way. A direction, not a point. */
export function outward(p: Pick<Place, 'up' | 'forward'>, v: Vec3, out: Vec3): Vec3 {
  cross(side, p.up, p.forward);
  return set(out,
    side.x * v.x + p.up.x * v.y + p.forward.x * v.z,
    side.y * v.x + p.up.y * v.y + p.forward.y * v.z,
    side.z * v.x + p.up.z * v.y + p.forward.z * v.z);
}

export function inward(p: Pick<Place, 'up' | 'forward'>, v: Vec3, out: Vec3): Vec3 {
  cross(side, p.up, p.forward);
  return set(out, dot(side, v), dot(p.up, v), dot(p.forward, v));
}

/** The thing that starts at piece `i` of a square, or null if there is none that could be lifted. */
export function loadOf(sq: SquareOfThings, i: number, name: string): Load | null {
  if (i < 0 || i >= sq.count || goesOn(sq, i)) return null;
  const { data: d, form } = sq, o = i * STRIDE, look = d[o + AT_LOOK];
  if (!isPortable(form[i], look)) return null;
  const count = form[i] === STICK ? piecesFrom(sq, i) : 1, last = o + (count - 1) * STRIDE;
  const home = newPlace(), { up, forward } = home;
  let mx = d[o + 9], my = d[o + 10], mz = d[o + 11];
  if (form[i] === STICK) {
    set(forward, d[last + 9] + d[last + 3] - mx, d[last + 10] + d[last + 4] - my, d[last + 11] + d[last + 5] - mz);
    mx += forward.x / 2;
    my += forward.y / 2;
    mz += forward.z / 2;
    normalize(forward);
    normalize(tangent(up, { x: 0, y: 1, z: 0 }, forward), { x: 1, y: 0, z: 0 });
  } else {
    normalize(set(up, d[o + 3], d[o + 4], d[o + 5]));
    normalize(set(forward, d[o + 6], d[o + 7], d[o + 8]));
  }
  home.wx = sq.x + mx;
  home.height = sq.level + my;
  home.wz = sq.z + mz;
  const pieces = d.slice(o, last + STRIDE);
  for (let k = 0; k < count * STRIDE; k += STRIDE) {
    for (let e = 0; e < 12; e += 3) {
      const at = e === 9;
      inward(home, set(a, pieces[k + e] - (at ? mx : 0), pieces[k + e + 1] - (at ? my : 0), pieces[k + e + 2] - (at ? mz : 0)), b);
      pieces[k + e] = b.x;
      pieces[k + e + 1] = b.y;
      pieces[k + e + 2] = b.z;
    }
  }
  const forms = form.slice(i, i + count);
  return put(name, forms, pieces, volume(forms, pieces) * (DENSITY[look] ?? 1) * 1000, home);
}

function put(name: string, forms: Uint8Array, pieces: Float32Array, mg: number, home: Place): Load {
  const points = outline(forms, pieces);
  let size = 0;
  for (let k = 0; k < points.length; k += 3) size = Math.max(size, Math.hypot(points[k], points[k + 1], points[k + 2]));
  return { name, form: forms[0], look: pieces[AT_LOOK], count: forms.length, pieces, forms, points, size, mg, home };
}

/** A thing that nature didn't lay: one piece of it, told from its own middle. It has no place of its own to go back to. */
export const loadFrom = (name: string, form: number, piece: Float32Array, mg: number): Load => put(name, Uint8Array.of(form), piece, mg, newPlace());

const CORNER = 1 / Math.sqrt(3);

function outline(forms: Uint8Array, d: Float32Array): number[] {
  const out: number[] = [];
  if (forms[0] === BALL) {
    const put = (x: number, y: number, z: number): void => { out.push(d[0] * x + d[3] * y + d[6] * z, d[1] * x + d[4] * y + d[7] * z, d[2] * x + d[5] * y + d[8] * z); };
    for (const s of [1, -1]) {
      put(s, 0, 0);
      put(0, s, 0);
      put(0, 0, s);
      for (const t of [CORNER, -CORNER]) for (const u of [CORNER, -CORNER]) put(s * CORNER, t, u);
    }
  } else if (forms[0] === STICK) {
    for (let i = 0; i < forms.length; i += 1) {
      const o = i * STRIDE, r = Math.hypot(d[o], d[o + 1], d[o + 2]);
      for (const t of i === forms.length - 1 ? [0, 0.5, 1] : [0, 0.5]) {
        const x = d[o + 9] + d[o + 3] * t, y = d[o + 10] + d[o + 4] * t, z = d[o + 11] + d[o + 5] * t, thick = r * (1 + (STICK_TAPER - 1) * t);
        out.push(x, y - thick, z, x, y + thick, z, x - thick, y, z, x + thick, y, z);
      }
    }
  } else {
    const { corners } = SCRAPS[forms[0] - SCRAP];
    for (let c = 0; c < corners.length; c += 3) {
      const u = corners[c], v = corners[c + 1], w = corners[c + 2];
      out.push(d[0] * u + d[3] * v + d[6] * w, d[1] * u + d[4] * v + d[7] * w, d[2] * u + d[5] * v + d[8] * w);
    }
  }
  return out;
}

/** Cubic centimetres. */
function volume(forms: Uint8Array, d: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < forms.length; i += 1) {
    const o = i * STRIDE, sx = Math.hypot(d[o], d[o + 1], d[o + 2]), sy = Math.hypot(d[o + 3], d[o + 4], d[o + 5]), sz = Math.hypot(d[o + 6], d[o + 7], d[o + 8]);
    if (forms[i] === BALL) sum += (4 / 3) * Math.PI * sx * sy * sz;
    else if (forms[i] === STICK) sum += (Math.PI * sx * sx * sy * (1 + STICK_TAPER + STICK_TAPER ** 2)) / 3;
    else {
      const { corners: c, triangles: t } = SCRAPS[forms[i] - SCRAP];
      let area = 0;
      for (let k = 0; k < t.length; k += 3) {
        const p = t[k] * 3, q = t[k + 1] * 3, r = t[k + 2] * 3;
        area += Math.abs((c[q] - c[p]) * (c[r + 2] - c[p + 2]) - (c[r] - c[p]) * (c[q + 2] - c[p + 2])) / 2;
      }
      sum += area * sx * sz * sz * SCRAP_THICK;
    }
  }
  return sum;
}

/** The point on the outside of a thing nearest to `from`, both in its own frame, and how thick the thing is there. A leaf is taken by its rim. */
export function nearestOn(load: Load, from: Vec3, out: Vec3): number {
  const { pieces: d, forms, form } = load;
  if (form === BALL) {
    const sx = Math.hypot(d[0], d[1], d[2]), sy = Math.hypot(d[3], d[4], d[5]), sz = Math.hypot(d[6], d[7], d[8]);
    // Its own axes are the ball's.
    const k = Math.hypot(from.x / sx, from.y / sy, from.z / sz);
    if (k < 1e-6) set(out, sx, 0, 0);
    else set(out, from.x / k, from.y / k, from.z / k);
    return 2 * Math.min(sx, sy, sz);
  }
  let best = Infinity, thick = 0;
  const { x, y, z } = from;
  const along = (ax: number, ay: number, az: number, dx: number, dy: number, dz: number, ra: number, rb: number): void => {
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / Math.max(1e-12, dx * dx + dy * dy + dz * dz)));
    const px = ax + dx * t, py = ay + dy * t, pz = az + dz * t, r = ra + (rb - ra) * t, far = Math.hypot(x - px, y - py, z - pz);
    if (far - r >= best) return;
    best = far - r;
    thick = r * 2;
    const k = far < 1e-9 ? 0 : r / far;
    set(out, px + (x - px) * k, py + (y - py) * k, pz + (z - pz) * k);
  };
  if (form === STICK) {
    for (let i = 0; i < forms.length; i += 1) {
      const o = i * STRIDE, r = Math.hypot(d[o], d[o + 1], d[o + 2]);
      along(d[o + 9], d[o + 10], d[o + 11], d[o + 3], d[o + 4], d[o + 5], r, r * STICK_TAPER);
    }
    return thick;
  }
  const { rim } = SCRAPS[form - SCRAP], p = load.points;
  for (let i = 0; i < rim.length; i += 1) {
    const s = rim[i] * 3, e = rim[(i + 1) % rim.length] * 3;
    along(p[s], p[s + 1], p[s + 2], p[e] - p[s], p[e + 1] - p[s + 1], p[e + 2] - p[s + 2], 0, 0);
  }
  return Math.hypot(d[6], d[7], d[8]) * SCRAP_THICK;
}

const p = v3(), q = v3();

/** The thing as it lies at a place, as a little square of its own: what the picture, the shade under it and the climbing are made from. */
export function layOut(load: Load, at: Place, heightAt: (wx: number, wz: number) => number): SquareOfThings {
  const data = load.pieces.slice(), x = Math.round(at.wx), z = Math.round(at.wz), level = Math.round(at.height);
  for (let i = 0, o = 0; i < load.count; i += 1, o += STRIDE) {
    for (let e = 0; e < 12; e += 3) {
      outward(at, set(p, data[o + e], data[o + e + 1], data[o + e + 2]), q);
      data[o + e] = q.x;
      data[o + e + 1] = q.y;
      data[o + e + 2] = q.z;
    }
    const wx = at.wx + data[o + 9], height = at.height + data[o + 10], wz = at.wz + data[o + 11];
    if (load.forms[i] === STICK) data[o + AT_FOOT] = heightAt(wx + data[o + 3] / 2, wz + data[o + 5] / 2) - height - data[o + 4] / 2;
    else {
      const ground = heightAt(wx, wz);
      data[o + AT_FOOT] = ground - height;
      if (load.forms[i] === BALL) data[o + AT_EXTRA] = height + Math.hypot(data[o + 1], data[o + 4], data[o + 7]) - ground;
    }
    data[o + 9] = wx - x;
    data[o + 10] = height - level;
    data[o + 11] = wz - z;
  }
  return { x, z, level, count: load.count, form: load.forms, data };
}
