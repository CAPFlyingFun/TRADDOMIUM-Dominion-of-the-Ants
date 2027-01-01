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
import type { Body } from '../../webs/bodies';
import type { Web } from '../../webs/contract';
import type { Held, Shake } from '../../webs/snare';
import type { Table, TableFor } from '../../wildlife/pantry';
import type { Act, HunterKey } from '../contract';
import type { AttackId, Effect } from './numbers';

/** One of them, as it lives there: what `lairs.ts` or the seats of `wild/` say of it. */
export interface HunterSeat {
  /** `i:jumping-spider:12.-7.3` */
  readonly name: string;
  readonly species: HunterKey;
  /** How many times as long as the mean of its species. */
  readonly size: number;
  /** The middle of its own place. It goes about round it and comes back to it, and begins there if nobody knows better (`now`). */
  readonly at: WorldPoint;
  /** What this very one has (`statsOf` in `wild/numbers.ts`), points. Its health is told in every step, as a share. */
  readonly stats: HunterStats;
  /** It was brought here for trying out, and goes for any ant it notices, however many there are, by night as well as by day, hungry or not, and whatever its lot is (`aggression`). Left out: it is one like any other. */
  readonly eager?: boolean;
  /** Where it is as it wakes up. Left out: at its own place. */
  readonly now?: SeatNow;
  /** It belongs to somebody, and goes by what she says (`companions/`). Its own place is then wherever that is just now: `at` changes. Left out: it is a wild one. */
  readonly serves?: Serves;
  /** The web it lives in, if its kind lives in one. */
  readonly lodge?: Lodge;
}

/** What one that belongs to somebody goes by, besides its nature: what it has been told, as that stands just now. The same object for as long as it lives, and what is in it changes from frame to frame. */
export interface Serves {
  /** Whom it has nothing to do with: her, and all of hers. It neither goes for them nor minds them, and they are in nobody's way. */
  readonly spares: (name: string) => boolean;
  /** Whom it is to go for, as that one is just now. However far off she is, it has been shown her. Null: nobody. By itself it begins with nobody but to eat, if it may. */
  readonly foe: Somebody | null;
  /** Where it is to be, how near to that it is there, cm, and how fast it goes there, cm/s. Null: nowhere in particular, and it goes about round its own place. */
  readonly to: WorldPoint | null;
  readonly near: number;
  readonly pace: number;
  /** Which way it looks while it stands there, radians, or null: however it stands. */
  readonly faces: number | null;
  /** Nobody needs it just now, so it may see to its hunger. */
  readonly isFree: boolean;
  /** It keeps out of every fight, and doesn't even bite whoever bites it. */
  readonly isMeek: boolean;
  /** What it carries (`bag/laden.ts`): the share of its speed that leaves it, wherever it walks, and what becomes of its breath, points a second, going so fast, cm/s, when it would get `rate` back without a load and `recovers` standing. Left out: it has nothing on it. */
  readonly slows?: number;
  readonly breathes?: (pace: number, rate: number, recovers: number) => number;
  /** A player moves it herself (`control/`). Left out or null: it goes by all the rest. */
  readonly reins?: Reins | null;
}

/** What a player who moves it wants of it just now. With reins it decides nothing by itself: it goes where that points, and does what it is asked for. The same object for as long as that lasts. */
export interface Reins {
  /** Which way over the ground, one long, x = wx, z = wz, and how fast, cm/s. 0: it stands. */
  x: number;
  z: number;
  speed: number;
  /** It is to go for whom it has been shown (`Serves.foe`), and does that as it would by itself. False again as soon as it is through with that, or the player wants to go on. */
  strikes: boolean;
  /** It is to leap that way. And of how far it would leap it does so much, 0..1: it has somebody in its jaws (`control/hold.ts`). */
  leaps: boolean;
  light: number;
  /** It is to shake itself, and throw off whoever is on it or right at its sides. */
  shakes: boolean;
  /** Why nothing came of that, in words, or ''. */
  says: string;
}

/** One that another phone thinks for, in a room (`net/BeastLine.ts`): where it has it, and what it is at there. */
export interface Led {
  readonly at: WorldPoint;
  readonly height: number;
  readonly up: Vec3;
  readonly forward: Vec3;
  readonly speed: number;
  readonly act: Act;
  readonly since: number;
  readonly weary: number;
  /** Whom it is after, by name, or null, and whether it has her in its jaws. */
  readonly after: string | null;
  readonly holds: boolean;
  readonly inWeb: boolean;
  /** Silk goes from her to that one just now. */
  readonly spins: boolean;
  /** Whom it has in its jaws, dead, or null. */
  readonly carries: { readonly name: string; readonly what: string; readonly length: number } | null;
  /** Where the thread begins it hangs on, x = wx, y = height, z = wz, or null. */
  readonly line: Vec3 | null;
}

/** The web one of them lives in, as it is just now. The same object for as long as she lives in it, and a `Snare` is one (`webs/snare.ts`): what of it is torn, who is in it and what shakes it changes from frame to frame. */
export interface Lodge {
  readonly web: Web;
  readonly isTorn: (thread: number) => boolean;
  /** Goes up whenever a thread tears or is mended: from then on another way may be the shortest, or there is none. */
  readonly changes: number;
  readonly held: readonly Held[];
  /** What has shaken it in this frame, jolt by jolt. */
  readonly shakes: readonly Shake[];
  /** Where the middle of somebody is who is in it, x = wx, y = height, z = wz, or null: she isn't. */
  readonly placed: (who: string) => Vec3 | null;
  /** Somebody dead who is wrapped in so many windings hangs there for later from now on. And somebody is out of it, eaten or carried off. */
  readonly stores: (who: string, body: Body, at: Vec3, windings: number) => void;
  readonly frees: (who: string) => void;
  /** Whoever hangs there dead is carried along to that place, x = wx, y = height, z = wz. And she shakes all of her web herself, so hard, 0..1, there. Left out: nobody has to know. */
  readonly shifts?: (who: string, at: Vec3) => void;
  readonly quakes?: (who: string, at: Vec3, hard: number) => void;
  /** The thread that is to be mended next, by its number (`mendedBy` in `webs/state.ts`), or null: all of it is whole. Left out: nobody mends it. */
  readonly next?: number | null;
}

/** What is so with one that wakes up because somebody has come near. What nobody knows is left out. */
export interface SeatNow {
  readonly at: WorldPoint;
  /** How high that is, of one that isn't on the ground there, or may not be: it fell asleep up in its web. */
  readonly height?: number;
  /** Which way it faces, radians. */
  readonly heading?: number;
  /** 0: it has just eaten its fill .. 1: starving. */
  readonly hunger?: number;
  readonly doing?: Doing;
  /** Whom or what it is doing that with, by name. */
  readonly on?: string | null;
}

/** What an animal is at, in a word that says it for all of them, whoever has it live just now: its mind here, or the clock (`wildlife/clock.ts`) where nobody is near. */
export type Doing = 'rests' | 'about' | 'eats' | 'hunts' | 'flees' | 'defends';

export interface HunterStats {
  readonly health: number;
  readonly stamina: number;
  readonly bite: number;
}

/** Somebody it could notice: a player, one who goes with a player, or another animal. All that are alive, and one list for all the animals there are: a player is one of many. Nobody has to leave out the one that looks, it knows itself. */
export interface Somebody {
  readonly name: string;
  /** What she is. An ant by a word for her (`ant`, `ant-winged` while she flies, `ant-queen`), any other animal by the game's own key (`housefly`). By that and by how long she is each of them knows what she is to it (`wildlife/habits.ts`). */
  readonly what: string;
  readonly at: WorldPoint;
  readonly height: number;
  /** How she really gets on, cm/s: x = wx, y = up, z = wz. And the way she faces, one long. */
  readonly going: Vec3;
  readonly faces: Vec3;
  /** cm */
  readonly length: number;
  /** What she counts for in a fight, a grown Worker being 1 (`countsFor` in `numbers.ts`). 0: she can do nobody any harm, as a fly. */
  readonly counts: number;
  /** She is up on her wings. Not for one who hops or falls. */
  readonly flies: boolean;
  /** The animal her jaws are in, by name, and the one she only stands on, or null. */
  readonly hangsOn: string | null;
  readonly standsOn: string | null;
  /** What she has to give away, in the words of the prey tables (`wordsOf` in `tame/trust.ts`): what is in her jaws, and a drop out of her crop. Left out: nothing. */
  readonly brings?: readonly string[];
}

/** What is round it just now. The same for all of them. */
export interface Around {
  readonly all: readonly Somebody[];
  /** 0 the darkest night .. 1 broad day. */
  readonly light: number;
  /** So many times as likely as in the data any of them begins a fight (`aggression`): the world's to say, 0 never. Whom it eats that can do it no harm it takes whatever this says. Left out: 1. */
  readonly temper?: number;
  /** The ground with everything that lies and grows on it, its water, and what is dug in it: by that it knows where there is a hole. But WITHOUT the animals themselves: it would climb on its own back. */
  readonly ground: SurfaceWorld;
  /** The nearest place with something for it that is no animal, no farther from there than so many cm (`Pantry.finds`). Null: there is none. Left out: nobody knows of any. */
  readonly finds?: (what: TableFor, at: WorldPoint, within: number) => Table | null;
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
