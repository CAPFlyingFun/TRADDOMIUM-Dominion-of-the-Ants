/**
 * DOES THE RULE DO WHAT THE REPORT PROMISED? `npx vite-node balance/studies/fair-check.ts`
 *
 * `src/game/fight/fair.ts` is the rule as the game will ask it one day: half of what somebody's points add counts between two players. Here it is that file that says how strong everybody is, and not the formula
 * the report was made with (`progress-lib.ts`, 'half counts'), and what comes out is laid beside the report's.
 *
 * HYPOTHETICAL: players can't hurt each other yet, and nothing asks the rule.
 */
import { bitesFor, trainedAgainst } from '../../src/game/fight/fair';
import type { Points } from '../../src/game/life/points';
import { trained } from '../../src/game/life/stats';
import { BATTLES, many, type Sum } from '../sim/many';
import type { AntCaste, StageKey } from '../sim/master';
import { evenly, FAIR, GOOD, livePlayer, liveRaise, NONE, round, spread, times, type Raise } from './progress-lib';
import { write, type Row } from './write';

/** All she has in what counts in a fight, as the report found it best. */
const good = (level: number): Points => spread(level - 1, { ...GOOD.live });
const RULES: Readonly<Record<string, (points: Points) => Raise>> = {
  'today: all counts': (points) => liveRaise(points),
  'the game’s rule: health and bite by half': (points) => ({ health: trainedAgainst({ points }, 'health'), bite: trainedAgainst({ points }, 'bite'), stamina: trained({ points }, 'stamina') }),
  'the report’s: stamina by half as well': (points) => FAIR['half counts'](liveRaise(points)),
};

/** One of a high level who has spent everything on fighting goes for so many beginners. */
const griefers: Row[] = [];
for (const caste of ['worker', 'soldier'] as const) for (const [rule, of] of Object.entries(RULES)) for (const level of [50, 150]) for (const group of [1, 2, 3]) {
  const r = many(`fair/griefer/${caste}/${rule}/${level}/${group}`, [livePlayer(caste, of(good(level)), level)], times(group, livePlayer(caste, NONE, 1)), {});
  griefers.push({ caste, rule, level, beginners: group, sheWins: r.sides[0].wins, seconds: r.seconds.mean, beginnersDead: r.sides[1].dead });
}

/** Two alike but for their level, points even over everything. */
const duels: Row[] = [];
for (const [rule, of] of Object.entries(RULES)) for (const level of [10, 25, 50, 100, 150]) {
  const r = many(`fair/duel/${rule}/${level}`, [livePlayer('worker', NONE, 1)], [livePlayer('worker', of(evenly(level - 1)), level)], {});
  duels.push({ rule, level, lowerWins: r.sides[0].wins, higherLeft: r.sides[1].healthWon, seconds: r.seconds.mean });
}

/** What the rule leaves alone: with no points spent, castes and stages come out as they do today, whatever the level. */
const alone: Row[] = [];
const pair = (name: string, [a, b]: readonly [AntCaste, StageKey, number][], of: (points: Points) => Raise): Sum => many(name, [livePlayer(a[0], of({}), a[2], a[1])], [livePlayer(b[0], of({}), b[2], b[1])], {});
for (const both of [[['soldier', 'adult', 1], ['worker', 'adult', 1]], [['worker', 'adult', 1], ['worker', 'juvenile', 1]], [['worker', 'adult', 150], ['worker', 'adult', 1]]] as const) {
  const said = (of: string): number => pair(`fair/alone/${JSON.stringify(both)}`, both as unknown as readonly [AntCaste, StageKey, number][], RULES[of]).sides[0].wins, [today, now] = Object.keys(RULES);
  alone.push({ who: both.map((w) => w.join(' ')).join(' against '), firstWinsToday: said(today), firstWinsByTheRule: said(now) });
}

/** The same as one number for whoever will work out a bite: `bitesFor`. */
const bites: Row[] = [];
for (const [by, whom] of [[1, 1], [150, 1], [1, 150], [150, 150]] as const) bites.push({ bites: by, isBitten: whom, bitePointsMakeIt: round(trained({ points: good(by) }, 'bite')), between: round(trainedAgainst({ points: good(by) }, 'bite')), healthPointsMakeIt: round(trained({ points: good(whom) }, 'health')), betweenHealth: round(trainedAgainst({ points: good(whom) }, 'health')), biteTimes: round(bitesFor({ points: good(by) }, { points: good(whom) }), 3) });

for (const r of [...griefers, ...duels, ...alone, ...bites]) console.log(JSON.stringify(r));
write('fair-check', { study: 'Half of what points add, between players', says: 'One of level 50 or 150 who has spent all on fighting against one to three beginners, duels by level, and what the rule leaves alone: with levels as today, by the game’s own rule, and by the report’s formula.', hypothetical: ['all of it: players can’t hurt each other yet'], battlesPerMatchup: BATTLES }, { griefers, duels, alone, bites });
