/**
 * THE TUNNEL A WORM DIGS: a hole right before its head and down through the soil in a long bend. It is laid out like a nest
 * (`nest/plan.ts`), so floors, walls, the hole in the ground and the light in it are what they are there, and she walks in the
 * same way.
 *
 * IT IS AS WIDE AS THE WORM, and `BURROW.spare` more to every side (Joshua, 2026-12-26: "match the tunnel width to its actual body
 * dimensions, allowing only the clearance needed for movement"). Here it is only planned. It is there no farther than the worm
 * has dug (`Burrow.ts`).
 *
 * Pure.
 */
import { stableHash } from '../../engine/world/random';
import type { WorldPoint } from '../../engine/world/coords';
import { packLine, readLine, unpackLine, type Line } from '../harvest/carcass';
import type { NestPlan } from '../nest/plan';
import { BURROW, WORM_THICKEST } from '../settings';
import { normalize, v3, type Vec3 } from '../vec';

/** Half as wide as the tunnel of a worm so many times as big as the one in the table, cm. */
export const wideFor = (size: number): number => WORM_THICKEST * size + BURROW.spare;

/** How steep it goes in, radians, how far straight, and how far the hole goes on into the air, cm. */
const STEEP = 0.7, STRAIGHT = 3;
export const BEYOND = 5;
/** Its middle lies this deep in the end, cm, and so far along it is that deep. */
const DEEP = 7.5, DOWN_BY = 14;
/** How wide its bend is, cm, and how it wavers to either side, radians, over 2 pi of so many cm. */
const BEND = 19, WAVERS = 0.28, WAVER = 5;
/** Where the hole may be, before its head: so far, and so far to the side, cm and radians. */
const AHEAD = [1.4, 2.2, 3.2, 4.5, 6, 8] as const, ASIDE = [0, 0.3, -0.3, 0.65, -0.65, 1, -1] as const;
/** From one of its points to the next, cm. */
const PIECE = 1;
/** How lumpy its walls are, against a nest's. */
const ROUGH = 0.2;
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

/** `head`: where that is and which way it lies, radians, ahead being (sin, cos). `long`: how much of it has to fit in, and `wide`: half as wide as it is, cm. Null: there is no room for one. */
export function planBurrow(head: { readonly at: WorldPoint; readonly heading: number }, long: number, wide: number, seed: number, ground: BurrowGround): BurrowPlan | null {
  const first = stableHash(seed, 1, SALT) < 0.5 ? 1 : -1, phase = stableHash(seed, 2, SALT) * Math.PI * 2;
  const at = (wx: number, wz: number): WorldPoint => ({ wx, wz }) as WorldPoint;
  for (const far of AHEAD) for (const aside of ASIDE) {
    const way = head.heading + aside, mouth = at(head.at.wx + Math.sin(way) * far, head.at.wz + Math.cos(way) * far);
    if (!ground.roomAt(mouth) || ground.taken(mouth)) continue;
    for (const side of [first, -first]) {
      const line = lineFrom(mouth, way, side, phase, long, wide, ground);
      if (line === null) continue;
      return burrowOf([v3(mouth.wx, ground.heightAt(mouth) - sunk(wide), mouth.wz), ...line], wide, ground.baseHeight);
    }
  }
  return null;
}

/** Laid out along its middle, in the world, from its hole on. */
function burrowOf(line: readonly Vec3[], wide: number, baseHeight: BurrowGround['baseHeight']): BurrowPlan {
  const at = { wx: line[0].x, wz: line[0].z } as WorldPoint, base = baseHeight(at), [a, b, ...rest] = line.map((p) => v3(p.x - at.wx, p.y - base, p.z - at.wz));
  // Straight on out of its first stretch.
  const out = normalize(v3(a.x - b.x, a.y - b.y, a.z - b.z)), points = [v3(a.x + out.x * BEYOND, a.y + out.y * BEYOND, a.z + out.z * BEYOND), a, b, ...rest];
  return { at, plan: { design: 0, mound: { radius: 0, height: 0 }, mouths: [{ at: a, out, radius: wide }], rooms: [], lip: BURROW.lip, rough: ROUGH, tunnels: [{ points, radii: points.map(() => wide) }] } };
}

// ---- What the host keeps of it ------------------------------------------------------

/** A tunnel that is there: its middle, how wide, half, and how far along it is dug, cm. */
export interface TunnelState {
  readonly line: Line;
  readonly wide: number;
  readonly dug: number;
}

export function tunnelOf({ at, plan: { mouths: [{ radius }], tunnels: [{ points }] } }: BurrowPlan, base: number, dug: number): TunnelState {
  return { line: packLine(points.slice(1).map((p) => v3(p.x + at.wx, p.y + base, p.z + at.wz))), wide: Number(radius.toFixed(3)), dug: Number(dug.toFixed(2)) };
}

export const burrowFrom = ({ line, wide }: TunnelState, baseHeight: BurrowGround['baseHeight']): BurrowPlan => burrowOf(unpackLine(line), wide, baseHeight);

export function readTunnel(raw: unknown): TunnelState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { line, wide, dug } = raw as Record<string, unknown>, points = readLine(line);
  return points !== null && points.length >= 9 && typeof wide === 'number' && wide > 0.2 && wide < 3 && typeof dug === 'number' && dug >= 0 && dug < 1000 ? { line: points, wide, dug } : null;
}

/** So deep in the ground is its middle at the hole, cm: its lower edge lies on the ground, so that one walks in and doesn't fall. */
const sunk = (wide: number): number => 0.13 * wide;

/** Its middle from the hole on, x = wx, y = height, z = wz, or null: it would run into something. */
function lineFrom(mouth: WorldPoint, way: number, side: number, phase: number, long: number, wide: number, { heightAt, taken }: BurrowGround): Vec3[] | null {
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
    if (far >= STRAIGHT) out.push(v3(spot.wx, ground - sunk(wide) - deep + wander, spot.wz));
  }
  return out;
}
