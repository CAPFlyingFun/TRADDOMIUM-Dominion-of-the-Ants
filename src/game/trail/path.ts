/**
 * THE LINE A TRAIL OF SCENT LIES ON, from her feet to where she is to go. In a nest it runs along the floor of the tunnels
 * (`nest/ways.ts`). Outside it goes straight over the ground, over pebbles and twigs, and the shortest way round what stands up too
 * high to be walked over without a thought (`round.ts`): a trail that winds without a reason only looks lost (Joshua, 2026-12-27).
 * What only lies there it goes round as well where that is no great way, so that most of it is on the bare ground.
 *
 * It is felt out bit by bit, so that a frame does a little of it (`grow`). What there is of it can be shown already.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { Nest } from '../nest/Nest';
import type { NestWays } from '../nest/ways';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { normalize, set, v3, type Vec3 } from '../vec';
import { alongIt, lengthOf, wayOnGround, wayRound, type Flat, type Litter, type RoomAt } from './round';

/** Somewhere on the line: x = wx, y = height, z = wz, the way up from what it lies on, and how far along it is, cm. */
export interface Step {
  readonly at: Vec3;
  readonly up: Vec3;
  readonly along: number;
}

export interface Place {
  readonly at: WorldPoint;
  readonly height: number;
}

/** What is asked of the world. */
export interface PathWorld {
  readonly surface: SurfaceWorld;
  /** What lies and stands on the ground, without the ground itself. Left out: ways go over whatever is low. */
  readonly things?: SurfaceWorld;
  /** The nest that is dug, and the ways through it. */
  readonly nest: Nest;
  readonly ways: NestWays;
  heightAt(at: WorldPoint): number;
}

/** How far one step goes, cm, over the ground and in a tunnel. */
const STRIDE = 1, SHORT = 0.7;
/** cm: so near under the ground, and not in the hollow, it is the rim of a mouth, and that is gone over on top. */
const RIM = 1.5;
/** What stands higher than this over the ground, cm, is gone round. */
const TALL = 1.3;
/** How much room there is beside what lies there is felt at this height over the ground, cm: a leaf that lies flat, or a crumb, is as good as ground. What still
    is there at the other one isn't small. */
const KNEE = 0.45, BIG = 0.4;
/** So far it looks ahead before it goes on, cm, and so much of that it goes before it looks again: it bends in good time, and not when it is there. */
const LOOKS = 42, GOES = 20;
/** It turns no sharper than an ant does, radians a step, and makes for what is so far ahead on its way, cm. */
const BEND = 0.55, LEADS = 1.6;
/** How near is there, cm. At the goal itself whatever stands there is what she wants, so nothing is gone round so near to it. */
const THERE = 1.1, AT_IT = 2.5;
/** So often it is felt for the wall under a place over a mouth. */
const FALLS = 24;
/** Twice as many steps as the straight way takes, and some: whoever isn't there by then is walled in, and the line ends. */
const PATIENCE = 2.2, SPARE = 40;

const UP: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 });
const hit = newHit();
const n = v3();

/** How high it is on the rim of a mouth, which falls away before the ground is gone altogether. */
function onTop(surface: SurfaceWorld, at: WorldPoint, ground: number): number {
  let y = ground;
  for (let i = 0; i < 10; i += 1) {
    const { distance: d } = surface.nearest(at, y, hit);
    if (d < 0.02) break;
    y -= d;
  }
  return y;
}

export class TrailPath {
  readonly steps: Step[] = [];
  /** It has come to where it was to go, or to where it can't go on. */
  done = false;
  /** All of it, from its beginning to its end, cm. Only an estimate until it is done. */
  long = 0;
  private readonly work: Generator<undefined, void>;

  private constructor(readonly to: Place, work: (path: TrailPath) => Generator<undefined, void>) {
    this.work = work(this);
  }

  /** Through the nest she is in, to a place in it or to one of its mouths. */
  static within(from: Place, to: Place, world: PathWorld): TrailPath {
    return new TrailPath(to, (path) => path.through(from, world));
  }

  /** These very steps, which are known already. */
  static of(steps: readonly Step[]): TrailPath {
    const path = TrailPath.along([]);
    let was: Step | null = null, along = 0;
    for (const s of steps) {
      along += was === null ? 0 : Math.hypot(s.at.x - was.at.x, s.at.y - was.at.y, s.at.z - was.at.z);
      path.steps.push({ at: s.at, up: s.up, along });
      was = s;
    }
    path.long = path.end;
    return path;
  }

  /** Along places that are known already. */
  static along(places: readonly Vec3[]): TrailPath {
    const path = new TrailPath({ at: { wx: 0, wz: 0 } as WorldPoint, height: 0 }, function* () { /* All of it is there. */ });
    for (const p of places) path.lay(p.x, p.y, p.z, UP);
    path.long = path.end;
    path.done = true;
    return path;
  }

  /** Over the ground. `ends`: right to its goal, where nothing stands (`nest/footways.ts`, the gates). */
  static outside(from: Place, to: Place, world: PathWorld, ends = false): TrailPath {
    return new TrailPath(to, (path) => path.over(from, world, ends));
  }

  /** Feels out some more of it: as far as `reach` along it, or until `now` says it is enough for this frame. */
  grow(reach: number, enough: () => boolean): void {
    while (!this.done && this.end < reach) {
      if (this.work.next().done === true) this.done = true;
      if (enough()) return;
    }
  }

  get end(): number {
    return this.steps[this.steps.length - 1]?.along ?? 0;
  }

  /** Lay one more down. */
  private lay(x: number, y: number, z: number, up: Vec3): void {
    const last = this.steps[this.steps.length - 1];
    this.steps.push({ at: v3(x, y, z), up: v3(up.x, up.y, up.z), along: last === undefined ? 0 : last.along + Math.hypot(x - last.at.x, y - last.at.y, z - last.at.z) });
  }

  // ---- In a nest ------------------------------------------------------------

  private *through(from: Place, { surface, nest, ways, heightAt }: PathWorld): Generator<undefined, void> {
    const { at, base } = nest, here = ({ at: p, height }: Place): Vec3 => v3(p.wx - at.wx, height - base, p.wz - at.wz);
    // Her feet are on the floor, or on a wall: the way begins a little off it.
    const start = here(from), d = nest.hollow.distance(start.x, start.y, start.z, n), off = Math.max(0, 0.8 + d);
    const line = ways.between(v3(start.x - n.x * off, start.y - n.y * off, start.z - n.z * off), here(this.to));
    this.long = line.reduce((sum, p, i) => sum + (i === 0 ? 0 : Math.hypot(p.x - line[i - 1].x, p.y - line[i - 1].y, p.z - line[i - 1].z)), 0);
    yield;
    const under: { wx: number; wz: number } = { wx: 0, wz: 0 };
    for (let i = 1; i < line.length; i += 1) {
      const a = line[i - 1], b = line[i], pieces = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / SHORT));
      for (let k = i === 1 ? 0 : 1; k <= pieces; k += 1) {
        const t = k / pieces, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
        under.wx = at.wx + x;
        under.wz = at.wz + z;
        const ground = heightAt(under as WorldPoint), floor = nest.floorUnder(under.wx, base + y, under.wz, ground) ?? (base + y > ground - RIM ? onTop(surface, under as WorldPoint, ground) : base + y);
        nest.hollow.distance(x, floor - base, z, n);
        // Out of the hollow is into the floor. On the rim it is neither, and up is up.
        this.lay(under.wx, floor, under.wz, n.y < -0.2 ? set(n, -n.x, -n.y, -n.z) : set(n, 0, 1, 0));
        yield;
      }
    }
    this.long = this.end;
  }

  // ---- Over the ground --------------------------------------------------------

  private *over(from: Place, { surface, things, nest, heightAt }: PathWorld, ends: boolean): Generator<undefined, void> {
    const { at: goal } = this.to, spot = { x: from.at.wx, z: from.at.wz }, straight = Math.hypot(goal.wx - spot.x, goal.wz - spot.z), most = (straight / STRIDE) * PATIENCE + SPARE;
    this.long = straight;
    /** How much room there is here at an ant's height. A mouth of the nest is as much in the way as a stone: over a hole nothing holds anybody up. */
    const room: RoomAt = (x, z) => {
      const p = { wx: x, wz: z } as WorldPoint, ground = heightAt(p);
      return Math.min(nest.whole(x, z, ground), surface.nearest(p, ground + TALL, hit).distance);
    };
    const beside = (x: number, z: number, over: number, lies: SurfaceWorld): number => {
      const p = { wx: x, wz: z } as WorldPoint;
      return lies.nearest(p, heightAt(p) + over, hit).distance;
    };
    const litter: Litter | null = things === undefined ? null : { clear: (x, z) => Math.min(beside(x, z, KNEE, things), room(x, z)), big: (x, z) => beside(x, z, BIG, things) };
    /** On top of whatever lies here. Into a mouth, if that is where it is to go, it leads down over the rim. */
    const down = (x: number, z: number): void => {
      const p = { wx: x, wz: z } as WorldPoint, ground = heightAt(p), isWhole = nest.whole(x, z, ground) > 0;
      let y = ground + TALL;
      for (let i = 0; i < (isWhole ? 6 : FALLS); i += 1) {
        surface.nearest(p, y, hit);
        if (hit.distance < 0.03) break;
        y = isWhole ? Math.max(ground, y - hit.distance) : y - hit.distance;
      }
      if (hit.normal.y < 0.2) set(hit.normal, 0, 1, 0);
      this.lay(x, y, z, normalize(hit.normal));
    };
    down(spot.x, spot.z);
    yield;
    let heading: number | null = null;
    for (let i = 0; i < most;) {
      const left = Math.hypot(goal.wx - spot.x, goal.wz - spot.z);
      if (left < THERE) break;
      const far = Math.min(LOOKS, left - AT_IT), end = { x: spot.x + ((goal.wx - spot.x) * far) / left, z: spot.z + ((goal.wz - spot.z) * far) / left };
      const line = far <= STRIDE ? null : yield* (litter === null ? wayRound(spot, end, { x: goal.wx, z: goal.wz }, room) : wayOnGround(spot, end, { x: goal.wx, z: goal.wz }, room, litter));
      // The last bit is straight at it.
      const way: Flat[] = [{ ...spot }, ...(line ?? [{ x: goal.wx, z: goal.wz }])], long = lengthOf(way);
      // All of a way round is gone, and of a straight one only the first part.
      const goes = line === null || line.length > 1 ? long : Math.min(long, Math.max(GOES, long - (LOOKS - GOES)));
      for (let gone = 0; gone < goes - 1e-6 && i < most; i += 1) {
        const step = Math.min(STRIDE, goes - gone), to = alongIt(way, Math.min(long, gone + step + LEADS)), want = Math.atan2(to.z - spot.z, to.x - spot.x);
        // Its first step may go anywhere.
        const bend: number = heading === null ? 0 : Math.atan2(Math.sin(want - heading), Math.cos(want - heading));
        heading = heading === null ? want : heading + Math.max(-BEND, Math.min(BEND, bend));
        spot.x += Math.cos(heading) * step;
        spot.z += Math.sin(heading) * step;
        gone += step;
        down(spot.x, spot.z);
        yield;
        if (Math.hypot(goal.wx - spot.x, goal.wz - spot.z) < THERE) break;
      }
    }
    if (ends) down(goal.wx, goal.wz);
    this.long = this.end;
  }

  /** The place on it nearest to her: how far along that is, and how far off it she stands, cm: in a nest up and down too. It is looked for near where she was last, `was`. */
  nearest({ at, height }: Place, was: number, within: boolean, ahead = 25): { along: number; off: number } {
    let along = 0, off = Infinity;
    for (const s of this.steps) {
      if (s.along < was - 12) continue;
      if (s.along > was + ahead) break;
      const d = Math.hypot(s.at.x - at.wx, within ? s.at.y - height : 0, s.at.z - at.wz);
      if (d >= off) continue;
      off = d;
      along = s.along;
    }
    return { along, off };
  }

  /** The place so far along it, or its end. */
  spotAt(along: number): Step | null {
    for (const s of this.steps) if (s.along >= along) return s;
    return this.steps[this.steps.length - 1] ?? null;
  }
}
