/**
 * THE LINE A TRAIL OF SCENT LIES ON, from her feet to where she is to go. In a nest it runs along the floor of the tunnels
 * (`nest/ways.ts`). Outside it goes over the ground the way ants lay theirs: roughly straight, never quite, over pebbles and
 * twigs, and round what stands up too high to be walked over without a thought.
 *
 * It is felt out step by step, so that a frame does a little of it (`grow`). What there is of it can be shown already.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { Nest } from '../nest/Nest';
import type { NestWays } from '../nest/ways';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { normalize, set, v3, type Vec3 } from '../vec';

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
  /** The nest that is dug, and the ways through it. */
  readonly nest: Nest;
  readonly ways: NestWays;
  heightAt(at: WorldPoint): number;
}

/** How far one step goes, cm, over the ground and in a tunnel. */
const STRIDE = 1, SHORT = 0.7;
/** What stands higher than this over the ground, cm, is gone round, and with so much room to the side. */
const TALL = 1.3, ROOM = 0.3;
/** How far it swings to either side, radians, and how long a swing is, over 2 pi, cm. None of it so near either end. */
const SWINGS = 0.42, SWING = 4.4, CALM = 5;
/** Which ways are tried when the straight one is shut, radians. The side it went round last comes first. */
const TURNS = [0, 0.45, 0.9, 1.35, 1.8, 2.3] as const;
/** It goes on hugging what it goes round for so many steps, or it would turn back into it. */
const HUGS = 3;
/** How near is there, cm. */
const THERE = 1.1;
/** Twice as many steps as the straight way takes, and some: whoever isn't there by then is walled in, and the line ends. */
const PATIENCE = 2.2, SPARE = 40;

const UP: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 });
const hit = newHit();
const n = v3();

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

  /** Along places that are known already. */
  static along(places: readonly Vec3[]): TrailPath {
    const path = new TrailPath({ at: { wx: 0, wz: 0 } as WorldPoint, height: 0 }, function* () { /* All of it is there. */ });
    for (const p of places) path.lay(p.x, p.y, p.z, UP);
    path.long = path.end;
    path.done = true;
    return path;
  }

  /** Over the ground. */
  static outside(from: Place, to: Place, world: PathWorld): TrailPath {
    return new TrailPath(to, (path) => path.over(from, world));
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

  private *through(from: Place, { nest, ways, heightAt }: PathWorld): Generator<undefined, void> {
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
        const ground = heightAt(under as WorldPoint), floor = nest.floorUnder(under.wx, base + y, under.wz, ground) ?? Math.min(ground, base + y);
        nest.hollow.distance(x, floor - base, z, n);
        // Out of the hollow is into the floor. On the rim it is neither, and up is up.
        this.lay(under.wx, floor, under.wz, n.y < -0.2 ? set(n, -n.x, -n.y, -n.z) : set(n, 0, 1, 0));
        yield;
      }
    }
    this.long = this.end;
  }

  // ---- Over the ground --------------------------------------------------------

  private *over(from: Place, { surface, heightAt }: PathWorld): Generator<undefined, void> {
    const { at: goal } = this.to, spot = { wx: from.at.wx, wz: from.at.wz }, straight = Math.hypot(goal.wx - spot.wx, goal.wz - spot.wz), most = (straight / STRIDE) * PATIENCE + SPARE;
    // The same swings for the same goal, wherever she comes from.
    const phase = (goal.wx * 0.37 + goal.wz * 0.61) % (2 * Math.PI);
    this.long = straight;
    /** Whether there is room to go through here at an ant's height. */
    const open = (x: number, z: number): boolean => {
      const p = { wx: x, wz: z } as WorldPoint;
      return surface.nearest(p, heightAt(p) + TALL, hit).distance > ROOM;
    };
    /** On top of whatever lies here. */
    const down = (x: number, z: number): void => {
      const p = { wx: x, wz: z } as WorldPoint, ground = heightAt(p);
      let y = ground + TALL;
      for (let i = 0; i < 6; i += 1) {
        surface.nearest(p, y, hit);
        if (hit.distance < 0.03) break;
        y = Math.max(ground, y - hit.distance);
      }
      if (hit.normal.y < 0.2) set(hit.normal, 0, 1, 0);
      this.lay(x, y, z, normalize(hit.normal));
    };
    down(spot.wx, spot.wz);
    yield;
    let side = 1, hugs = 0, lean = 0;
    for (let i = 0; i < most; i += 1) {
      const dx = goal.wx - spot.wx, dz = goal.wz - spot.wz, left = Math.hypot(dx, dz);
      if (left < THERE) break;
      const gone = i * STRIDE, calm = Math.min(1, gone / CALM, Math.max(0, left - THERE) / CALM), swing = SWINGS * calm * (Math.sin(gone / SWING + phase) + 0.4 * Math.sin(gone / (SWING * 0.43) + phase * 2));
      const ahead = Math.atan2(dz, dx) + (hugs > 0 ? 0 : swing), step = Math.min(STRIDE, left);
      let way: number | null = null;
      // At the goal itself whatever stands there is what she wants.
      if (left < 2.5) way = Math.atan2(dz, dx);
      else for (const turn of TURNS) {
        for (const s of turn === 0 ? [1] : [side, -side]) {
          // Still going round something it first looks back toward the goal, no farther than it has to.
          const a = ahead + s * turn;
          if (!open(spot.wx + Math.cos(a) * step, spot.wz + Math.sin(a) * step)) continue;
          way = a;
          if (turn > 0) {
            side = s;
            hugs = HUGS;
          } else hugs = Math.max(0, hugs - 1);
          break;
        }
        if (way !== null) break;
      }
      // Shut in on all sides: straight through, for she can climb it.
      way ??= Math.atan2(dz, dx);
      // It turns no sharper than an ant does.
      if (i === 0) lean = way;
      const bend = Math.atan2(Math.sin(way - lean), Math.cos(way - lean));
      lean += hugs > 0 ? bend : bend * 0.6;
      spot.wx += Math.cos(lean) * step;
      spot.wz += Math.sin(lean) * step;
      down(spot.wx, spot.wz);
      yield;
    }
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
