/**
 * LEVELS: what they come to, how long they take, what an old save needs, and growing up against levels. `npx vite-node balance/studies/progress.ts`
 *
 * Three systems side by side: the game's (v3.0.72), the workbook's, and Joshua's table of 2022. Players against each other are in `progress-pvp.ts`, the wild and the recruited in `progress-wild.ts`, the guardians in `progress-guards.ts`.
 *
 * HYPOTHETICAL: every fight between ants, for players can't hurt each other yet; and points in Bite and Stamina, which are kept and do nothing. How many worms or quests an hour brings is a guess.
 */
import foods from '../../src/game/data/foods.json';
import growth from '../../src/game/data/growth.json';
import needs from '../../src/game/data/needs.json';
import quests from '../../src/game/data/quests.json';
import { PREY } from '../../src/game/fight/prey';
import { learn, newLife, pointsLeft, readLife, STAT_IDS, xpFor, type StatId } from '../../src/game/life/life';
import { trained } from '../../src/game/life/stats';
import type { Fighter } from '../sim/battle';
import { BATTLES, many } from '../sim/many';
import { STAGE_KEYS, WORKBOOK } from '../sim/master';
import { liveSheet, liveWorm, workbookSheet, type Points } from '../sim/sheet';
import { bookPlayer, bookRaise, evenly, evenlyBook, evenOf, goodOf, KINDS, LEVELS, livePlayer, liveRaise, NONE, player, raise, RED, round, rulesOf, strengthOf, WAKES } from './progress-lib';
import { write, type Row } from './write';

// ---- 1. What levels come to, and how long they take ----------------------------------

const totalOf = (level: number, of: (l: number) => number): number => { let sum = 0; for (let l = 1; l < level; l++) sum += of(l); return sum; };
/** His table: 100 for level 1 and 1500 for every one after it. It ends at 100; from there on it is carried on. */
const in2022 = (level: number): number => 100 + 1500 * (level - 1);
const all = (what: 'health' | 'stamina' | 'attack' | 'food' | 'carry', points: number, rank: 'player' | 'wild'): number => { const [each, most] = WORKBOOK.points[what][rank]; return Math.min(most, 1 + points * each); };

const levels: Row[] = LEVELS.map((level) => {
  const n = level - 1, one = (id: StatId): number => round(trained({ points: { [id]: n } }, id)), live = liveRaise(evenly(n)), book = bookRaise('player', evenlyBook(n)), wild = bookRaise('wild', evenlyBook(n));
  return {
    level, liveToNext: level === 150 ? 0 : xpFor(level), liveTotal: totalOf(level, xpFor), total2022: in2022(level),
    liveAllHealth: one('health'), liveAllBite: one('bite'), liveAllStamina: one('stamina'), liveAllCarry: one('carry'), liveEvenHealth: round(live.health), liveEvenBite: round(live.bite), liveEvenStrength: round(strengthOf(live)),
    bookAllHealth: round(all('health', n, 'player')), bookAllAttack: round(all('attack', n, 'player')), bookEvenHealth: round(book.health), bookEvenAttack: round(book.bite), bookEvenStrength: round(strengthOf(book)), bookTorpor: round(Math.min(1.6, 1 + 0.004 * n)),
    wildAllHealth: round(all('health', n, 'wild')), wildAllAttack: round(all('attack', n, 'wild')), wildEvenHealth: round(wild.health), wildEvenAttack: round(wild.bite), wildEvenStrength: round(strengthOf(wild)), wildTorpor: round(Math.min(3, 1 + 0.01 * n)),
  };
});

/** A recruited one of so many levels: wild ones, half as many again for a perfect taming, and those it has earned since. */
const recruited: Row[] = ([[50, 25, 0], [100, 50, 0], [100, 50, 25], [150, 75, 0], [150, 75, 50]] as const).map(([wild, bonus, earned]) => {
  const spreadOut = bookRaise('recruited', evenlyBook(wild - 1 + bonus), evenlyBook(earned)), n = wild - 1 + bonus, both = bookRaise('recruited', { health: Math.min(50, n / 2), attack: Math.min(54.6, n - Math.min(50, n / 2)) }, { health: earned / 2, attack: earned / 2 });
  return { level: wild + bonus + earned, wild, bonus, earned, evenHealth: round(spreadOut.health), evenAttack: round(spreadOut.bite), evenStrength: round(strengthOf(spreadOut)), fightHealth: round(both.health), fightAttack: round(both.bite), fightStrength: round(strengthOf(both)), torpor: round(Math.min(3, 1 + 0.01 * (wild + bonus - 1))) };
});

const paid = quests.quests.filter((q) => !('retired' in q)), sumOf = (place: string): number => paid.filter((q) => q.place === place).reduce((n, q) => n + q.xp, 0);
const kinds = Object.entries(foods.foods).filter(([id]) => id !== 'store'), once = {
  tutorial: sumOf('school'), quests: sumOf('world'), stages: Object.values(needs.xp.stages).reduce((a, b) => a + b, 0),
  tastes: kinds.filter(([, f]) => f.fills === 'food').length * needs.xp.newFood + kinds.filter(([, f]) => f.fills === 'water').length * needs.xp.newDrink,
};
const onceAll = Object.values(once).reduce((a, b) => a + b, 0), after = newLife('a1', 'worker');
learn(after, onceAll);
const content: Row[] = [...Object.entries(once).map(([what, xp]) => ({ what, xp })), { what: 'all there is once', xp: onceAll }, { what: 'level that comes to', xp: after.level }];

const WORM = PREY.earthworm.xp;
/** GUESSES: worms an hour for somebody who does nothing else, few and many; and how many quests an hour, and what share of the next level each pays, if quests came again. */
const FEW = 6, MANY = 20, QUESTS = 6, SHARE = 0.1;
const hours: Row[] = [5, 10, 25, 50, 75, 100, 150].map((level) => {
  const left = Math.max(0, totalOf(level, xpFor) - onceAll), flat = Math.max(0, totalOf(level, (l) => 100 * l) - onceAll);
  return { level, xpBeyondWhatThereIsOnce: left, worms: Math.ceil(left / WORM), hoursAt6: round(left / WORM / FEW, 0), hoursAt20: round(left / WORM / MANY, 0), straightLineXp: flat, straightLineHoursAt20: round(flat / WORM / MANY, 0), quests: Math.max(0, Math.ceil((level - after.level) / SHARE)), questHours: round(Math.max(0, level - after.level) / SHARE / QUESTS, 0) };
});
const worms: Row[] = (['worker', 'soldier'] as const).flatMap((caste) => STAGE_KEYS.map((stage) => { const r = many(`worm/${caste}/${stage}`, [{ sheet: liveSheet({ species: RED, caste, stage }) }], [{ sheet: liveWorm() }]); return { caste, stage, wins: r.sides[0].wins, seconds: r.seconds.mean }; }));

// ---- 2. Old saves -----------------------------------------------------------------

const saves: Row[] = [];
{
  const kept = (what: string, level: number, points: Points, highest = 150): void => {
    const life = readLife({ ...newLife('a1', 'worker'), growth: 1, level, points, xp: 10 });
    if (life === null) throw new Error(what);
    const spent = STAT_IDS.map((id) => `${id} ${life.points[id] ?? 0}`).filter((s) => !s.endsWith(' 0')).join(', ') || 'none';
    learn(life, 1, highest);
    saves.push({ what, levelBefore: level, levelAfter: life.level, spent, left: pointsLeft(life), xp: life.xp });
  };
  kept('nothing spent yet', 40, {});
  kept('some spent', 40, { health: 10, bite: 5 });
  kept('all in one', 150, { health: 149 });
  kept('more than she has earned: cut in the order of STAT_IDS, Bite last and so first to lose', 40, { health: 20, stamina: 10, bite: 20 });
  kept('the highest level goes down to 100: she keeps hers', 150, { health: 100, bite: 49 }, 100);
  kept('a stat that is no more: its points are free again', 40, { health: 10, armor: 12 } as Points);
}

// ---- 4. Growing up against levels ------------------------------------------------------

const stages: Row[] = [], onceEach: Row[] = [];
for (const kind of KINDS) for (const stage of STAGE_KEYS.slice(0, 4)) for (const level of [1, 50, 150]) for (const spent of ['even', 'best'] as const) {
  if (level === 1 && spent === 'best') continue;
  const by = level === 1 ? NONE : spent === 'even' ? evenOf(kind.scale, level) : goodOf(kind.scale, level), young: Fighter = kind.scale === 'live' ? livePlayer(kind.caste, by, level, stage) : bookPlayer(kind.caste, by, level, stage), r = many(`stage/${kind.scale}/${kind.caste}/${stage}/${level}/${spent}`, [young], [player(kind, NONE, 1)], rulesOf(kind.scale));
  stages.push({ scale: kind.scale, caste: kind.caste, stage, level, spent, health: round(young.sheet.health, 0), winsAgainstAdultOfLevel1: r.sides[0].wins, seconds: r.seconds.mean });
}
for (const stage of STAGE_KEYS) {
  const points: Points = { health: 30, bite: 20, stamina: 10 }, live = liveSheet({ species: RED, caste: 'soldier', stage, level: 61, points }), plain = liveSheet({ species: RED, caste: 'soldier', stage }), by = liveRaise(points), mine = raise(plain, by, 61);
  const bookPoints = { health: 30, attack: 20, stamina: 10 }, book = workbookSheet({ species: RED, caste: 'soldier', stage, level: 61, points: bookPoints }), bookPlain = workbookSheet({ species: RED, caste: 'soldier', stage }), bookBy = bookRaise('player', bookPoints);
  const off = Math.max(Math.abs(live.health / mine.health - 1), Math.abs(live.attacks[0].hit / mine.attacks[0].hit - 1), Math.abs(live.stamina / mine.stamina - 1), Math.abs(book.health / (bookPlain.health * bookBy.health) - 1), Math.abs(book.attacks[1].hit / (bookPlain.attacks[1].hit * bookBy.bite) - 1));
  if (off > 1e-9) throw new Error(`${stage}: something is counted twice, or not at all`);
  onceEach.push({ stage, liveHealth: round(plain.health), withPoints: round(live.health), times: round(live.health / plain.health, 4), learnt: round(by.health, 4), bookHealth: round(bookPlain.health), bookWithPoints: round(book.health), bookTimes: round(book.health / bookPlain.health, 4), bookLearnt: round(bookBy.health, 4) });
}

write('progress', { study: 'Levels: what they come to, how long they take, old saves, and growing up against levels', says: 'Three level systems, the XP there is, what a save keeps when the rules change, and a young one of a high level against an adult of level 1.', hypothetical: ['any fight between two ants', 'points in Bite and Stamina', 'levels of anybody but a player', 'how much XP an hour brings'], battlesPerMatchup: BATTLES, rules: { live: {}, workbook: WAKES } },
  { levels, recruited, content, hours, worms, saves, stages, onceEach },
  { guesses: { wormsAnHour: [FEW, MANY], questsAnHour: QUESTS, questPaysShareOfNextLevel: SHARE, xpOfOneWorm: WORM, growMinutes: needs.growMinutes }, points: growth.points });
