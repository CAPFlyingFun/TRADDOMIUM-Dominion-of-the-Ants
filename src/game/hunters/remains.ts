/**
 * WHAT IS LEFT OF A DEAD ONE (`harvest/`): how it lies, what of it is still there, and where jaws can get at that. How much there is of each of its sixteen parts, from head to end, is the host's to say (`harvest/parts.ts`).
 *
 * It lies on its back and is eaten from above. A part of which half is left has the lower half of its body still, so what is left of it always lies on the ground: first its legs go, each when something has been taken where it hangs on, then
 * its belly is open, then it is a dish of shell with a ragged rim, and then nothing. Its jaws and feelers go with its face. What is drawn, what throws a shadow, what is stood on and what is bitten goes by the same heights.
 *
 * HOW IT HAS COME TO LIE is told in two points on the ground, under its front and under its end (`CarcassState.line`). Which side it fell to follows from its name, and how it leans from the ground there: so it lies the same on every phone.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { stableHash } from '../../engine/world/random';
import type { Bite } from '../harvest/contract';
import { isGone, PARTS } from '../harvest/parts';
import { normalize, set, v3, type Vec3 } from '../vec';
import { clamp, ramp } from './acts';
import type { Floor } from './feet';
import { numberOf, type Egg, type Moves } from './moves';
import type { Whole } from './places';
import type { Rig } from './rig';
import type { Rest } from './skin';

/** A place where jaws can get at it, the middle of its body there, and how far round that goes, cm. */
export interface Spot extends Bite {
  readonly middle: Vec3;
  readonly round: number;
}

/** Its small things at the front are there as long as so much is left of that. */
const FACE_GOES = 0.5;
/** A leg is there as long as the body still reaches up to its hip, or it would hang in the air. Lying on its back it has its hips nearly on top, so that is soon; but one that is whole has them all. Each may go a little later than that. */
const NEARLY = 0.97, LATER = 0.05;
/** A part nobody has touched is there up to well over its top, for its hips stick out there, and one that is gone ends well under the ground, cm. More than that where more of it sticks out (`Kind.sticks`). */
const OVER = 0.2, UNDER = 0.12;
/** From this share on nobody has touched it. */
const WHOLE = 0.995;
/** From the first share down to the second a part sinks onto the ground, for nothing holds it up any more. And with less left of it than this it holds no other part up either: what is behind it is a piece by itself then, and lies on the ground. */
const SAGS = [0.8, 0.15] as const, HOLDS = 0.2;
/** Broader than so many times its height it is got at from two sides, and not from the middle. Nothing is flatter than this, cm, or than that share of a small one's length: that much is there to be had of the last scrap. */
const BROAD = 1.35, FLATTEST = 0.03, FLAT = 0.036;
const SALT = 0x7d31;

/** With so much left of a round body, eaten from above, it is still so high: both shares of what they were. */
export const heightOf = (share: number): number => 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, Math.max(0, share))) / 3);

/** The piece of the trunk that is there, `along` from 0 the head to 1 the end; and how wide and high that is so far ahead, a share of what it is at its thickest. At its very ends it would be a point, and something is there all the same. */
const eggOf = (eggs: readonly Egg[], along: number): Egg => eggs.find((e) => along >= e.along[0] && along <= e.along[1]) ?? eggs[eggs.length - 1];
const roundAt = ({ at, r }: Egg, z: number): number => Math.sqrt(Math.max(0.15, 1 - ((z - at[2]) / r[2]) ** 2));

/** A slice of its trunk as it lies: the middle of it, half as wide and as high as it is, and from where to where it goes up, cm in its own frame. */
interface Slice {
  readonly on: number;
  readonly at: Float64Array;
  wide: number;
  high: number;
  low: number;
  top: number;
}

export class Remains implements Whole, Rest {
  /** How high each part still reaches, and how far it has sunk, cm in its own frame: what the skin and its shadow go by. */
  readonly left = new Float32Array(PARTS).fill(1);
  readonly sinks = new Float32Array(PARTS);
  readonly eggs: Float64Array;
  readonly down: Float64Array;
  readonly legs: Float64Array;
  spots: readonly Spot[] = [];
  private readonly shares = new Float64Array(PARTS).fill(1);
  /** So high what is left has to be for each leg to have something to hang on, a share of what it was. */
  private readonly needs: readonly number[];
  /** Its joints that nothing hangs on but what is at its very front. */
  private readonly face: readonly number[];
  private hasFace = true;
  private readonly over: number;
  private readonly under: number;
  private readonly flattest: number;

  constructor(readonly moves: Moves) {
    const { name, kind: { eggs, legs, joints, long, knee, sticks = 0 } } = moves, trunk = new Set(eggs.map((e) => e.on)), first = Math.min(...legs.map((l) => l.joint)), seed = numberOf(name);
    this.over = Math.max(OVER, sticks);
    this.under = Math.max(UNDER, sticks);
    this.flattest = Math.min(FLATTEST, FLAT * long);
    this.eggs = new Float64Array(eggs.length).fill(1);
    this.down = new Float64Array(eggs.length);
    this.legs = new Float64Array(legs.length).fill(1);
    this.needs = legs.map(({ hip: [, y, z] }, i) => {
      const egg = eggOf(eggs, 0.5 - z / long), half = egg.r[1] * roundAt(egg, z);
      return Math.min(NEARLY, (egg.at[1] + half - y - knee) / (2 * half)) - LATER * stableHash(seed, i, SALT);
    });
    this.face = joints.map((_, j) => j).filter((j) => j < first && !trunk.has(j));
    moves.worn = (rig) => this.thin(rig);
  }

  /** So much is left of every part, 0..1. None: it is whole. Its joints have to be laid anew after that, and then `look`. */
  wear(given: readonly number[]): void {
    const { shares, needs, moves: { kind: { legs, long } } } = this;
    for (let i = 0; i < PARTS; i += 1) shares[i] = given.length === 0 ? 1 : Math.min(1, Math.max(0, given[i] ?? 0));
    legs.forEach(({ hip }, i) => {
      // What is seen goes softly from the middle of one part to the middle of the next, and so does this.
      const at = clamp((0.5 - hip[2] / long) * PARTS - 0.5, 0, PARTS - 1), p = Math.floor(at), a = heightOf(shares[p]), b = heightOf(shares[Math.min(PARTS - 1, p + 1)]);
      this.legs[i] = a + (b - a) * (at - p) > needs[i] ? 1 : 0;
    });
    this.hasFace = Math.max(shares[0], shares[1]) > FACE_GOES;
  }

  /** What is missing of it, on its joints: a leg that is gone is a point where it was. */
  private thin(rig: Rig): void {
    if (!this.hasFace) for (const j of this.face) rig.s.fill(0, j * 3, j * 3 + 3);
    this.moves.kind.legs.forEach(({ joint }, i) => {
      if (this.legs[i] === 0) rig.s.fill(0, joint * 3, joint * 3 + 9);
    });
  }

  /** The slice of it in the middle of a part. */
  private slice(part: number): Slice {
    const { rig, kind: { eggs, long } } = this.moves, along = (part + 0.5) / PARTS, z = long * (0.5 - along), egg = eggOf(eggs, along), { on, at: [, y], r: [rx, ry] } = egg, at = new Float64Array(3);
    rig.carry(on, 0, y, z, at);
    const s = roundAt(egg, z), wide = rx * s, high = ry * s, half = Math.hypot(wide * rig.r[on * 9 + 1], high * rig.r[on * 9 + 4]);
    return { on, at, wide, high, low: at[1] - half, top: at[1] + half };
  }

  /** How high what is left reaches, and where jaws can get at it, now that it lies there. */
  look(): void {
    const { shares, left, sinks, moves } = this, { rig, frame: { size } } = moves, spots: Spot[] = [];
    let best = 0;
    for (let p = 0; p < PARTS; p += 1) if (shares[p] > shares[best]) best = p;
    const none = shares.every((v) => isGone(v)), at = new Float64Array(3), slices = Array.from(shares, (_, p) => this.slice(p)), lowest = (from: number, to: number): number => slices.slice(from, to).reduce((low, s) => Math.min(low, s.low), Infinity);
    for (let p = 0, from = 0; p <= PARTS; p += 1) {
      if (p < PARTS && shares[p] >= HOLDS) continue;
      // One piece ends here. As much as it was held up by the rest it goes down, all of it.
      if (p > from) sinks.fill(lowest(from, p) - lowest(0, PARTS), from, p);
      if (p < PARTS) sinks[p] = 0;
      from = p + 1;
    }
    for (let p = 0; p < PARTS; p += 1) {
      const { on, at: mid, wide, high, low: was, top: high1 } = slices[p];
      sinks[p] = Math.max(sinks[p], was * (1 - ramp(SAGS[1], SAGS[0], shares[p])));
      const low = was - sinks[p], top = high1 - sinks[p];
      // The last scrap is spread so thin that no part has anything to speak of. It is to be had all the same, where there is most of it.
      const isThere = !isGone(shares[p]) || (none && p === best && shares[p] > 0), reach = low + Math.max(this.flattest, (top - low) * heightOf(shares[p]));
      left[p] = shares[p] >= WHOLE ? top + this.over : isThere ? reach : low - this.under;
      if (!isThere) continue;
      const half = (Math.min(top, reach) - low) / 2, sx = rig.r[on * 9], sz = rig.r[on * 9 + 2], sl = Math.hypot(sx, sz) || 1, along = (p + 0.5) / PARTS;
      for (const side of wide > high * BROAD ? [1, -1] : [0]) {
        const round = Math.min(half, wide), off = side * (wide - Math.min(round, wide * 0.6)), middle = v3(), out = v3(0, 1, 0);
        at[0] = mid[0] + (off * sx) / sl;
        at[1] = low + half;
        at[2] = mid[2] + (off * sz) / sl;
        moves.world(at, 0, middle);
        // Up and to that side: there somebody on the ground gets at it.
        at[0] = (side * sx) / sl;
        at[1] = side === 0 ? 1 : 0.6;
        at[2] = (side * sz) / sl;
        normalize(moves.way(at, 0, out));
        const far = round * size;
        spots.push({ at: v3(middle.x + out.x * far, middle.y + out.y * far, middle.z + out.z * far), out, along: along + (side * 0.18) / PARTS, middle, round: far });
      }
    }
    this.spots = spots;
    // And the same for each piece of its trunk, for whoever stands on that.
    moves.kind.eggs.forEach(({ along: [from, to] }, i) => {
      let high = 0, down = 0, many = 0;
      for (let p = 0; p < PARTS; p += 1) {
        if ((p + 0.5) / PARTS < from || (p + 0.5) / PARTS > to) continue;
        high += isGone(shares[p]) ? 0 : heightOf(shares[p]);
        down += sinks[p];
        many += 1;
      }
      this.eggs[i] = many === 0 ? 1 : high / many;
      this.down[i] = many === 0 ? 0 : down / many;
    });
  }
}

/** How one lies, for the host to keep: under its front and under its end. */
export function lineOf({ at, frame: { z, size }, kind: { long } }: Moves): readonly Vec3[] {
  const far = (long * size) / 2;
  return [v3(at.x + z.x * far, at.y + z.y * far, at.z + z.z * far), v3(at.x - z.x * far, at.y - z.y * far, at.z - z.z * far)];
}

/** And back: where its middle is and its two ways. How the ground leans there it feels by itself (`Moves`), but on a wall, a stem or a steep stone it has to be told which way is up. */
export function lieOf(line: readonly Vec3[], floor: Floor): { readonly at: Vec3; readonly up: Vec3; readonly forward: Vec3 } {
  const a = line[0], b = line[line.length - 1], at = v3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), forward = normalize(v3(a.x - b.x, a.y - b.y, a.z - b.z), v3(0, 0, 1)), up = v3(0, 1, 0);
  if (floor.find(at.x, at.y, at.z, up, FINDS) && floor.ny < STEEP) set(up, floor.nx, floor.ny, floor.nz);
  const d = forward.x * up.x + forward.y * up.y + forward.z * up.z;
  normalize(set(forward, forward.x - up.x * d, forward.y - up.y * d, forward.z - up.z * d), v3(1, 0, 0));
  return { at, up, forward };
}
/** So far off, cm, the ground is looked for under one that was laid there earlier, and from here on that is steep: how much of it looks up, 0..1. */
const FINDS = 1, STEEP = 0.6;

/** Only for whoever needs a `WorldPoint`. */
export const pointOf = ({ x, z }: Vec3): WorldPoint => ({ wx: x, wz: z }) as unknown as WorldPoint;
