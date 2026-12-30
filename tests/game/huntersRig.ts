/** One of the animals that fight back on ground of any shape, moved as the game's mind will move it: for the tests of its body. */
import { world } from '../../src/engine/world/coords';
import { CombinedSurface, newHit, type Solid } from '../../src/game/ground/surface';
import { BODIES, BODY_KEYS } from '../../src/game/hunters/acts';
import type { Act, BodyKey, Moved } from '../../src/game/hunters/contract';
import { Floor } from '../../src/game/hunters/feet';
import { KINDS } from '../../src/game/hunters/kinds';
import { Moves } from '../../src/game/hunters/moves';
import { cross, normalize, v3, type Vec3 } from '../../src/game/vec';

/** Far from the middle of the island, as the game is. */
export const X = 2_551_167, Z = -914_672;
export const TICK = 1 / 60;
export const SPIDER = 'jumping-spider', BEETLE = 'stag-beetle', WOLF = 'wolf-spider', CANE = 'cane-spider', MIMIC = 'ant-mimic', WIDOW = 'black-widow', ORB = 'orb-weaver', CELLAR = 'cellar-spider', GRASS = 'grass-spider';
/** Every one there is a body for, and those of them that have a mind and are met in the game. */
export const ALL = BODY_KEYS, BOTH = [SPIDER, BEETLE] as const;
/** What is expected of the first two is told in cm. Of the others it is so many times as much, as they are as many times as long; and a big one's legs reach farther. */
export const LIKE: Readonly<Record<BodyKey, number>> = { 'jumping-spider': 1, 'stag-beetle': 1, 'wolf-spider': 2.4, 'cane-spider': 2.6, 'ant-mimic': 0.55, 'black-widow': 1.2, 'orb-weaver': 2, 'cellar-spider': 2.4, 'grass-spider': 1.5 };

/** Everything each of them does. */
export const DOES: Readonly<Record<BodyKey, readonly Act[]>> = {
  'jumping-spider': ['stands', 'walks', 'watches', 'creeps', 'crouches', 'leaps', 'lands', 'bites', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  'stag-beetle': ['stands', 'walks', 'watches', 'rears', 'charges', 'clamps', 'tosses', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  'wolf-spider': ['stands', 'walks', 'watches', 'creeps', 'rears', 'charges', 'grabs', 'bites', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  'cane-spider': ['stands', 'walks', 'watches', 'creeps', 'flattens', 'darts', 'grabs', 'bites', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  'ant-mimic': ['stands', 'walks', 'watches', 'creeps', 'crouches', 'lunges', 'bites', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  'black-widow': ['stands', 'walks', 'watches', 'drums', 'lunges', 'bites', 'hangs', 'combs', 'throws', 'wraps', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  'orb-weaver': ['stands', 'walks', 'watches', 'sits', 'rocks', 'runs', 'wraps', 'rears', 'hangs', 'bites', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  'cellar-spider': ['stands', 'walks', 'watches', 'hangs', 'whirls', 'throws', 'bites', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
  'grass-spider': ['stands', 'sits', 'walks', 'watches', 'creeps', 'drums', 'darts', 'grabs', 'bites', 'drags', 'shakes', 'flinches', 'staggers', 'dies', 'lies', 'sleeps'],
};
/** How fast each goes at that, cm/s. */
const SMALL: Readonly<Partial<Record<Act, number>>> = { walks: 4, creeps: 2.2, leaps: 14, charges: 11 };
export const GOES: Readonly<Record<BodyKey, Readonly<Partial<Record<Act, number>>>>> = { 'jumping-spider': SMALL, 'stag-beetle': SMALL, 'wolf-spider': { walks: 9, creeps: 4, charges: 30 }, 'cane-spider': { walks: 12, creeps: 5, darts: 45 }, 'ant-mimic': { walks: 3.5, creeps: 1.2, lunges: 9 }, 'black-widow': { walks: 2.4, lunges: 4.5 }, 'orb-weaver': { walks: 4, runs: 22 }, 'cellar-spider': { walks: 3 }, 'grass-spider': { walks: 8, creeps: 4, darts: 39, drags: 15 } };

export type Ground = (x: number, z: number) => number;
export const FLAT: Ground = () => 0;
export const LUMPY: Ground = (x, z) => 0.06 * Math.sin(x * 5.1) * Math.cos(z * 4.3) + 0.03 * Math.sin(x * 13 + z * 9);

interface Goes {
  readonly speed?: number;
  /** How high it leaps, cm. */
  readonly high?: number;
  /** How fast it turns to its left, rad/s. */
  readonly turns?: number;
  /** After every frame. */
  readonly each?: () => void;
}

export class One {
  readonly solids: Solid[] = [];
  readonly surface: CombinedSurface;
  readonly floor: Floor;
  readonly moves: Moves;
  /** Where it is, from the middle, and which way it faces. */
  x = 0;
  z = 0;
  heading = 0;
  target: Vec3 | null = null;
  moved: Moved<BodyKey>;
  private high = 0;

  constructor(readonly species: BodyKey, readonly ground: Ground = FLAT, name = `i:${species}:1.2.0`, readonly size = 1) {
    this.surface = new CombinedSurface({ heightAt: (at) => ground(at.wx - X, at.wz - Z) }, { solidsNear: () => this.solids });
    this.floor = new Floor(this.surface);
    this.moves = new Moves(KINDS[species], name, size);
    this.moved = this.now('stands', 0, 0, 0);
  }

  private now(act: Act, since: number, along: number, speed: number): Moved<BodyKey> {
    const { x, z, heading, high, ground, species, size, target: looks } = this, at = world(X + x, Z + z), { normal } = this.surface.nearest(at, ground(x, z), newHit()), up = high > 0 ? v3(0, 1, 0) : v3(normal.x, normal.y, normal.z);
    const side = normalize(cross(v3(), up, v3(Math.sin(heading), 0, Math.cos(heading))));
    return { name: this.moves.name, species, size, at, height: ground(x, z) + high, up, forward: normalize(cross(v3(), side, up)), speed, act, since, along, looks, weary: 0 };
  }

  /** So many seconds of that, or as long as it takes. */
  play(act: Act, seconds = BODIES[this.species].acts[act] ?? 1, { speed = GOES[this.species][act] ?? 0, high = act === 'leaps' ? 1.3 : 0, turns = 0, each }: Goes = {}): this {
    const lasts = BODIES[this.species].acts[act] ?? 0, steps = Math.max(1, Math.round(seconds / TICK));
    for (let i = 1; i <= steps; i += 1) {
      const since = i * TICK, along = lasts > 0 ? Math.min(1, since / lasts) : 0;
      this.heading += turns * TICK;
      this.x += Math.sin(this.heading) * speed * TICK;
      this.z += Math.cos(this.heading) * speed * TICK;
      this.high = high * 4 * along * (1 - along);
      this.moved = this.now(act, since, along, speed);
      this.moves.step(this.moved, this.floor, TICK);
      each?.();
    }
    return this;
  }

  /** Where the tip of a foot is drawn, in the world. */
  foot(i: number, out: Vec3): Vec3 {
    const { joint, long } = this.moves.kind.legs[i];
    this.moves.rig.spot(joint + 2, 0, 0, long[2], spot);
    return this.moves.world(spot, 0, out);
  }
}
const spot = new Float64Array(3);
