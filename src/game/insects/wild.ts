/**
 * WHICH WILD INSECTS LIVE ROUND HER, and how they are set for this game. What they are, how they think and how they move is
 * the engine's (`engine/creatures`): sizes and paces are measured ones, and nothing of that is touched here. What is changed,
 * in `data/insects.json`, is what a player on a phone sees of them:
 *
 *   times     how many times as many there are as on real land, or an ant would walk an hour to meet a fly
 *   most      no more of a kind than this move at once, the nearest ones
 *   reachM .. how near they have to be to exist, to think, and to move in every frame, m
 *
 * and the world's settings have a say in how many: `times` and `most` go up and down with them (`wildOf`), all of them together and each kind by itself.
 * Who is there at 1 is there at 2 as well: more are only more seats in each square, and nobody becomes somebody else (`wild/`), though in a fuller square each may live in another corner of it.
 *
 * For the worm there is besides how often it comes up by day, that it crawls about up there instead of lying still (`crawlsOut`), in wide
 * bends, and that a footstep as light as hers doesn't send it down: only a touch of its head does. A fly sits longer than a real one, or she would never get to it, and doesn't mind an ant until she is right
 * beside it (`contactMm`) or comes on fast (`disturbanceOf`). GAME TUNING, all of it.
 *
 * WHERE THEY ARE follows from the world's seed (`engine/creatures/population.ts`), so it is the same on every phone and
 * nobody has to be told. What they do after that is up to them, and not the same on two phones yet: in a room with others
 * they are left out until the host passes their moves on.
 *
 * Pure.
 */
import tuning from '../data/insects.json';
import { CREATURE_SPECIES, type CreatureSpecies, type WildCreatureId } from '../../engine/creatures/species';
import type { Disturbance } from '../../engine/creatures/world';
import { world, type WorldPoint } from '../../engine/world/coords';
import { isPrey } from '../fight/prey';
import { insectName } from '../life/names';
import type { WorldSettings } from '../settings';

export const WILD_IDS: readonly WildCreatureId[] = Object.freeze(['aphid', 'earthworm', 'housefly']);

interface Tuning {
  readonly times: number;
  readonly clump: number;
  readonly most: number;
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
}

type Span = readonly [number, number];

/** `many`: how many times as many as in the table, by the world's settings. */
function tuned(species: CreatureSpecies, t: Tuning, many: number): CreatureSpecies {
  const { population: p, senses, burrow, flight, needs, pace } = species, { crawlsOut } = t, span = (own: readonly number[] | undefined, was: Span): Span => (own === undefined ? was : (own as unknown as Span));
  return Object.freeze({
    ...species,
    population: Object.freeze({
      ...p, clump: t.clump, reachM: t.reachM, nearM: t.nearM, fullM: t.fullM,
      perHectare: Object.freeze(Object.fromEntries(Object.entries(p.perHectare).map(([kind, n]) => [kind, (n as number) * t.times * many]))),
      // However few there are to be, the nearest one stirs: rounded down there would be none at all.
      caps: Object.freeze(Object.fromEntries(Object.keys(p.caps).map((rung) => [rung, many > 0 ? Math.max(1, Math.round(t.most * many)) : 0]))) as typeof p.caps,
    }),
    senses: Object.freeze({ ...senses, alarmMm: t.alarmMm ?? senses.alarmMm, contactMm: t.contactMm ?? senses.contactMm }),
    needs: Object.freeze({ ...needs, restS: span(t.restS, needs.restS) }),
    flight: flight === null ? null : Object.freeze({ ...flight, perchS: span(t.perchS, flight.perchS) }),
    pace: Object.freeze({ ...pace, turnRadS: t.turnRadS ?? pace.turnRadS }),
    burrow: burrow === null ? null : Object.freeze({
      ...burrow, digDiscount: t.digDiscount ?? burrow.digDiscount,
      ...(crawlsOut === undefined ? {} : { crawlsOut: Object.freeze({ legMm: span(crawlsOut.legMm, [0, 0]), turn: crawlsOut.turn, pauseS: span(crawlsOut.pauseS, [0, 0]) }) }),
      surfaceS: span(t.surfaceS, burrow.surfaceS), betweenSurfacingsS: span(t.betweenSurfacingsS, burrow.betweenSurfacingsS),
    }),
  });
}

export type Wild = Readonly<Record<WildCreatureId, CreatureSpecies>>;
const wildBy = (many: (id: WildCreatureId) => number): Wild => Object.freeze(Object.fromEntries(WILD_IDS.map((id) => [id, tuned(CREATURE_SPECIES[id], tuning[id], many(id))])) as unknown as Record<WildCreatureId, CreatureSpecies>);

/** The three as they live in this game. */
export const WILD = wildBy(() => 1);

/** What of the world's settings says how many there are. */
export type HowMany = Pick<WorldSettings, 'wildMany' | 'wildAphids' | 'wildWorms' | 'wildFlies'>;
const OF: Readonly<Record<WildCreatureId, keyof HowMany>> = { aphid: 'wildAphids', earthworm: 'wildWorms', housefly: 'wildFlies' };

/** How many times as many of a kind as usual this world has. */
export const manyOf = (id: WildCreatureId, settings: HowMany): number => settings.wildMany * settings[OF[id]];

/** And the three as they live in this world. */
export const wildOf = (settings: HowMany): Wild => wildBy((id) => manyOf(id, settings));

/** Is there anything to hunt in a world that is set like this? Its quests go by it, the host and her phone alike (`quest/rounds.ts`). */
export const hasPrey = (settings: HowMany): boolean => WILD_IDS.some((id) => isPrey(id) && manyOf(id, settings) > 0);

/** The name of an insect (`life/names.ts`), from its number among the engine's: `earthworm:12,-7:3` is `i:earthworm:12.-7.3`. Null: that is none. */
export function nameOf(id: string): string | null {
  const parts = /^([a-z-]+):(-?\d+),(-?\d+):(\d+)$/.exec(id);
  return parts === null ? null : insectName(parts[1], Number(parts[2]), Number(parts[3]), Number(parts[4]));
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
}

/** At this speed somebody seems twice as big to a fly as she is, cm/s: what comes on fast is what it flees. */
const LOOMS = 15;

/** What an ant is to an insect. */
export const disturbanceOf = ({ at, height, length, speed }: Passer): Disturbance =>
  ({ at, height: height + length * 0.25, radius: (length / 2) * (1 + speed / LOOMS), source: 'creature' });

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
