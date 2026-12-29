/**
 * THE WAY A NESTMATE GOES, from where she is to where she wants to be: through the tunnels (`nest/ways.ts`) and over the ground
 * (`trail/path.ts`), in at a mouth and out at a mouth, and how far along it she is.
 *
 * Near the player the way over the ground is felt out as a trail of scent is, round what stands in it. Farther off it is a line
 * on the ground: nobody sees her walk it. WHAT WAS TRODDEN IS USED AGAIN: the way out is the way home, and whoever sets out for the
 * same place later finds it lying there, which is what a trail of scent is for.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { NestPlan } from '../nest/plan';
import { TrailPath, type PathWorld, type Place, type Step } from '../trail/path';
import { set, v3, type Vec3 } from '../vec';

/** cm. So far outside the rim of a mouth the way over the ground begins. */
const OUTSIDE = 1.6;
/** Two places this near to each other are the same one, cm. */
const SAME = 5;
/** So many ways are remembered. */
const REMEMBERED = 14;
/** From one place to the next on a line that nobody sees, cm. */
const FAR_STRIDE = 4;
/** How far ahead it is felt out, cm. */
const REACH = 45;
/** She is on to the next piece of the way this near to the end of one, cm. */
const NEXT = 1.3;

const flat = (a: Vec3, b: WorldPoint): number => Math.hypot(a.x - b.wx, a.z - b.wz);

/** The ways over the ground that were gone lately. */
export class Trodden {
  private readonly ways: TrailPath[] = [];

  /** One that goes from here to there, or from there to here. */
  find(from: WorldPoint, to: WorldPoint): TrailPath | null {
    for (const way of this.ways) {
      const { steps } = way, first = steps[0].at, last = steps[steps.length - 1].at;
      if (flat(first, from) < SAME && flat(last, to) < SAME) return way;
      if (flat(first, to) < SAME && flat(last, from) < SAME) return TrailPath.along(steps.map((s) => s.at).reverse());
    }
    return null;
  }

  add(way: TrailPath): void {
    if (this.ways.includes(way) || way.steps.length < 4) return;
    this.ways.push(way);
    if (this.ways.length > REMEMBERED) this.ways.shift();
  }

  /** All of them, for whoever smells them (`senses/`). Read it now, don't keep it. */
  get all(): readonly TrailPath[] {
    return this.ways;
  }

  clear(): void {
    this.ways.length = 0;
  }
}

/** A way somebody goes and how far along it she is: one that was found for her (`Route`), or one somebody else goes ahead on (`guard/follow.ts`). */
export interface Way {
  readonly to: Place;
  /** She is off it by so much, cm, and so much of it is still before her. */
  readonly off: number;
  readonly left: number;
  readonly isLine: boolean;
  readonly isOver: boolean;
  readonly isShort: boolean;
  /** It leads over the ground here, and not through a tunnel or up something. */
  readonly onGround: boolean;
  grow(enough: () => boolean): boolean;
  follow(at: Place): void;
  ahead(cm: number): Step | null;
  move(cm: number, at: Vec3, up: Vec3, forward: Vec3): void;
}

interface Leg {
  path: TrailPath;
  readonly within: boolean;
  /** Felt out properly, and not only a line. */
  readonly felt: boolean;
}

/** The mouth that makes the shortest way between a place in the nest and one outside. Null: this nest is closed. */
export function mouthBetween(plan: NestPlan, inside: Vec3, outside: Vec3): NestPlan['mouths'][number] | null {
  let best: NestPlan['mouths'][number] | null = null, least = Infinity;
  for (const m of plan.mouths) {
    const far = Math.hypot(m.at.x - inside.x, m.at.y - inside.y, m.at.z - inside.z) * 1.6 + Math.hypot(m.at.x - outside.x, m.at.z - outside.z);
    if (far >= least) continue;
    least = far;
    best = m;
  }
  return best;
}

export class Route implements Way {
  private readonly legs: Leg[] = [];
  private leg = 0;
  /** The step of that leg she is at, and for one who is moved along it how far along that is, cm. */
  private k = 0;
  private along = 0;
  /** She is off it by so much, cm. */
  off = 0;

  /** `inside`: whether each of them is in the nest. `felt`: round what stands in the way, and not only a line. */
  constructor(from: Place, readonly to: Place, inside: { readonly from: boolean; readonly to: boolean }, felt: boolean, private readonly place: PathWorld, private readonly trodden: Trodden) {
    const { nest } = place, here = ({ at, height }: Place): Vec3 => v3(at.wx - nest.at.wx, height - nest.base, at.wz - nest.at.wz);
    if (inside.from && inside.to) this.within(from, to);
    else if (!inside.from && !inside.to) this.over(from, to, felt);
    else {
      const [home, away] = inside.from ? [from, to] : [to, from], m = mouthBetween(nest.plan, here(home), here(away));
      if (m === null) {
        this.within(from, to);
        return;
      }
      const mouth: Place = { at: world(nest.at.wx + m.at.x, nest.at.wz + m.at.z), height: nest.base + m.at.y }, l = Math.hypot(m.out.x, m.out.z) || 1, k = (m.radius + OUTSIDE) / l;
      const at = world(mouth.at.wx + m.out.x * k, mouth.at.wz + m.out.z * k), rim: Place = { at, height: place.heightAt(at) };
      if (inside.from) {
        this.within(from, rim);
        this.over(rim, to, felt);
      } else {
        this.over(from, rim, felt);
        this.within(rim, to);
      }
    }
  }

  private within(from: Place, to: Place): void {
    this.legs.push({ path: TrailPath.within(from, to, this.place), within: true, felt: true });
  }

  private over(from: Place, to: Place, felt: boolean): void {
    const known = this.trodden.find(from.at, to.at);
    if (known !== null) {
      this.legs.push({ path: known, within: false, felt: true });
      return;
    }
    if (felt) {
      this.legs.push({ path: TrailPath.outside(from, to, this.place), within: false, felt });
      return;
    }
    const dx = to.at.wx - from.at.wx, dz = to.at.wz - from.at.wz, n = Math.max(1, Math.round(Math.hypot(dx, dz) / FAR_STRIDE)), line: Vec3[] = [];
    for (let i = 0; i <= n; i += 1) {
      const at = world(from.at.wx + (dx * i) / n, from.at.wz + (dz * i) / n);
      line.push(v3(at.wx, this.place.heightAt(at), at.wz));
    }
    this.legs.push({ path: TrailPath.along(line), within: false, felt });
  }

  /** The piece of it she is on leads through the nest. */
  get inNest(): boolean {
    return this.legs[this.leg].within;
  }

  get onGround(): boolean {
    return !this.inNest;
  }

  /** What she is on is only a line, good for one nobody sees. */
  get isLine(): boolean {
    return !this.legs[this.leg].felt;
  }

  /** She has come to the end of it. */
  get isOver(): boolean {
    const { path } = this.legs[this.leg];
    return this.leg === this.legs.length - 1 && path.done && this.k >= path.steps.length - 1;
  }

  /** She has come as far as it has been felt out. */
  get isShort(): boolean {
    const { path } = this.legs[this.leg];
    return !path.done && this.k >= path.steps.length - 2;
  }

  /** How far it still is, cm, as good as that can be told. */
  get left(): number {
    let sum = 0;
    for (let i = this.leg; i < this.legs.length; i += 1) {
      const { path, within } = this.legs[i], last = path.steps[path.steps.length - 1];
      // Of a way over the ground that is still being felt out only its end is known.
      const long = path.done || within || last === undefined ? Math.max(path.long, path.end) : path.end + flat(last.at, path.to.at);
      sum += long - (i === this.leg ? this.along : 0);
    }
    return Math.max(0, sum);
  }

  /** Feel out some more of it. False: there is nothing yet to go by. */
  grow(enough: () => boolean): boolean {
    const { path, within, felt } = this.legs[this.leg];
    path.grow((path.steps[this.k]?.along ?? 0) + REACH, enough);
    if (path.done && !within && felt) this.trodden.add(path);
    // The next piece is begun in time, or she would stand at the mouth and wait.
    if (path.done && this.leg + 1 < this.legs.length && !enough()) this.legs[this.leg + 1].path.grow(REACH / 2, enough);
    return path.steps.length > 1 || path.done;
  }

  private next(): boolean {
    if (this.leg + 1 >= this.legs.length || this.legs[this.leg + 1].path.steps.length === 0) return false;
    this.leg += 1;
    this.k = 0;
    this.along = 0;
    return true;
  }

  /** She goes by herself, and is here now: which step of it that is. */
  follow({ at, height }: Place): void {
    const { path: { steps, done }, within } = this.legs[this.leg];
    let best = this.k, least = Infinity;
    for (let i = this.k; i < Math.min(steps.length, this.k + 9); i += 1) {
      const s = steps[i].at, d = Math.hypot(s.x - at.wx, within ? s.y - height : 0, s.z - at.wz);
      // Of two that are as near the one farther on.
      if (d > least + 0.05) continue;
      least = Math.min(least, d);
      best = i;
    }
    this.k = best;
    this.off = least;
    this.along = steps[best]?.along ?? 0;
    if (done && best >= steps.length - 2 && least < NEXT) this.next();
  }

  /** So many cm ahead of where she is on it. */
  ahead(cm: number): Step | null {
    let { leg, k } = this;
    const from = this.legs[leg].path.steps[k]?.along ?? 0;
    let far = from + cm;
    for (;;) {
      const { steps, done } = this.legs[leg].path;
      while (k < steps.length - 1 && steps[k].along < far) k += 1;
      if (k < steps.length - 1 || !done || leg + 1 >= this.legs.length || this.legs[leg + 1].path.steps.length === 0) return steps[k] ?? null;
      far -= steps[k].along;
      if (far <= 0) return steps[k];
      leg += 1;
      k = 0;
    }
  }

  /** She is moved along it by so much. Writes where that is, and the way up and ahead there. */
  move(cm: number, at: Vec3, up: Vec3, forward: Vec3): void {
    this.along += cm;
    this.off = 0;
    for (;;) {
      const { steps, done } = this.legs[this.leg].path;
      while (this.k < steps.length - 1 && steps[this.k + 1].along <= this.along) this.k += 1;
      if (this.k < steps.length - 1 || !done) break;
      const over = this.along - steps[this.k].along;
      if (!this.next()) break;
      this.along = over;
    }
    const { steps } = this.legs[this.leg].path, a = steps[this.k], b = steps[Math.min(steps.length - 1, this.k + 1)];
    if (a === undefined) return;
    const long = b.along - a.along, t = long > 0 ? Math.min(1, Math.max(0, (this.along - a.along) / long)) : 0;
    this.along = Math.min(this.along, b.along);
    set(at, a.at.x + (b.at.x - a.at.x) * t, a.at.y + (b.at.y - a.at.y) * t, a.at.z + (b.at.z - a.at.z) * t);
    set(up, a.up.x, a.up.y, a.up.z);
    if (long > 0) set(forward, b.at.x - a.at.x, b.at.y - a.at.y, b.at.z - a.at.z);
  }
}
