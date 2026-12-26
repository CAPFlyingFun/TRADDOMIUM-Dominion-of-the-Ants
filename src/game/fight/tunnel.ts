/**
 * THE TUNNEL A WORM DIGS: a hole right before its head, down through the soil, and on from there. It is laid out like a nest
 * (`nest/plan.ts`), so floors, walls, the hole in the ground and the light in it are what they are there, and she walks in the
 * same way.
 *
 * ITS HEAD FINDS THE WAY, centimetre by centimetre, as Thronemound Colony Sim's worms did (`islandWorm.ts` there; Joshua, 2026-12-26: "review the original
 * worm"). It keeps to a heading for a while and takes another. It turns only so sharply that its body can lie in what it has dug. It keeps between the ground over
 * it and the wet sand below. What it can't dig through it feels before it is there: a nest, a stone, a trunk's foot, its own way, the beach; then it turns off, and
 * with no way on it ends there. That one went on for good; this one goes as far as it has to (`prey.ts`), and `BURROW.most` at the most.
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
/** Its middle lies this deep, cm, once it has gone so far. */
const DEEP = 7.5, DOWN_BY = 14;
/** After that it goes on level or nearly so, at another depth with every stretch, cm, and no steeper than so. */
const DEPTHS = [5.5, 10.5] as const, SLOPE = 0.3, SLIPS = 0.7;
/** It keeps to one heading for so far, cm, and then takes another, so much to either side at the most, radians. The first is a bend to one side. */
const STRETCH = [15, 27] as const, TURNS = 1.15, FIRST = [0.7, 1.2] as const;
/** It turns no more sharply than round a bend so many times half as wide as it is, or its body wouldn't fit into what it has dug; and never more sharply than this, cm. */
const BENDS = 13, SHARPEST = 9;
/** What its head feels for: so far ahead, cm, and when it can't go on there, so far to either side, radians. */
const FEELS = [3, 6, 10] as const, LOOKS = [0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4] as const;
/** So much soil stays over it, cm, and between it and where it has been itself. What stands on the ground reaches down to it from so far on. */
const ROOF = 2.5, BETWEEN = 1.2, ROOTS = 8;
/** Where the hole may be, before its head: so far, and so far to the side, cm and radians. */
const AHEAD = [1.4, 2.2, 3.2, 4.5, 6, 8] as const, ASIDE = [0, 0.3, -0.3, 0.65, -0.65, 1, -1] as const;
/** From one of its points to the next, cm: while it goes down, and from there on. */
const PIECE = 1, PIECES = 2;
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
  /** Is something that can't be dug through nearer to that point than so, cm: a stone, a trunk? Left out: nothing is. */
  readonly solid?: (at: WorldPoint, height: number, near: number) => boolean;
  /** Lower than this it is wet, cm. Left out: nowhere. */
  readonly wet?: number;
}

/** `head`: where that is and which way it lies, radians, ahead being (sin, cos). `least`: how long it has to be, or it is none, and `long`: how long it may be. `wide`: half as wide as it is, cm. Null: there is no room for one. */
export function planBurrow(head: { readonly at: WorldPoint; readonly heading: number }, least: number, long: number, wide: number, seed: number, ground: BurrowGround): BurrowPlan | null {
  const work = laying(head, least, long, wide, seed, ground);
  for (;;) {
    const { done, value } = work.next();
    if (done === true) return value;
  }
}

/** The same bit by bit, a centimetre of it to a step: what lies in the soil has to be looked up. */
export function* laying(head: { readonly at: WorldPoint; readonly heading: number }, least: number, long: number, wide: number, seed: number, ground: BurrowGround): Generator<undefined, BurrowPlan | null> {
  const first = stableHash(seed, 1, SALT) < 0.5 ? 1 : -1;
  const at = (wx: number, wz: number): WorldPoint => ({ wx, wz }) as WorldPoint;
  for (const far of AHEAD) for (const aside of ASIDE) {
    const way = head.heading + aside, mouth = at(head.at.wx + Math.sin(way) * far, head.at.wz + Math.cos(way) * far);
    yield;
    if (!ground.roomAt(mouth) || ground.taken(mouth)) continue;
    for (const side of [first, -first]) {
      const line = yield* finding(mouth, way, side, seed, least, long, wide, ground);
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

/** Its middle from the hole on, x = wx, y = height, z = wz, or null: it can't get so far as it has to. */
function* finding(mouth: WorldPoint, way: number, side: number, seed: number, least: number, long: number, wide: number, { heightAt, baseHeight, taken, solid = () => false, wet = -Infinity }: BurrowGround): Generator<undefined, Vec3[] | null> {
  const all: Vec3[] = [], out: Vec3[] = [], spot = { wx: mouth.wx, wz: mouth.wz }, here = spot as unknown as WorldPoint, top = heightAt(mouth), low = wet + wide, roof = wide + ROOF;
  const roll = (n: number, [a, b]: readonly number[]): number => a + (b - a) * stableHash(seed, n, SALT), sharpest = 1 / Math.max(SHARPEST, BENDS * wide), probe = { wx: 0, wz: 0 };
  let heading = way, wanted = way, until = STRAIGHT, stretch = 0, deep = DEEP, y = top - sunk(wide), was = y;

  /** Can it be there, with its middle this high? */
  const isFree = (wx: number, height: number, wz: number, far: number, spare: number): boolean => {
    probe.wx = wx;
    probe.wz = wz;
    const at = probe as WorldPoint, ground = heightAt(at);
    if (taken(at) || ground - roof < low || (far >= ROOTS && solid(at, height, wide + 0.3))) return false;
    // Where it has been itself, but for the last of it.
    for (let i = 0; i < all.length - Math.ceil(4 * wide + 6); i += 1) if (Math.hypot(all[i].x - wx, all[i].y - height, all[i].z - wz) < 2 * wide + BETWEEN + spare) return false;
    return true;
  };
  /** And go on that way? What it feels ahead of it, it feels at the height it would get to. */
  const isOpen = (to: number, far: number): boolean => FEELS.every((on) => {
    const wx = spot.wx + Math.sin(to) * on, wz = spot.wz + Math.cos(to) * on;
    probe.wx = wx;
    probe.wz = wz;
    const roofed = heightAt(probe as WorldPoint) - roof;
    // The ground comes down faster than it can go down itself.
    return (far < DOWN_BY || y - roofed < SLIPS * on) && isFree(wx, Math.min(y, roofed), wz, far + on, 0.6);
  });

  for (let far = 0; far <= long; far += PIECE) {
    if (far > 0) {
      if (far > STRAIGHT) {
        if (far >= until) {
          stretch += 1;
          wanted = heading + (stretch === 1 ? side * roll(3, FIRST) : roll(10 + stretch * 3, [-TURNS, TURNS]));
          until = far + roll(11 + stretch * 3, STRETCH);
          if (stretch > 1) deep = roll(12 + stretch * 3, DEPTHS);
        }
        if (!isOpen(wanted, far)) {
          const other = LOOKS.find((turn) => isOpen(heading + turn, far));
          if (other !== undefined) {
            wanted = heading + other;
            until = Math.max(until, far + FEELS[1]);
          }
        }
        const off = Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading));
        heading += Math.min(sharpest, Math.max(-sharpest, off)) * PIECE;
      }
      // In the first stretch it goes down as steeply as it goes in.
      const flat = far <= STRAIGHT + PIECE ? Math.cos(STEEP) : 0.96;
      spot.wx += Math.sin(heading) * PIECE * flat;
      spot.wz += Math.cos(heading) * PIECE * flat;
    }
    if (far <= DOWN_BY) {
      const share = far / DOWN_BY;
      y = top + (heightAt(here) - top) * share - sunk(wide) - Math.max(Math.sin(STEEP) * Math.min(far, STRAIGHT), DEEP * share * (2 - share));
    } else {
      y += Math.min(SLOPE, Math.max(-SLOPE, Math.max(low, baseHeight(here) - deep) - y)) * PIECE;
      y = Math.min(y, heightAt(here) - roof);
    }
    // At the end of what can be dug.
    if ((far > DOWN_BY && Math.abs(y - was) > SLIPS + 0.1) || (far > STRAIGHT && (y < low || !isFree(spot.wx, y, spot.wz, far, 0)))) break;
    was = y;
    all.push(v3(spot.wx, y, spot.wz));
    yield;
  }
  // The last point ends it, wherever that falls.
  const last = all.length - 1;
  if (last * PIECE < least) return null;
  all.forEach((p, i) => {
    if (i >= STRAIGHT && (i <= DOWN_BY || (i - DOWN_BY) % PIECES === 0 || i === last)) out.push(p);
  });
  return out;
}
