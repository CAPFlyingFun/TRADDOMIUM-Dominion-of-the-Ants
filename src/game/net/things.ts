/**
 * THE THINGS THAT AREN'T IN THEIR OWN PLACES, as the host keeps them and phones
 * hear of them. Everything else on the ground is where every phone can work out
 * for itself that it is, so it is never spoken of.
 *
 * A piece that was cut off a dead animal (`harvest/`) has no place of its own to be back in. It says of itself what it is and
 * what it is worth (`piece`), and when it is neither held nor lies anywhere it is no more.
 *
 * A thing is held by somebody, or by several, or was let go of somewhere, or
 * (none of these) is back where nature put it. The host doesn't know the ground.
 * So of what falls (`goes`) every phone works out by itself where that takes it
 * (`carry/fall.ts`), and the phone that let go of it says where it came to REST
 * (`lies`): there it lies for everybody, and for whoever comes later. What was only
 * PUT somewhere, with neither of the two, lies straight under there
 * (`ground/settle.ts`), and so does everything in a save from before things fell.
 * Nor does the host know what a thing weighs: whether those who have hold of it can
 * lift it is worked out by every phone from who they are (`carry/Loads.ts`).
 *
 * Pure. The server runs this file.
 */
import { ISLAND_SPAN } from '../../engine/world/coords';
import { isAntKindId, type AntKindId } from '../ants/kinds';
import { isSpeciesId, type SpeciesId } from '../ants/species';
import type { Hold } from '../carry/hold';
import type { Station } from '../carry/team';
import { rotateAbout } from '../ants/turn';
import { outward } from '../ground/load';
import { addressOf } from '../ground/thingName';
import { isPiece } from '../harvest/contract';
import { readPiece, type Piece } from '../harvest/piece';
import { sortOf } from '../life/names';
import { v3, type Vec3 } from '../vec';
import { directionsOf, packTurn, STEPS_PER_CM, unpackTurn, type Quat, type WirePose } from './pose';

/** x, height, z in whole steps of 1/512 cm, and which way up in 32 bits, as in a pose. */
export type WireSpot = readonly [number, number, number, number];

/**
 * How somebody has a thing, eleven whole numbers. By herself: where it is from her mouth and which way up, as a spot, and how
 * her head is turned and tilted, 1/1000 rad. With others: where on it her jaws are, 1/512 cm, which way she faces it, 1/1000 rad,
 * and whether it is right side up, 1 or 0.
 */
export type WireHold = readonly number[];

/** How something went as it was let go of: along x, up and along z, in whole steps of 1/16 cm/s. */
export type WireGoes = readonly [number, number, number];

export interface Holder {
  readonly id: string;
  readonly ant: AntKindId;
  readonly speciesId?: SpeciesId;
  /** How grown she was when she took hold, 0..1, as the host has it: how much she can lift goes by it, the same on every phone. Left out by one who is grown. */
  readonly grown?: number;
  /** And how many points she had put into carrying. Left out: none. */
  readonly carry?: number;
  /** What was in her bag, mg: that much less she lifts. Left out: nothing. */
  readonly bag?: number;
  readonly hold: WireHold;
}

export interface ThingState {
  readonly name: string;
  /** Goes up with every change in the room: which of two things was laid down first. */
  readonly n: number;
  /** Everybody who has hold of it. The first steers. */
  readonly by?: readonly Holder[];
  /** Nestmates or guardians have hold of it because this player asked them to (`orders/`): as soon as she takes hold of it herself it is she who steers. */
  readonly for?: string;
  /** Where it was last let go of, on the island. It lies there while nobody has it, or those who do can't lift it. */
  readonly at?: WireSpot;
  /** It fell from there, and went so fast to begin with. Where it came to rest nobody has said yet. */
  readonly goes?: WireGoes;
  /** That is where it came to rest: it lies there just so. */
  readonly lies?: true;
  /** The nest it was brought home to, by name. It lies in the store there, and nobody takes it out again. */
  readonly in?: string;
  /** It lies nowhere and nobody has hold of it: it is in somebody's bag or in the store of a nest (`bag/`). */
  readonly off?: true;
  /** What it is, of a piece that was cut off an animal. */
  readonly piece?: Piece;
}

/** Whose it is, if it is a nest's: that goes along with it when somebody picks it up and lays it down somewhere better. */
export const keptIn = (thing: ThingState | undefined): Pick<ThingState, 'in'> => (thing?.in === undefined ? {} : { in: thing.in });

/** Where it lies, or was let go of, and which of the two: that stays as it is for as long as nobody has it off the ground. */
export const lyingAt = (thing: ThingState | undefined): Pick<ThingState, 'at' | 'goes' | 'lies'> => (thing?.at === undefined ? {} : { at: thing.at, ...(thing.lies === true ? { lies: true as const } : thing.goes === undefined ? {} : { goes: thing.goes }) });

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

/** Steps of 1/16 cm/s in one, and the fastest anything is let go of, cm/s: a little more than anybody flies. */
const GOES_STEPS = 16, GOES_MOST = 2_000;
/**
 * How far something may come to rest from where it was let go of, cm: so far in any case, for it may have rolled down a long slope, and for each cm that it fell so much farther, and for each cm/s it had; and no more than so much higher up.
 */
const ROLLS = Object.freeze({ far: 160, fell: 1, went: 0.6, up: 6 });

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

/** Let go of without a push. */
export const STILL_THERE: WireGoes = Object.freeze([0, 0, 0]) as unknown as WireGoes;

/** Off the wire: how something went, or null. */
export function readGoes(raw: unknown): WireGoes | null {
  if (!Array.isArray(raw) || raw.length !== 3) return null;
  const [x, y, z] = raw as unknown[], most = GOES_MOST * GOES_STEPS;
  return whole(x, most) && whole(y, most) && whole(z, most) ? [x, y, z] : null;
}
export const goesOf = ({ x, y, z }: Vec3): WireGoes => {
  const k = GOES_STEPS * Math.min(1, GOES_MOST / Math.max(1, Math.hypot(x, y, z)));
  // A minus nought comes over the wire as none.
  return [Math.round(x * k) + 0, Math.round(y * k) + 0, Math.round(z * k) + 0];
};
export const readGoesOut = ([x, y, z]: WireGoes): Vec3 => v3(x / GOES_STEPS, y / GOES_STEPS, z / GOES_STEPS);

/** Can something that was let go of there, and went so, have come to rest here? As good as the host can tell, who doesn't know the ground. */
export function couldRoll(from: WireSpot, goes: WireGoes, to: WireSpot): boolean {
  const fell = Math.max(0, from[1] - to[1]) / STEPS_PER_CM, went = Math.hypot(goes[0], goes[2]) / GOES_STEPS;
  return Math.hypot(to[0] - from[0], to[2] - from[2]) / STEPS_PER_CM <= ROLLS.far + ROLLS.fell * fell + ROLLS.went * went && (to[1] - from[1]) / STEPS_PER_CM <= ROLLS.up;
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
  const { name, n, by, for: whose, at, goes, lies, off, in: home } = raw as Record<string, unknown>, cut = isPiece(name), piece = cut ? readPiece((raw as ThingState).piece) : null;
  if ((!cut && addressOf(name) === null) || !whole(n, Number.MAX_SAFE_INTEGER)) return null;
  const out: { name: string; n: number; by?: Holder[]; for?: string; at?: WireSpot; goes?: WireGoes; lies?: true; in?: string; off?: true; piece?: Piece } = { name: name as string, n, ...(piece === null ? {} : { piece }) };
  // Nobody could make anything of a piece that doesn't say what it is.
  if (cut && piece === null) return by === undefined && (at === undefined || at === null) ? out : null;
  if (by !== undefined) {
    if (!Array.isArray(by) || by.length === 0 || by.length > MOST_HANDS) return null;
    out.by = [];
    for (const one of by as unknown[]) {
      if (typeof one !== 'object' || one === null) return null;
      const { id, ant, speciesId, grown, carry, bag, hold } = one as Record<string, unknown>, h = readHold(hold);
      if (typeof id !== 'string' || !isAntKindId(ant) || h === null) return null;
      if (typeof whose === 'string' && whose.length <= 16) out.for = whose;
      out.by.push({ id, ant, ...(isSpeciesId(speciesId) ? { speciesId } : {}), ...(typeof grown === 'number' && grown >= 0 && grown < 1 ? { grown } : {}), ...(whole(carry, MOST_POINTS) && carry > 0 ? { carry } : {}), ...(typeof bag === 'number' && bag > 0 && bag < 1e5 ? { bag } : {}), hold: h });
    }
  }
  if (off === true && by === undefined && (at === undefined || at === null) && !cut) out.off = true;
  if (at !== undefined && at !== null) {
    const place = readPlaceSpot(at);
    if (place === null) return null;
    out.at = place;
    const went = goes === undefined ? null : readGoes(goes);
    if (lies === true) out.lies = true;
    else if (went !== null) out.goes = went;
    if (sortOf(home) === 'nest') out.in = home as string;
  }
  return out;
}

export const spotOf = (x: number, height: number, z: number, up: Vec3, forward: Vec3): WireSpot =>
  [Math.round(x * STEPS_PER_CM), Math.round(height * STEPS_PER_CM), Math.round(z * STEPS_PER_CM), packTurn(up, forward)];

const q: Quat = { x: 0, y: 0, z: 0, w: 1 };

/** Is it said to be just so already? A number is never used twice, but a room that starts again from an older save counts on from there. */
export function sameThing(a: ThingState, b: ThingState): boolean {
  if (a.n !== b.n || a.in !== b.in || a.lies !== b.lies || a.off !== b.off || a.by?.length !== b.by?.length || (a.at === undefined) !== (b.at === undefined)) return false;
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

/** Her mouth, body lengths ahead of her middle and over what she stands on: about, for who has no picture of her. */
const MOUTH = Object.freeze({ ahead: 0.47, high: 0.2 }), ABOUT_UP: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 }), ABOUT_AHEAD: Vec3 = Object.freeze({ x: 0, y: 0, z: 1 });

/** Where something is that she has in her jaws by herself, as good as the host can tell. `length`: hers, cm. */
export function heldSpot(pose: Pick<WirePose, 'x' | 'z' | 'height' | 'turn'>, length: number, held: WireHold): WireSpot {
  const { hold } = readHoldOut(held), her = { up: v3(), forward: v3() };
  directionsOf(unpackTurn(pose.turn, q), her.up, her.forward);
  // Told from her head, which is tilted and turned (`carry/hold.ts`).
  const inWorld = ({ x, y, z }: Vec3): Vec3 => outward(her, rotateAbout(rotateAbout(v3(x, y, z), ABOUT_AHEAD, hold.roll), ABOUT_UP, hold.yaw), v3()), at = inWorld(hold.at), { up, forward } = her, ahead = MOUTH.ahead * length, high = MOUTH.high * length;
  return spotOf(
    pose.x / STEPS_PER_CM + forward.x * ahead + up.x * high + at.x, pose.height / STEPS_PER_CM + forward.y * ahead + up.y * high + at.y, pose.z / STEPS_PER_CM + forward.z * ahead + up.z * high + at.z, inWorld(hold.up), inWorld(hold.forward),
  );
}
