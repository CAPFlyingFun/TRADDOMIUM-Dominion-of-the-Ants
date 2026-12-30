/**
 * HER NUMBERS, all of them, by what she is and how grown: how much health she has, how much her stomach holds, how hard she bites, what she lifts, and how quickly
 * she mends, tires and gets her breath back.
 *
 * THE SIX STATS ARE WORKED OUT HERE AND NOWHERE ELSE (`statOf`), and each of the three things that make them counts once:
 *
 *   what she has = her caste's at her stage × her species' modifier × what her points have made of it
 *
 *   caste     `data/stats.json` (health, food, water), `data/ants.json` with `strength` in `data/growth.json` (what she lifts) and `jaws` in `data/fight.json` (her bite)
 *   species   `data/species.json`, by `timesOf`. One that is strong is so with both, what she lifts and what she bears. Of food and water a species only says how fast they are used up (`needs.ts`), not how much she has room for
 *   points    `data/growth.json`, by `trained`. Each further one is worth a little less
 *
 * Whoever needs one asks here: the bars, her jaws and her grip (`fight/prey.ts`), what she can lift and a team can (`carry/weight.ts`), what tires her (`ants/stamina.ts`),
 * the host's own checks and the page where she spends her points. Her speed is no stat: it takes no points, and is in `ants/kinds.ts`.
 *
 * AFTER PATH OF TITANS (Joshua, 2026-12-25: "similar stats in general"). Each kind has the published numbers of the animal
 * there that lives as she does: the Worker those of Utahraptor, the Soldier of Anodontosaurus, the Flyer of
 * Thalassodromeus. Five values each, for the five stages. Where nothing was published for a stage (what a Worker's food
 * lasts and a rush costs her while she grows) it is on the way between the others. Her health comes in a jump with each
 * stage, as it does there (Joshua, 2026-12-27), and the rest little by little. Flying costs what it cost before (`ants/feel.ts`).
 *
 * Her life itself (`life.ts`) keeps shares of these, so what she has grows with her.
 *
 * Pure. The server runs this file.
 */
import fight from '../data/fight.json';
import growth from '../data/growth.json';
import stats from '../data/stats.json';
import { ANT_KINDS, type Ant, type AntKindId } from '../ants/kinds';
import type { Repose } from '../ants/repose';
import { timesOf } from '../ants/species';
import { between, shareAt, STAGES, stageOf } from './growth';
import type { Life } from './life';
import { grownBy, STAT_IDS, type Curve, type Points, type StatId } from './points';

/**
 * `health` and `stomach`: the most there is, points; a stomach holds as much food as water. `heals` and `recovers`: health
 * and stamina, points a second, on her feet. `lasts`: minutes from full to empty. `rush`: stamina a second, flat out.
 */
type Table = Readonly<Record<'health' | 'heals' | 'stomach' | 'lasts' | 'recovers' | 'rush', readonly number[]>>;

const KINDS = stats.kinds as Readonly<Record<AntKindId, Table>>;

/** All the stamina there is, points: the same for every caste at any age. What differs is how fast it goes and comes back. Her species and her points can give her more. */
export const STAMINA = stats.stamina;
/** Once out of breath she has to get this share of it back before she can rush or take off again. */
export const SECOND_WIND = stats.secondWind / stats.stamina;
/** With nothing left to eat or drink, this share of her health goes each second. */
export const STARVING = stats.starvingPercent / 100;

/** What is true of her kind at this age. */
export const numberOf = (kind: AntKindId, what: keyof Table, grown: number): number => (what === 'health' ? KINDS[kind].health[STAGES.indexOf(stageOf(grown))] : between(KINDS[kind][what], grown));

/** How many times as fast she mends and gets her breath back, lying down or asleep. */
export const quicker = (repose: Repose, what: 'heals' | 'recovers'): number => (repose === 'up' ? 1 : stats[repose][what]);

// ---- The six ------------------------------------------------------------------------

/** Whoever has numbers: a life in the host's book, the body of an ant, somebody who has hold of a thing with others. A bare kind stands for a grown one of it, with nothing of her own. */
export type Who = Ant | Pick<Life, 'caste' | 'speciesId' | 'growth' | 'points'>;

/** All six of somebody: health, stamina, food and water in points, and what she can carry and how hard she bites as multiples of a grown Worker of no species who has spent nothing. */
export type Stats = Readonly<Record<StatId, number>>;

/** How strong a hatchling's jaws are, as a share of what they will be. */
const { young: YOUNG } = fight.jaws;

/** What her caste has of each at her stage. */
const CASTE: Readonly<Record<StatId, (kind: AntKindId, grown: number) => number>> = {
  health: (kind, grown) => numberOf(kind, 'health', grown),
  stamina: () => STAMINA,
  food: (kind, grown) => numberOf(kind, 'stomach', grown),
  water: (kind, grown) => numberOf(kind, 'stomach', grown),
  carry: (kind, grown) => ANT_KINDS[kind].carry * shareAt(grown, 'strength'),
  pack: (kind, grown) => ANT_KINDS[kind].pack * shareAt(grown, 'strength'),
  bite: (kind, grown) => ANT_KINDS[kind].bite * (YOUNG + (1 - YOUNG) * Math.min(1, Math.max(0, grown))),
};

const CURVES = Object.fromEntries(STAT_IDS.map((id) => [id, { kind: 'less', ...growth.points[id] }])) as unknown as Readonly<Record<StatId, Curve>>;

/** What her points in it make of a stat: each is worth less than the one before, and none goes past its `most`. */
export function trained({ points }: { readonly points?: Points }, id: StatId): number {
  const n = points?.[id] ?? 0;
  return n > 0 ? grownBy(n, CURVES[id]) : 1;
}

/** How many times what others of her caste have at her stage: her species' modifier, times her own points. */
export const ownTimes = (her: Who, id: StatId): number => (typeof her === 'string' ? 1 : (id === 'food' || id === 'water' ? 1 : timesOf(her.speciesId, id === 'pack' ? 'carry' : id)) * trained(her, id));

/** What she has of it. THIS IS THE ONE PLACE. */
export const statOf = (her: Who, id: StatId): number =>
  (typeof her === 'string' ? CASTE[id](her, 1) : CASTE[id]('caste' in her ? her.caste : her.kind, her.growth) * ownTimes(her, id));

/** The most she can have of one of her bars, points. */
export const mostOf = (her: Who, bar: 'health' | 'food' | 'water' | 'stamina'): number => statOf(her, bar);

export const statsOf = (her: Who): Stats => ({ health: statOf(her, 'health'), stamina: statOf(her, 'stamina'), food: statOf(her, 'food'), water: statOf(her, 'water'), carry: statOf(her, 'carry'), bite: statOf(her, 'bite'), pack: statOf(her, 'pack') });
