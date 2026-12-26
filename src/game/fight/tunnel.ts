/**
 * THE TUNNEL A WORM GETS AWAY THROUGH: a hole right before its head, down through the soil in a long bend, and a hollow at the
 * end that it curls up in. It is laid out like a nest (`nest/plan.ts`), so floors, walls, the hole in the ground and the light
 * in it are what they are there, and she walks in the same way.
 *
 * GAME TUNING: a worm's own hole is as wide as the worm. This one is wide enough for her and for the camera behind her.
 *
 * Pure.
 */
import { stableHash } from '../../engine/world/random';
import type { WorldPoint } from '../../engine/world/coords';
import type { NestPlan } from '../nest/plan';
import { v3, type Vec3 } from '../vec';

/** Half as wide as the tunnel is, and the hollow at its end: half as wide and half as high, cm. */
export const WIDE = 1.15;
const LAIR = { wide: 3.2, high: 1.9, floor: 0.45 } as const;
/** How steep it begins, radians, how far it goes straight there, and how far the hole goes on into the air, cm. */
const STEEP = 0.7, STRAIGHT = 3, BEYOND = 5;
/** Its middle lies this deep in the end, cm, and so far along it is that deep. */
const DEEP = 7.5, DOWN_BY = 14;
/** How wide its bend is, cm, and how it wavers to either side, radians, over 2 pi of so many cm. */
const BEND = 19, WAVERS = 0.28, WAVER = 5;
/** Where the hole may be, before its head: so far, and so far to the side, cm and radians. */
const AHEAD = [3.5, 4.5, 6, 8, 10.5] as const, ASIDE = [0, 0.3, -0.3, 0.65, -0.65, 1, -1] as const;
/** From one of its points to the next, cm. */
const PIECE = 2;
const SALT = 0xb0e2;

export interface BurrowPlan {
  /** Its hole, in the world: the plan is measured from there. */
  readonly at: WorldPoint;
  readonly plan: NestPlan;
}

export interface BurrowGround {
  /** The survey's own height, and the ground with its bumps. */
  readonly baseHeight: (at: WorldPoint) => number;
  readonly heightAt: (at: WorldPoint) => number;
  /** Is there room for a hole here: nothing stands on it? */
  readonly roomAt: (at: WorldPoint) => boolean;
  /** Something else is in the ground here: a nest. */
  readonly taken: (at: WorldPoint) => boolean;
}

/** `head`: where that is and which way it lies, radians, ahead being (sin, cos). `long`: how much of it has to fit in, cm. Null: there is no room for one. */
export function planBurrow(head: { readonly at: WorldPoint; readonly heading: number }, long: number, seed: number, ground: BurrowGround): BurrowPlan | null {
  const first = stableHash(seed, 1, SALT) < 0.5 ? 1 : -1, phase = stableHash(seed, 2, SALT) * Math.PI * 2;
  const at = (wx: number, wz: number): WorldPoint => ({ wx, wz }) as WorldPoint;
  for (const far of AHEAD) for (const aside of ASIDE) {
    const way = head.heading + aside, mouth = at(head.at.wx + Math.sin(way) * far, head.at.wz + Math.cos(way) * far);
    if (!ground.roomAt(mouth) || ground.taken(mouth)) continue;
    for (const side of [first, -first]) {
      const line = lineFrom(mouth, way, side, phase, long, ground);
      if (line === null) continue;
      const base = ground.baseHeight(mouth), top = ground.heightAt(mouth) - base, out = v3(-Math.sin(way) * Math.cos(STEEP), Math.sin(STEEP), -Math.cos(way) * Math.cos(STEEP));
      // Its lower edge lies on the ground, so that one walks in and doesn't fall.
      const a = v3(0, top - 0.15, 0), points = [along(a, out, BEYOND), a, ...line.map((p) => v3(p.x - mouth.wx, p.y - base, p.z - mouth.wz))], end = points[points.length - 1];
      const plan: NestPlan = {
        design: 0, mound: { radius: 0, height: 0 }, mouths: [{ at: a, out, radius: WIDE }],
        tunnels: [{ points, radii: points.map((_, i) => WIDE + 0.07 * Math.sin(phase + i * 1.3) * Math.min(1, Math.max(0, i - 3) / 3)) }],
        rooms: [{ name: 'lair', at: v3(end.x, end.y - WIDE + LAIR.high * LAIR.floor, end.z), wide: LAIR.wide, high: LAIR.high, floor: end.y - WIDE }],
      };
      return { at: mouth, plan };
    }
  }
  return null;
}

const along = (p: Vec3, way: Vec3, far: number): Vec3 => v3(p.x + way.x * far, p.y + way.y * far, p.z + way.z * far);

/** Its middle from the hole on, x = wx, y = height, z = wz, or null: it would run into something. */
function lineFrom(mouth: WorldPoint, way: number, side: number, phase: number, long: number, { heightAt, taken }: BurrowGround): Vec3[] | null {
  const out: Vec3[] = [], spot = { wx: mouth.wx, wz: mouth.wz }, top = heightAt(mouth);
  for (let far = 0; far <= long; far += PIECE) {
    const straight = Math.min(far, STRAIGHT), turned = way + side * (far - straight) / BEND + WAVERS * Math.min(1, (far - straight) / 8) * Math.sin(phase + far / WAVER);
    // In the first stretch it goes down as steeply as it goes in.
    const flat = far <= STRAIGHT + PIECE ? Math.cos(STEEP) : 0.96;
    if (far > 0) {
      spot.wx += Math.sin(turned) * PIECE * flat;
      spot.wz += Math.cos(turned) * PIECE * flat;
    }
    const here = spot as unknown as WorldPoint;
    if (taken(here)) return null;
    const share = Math.min(1, far / DOWN_BY), deep = Math.max(Math.sin(STEEP) * Math.min(far, STRAIGHT), DEEP * share * (2 - share)), wander = 0.5 * share * Math.sin(phase * 1.7 + far / 6.5);
    const ground = far < DOWN_BY ? top + (heightAt(here) - top) * share : heightAt(here);
    if (far >= STRAIGHT) out.push(v3(spot.wx, ground - 0.15 - deep + wander, spot.wz));
  }
  return out;
}
