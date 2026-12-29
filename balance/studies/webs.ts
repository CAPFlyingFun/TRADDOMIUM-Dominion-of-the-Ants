/**
 * GETTING CAUGHT IN A BLACK WIDOW'S WEB, played out fifty to a hundred times each (`webs-arena.ts`). `npx vite-node balance/studies/webs.ts`, about two minutes.
 *
 *   aims      what was asked for, and whether it comes out like that
 *   alone     every caste and stage from the hatchling on, alone, and each way to play it
 *   helped    a Worker of every stage with one and with three who come to help: friends who play as well as she does, or her guardians, who bite less often and less hard
 *   hunger    how much it matters how hungry the spider is, and what time of day it is
 *   fights    those who come for the spider: one, two and three of them, and how hungry she is
 *   levels    the same web with a spider of a higher level in it, her points dealt as the game deals them
 *   worth     what there would be to learn from her, against the worm's XP for each bite
 *
 * `clean`: she is out and away before the spider has thrown any silk. `dead`: the first of them is. `hung`: after a minute and a half she hangs there still. The rest got out with silk round her or bitten.
 *
 * HOW SOMEBODY PLAYS IT is a guess (`Plays`), and so is how soon she knows that she is stuck. In every row they walk straight on across the ground under the web as if they hadn't seen it. Whoever gets through without touching a thread isn't counted.
 *
 * HYPOTHETICAL: all of it. No web hangs in the game yet.
 */
import { mulberry32 } from '../../src/engine/world/random';
import { ABILITIES } from '../../src/game/abilities/table';
import type { AntKindId } from '../../src/game/ants/kinds';
import type { HunterStats } from '../../src/game/hunters/mind/contract';
import { MINDS } from '../../src/game/hunters/mind/numbers';
import { STAGES, type StageId } from '../../src/game/life/growth';
import { SNARE } from '../../src/game/webs/snare';
import { deal } from '../../src/game/wild/being';
import { statsOf } from '../../src/game/wild/numbers';
import { CREATURES, eligible } from '../../src/game/wild/species';
import { caught, type CaughtOptions, type Plays, type Result, type Role } from './webs-arena';
import { write, type Row } from './write';

const WIDOW = 'black-widow', MANY = 100, FEWER = 50;
/** So hungry is one in the fights: she comes, and isn't at the end of her strength. */
const HUNGRY = 0.7;

const share = (all: readonly Result[], is: (r: Result) => boolean): number => Math.round((100 * all.filter(is).length) / all.length);
const mean = (all: readonly Result[], of: (r: Result) => number, to = 10): number => Math.round((to * all.reduce((sum, r) => sum + of(r), 0)) / all.length) / to;
const middle = (all: readonly number[]): number | null => {
  const sorted = all.filter(Number.isFinite).sort((a, b) => a - b);
  return sorted.length === 0 ? null : Math.round(10 * sorted[Math.floor(sorted.length / 2)]) / 10;
};

interface Told { readonly clean: number; readonly dead: number; readonly hung: number; readonly row: Row }
/** What so many of these come to. */
function told(all: readonly Result[]): Told {
  const clean = share(all, (r) => r.by === 'out' && r.silk === Infinity), dead = share(all, (r) => r.by === 'dead'), hung = share(all, (r) => r.by === 'time');
  return {
    clean, dead, hung,
    row: { clean, dead, hung, spiderComes: share(all, (r) => r.came), outAfter: middle(all.map((r) => r.out)), silkAfter: middle(all.map((r) => r.silk)), bitesTaken: mean(all, (r) => r.bites), mostThreads: Math.max(...all.map((r) => r.threads)), plays: all.length },
  };
}
const say = (rows: readonly Row[], words: (r: Row) => string): void => { for (const r of rows) console.log(words(r)); };
const line = ({ clean, dead, hung, outAfter, silkAfter }: Row): string => `clean ${String(clean).padStart(3)} %, dead ${String(dead).padStart(3)} %, hung ${String(hung).padStart(3)} %, out after ${outAfter ?? '-'} s, silk after ${silkAfter ?? '-'} s`;
const between = (v: number, from: number, to: number): boolean => v >= from && v <= to;

const CASTES: readonly (readonly [AntKindId, string])[] = [['worker', 'Worker'], ['soldier', 'Soldier'], ['flyer', 'Flyer']];
const WAYS: readonly (readonly [Plays, string])[] = [
  ['calm', 'bites the threads and keeps still'], ['struggles', 'holds the button'], ['learns', 'holds the button until there is silk, then bites'], ['panics', 'bites until the spider is near, then hammers'], ['wild', 'hammers on the button'],
];

// ---- What was asked for ------------------------------------------------------------------------------

const lone = (kind: AntKindId, stage: StageId, plays: Plays, options: CaughtOptions = {}, many = MANY): Told => told(caught([{ kind, stage, plays }], many, options));
const fight = (kind: AntKindId, many: number, options: CaughtOptions = {}, plays = FEWER): Row => {
  const all = caught(Array.from({ length: many }, (): Role => ({ kind, plays: 'fights' })), plays, { hunger: HUNGRY, most: 240, ...options }), beaten = share(all, (r) => r.by === 'won'), dead = share(all, (r) => r.by === 'dead'), kept = share(all, (r) => r.by === 'kept');
  return {
    theyWin: beaten, sheKeepsToHerTent: kept, theyLose: dead, neither: 100 - beaten - dead - kept, seconds: middle(all.map((r) => r.seconds)), lostOfThem: mean(all, (r) => r.left.filter((left) => left <= 0).length), spiderLeft: Math.round(100 * mean(all, (r) => r.foeLeft, 1000)), bitesAtHer: mean(all, (r) => r.struck),
    bitesTheFirstTook: mean(all, (r) => r.bites), plays: all.length,
  };
};
const grown = Object.fromEntries(WAYS.map(([plays]) => [plays, lone('worker', 'adult', plays)])) as Record<Plays, Told>, hatchling = lone('worker', 'hatchling', 'struggles');
const fights3 = [1, 2, 3].map((n) => fight('worker', n));
const aims: Row[] = [
  { what: 'a grown Worker keeps her nerve and bites', aim: 'mostly out before the spider is there, a few dead', met: between(grown.calm.clean, 75, 95) && grown.calm.dead <= 10, ...grown.calm.row },
  { what: 'a grown Worker holds the button', aim: 'out in time half the time, dead one time in six or seven', met: between(grown.struggles.clean, 45, 65) && between(grown.struggles.dead, 8, 22), ...grown.struggles.row },
  { what: 'a grown Worker hammers on it', aim: 'clearly worse than either', met: grown.wild.clean <= 15 && grown.wild.dead > 2 * grown.struggles.dead, ...grown.wild.row },
  { what: 'a hatchling struggles', aim: 'in real danger', met: hatchling.dead >= 50, ...hatchling.row },
  { what: 'one grown Worker comes for her', aim: 'loses, about 0 %', met: (fights3[0].theyWin as number) <= 5, ...fights3[0] },
  { what: 'two grown Workers', aim: 'win, about 100 %', met: (fights3[1].theyWin as number) + (fights3[1].sheKeepsToHerTent as number) >= 90 && (fights3[1].theyLose as number) <= 3, ...fights3[1] },
  { what: 'three grown Workers', aim: 'win, about 100 %, or she won’t come out to them', met: (fights3[2].theyWin as number) + (fights3[2].sheKeepsToHerTent as number) >= 90 && (fights3[2].theyLose as number) <= 1, ...fights3[2] },
];
console.log('\nWHAT WAS ASKED FOR');
say(aims, (r) => `${r.met === true ? 'met   ' : 'MISSED'} ${String(r.what).padEnd(42)} ${String(r.aim).padEnd(58)} ${r.theyWin === undefined ? line(r) : `win ${r.theyWin} %, she keeps to her tent ${r.sheKeepsToHerTent} %, lose ${r.theyLose} %, ${r.seconds} s`}`);

// ---- Alone, and with help ------------------------------------------------------------------------------

const alone: Row[] = [];
for (const [kind, caste] of CASTES) for (const { id: stage, name } of STAGES) for (const [plays, words] of WAYS) alone.push({ caste, stage: name, how: words, ...(kind === 'worker' && stage === 'adult' ? grown[plays] : lone(kind, stage, plays, {}, FEWER)).row });
console.log('\nALONE');
say(alone, (r) => `${String(r.caste).padEnd(8)} ${String(r.stage).padEnd(11)} ${String(r.how).padEnd(48)} ${line(r)}`);

const helped: Row[] = [];
for (const { id: stage, name } of STAGES) for (const [plays, words] of WAYS.slice(0, 2)) for (const [company, many, guard] of [['a friend', 1, false], ['three friends', 3, false], ['one guardian', 1, true], ['three guardians', 3, true]] as const) {
  const she: Role = { kind: 'worker', stage, plays }, others = Array.from({ length: many }, (_, i): Role => ({ kind: guard && i === 0 ? 'soldier' : 'worker', plays: 'helps', guard, beside: true }));
  helped.push({ stage: name, how: words, company, ...told(caught([she, ...others], FEWER)).row });
}
console.log('\nWITH HELP');
say(helped, (r) => `${String(r.stage).padEnd(11)} ${String(r.how).padEnd(36)} ${String(r.company).padEnd(16)} ${line(r)}`);

// ---- How hungry she is, and when it is -------------------------------------------------------------------

const hunger: Row[] = [];
for (const light of [0, 1]) for (const hungry of [0, 0.2, 0.4, 0.6, 0.8, 1]) for (const [plays, words] of WAYS.slice(0, 2)) hunger.push({ time: light === 0 ? 'night' : 'day', hunger: hungry, how: words, ...lone('worker', 'adult', plays, { hunger: hungry, light }, FEWER).row });
console.log('\nHOW HUNGRY SHE IS');
say(hunger, (r) => `${String(r.time).padEnd(6)} ${String(r.hunger).padEnd(4)} ${String(r.how).padEnd(36)} she comes ${String(r.spiderComes).padStart(3)} %, ${line(r)}`);

// ---- Those who come for her ---------------------------------------------------------------------------------

const fights: Row[] = [];
for (const [kind, caste] of CASTES) for (const n of [1, 2, 3]) fights.push({ who: `${n} grown ${caste}${n === 1 ? '' : 's'}`, hunger: HUNGRY, ...(kind === 'worker' ? fights3[n - 1] : fight(kind, n)) });
for (const hungry of [0.35, 1]) for (const n of [1, 2]) fights.push({ who: `${n} grown Worker${n === 1 ? '' : 's'}`, hunger: hungry, ...fight('worker', n, { hunger: hungry }) });
console.log('\nTHOSE WHO COME FOR HER');
say(fights, (r) => `${String(r.who).padEnd(18)} hunger ${String(r.hunger).padEnd(4)} win ${String(r.theyWin).padStart(3)} %, she keeps to her tent ${String(r.sheKeepsToHerTent).padStart(3)} %, lose ${String(r.theyLose).padStart(3)} %, neither ${String(r.neither).padStart(3)} %; ${r.seconds} s, spider left ${r.spiderLeft} %`);

/** What one of that level has, her points dealt by lot. */
const strong = (level: number, seed: number): HunterStats => {
  const { health = 1, stamina = 1, bite = 1 } = statsOf({ species: WIDOW, level, size: 1, wild: deal(level - 1, eligible(WIDOW), mulberry32(seed)) });
  return { health, stamina, bite };
};
const levels: Row[] = [];
for (const level of [1, 10, 25, 50]) for (const [plays, words] of WAYS.slice(0, 3)) levels.push({ level, how: words, ...told(caught([{ kind: 'worker', plays }], FEWER, (i) => ({ stats: strong(level, 31 * i + level) }))).row });
console.log('\nHER LEVEL');
say(levels, (r) => `level ${String(r.level).padEnd(3)} ${String(r.how).padEnd(48)} ${line(r)}`);

// ---- What she is worth ------------------------------------------------------------------------------------------

/** As with the other two (`hunters.ts`): the worm's XP for each bite of a grown Worker it takes to bring her down, and more for the danger. */
const WORM = { xp: CREATURES.earthworm.xp ?? 0, bites: Math.ceil((CREATURES.earthworm.stats.health?.base ?? 0) / (ABILITIES.bite.damage ?? 1)) }, DANGER = 1.25;
const takes = Math.round(fights3.slice(0, 2).reduce((sum, r) => sum + ((r.bitesAtHer as number) * 100) / (100 - (r.spiderLeft as number)), 0) / 2), even = (takes * WORM.xp) / WORM.bites;
const worth: Row[] = [{ animal: WIDOW, bitesItTakes: takes, atTheWormsRate: Math.round(even), forTheDanger: DANGER, xp: Math.round((even * DANGER) / 10) * 10 }];
console.log('');
say(worth, (r) => `${r.animal}: ${r.bitesItTakes} bites of a grown Worker. At the worm's ${WORM.xp} XP for ${WORM.bites} bites that is ${r.atTheWormsRate}, and with ${Math.round(100 * (DANGER - 1))} % more for the danger ${r.xp}`);

const { stats, mends, armor } = CREATURES[WIDOW], { mind, attacks } = MINDS[WIDOW];
write('webs', {
  study: 'Caught in a black widow’s web', says: 'Real webs, what holds somebody in them, and the mind the spider will have, on the ants’ own health, breath, reach and bites. How somebody plays it is a guess',
  hypothetical: ['the webs and the spider, which hang nowhere in the game yet', 'how somebody plays it, and how soon she knows that she is stuck', 'that whoever helps gets hold of her however high she hangs', `the armor of ${armor ?? 0}, which isn’t counted here`], battlesPerMatchup: MANY,
}, { aims, alone, helped, hunger, fights, levels, worth }, { playedWith: { mind, attacks, animal: { stats, mends }, snare: SNARE } });
