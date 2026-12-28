/**
 * PLAYER AGAINST PLAYER: how much levels decide, which way of spending is best, three ways to keep it fair, and few against many. `npx vite-node balance/studies/progress-pvp.ts`
 *
 * ALL OF IT IS HYPOTHETICAL: in v3.0.72 players can't hurt each other, and points in Bite and Stamina do nothing. And a battle on paper knows no skill: both bite whenever they can and neither ever steps back,
 * so of forty bites each the stronger one wins nearly always. That is why `lands` stands beside the wins: how many times as many of her bites the weaker one has to land for it to be even.
 */
import type { Rules } from '../sim/battle';
import { BATTLES, many, type Sum } from '../sim/many';
import { byWay, evenOf, FAIR, GOOD, goodOf, KINDS, NONE, player, round, rulesOf, strengthOf, times, WAKES, type Fair, type Kind, type Raise, type Way } from './progress-lib';
import { write, type Row } from './write';

const FAIRS = Object.keys(FAIR) as readonly Fair[];
const duel = (name: string, kind: Kind, a: Raise, la: number, b: Raise, lb: number, battles = BATTLES): Sum => many(name, [player(kind, a, la)], [player(kind, b, lb)], rulesOf(kind.scale), battles);

/** Which way of spending wins most, against five ways others might have spent theirs. Sixths of all points in health, bite and stamina. */
const ways: Way[] = [];
for (let h = 0; h <= 6; h++) for (let b = 0; b <= 6 - h; b++) ways.push({ health: h / 6, bite: b / 6, stamina: (6 - h - b) / 6 });
const PLAIN: Readonly<Record<string, Way | null>> = { 'even over all': null, 'all health': { health: 1, bite: 0, stamina: 0 }, 'all bite': { health: 0, bite: 1, stamina: 0 }, 'all stamina': { health: 0, bite: 0, stamina: 1 }, 'thirds': { health: 1 / 3, bite: 1 / 3, stamina: 1 / 3 } };
const sixths = (way: Way): string => Object.values(way).map((v: number) => Math.round(v * 6)).join(':');
const bestWays: Row[] = [], builds: Row[] = [];
for (const kind of KINDS) for (const level of [50, 150]) {
  const tag = `${kind.scale}/${kind.caste}/${level}`, good = GOOD[kind.scale], scored = ways.map((way) => {
    const wins = Object.entries(PLAIN).map(([name, other]) => duel(`best/${tag}/${sixths(way)}/${name}`, kind, byWay(kind.scale, level, way), level, byWay(kind.scale, level, other), level, 300).sides[0].wins);
    return { way: sixths(way), mean: round(wins.reduce((a, b) => a + b, 0) / wins.length, 1), least: Math.min(...wins) };
  }).sort((p, q) => q.mean - p.mean || q.least - p.least), by = byWay(kind.scale, level, good), at = scored.findIndex((s) => s.way === sixths(good));
  bestWays.push({ scale: kind.scale, caste: kind.caste, level, first: scored[0].way, firstWins: scored[0].mean, second: scored[1].way, secondWins: scored[1].mean, third: scored[2].way, thirdWins: scored[2].mean, last: scored[scored.length - 1].way, used: sixths(good), usedIsNumber: at + 1, usedWins: scored[at].mean, usedHealth: round(by.health), usedBite: round(by.bite), usedStamina: round(by.stamina), usedStrength: round(strengthOf(by)) });
  // Everybody against everybody: is there one that beats all others?
  const table: Readonly<Record<string, Way | null>> = { ...PLAIN, good };
  for (const [mine, a] of Object.entries(table)) builds.push({ scale: kind.scale, caste: kind.caste, level, spent: mine, ...Object.fromEntries(Object.entries(table).map(([theirs, b]) => [`v ${theirs}`, mine === theirs ? null : duel(`build/${tag}/${mine}/${theirs}`, kind, byWay(kind.scale, level, a), level, byWay(kind.scale, level, b), level).sides[0].wins])) });
}

/** `lands`: how many times as many of her bites the lower one has to land for it to be even, worked out; `evenThen`: what she wins if she does, played. */
const duels: Row[] = [];
for (const kind of KINDS) for (const fair of FAIRS) for (const level of [10, 25, 50, 100, 150]) {
  const even = FAIR[fair](evenOf(kind.scale, level)), best = FAIR[fair](goodOf(kind.scale, level)), tag = `duel/${kind.scale}/${kind.caste}/${fair}/${level}`, r = duel(tag, kind, NONE, 1, even, level), more = strengthOf(even) ** 2;
  const two = level === 150 || level === 50 ? many(`${tag}/two`, times(2, player(kind, NONE, 1)), [player(kind, even, level)], rulesOf(kind.scale)).sides[0].wins : null;
  duels.push({
    scale: kind.scale, caste: kind.caste, inPvp: fair, level, lowerWins: r.sides[0].wins, from: r.sides[0].from, to: r.sides[0].to, seconds: r.seconds.mean, higherLeft: r.sides[1].healthWon, lands: round(more), evenThen: duel(`${tag}/lands`, kind, { ...NONE, bite: more }, 1, even, level).sides[0].wins,
    lowerWinsVsBest: duel(`${tag}/best`, kind, NONE, 1, best, level).sides[0].wins, landsVsBest: round(strengthOf(best) ** 2), twoOfLevel1Win: two,
  });
}
const bestVsEven: Row[] = KINDS.flatMap((kind) => FAIRS.flatMap((fair) => [50, 150].map((level) => ({ scale: kind.scale, caste: kind.caste, inPvp: fair, level, bestWins: duel(`even/${kind.scale}/${kind.caste}/${fair}/${level}`, kind, FAIR[fair](goodOf(kind.scale, level)), level, FAIR[fair](evenOf(kind.scale, level)), level).sides[0].wins }))));

/** How many levels apart until the lower one wins less than so many of a hundred. Null: never. */
const gaps: Row[] = [];
for (const kind of KINDS) for (const fair of FAIRS) for (const from of [1, 25, 50, 100]) {
  const seen = new Map<number, number>(), wins = (gap: number): number => {
    const had = seen.get(gap) ?? duel(`gap/${kind.scale}/${kind.caste}/${fair}/${from}/${gap}`, kind, FAIR[fair](evenOf(kind.scale, from)), from, FAIR[fair](evenOf(kind.scale, from + gap)), from + gap).sides[0].wins;
    seen.set(gap, had);
    return had;
  };
  const until = (percent: number): number | null => {
    let lo = 0, hi = 150 - from;
    if (wins(hi) >= percent) return null;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (wins(mid) < percent) hi = mid; else lo = mid; }
    return hi;
  };
  gaps.push({ scale: kind.scale, caste: kind.caste, inPvp: fair, from, under25: until(25), under10: until(10), under1: until(1) });
}

// ---- 7. Few against many ----------------------------------------------------------------

const CROWDS: readonly { readonly name: string; readonly rules: Partial<Rules> }[] = [
  { name: 'none', rules: {} }, { name: '4th on, x0.9', rules: { crowdFrom: 3, crowdTimes: 0.9 } }, { name: '4th on, x0.75', rules: { crowdFrom: 3, crowdTimes: 0.75 } },
  { name: '3rd on, x0.9', rules: { crowdFrom: 2, crowdTimes: 0.9 } }, { name: '3rd on, x0.75', rules: { crowdFrom: 2, crowdTimes: 0.75 } }, { name: '2nd on, x0.75', rules: { crowdFrom: 1, crowdTimes: 0.75 } },
];
const groups: Row[] = [], griefers: Row[] = [];
for (const kind of KINDS) for (const { name, rules } of CROWDS) {
  for (const [few, more] of [[1, 1], [1, 2], [1, 3], [2, 3], [3, 5], [5, 5]] as const) {
    const one = player(kind, NONE, 1), r = many(`group/${kind.scale}/${kind.caste}/${few}/${more}/${name}`, times(few, one), times(more, one), { ...rulesOf(kind.scale), ...rules });
    groups.push({ scale: kind.scale, caste: kind.caste, crowdRule: name, few, many: more, fewWin: r.sides[0].wins, seconds: r.seconds.mean, p10: r.seconds.p10, p90: r.seconds.p90, manyDead: r.sides[1].dead, manyHealth: r.sides[1].health });
  }
  // One of level 150 who has spent everything on fighting goes for a group of level 1. Do they still stop her?
  for (const more of [2, 3, 5, 8]) {
    const r = many(`griefer/${kind.scale}/${kind.caste}/${more}/${name}`, [player(kind, goodOf(kind.scale, 150), 150)], times(more, player(kind, NONE, 1)), { ...rulesOf(kind.scale), ...rules });
    griefers.push({ scale: kind.scale, caste: kind.caste, crowdRule: name, group: more, grieferWins: r.sides[0].wins, seconds: r.seconds.mean, groupDead: r.sides[1].dead });
  }
}

write('progress-pvp', { study: 'Player against player by level, and few against many', says: 'Duels by level with levels counting in full and four ways of less, how many levels apart it is decided, ways of spending against each other, and groups with and without a rule for crowds.', hypothetical: ['all of it: players can’t hurt each other yet', 'points in Bite and Stamina', 'the rule for crowds'], battlesPerMatchup: BATTLES, rules: { live: {}, workbook: WAKES } },
  { bestWays, builds, duels, bestVsEven, gaps, groups, griefers });
