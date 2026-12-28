/**
 * THE THINGS THAT AREN'T IN THEIR OWN PLACES, as the host keeps them and phones
 * hear of them. Everything else on the ground is where every phone can work out
 * for itself that it is, so it is never spoken of.
 *
 * A piece that was cut off a dead animal (`harvest/`) has no place of its own to be back in. It says of itself what it is and
 * what it is worth (`piece`), and when it is neither held nor lies anywhere it is no more.
 *
 * A thing is held by somebody, or by several, or was let go of somewhere, or
 * (none of these) is back where nature put it. Where it came to REST is not said:
 * the host doesn't know the ground, and a phone does (`ground/settle.ts`). Nor
 * does it know what a thing weighs: whether those who have hold of it can lift it
 * is worked out by every phone from who they are (`carry/Loads.ts`).
 *
 * Pure. The server runs this file.
 */
import { ISLAND_SPAN } from '../../engine/world/coords';
import { isAntKindId, type AntKindId } from '../ants/kinds';
import { isSpeciesId, type SpeciesId } from '../ants/species';
import type { Hold } from '../carry/hold';
import type { Station } from '../carry/team';
import { addressOf } from '../ground/thingName';
import { isPiece } from '../harvest/contract';
import { readPiece, type Piece } from '../harvest/piece';
import { sortOf } from '../life/names';
import { v3, type Vec3 } from '../vec';
import { directionsOf, packTurn, STEPS_PER_CM, unpackTurn, type Quat } from './pose';

/** x, height, z in whole steps of 1/512 cm, and which way up in 32 bits, as in a pose. */
export type WireSpot = readonly [number, number, number, number];

/**
 * How somebody has a thing, eleven whole numbers. By herself: where it is from her mouth and which way up, as a spot, and how
 * her head is turned and tilted, 1/1000 rad. With others: where on it her jaws are, 1/512 cm, which way she faces it, 1/1000 rad,
 * and whether it is right side up, 1 or 0.
 */
export type WireHold = readonly number[];

export interface Holder {
  readonly id: string;
  readonly ant: AntKindId;
  readonly speciesId?: SpeciesId;
  /** How grown she was when she took hold, 0..1, as the host has it: how much she can lift goes by it, the same on every phone. Left out by one who is grown. */
  readonly grown?: number;
  /** And how many points she had put into carrying. Left out: none. */
  readonly carry?: number;
  readonly hold: WireHold;
}

export interface ThingState {
  readonly name: string;
  /** Goes up with every change in the room: which of two things was laid down first. */
  readonly n: number;
  /** Everybody who has hold of it. The first steers. */
  readonly by?: readonly Holder[];
  /** Where it was last let go of, on the island. It lies there while nobody has it, or those who do can't lift it. */
  readonly at?: WireSpot;
  /** The nest it was brought home to, by name. It lies in the store there, and nobody takes it out again. */
  readonly in?: string;
  /** What it is, of a piece that was cut off an animal. */
  readonly piece?: Piece;
}

/** Whose it is, if it is a nest's: that goes along with it when somebody picks it up and lays it down somewhere better. */
export const keptIn = (thing: ThingState | undefined): Pick<ThingState, 'in'> => (thing?.in === undefined ? {} : { in: thing.in });

/** The most that lies in one nest's store. Then the one that has been there longest is eaten, and somewhere another falls. */
export const MOST_STORED = 40;

/** No more than this many can have hold of one thing. */
export const MOST_HANDS = 12;

/**
 * The most things that are remembered out of place in one square of the island (875 m, `world/grid.ts`), and in all of it. Then the
 * one that was laid down there longest ago goes home. By squares, so that nobody's heap falls apart because somebody is busy at the other end of the island.
 */
export const MOST_MOVED = 400, MOST_MOVED_IN_ALL = 4_000;
/** How many are said at once to somebody who has just come in. */
export const THINGS_AT_ONCE = 25;

const STEP_LIMIT = (ISLAND_SPAN / 2) * STEPS_PER_CM;
/** Nothing is held farther from her mouth than this, cm. */
const ARM = 20;

/** No ant has more points than this, whatever is said of her. */
const MOST_POINTS = 10_000;

const whole = (v: unknown, most: number): v is number => typeof v === 'number' && Number.isInteger(v) && Math.abs(v) <= most;

function readSpot(raw: unknown, most: number): WireSpot | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const [x, y, z, turn] = raw as unknown[];
  return whole(x, most) && whole(y, most) && whole(z, most) && whole(turn, 0xffffffff) && turn >= 0 ? [x, y, z, turn] : null;
}

/** An angle, 1/1000 rad. */
const TURN = 1000, HALF_TURN = Math.ceil(Math.PI * TURN);

export function readHold(raw: unknown): WireHold | null {
  if (!Array.isArray(raw) || raw.length !== 11 || readSpot(raw.slice(0, 4), ARM * STEPS_PER_CM) === null) return null;
  const n = raw as unknown[];
  for (const i of [4, 5, 9]) if (!whole(n[i], HALF_TURN)) return null;
  for (const i of [6, 7, 8]) if (!whole(n[i], ARM * STEPS_PER_CM)) return null;
  return n[10] === 0 || n[10] === 1 ? (n as number[]) : null;
}
export const readPlaceSpot = (raw: unknown): WireSpot | null => readSpot(raw, STEP_LIMIT);

export function readThing(raw: unknown): ThingState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { name, n, by, at, in: home } = raw as Record<string, unknown>, cut = isPiece(name), piece = cut ? readPiece((raw as ThingState).piece) : null;
  if ((!cut && addressOf(name) === null) || !whole(n, Number.MAX_SAFE_INTEGER)) return null;
  const out: { name: string; n: number; by?: Holder[]; at?: WireSpot; in?: string; piece?: Piece } = { name: name as string, n, ...(piece === null ? {} : { piece }) };
  // Nobody could make anything of a piece that doesn't say what it is.
  if (cut && piece === null) return by === undefined && (at === undefined || at === null) ? out : null;
  if (by !== undefined) {
    if (!Array.isArray(by) || by.length === 0 || by.length > MOST_HANDS) return null;
    out.by = [];
    for (const one of by as unknown[]) {
      if (typeof one !== 'object' || one === null) return null;
      const { id, ant, speciesId, grown, carry, hold } = one as Record<string, unknown>, h = readHold(hold);
      if (typeof id !== 'string' || !isAntKindId(ant) || h === null) return null;
      out.by.push({ id, ant, ...(isSpeciesId(speciesId) ? { speciesId } : {}), ...(typeof grown === 'number' && grown >= 0 && grown < 1 ? { grown } : {}), ...(whole(carry, MOST_POINTS) && carry > 0 ? { carry } : {}), hold: h });
    }
  }
  if (at !== undefined && at !== null) {
    const place = readPlaceSpot(at);
    if (place === null) return null;
    out.at = place;
    if (sortOf(home) === 'nest') out.in = home as string;
  }
  return out;
}

export const spotOf = (x: number, height: number, z: number, up: Vec3, forward: Vec3): WireSpot =>
  [Math.round(x * STEPS_PER_CM), Math.round(height * STEPS_PER_CM), Math.round(z * STEPS_PER_CM), packTurn(up, forward)];

const q: Quat = { x: 0, y: 0, z: 0, w: 1 };

/** Is it said to be just so already? A number is never used twice, but a room that starts again from an older save counts on from there. */
export function sameThing(a: ThingState, b: ThingState): boolean {
  if (a.n !== b.n || a.in !== b.in || a.by?.length !== b.by?.length || (a.at === undefined) !== (b.at === undefined)) return false;
  return (a.by ?? []).every((h, i) => h.id === b.by?.[i].id) && (a.at ?? []).every((v, i) => v === b.at?.[i]);
}

/** The same in centimetres and two unit directions. */
export function readSpotOut(spot: WireSpot): { readonly at: Vec3; readonly up: Vec3; readonly forward: Vec3 } {
  const up = v3(), forward = v3();
  directionsOf(unpackTurn(spot[3], q), up, forward);
  return { at: v3(spot[0] / STEPS_PER_CM, spot[1] / STEPS_PER_CM, spot[2] / STEPS_PER_CM), up, forward };
}

const steps = (v: number): number => Math.round(v * STEPS_PER_CM), turns = (v: number): number => Math.round(v * TURN);

/** How she has it, for the wire. */
export const holdFor = ({ at, up, forward, yaw, roll }: Hold, { grip, facing, over }: Station): WireHold =>
  [...spotOf(at.x, at.y, at.z, up, forward), turns(yaw), turns(roll), steps(grip.x), steps(grip.y), steps(grip.z), turns(facing), over === 1 ? 1 : 0];

/** And off it again. */
export function readHoldOut(w: WireHold): { readonly hold: Hold; readonly station: Station } {
  return {
    hold: { ...readSpotOut([w[0], w[1], w[2], w[3]]), yaw: w[4] / TURN, roll: w[5] / TURN },
    station: { grip: v3(w[6] / STEPS_PER_CM, w[7] / STEPS_PER_CM, w[8] / STEPS_PER_CM), facing: w[9] / TURN, over: w[10] === 1 ? 1 : -1 },
  };
}
