/**
 * SITTING ON AN ANIMAL, AND TAKING ONE OVER (`docs/CREATURES.md`; Joshua, 2026-12-31): the numbers of both, and the one question whether she can. A phone asks it to say why not, and the host asks it again, for what counts is its answer.
 *
 *   ride    she sits on its back and goes where it goes. The stick moves the animal. For what flies, and nothing does yet: nobody rides what goes on the ground (Joshua, 2026-12-31). And a Flyer rides nobody, she has wings of her own
 *   steer   the player goes about as the animal, and her own ant goes along by herself and guards it (`Guarding.ts`). If she was on it already she holds on and goes along on it (`Passenger.ts`)
 *
 * Steered are those that go on foot (`Mount.ts`) and the housefly, which flies as a Flyer ant does, by its own numbers (`Flown.ts`, `ants/flight.ts`). A worm, and going up a wall or along a web, are for later.
 *
 * Pure. The server runs this file.
 */
import data from '../data/ride.json';
import { unitsOfMm } from '../../engine/creatures/species';
import { isFlier, type FlierId } from '../ants/flight';
import { isHunter, RUSHES } from '../hunters/acts';
import { longOf } from '../hunters/kinds';
import type { AntKindId } from '../ants/kinds';
import type { HunterKey, PartsKey } from '../hunters/contract';
import { BORROWS, type Right } from '../own/contract';
import { canBe, type Capability } from '../tame/can';
import { plain } from '../told';
import type { WorldSettings } from '../settings';
import { weightCounts } from './hold';
import { WILD } from '../insects/wild';
import type { Sits } from './Passenger';

export const HOWS = ['ride', 'steer'] as const;
export type How = (typeof HOWS)[number];
export const isHow = (v: unknown): v is How => v === 'ride' || v === 'steer';

/** How somebody goes about as an animal: which one, and which of the two. */
export interface Rides {
  readonly on: string;
  readonly how: How;
  /** Whom it has in its jaws just now and carries, alive and a friend, by her id (`hold.ts`). Never an enemy's prey: that is what its own mind says of it (`holds` on the wire of the animals). Left out: nobody. */
  readonly jaws?: string;
  /** Her own ant holds on to it by her own feet: from where, to which seat, and since when (`Passenger.ts`). That takes up none of its jaws. Left out: she goes on the ground. */
  readonly sits?: Sits;
}

interface Numbers {
  readonly fits: number;
  readonly beside: number;
  readonly steer: { readonly from: number; readonly far: number; readonly warns: number; readonly again: number; readonly low: number; readonly dying: number };
  readonly guards: {
    readonly follows: readonly [near: number, far: number]; readonly clear: number; readonly room: number; readonly dares: number; readonly shared: number; readonly helped: number; readonly spent: number; readonly hurt: readonly [quits: number, again: number]; readonly cornered: number;
    readonly leash: number; readonly calls: number; readonly patience: number; readonly forgets: number; readonly behind: number;
  };
  readonly stuck: { readonly watches: readonly [from: number, until: number]; readonly every: number; readonly after: number; readonly share: number; readonly near: number; readonly keeps: number; readonly stays: number; readonly rests: number; readonly frees: number; readonly again: number };
  readonly paces: readonly number[];
  readonly strikes: { readonly within: number; readonly ahead: number; readonly tries: number };
  readonly flies: { readonly feeds: number; readonly looks: number; readonly eyes: readonly [up: number, ahead: number] };
  readonly leaps: readonly number[];
  readonly seat: Readonly<Partial<Record<HunterKey, readonly [egg: number, ahead: number]>>>;
  readonly boards: { readonly near: number; readonly toward: number; readonly lasts: number; readonly anew: number; readonly comes: number; readonly straight: number };
  readonly rides: { readonly stands: number; readonly slips: number; readonly reach: number; readonly crawls: number; readonly turns: number; readonly faces: number; readonly room: number; readonly looks: number; readonly behind: number; readonly stops: readonly [speed: number, seconds: number]; readonly seats: Readonly<Partial<Record<PartsKey, readonly [egg: number, ahead: number]>>> };
  readonly feet: { readonly strays: number; readonly along: number; readonly neat: number; readonly settles: number; readonly taut: number; readonly easy: number; readonly wide: number; readonly leads: number; readonly looks: number; readonly deep: number; readonly apart: number; readonly takes: readonly [quick: number, slow: number]; readonly fast: number; readonly lifts: number };
  readonly holds: {
    readonly crawls: number; readonly lies: number; readonly pressed: number; readonly calm: number; readonly hard: number; readonly presses: readonly [down: number, up: number]; readonly settles: number; readonly swings: number; readonly damps: number; readonly gives: number;
    readonly sways: number; readonly leans: number; readonly rocks: readonly [far: number, often: number, full: number]; readonly breathes: readonly [far: number, often: number]; readonly looks: readonly [aside: number, nod: number]; readonly whips: number; readonly trails: number; readonly jumps: number;
  };
  readonly stands: { readonly every: number; readonly goes: number; readonly turns: number; readonly again: number; readonly forgets: number; readonly settles: number; readonly far: number; readonly still: number };
  readonly camera: { readonly long: number; readonly least: number };
  readonly off: { readonly beside: number; readonly room: number; readonly steps: number };
  readonly host: { readonly fastest: number; readonly flies: number; readonly apart: number };
  readonly waits: number;
}
export const RIDE = plain(data) as Numbers;

/** What each of the two is as something a kind can be, and as a right. */
export const NEEDS: Readonly<Record<How, { readonly can: Capability; readonly right: Right }>> = Object.freeze({ ride: { can: 'mounted', right: 'ride' }, steer: { can: 'controlled', right: 'steer' } });

/** Whoever a player can go about on, or as. */
export type Rideable = HunterKey | FlierId;
/** Is that offered at all with one of these? One that crawls or sits still can be written down as rideable and not be it yet, and on what flies there is no seat yet. */
export const isRideable = (species: string, how: How): species is Rideable => canBe(species, NEEDS[how].can) && (how === 'steer' ? isHunter(species) || isFlier(species) : isHunter(species) && RIDE.seat[species] !== undefined);
/** What somebody asks for who asks to borrow one of these: nothing that can't be done with its kind. */
export const asksFor = (species: string): readonly Right[] => BORROWS.filter((what) => (what !== 'ride' && what !== 'steer') || isRideable(species, what));
/** Does one of these leap when it is asked to? */
export const leaps = (species: string): boolean => isHunter(species) && RUSHES[species] === 'leaps';

/** How long one is, cm. `size`: how many times as long as the mean of its kind. */
export const lengthOf = (species: Rideable, size: number): number => (isFlier(species) ? unitsOfMm(WILD[species].lengthMm) : longOf(species)) * size;

/** All there is to know of the two of them to say whether she can. */
export interface Asking {
  readonly how: How;
  /** What kind of ant she is. */
  readonly kind: AntKindId;
  readonly species: string;
  readonly size: number;
  /** What it is called, for the words. */
  readonly name: string;
  /** How long she is, and how far from its middle, cm. */
  readonly length: number;
  readonly far: number;
  /** It lies there without any health. */
  readonly isDown: boolean;
  /** She has the right to. */
  readonly may: boolean;
  /** What whoever is on it already is called, or null: nobody is. */
  readonly by: string | null;
  readonly settings: Pick<WorldSettings, 'transportWeights'>;
}

/** Whoever has wings of her own rides nobody, whatever it is (Joshua, 2026-12-31). */
export const rides = (kind: AntKindId): boolean => kind !== 'flyer';

/** Why she can't, in words a player can read, or '': she can. What of herself keeps her from it only her phone knows (`Saddle.ts`). */
export function whyNotRide({ how, kind, species, size, name, length, far, isDown, may, by, settings }: Asking): string {
  if (how === 'ride' && !rides(kind)) return 'A Flyer rides nobody. She has wings of her own';
  if (!isRideable(species, how)) return `${name} can’t be ${how === 'ride' ? 'ridden' : 'controlled'}`;
  if (!may) return `You may not ${how === 'ride' ? 'ride' : 'control'} ${name}`;
  if (isDown) return `${name} can’t just now`;
  if (by !== null) return `${by} ${how === 'ride' ? 'rides' : 'has'} ${name} just now`;
  const long = lengthOf(species, size);
  if (how === 'ride' && weightCounts(settings) && length > RIDE.fits * long) return `You’re too big to ride ${name}`;
  return far > (how === 'ride' ? RIDE.beside + long / 2 : RIDE.steer.from) ? `Get closer to ${name}` : '';
}
