/**
 * THE NUMBERS THEY THINK WITH. How one moves, strikes and gets clear is `mind` and `attacks` in `data/hunters.json`. How it lives is `data/habits.json` (`wildlife/habits.ts`): whom it begins with, how far it notices and follows, when it has
 * had enough. That is there for every kind, by the workbook's id, and here it is put together with the other for those that have a mind. How many of them there are and where is `wildlife/`'s as well. In the data every number has a plain line
 * beside it that says what it does: `[26, "cm. So far off she sees .."]`. Here they are taken without it (`told.ts`).
 *
 * HOW MUCH A BLOW HURTS is `times` as much as the bite this very animal has (`data/creatures.json`, with its own points), and only the host reckons with it: `pointsOf`. An ant snaps every 0.6 s and can hardly be kept from it. What one of these does
 * comes every few seconds, is announced and can be got out of the way of, so it hurts many times as much.
 *
 * Lengths and speeds are those of one of the mean size of its species. A bigger one reaches farther and goes faster by as much. How far it sees, how far it goes from its own place and how long anything takes is the same for all of them.
 *
 * Pure. The server runs this file.
 */
import { ABILITIES } from '../../abilities/table';
import type { Living } from '../../ants/kinds';
import hunters from '../../data/hunters.json';
import { statOf } from '../../life/stats';
import { plain } from '../../told';
import { habitsFor, type Habits } from '../../wildlife/habits';
import { HUNTERS } from '../acts';
import type { Act, HunterKey } from '../contract';
import type { HunterStats } from './contract';

/** `bite`: a spider's, once she has come down on somebody or has got hold of her. The beetle's `clamp` and then `toss` whoever its jaws meet, and `shove` whoever its side does. `shake`: off with whoever is on it. `silk`: thrown round somebody by one who lives in a web. */
export type AttackId = 'bite' | 'clamp' | 'toss' | 'shove' | 'shake' | 'silk';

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
  /** Only of silk: so many threads' worth of it are round somebody after that (`Snare.winds`). */
  readonly winds?: number;
}

type Span = readonly [number, number];

/** What all of them go by. */
export interface MindNumbers {
  readonly thick: number;
  readonly climbs: number;
  readonly reach: number;
  readonly sees: number;
  readonly aside: number;
  readonly still: number;
  readonly dark: number;
  readonly feels: number;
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

/** And those who hunt other animals (`HunterMind.ts`). */
export interface HunterNumbers extends MindNumbers {
  readonly crowd: number;
  readonly rounds: number;
  readonly hurt: number;
  readonly patience: number;
  readonly tries: number;
  readonly bored: number;
  readonly hurries: number;
  readonly backs: number;
  readonly circles: number;
  readonly keeps: number;
  readonly ready: Span;
}

export interface SpiderNumbers extends HunterNumbers {
  readonly sneaks: number;
  readonly creeps: number;
  readonly runs: number;
  readonly freezes: number;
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
  readonly flight: number;
  readonly pauses: number;
  readonly back: number;
  readonly wary: number;
}

/** And those who strike along the ground: they run somebody down or walk up to her, or lie in wait until somebody is in reach (`RunnerMind.ts`, `AmbushMind.ts`). `sneaks` and `creeps` left out: it never creeps. */
export interface RunnerNumbers extends HunterNumbers {
  readonly sneaks?: number;
  readonly creeps?: number;
  readonly strikes: number;
  readonly tires: number;
  readonly rushes: number;
  readonly starts: number;
  readonly bends: number;
  readonly jaws: number;
  readonly grasp: number;
  readonly bites: number;
  readonly misses: Span;
  readonly after: Span;
  readonly flees: number;
  readonly flight: number;
  readonly clear: number;
  readonly pauses: number;
  readonly back: number;
  readonly wary: number;
}

/** What whoever hunts with a web does with her body for each of these: they all go about the same things, each in her own way. */
export interface WebWays {
  /** She keeps still in her web, and she goes along its threads. */
  readonly rests: Act;
  readonly goes: Act;
  /** She has felt somebody and is about to set out. Null: nothing shows that. */
  readonly stirs: Act | null;
  /** The sign before her silk (null: it shows by itself, and long enough), what brings it to somebody, and whether she turns her ball to her for that and not her face. */
  readonly silk: { readonly sign: Act | null; readonly does: Act; readonly away: boolean };
  /** She winds more and more of it round somebody, and so she mends a thread. The same as `silk.does`: she does that once more. */
  readonly winds: Act;
  /** She is at work on a thread, if that is another: it has no end by itself. */
  readonly mends?: Act;
  /** The sign before her bite, how she comes near enough for it (null: she is), and the bite. */
  readonly bite: { readonly sign: Act; readonly nears: Act | null; readonly does: Act };
  /** Somebody frightens her: she throws herself about on her feet, so wildly that nobody can tell any more where she is. Left out: she never does. */
  readonly scares?: Act;
  /** And where she gets away to when that is no good: into her tent, or to where she sits (`den`, and that is meant when it is left out), or `down` on a thread of her own, and what she looks like there. */
  readonly flees?: 'den' | 'down';
  readonly dangles?: Act;
}

/** And those who hunt with a web (`WebMind.ts`). */
export interface WebNumbers extends HunterNumbers {
  readonly ways: WebWays;
  readonly listens: number;
  readonly rouses: number;
  readonly fades: number;
  readonly sated: number;
  readonly famished: number;
  readonly byDay: number;
  readonly sets: Span;
  readonly comes: number;
  readonly strolls: number;
  readonly quiet: number;
  readonly plucks: number;
  readonly flings: number;
  readonly keeps: number;
  readonly silks: number;
  readonly casts: number;
  readonly spans: number;
  readonly wraps: number;
  readonly spins: number;
  readonly strikes: number;
  readonly jaws: number;
  readonly grasp: number;
  readonly bites: number;
  readonly after: Span;
  readonly draws: number;
  readonly misses: Span;
  readonly lower: number;
  readonly works: Span;
  readonly breaks: Span;
  readonly pauses: number;
  readonly back: number;
  readonly wary: number;
  /** Of those who throw themselves about when they are frightened (`WebWays.scares`): how near somebody big may come, cm, for how long they are at it, s, what each time takes, points of stamina, and how near one has to be to be knocked away by it, cm. */
  readonly shuns?: number;
  readonly blurs?: Span;
  readonly wilds?: number;
  readonly knocks?: number;
  /** And of those who let themselves down on a thread: how far, cm, and how fast, cm/s. */
  readonly drops?: number;
  readonly falls?: number;
  /** What she has put by she fetches when she is hungry, and eats it where she sits. */
  readonly fetches?: boolean;
}

/** And the grass spider at her funnel (`FunnelMind.ts`). What she feels through her sheet she makes of as those do who hunt with a web. */
export interface FunnelNumbers extends HunterNumbers {
  readonly listens: number;
  readonly rouses: number;
  readonly fades: number;
  readonly sated: number;
  readonly famished: number;
  readonly byDay: number;
  readonly sets: Span;
  readonly plucks: number;
  readonly lurks: number;
  readonly comes: number;
  readonly strolls: number;
  readonly rushes: number;
  readonly starts: number;
  readonly bends: number;
  readonly strikes: number;
  readonly jaws: number;
  readonly grasp: number;
  readonly bites: number;
  readonly drags: number;
  readonly hauls: number;
  readonly pulls: number;
  readonly after: Span;
  readonly draws: number;
  readonly misses: Span;
  readonly cowers: number;
  readonly flees: number;
  readonly clear: number;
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

export type Attacks = Readonly<Partial<Record<AttackId, Attack>>>;

/** All that a mind is made of: how its kind lives, how it moves, how long its body takes over each act, s, and what its blows do. */
export interface Make<N extends MindNumbers = MindNumbers> {
  readonly habits: Habits;
  readonly mind: N;
  readonly acts: Readonly<Partial<Record<Act, number>>>;
  readonly attacks: Attacks;
}

/** What a mind goes by of how its kind lives, in the words it has for that. */
const lives = ({ notices, territory: { roams }, follows: { leash }, begins: { parts } }: Habits) => ({ parts, ...notices, roams, leash });
/** And one that hunts besides. */
export const hunts = ({ follows: { patience }, defends: { crowd, rounds, hurt } }: Habits) => ({ patience, crowd: crowd ?? Infinity, rounds, hurt });

/** Puts it together. `mind`, `attacks`: as they are in the data, every number with its line. */
export function makeOf<N extends MindNumbers>(habits: Habits, { mind, attacks }: { readonly mind: unknown; readonly attacks: unknown }, acts: Make['acts'], more: (habits: Habits) => object): Make<N> {
  return Object.freeze({ habits, mind: Object.freeze({ ...(plain(mind) as object), ...lives(habits), ...more(habits) }) as unknown as N, acts, attacks: plain(attacks) as Attacks });
}

function numbersOf<N extends MindNumbers>(species: HunterKey, more: (habits: Habits) => object): Make<N> {
  const habits = habitsFor(species);
  if (habits === null) throw new Error(`data/habits.json has no row for a ${species}`);
  return makeOf<N>(habits, hunters[species], HUNTERS[species].acts, more);
}

export const SPIDER = numbersOf<SpiderNumbers>('jumping-spider', hunts);
export const BEETLE = numbersOf<BeetleNumbers>('stag-beetle', ({ follows: { patience } }) => ({ angry: patience }));
export const WOLF = numbersOf<RunnerNumbers>('wolf-spider', hunts), CANE = numbersOf<RunnerNumbers>('cane-spider', hunts), MIMIC = numbersOf<RunnerNumbers>('ant-mimic', hunts);
export const WIDOW = numbersOf<WebNumbers>('black-widow', hunts), ORB = numbersOf<WebNumbers>('orb-weaver', hunts), CELLAR = numbersOf<WebNumbers>('cellar-spider', hunts);
export const GRASS = numbersOf<FunnelNumbers>('grass-spider', hunts);
export const MINDS = Object.freeze({ 'jumping-spider': SPIDER, 'stag-beetle': BEETLE, 'wolf-spider': WOLF, 'cane-spider': CANE, 'ant-mimic': MIMIC, 'black-widow': WIDOW, 'orb-weaver': ORB, 'cellar-spider': CELLAR, 'grass-spider': GRASS }) satisfies Readonly<Record<HunterKey, Make>>;

/** What one of these attacks does and costs. `whose`: for whoever has to be told that there is none like that. */
export function attackIn(attacks: Attacks, attack: AttackId, whose: string): Attack {
  const row = attacks[attack];
  if (row === undefined) throw new Error(`a ${whose} has no ${attack}`);
  return row;
}
export const attackOf = (species: HunterKey, attack: AttackId): Attack => attackIn(MINDS[species].attacks, attack, species);

/** What a blow comes to, points, from one with this bite. FOR THE HOST: a mind only says that it has landed. */
export const pointsOf = (species: HunterKey, attack: AttackId, bite: number): number => attackOf(species, attack).times * bite;

/** What such a blow takes off another animal that is struck by it: as a bite at its middle does. FOR THE HOST as well. */
export const struckBy = (species: HunterKey, points: number): number => points * HUNTERS[species].zones.middle;

/** What a grown Worker's bite does, points: what she counts for goes by it. */
const WORKER = ABILITIES.bite.damage ?? 1;

/** What the hardest of these is against that, from one with this bite. */
export const hardestOf = (attacks: Attacks, bite: number): number => Math.max(...Object.values(attacks).map(({ times }) => times)) * (bite / WORKER);
export const dangerOf = (species: HunterKey, bite: number): number => hardestOf(MINDS[species].attacks, bite);

/** What somebody counts for in a fight, a grown Worker of no species with no points being 1: how long she lasts times how hard she bites, and the root of that. */
export const countsFor = (who: Living): number => Math.sqrt((statOf(who, 'health') / statOf('worker', 'health')) * statOf(who, 'bite'));

/** The same for one of them. */
export const strengthOf = ({ health, bite }: Pick<HunterStats, 'health' | 'bite'>): number => Math.sqrt((health / statOf('worker', 'health')) * (bite / WORKER));
