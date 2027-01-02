/** For the tests of somebody on an animal (`control/Passenger.ts`): one that walks, turns and leaps on flat ground as it is told, and where on it she may be. */
import { world, type WorldPoint } from '../../src/engine/world/coords';
import type { SurfaceHit } from '../../src/game/ground/surface';
import type { Act, HunterKey, Moved } from '../../src/game/hunters/contract';
import { Floor } from '../../src/game/hunters/feet';
import { KINDS, SCALES } from '../../src/game/hunters/kinds';
import { Moves } from '../../src/game/hunters/moves';
import { limbsOf, perchAt, type Perch } from '../../src/game/hunters/perches';
import { BARS } from '../../src/game/hunters/places';
import { v3, type Vec3 } from '../../src/game/vec';

export const DT = 1 / 60, WORKER = 0.45;
export const PLAIN = { nearest: (_: WorldPoint, height: number, out: SurfaceHit): SurfaceHit => { out.distance = height; out.normal.x = out.normal.z = 0; out.normal.y = 1; out.kind = 'soil'; return out; } };
const FLAT = new Floor(PLAIN);

/** One that goes so fast, cm/s, and turns so fast, rad/s. */
export class Goer {
  readonly moves: Moves;
  private x = 0;
  private z = 0;
  private turn = 0;
  private since = 0;
  private was: Act = 'stands';
  constructor(readonly key: HunterKey, readonly size = 1, name = 'o:1') {
    this.moves = new Moves(KINDS[key], name, SCALES[key] * size);
    for (let i = 0; i < 40; i += 1) this.step(0, 0);
  }
  step(speed: number, turns: number, act: Act = speed > 0 ? 'walks' : 'stands', high = 0): void {
    this.turn += turns * DT;
    this.x += Math.sin(this.turn) * speed * DT;
    this.z += Math.cos(this.turn) * speed * DT;
    this.since = act === this.was ? this.since + DT : 0;
    this.was = act;
    const m: Moved = { name: 'o:1', species: this.key, size: this.size, at: world(this.x, this.z), height: high, up: v3(0, 1, 0), forward: v3(Math.sin(this.turn), 0, Math.cos(this.turn)), speed, act, since: this.since, along: 0, looks: null, weary: 0 };
    this.moves.step(m, FLAT, DT);
  }
}
/** On every leg low down and under it, on the head, the belly and the end of it. */
export function starts(key: HunterKey): readonly Perch[] {
  const { eggs, legs } = KINDS[key], head = eggs[0], last = eggs.length - 1, end = eggs[last];
  return [
    ...legs.flatMap(({ long }, i) => [perchAt(eggs.length + i * 3 + 2, 0, -BARS[key][2][1], long[2] * 0.7), perchAt(eggs.length + i * 3 + 1, BARS[key][1][0], 0, long[1] * 0.4)]),
    // The two mandibles of a beetle: under the one and on the point of the other.
    ...limbsOf(key).slice(legs.length).map((limb, i) => perchAt(eggs.length + (legs.length + i) * 3 + 1 + i, 0, i === 0 ? -limb[1].r[0] : limb[2].r[0], limb[1 + i].long * 0.8)),
    perchAt(0, 0, head.at[1], head.at[2] + head.r[2]), perchAt(last, 0, end.at[1] - end.r[1], end.at[2]), perchAt(last, 0, end.at[1], end.at[2] - end.r[2]),
  ];
}
export const far = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** How far she is from where she was a moment ago, cm, on whichever part of it that is least: a leg that swings takes her along, and that is no step of hers. */
export class Slips {
  private readonly was = new Map<number, readonly number[]>();
  of({ rig: { joints, p, r }, frame: { size } }: Moves, { x, y, z }: Vec3): number {
    let least = Infinity;
    for (let j = 0; j < joints.length; j += 1) {
      const k = j * 3, d = [x - p[k], y - p[k + 1], z - p[k + 2]], now = [0, 3, 6].map((i) => r[j * 9 + i] * d[0] + r[j * 9 + i + 1] * d[1] + r[j * 9 + i + 2] * d[2]), then = this.was.get(j);
      least = Math.min(least, then === undefined ? 0 : Math.hypot(now[0] - then[0], now[1] - then[1], now[2] - then[2]) * size);
      this.was.set(j, now);
    }
    return least;
  }
}
