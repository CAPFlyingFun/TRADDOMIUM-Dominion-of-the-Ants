/**
 * AS IT IS PLAYED, since v3.0.77: the four species with the modifiers that stand in the game's own registry (`src/game/data/species.json`), and points as the game counts them.
 * `npx vite-node balance/studies/in-play.ts`
 *
 * The report proposed both out of numbers that were put together here. This asks the game instead, by its own functions alone, and fights the same battles again from the same seeds:
 * what came out then has to come out now, or something counts twice or not at all. Whoever changes a modifier or a curve runs this first.
 *
 *   numbers    what each of the twelve comes to, before (of no species, as everybody was up to v3.0.76) and now
 *   species    how often each wins against the other three of her caste, now and as the report has it
 *   pairs      every pair of one caste
 *   ages       the same while they are younger
 *   spending   which way of spending wins most, as the report asked it; and by species, whether it is the same for all of them
 *
 * ANY FIGHT BETWEEN TWO ANTS IS STILL ON PAPER ONLY: players can't hurt each other yet.
 */
import { flightSpeedOf, canFly, sprintSpeedOf, type Living } from '../../src/game/ants/kinds';
import { SPECIES } from '../../src/game/ants/species';
import { mostFor } from '../../src/game/carry/weight';
import { biteOf } from '../../src/game/fight/prey';
import { mostOf } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import tuning from '../results/combat-tuning.json';
import pvp from '../results/progress-pvp.json';
import { ANT_CASTES, FIRE_ANTS, inGame, SHORT, type AntCaste, type FireAnt, type StageKey } from '../sim/master';
import { many } from '../sim/many';
import { liveSheet, type Points, type Sheet } from '../sim/sheet';
import { speciesPairRows, speciesRows, twelveByTwelve } from './combat-duels';
import { bout, cut, fair, madeWith, rulesOf } from './combat-kit';
import { evenly, spread, type Way } from './progress-lib';
import { write, type Row } from './write';

/** One of the twelve, with nothing about her that the game hasn't said. */
export const played = (species: FireAnt, caste: AntCaste, more: { readonly stage?: StageKey; readonly level?: number; readonly points?: Points } = {}): Sheet => liveSheet({ species, caste, played: true, ...more });

/** What the twelve come to. */
export function numbers(): Row[] {
  const of = (her: Living): number[] => [mostOf(her, 'health'), biteOf(her), sprintSpeedOf(her, DEFAULT_SETTINGS), canFly(her) ? flightSpeedOf(her, DEFAULT_SETTINGS) : 0, mostOf(her, 'stamina'), mostFor(her, DEFAULT_SETTINGS)];
  const names = ['health', 'bite', 'speedCmPerSecond', 'flightCmPerSecond', 'stamina', 'liftMg'];
  return FIRE_ANTS.flatMap((species) => ANT_CASTES.map((caste) => {
    const was = of({ kind: caste, growth: 1 }), is = of({ kind: caste, growth: 1, speciesId: inGame(species) });
    return { species: SHORT[species], caste, ...Object.fromEntries(names.flatMap((name, i) => [[`${name} before`, cut(was[i], 2)], [name, cut(is[i], 2)]])) };
  }));
}

/** Twelve against twelve, by the names the report's battles had: the name is the seed. */
export function species(): { readonly rows: Row[]; readonly pairs: Row[]; readonly mostOneSided: number } {
  const grid = twelveByTwelve('tuned live, after', (c) => played(c.species, c.caste), rulesOf('live')), pairs = speciesPairRows('in play', grid);
  const rows = speciesRows('in play', grid).map((r) => ({ ...r, sameCasteInTheReport: tuning.tables.species.find((t) => t.ruleSet === 'live, after' && t.species === r.species)?.sameCaste ?? null }));
  return { rows, pairs, mostOneSided: Math.max(...pairs.flatMap((r) => FIRE_ANTS.filter((f) => SHORT[f] !== r.wins).map((f) => r[`v ${SHORT[f]}`] as number))) };
}

/** While they are younger. Again the names from then. */
export function ages(): Row[] {
  return (['hatchling', 'juvenile', 'adolescent', 'subadult'] as const).map((stage) => {
    const sum = FIRE_ANTS.map(() => 0);
    let most = 50;
    for (const caste of ANT_CASTES) FIRE_ANTS.forEach((a, i) => FIRE_ANTS.slice(i + 1).forEach((b, k) => {
      const w = fair(bout(`tuned ages live ${stage} ${caste} ${a} v ${b}`, [{ sheet: played(a, caste, { stage }) }], [{ sheet: played(b, caste, { stage }) }], rulesOf('live')));
      sum[i] += w / 9;
      sum[i + 1 + k] += (100 - w) / 9;
      most = Math.max(most, w, 100 - w);
    }));
    return { stage, ...Object.fromEntries(FIRE_ANTS.map((s, i) => [SHORT[s], cut(sum[i])])), mostOneSidedPair: cut(most) };
  });
}

/** Every way of dealing all points out among health, bite and stamina, in sixths. */
export const WAYS: readonly Way[] = Array.from({ length: 7 }, (_, h) => Array.from({ length: 7 - h }, (_, b) => ({ health: h / 6, bite: b / 6, stamina: (6 - h - b) / 6 }))).flat();
export const sixths = (way: Way): string => Object.values(way).map((v: number) => Math.round(v * 6)).join(':');
/** The five others might have chosen. Null: a sixth in each of the six stats. */
const PLAIN: Readonly<Record<string, Way | null>> = { 'even over all': null, 'all health': { health: 1, bite: 0, stamina: 0 }, 'all bite': { health: 0, bite: 1, stamina: 0 }, 'all stamina': { health: 0, bite: 0, stamina: 1 }, 'thirds': { health: 1 / 3, bite: 1 / 3, stamina: 1 / 3 } };

export interface Spent { readonly way: string; readonly mean: number; readonly least: number }
/** How each way does against those five, best first. `of`: a species as it is played, or left out, and she is of none, as in the report. */
export function ranked(caste: AntCaste, level: number, ways: readonly Way[] = WAYS, of?: FireAnt): Spent[] {
  const she = (way: Way | null) => ({ sheet: liveSheet({ species: of ?? 'ant.fire.red', caste, level, played: of !== undefined, points: way === null ? evenly(level - 1) : spread(level - 1, way) }) });
  return ways.map((way) => {
    const wins = Object.entries(PLAIN).map(([name, other]) => many(`best/live/${caste}/${level}/${sixths(way)}/${name}`, [she(way)], [she(other)], {}, 300).sides[0].wins);
    return { way: sixths(way), mean: cut(wins.reduce((a, b) => a + b, 0) / wins.length), least: Math.min(...wins) };
  }).sort((p, q) => q.mean - p.mean || q.least - p.least);
}

function spending(): Row[] {
  const rows: Row[] = [];
  for (const caste of ['worker', 'soldier'] as const) for (const level of [50, 150]) for (const of of [undefined, ...FIRE_ANTS]) {
    const [first, second, third, ...rest] = ranked(caste, level, WAYS, of), was = pvp.tables.bestWays.find((t) => t.scale === 'live' && t.caste === caste && t.level === level);
    rows.push({
      species: of === undefined ? 'none, as in the report' : SHORT[of], caste, level, first: first.way, firstWins: first.mean, second: second.way, secondWins: second.mean, third: third.way, thirdWins: third.mean, last: rest.at(-1)?.way ?? null,
      ...(of === undefined ? { firstInTheReport: was?.first ?? null, firstWinsInTheReport: was?.firstWins ?? null } : {}),
    });
  }
  return rows;
}

// Its questions are asked by a test as well (`tests/balance/inPlay.test.ts`), which writes nothing.
if (process.env.VITEST === undefined) {
  const { rows, pairs, mostOneSided } = species();
  write('in-play', {
    study: 'As it is played: the game’s own species and points', says: 'Win % gives half of the draws to each. Everything about a fighter comes out of the game’s own functions, and the battles are the report’s, from the same seeds. Ways of spending: sixths of all her points in health, bite and stamina, 300 battles against each of five plain ways.',
    hypothetical: ['any fight between two ants'], battlesPerMatchup: 1000,
  }, { numbers: numbers(), species: rows, pairs, ages: ages(), spending: spending() }, { modifiers: Object.fromEntries(FIRE_ANTS.map((s) => [inGame(s), SPECIES[inGame(s)].modifiers])), mostOneSided, madeWith: madeWith() });
  console.log(JSON.stringify(rows, null, 1), mostOneSided);
}
