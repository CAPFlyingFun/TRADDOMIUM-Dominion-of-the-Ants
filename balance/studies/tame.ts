/**
 * WINNING ANIMALS OVER IN PEACE, AS IT IS PLAYED: the game's own rules, numbers and animals (`tame-kit.ts` says what is real and what is guessed), for somebody careful, for somebody hasty, and for somebody careful with a
 * Worker who is only a quarter grown and has to go for more honeydew oftener.
 *
 *   play     how long it takes from the first meal until one of level 1, 25, 50, 100 and 150 is hers, how many meals that is, and the levels it gets on top. `within`: whether that is as it was approved, 4 to 10 minutes at level 1 and 10 to 25 at
 *            level 150
 *   wrong    how often a meal goes wrong and how often one comes to nothing, in how many of the sessions a spider or a beetle went for her, and in how many she never got to feed it. And where her time goes, in seconds for each meal: `waiting` until it wants more, `eating`, `fetching` a new drop or
 *            piece until she stands before it again. What is over is coming near, letting go of the stick and seeing that it wants more
 *   gifts    what there is for an ant to give at each size: how many drops a full crop holds, and what a piece of meat is worth that she can carry
 *
 * What it takes on paper, and the knockouts of step 9, is `taming.ts`.
 *
 * Run: npx vite-node balance/studies/tame.ts [so many sessions] [one kind]. With a kind named the others stay as they were found last, and with fewer than ten sessions it is only a try and nothing is written. Most of the time goes to the
 * flies, for everything about them is the game's.
 */
import { existsSync, readFileSync } from 'node:fs';
import { ANT_KIND_IDS } from '../../src/game/ants/kinds';
import { pieceFor } from '../../src/game/harvest/piece';
import { cropSpace } from '../../src/game/life/crop';
import { grownLife } from '../../src/game/life/life';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { DROP } from '../../src/game/tame/contract';
import { BONUS, MEAL, mealsFor, needOf, worthOf } from '../../src/game/tame/trust';
import { FETCHES, FOUR, GIFTS, PLAYERS, session, type PlayerId, type Session, type Winnable } from './tame-kit';
import { write, type Row } from './write';

const [many = '24', only] = process.argv.slice(2), MANY = Number(many), LEVELS = [1, 25, 50, 100, 150], MOST = 60;
/** What was approved, minutes. */
const AIMS: Readonly<Record<number, readonly [number, number]>> = { 1: [4, 10], 150: [10, 25] };
const round = (v: number, digits = 1): number => Number(v.toFixed(digits));
const share = (all: readonly number[], at: number): number | null => { const sorted = [...all].sort((a, b) => a - b); return sorted.length === 0 ? null : round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * at))]); };
const play: Row[] = [], wrong: Row[] = [];

for (const species of FOUR) for (const player of Object.keys(PLAYERS) as PlayerId[]) for (const gift of GIFTS) {
  // An aphid is only stroked, a beetle doesn't touch meat, and whoever is young makes a difference only with honeydew.
  if ((only !== undefined && only !== species) || (gift === 'meat' && (species === 'aphid' || species === 'stag-beetle' || player === 'young')) || (player === 'young' && species === 'aphid')) continue;
  const all: Session[] = [];
  for (let i = 0; i < MANY; i += 1) all.push(await session(species, PLAYERS[player], gift, i, MOST));
  const with_ = species === 'aphid' ? 'stroked' : gift === 'drop' ? 'honeydew' : 'worm meat';
  play.push(...LEVELS.map((level) => rowFor(species, player, with_, level, all)));
  wrong.push(wrongFor(species, player, with_, all));
  console.log(`${species}, ${player}, ${with_}:`, play.slice(-LEVELS.length).map((r) => `${r.level}: ${r.minutes} min (${r.fastestTenth} to ${r.slowestTenth}), ${r.meals} meals, +${r.bonusLevels}, ${r.got} %`).join(' | '), JSON.stringify(wrong[wrong.length - 1]));
}

function rowFor(species: Winnable, player: PlayerId, gift: string, level: number, all: readonly Session[]): Row {
  const need = needOf(species, level), there = all.flatMap(({ events }) => events.find((e) => e.trust >= need) ?? []), minutes = there.map((e) => e.t), middle = share(minutes, 0.5), aim = AIMS[level];
  return {
    animal: species, player, with: gift, level, trust: need, got: round((100 * there.length) / all.length, 0), minutes: middle, fastestTenth: share(minutes, 0.1), slowestTenth: share(minutes, 0.9), meals: share(there.map((e) => e.meals), 0.5),
    wentWell: there.length === 0 ? null : round((100 * there.reduce((sum, e) => sum + e.well / e.meals, 0)) / there.length, 0), bonusLevels: share(there.map((e) => Math.floor(level * BONUS.most * (e.well / e.meals) + 1e-9)), 0.5),
    within: aim === undefined || middle === null ? null : middle >= aim[0] && middle <= aim[1],
  };
}

function wrongFor(species: Winnable, player: PlayerId, gift: string, all: readonly Session[]): Row {
  const events = all.flatMap((s) => s.events), of = (what: string): number => events.filter((e) => e.what === what && e.t > 0).length, having = (what: string): number => round((100 * all.filter((s) => s.events.some((e) => e.what === what)).length) / all.length, 0), meals = of('well') + of('wrong'), minutes = all.reduce((sum, s) => sum + (s.events.at(-1)?.t ?? 0), 0);
  return {
    animal: species, player, with: gift, sessions: all.length, meals, wentWrong: meals === 0 ? null : round((100 * of('wrong')) / meals), cameToNothing: meals === 0 ? null : round((100 * of('off')) / (meals + of('off'))), wentForHer: having('attacked'), neverFed: 100 - having('well'), lostPerHour: minutes === 0 ? null : round((60 * of('lost')) / minutes),
    secondsFromMealToMeal: meals === 0 ? null : round((60 * minutes) / meals, 0), ...Object.fromEntries((['eats', 'waits', 'fetches'] as const).map((k) => [{ eats: 'eating', waits: 'waiting', fetches: 'fetching' }[k], meals === 0 ? null : round(all.reduce((sum, s) => sum + s.spent[k], 0) / meals)])), honeydewGiven: round(all.reduce((sum, s) => sum + s.gave, 0) / all.length, 0), fetchedSome: round(all.reduce((sum, s) => sum + s.fetched, 0) / all.length),
  };
}

/** What she has to give goes by how big she is. */
const gifts: Row[] = ANT_KIND_IDS.flatMap((kind) => [0.1, 0.25, 0.5, 0.75, 1].map((growth): Row => {
  const drops = Math.floor(cropSpace({ ...grownLife('a1', kind), growth }) / MEAL.drop + 1e-9), meat = pieceFor({ kind, growth }, 'earthworm', Infinity, DEFAULT_SETTINGS)?.piece.worth ?? 0;
  const of = (species: Winnable, gift: string): number => mealsFor(species, 1, gift === DROP ? worthOf(species, DROP) : worthOf(species, 'm:1', 'earthworm', meat));
  return { caste: kind, growth: 100 * growth, dropsInACrop: drops, meatWorth: round(meat, 0), flyByDrops: of('housefly', DROP), flyByMeat: of('housefly', 'meat'), beetleByDrops: of('stag-beetle', DROP), spiderByMeat: of('jumping-spider', 'meat') };
}));

const FILE = 'balance/results/tame.json';
type Tables = Readonly<Record<'play' | 'wrong', readonly Row[]>>;
if (MANY >= 10) {
  const was: Tables = only !== undefined && existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as { readonly tables: Tables }).tables : { play: [], wrong: [] };
  const all = (found: readonly Row[], before: readonly Row[]): readonly Row[] => FOUR.flatMap((kind) => (only === undefined || only === kind ? found : before).filter(({ animal }) => animal === kind));
  write('tame', {
    study: 'balance/studies/tame.ts', says: 'Winning animals over in peace with the game’s own rules and animals. Minutes from the first meal on, shares are %.', hypothetical: ['who plays: how fast she comes, how soon she stops and sees that it wants more, how often her thumb moves', 'how long it takes her to fetch honeydew or meat'], battlesPerMatchup: MANY,
    rules: { players: PLAYERS, fetches: FETCHES, aims: AIMS, mostMinutes: MOST },
  }, { play: all(play, was.play), wrong: all(wrong, was.wrong), gifts });
}
