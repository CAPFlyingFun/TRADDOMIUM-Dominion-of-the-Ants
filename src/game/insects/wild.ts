/**
 * WHICH WILD INSECTS LIVE ROUND HER, and how they are set for this game. What they are, how they think and how they move is
 * the engine's (`engine/creatures`): sizes and paces are measured ones, and nothing of that is touched here. What is changed,
 * in `data/insects.json`, is what a player on a phone sees of them:
 *
 *   laid      how many times as many as in the engine's table there were when they were all laid out (v3.0.41). It STANDS FOR GOOD: how they gather in a square goes by it, and everybody would live somewhere else with another number.
 *             How many there really are is `wildlife/`'s to say (`times` in `data/wildlife-ours.json`), and so is how many of a kind move at once, the nearest ones (`most`)
 *   reachM .. how near they have to be to exist, to think, and to move in every frame, m
 *
 * HOW MANY live in a square is asked of `wildlife/Wildlife.ts`: by the land, the region and the world's settings. More are only more seats behind the others, and fewer leave out the last, so whoever is there at all is the same one on the
 * same spot, whatever is made of the numbers (`engine/creatures/population.ts`, "more or fewer than the table says").
 *
 * For the worm there is besides how often it comes up by day, that it crawls about up there instead of lying still (`crawlsOut`), in wide
 * bends, and that a footstep as light as hers doesn't send it down: only a touch of its head does. A fly sits longer than a real one, or she would never get to it, and doesn't mind an ant until she is right
 * beside it (`contactMm`) or comes on fast (`disturbanceOf`). GAME TUNING, all of it.
 *
 * WHAT THEY EAT and how far off they find it is `finds`, and who goes where is `Meals.ts`.
 *
 * WHERE THEY ARE follows from the world's seed (`engine/creatures/population.ts`), so it is the same on every phone and
 * nobody has to be told. What they do after that is up to them: in a room with others one phone thinks for each, and all
 * others have it where that one does (`SharedSmall.ts`, `SharedWorms.ts`).
 *
 * WHAT THEY ARE AT AS THEY WAKE UP, when somebody comes near, is what they were at while nobody looked (`wildlife/clock.ts`, `beginningOf`), on the spot where they sit.
 *
 * Pure.
 */
import tuning from '../data/insects.json';
import { CREATURE_SPECIES, MM_PER_UNIT, type CreatureSpecies, type WildCreatureId } from '../../engine/creatures/species';
import type { Beginning, CreatureState } from '../../engine/creatures/state';
import type { Disturbance } from '../../engine/creatures/world';
import { world, type WorldPoint } from '../../engine/world/coords';
import { isPrey } from '../fight/prey';
import { insectName } from '../life/names';
import type { Vec3 } from '../vec';
import type { Told } from '../wildlife/clock';
import { habitsFor, type FoodWord } from '../wildlife/habits';
import { kindFor, manyOf as manyOfKind, mostOf, type HowMany } from '../wildlife/kinds';

export type { HowMany } from '../wildlife/kinds';

export const WILD_IDS: readonly WildCreatureId[] = Object.freeze(['aphid', 'earthworm', 'housefly']);

interface Tuning {
  readonly laid: number;
  readonly clump: number;
  readonly reachM: number;
  readonly nearM: number;
  readonly fullM: number;
  readonly alarmMm?: number;
  readonly contactMm?: number;
  readonly perchS?: readonly number[];
  readonly restS?: readonly number[];
  readonly turnRadS?: number;
  readonly digDiscount?: number;
  readonly surfaceS?: readonly number[];
  readonly betweenSurfacingsS?: readonly number[];
  readonly crawlsOut?: { readonly legMm: readonly number[]; readonly turn: number; readonly pauseS: readonly number[] };
  readonly finds?: Finds;
}

/** What each of them looks for when it is hungry, and from how far off it finds that, cm. */
export type Finds = Readonly<Partial<Record<FoodWord, number>>>;
export const FINDS = Object.freeze(Object.fromEntries(WILD_IDS.map((id) => [id, (tuning[id] as Tuning).finds ?? {}]))) as Readonly<Record<WildCreatureId, Finds>>;

type Span = readonly [number, number];

/** `most`: no more of it than so many move at once. */
function tuned(species: CreatureSpecies, t: Tuning, most: number): CreatureSpecies {
  const { population: p, senses, burrow, flight, needs, pace } = species, { crawlsOut, finds = {} } = t, span = (own: readonly number[] | undefined, was: Span): Span => (own === undefined ? was : (own as unknown as Span));
  // The engine calls what there is to eat by the same words.
  const eats = Object.keys(finds) as FoodWord[], sightMm = Math.max(senses.sightMm, ...Object.values(finds).map((cm) => cm * MM_PER_UNIT));
  return Object.freeze({
    ...species,
    population: Object.freeze({
      ...p, clump: t.clump, reachM: t.reachM, nearM: t.nearM, fullM: t.fullM,
      perHectare: Object.freeze(Object.fromEntries(Object.entries(p.perHectare).map(([kind, n]) => [kind, (n as number) * t.laid]))),
      caps: Object.freeze(Object.fromEntries(Object.keys(p.caps).map((rung) => [rung, most]))) as typeof p.caps,
    }),
    senses: Object.freeze({ ...senses, sightMm, alarmMm: t.alarmMm ?? senses.alarmMm, contactMm: t.contactMm ?? senses.contactMm }),
    needs: Object.freeze({ ...needs, restS: span(t.restS, needs.restS), ...(eats.length === 0 ? {} : { eats }) }),
    flight: flight === null ? null : Object.freeze({ ...flight, perchS: span(t.perchS, flight.perchS), ...(eats.length === 0 ? {} : { drawnTo: eats }) }),
    pace: Object.freeze({ ...pace, turnRadS: t.turnRadS ?? pace.turnRadS }),
    burrow: burrow === null ? null : Object.freeze({
      ...burrow, digDiscount: t.digDiscount ?? burrow.digDiscount,
      ...(crawlsOut === undefined ? {} : { crawlsOut: Object.freeze({ legMm: span(crawlsOut.legMm, [0, 0]), turn: crawlsOut.turn, pauseS: span(crawlsOut.pauseS, [0, 0]) }) }),
      surfaceS: span(t.surfaceS, burrow.surfaceS), betweenSurfacingsS: span(t.betweenSurfacingsS, burrow.betweenSurfacingsS),
    }),
  });
}

export type Wild = Readonly<Record<WildCreatureId, CreatureSpecies>>;
const wildBy = (most: (id: WildCreatureId) => number): Wild => Object.freeze(Object.fromEntries(WILD_IDS.map((id) => [id, tuned(CREATURE_SPECIES[id], tuning[id], most(id))])) as unknown as Record<WildCreatureId, CreatureSpecies>);

/** The three as they live in this game. */
export const WILD = wildBy((id) => kindFor(id).most);

/** How many times as many of a kind as usual this world has. */
export const manyOf = (id: WildCreatureId, settings: HowMany): number => manyOfKind(kindFor(id), settings);

/** And the three as they live in this world: with more of them there are more that move at once as well. */
export const wildOf = (settings: HowMany): Wild => wildBy((id) => mostOf(kindFor(id), settings));

/** Is there anything to hunt in a world that is set like this? Its quests go by it, the host and her phone alike (`quest/rounds.ts`). */
export const hasPrey = (settings: HowMany): boolean => WILD_IDS.some((id) => isPrey(id) && manyOf(id, settings) > 0);

/** The name of an insect (`life/names.ts`), from its number among the engine's: `earthworm:12,-7:3` is `i:earthworm:12.-7.3`. Null: that is none. */
export function nameOf(id: string): string | null {
  const parts = /^([a-z-]+):(-?\d+),(-?\d+):(\d+)$/.exec(id);
  return parts === null ? null : insectName(parts[1], Number(parts[2]), Number(parts[3]), Number(parts[4]));
}

/** s: one that has been asleep for no longer than this goes on with what it was at. Whoever walks to and fro finds it as it was. */
export const NAPS = 60;

/**
 * What one of them begins with, by what the clockwork says it was at. Null: it goes on from where it was left. How much longer it stays at that is by its own phase, so that they don't all get up together. How hungry it is `Meals.ts` keeps, by the
 * same measure as the clockwork, and here is only whether it is. A worm is in the soil whatever it is at, and comes up as soon as it always has: whoever is out for one finds it by day as well.
 */
export function beginningOf({ doing, hunger }: Pick<Told, 'doing' | 'hunger'>, { species: id, phase }: Pick<CreatureState, 'species' | 'phase'>, sleptS: number): Beginning | null {
  const { needs, flight, burrow } = WILD[id as WildCreatureId];
  if (sleptS < NAPS || burrow !== null) return null;
  const isHungry = doing === 'eats' || hunger >= (habitsFor(id as WildCreatureId)?.hunger.seeks ?? 1), tired = { hunger: isHungry ? 1 : 0, fatigue: doing === 'rests' ? needs.restAt : phase * needs.restAt };
  if (doing === 'rests') return { behaviour: 'rest', untilS: phase * needs.restS[1], ...tired };
  if (doing === 'eats') return { behaviour: 'feed', untilS: phase * needs.feedS[1], ...tired };
  return { behaviour: 'idle', untilS: phase * (flight?.perchS[1] ?? 1), ...tired };
}

/** What an insect does while it sits, or stands. */
export const SITTING: ReadonlySet<string> = new Set(['idle', 'feed', 'rest', 'wander']);

/** Somebody they may take notice of. */
export interface Passer {
  readonly at: WorldPoint;
  readonly height: number;
  /** cm, and cm/s. */
  readonly length: number;
  readonly speed: number;
  /** She goes with her whom all of this is about, or belongs to her. That one is always the first of them, and needs no saying. */
  readonly isHers?: boolean;
}

/** At this speed somebody seems twice as big to a fly as she is, cm/s: what comes on fast is what it flees. */
const LOOMS = 15;

/** So big somebody seems to an insect, cm from her middle: bigger the faster she comes. */
export const seemsTo = ({ length, speed }: Pick<Passer, 'length' | 'speed'>): number => (length / 2) * (1 + speed / LOOMS);

/** What an ant is to an insect. */
export const disturbanceOf = (who: Passer): Disturbance => ({ at: who.at, height: who.height + who.length * 0.25, radius: seemsTo(who), source: 'creature' });

/** A dead one that an animal has in its jaws: where its feet would stand, and which way is up for it. It is drawn there, and that is all: nobody meets it any more. */
export interface InJaws {
  readonly id: string;
  readonly species: WildCreatureId;
  readonly lengthMm: number;
  readonly at: WorldPoint;
  readonly height: number;
  readonly heading: number;
  readonly up: Vec3;
}

/** Where nothing wild goes: the mound of a nest, with tunnels under it. */
export interface Ground {
  readonly at: WorldPoint;
  readonly radius: number;
}

export const onNest = ({ at, radius }: Ground, p: WorldPoint, margin = 0): boolean => Math.hypot(p.wx - at.wx, p.wz - at.wz) < radius + margin;

/** Away from the nest, for one that was on its way there. */
export function awayFromNest({ at, radius }: Ground, p: WorldPoint, distance = 20): WorldPoint {
  const dx = p.wx - at.wx, dz = p.wz - at.wz, far = Math.hypot(dx, dz), k = far < 1e-6 ? 0 : 1 / far, out = Math.max(radius, far) + distance;
  return world(at.wx + (far < 1e-6 ? out : dx * k * out), at.wz + dz * k * out);
}
