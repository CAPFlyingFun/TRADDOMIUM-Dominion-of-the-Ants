/**
 * THE NUMBERS THEY THINK WITH (`mind`, `attacks` and `lives` in `data/hunters.json`). In the data every one of them has a plain line beside it that says what it does: `[26, "cm. So far off she sees .."]`. Here they are taken without it.
 *
 * HOW MUCH A BLOW HURTS is `times` as much as the bite this very animal has (`data/creatures.json`, with its own points), and only the host reckons with it: `pointsOf`. An ant snaps every 0.6 s and can hardly be kept from it. What one of these does
 * comes every few seconds, is announced and can be got out of the way of, so it hurts many times as much.
 *
 * Lengths and speeds are those of one of the mean size of its species. A bigger one reaches farther and goes faster by as much. How far it sees, how far it goes from its own place and how long anything takes is the same for all of them.
 *
 * Pure. The server runs this file.
 */
import type { HabitatKind } from '../../../engine/world/habitat';
import { ABILITIES } from '../../abilities/table';
import type { Living } from '../../ants/kinds';
import hunters from '../../data/hunters.json';
import { statOf } from '../../life/stats';
import type { HunterKey } from '../contract';
import type { HunterStats } from './contract';

/** `bite`: the spider's, once she has come down on somebody. The beetle's `clamp` and then `toss` whoever its jaws meet, and `shove` whoever its side does. `shake`: off with whoever is on it. */
export type AttackId = 'bite' | 'clamp' | 'toss' | 'shove' | 'shake';

/** Signs that pass. `venom` and `bleeding`: points a second. `slowed`: a share of her speed that is gone. `winded`: a share of all her breath, at once. `wingHurt`: she can't take off. */
export type EffectId = 'venom' | 'bleeding' | 'slowed' | 'winded' | 'wingHurt';

export interface Effect {
  readonly id: EffectId;
  /** How strong: of `venom` and `bleeding` so many times its bite in a second, of `slowed` and `winded` a share, 0..1. Of `wingHurt` it says nothing. */
  readonly strong: number;
  /** Seconds. 0: it happens once. */
  readonly lasts: number;
}

export interface Attack {
  /** So many times its bite. */
  readonly times: number;
  /** Points of its own stamina. */
  readonly costs: number;
  /** She is thrown so fast aside and up, cm/s. Both 0: she isn't. */
  readonly flung: readonly [aside: number, up: number];
  readonly effects: readonly Effect[];
}

type Span = readonly [number, number];

/** What both go by. */
export interface MindNumbers {
  readonly thick: number;
  readonly climbs: number;
  readonly reach: number;
  readonly sees: number;
  readonly aside: number;
  readonly still: number;
  readonly dark: number;
  readonly feels: number;
  readonly aggression: number;
  readonly parts: number;
  readonly lingers: number;
  readonly roams: number;
  readonly leash: number;
  readonly stays: Span;
  readonly walks: number;
  readonly turns: number;
  readonly steadies: number;
  readonly fixes: number;
  readonly hangs: Span;
  readonly thrown: number;
  readonly flinches: number;
  readonly winces: number;
  readonly recovers: number;
  readonly going: number;
  readonly rested: number;
}

export interface SpiderNumbers extends MindNumbers {
  readonly hunts: number;
  readonly dares: number;
  readonly company: number;
  readonly crowd: number;
  readonly rounds: number;
  readonly beside: number;
  readonly patience: number;
  readonly tries: number;
  readonly bored: number;
  readonly fed: number;
  readonly hurries: number;
  readonly sneaks: number;
  readonly creeps: number;
  readonly runs: number;
  readonly freezes: number;
  readonly circles: number;
  readonly backs: number;
  readonly keeps: number;
  readonly ready: Span;
  readonly waits: number;
  readonly leaps: Span;
  readonly rises: number;
  readonly lane: number;
  readonly grasp: number;
  readonly seizes: number;
  readonly bites: number;
  readonly misses: Span;
  readonly springs: Span;
  readonly spring: number;
  readonly again: number;
  readonly hurt: number;
  readonly flight: number;
  readonly pauses: number;
  readonly back: number;
  readonly wary: number;
}

export interface BeetleNumbers extends MindNumbers {
  readonly minds: number;
  readonly front: number;
  readonly warns: number;
  readonly angry: number;
  readonly charges: number;
  readonly starts: number;
  readonly far: number;
  readonly jaws: number;
  readonly side: number;
  readonly squeezes: number;
  readonly flings: number;
  readonly misses: Span;
  readonly after: number;
  readonly crowded: number;
  readonly alone: number;
  readonly sweeps: number;
  readonly calms: number;
}

/** How many of them there are, and where (`lairs.ts`). */
export interface LivesNumbers {
  /** What it is capable of, the workbook's danger tier: 0 harmless, 1 defends itself, 2 hunts small insects, 3 hunts grown ants. Never whether it does: that is `aggression`. */
  readonly danger: number;
  /** So many to a hectare of each kind of land, `times` so many everywhere, and so many times as many again in these regions, by their id: 1 where none is named. */
  readonly perHectare: Readonly<Partial<Record<HabitatKind, number>>>;
  readonly times: number;
  readonly regions: Readonly<Partial<Record<string, number>>>;
  /** So many times as many in an easy, a middling and a hard region (`difficulty`, 1 to 3). */
  readonly byDifficulty: readonly number[];
  /** m from the middle of the nearest nest. */
  readonly fromNest: number;
  /** Degrees: on steeper land none lives. */
  readonly steepest: number;
}

interface Numbers<K extends HunterKey> {
  readonly mind: K extends 'jumping-spider' ? SpiderNumbers : BeetleNumbers;
  readonly attacks: Readonly<Partial<Record<AttackId, Attack>>>;
  readonly lives: LivesNumbers;
}

/** Without what is said of them: `[26, "cm. So far .."]` is 26, and `says` is left out. */
const plain = (raw: unknown): unknown => {
  if (Array.isArray(raw)) return raw.length === 2 && typeof raw[1] === 'string' ? plain(raw[0]) : Object.freeze(raw.map(plain));
  if (typeof raw !== 'object' || raw === null) return raw;
  return Object.freeze(Object.fromEntries(Object.entries(raw).filter(([key]) => key !== 'says').map(([key, value]) => [key, plain(value)])));
};

const numbersOf = <K extends HunterKey>(species: K): Numbers<K> => {
  const { mind, attacks, lives } = hunters[species];
  return Object.freeze({ mind: plain(mind), attacks: plain(attacks), lives: plain(lives) }) as Numbers<K>;
};

export const SPIDER = numbersOf('jumping-spider');
export const BEETLE = numbersOf('stag-beetle');
export const MINDS: Readonly<{ [K in HunterKey]: Numbers<K> }> = Object.freeze({ 'jumping-spider': SPIDER, 'stag-beetle': BEETLE });

/** What one of these attacks of this species does and costs. */
export function attackOf(species: HunterKey, attack: AttackId): Attack {
  const row = MINDS[species].attacks[attack];
  if (row === undefined) throw new Error(`a ${species} has no ${attack}`);
  return row;
}

/** What a blow comes to, points, from one with this bite. FOR THE HOST: a mind only says that it has landed. */
export const pointsOf = (species: HunterKey, attack: AttackId, bite: number): number => attackOf(species, attack).times * bite;

/** What a grown Worker's bite does, points: what she counts for goes by it. */
const WORKER = ABILITIES.bite.damage ?? 1;

/** What the hardest it does is against that. */
export const dangerOf = (species: HunterKey, bite: number): number =>
  Math.max(...Object.values(MINDS[species].attacks as Readonly<Record<string, Attack>>).map(({ times }) => times)) * (bite / WORKER);

/** What somebody counts for in a fight, a grown Worker of no species with no points being 1: how long she lasts times how hard she bites, and the root of that. */
export const countsFor = (who: Living): number => Math.sqrt((statOf(who, 'health') / statOf('worker', 'health')) * statOf(who, 'bite'));

/** The same for one of them. */
export const strengthOf = ({ health, bite }: Pick<HunterStats, 'health' | 'bite'>): number => Math.sqrt((health / statOf('worker', 'health')) * (bite / WORKER));
