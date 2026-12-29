/**
 * WHAT A MIND IS TOLD, AND WHAT IT SAYS (`hunters/mind/`). Where an animal is and what it is at goes to whoever draws it, as `Moved` (`../contract.ts`). Here is the rest: whom it may notice, what it does to somebody,
 * and what others have to know of it to keep somebody from it.
 *
 * A MIND NEVER SAYS HOW MUCH ANYTHING HURTS. It says that a blow has landed: whose, on whom and which (`Blow`). What that comes to is the host's to say, by `pointsOf` (`numbers.ts`) and the bite this very one has.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../../engine/world/coords';
import type { Bar } from '../../fight/inTheWay';
import type { SurfaceWorld } from '../../ground/surface';
import type { Vec3 } from '../../vec';
import type { HunterKey } from '../contract';
import type { AttackId, Effect } from './numbers';

/** One of them, as it lives there: what `lairs.ts` or the seats of `wild/` say of it. */
export interface HunterSeat {
  /** `i:jumping-spider:12.-7.3` */
  readonly name: string;
  readonly species: HunterKey;
  /** How many times as long as the mean of its species. */
  readonly size: number;
  /** The middle of its own place. It begins there, goes about round it and comes back to it. */
  readonly at: WorldPoint;
  /** What this very one has (`statsOf` in `wild/numbers.ts`), points. Its health is told in every step, as a share. */
  readonly stats: HunterStats;
  /** It was brought here for trying out, and goes for whoever it notices, however many there are, by night as well as by day, and whatever its lot is (`aggression`). Left out: it is one like any other. */
  readonly eager?: boolean;
}

export interface HunterStats {
  readonly health: number;
  readonly stamina: number;
  readonly bite: number;
}

/** Somebody it could notice: a player, or one who goes with a player. All that are alive, and one list for all the animals there are. */
export interface Somebody {
  readonly name: string;
  readonly at: WorldPoint;
  readonly height: number;
  /** How she really gets on, cm/s: x = wx, y = up, z = wz. And the way she faces, one long. */
  readonly going: Vec3;
  readonly faces: Vec3;
  /** cm */
  readonly length: number;
  /** What she counts for in a fight, a grown Worker being 1 (`countsFor` in `numbers.ts`). */
  readonly counts: number;
  /** She is up on her wings. Not for one who hops or falls. */
  readonly flies: boolean;
  /** The animal her jaws are in, by name, and the one she only stands on, or null. */
  readonly hangsOn: string | null;
  readonly standsOn: string | null;
}

/** What is round it just now. The same for all of them. */
export interface Around {
  readonly all: readonly Somebody[];
  /** 0 the darkest night .. 1 broad day. */
  readonly light: number;
  /** So many times as likely as in the data any of them begins with somebody (`aggression`): the world's to say, 0 never. Left out: 1. */
  readonly temper?: number;
  /** The ground with everything that lies and grows on it, its water, and what is dug in it: by that it knows where there is a hole. But WITHOUT the animals themselves: it would climb on its own back. */
  readonly ground: SurfaceWorld;
  /** Those who bar its way on foot (`bars.ts`): guardians who ward one of them off, and whoever they do it for. Left out: nobody does. */
  readonly bars?: readonly Bar[];
}

/** It has struck somebody. Told once, in the frame it happens. */
export interface Blow {
  readonly by: string;
  readonly on: string;
  readonly attack: AttackId;
  /** She is thrown so fast, cm/s: x = wx, y = up, z = wz. Null: she stays where she is. */
  readonly flung: Vec3 | null;
  /** What she has of it for a while besides. */
  readonly effects: readonly Effect[];
}

/** Who bars its way, what somebody has to be kept from, and what a fight has to know of one: the same for guardians, for players and for these. */
export type { Bar } from '../../fight/inTheWay';
export type { Threat } from '../../fight/threat';
export type { Wounded } from '../../fight/contract';
