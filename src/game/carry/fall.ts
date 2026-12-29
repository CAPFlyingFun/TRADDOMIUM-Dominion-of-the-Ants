/**
 * HOW SOMETHING COMES DOWN once it is let go of (Joshua, 2026-12-29: "add real physics so objects naturally roll and fall depending on shape, size, weight").
 *
 *   A PEBBLE, A SEED, A CRUMB   is a ball with three sizes. It drops, hops a little, rolls, and comes to lie on its flat side
 *   A TWIG, A STRAW             is a row of small balls along its middle. It tips over, and rolls about its long axis
 *   A LEAF, A SHELL, A HUSK     is a bent sheet. It sails and flutters down, and lies flat
 *
 * WHAT ACTS ON IT: its weight; the air, by the same rule as for a falling ant (`ants/aero.ts`), which holds up whatever is light and flat; whatever it touches, which can push and never pull; how rough
 * that is; and what it takes to roll over soft ground. What each of these comes to for a pebble, a seed or a leaf stands in `data/fall.json`.
 *
 * ALWAYS THE SAME SMALL STEPS (`STEP`), whatever the picture rate, and no chance in it. So who begins with the same numbers on the same ground sees the same fall. Whoever let go of it has the last word all the same: she
 * says where it came to rest, and there it lies for everybody (`Loads.ts`).
 *
 * AFTER A FEW SECONDS IT LIES STILL FOR GOOD. The longer it has been rolling the harder it gets for it (`tires`), so nothing goes on for ever down a long slope.
 *
 * WHAT IT COSTS: high up in the air next to nothing. On the ground it asks how high that is only once for every spot (`Floor`), and looks closely only at what it could touch in this step.
 *
 * Units are cm, seconds and mg. Weights cancel out but for the air's share: all of it is reckoned for each mg.
 *
 * Pure.
 */
import data from '../data/fall.json';
import { newPlace, type Load, type Place } from '../ground/load';
import { SCRAPS, SCRAP_THICK } from '../ground/scraps';
import { newHit, solidDistance, type Hollowed, type Solid, type SurfaceKind } from '../ground/surface';
import { BALL, LOOK, STICK, STICK_TAPER, STRIDE } from '../ground/things';
import { set, v3, type Vec3 } from '../vec';

/** A nest or a tunnel, whose walls, floors and ceilings are as solid as the ground. */
export interface Dug extends Hollowed {
  /** How far a point is outside the hollow, cm: less than 0 in it. */
  outside(wx: number, height: number, wz: number): number;
  /** How widely the rim of its mouths is rounded, cm. */
  readonly lip: number;
}

/** What it falls against. */
export interface Under {
  /** The walkable ground, as if there were no nest in it. */
  heightAt(wx: number, wz: number): number;
  readonly hollows: readonly Dug[];
  /** All that lies and stands in a box. */
  solids(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, out: Solid[]): void;
  /** Goes up whenever any of that has changed. */
  readonly version: number;
}

/** What a thing is like to let fall. `bounce`: the share of its speed it hops back with. `grips`: how hard it is to make it slide, and `rolls`: to roll, both against its weight. */
interface Stuff {
  readonly bounce: number;
  readonly grips: number;
  readonly rolls: number;
}

/** The step of all of it, s, and how many of those in a frame at the most, or a slow frame would make the next one slower still. */
export const STEP = 1 / 240;
const A_FRAME = 24;
const GRAVITY = 981;
/** Air's stickiness at about 25 °C, mg/(cm·s), as in `aero.ts`. */
const VISCOSITY = 0.184;
/** So deep in it counts as touching, and so near it is minded that it could, cm. */
const SLOP = 0.002, SKIN = 0.01;
/** In one step it goes no farther than this share of its size, and a little; and turns no farther than so much, rad. If it would, the step is cut in pieces, no more than so many. */
const GOES = 0.35, TURNS = 0.45, PIECES = 10;
/** Slower than this against something, cm/s, it doesn't hop. */
const HOPS = 9;
/** Rounds of putting right what pushes where, and how much of what pushed a step ago it begins with: something that lies on a slope would creep if it had to be found anew each time. */
const ROUNDS = 6, AGAIN = 0.92;
/** Places where it touches something at once. */
const MOST = 20;
/** Of a deeper place so much is put right in a step, and no more than so many cm. */
const RIGHTS = 0.3, RIGHTS_MOST = 0.12;
/** Now and then, s, it is looked at where it is by now. Its middle no farther than so much from where it was, cm, and its ends no farther than so much, for so many times in a row: then it lies still. */
const LOOKS = 0.07, STAYS = 0.02, SWINGS = 0.04, STILL = 2;
/** A sheet that stands on its edge is tipped over by the least breath of air: as if it stood so much out of the straight, a share of its size, as long as its face looks up no more than this. */
const TIPS = 0.35, FLAT = 0.6;
const { stuff: STUFF, against: AGAINST, tires: TIRES, sheet: SHEET, ball: ROUND, stick: LONG } = data;

/** By `LOOK`. */
const OF: Readonly<Record<number, Stuff>> = Object.freeze({
  [LOOK.crumb]: STUFF.crumb, [LOOK.grain]: STUFF.grain, [LOOK.stone]: STUFF.stone, [LOOK.seed]: STUFF.seed, [LOOK.wood]: STUFF.wood, [LOOK.straw]: STUFF.straw, [LOOK.leaf]: STUFF.leaf, [LOOK.shell]: STUFF.shell, [LOOK.bark]: STUFF.bark, [LOOK.meat]: STUFF.meat,
});
const softness = (kind: SurfaceKind): number => AGAINST[kind as keyof typeof AGAINST] ?? 1;

// ---- Its shape ----------------------------------------------------------------------------------

/** A thing as it falls, told from its middle of weight. */
interface Shape {
  readonly form: 'ball' | 'stick' | 'sheet';
  /** Where its middle of weight is in its own frame. */
  readonly middle: Vec3;
  /** Half as long, high and wide, of a ball. */
  readonly half: Vec3;
  /** Little balls that stand for the rest: x, y, z, radius. */
  readonly dots: Float64Array;
  /** Of a sheet: the corners of its triangles, nine numbers each. What stands up under it pokes against those. */
  readonly faces: Float64Array;
  /** How far its farthest point is from there. */
  readonly size: number;
  /** One over how hard it is to turn about its own x, y and z, for each mg. */
  readonly spin: Vec3;
  /** What the air meets, cm²: of a sheet from above, of a ball from anywhere, of a stick from the side and from its end; how long that is, cm, and one over what it weighs, 1/mg. */
  readonly area: number;
  readonly end: number;
  readonly long: number;
  readonly light: number;
}

const shapes = new WeakMap<Load, Shape>();

/** Worked out once for each thing. */
function shapeOf(load: Load): Shape {
  let shape = shapes.get(load);
  if (shape === undefined) shapes.set(load, shape = load.form === BALL ? ballOf(load) : load.form === STICK ? stickOf(load) : sheetOf(load));
  return shape;
}

const root = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);
/** Part of the way from one to the other, and at the end of it exactly the other, or no two phones would have it lie in the same place to the last digit. */
const between = (a: number, b: number, k: number): number => (k >= 1 ? b : a + (b - a) * k);

function ballOf({ pieces: d, mg }: Load): Shape {
  const a = root(d[0], d[1], d[2]), b = root(d[3], d[4], d[5]), c = root(d[6], d[7], d[8]), wide = Math.cbrt(a * b * c);
  return {
    form: 'ball', middle: v3(), half: v3(a, b, c), dots: new Float64Array(0), faces: new Float64Array(0), size: Math.max(a, b, c), spin: v3(5 / (b * b + c * c), 5 / (a * a + c * c), 5 / (a * a + b * b)),
    area: Math.PI * wide * wide, end: 0, long: 2 * wide, light: 1 / Math.max(1e-6, mg),
  };
}

/** From weighed points: the middle of them, and how hard they are to turn about it. `thin`: what each of them has of its own. */
function weigh(points: readonly (readonly [number, number, number, number])[], thin: Vec3): { readonly middle: Vec3; readonly spin: Vec3 } {
  let m = 0;
  const middle = v3();
  for (const [x, y, z, w] of points) {
    m += w;
    set(middle, middle.x + x * w, middle.y + y * w, middle.z + z * w);
  }
  set(middle, middle.x / m, middle.y / m, middle.z / m);
  let xx = 0, yy = 0, zz = 0;
  for (const [x, y, z, w] of points) {
    xx += (w * (x - middle.x) ** 2) / m;
    yy += (w * (y - middle.y) ** 2) / m;
    zz += (w * (z - middle.z) ** 2) / m;
  }
  return { middle, spin: v3(1 / (yy + zz + thin.x), 1 / (xx + zz + thin.y), 1 / (xx + yy + thin.z)) };
}

function stickOf({ pieces: d, count, mg }: Load): Shape {
  const heavy: [number, number, number, number][] = [], dots: number[] = [];
  let thick = 0, long = 0;
  for (let i = 0, o = 0; i < count; i += 1, o += STRIDE) {
    const r = root(d[o], d[o + 1], d[o + 2]), l = root(d[o + 3], d[o + 4], d[o + 5]), many = Math.min(6, Math.max(2, Math.ceil(l / LONG.dots)));
    for (let k = 0; k <= many; k += 1) {
      const t = k / many, thin = r * (1 + (STICK_TAPER - 1) * t), x = d[o + 9] + d[o + 3] * t, y = d[o + 10] + d[o + 4] * t, z = d[o + 11] + d[o + 5] * t;
      // Where one piece ends the next begins.
      if (k < many || i === count - 1) dots.push(x, y, z, thin);
      heavy.push([x, y, z, l * thin * thin * (k === 0 || k === many ? 0.5 : 1)]);
    }
    thick += (r * l * (1 + STICK_TAPER)) / 2;
    long += l;
  }
  const r = thick / long, { middle, spin } = weigh(heavy, v3((r * r) / 4, (r * r) / 4, (r * r) / 2));
  return { form: 'stick', middle, half: v3(), ...told(dots, middle), faces: new Float64Array(0), spin, area: 2 * r * long, end: Math.PI * r * r, long: 2 * r, light: 1 / Math.max(1e-6, mg) };
}

function sheetOf({ pieces: d, form, mg }: Load): Shape {
  const { corners, triangles } = SCRAPS[form - 2], thick = root(d[6], d[7], d[8]) * SCRAP_THICK, p: number[] = [], heavy: [number, number, number, number][] = [], dots: number[] = [], faces: number[] = [];
  let area = 0;
  for (let c = 0; c < corners.length; c += 3) {
    const u = corners[c], v = corners[c + 1], w = corners[c + 2];
    p.push(d[0] * u + d[3] * v + d[6] * w, d[1] * u + d[4] * v + d[7] * w, d[2] * u + d[5] * v + d[8] * w);
    dots.push(p[c], p[c + 1], p[c + 2], thick / 2);
  }
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [triangles[t] * 3, triangles[t + 1] * 3, triangles[t + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const wide = root(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    area += Math.abs(uz * vx - ux * vz) / 2;
    for (const [i, j] of [[a, b], [b, c], [c, a]]) heavy.push([(p[i] + p[j]) / 2, (p[i + 1] + p[j + 1]) / 2, (p[i + 2] + p[j + 2]) / 2, wide / 3]);
    dots.push((p[a] + p[b] + p[c]) / 3, (p[a + 1] + p[b + 1] + p[c + 1]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3, thick / 2);
    faces.push(p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]);
  }
  const { middle, spin } = weigh(heavy, v3());
  for (let i = 0; i < faces.length; i += 3) {
    faces[i] -= middle.x;
    faces[i + 1] -= middle.y;
    faces[i + 2] -= middle.z;
  }
  return { form: 'sheet', middle, half: v3(), ...told(dots, middle), faces: new Float64Array(faces), spin, area, end: 0, long: Math.sqrt(area), light: 1 / Math.max(1e-6, mg) };
}

/** Its dots from its middle of weight, and how far out they go. */
function told(dots: readonly number[], middle: Vec3): Pick<Shape, 'dots' | 'size'> {
  const out = new Float64Array(dots);
  let size = 0;
  for (let i = 0; i < out.length; i += 4) {
    out[i] -= middle.x;
    out[i + 1] -= middle.y;
    out[i + 2] -= middle.z;
    size = Math.max(size, root(out[i], out[i + 1], out[i + 2]) + out[i + 3]);
  }
  return { dots: out, size };
}

// ---- The ground, remembered --------------------------------------------------------------------

/** How wide a square of it is, cm: fine enough for its bumps. And how many corners of those are kept, a power of two. */
const CELL = 0.15, KEPT = 1024;

/** How high the ground is, asked once for each corner of a fine net and then only looked up. It falls about on a few square centimetres. */
class Floor {
  private readonly ix = new Int32Array(KEPT).fill(0x7fffffff);
  private readonly iz = new Int32Array(KEPT);
  private readonly h = new Float64Array(KEPT);
  /** What `at` found: how high it is there, and how it leans, cm up for each cm along x and z. */
  high = 0;
  gx = 0;
  gz = 0;

  constructor(private readonly heightAt: (wx: number, wz: number) => number) {}

  forget(): void {
    this.ix.fill(0x7fffffff);
  }

  private corner(ix: number, iz: number): number {
    const k = (Math.imul(ix, 73_856_093) ^ Math.imul(iz, 19_349_663)) & (KEPT - 1);
    if (this.ix[k] === ix && this.iz[k] === iz) return this.h[k];
    this.ix[k] = ix;
    this.iz[k] = iz;
    return (this.h[k] = this.heightAt(ix * CELL, iz * CELL));
  }

  at(x: number, z: number): void {
    const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL), u = x / CELL - ix, w = z / CELL - iz;
    const a = this.corner(ix, iz), b = this.corner(ix + 1, iz), c = this.corner(ix, iz + 1), d = this.corner(ix + 1, iz + 1);
    this.high = a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
    this.gx = (b - a + (a - b - c + d) * w) / CELL;
    this.gz = (c - a + (a - b - c + d) * u) / CELL;
  }
}

/** The same down in a nest and at its mouth, where there are walls and ceilings too: how far a point is from the nearest of all that, kept for the corners of a net of cubes. */
const CUBE = 0.25, CUBES = 8192;

class Walls {
  private readonly ix = new Int32Array(CUBES).fill(0x7fffffff);
  private readonly iy = new Int32Array(CUBES);
  private readonly iz = new Int32Array(CUBES);
  private readonly d = new Float64Array(CUBES);

  constructor(private readonly far: (x: number, y: number, z: number) => number) {}

  forget(): void {
    this.ix.fill(0x7fffffff);
  }

  private corner(ix: number, iy: number, iz: number): number {
    const k = (Math.imul(ix, 73_856_093) ^ Math.imul(iy, 83_492_791) ^ Math.imul(iz, 19_349_663)) & (CUBES - 1);
    if (this.ix[k] === ix && this.iy[k] === iy && this.iz[k] === iz) return this.d[k];
    this.ix[k] = ix;
    this.iy[k] = iy;
    this.iz[k] = iz;
    return (this.d[k] = this.far(ix * CUBE, iy * CUBE, iz * CUBE));
  }

  /** How far it is, cm, and in `into` the way out of it. */
  at(x: number, y: number, z: number, into: Vec3): number {
    const ix = Math.floor(x / CUBE), iy = Math.floor(y / CUBE), iz = Math.floor(z / CUBE), u = x / CUBE - ix, v = y / CUBE - iy, w = z / CUBE - iz;
    const a = this.corner(ix, iy, iz), b = this.corner(ix + 1, iy, iz), c = this.corner(ix, iy + 1, iz), d = this.corner(ix + 1, iy + 1, iz);
    const e = this.corner(ix, iy, iz + 1), f = this.corner(ix + 1, iy, iz + 1), g = this.corner(ix, iy + 1, iz + 1), h = this.corner(ix + 1, iy + 1, iz + 1);
    const ab = a + (b - a) * u, cd = c + (d - c) * u, ef = e + (f - e) * u, gh = g + (h - g) * u, low = ab + (cd - ab) * v, high = ef + (gh - ef) * v;
    const gx = (b - a + (a - b - c + d) * v) * (1 - w) + (f - e + (e - f - g + h) * v) * w, gy = (cd - ab) * (1 - w) + (gh - ef) * w, gz = high - low, l = Math.sqrt(gx * gx + gy * gy + gz * gz);
    if (l > 1e-9) set(into, gx / l, gy / l, gz / l);
    else set(into, 0, 1, 0);
    return low + (high - low) * w;
  }
}

// ---- The fall ------------------------------------------------------------------------------------

/** One place where it touches something: numbers in a row, for they are gone through a hundred times a frame. */
const N = 19;
/** From its middle to there; out of what it touches; how deep in (less than 0: not yet); what pushes, what rubs and what holds it from rolling, so far; how hard it grips and rolls; how fast it is to come away; how it gives; and which of its places that is, to know it again a step later. */
const R = 0, OUT = 3, DEEP = 6, PUSH = 7, RUB = 8, GRIP = 11, ROLL = 12, WANTS = 13, STIFF = 14, HELD = 15, WHICH = 18;

/** A ball round all of a solid: x, y, z and how far round. */
function ballRound(s: Solid, into: Float64Array, o: number): void {
  if (s.shape === 'capsule') {
    const { ax, ay, az, bx, by, bz, ra, rb } = s;
    into[o] = (ax + bx) / 2;
    into[o + 1] = (ay + by) / 2;
    into[o + 2] = (az + bz) / 2;
    into[o + 3] = root(bx - ax, by - ay, bz - az) / 2 + Math.max(ra, rb);
    return;
  }
  into[o] = s.x;
  into[o + 1] = s.y;
  into[o + 2] = s.z;
  into[o + 3] = s.shape === 'ellipsoid' ? Math.max(s.rx, s.ry, s.rz) : root(s.hx, s.hy, s.hz) + s.round;
}

/** Room between the numbers of one thing's places and the next's. */
const EACH = 1024;

const n = v3(), p = v3(), out = v3(), hit = newHit(), where = { wx: 0, wz: 0 } as { wx: number; wz: number } & Parameters<Hollowed['carve']>[0];

export class Fall {
  /** Where it is just now, as it is to be drawn. */
  readonly place: Place = newPlace();
  /** It lies still. */
  isOver = false;
  /** Seconds since it was let go of, and since it first touched something. */
  time = 0;
  touched = -1;
  /** How often it has struck something hard enough to hop or to be heard, and how fast it came against that the last time, cm/s. */
  hits = 0;
  struck = 0;
  /** The hardest it came against anything in this step, cm/s. */
  private blow = 0;
  private readonly shape: Shape;
  private readonly stuff: Stuff;
  private readonly floor: Floor;
  private readonly walls: Walls;
  /** A nest or a tunnel is so near that its walls count. */
  private isDug = false;
  // Its middle, how it moves, how it spins, and which way it is turned: its own x, y and z one after another.
  private readonly at = v3();
  private readonly v = v3();
  private readonly w = v3();
  private readonly turn = new Float64Array(9);
  /** How it was a step ago: pictures come between two steps. */
  private readonly was = { at: v3(), turn: new Float64Array(9) };
  /** How hard it is to turn as it is turned now, one over that, six numbers: xx, yy, zz, xy, xz, yz. */
  private readonly eased = new Float64Array(6);
  private touches = new Float64Array(MOST * N);
  private many = 0;
  /** The same a step ago, and how long that was, s. */
  private before = new Float64Array(MOST * N);
  private had = 0;
  private long = STEP;
  private owed = 0;
  private still = 0;
  /** Where it was when it was looked at last, and how long ago, s. */
  private readonly mark = { at: v3(), turn: new Float64Array(9), ago: 0 };
  /** What lies and stands about, a ball round each of those (x, y, z, how far round), what of that is near enough to be touched, and the box it was asked for. */
  private readonly about: Solid[] = [];
  private balls = new Float64Array(256);
  private readonly near: Solid[] = [];
  private readonly round: number[] = [];
  private readonly box = { x: NaN, y: 0, z: 0, r: 0, version: NaN };

  /** `from`: where it was let go of and how it was turned. `goes`: how it moved then, cm/s. `air`: how dense that is there, kg/m³. */
  constructor(readonly load: Load, from: Place, goes: Vec3, private readonly under: Under, private readonly air: number) {
    this.shape = shapeOf(load);
    this.stuff = OF[load.look] ?? STUFF.stone;
    this.floor = new Floor(under.heightAt);
    this.walls = new Walls((x, y, z) => this.dugAt(x, y, z));
    const { up: u, forward: f } = from, { turn, at, shape: { middle } } = this;
    turn.set([u.y * f.z - u.z * f.y, u.z * f.x - u.x * f.z, u.x * f.y - u.y * f.x, u.x, u.y, u.z, f.x, f.y, f.z]);
    this.outward(middle, at);
    set(at, at.x + from.wx, at.y + from.height, at.z + from.wz);
    set(this.v, goes.x, goes.y, goes.z);
    this.freed();
    this.remember();
    this.draw(1);
    set(this.mark.at, at.x, at.y, at.z);
    this.mark.turn.set(turn);
  }

  /** So much time goes by, s. */
  step(dt: number): void {
    if (this.isOver) return;
    this.owed = Math.min(A_FRAME * STEP, this.owed + dt);
    while (this.owed >= STEP && !this.isOver) {
      this.owed -= STEP;
      this.remember();
      this.tick();
    }
    this.draw(this.isOver ? 1 : this.owed / STEP);
  }

  /** All that is left of it, at once. Returns where it lies. */
  finish(): Place {
    while (!this.isOver) this.tick();
    this.draw(1);
    return this.place;
  }

  /** How fast it is, cm/s. */
  get speed(): number {
    return root(this.v.x, this.v.y, this.v.z);
  }

  // ---- One step ----------------------------------------------------------------------------------

  private tick(): void {
    const { v, w, shape: { size } } = this;
    this.time += STEP;
    const fast = root(v.x, v.y, v.z) + GRAVITY * STEP, whirls = root(w.x, w.y, w.z), goes = fast * STEP * 1.5 + SKIN;
    // Far from everything one step will do, however fast it is.
    const free = this.gap(goes) > goes, pieces = free ? 1 : Math.min(PIECES, Math.max(1, Math.ceil(Math.max((fast * STEP) / (GOES * size + 0.02), (whirls * STEP) / TURNS)))), h = STEP / pieces;
    this.blow = 0;
    for (let i = 0; i < pieces; i += 1) this.moves(h, free);
    if (this.blow > HOPS) {
      this.hits += 1;
      this.struck = this.blow;
    }
    if (this.touched >= 0) this.touched += STEP;
    this.isOver = this.stays() || this.touched > TIRES.ends || this.time > TIRES.most;
    // That can't be. But a phone must never hang on it, and nothing may be drawn nowhere.
    if (Number.isFinite(this.at.x + this.at.y + this.at.z + this.turn[4] + v.x + v.y + v.z + w.x + w.y + w.z)) return;
    set(this.at, this.mark.at.x, this.mark.at.y, this.mark.at.z);
    this.turn.set(this.mark.turn);
    this.isOver = true;
  }

  /** Hasn't it stirred for a while? */
  private stays(): boolean {
    const { mark, at, turn: t, shape: { form, size } } = this;
    if ((mark.ago += STEP) < LOOKS) return false;
    // Turning about its long axis a stick hardly moves.
    const u = mark.turn, a = root(t[3] - u[3], t[4] - u[4], t[5] - u[5]) * (form === 'stick' ? 0.3 : 1), b = root(t[6] - u[6], t[7] - u[7], t[8] - u[8]);
    this.still = this.many > 0 && root(at.x - mark.at.x, at.y - mark.at.y, at.z - mark.at.z) < STAYS && Math.max(a, b) * size < SWINGS ? this.still + 1 : 0;
    set(mark.at, at.x, at.y, at.z);
    u.set(t);
    mark.ago = 0;
    return this.still >= STILL;
  }

  private moves(h: number, free: boolean): void {
    const { at, v, w } = this;
    v.y -= GRAVITY * h;
    this.blows(h);
    const { touches } = this;
    this.touches = this.before;
    this.before = touches;
    this.had = this.many;
    this.many = 0;
    if (!free) {
      this.feels(h);
      if (this.many > 0) this.pushes(h);
    }
    this.long = h;
    set(at, at.x + v.x * h, at.y + v.y * h, at.z + v.z * h);
    this.turns(w.x * h, w.y * h, w.z * h);
  }

  /** From its skin to whatever is nearest, cm, as far as that matters: `most`. Leaves what comes nearer than that in `near`. */
  private gap(most: number): number {
    const { at: { x, y, z }, shape: { size }, about, near, round } = this, far = size + most;
    this.asks(far);
    const { balls } = this;
    near.length = round.length = 0;
    let least = this.reaches(x, y, z) * 0.75 - size;
    for (let i = 0, o = 0; i < about.length; i += 1, o += 4) {
      const dx = x - balls[o], dy = y - balls[o + 1], dz = z - balls[o + 2], r = balls[o + 3] + far;
      if (dx * dx + dy * dy + dz * dz > r * r) continue;
      const d = solidDistance(about[i], x, y, z, n);
      // How far a pebble is off is only roughly known.
      if (d * 0.6 > far) continue;
      near.push(about[i]);
      round.push(o);
      least = Math.min(least, d * 0.6 - size);
    }
    return least;
  }

  /** Everything that lies and stands so near to it, asked for once in a while. */
  private asks(far: number): void {
    const { box, under, at: { x, y, z }, about } = this;
    if (box.version === under.version && Math.abs(x - box.x) + far < box.r && Math.abs(y - box.y) + far < box.r && Math.abs(z - box.z) + far < box.r) return;
    if (box.version !== under.version) {
      this.floor.forget();
      this.walls.forget();
    }
    // Ahead of it by as much as it goes in a few hundredths of a second.
    const r = far + 1 + this.speed * 0.04;
    box.x = x;
    box.y = y;
    box.z = z;
    box.r = r;
    box.version = under.version;
    about.length = 0;
    under.solids(x - r, y - r, z - r, x + r, y + r, z + r, about);
    if (this.balls.length < about.length * 4) this.balls = new Float64Array(about.length * 8);
    for (let i = 0; i < about.length; i += 1) ballRound(about[i], this.balls, i * 4);
  }

  /** How far its middle is from the ground or a wall. From here on it is known whether there is anything dug near enough to matter. */
  private reaches(x: number, y: number, z: number): number {
    const { under: { hollows }, shape: { size } } = this;
    this.isDug = false;
    const d = this.ground(x, y, z);
    for (let i = 0; i < hollows.length && !this.isDug; i += 1) this.isDug = -hollows[i].outside(x, y, z) - d + 2 * size > -hollows[i].lip - 0.5;
    return this.isDug ? this.ground(x, y, z) : d;
  }

  /** How far a point is from the ground, or from the wall of whatever is dug in it, cm, and in `out` the way out of it. */
  private ground(x: number, y: number, z: number): number {
    if (this.isDug) return this.walls.at(x, y, z, out);
    const { floor } = this;
    floor.at(x, z);
    const k = 1 / Math.sqrt(1 + floor.gx * floor.gx + floor.gz * floor.gz);
    set(out, -floor.gx * k, k, -floor.gz * k);
    return (y - floor.high) * k;
  }

  /** The same from the nests themselves, as whoever walks there finds it (`CombinedSurface`). */
  private dugAt(x: number, y: number, z: number): number {
    const { floor, under: { hollows } } = this;
    floor.at(x, z);
    const k = 1 / Math.sqrt(1 + floor.gx * floor.gx + floor.gz * floor.gz);
    where.wx = x;
    where.wz = z;
    if (hollows[0].isDeep(x, y, z)) {
      hit.distance = -50;
      set(hit.normal, 0, 1, 0);
    } else {
      hit.distance = (y - floor.high) * k;
      set(hit.normal, -floor.gx * k, k, -floor.gz * k);
    }
    for (let i = 0; i < hollows.length; i += 1) hollows[i].carve(where, y, hit);
    return hit.distance;
  }

  // ---- What it touches ---------------------------------------------------------------------------

  private feels(h: number): void {
    const { shape: { form, size }, near, round, v, w } = this, mind = SKIN + (root(v.x, v.y, v.z) + root(w.x, w.y, w.z) * size) * h;
    if (form === 'ball') this.feelsRound(mind, h);
    else this.feelsDots(mind, h);
    if (form === 'sheet') for (let i = 0; i < near.length; i += 1) this.poked(near[i], mind, h, EACH * (1 + round[i]) + 1);
  }

  /** The point of the ball that is farthest that way, from its middle, into `p`. */
  private farthest(x: number, y: number, z: number): void {
    const { turn: t, shape: { half } } = this;
    const a = (t[0] * x + t[1] * y + t[2] * z) * half.x, b = (t[3] * x + t[4] * y + t[5] * z) * half.y, c = (t[6] * x + t[7] * y + t[8] * z) * half.z, l = 1 / Math.max(1e-9, root(a, b, c));
    const i = a * half.x * l, j = b * half.y * l, k = c * half.z * l;
    set(p, t[0] * i + t[3] * j + t[6] * k, t[1] * i + t[4] * j + t[7] * k, t[2] * i + t[5] * j + t[8] * k);
  }

  private feelsRound(mind: number, h: number): void {
    const { at: { x, y, z }, near, round } = this;
    this.ground(x, y, z);
    // Straight down into the ground, and all round that a little to the side: it may lie in a hollow, or between two bumps.
    const nx = out.x, ny = out.y, nz = out.z, l = 1 / Math.max(1e-6, Math.sqrt(ny * ny + nz * nz)), ax = Math.abs(nx) < 0.9 ? 0 : 1, sx = ax === 0 ? 0 : -nz, sy = ax === 0 ? nz : 0, sz = ax === 0 ? -ny : nx, s = ax === 0 ? l : 1 / Math.max(1e-6, Math.sqrt(nx * nx + nz * nz));
    const ux = sx * s, uy = sy * s, uz = sz * s, vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    for (let i = 0; i < ROUNDS_ABOUT.length; i += 2) {
      const c = ROUNDS_ABOUT[i], e = ROUNDS_ABOUT[i + 1];
      this.farthest(-(nx + ux * c + vx * e), -(ny + uy * c + vy * e), -(nz + uz * c + vz * e));
      const px = p.x, py = p.y, pz = p.z, d = this.ground(x + px, y + py, z + pz);
      if (d < mind) this.touch(px, py, pz, out, d, 'soil', h, Math.abs(px * out.x + py * out.y + pz * out.z), i);
    }
    for (let i = 0; i < near.length; i += 1) {
      const s1 = near[i];
      solidDistance(s1, x, y, z, n);
      this.farthest(-n.x, -n.y, -n.z);
      let d = solidDistance(s1, x + p.x, y + p.y, z + p.z, n);
      if (d >= mind + this.shape.size) continue;
      // Where that comes to is a better place to ask from.
      this.farthest(-n.x, -n.y, -n.z);
      d = solidDistance(s1, x + p.x, y + p.y, z + p.z, n);
      if (d < mind) this.touch(p.x, p.y, p.z, n, d, s1.kind, h, Math.abs(p.x * n.x + p.y * n.y + p.z * n.z), EACH + round[i]);
    }
  }

  private feelsDots(mind: number, h: number): void {
    const { at: { x, y, z }, turn: t, near, round, balls, shape: { dots } } = this;
    for (let i = 0; i < dots.length; i += 4) {
      const a = dots[i], b = dots[i + 1], c = dots[i + 2], r = dots[i + 3], px = t[0] * a + t[3] * b + t[6] * c, py = t[1] * a + t[4] * b + t[7] * c, pz = t[2] * a + t[5] * b + t[8] * c, qx = x + px, qy = y + py, qz = z + pz;
      const d = this.ground(qx, qy, qz) - r;
      if (d < mind) this.touch(px - out.x * r, py - out.y * r, pz - out.z * r, out, d, 'soil', h, r, i);
      for (let k = 0; k < near.length; k += 1) {
        const o = round[k], dx = qx - balls[o], dy = qy - balls[o + 1], dz = qz - balls[o + 2], most = balls[o + 3] + r + mind;
        if (dx * dx + dy * dy + dz * dz > most * most) continue;
        const e = solidDistance(near[k], qx, qy, qz, n) - r;
        if (e < mind) this.touch(px - n.x * r, py - n.y * r, pz - n.z * r, n, e, near[k].kind, h, r, i + EACH * (1 + round[k]));
      }
    }
  }

  /** What sticks up under a sheet, or into it, between its dots: the ends of a stem or a twig, and the top of a stone. */
  private poked(s: Solid, mind: number, h: number, which: number): void {
    const { at, turn: t } = this;
    if (s.shape === 'capsule') {
      this.pokes(s.ax, s.ay, s.az, s.ra, s.kind, mind, h, which);
      this.pokes(s.bx, s.by, s.bz, s.rb, s.kind, mind, h, which + 1);
      // And where it runs along under it.
      const dx = s.bx - s.ax, dy = s.by - s.ay, dz = s.bz - s.az, k = Math.min(1, Math.max(0, ((at.x - s.ax) * dx + (at.y - s.ay) * dy + (at.z - s.az) * dz) / Math.max(1e-9, dx * dx + dy * dy + dz * dz)));
      if (k > 0 && k < 1) this.pokes(s.ax + dx * k, s.ay + dy * k, s.az + dz * k, s.ra + (s.rb - s.ra) * k, s.kind, mind, h, which + 2);
    } else if (s.shape === 'ellipsoid') {
      // Its point that is farthest toward the sheet's own up, or down.
      const { up, side } = s, zx = side.y * up.z - side.z * up.y, zy = side.z * up.x - side.x * up.z, zz = side.x * up.y - side.y * up.x, over = (at.x - s.x) * t[3] + (at.y - s.y) * t[4] + (at.z - s.z) * t[5] < 0 ? -1 : 1, ux = t[3] * over, uy = t[4] * over, uz = t[5] * over;
      const a = (side.x * ux + side.y * uy + side.z * uz) * s.rx, b = (up.x * ux + up.y * uy + up.z * uz) * s.ry, c = (zx * ux + zy * uy + zz * uz) * s.rz, l = 1 / Math.max(1e-9, root(a, b, c)), i = a * s.rx * l, j = b * s.ry * l, k = c * s.rz * l;
      this.pokes(s.x + side.x * i + up.x * j + zx * k, s.y + side.y * i + up.y * j + zy * k, s.z + side.z * i + up.z * j + zz * k, 0, s.kind, mind, h, which);
    }
  }

  /** A blunt point, `r` round, against the sheet. */
  private pokes(px: number, py: number, pz: number, r: number, kind: SurfaceKind, mind: number, h: number, which: number): void {
    const { at, turn: t, shape: { faces, size, dots } } = this, dx = px - at.x, dy = py - at.y, dz = pz - at.z, most = size + r + mind;
    if (dx * dx + dy * dy + dz * dz > most * most) return;
    // In the sheet's own frame.
    const x = t[0] * dx + t[1] * dy + t[2] * dz, y = t[3] * dx + t[4] * dy + t[5] * dz, z = t[6] * dx + t[7] * dy + t[8] * dz, thin = dots[3];
    let best = Infinity, qx = 0, qy = 0, qz = 0;
    for (let i = 0; i < faces.length; i += 9) {
      const d = this.toFace(faces, i, x, y, z);
      if (d >= best) continue;
      best = d;
      qx = p.x;
      qy = p.y;
      qz = p.z;
    }
    const far = Math.sqrt(best), d = far - r - thin;
    // Only what is over or under it: past its rim the dots feel it.
    if (d >= mind || far < 1e-6) return;
    const k = 1 / far, nx = (qx - x) * k, ny = (qy - y) * k, nz = (qz - z) * k;
    set(n, t[0] * nx + t[3] * ny + t[6] * nz, t[1] * nx + t[4] * ny + t[7] * nz, t[2] * nx + t[5] * ny + t[8] * nz);
    this.touch(t[0] * qx + t[3] * qy + t[6] * qz - n.x * thin, t[1] * qx + t[4] * qy + t[7] * qz - n.y * thin, t[2] * qx + t[5] * qy + t[8] * qz - n.z * thin, n, d, kind, h, thin, which);
  }

  /** The nearest place on a triangle, into `p`, and how far that is, squared. */
  private toFace(f: Float64Array, i: number, x: number, y: number, z: number): number {
    const ax = f[i], ay = f[i + 1], az = f[i + 2], ux = f[i + 3] - ax, uy = f[i + 4] - ay, uz = f[i + 5] - az, vx = f[i + 6] - ax, vy = f[i + 7] - ay, vz = f[i + 8] - az, px = x - ax, py = y - ay, pz = z - az;
    const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, pu = px * ux + py * uy + pz * uz, pv = px * vx + py * vy + pz * vz, det = uu * vv - uv * uv;
    let a = (pu * vv - pv * uv) / Math.max(1e-12, det), b = (pv * uu - pu * uv) / Math.max(1e-12, det);
    if (a < 0 || b < 0 || a + b > 1) {
      // Off it: the nearest of its three sides.
      let least = Infinity, sa = 0, sb = 0;
      const side = (s: number, t: number): void => {
        const ex = ux * s + vx * t - px, ey = uy * s + vy * t - py, ez = uz * s + vz * t - pz, d = ex * ex + ey * ey + ez * ez;
        if (d >= least) return;
        least = d;
        sa = s;
        sb = t;
      };
      const k0 = Math.min(1, Math.max(0, pu / Math.max(1e-12, uu))), k1 = Math.min(1, Math.max(0, pv / Math.max(1e-12, vv))), k2 = Math.min(1, Math.max(0, (pv - pu + uu - uv) / Math.max(1e-12, uu - 2 * uv + vv)));
      side(k0, 0);
      side(0, k1);
      side(1 - k2, k2);
      a = sa;
      b = sb;
    }
    const qx = ux * a + vx * b, qy = uy * a + vy * b, qz = uz * a + vz * b;
    set(p, ax + qx, ay + qy, az + qz);
    return (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2;
  }

  /** It touches something there, or will in this step. `d`: how far that still is. `round`: how big the ball is that it would roll on there, cm. `which`: a number for this place of it on that very thing. */
  private touch(rx: number, ry: number, rz: number, normal: Vec3, d: number, kind: SurfaceKind, h: number, round: number, which: number): void {
    const { touches: c, v, w, stuff } = this;
    let i = this.many;
    if (i === MOST) {
      // The one that matters least makes way.
      i = 0;
      for (let k = 1; k < MOST; k += 1) if (c[k * N + DEEP] < c[i * N + DEEP]) i = k;
      if (-d <= c[i * N + DEEP]) return;
    } else this.many += 1;
    const o = i * N, { x: nx, y: ny, z: nz } = normal, comes = (v.x + w.y * rz - w.z * ry) * nx + (v.y + w.z * rx - w.x * rz) * ny + (v.z + w.x * ry - w.y * rx) * nz, soft = softness(kind), tired = 1 + Math.max(0, this.touched - TIRES.tires) * TIRES.harder;
    if (-comes > this.blow) this.blow = -comes;
    c[o + R] = rx;
    c[o + R + 1] = ry;
    c[o + R + 2] = rz;
    c[o + OUT] = nx;
    c[o + OUT + 1] = ny;
    c[o + OUT + 2] = nz;
    c[o + DEEP] = -d;
    c[o + WHICH] = which;
    c.fill(0, o + PUSH, o + GRIP);
    c.fill(0, o + HELD, o + HELD + 3);
    c[o + GRIP] = stuff.grips * tired;
    c[o + ROLL] = stuff.rolls * tired * round;
    // It may come as far as it can go, and if that is up to it already it hops back, if it was fast.
    c[o + WANTS] = -comes > HOPS && d + comes * h <= 0 ? -comes * stuff.bounce * soft : d > 0 ? -d / h : 0;
    if (c[o + WANTS] <= 0) this.goesOn(o, which, h);
    const e = this.eased, ax = ry * nz - rz * ny, ay = rz * nx - rx * nz, az = rx * ny - ry * nx;
    c[o + STIFF] = 1 / (1 + e[0] * ax * ax + e[1] * ay * ay + e[2] * az * az + 2 * (e[3] * ax * ay + e[4] * ax * az + e[5] * ay * az));
  }

  /** What pushed there a step ago most likely does so now. */
  private goesOn(o: number, which: number, h: number): void {
    const { touches: c, before: b, had, long } = this, k = (AGAIN * h) / long;
    for (let i = 0; i < had * N; i += N) {
      if (b[i + WHICH] !== which) continue;
      c[o + PUSH] = b[i + PUSH] * k;
      // Along what it lies on, which may lean another way by now.
      const x = b[i + RUB] * k, y = b[i + RUB + 1] * k, z = b[i + RUB + 2] * k, s = x * c[o + OUT] + y * c[o + OUT + 1] + z * c[o + OUT + 2];
      c[o + RUB] = x - c[o + OUT] * s;
      c[o + RUB + 1] = y - c[o + OUT + 1] * s;
      c[o + RUB + 2] = z - c[o + OUT + 2] * s;
      for (let j = 0; j < 3; j += 1) c[o + HELD + j] = b[i + HELD + j] * k;
      return;
    }
  }

  // ---- What that does to it ------------------------------------------------------------------------

  private pushes(h: number): void {
    const { touches: c, many, v, w, eased: e } = this;
    let deepest = 0, real = false;
    // A push there, for each mg of it.
    const push = (o: number, x: number, y: number, z: number): void => {
      v.x += x;
      v.y += y;
      v.z += z;
      this.spins(c[o + 1] * z - c[o + 2] * y, c[o + 2] * x - c[o] * z, c[o] * y - c[o + 1] * x);
    };
    if (this.shape.form === 'sheet') this.tips(h);
    for (let o = 0; o < many * N; o += N) {
      const k = c[o + PUSH];
      if (k <= 0) continue;
      push(o, c[o + OUT] * k + c[o + RUB], c[o + OUT + 1] * k + c[o + RUB + 1], c[o + OUT + 2] * k + c[o + RUB + 2]);
      this.spins(c[o + HELD], c[o + HELD + 1], c[o + HELD + 2]);
    }
    for (let round = 0; round < ROUNDS; round += 1) {
      for (let i = 0; i < many; i += 1) {
        const o = i * N, rx = c[o], ry = c[o + 1], rz = c[o + 2], nx = c[o + 3], ny = c[o + 4], nz = c[o + 5];
        // Out of it.
        let x = v.x + w.y * rz - w.z * ry, y = v.y + w.z * rx - w.x * rz, z = v.z + w.x * ry - w.y * rx;
        const had = c[o + PUSH], now = Math.max(0, had + (c[o + WANTS] - (x * nx + y * ny + z * nz)) * c[o + STIFF]);
        if (now !== had) {
          c[o + PUSH] = now;
          push(o, nx * (now - had), ny * (now - had), nz * (now - had));
        }
        if (now <= 0) continue;
        real = true;
        // Along it, as hard as it grips.
        x = v.x + w.y * rz - w.z * ry;
        y = v.y + w.z * rx - w.x * rz;
        z = v.z + w.x * ry - w.y * rx;
        const s = x * nx + y * ny + z * nz;
        x -= nx * s;
        y -= ny * s;
        z -= nz * s;
        const slides = root(x, y, z);
        if (slides > 1e-6) {
          const tx = x / slides, ty = y / slides, tz = z / slides, ax = ry * tz - rz * ty, ay = rz * tx - rx * tz, az = rx * ty - ry * tx;
          const k = slides / (1 + e[0] * ax * ax + e[1] * ay * ay + e[2] * az * az + 2 * (e[3] * ax * ay + e[4] * ax * az + e[5] * ay * az));
          let jx = c[o + RUB] - tx * k, jy = c[o + RUB + 1] - ty * k, jz = c[o + RUB + 2] - tz * k;
          const j = root(jx, jy, jz), most = c[o + GRIP] * now;
          if (j > most) {
            jx *= most / j;
            jy *= most / j;
            jz *= most / j;
          }
          push(o, jx - c[o + RUB], jy - c[o + RUB + 1], jz - c[o + RUB + 2]);
          c[o + RUB] = jx;
          c[o + RUB + 1] = jy;
          c[o + RUB + 2] = jz;
        }
        // And against rolling, as soft as it is.
        const whirls = root(w.x, w.y, w.z);
        if (whirls > 1e-6) {
          const tx = w.x / whirls, ty = w.y / whirls, tz = w.z / whirls, k = whirls / (e[0] * tx * tx + e[1] * ty * ty + e[2] * tz * tz + 2 * (e[3] * tx * ty + e[4] * tx * tz + e[5] * ty * tz));
          let jx = c[o + HELD] - tx * k, jy = c[o + HELD + 1] - ty * k, jz = c[o + HELD + 2] - tz * k;
          const j = root(jx, jy, jz), most = c[o + ROLL] * now;
          if (j > most) {
            jx *= most / j;
            jy *= most / j;
            jz *= most / j;
          }
          this.spins(jx - c[o + HELD], jy - c[o + HELD + 1], jz - c[o + HELD + 2]);
          c[o + HELD] = jx;
          c[o + HELD + 1] = jy;
          c[o + HELD + 2] = jz;
        }
      }
    }
    if (real && this.touched < 0) this.touched = 0;
    for (let i = 0; i < many; i += 1) deepest = Math.max(deepest, c[i * N + DEEP]);
    if (deepest > SLOP) this.rights(h);
  }

  /** Nothing flat stays standing on its edge. */
  private tips(h: number): void {
    const { turn: t, shape: { size } } = this, up = t[4], flat = Math.sqrt(t[3] * t[3] + t[5] * t[5]);
    if (Math.abs(up) >= FLAT || flat < 1e-3) return;
    // About the way it stands, to the side its face looks up on already.
    const k = (GRAVITY * h * TIPS * size * (1 - Math.abs(up) / FLAT) * (up < 0 ? -1 : 1)) / flat;
    this.spins(-t[5] * k, 0, t[3] * k);
  }

  /** Whatever of it is in something comes out again, a little at a time, and without getting faster by it. */
  private rights(h: number): void {
    const { touches: c, many, at } = this;
    let mx = 0, my = 0, mz = 0, ax = 0, ay = 0, az = 0;
    const e = this.eased, most = Math.min(1, h / STEP);
    for (let round = 0; round < 3; round += 1) {
      for (let i = 0; i < many; i += 1) {
        const o = i * N, deep = c[o + DEEP] - SLOP;
        if (deep <= 0) continue;
        const rx = c[o], ry = c[o + 1], rz = c[o + 2], nx = c[o + 3], ny = c[o + 4], nz = c[o + 5], wants = Math.min(RIGHTS_MOST, deep * RIGHTS) * most;
        const has = (mx + ay * rz - az * ry) * nx + (my + az * rx - ax * rz) * ny + (mz + ax * ry - ay * rx) * nz, k = (wants - has) * c[o + STIFF];
        if (k <= 0) continue;
        mx += nx * k;
        my += ny * k;
        mz += nz * k;
        const x = (ry * nz - rz * ny) * k, y = (rz * nx - rx * nz) * k, z = (rx * ny - ry * nx) * k;
        ax += e[0] * x + e[3] * y + e[4] * z;
        ay += e[3] * x + e[1] * y + e[5] * z;
        az += e[4] * x + e[5] * y + e[2] * z;
      }
    }
    set(at, at.x + mx, at.y + my, at.z + mz);
    const turned = root(ax, ay, az), k = turned > 0.1 ? 0.1 / turned : 1;
    this.turns(ax * k, ay * k, az * k);
  }

  /** A twist, for each mg. */
  private spins(x: number, y: number, z: number): void {
    const { w, eased: e } = this;
    w.x += e[0] * x + e[3] * y + e[4] * z;
    w.y += e[3] * x + e[1] * y + e[5] * z;
    w.z += e[4] * x + e[5] * y + e[2] * z;
  }

  // ---- The air -------------------------------------------------------------------------------------

  private blows(h: number): void {
    const { v, w, turn: t, air, shape: { form, area, end, long, light } } = this, fast = root(v.x, v.y, v.z);
    if (fast < 1) return;
    // The smaller and slower, the thicker the air is to it (`aero.ts`).
    const re = Math.max(1e-3, (air * fast * long) / VISCOSITY), thick = 1 + 10 / Math.cbrt(re * re), q = 0.5 * air * fast * light * thick;
    if (form === 'ball') {
      const k = 1 / (1 + q * area * ROUND.drag * h);
      set(v, v.x * k, v.y * k, v.z * k);
      return;
    }
    // A stick is held up across its length and hardly along it, a sheet by its face and hardly by its rim.
    const o = form === 'stick' ? 6 : 3, along = v.x * t[o] + v.y * t[o + 1] + v.z * t[o + 2], ax = t[o] * along, ay = t[o + 1] * along, az = t[o + 2] * along, bx = v.x - ax, by = v.y - ay, bz = v.z - az;
    const ka = 1 / (1 + q * (form === 'stick' ? end * LONG.end : area * SHEET.face) * h), kb = 1 / (1 + q * area * (form === 'stick' ? LONG.side : SHEET.rim) * h);
    set(v, ax * ka + bx * kb, ay * ka + by * kb, az * ka + bz * kb);
    const whirls = root(w.x, w.y, w.z);
    if (form === 'stick') {
      const k = 1 / (1 + (q * area * LONG.calms + 0.4 * air * area * light * whirls) * h);
      set(w, w.x * k, w.y * k, w.z * k);
      return;
    }
    // What holds a sheet up holds it nearer to the edge that goes ahead: that edge is lifted, it swings back, and so it goes to and fro on its way down.
    const lift = -along * (1 - ka), k = (SHEET.ahead * long) / fast;
    this.spins((by * t[5] - bz * t[4]) * lift * k, (bz * t[3] - bx * t[5]) * lift * k, (bx * t[4] - by * t[3]) * lift * k);
    const calm = 1 / (1 + (air * area * light * (SHEET.calms * fast + SHEET.whirls * long * whirls)) * h);
    set(w, w.x * calm, w.y * calm, w.z * calm);
  }

  // ---- Where it is -----------------------------------------------------------------------------------

  private outward(v: Vec3, into: Vec3): Vec3 {
    const { turn: t } = this;
    return set(into, t[0] * v.x + t[3] * v.y + t[6] * v.z, t[1] * v.x + t[4] * v.y + t[7] * v.z, t[2] * v.x + t[5] * v.y + t[8] * v.z);
  }

  /** Turned by so much about each axis at once, rad: small, or it comes to a little less. Without a sine in it, so that all phones come to the same. */
  private turns(x: number, y: number, z: number): void {
    const { turn: t } = this, a = x / 2, b = y / 2, c = z / 2, k = 2 / (1 + a * a + b * b + c * c);
    if (x !== 0 || y !== 0 || z !== 0) {
      const xx = 1 - k * (b * b + c * c), xy = k * (a * b - c), xz = k * (a * c + b), yx = k * (a * b + c), yy = 1 - k * (a * a + c * c), yz = k * (b * c - a), zx = k * (a * c - b), zy = k * (b * c + a), zz = 1 - k * (a * a + b * b);
      for (let i = 3; i < 9; i += 3) {
        const u = t[i], v = t[i + 1], w = t[i + 2];
        t[i] = xx * u + xy * v + xz * w;
        t[i + 1] = yx * u + yy * v + yz * w;
        t[i + 2] = zx * u + zy * v + zz * w;
      }
      // Unit, and square to each other.
      let l = 1 / root(t[3], t[4], t[5]);
      t[3] *= l;
      t[4] *= l;
      t[5] *= l;
      const s = t[3] * t[6] + t[4] * t[7] + t[5] * t[8];
      t[6] -= t[3] * s;
      t[7] -= t[4] * s;
      t[8] -= t[5] * s;
      l = 1 / root(t[6], t[7], t[8]);
      t[6] *= l;
      t[7] *= l;
      t[8] *= l;
      t[0] = t[4] * t[8] - t[5] * t[7];
      t[1] = t[5] * t[6] - t[3] * t[8];
      t[2] = t[3] * t[7] - t[4] * t[6];
    }
    const { eased: e, shape: { spin: { x: i, y: j, z: m } } } = this;
    e[0] = t[0] * t[0] * i + t[3] * t[3] * j + t[6] * t[6] * m;
    e[1] = t[1] * t[1] * i + t[4] * t[4] * j + t[7] * t[7] * m;
    e[2] = t[2] * t[2] * i + t[5] * t[5] * j + t[8] * t[8] * m;
    e[3] = t[0] * t[1] * i + t[3] * t[4] * j + t[6] * t[7] * m;
    e[4] = t[0] * t[2] * i + t[3] * t[5] * j + t[6] * t[8] * m;
    e[5] = t[1] * t[2] * i + t[4] * t[5] * j + t[7] * t[8] * m;
  }

  /** Let go of deep in the ground, with nothing hollow there: it starts right on top of it. */
  private freed(): void {
    const { at, shape: { size } } = this;
    if (this.reaches(at.x, at.y, at.z) < -size) {
      this.floor.at(at.x, at.z);
      at.y = this.floor.high + size;
    }
    this.turns(0, 0, 0);
  }

  private remember(): void {
    const { was, at, turn } = this;
    set(was.at, at.x, at.y, at.z);
    was.turn.set(turn);
  }

  /** Where it is to be drawn: `k` of the way from the last step but one to the last. */
  private draw(k: number): void {
    const { place, was, at, turn: t, shape: { middle } } = this, u = was.turn, mix = (i: number): number => between(u[i], t[i], k);
    const { up, forward } = place;
    let x = mix(3), y = mix(4), z = mix(5), l = root(x, y, z);
    // Half a turn in one step: then it is where it is.
    if (l < 0.2) {
      x = t[3];
      y = t[4];
      z = t[5];
      l = 1;
    }
    set(up, x / l, y / l, z / l);
    x = mix(6);
    y = mix(7);
    z = mix(8);
    const s = x * up.x + y * up.y + z * up.z;
    x -= up.x * s;
    y -= up.y * s;
    z -= up.z * s;
    l = root(x, y, z);
    if (l < 0.2) {
      const m = t[6] * up.x + t[7] * up.y + t[8] * up.z;
      x = t[6] - up.x * m;
      y = t[7] - up.y * m;
      z = t[8] - up.z * m;
      l = Math.max(1e-6, root(x, y, z));
    }
    set(forward, x / l, y / l, z / l);
    // From its middle of weight back to its own.
    const sx = up.y * forward.z - up.z * forward.y, sy = up.z * forward.x - up.x * forward.z, sz = up.x * forward.y - up.y * forward.x;
    place.wx = between(was.at.x, at.x, k) - (sx * middle.x + up.x * middle.y + forward.x * middle.z);
    place.height = between(was.at.y, at.y, k) - (sy * middle.x + up.y * middle.y + forward.y * middle.z);
    place.wz = between(was.at.z, at.z, k) - (sz * middle.x + up.z * middle.y + forward.z * middle.z);
  }
}

/** It has come to rest already, and only has to be held where it is: so long it may still take, s, if what it lay on is gone; and so little it may stir, cm, and turn, 1 less the cosine, and still lie as it was told to. */
const HOLDS = 0.7, STIRS = 0.06, LEANS = 0.02;
const NOWHERE = Object.freeze(v3());

/**
 * Where something lies that is said to have come to rest here: just so. But when what it lay on has been carried off since, or the ground is another, it comes down from there, and lies where that takes it. It has rolled
 * enough by then and only drops or tips over.
 */
export function liesOn(load: Load, at: Place, under: Under): Place {
  const f = new Fall(load, at, NOWHERE, under, 1.2);
  f.touched = TIRES.ends - HOLDS;
  const { wx, height, wz, up, forward } = f.finish(), as = (a: Vec3, b: Vec3): boolean => 1 - (a.x * b.x + a.y * b.y + a.z * b.z) < LEANS;
  return root(wx - at.wx, height - at.height, wz - at.wz) < STIRS && as(up, at.up) && as(forward, at.forward) ? at : { wx, height, wz, up: { ...up }, forward: { ...forward } };
}

/** Straight down, and six ways round that, each half as far to the side as down. */
const ROUNDS_ABOUT: readonly number[] = Object.freeze([0, 0, ...Array.from({ length: 6 }, (_, i) => [Math.cos((i * Math.PI) / 3) * 0.55, Math.sin((i * Math.PI) / 3) * 0.55]).flat()]);
