/**
 * HER NUMBERS, in points, by what she is and how grown: how much health she has, how much her stomach holds, how quickly
 * she mends, tires and gets her breath back.
 *
 * AFTER PATH OF TITANS (Joshua, 2026-12-25: "similar stats in general"). Each kind has the published numbers of the animal
 * there that lives as she does: the Worker those of Utahraptor, the Soldier of Anodontosaurus, the Flyer of
 * Thalassodromeus. Five values each, for the five stages. Where nothing was published for a stage (what a Worker's food
 * lasts and a rush costs her while she grows) it is on the way between the others. Her health comes in a jump with each
 * stage, as it does there (Joshua, 2026-12-27), and the rest little by little. Flying costs what it cost before (`ants/feel.ts`).
 *
 * What a fight will need besides (weight, armor, what a bite does) is in `docs/BUILD-PLAN.md` until there are fights.
 *
 * Those are castes. What her species makes of them is a multiplier on top (`ants/species.ts`), and so is what she has spent her points on.
 *
 * Her life itself (`life.ts`) keeps shares of these, so what she has grows with her.
 *
 * Pure. The server runs this file.
 */
import growth from '../data/growth.json';
import stats from '../data/stats.json';
import type { AntKindId } from '../ants/kinds';
import type { Repose } from '../ants/repose';
import { timesOf } from '../ants/species';
import { between, STAGES, stageOf } from './growth';
import type { Life, StatId } from './life';

/**
 * `health` and `stomach`: the most there is, points; a stomach holds as much food as water. `heals` and `recovers`: health
 * and stamina, points a second, on her feet. `lasts`: minutes from full to empty. `rush`: stamina a second, flat out.
 */
type Table = Readonly<Record<'health' | 'heals' | 'stomach' | 'lasts' | 'recovers' | 'rush', readonly number[]>>;

const KINDS = stats.kinds as Readonly<Record<AntKindId, Table>>;

/** All the stamina there is, points: the same for everybody at any age. What differs is how fast it goes and comes back. */
export const STAMINA = stats.stamina;
/** Once out of breath she has to get this share of it back before she can rush or take off again. */
export const SECOND_WIND = stats.secondWind / stats.stamina;
/** With nothing left to eat or drink, this share of her health goes each second. */
export const STARVING = stats.starvingPercent / 100;

/** What is true of her kind at this age. */
export const numberOf = (kind: AntKindId, what: keyof Table, grown: number): number => (what === 'health' ? KINDS[kind].health[STAGES.indexOf(stageOf(grown))] : between(KINDS[kind][what], grown));

/** How many times as fast she mends and gets her breath back, lying down or asleep. */
export const quicker = (repose: Repose, what: 'heals' | 'recovers'): number => (repose === 'up' ? 1 : stats[repose][what]);

/** What her points in it make of a stat: each is worth less than the one before, and none goes past its `most`. */
export function trained({ points }: Pick<Life, 'points'>, id: StatId): number {
  const { each, most } = growth.points[id], room = most - 1;
  return 1 + room * (1 - Math.exp((-each * (points[id] ?? 0)) / room));
}

type Who = Pick<Life, 'caste' | 'speciesId' | 'growth' | 'points'>;

/** The most she can have of it, in points: her caste's at this stage, times her species', times her own. */
export const mostOf = (her: Who, bar: 'health' | 'food' | 'water'): number => numberOf(her.caste, bar === 'health' ? 'health' : 'stomach', her.growth) * (bar === 'health' ? timesOf(her.speciesId, 'health') : 1) * trained(her, bar);
