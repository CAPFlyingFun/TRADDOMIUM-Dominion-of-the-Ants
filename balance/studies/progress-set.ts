/**
 * THE SET THAT IS PROPOSED, looked at once more by itself. `npx vite-node balance/studies/progress-set.ts`
 *
 *   players    the game's own curve and caps, unchanged. Between players what levels add counts half
 *   the wild   one percent more health and bite for every level, at most three times as much (`progress-wild.ts`)
 *
 * HYPOTHETICAL: every fight between ants, and points in Bite and Stamina.
 */
import { BATTLES, many } from '../sim/many';
import { liveWorm } from '../sim/sheet';
import { FAIR, goodOf, KINDS, livePlayer, liveRaise, NONE, player, round, rulesOf, spread, strengthOf, times, type Fair } from './progress-lib';
import { write, type Row } from './write';

/** What a level is worth against an animal: seconds an earthworm lasts, by what she has spent on. */
const worm: Row[] = (['worker', 'soldier'] as const).flatMap((caste) => [1, 10, 25, 50, 100, 150].flatMap((level) => (['mixed', 'all bite'] as const).map((spent) => {
  const by = spent === 'mixed' ? goodOf('live', level) : liveRaise(spread(level - 1, { bite: 1 })), r = many(`set/worm/${caste}/${level}/${spent}`, [livePlayer(caste, by, level)], [{ sheet: liveWorm() }]);
  return { caste, level, spent, biteTimes: round(by.bite), healthTimes: round(by.health), wormLasts: r.seconds.mean };
})));

/** One of 150 who has spent well, against one, two and three beginners, by how much her levels count. */
const top: Row[] = KINDS.flatMap((kind) => (['as they are', 'half counts', 'cap 1.25'] as const satisfies readonly Fair[]).flatMap((fair) => [50, 150].flatMap((level) => [1, 2, 3].map((n) => {
  const by = FAIR[fair](goodOf(kind.scale, level)), r = many(`set/top/${kind.scale}/${kind.caste}/${fair}/${level}/${n}`, [player(kind, by, level)], times(n, player(kind, NONE, 1)), rulesOf(kind.scale));
  return { scale: kind.scale, caste: kind.caste, inPvp: fair, level, strength: round(strengthOf(by)), beginners: n, sheWins: r.sides[0].wins, from: r.sides[0].from, to: r.sides[0].to, seconds: r.seconds.mean, beginnersDead: r.sides[1].dead };
}))));

/** And of the same level, half counting: does one way of spending still beat all others? */
const WAYS = { 'health': { health: 1 }, 'bite': { bite: 1 }, 'health and bite': { health: 0.5, bite: 0.5 }, 'mixed': { health: 1 / 2, bite: 1 / 3, stamina: 1 / 6 }, 'thirds': { health: 1 / 3, bite: 1 / 3, stamina: 1 / 3 } } as const;
const spends: Row[] = (['worker', 'soldier'] as const).flatMap((caste) => [50, 150].flatMap((level) => Object.entries(WAYS).map(([mine, a]) => ({
  caste, level, spent: mine, ...Object.fromEntries(Object.entries(WAYS).map(([theirs, b]) => [`v ${theirs}`, mine === theirs ? null : many(`set/spend/${caste}/${level}/${mine}/${theirs}`, [livePlayer(caste, FAIR['half counts'](liveRaise(spread(level - 1, a))), level)], [livePlayer(caste, FAIR['half counts'](liveRaise(spread(level - 1, b))), level)]).sides[0].wins])),
}))));

write('progress-set', { study: 'The proposed progression by itself', says: 'What a level is worth against an earthworm, one of 150 against beginners when her levels count half, and ways of spending against each other then.', hypothetical: ['any fight between two ants', 'points in Bite and Stamina', 'levels counting half between players'], battlesPerMatchup: BATTLES }, { worm, top, spends });
