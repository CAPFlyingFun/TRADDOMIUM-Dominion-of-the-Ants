/**
 * HOW A WORM LIES AND CRAWLS. It has no feet and no bones: it is a bag of water with rings of muscle round it. Where a ring
 * draws tight that part gets thin and long, and where the long muscles draw it gets short and thick. The thick part is
 * pressed to the soil and stands still, and the thin part in between slides on; then the wave of thick and thin has moved
 * on toward the tail, and the worm forward (Quillin 1999; Seymour 1969: 5 to 20 waves a minute).
 *
 * Here the wave goes by the way the head has made, not by the clock, at just the rate at which THE THICK PARTS STAND STILL on
 * the ground. Stop it, and the wave stops. The body lies on the way the head came: where the worm's head was, all of it goes.
 * What came before moved the joints of a chain and they slid about (`engine/fauna/motion.ts`); here every joint is laid by
 * itself, at the place along the way that its bit of skin has reached.
 *
 * The way is kept as crumbs: where it was, how high what it lay on was there, and how deep it was in the ground. So a worm
 * comes out of the soil head first and goes back in head first, through one hole. A crumb also knows how far the worm has to
 * lift itself there to lie on what is on the ground, a dead leaf or a pebble, instead of running through it. That is dear to
 * find out, so where nobody can see it nobody asks (`blind`), and as soon as somebody can it is found crumb by crumb.
 *
 * BITTEN, IT THROWS ITSELF ABOUT (`whip`). Then its joints no longer lie on its way: from its middle outward each is laid at its
 * own distance from the last, in a direction that swings wildly to either side and up, so it whips and flops and never gets
 * longer or shorter. Its muscles draw tight and let go meanwhile, so rings run along it, and it rolls to and fro about itself. As
 * it calms down it comes to lie on its way again. What of it is in its tunnel can only squirm there: no farther than it has room. Pure.
 */
import type { WorldPoint } from '../../../engine/world/coords';
import { WORM, WORM_THICKEST } from '../../settings';
import { radiusAt } from './body';

/** Crumbs a body length, and how many lengths of way are kept: it may lie a little behind the end of its own length. */
const CRUMBS = 50, KEPT = 1.4;
const CAPACITY = Math.ceil(CRUMBS * KEPT);
/** What a crumb is: where, how high it lay there, how deep in the ground, and how far lifted. */
const CRUMB = 5;
/** Under this deep, times how thick it is, it goes under what lies on the ground and not over it. */
const UNDER = 1.6;
/** Crumbs a frame it finds that out for when it has just come into being, or into sight. */
const ASKS = 4;
/** So many joints before and behind what it lies on it is lifted too: a thing is not a step to it. */
const HUMP = 3;
/** Farther than this in a frame, lengths, and it was put there. */
const BROKEN = 0.3;
/** cm/s: under this it lies still. Seconds: how quickly it gets going, comes up into sight, shrinks back and dares out again. */
const GOING = 0.12, STARTS = 0.5, SHOWS = 0.7, SHRINKS = 0.07, DARES = 1.6;
/** Lying still, the wave is this much of itself, and runs on so fast, radians a second. */
const CALM = 0.18, BREATHES = 0.7;
/** The front of it that feels its way about, a share of its length. */
const FEELS = 0.13;
/** How far its belly gives, a share of how thick it is. */
export const GIVES = 0.1;
const TAU = Math.PI * 2;
/** The thickest it gets, times how thick it is at rest. */
const SWOLLEN = WORM_THICKEST / WORM.thick;

export interface CrawlStep {
  readonly at: WorldPoint;
  /** Of what is under its head: on the ground it is the ground's. */
  readonly height: number;
  readonly heading: number;
  readonly alarmed: boolean;
  /** False once it is no longer among the living: it goes down where it lies. */
  readonly here: boolean;
  /** How wildly it throws itself about, 0..1. Left out: not at all. */
  readonly wild?: number;
  /** How fast it does that, 1 being as fast as `SWINGS` and `TOSSES` say. */
  readonly tempo?: number;
  /** It lies dead: nothing of it stirs. */
  readonly limp?: boolean;
  /** It is in a tunnel, and there to be seen though the ground is over it. */
  readonly tunnel?: boolean;
  /** Half as wide as that tunnel is, cm. */
  readonly wide?: number;
  /** Nobody can see whether it lies on what is there or runs through it. */
  readonly blind?: boolean;
}

/** How far to either side and up its body swings, radians; how many swings there are along it, and how fast they run, a second: two together never come out the same. */
const SWINGS = Object.freeze({ aside: [1.25, 0.75], up: [0.5, 0.3], along: [0.85, 1.7], turns: [12.5, 8.3] });
/** It throws all of itself into the air this high, in how thick it is, and so often a second. */
const TOSS = 3.2, TOSSES = 1.7;
/** How far its muscles draw tight then, a share of how thick it is, over how much of it, and how fast that runs along it, a second; and how far it rolls about itself, radians: two waves of that, the same way. */
const CLENCHES = Object.freeze({ by: 0.2, along: 3.4, turns: 9.2 }), ROLLS = Object.freeze({ by: [0.8, 0.45], along: [0.6, 1.9], turns: [4.1, 7.7] });
/** In a tunnel it presses to the one side and the other by turns: so much of the room there is, and how that runs along it. */
const SQUIRM = Object.freeze({ share: 0.85, along: 2.3, turns: 7.4 });
/** Seconds it takes to get going, and to come to lie as it lay. */
const BURSTS = 0.09, SETTLES = 0.35;

export class Crawl {
  /** Every joint, head first: where its middle is in the world, cm, how thick it is there, and how much longer than at rest. */
  readonly x = new Float64Array(WORM.joints);
  readonly y = new Float64Array(WORM.joints);
  readonly z = new Float64Array(WORM.joints);
  readonly r = new Float64Array(WORM.joints);
  /** How many times as thick as at rest. */
  readonly swell = new Float64Array(WORM.joints).fill(1);
  /** How far it is rolled about itself there, radians. */
  readonly roll = new Float64Array(WORM.joints);
  /** 0 all under the ground .. 1 as it should be. */
  shown = 0;
  private readonly way = new Float64Array(CAPACITY * CRUMB);
  private newest = -1;
  private count = 0;
  private phase = 0;
  private going = 0;
  private shrunk = 0;
  /** How wildly it throws itself about now, 0..1. */
  wild = 0;
  private limp = false;
  private hidden = false;
  private wide = 0;
  private clock: number;
  private wx = 0;
  private wz = 0;
  private readonly along = new Float64Array(WORM.joints);
  private readonly scratch = new Float64Array(WORM.joints);
  private readonly lifts = new Float64Array(WORM.joints);
  /** How far its head is lifted where it is, and where that was last asked. NaN: nobody has asked, there or at a crumb. */
  private lift = NaN;
  private askedX = Infinity;
  private askedZ = Infinity;
  /** There may be crumbs where nobody has asked. */
  private unsure = false;

  /** `size`: how many times the worm of the table. `own`: 0..1, so that no two feel about alike. */
  constructor(
    readonly size: number, own: number, private readonly groundAt: (at: WorldPoint) => number,
    /** How far a worm so thick has to lift itself to lie on what is on the ground there, cm. NaN: that isn't known yet. */
    private readonly liftAt: (at: WorldPoint, thick: number) => number = () => 0,
  ) {
    this.clock = own * 100;
    this.phase = own * TAU;
  }

  get length(): number {
    return WORM.long * this.size;
  }

  /** Something of it is out of the ground. */
  get out(): boolean {
    return this.top > 0 || this.hidden;
  }

  /** The most of it that stands out of the ground anywhere, cm; less than 0 under it. */
  private top = 0;

  step({ at, height, heading, alarmed, here, wild = 0, tempo = 1, limp = false, tunnel = false, wide = 0, blind = false }: CrawlStep, dt: number): void {
    const L = this.length, thick = WORM.thick * this.size, ground = this.groundAt(at), depth = Number.isFinite(ground) ? Math.max(0, ground - height) : 0;
    // Down in a tunnel it lies on the floor of that, whatever lumps the ground has over it.
    const deep = Math.min(1, depth / (thick * UNDER)), lumps = deep < 1 || !Number.isFinite(ground) ? this.bedAt(at.wx, at.wz, thick) : ground, bed = lumps + ((Number.isFinite(ground) ? ground : lumps) - lumps) * deep;
    const moved = this.count === 0 ? 0 : Math.hypot(at.wx - this.wx, at.wz - this.wz);
    if (blind) {
      this.lift = NaN;
      this.askedX = Infinity;
    } else if (Math.hypot(at.wx - this.askedX, at.wz - this.askedZ) > (0.4 * L) / CRUMBS) {
      this.lift = this.liftFor(at, depth, thick);
      this.askedX = at.wx;
      this.askedZ = at.wz;
    }
    if (this.count === 0 || moved > L * BROKEN) this.seed(at, heading, depth, thick);
    else if (Math.hypot(at.wx - this.way[this.newest * CRUMB], at.wz - this.way[this.newest * CRUMB + 1]) >= L / CRUMBS) this.drop(at.wx, at.wz, bed, depth, this.lift);
    if (this.unsure && !blind) this.askSome(thick);
    this.wx = at.wx;
    this.wz = at.wz;
    const real = moved > L * BROKEN ? 0 : moved;
    if (dt > 0) {
      const ease = (now: number, to: number, s: number): number => to + (now - to) * Math.exp(-dt / s);
      if (!limp) this.clock += dt * (1 + (tempo - 1) * this.wild);
      this.wild = ease(this.wild, wild, wild > this.wild ? BURSTS : SETTLES);
      if (this.wild < 0.005 && wild === 0) this.wild = 0;
      this.limp = limp;
      this.hidden = tunnel && this.shown > 0;
      this.wide = wide;
      this.going = ease(this.going, real / dt > GOING ? 1 : 0, STARTS);
      this.shrunk = ease(this.shrunk, alarmed ? 1 : 0, alarmed ? SHRINKS : DARES);
      this.shown = Math.min(1, Math.max(0, this.shown + (here ? dt : -dt) / SHOWS));
    }
    this.phase = (this.phase + (TAU * real) / (WORM.squeeze * WORM.wave * L) + (limp ? 0 : BREATHES * (1 - this.going) * dt)) % TAU;
    this.lay(at, bed, depth, L, thick);
  }

  /** What its belly lies on: soft as it is, it rests on the lumps and hangs a little into what is between them. */
  private bedAt(wx: number, wz: number, thick: number): number {
    const probe = { wx, wz } as unknown as WorldPoint & { wx: number; wz: number }, d = thick * 0.6;
    let sum = 0, most = -Infinity, n = 0;
    for (let i = 0; i < 5; i += 1) {
      probe.wx = wx + (i === 1 ? d : i === 2 ? -d : 0);
      probe.wz = wz + (i === 3 ? d : i === 4 ? -d : 0);
      const h = this.groundAt(probe);
      if (!Number.isFinite(h)) continue;
      sum += h;
      n += 1;
      if (h > most) most = h;
    }
    return n === 0 ? 0 : 0.35 * (sum / n) + 0.65 * most;
  }

  /** What lies under one that has just come into being is found a few crumbs a frame, the front first: it is still under the ground then. And so for one that comes into sight. */
  private askSome(thick: number): void {
    const { way } = this;
    let asks = ASKS;
    this.unsure = false;
    for (let k = 0; k < this.count && !this.unsure; k += 1) {
      const o = ((this.newest - k + CAPACITY) % CAPACITY) * CRUMB;
      if (!Number.isNaN(way[o + 4])) continue;
      if ((asks -= 1) >= 0) way[o + 4] = this.liftFor({ wx: way[o], wz: way[o + 1] } as unknown as WorldPoint, way[o + 3], thick);
      // The rest of them another time.
      this.unsure = Number.isNaN(way[o + 4]);
    }
  }

  /** Coming up it is lifted by and by. */
  private liftFor(at: WorldPoint, depth: number, thick: number): number {
    const share = 1 - depth / (thick * UNDER);
    return share <= 0 ? 0 : share * this.liftAt(at, thick);
  }

  private drop(wx: number, wz: number, bed: number, depth: number, lift: number): void {
    this.newest = (this.newest + 1) % CAPACITY;
    this.way.set([wx, wz, bed, depth, lift], this.newest * CRUMB);
    this.unsure ||= Number.isNaN(lift);
    if (this.count < CAPACITY) this.count += 1;
  }

  /** Straight behind its head, as deep as that is. */
  private seed(at: WorldPoint, heading: number, depth: number, thick: number): void {
    const step = this.length / CRUMBS, s = Math.sin(heading), c = Math.cos(heading);
    this.count = 0;
    this.newest = -1;
    for (let i = CAPACITY - 1; i >= 0; i -= 1) {
      const wx = at.wx - s * step * i, wz = at.wz - c * step * i;
      this.drop(wx, wz, this.bedAt(wx, wz, thick), depth, NaN);
    }
  }

  private lay(at: WorldPoint, bed: number, depth: number, L: number, thick: number): void {
    const { x, y, z, r, swell, along, way, lifts } = this, n = WORM.joints, amount = WORM.squeeze * (CALM + (1 - CALM) * this.going), sway = (amount * WORM.wave) / TAU;
    // How far behind the head's place each joint is, along the way.
    for (let i = 0; i < n; i += 1) {
      const s = i / (n - 1);
      along[i] = L * (s + sway * (1 + Math.sin((TAU * s) / WORM.wave - this.phase)) + WORM.pull * this.shrunk * (1 - s) ** 2);
    }
    // Along the crumbs, once. Where nobody has asked it isn't lifted.
    let px = at.wx, pz = at.wz, pb = bed, pd = depth, k = 0, done = 0, pl = this.lift || 0, dx = 0, dz = 0, qb = bed, qd = depth, ql = pl, span = 0;
    const next = (): boolean => {
      while (k < this.count) {
        const o = ((this.newest - k + CAPACITY) % CAPACITY) * CRUMB;
        k += 1;
        dx = way[o] - px;
        dz = way[o + 1] - pz;
        span = Math.hypot(dx, dz);
        if (span < 1e-6) continue;
        qb = way[o + 2];
        qd = way[o + 3];
        ql = way[o + 4] || 0;
        return true;
      }
      return false;
    };
    let more = next();
    for (let i = 0; i < n; i += 1) {
      while (more && done + span < along[i]) {
        done += span;
        px += dx;
        pz += dz;
        pb = qb;
        pd = qd;
        pl = ql;
        more = next();
      }
      // Past the last crumb it goes on as it was going.
      const f = span > 0 ? (along[i] - done) / span : 0, g = more ? f : 0;
      x[i] = px + dx * f;
      z[i] = pz + dz * f;
      const stretched = (along[Math.min(n - 1, i + 1)] - along[Math.max(0, i - 1)]) / ((L * (Math.min(n - 1, i + 1) - Math.max(0, i - 1))) / (n - 1));
      swell[i] = Math.min(1.4, Math.max(0.75, 1 / Math.sqrt(Math.max(0.3, stretched))));
      r[i] = radiusAt(i / (n - 1)) * this.size * swell[i];
      y[i] = pb + (qb - pb) * g - (pd + (qd - pd) * g) - (1 - this.shown) * thick * 2.6;
      lifts[i] = Math.max(pl, g > 0 ? ql : 0);
    }
    this.soften(y, 5);
    this.hump(lifts);
    this.soften(x, 2);
    this.soften(z, 2);
    if (!this.limp) this.feel(depth, thick);
    this.top = -Infinity;
    for (let i = 0; i < n; i += 1) {
      const lies = r[i] * (1 - GIVES);
      // The bed is where it lies: how far its back is over that is how far it is out, or under.
      y[i] += lies + lifts[i];
    }
    if (this.wild > 0) this.writhe(thick);
    else if (this.rolled) this.roll.fill(0);
    this.rolled = this.wild > 0;
    for (let i = 0; i < n; i += 4) {
      const g = this.groundAt({ wx: x[i], wz: z[i] } as unknown as WorldPoint);
      if (Number.isFinite(g)) this.top = Math.max(this.top, y[i] + r[i] - g);
    }
  }

  private rolled = false;
  /** Where each joint lies while nothing hurts it, and how much of it is in the tunnel, 0..1. */
  private readonly lies = new Float64Array(WORM.joints * 3);
  private readonly within = new Float64Array(WORM.joints);

  /** It throws itself about. What of it is in its tunnel squirms there. */
  private writhe(thick: number): void {
    const { x, y, z, r, swell, roll, size, wild, clock, hidden, lies, within } = this, n = WORM.joints;
    for (let i = 0; i < n; i += 1) {
      const s = i / (n - 1), [a, b] = ROLLS.by;
      const tight = 1 + CLENCHES.by * wild * Math.sin(TAU * CLENCHES.along * s - CLENCHES.turns * clock), was = swell[i];
      swell[i] = Math.min(SWOLLEN, was * tight);
      r[i] = radiusAt(s) * size * swell[i];
      // Where it is thick it lies as deep in the soil as before, and higher by as much as it is thicker.
      y[i] += (r[i] - r[i] * (was / swell[i])) * (1 - GIVES);
      roll[i] = wild * (a * Math.sin(TAU * ROLLS.along[0] * s - ROLLS.turns[0] * clock) + b * Math.sin(TAU * ROLLS.along[1] * s + ROLLS.turns[1] * clock));
      if (!hidden) continue;
      lies[i * 3] = x[i];
      lies[i * 3 + 1] = y[i];
      lies[i * 3 + 2] = z[i];
      const over = this.groundAt({ wx: x[i], wz: z[i] } as unknown as WorldPoint) - y[i] - r[i];
      within[i] = Number.isFinite(over) ? Math.min(1, Math.max(0, over / thick)) : 0;
    }
    this.whip(thick);
    if (!hidden) return;
    for (let i = 0; i < n; i += 1) {
      const w = within[i], o = i * 3;
      if (w === 0) continue;
      // To its side, level: and up the wall it is pressed to.
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = lies[b * 3] - lies[a * 3], dz = lies[b * 3 + 2] - lies[a * 3 + 2], l = Math.hypot(dx, dz) || 1;
      const room = Math.max(0, this.wide - r[i]) * SQUIRM.share, off = Math.sin(TAU * SQUIRM.along * (i / (n - 1)) - SQUIRM.turns * clock) * Math.min(1, wild * 2.5), aside = room * off, up = room * (1 - Math.sqrt(Math.max(0, 1 - off * off)));
      x[i] += (lies[o] + (dz / l) * aside - x[i]) * w;
      y[i] += (lies[o + 1] + up - y[i]) * w;
      z[i] += (lies[o + 2] - (dx / l) * aside - z[i]) * w;
    }
  }

  /** From its middle outward, each joint at its own distance from the last. */
  private whip(thick: number): void {
    const { x, y, z, r, wild, clock } = this, n = WORM.joints, mid = n >> 1, { aside, up, along, turns } = SWINGS;
    const toss = this.hidden ? 0 : Math.max(0, Math.sin(clock * TOSSES * TAU)) ** 2 * TOSS * thick * wild;
    const swing = (i: number, [a, b]: readonly number[], lag: number): number => {
      const s = i / (n - 1);
      return wild * (a * Math.sin(TAU * along[0] * s - turns[0] * clock + lag) + b * Math.sin(TAU * along[1] * s + turns[1] * clock + lag * 2.3));
    };
    // Where each joint was from the last, before any of them is moved.
    const dx = (i: number, k: number): number => x[i + k] - x[i], dy = (i: number, k: number): number => y[i + k] - y[i], dz = (i: number, k: number): number => z[i + k] - z[i];
    for (const k of [1, -1]) {
      let px = x[mid], py = y[mid] + toss, pz = z[mid], ax = dx(mid, k), ay = dy(mid, k), az = dz(mid, k);
      for (let i = mid; i + k >= 0 && i + k < n; i += k) {
        const long = Math.hypot(ax, ay, az), yaw = Math.atan2(ax, az) + swing(i, aside, 0), pitch = Math.asin(Math.max(-1, Math.min(1, long > 0 ? ay / long : 0))) + swing(i, up, 1.9), flat = Math.cos(pitch) * long;
        const more = i + 2 * k >= 0 && i + 2 * k < n, bx = more ? dx(i + k, k) : 0, by = more ? dy(i + k, k) : 0, bz = more ? dz(i + k, k) : 0;
        px += Math.sin(yaw) * flat;
        pz += Math.cos(yaw) * flat;
        py += Math.sin(pitch) * long;
        // The ground stops it.
        const ground = this.groundAt({ wx: px, wz: pz } as unknown as WorldPoint) + r[i + k] * (1 - GIVES);
        if (Number.isFinite(ground) && (!this.hidden || this.within[i + k] === 0)) py = Math.max(py, ground);
        x[i + k] = px;
        y[i + k] = py;
        z[i + k] = pz;
        ax = bx;
        ay = by;
        az = bz;
      }
    }
    y[mid] += toss;
  }

  /** Its front end feels its way, from side to side and up, while it is out. */
  private feel(depth: number, thick: number): void {
    const { x, y, z, clock } = this, n = WORM.joints, free = Math.max(0, 1 - depth / thick) * (1 - this.shrunk) * this.shown;
    if (free <= 0) return;
    const m = Math.ceil(FEELS * (n - 1)), ax = x[0] - x[m], az = z[0] - z[m], l = Math.hypot(ax, az);
    if (l < 1e-6) return;
    const aside = thick * (0.55 * Math.sin(clock * 0.9) + 0.35 * Math.sin(clock * 2.3 + 1)) * free, up = thick * (0.3 + 0.3 * Math.sin(clock * 1.3)) * free;
    for (let i = 0; i < m; i += 1) {
      const w = (1 - i / m) ** 2;
      x[i] += (az / l) * aside * w;
      z[i] -= (ax / l) * aside * w;
      y[i] += up * w;
    }
  }

  /** Never lower than it has to be, and no edges: the highest within `HUMP` joints, softened by no more than that. */
  private hump(v: Float64Array): void {
    const { scratch } = this, n = v.length;
    scratch.set(v);
    for (let i = 0; i < n; i += 1) {
      let most = 0;
      for (let k = Math.max(0, i - HUMP); k <= Math.min(n - 1, i + HUMP); k += 1) most = Math.max(most, scratch[k]);
      v[i] = most;
    }
    this.soften(v, HUMP);
  }

  private soften(v: Float64Array, times: number): void {
    const { scratch } = this, n = v.length;
    for (let t = 0; t < times; t += 1) {
      scratch.set(v);
      for (let i = 1; i < n - 1; i += 1) v[i] = 0.25 * scratch[i - 1] + 0.5 * scratch[i] + 0.25 * scratch[i + 1];
    }
  }
}
