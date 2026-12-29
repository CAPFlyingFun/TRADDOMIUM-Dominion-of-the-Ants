/**
 * THE WAY A NESTMATE GOES, from where she is to where she wants to be: through the nest over its floors, walls and ceilings (`nest/footways.ts`) and over the
 * ground (`trail/path.ts`), in at a mouth and out at a mouth, and how far along it she is.
 *
 * All of it lies on what there is to stand on. Up to v3.0.89 it led across the opening of a mouth at the height the ground would have there if nobody had dug, and those who are
 * moved along it hung in the air (Joshua, 2026-12-29).
 *
 * Near the player the way over the ground is felt out as a trail of scent is, round what stands in it. Farther off it is a line
 * on the ground: nobody sees her walk it. WHAT WAS TRODDEN IS USED AGAIN: the way out is the way home, and whoever sets out for the
 * same place later finds it lying there, which is what a trail of scent is for.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { footwaysOf, type Footways, type Spot } from '../nest/footways';
import type { NestPlan } from '../nest/plan';
import { TrailPath, type PathWorld, type Place, type Step } from '../trail/path';
import { dot, set, v3, type Vec3 } from '../vec';
import { COLONY_NUMBERS } from './mind';

/** Two places this near to each other are the same one, cm. By a mouth it has to be the very gate she comes to: the next one may be on the other side of the hole. */
const SAME = 5, SAME_GATE = 0.3;
/** So many ways are remembered. */
const REMEMBERED = 14;
/** From one place to the next on a line that nobody sees, cm. */
const FAR_STRIDE = 4;
/** How far ahead it is felt out, cm. */
const REACH = 45;
/** She is on to the next piece of the way this near to the end of one, cm. */
const NEXT = 1.3;
/** So far on along a way through the nest it is looked for where she is on it, cm; and so much farther off, cm, a step counts that looks another way than what she stands on, at a right angle to it. */
const ON = 3.5, SIDE = 0.6;
/** Cosine of how much what her way lies on may turn before she looks no farther along it: over the rim of a mouth and on along the ceiling is "back", seen from this side of it. */
const BENDS = 0.35;
/** How much longer than the straight line a way through a nest is, near enough, as long as it isn't known. */
const WINDS = 1.7;

/** How much farther one of them takes a ceiling for than a floor: each has a liking of her own, so that they don't all go in one line. */
export const tasteOf = (n: number): number => {
  const [least, most] = COLONY_NUMBERS.walls.taste;
  return least + (most - least) * ((n * 0.618034) % 1);
};

const flat = (a: Vec3, b: WorldPoint): number => Math.hypot(a.x - b.wx, a.z - b.wz);

/** The ways over the ground that were gone lately. */
export class Trodden {
  private readonly ways: TrailPath[] = [];

  /** One that goes from here to there, or from there to here. `near`: how near to the one and to the other it has to come, cm. */
  find(from: WorldPoint, to: WorldPoint, near: readonly [number, number] = [SAME, SAME]): TrailPath | null {
    for (const way of this.ways) {
      const { steps } = way, first = steps[0].at, last = steps[steps.length - 1].at;
      if (flat(first, from) < near[0] && flat(last, to) < near[1]) return way;
      if (flat(first, to) < near[1] && flat(last, from) < near[0]) return TrailPath.of([...steps].reverse());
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
  /** `up`: the way up from what she is on there. */
  follow(at: Place & { readonly up?: Vec3 }): void;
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
  /** It leads through the nest, and is still being looked for: about how long it will be, cm. */
  private search: Generator<undefined, void> | null = null;
  private readonly about: number = 0;

  /** `inside`: whether each of them is in the nest. `felt`: round what stands in the way, and not only a line. `taste`: how she likes a wall (`tasteOf`). */
  constructor(from: Place, readonly to: Place, inside: { readonly from: boolean; readonly to: boolean }, felt: boolean, private readonly place: PathWorld, private readonly trodden: Trodden, taste = tasteOf(1)) {
    const { nest, heightAt } = place, walks = footwaysOf(nest, heightAt), isIn = ({ at, height }: Place, is: boolean): boolean => is || walks.reaches(at.wx, height, at.wz);
    const comes = isIn(from, inside.from), goes = isIn(to, inside.to);
    if (!comes && !goes) {
      this.over(from, to, felt);
      return;
    }
    this.about = Math.hypot(to.at.wx - from.at.wx, to.height - from.height, to.at.wz - from.at.wz) * WINDS;
    this.search = this.through(from, to, comes, goes, walks, felt, taste);
  }

  /** Over the walls of the nest, and where it goes out or in by the gate that makes the shortest way of it. */
  private *through(from: Place, to: Place, comes: boolean, goes: boolean, walks: Footways, felt: boolean, taste: number): Generator<undefined, void> {
    const { nest } = this.place, here = ({ at, height }: Place): Vec3 => v3(at.wx - nest.at.wx, height - nest.base, at.wz - nest.at.wz);
    const within = (spots: readonly Spot[]): void => {
      let along = 0;
      const steps = spots.map(({ at, up }, i): Step => {
        const was = spots[i - 1]?.at ?? at;
        along += Math.hypot(at.x - was.x, at.y - was.y, at.z - was.z);
        return { at: v3(nest.at.wx + at.x, nest.base + at.y, nest.at.wz + at.z), up, along };
      });
      this.legs.push({ path: TrailPath.of(steps), within: true, felt: true });
    };
    if (comes !== goes) {
      const found = yield* walks.out(here(comes ? from : to), here(comes ? to : from), taste);
      if (found !== null) {
        const gate: Place = { at: walks.toWorld(found.gate.at), height: nest.base + found.gate.at.y };
        if (comes) within(found.spots);
        this.over(comes ? gate : from, comes ? to : gate, felt, comes ? 'from' : 'to');
        if (!comes) within(found.spots.reverse());
        return;
      }
    }
    within((yield* walks.between(here(from), here(to), taste)) ?? [{ at: here(from), up: v3(0, 1, 0) }, { at: here(to), up: v3(0, 1, 0) }]);
  }

  /** `gate`: which end of it is at a mouth of the nest. */
  private over(from: Place, to: Place, felt: boolean, gate: 'from' | 'to' | null = null): void {
    const known = this.trodden.find(from.at, to.at, [gate === 'from' ? SAME_GATE : SAME, gate === 'to' ? SAME_GATE : SAME]);
    if (known !== null) {
      this.legs.push({ path: known, within: false, felt: true });
      return;
    }
    const { heightAt, nest } = this.place;
    // Nobody is drawn across a hole, whether anybody looks or not.
    if (felt || crosses(nest, from.at, to.at)) {
      this.legs.push({ path: TrailPath.outside(from, to, this.place, gate === 'to'), within: false, felt: true });
      return;
    }
    const dx = to.at.wx - from.at.wx, dz = to.at.wz - from.at.wz, n = Math.max(1, Math.round(Math.hypot(dx, dz) / FAR_STRIDE)), line: Vec3[] = [];
    for (let i = 0; i <= n; i += 1) {
      const at = world(from.at.wx + (dx * i) / n, from.at.wz + (dz * i) / n);
      line.push(v3(at.wx, heightAt(at), at.wz));
    }
    this.legs.push({ path: TrailPath.along(line), within: false, felt });
  }

  /** The piece of it she is on leads through the nest. */
  get inNest(): boolean {
    return this.search !== null || this.legs[this.leg].within;
  }

  get onGround(): boolean {
    return !this.inNest;
  }

  /** What she is on is only a line, good for one nobody sees. */
  get isLine(): boolean {
    return this.search === null && !this.legs[this.leg].felt;
  }

  /** She has come to the end of it. */
  get isOver(): boolean {
    if (this.search !== null) return false;
    const { path } = this.legs[this.leg];
    return this.leg === this.legs.length - 1 && path.done && this.k >= path.steps.length - 1;
  }

  /** She has come as far as it has been felt out. */
  get isShort(): boolean {
    if (this.search !== null) return true;
    const { path } = this.legs[this.leg];
    return !path.done && this.k >= path.steps.length - 2;
  }

  /** How far it still is, cm, as good as that can be told. */
  get left(): number {
    if (this.search !== null) return this.about;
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
    while (this.search !== null) {
      if (this.search.next().done === true) this.search = null;
      else if (enough()) return false;
    }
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

  /** She goes by herself, and is here now: which step of it that is. In a nest a step on the other side of the soil may be nearer than her own way is. */
  follow({ at, height, up }: Place & { readonly up?: Vec3 }): void {
    const { path: { steps, done }, within } = this.legs[this.leg];
    let best = this.k, least = Infinity;
    for (let i = this.k; i < steps.length && (i < this.k + 9 || (within && steps[i].along < this.along + ON)); i += 1) {
      const s = steps[i].at, d = Math.hypot(s.x - at.wx, within ? s.y - height : 0, s.z - at.wz) + (within && up !== undefined ? (1 - dot(steps[i].up, up)) * SIDE : 0);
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
    // A step or two on she always looks, or she would stand in the corner for good.
    const from = this.legs[leg].path.steps[k], next = k + 2, bends = (i: number, s: Step): boolean => (leg !== this.leg || i > next) && dot(s.up, from.up) < BENDS;
    let far = (from?.along ?? 0) + cm;
    for (;;) {
      const { path: { steps, done }, within } = this.legs[leg];
      while (k < steps.length - 1 && steps[k].along < far && !(within && bends(k + 1, steps[k + 1]))) k += 1;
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
    set(up, a.up.x + (b.up.x - a.up.x) * t, a.up.y + (b.up.y - a.up.y) * t, a.up.z + (b.up.z - a.up.z) * t);
    if (long > 0) set(forward, b.at.x - a.at.x, b.at.y - a.at.y, b.at.z - a.at.z);
  }
}

/** Does the straight line from here to there lead over a mouth? */
function crosses({ at, plan: { mouths } }: PathWorld['nest'], from: WorldPoint, to: WorldPoint): boolean {
  const dx = to.wx - from.wx, dz = to.wz - from.wz, long = dx * dx + dz * dz;
  return mouths.some((m) => {
    const x = at.wx + m.at.x - from.wx, z = at.wz + m.at.z - from.wz, t = long > 0 ? Math.min(1, Math.max(0, (x * dx + z * dz) / long)) : 0;
    return Math.hypot(dx * t - x, dz * t - z) < m.radius * 2;
  });
}
