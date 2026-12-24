/**
 * THE THINGS THAT AREN'T IN THEIR OWN PLACES, as the host keeps them and phones
 * hear of them. Everything else on the ground is where every phone can work out
 * for itself that it is, so it is never spoken of.
 *
 * A thing is held by somebody, or was let go of somewhere, or (neither) is back
 * where nature put it. Where it came to REST is not said: the host doesn't know
 * the ground, and a phone does (`ground/settle.ts`).
 *
 * Pure. The server runs this file.
 */
import { ISLAND_SPAN } from '../../engine/world/coords';
import { addressOf } from '../ground/thingName';
import { v3, type Vec3 } from '../vec';
import { directionsOf, packTurn, STEPS_PER_CM, unpackTurn, type Quat } from './pose';

/** x, height, z in whole steps of 1/512 cm, and which way up in 32 bits, as in a pose. */
export type WireSpot = readonly [number, number, number, number];

export interface ThingState {
  readonly name: string;
  /** Goes up with every change in the room: which of two things was laid down first. */
  readonly n: number;
  /** The id of whoever has it. */
  readonly by?: string;
  /** How she holds it, in her mouth's frame. */
  readonly hold?: WireSpot;
  /** Where it was let go of, on the island. */
  readonly at?: WireSpot;
}

/** The most things a room remembers out of place. Then the one that was laid down longest ago goes home. */
export const MOST_MOVED = 400;
/** How many are said at once to somebody who has just come in. */
export const THINGS_AT_ONCE = 25;

const STEP_LIMIT = (ISLAND_SPAN / 2) * STEPS_PER_CM;
/** Nothing is held farther from her mouth than this, cm. */
const ARM = 20;

const whole = (v: unknown, most: number): v is number => typeof v === 'number' && Number.isInteger(v) && Math.abs(v) <= most;

function readSpot(raw: unknown, most: number): WireSpot | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const [x, y, z, turn] = raw as unknown[];
  return whole(x, most) && whole(y, most) && whole(z, most) && whole(turn, 0xffffffff) && turn >= 0 ? [x, y, z, turn] : null;
}

export const readHold = (raw: unknown): WireSpot | null => readSpot(raw, ARM * STEPS_PER_CM);
export const readPlaceSpot = (raw: unknown): WireSpot | null => readSpot(raw, STEP_LIMIT);

export function readThing(raw: unknown): ThingState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { name, n, by, hold, at } = raw as Record<string, unknown>;
  if (addressOf(name) === null || !whole(n, Number.MAX_SAFE_INTEGER)) return null;
  const base = { name: name as string, n };
  if (typeof by === 'string') {
    const h = readHold(hold);
    return h === null ? null : { ...base, by, hold: h };
  }
  if (at === undefined || at === null) return base;
  const place = readPlaceSpot(at);
  return place === null ? null : { ...base, at: place };
}

export const spotOf = (x: number, height: number, z: number, up: Vec3, forward: Vec3): WireSpot =>
  [Math.round(x * STEPS_PER_CM), Math.round(height * STEPS_PER_CM), Math.round(z * STEPS_PER_CM), packTurn(up, forward)];

const q: Quat = { x: 0, y: 0, z: 0, w: 1 };

/** The same in centimetres and two unit directions. */
export function readSpotOut(spot: WireSpot): { readonly at: Vec3; readonly up: Vec3; readonly forward: Vec3 } {
  const up = v3(), forward = v3();
  directionsOf(unpackTurn(spot[3], q), up, forward);
  return { at: v3(spot[0] / STEPS_PER_CM, spot[1] / STEPS_PER_CM, spot[2] / STEPS_PER_CM), up, forward };
}
