/**
 * HOW SHE IS ON AN ANIMAL (Joshua, 2027-01-01: “gripping, climbing and holding on happen naturally”). No button is for it. She is one of five, and it changes only when something happens to her:
 *
 *   feet    she stands or climbs on it. That needs nothing
 *   slips   it throws itself about, and her feet are losing it. In a moment her jaws have caught hold, or she is off
 *   jaws    she dangles by her jaws, with no foot on it
 *   both    her feet are set and her jaws shut as well: so she stings
 *   off     she isn't on it
 *
 * WHETHER HER JAWS CATCH HOLD nobody can be sure of. How likely it is goes by what is there to close them on (`skins.ts`), how strong they are and how wild the animal is. The lot is drawn from who she is, which animal it is and the world's clock at that moment, so her
 * phone and the host draw the same one, and what counts is the host's (`abilities/Referee.ts`).
 *
 * ALL OF THIS IS HOLDING ON, AND NONE OF IT HOLDS ANYBODY: an animal is no slower, no more tired and no less free for it, however many are on it (`restrains`).
 *
 * Pure. The server runs this file.
 */
import { stableHash } from '../../engine/world/random';
import type { Living } from '../ants/kinds';
import { seedOf } from '../life/names';
import { GRIP, type WorldSettings } from '../settings';
import { jawsOf } from './prey';
import { pulls } from './grip';
import { SKINS, SURFACES, type SkinId } from './skins';

export const ATTACHED = ['feet', 'slips', 'jaws', 'both', 'off'] as const;
export type Attached = (typeof ATTACHED)[number];
/** `stands`: her feet are on it. `slips`: they have lost it. `catches`, `misses`: her jaws. `climbs`: back onto her feet. `shuts`, `opens`: her jaws, while her feet are set. `leaves`: she walks off, hops, lets go, or it is gone. */
export type Turn = 'stands' | 'slips' | 'catches' | 'misses' | 'climbs' | 'shuts' | 'opens' | 'leaves';

const TURNS: Readonly<Record<Attached, Readonly<Partial<Record<Turn, Attached>>>>> = {
  off: { stands: 'feet', catches: 'jaws' },
  feet: { slips: 'slips', shuts: 'both', catches: 'jaws', leaves: 'off' },
  slips: { catches: 'jaws', misses: 'off', leaves: 'off' },
  // Her jaws shut for a sting stay as they are: on it already, and no more than that.
  jaws: { climbs: 'feet', misses: 'off', leaves: 'off' },
  both: { opens: 'feet', slips: 'slips', catches: 'jaws', leaves: 'off' },
};
/** What comes of it. What makes no sense as things are changes nothing. */
export const next = (is: Attached, turn: Turn): Attached => TURNS[is][turn] ?? is;

/** Does being on it like that hold the animal back, slow it, tire it or keep any of its legs? No, whichever it is. What will one day (holding somebody's leg fast so that she can't get away) is to be something a player does, with a name of its own, and never comes of itself. */
export const restrains = (_is: Attached): boolean => false;

// ---- Her feet ---------------------------------------------------------------------------------------

const { feet: F, jaws: J } = SURFACES;

/** How well her six feet hold, a grown Worker's on plain chitin being 1. */
export const feetOf = (who: Living, skin: SkinId, stamina: number): number => F.castes[who.kind] * (F.young + (1 - F.young) * Math.min(1, Math.max(0, who.growth))) * SKINS[skin].feet * (GRIP.tired + (1 - GRIP.tired) * stamina);

export interface Ground {
  readonly skin: SkinId;
  readonly wild: number;
  /** How many times the one in the species table. */
  readonly size: number;
}

export class FeetHold {
  /** How much of it is left, 0..1. */
  left = 1;

  /** For a moment of it. On a calm animal it only comes back. */
  step(who: Living, stamina: number, { skin, wild, size }: Ground, settings: WorldSettings, dt: number): void {
    const pull = pulls(wild), lasts = (F.lasts * feetOf(who, skin, stamina) * settings.gripStrength) / Math.max(0.3, size);
    this.left = Math.min(1, Math.max(0, this.left + (pull > 0 ? (-pull * dt) / lasts : dt / F.back)));
  }

  /** One throw of an animal that shakes itself. */
  jolt(who: Living, stamina: number, { skin, size }: Ground, settings: WorldSettings): void {
    this.left = Math.max(0, this.left - (F.jolt * Math.max(0.3, size)) / Math.max(1e-3, feetOf(who, skin, stamina) * settings.gripStrength));
  }

  get isGone(): boolean {
    return this.left <= 0;
  }
}

// ---- Her jaws ---------------------------------------------------------------------------------------

/** Her phone says that her feet have slipped and her jaws have caught hold: when that was, by the world's clock, ms, how wild the animal was, 0..1, and whether her jaws were on it already. */
export interface Slip {
  readonly at: number;
  readonly wild: number;
  readonly shut: boolean;
}
export function readSlip(raw: unknown): Slip | null {
  const { at, wild, shut } = (raw ?? {}) as Partial<Record<keyof Slip, unknown>>;
  return Number.isSafeInteger(at) && typeof wild === 'number' && wild >= 0 && wild <= 1 && typeof shut === 'boolean' ? { at: at as number, wild, shut } : null;
}

/** How likely they catch hold, 0..1. */
export function chanceOf(who: Living, skin: SkinId, { wild, shut }: Pick<Slip, 'wild' | 'shut'>, settings: WorldSettings): number {
  const own = (J.base + J.strong * Math.min(1.5, jawsOf(who))) * SKINS[skin].jaws * settings.gripStrength * (1 - J.wild * Math.min(1, Math.max(0, wild))), all = Math.min(1, own);
  return Math.min(J.most, Math.max(J.least, shut ? all + (1 - all) * J.shut : all));
}

/** Names its own question, so that no other lot goes with this one. IT STANDS FOR GOOD. */
const CATCHES = 9137;
/** The lot for it, 0..1: below her chance they do. */
export const lotOf = (who: string, on: string, at: number): number => stableHash(seedOf(who), seedOf(on), (CATCHES + Math.floor(at)) | 0);

// ---- A sting ----------------------------------------------------------------------------------------

/** Seconds her abdomen is bent under her for a sting. What each sting of each species does is `knock/stings.ts`. */
export const CURLS = 0.7;
/** Before that her jaws close on its skin to hold her steady, so many seconds, and after it they open again. No bite: nobody feels it. */
export const ANCHORS = 0.12;
/** How far her abdomen is bent under her so many seconds after she began to sting, 0..1. */
export const curlAt = (stung: number): number => (stung <= ANCHORS || stung >= ANCHORS + CURLS ? 0 : Math.sin((Math.PI * (stung - ANCHORS)) / CURLS) ** 0.6);
