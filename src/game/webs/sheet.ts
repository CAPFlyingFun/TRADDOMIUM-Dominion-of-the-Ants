/**
 * THE SHEET OF A FUNNEL WEB AS SOMETHING TO STAND ON (`docs/WEBS.md`). A grass spider's sheet is so close that it is more cloth than threads (`Web.cloth`), and it isn't sticky: an ant walks on it as on a leaf, and so does its spider.
 * So every triangle of that cloth is a thin plate here, for whoever asks what there is to stand on (`ground/SolidIndex.ts`), and the tube at its edge is a tube of such plates that one can walk down.
 *
 *   ON TOP OF IT    how high the sheet is over a spot, and which way is up there (`topAt`): the mouth of the tube is a hole in it, and past its rim there is nothing
 *   WHO IS ON IT    has her feet on its upper side, or a little over it (`isOn`). Whoever walks under it isn't
 *   DOWN THE TUBE   from its mouth to its back door: the middle of every ring of it, how wide it is there, and where somebody stands in it who has gone so far down (`inTube`)
 *   SMALL FEET      go through its mesh at every step, so everybody is slower on it, the weaker the more (`paceOn`), and every step shakes it where it is set (`stepOn`): that is how its spider knows exactly where somebody is
 *
 * FOR ALL RULES IT STANDS STILL, like any web, and is what was built: nothing of it is told or saved. A thread that is torn leaves the cloth as it is.
 *
 * Pure. The server runs this file.
 */
import data from '../data/webs.json';
import { plateOf, SolidList } from '../ground/solidBox';
import type { Solid } from '../ground/surface';
import { plain } from '../told';
import { normalize, set, v3, type Vec3 } from '../vec';
import type { Body } from './bodies';
import type { Pattern, Web } from './contract';

interface Numbers {
  readonly webs: readonly Pattern[];
  readonly thick: number;
  readonly on: number;
  readonly under: number;
  readonly slows: number;
  readonly pace: readonly [number, number];
  readonly steps: number;
  readonly trips: number;
  readonly lands: number;
}
/** Every number of it has a line beside it in `data/webs.json` (`sheet`). */
export const SHEET = plain(data.sheet) as Numbers;

/** cm: so big the squares are in which its triangles are looked up from above. */
const SQUARE = 1.5;
/** cm: so far in from where the sheet begins by the mouth the way up out of it ends. */
const LIP = 0.25;
/** cm out from there on the sheet lies whoever was dragged to the mouth of the tube. */
const BEFORE = 0.4;
/** Seen from above a triangle counts for so much more than it is, of its own size: or a spot right on the seam of two would be on neither. */
const SEAM = 1e-6;

/** So many rings the tube of a funnel web has (`funnel.ts`). */
export const RINGS = 8;
/** mg: what a grown Worker weighs (`bodies.ts`). */
const WORKER = 1.6;

const UP = v3(0, 1, 0);

export class Sheet {
  /** All of its cloth, sheet and tube, as plates: x = wx, y = height, z = wz. */
  readonly solids = new SolidList();
  /** The box all of it is in: the low corner, then the high one. */
  readonly box: readonly [number, number, number, number, number, number];
  /** The middle of the tube's mouth, and the way out of it onto the sheet, level and one long. */
  readonly mouth: Vec3;
  readonly out: Vec3;
  /** Where the way up out of the mouth comes out on the sheet, x = wx, y = height, z = wz: the nearest of it on the side away from where the tube goes. And how long that way is from where somebody's feet are at the very mouth of the tube, cm. */
  readonly lip: Vec3;
  readonly ramp: number;
  /** The middle of every ring of the tube, the mouth first and the back door last, and half as wide as it is there, cm. */
  readonly tube: readonly Vec3[];
  readonly wide: readonly number[];
  /** Where somebody has her feet who walks down it: on its lower side, at each of those rings, x = wx, y = height, z = wz. At the mouth that is where the sheet goes over into the tube. And how far it is down that way to each of them, cm. The last: all of the way. */
  readonly floor: readonly Vec3[];
  readonly down: readonly number[];
  /** The triangles of the sheet without the tube, nine numbers to each, their upper side up. */
  private readonly flat: Float64Array;
  private readonly squares = new Map<number, number[]>();
  private readonly x0: number;
  private readonly z0: number;
  private readonly across: number;

  constructor(readonly web: Web, cloth: NonNullable<Web['cloth']>, rings: number) {
    const { at, knots } = web, { of, how } = cloth, deep = (k: number): number => Math.round(how[k * 2] * (rings - 1)), flat: number[] = [], ring: Set<number>[] = Array.from({ length: rings }, () => new Set<number>());
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < of.length; i += 3) {
      const [a, b, c] = [of[i], of[i + 1], of[i + 2]], p = [a, b, c].flatMap((k) => [at.x + knots[k * 3], at.y + knots[k * 3 + 1], at.z + knots[k * 3 + 2]]), isTube = deep(a) + deep(b) + deep(c) > 0;
      // Its upper side is the one she walks on, and in the tube that looks at its middle. A plate bears from both sides.
      const plate = plateOf(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8], SHEET.thick, 0.5, 'silk');
      if (plate !== null) this.solids.add(plate);
      for (let n = 0; n < 9; n += 3) {
        x0 = Math.min(x0, p[n]);
        y0 = Math.min(y0, p[n + 1]);
        z0 = Math.min(z0, p[n + 2]);
        x1 = Math.max(x1, p[n]);
        y1 = Math.max(y1, p[n + 1]);
        z1 = Math.max(z1, p[n + 2]);
      }
      if (isTube) for (const k of [a, b, c]) ring[deep(k)].add(k);
      else flat.push(...p);
    }
    this.box = [x0, y0, z0, x1, y1, z1];
    this.flat = Float64Array.from(flat);
    this.x0 = x0;
    this.z0 = z0;
    this.across = Math.ceil((x1 - x0) / SQUARE) + 1;
    for (let t = 0; t < flat.length; t += 9) {
      const ax = Math.min(flat[t], flat[t + 3], flat[t + 6]), bx = Math.max(flat[t], flat[t + 3], flat[t + 6]), az = Math.min(flat[t + 2], flat[t + 5], flat[t + 8]), bz = Math.max(flat[t + 2], flat[t + 5], flat[t + 8]);
      for (let i = Math.floor((ax - x0) / SQUARE); i <= Math.floor((bx - x0) / SQUARE); i += 1) for (let j = Math.floor((az - z0) / SQUARE); j <= Math.floor((bz - z0) / SQUARE); j += 1) {
        const key = j * this.across + i, list = this.squares.get(key);
        if (list === undefined) this.squares.set(key, [t]);
        else list.push(t);
      }
    }
    const middles = ring.filter((r) => r.size > 0).map((r) => {
      const m = v3();
      for (const k of r) set(m, m.x + (at.x + knots[k * 3]) / r.size, m.y + (at.y + knots[k * 3 + 1]) / r.size, m.z + (at.z + knots[k * 3 + 2]) / r.size);
      let wide = 0;
      for (const k of r) wide += Math.hypot(at.x + knots[k * 3] - m.x, at.y + knots[k * 3 + 1] - m.y, at.z + knots[k * 3 + 2] - m.z) / r.size;
      return { m, wide };
    });
    this.tube = middles.map(({ m }) => m);
    this.wide = middles.map(({ wide }) => wide);
    this.mouth = this.tube[0] ?? v3(at.x, at.y, at.z);
    // Out of the mouth is away from where the tube goes, and if that goes straight down, toward the middle of the sheet.
    const [, into = this.mouth] = this.tube, away = v3(this.mouth.x - into.x, 0, this.mouth.z - into.z);
    this.out = Math.hypot(away.x, away.z) > 0.05 ? normalize(away) : normalize(v3(at.x - this.mouth.x, 0, at.z - this.mouth.z), v3(1, 0, 0));
    // Its lower side: of every ring the knot that lies lowest, square to the way down. Of the mouth, which lies in the sheet, the one on the side the tube leans away from: there she comes out onto the sheet.
    const filled = ring.filter((r) => r.size > 0);
    this.floor = this.tube.map((m, i) => {
      const before = this.tube[Math.max(0, i - 1)], after = this.tube[Math.min(this.tube.length - 1, i + 1)], way = normalize(v3(after.x - before.x, after.y - before.y, after.z - before.z), UP);
      const low = i === 0 ? v3(this.out.x, 0, this.out.z) : normalize(v3(way.x * way.y, way.y * way.y - 1, way.z * way.y), v3(this.out.x, 0, this.out.z));
      let best = m, most = -Infinity;
      for (const k of filled[i]) {
        const x = at.x + knots[k * 3], y = at.y + knots[k * 3 + 1], z = at.z + knots[k * 3 + 2], d = (x - m.x) * low.x + (y - m.y) * low.y + (z - m.z) * low.z;
        if (d > most) {
          most = d;
          best = v3(x, y, z);
        }
      }
      return best;
    });
    let far = 0;
    this.down = this.floor.map((f, i) => (far += i === 0 ? 0 : Math.hypot(f.x - this.floor[i - 1].x, f.y - this.floor[i - 1].y, f.z - this.floor[i - 1].z)));
    const { mouth, out } = this, lip = v3(mouth.x, mouth.y, mouth.z), foot = v3();
    for (let off = 0.5 * (this.wide[0] ?? 0); off < 4 * (this.wide[0] ?? 0) + 2; off += 0.1) {
      const x = mouth.x + out.x * (off + LIP), z = mouth.z + out.z * (off + LIP), top = this.topAt(x, z);
      if (top === null || this.topAt(mouth.x + out.x * off, mouth.z + out.z * off) === null) continue;
      set(lip, x, top, z);
      break;
    }
    this.lip = lip;
    this.inTube(0, foot, v3(), v3());
    this.ramp = Math.hypot(lip.x - foot.x, lip.y - foot.y, lip.z - foot.z);
  }

  /** All the way down the tube, cm. */
  get deep(): number {
    return this.down[this.down.length - 1] ?? 0;
  }

  /** How high the sheet is over that spot, or null: it isn't there, for that is past its rim or over the mouth of the tube. `up`: which way is up there, if somebody wants to know. */
  topAt(x: number, z: number, up?: Vec3): number | null {
    const { flat: f, x0, z0, across } = this, i = Math.floor((x - x0) / SQUARE), j = Math.floor((z - z0) / SQUARE), list = i < 0 || j < 0 || i >= across ? undefined : this.squares.get(j * across + i);
    if (list === undefined) return null;
    let best: number | null = null;
    for (const t of list) {
      const ax = f[t], ay = f[t + 1], az = f[t + 2], ux = f[t + 3] - ax, uy = f[t + 4] - ay, uz = f[t + 5] - az, vx = f[t + 6] - ax, vy = f[t + 7] - ay, vz = f[t + 8] - az, d = ux * vz - uz * vx;
      if (Math.abs(d) < 1e-12) continue;
      const px = x - ax, pz = z - az, s = (px * vz - pz * vx) / d, r = (ux * pz - uz * px) / d;
      if (s < -SEAM || r < -SEAM || s + r > 1 + SEAM) continue;
      const y = ay + s * uy + r * vy;
      // Where it lies in folds, the uppermost is the one to stand on.
      if (best !== null && y <= best) continue;
      best = y;
      if (up !== undefined) {
        normalize(set(up, uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx), UP);
        if (up.y < 0) set(up, -up.x, -up.y, -up.z);
      }
    }
    return best;
  }

  /** Has somebody her feet on it, who has them there (x = wx, y = height, z = wz)? On its upper side, or so little over it that she is about to. */
  isOn(x: number, y: number, z: number, over = SHEET.on): boolean {
    const top = this.topAt(x, z);
    return top !== null && y - top <= over && top - y <= SHEET.under;
  }

  /** Is she over it at all, however high, and not under it? */
  isOver(x: number, y: number, z: number): boolean {
    const top = this.topAt(x, z);
    return top !== null && y >= top - SHEET.under;
  }

  /** Where somebody stands who has gone so far down the tube, cm from where it begins at the sheet: her feet into `at`, which way is up for her there into `up`, toward the middle of the tube, and the way farther down into `ahead`. Returns half as wide as the tube is there. */
  inTube(far: number, at: Vec3, up: Vec3, ahead: Vec3): number {
    const { tube, floor, wide, down } = this, last = floor.length - 1;
    if (last < 1) {
      set(at, this.mouth.x, this.mouth.y, this.mouth.z);
      set(up, 0, 1, 0);
      set(ahead, -this.out.x, 0, -this.out.z);
      return wide[0] ?? 0;
    }
    let i = 0;
    while (i < last - 1 && far > down[i + 1]) i += 1;
    const a = floor[i], b = floor[i + 1], long = down[i + 1] - down[i] || 1, t = Math.min(1, Math.max(0, (far - down[i]) / long)), r = wide[i] + (wide[i + 1] - wide[i]) * t;
    normalize(set(ahead, b.x - a.x, b.y - a.y, b.z - a.z), UP);
    set(at, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
    // Up is toward the middle of the tube, square to the way down.
    const mx = tube[i].x + (tube[i + 1].x - tube[i].x) * t - at.x, my = tube[i].y + (tube[i + 1].y - tube[i].y) * t - at.y, mz = tube[i].z + (tube[i + 1].z - tube[i].z) * t - at.z, d = mx * ahead.x + my * ahead.y + mz * ahead.z;
    normalize(set(up, mx - ahead.x * d, my - ahead.y * d, mz - ahead.z * d), UP);
    return r;
  }

  /** How far down the tube a point is, cm along its lower side from where it begins, or null: it isn't in it. */
  downAt(x: number, y: number, z: number): number | null {
    const { tube, wide, down } = this;
    let best: number | null = null, least = Infinity;
    for (let i = 0; i + 1 < tube.length; i += 1) {
      const a = tube[i], b = tube[i + 1], ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, long2 = ux * ux + uy * uy + uz * uz || 1, t = Math.min(1, Math.max(0, ((x - a.x) * ux + (y - a.y) * uy + (z - a.z) * uz) / long2));
      const off = Math.hypot(x - a.x - ux * t, y - a.y - uy * t, z - a.z - uz * t), room = wide[i] + (wide[i + 1] - wide[i]) * t;
      if (off > room * 1.15 || off >= least) continue;
      least = off;
      best = down[i] + (down[i + 1] - down[i]) * t;
    }
    return best;
  }

  /** Whoever is led about over it in somebody's jaws stays on this side of the silk, `over` cm from it at the least. Where the jaws go down the tube she doesn't go with them: she is left lying on the sheet right before its mouth. `at` is moved there. Whoever is past its rim is left where she is. */
  keepsIn(at: Vec3, over: number): void {
    const { mouth, out, lip, wide } = this, top = this.topAt(at.x, at.z), off = Math.hypot(at.x - mouth.x, at.z - mouth.z), room = wide[0] ?? 0;
    if (top !== null && at.y >= top - 0.5 && off > room * 1.25) {
      at.y = Math.max(at.y, top + over);
      return;
    }
    // Neither over it nor just under it: it is the tube then, or beside it, or she isn't here at all, but on the ground below.
    if (off > room * 2 + 0.5 && this.downAt(at.x, at.y, at.z) === null) return;
    if (at.y < (this.tube[this.tube.length - 1]?.y ?? mouth.y)) return;
    const x = lip.x + out.x * BEFORE, z = lip.z + out.z * BEFORE;
    set(at, x, (this.topAt(x, z) ?? lip.y) + over, z);
  }
}

const SHEETS = new WeakMap<Web, Sheet | null>();

/** The sheet of that web, or null: it has none that bears anybody. Made once for each. `rings`: so many rings its tube was built of (`funnel.ts`). */
export function sheetOf(web: Web, rings = RINGS): Sheet | null {
  let sheet = SHEETS.get(web);
  if (sheet === undefined) SHEETS.set(web, sheet = web.cloth === undefined || !SHEET.webs.includes(web.pattern) ? null : new Sheet(web, web.cloth, rings));
  return sheet;
}
/** What is left of somebody's pace on it, 0..1: a grown Worker loses so much of hers (`slows`), a weaker one more and a stronger one less. */
export const paceOn = ({ pulls }: Pick<Body, 'pulls'>): number => Math.min(SHEET.pace[1], Math.max(SHEET.pace[0], 1 - SHEET.slows / Math.sqrt(Math.max(0.05, pulls))));

/** How hard one step of hers shakes it where she sets it, 0..1: by what she weighs against a grown Worker, and by how hard she goes, 0..1. */
export const stepOn = ({ weighs }: Pick<Body, 'weighs'>, wants: number): number => Math.min(1, SHEET.steps * Math.sqrt(weighs / WORKER) * Math.min(1, Math.max(0, wants)));

/** The sheets of all the webs near somebody, as one thing to ask what there is to stand on (`SolidIndex.sheets`). */
export class SheetsNear {
  readonly all: Sheet[] = [];
  private webs: readonly Web[] = [];

  /** Once a frame: these webs hang near her. True: they are others than they were, and whoever keeps lists of what is solid has to make them anew. */
  sees(near: readonly { readonly web: Web }[]): boolean {
    const { webs, all } = this;
    if (near.length === webs.length && near.every(({ web }, i) => web === webs[i])) return false;
    const had = all.length;
    this.webs = near.map(({ web }) => web);
    all.length = 0;
    for (const web of this.webs) {
      const sheet = sheetOf(web);
      if (sheet !== null) all.push(sheet);
    }
    return had > 0 || all.length > 0;
  }

  touching(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, out: Solid[]): void {
    for (const { box, solids } of this.all) if (box[0] <= x1 && box[3] >= x0 && box[1] <= y1 && box[4] >= y0 && box[2] <= z1 && box[5] >= z0) solids.touching(x0, y0, z0, x1, y1, z1, out);
  }
}
