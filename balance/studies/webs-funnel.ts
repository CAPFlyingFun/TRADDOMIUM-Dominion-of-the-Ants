/**
 * THE GRASS SPIDER ON HER SHEET, played out (`funnel-arena.ts`). `npx vite-node balance/studies/webs-funnel.ts`, some two minutes. A number is how many times each is played, for a quick look: then nothing is written down.
 *
 *   aims      what was asked for, and whether it comes out like that
 *   alone     hatchling and grown Worker, Soldier and Flyer, alone, and each way to play it
 *   hunger    how much it matters how hungry the spider is
 *   flyers    a Flyer who has flown into the threads over the sheet
 *   fights    those who come for the spider and stay on her sheet: one, two and three of them
 *   levels    the same sheet with a spider of a higher level on it, her points dealt as the game deals them
 *   worth     what there is to learn from her, against the worm's XP for each bite
 *
 * `clean`: she is off the sheet and was never bitten. `off`: she is off it alive. `dead`: she isn't. `on`: after two minutes she is on it still.
 *
 * HOW SOMEBODY PLAYS IT is a guess (`Walks`), and so is how soon she has understood a sign. Everybody has stepped onto the rim and wants across, as one who hasn't seen what it is.
 */
import { mulberry32 } from '../../src/engine/world/random';
import { ABILITIES } from '../../src/game/abilities/table';
import type { AntKindId } from '../../src/game/ants/kinds';
import type { HunterStats } from '../../src/game/hunters/mind/contract';
import { MINDS } from '../../src/game/hunters/mind/numbers';
import type { StageId } from '../../src/game/life/growth';
import { deal } from '../../src/game/wild/being';
import { statsOf } from '../../src/game/wild/numbers';
import { CREATURES, eligible } from '../../src/game/wild/species';
import { onSheet, SHEET, type Result, type SheetOptions, type Walker, type Walks } from './funnel-arena';
import { write, type Row } from './write';

const SPECIES = 'grass-spider', [often] = process.argv.slice(2), MANY = Number(often ?? 100), FEWER = MANY, HUNGRY = 0.7, LONG = 120;

const share = (all: readonly Result[], is: (r: Result) => boolean): number => Math.round((100 * all.filter(is).length) / Math.max(1, all.length));
const mean = (all: readonly Result[], of: (r: Result) => number): number => Math.round((10 * all.reduce((sum, r) => sum + of(r), 0)) / Math.max(1, all.length)) / 10;
const middle = (all: readonly number[]): number | null => {
  const sorted = all.filter(Number.isFinite).sort((a, b) => a - b);
  return sorted.length === 0 ? null : Math.round(10 * sorted[Math.floor(sorted.length / 2)]) / 10;
};
const told = (all: readonly Result[]) => ({
  clean: share(all, (r) => r.by === 'off' && r.bites === 0), off: share(all, (r) => r.by === 'off'), dead: share(all, (r) => r.by === 'dead'), on: share(all, (r) => r.by === 'time'),
  spiderComes: share(all, (r) => r.came), bitten: share(all, (r) => r.bites > 0), bittenTwice: share(all, (r) => r.bites > 1), signAfter: middle(all.map((r) => r.sign)), bittenAfter: middle(all.map((r) => r.bite)), soonestBite: middle([Math.min(...all.map((r) => r.bite))]),
  leastFromSignToBite: middle([Math.min(...all.map((r) => r.bite - r.sign).filter(Number.isFinite))]), offAfter: middle(all.filter((r) => r.by === 'off').map((r) => r.seconds)), healthLeft: Math.round(mean(all, (r) => 100 * r.left[0])), plays: all.length,
});
type Told = ReturnType<typeof told>;
const line = (r: Row | Told): string => `clean ${String(r.clean).padStart(3)} %, off ${String(r.off).padStart(3)} %, dead ${String(r.dead).padStart(3)} %, on ${String(r.on).padStart(3)} %, she comes ${String(r.spiderComes).padStart(3)} %, bitten ${String(r.bitten).padStart(3)} % (twice ${String(r.bittenTwice).padStart(2)}), first bite after ${r.bittenAfter ?? '-'} s (soonest ${r.soonestBite ?? '-'}, ${r.leastFromSignToBite ?? '-'} after her sign), ${r.healthLeft} % left`;

const CASTES: readonly (readonly [AntKindId, string])[] = [['worker', 'Worker'], ['soldier', 'Soldier'], ['flyer', 'Flyer']], STAGES: readonly (readonly [StageId, string])[] = [['hatchling', 'hatchling'], ['adult', 'grown']];
const WAYS: readonly (readonly [Walks, string])[] = [
  ['crosses', 'walks on across it, whatever happens'], ['runs', 'runs for the nearest rim at her sign'], ['sidesteps', 'steps out of her line as she rushes, then makes for the rim'], ['punishes', 'steps aside, and bites her end while she stands there'],
  ['creeps', 'creeps across at a third of her pace'], ['freezes', 'keeps still whenever the spider turns to her'],
];
const lone = (kind: AntKindId, stage: StageId, plays: Walks, options: SheetOptions = {}, many = MANY): Told => told(onSheet([{ kind, stage, plays }], many, { hunger: HUNGRY, most: LONG, ...options }));
const say = (title: string, rows: readonly Row[], words: (r: Row) => string): void => {
  console.log(`\n${title}`);
  for (const r of rows) console.log(words(r));
};

// ---- What was asked for: no bite without a sign, a grown one is hurt and not killed, whoever minds the sign mostly gets away, a hatchling is in danger, and there is a way across for whoever knows her. ----

const grown = Object.fromEntries(WAYS.map(([plays]) => [plays, lone('worker', 'adult', plays)])) as Record<Walks, Told>, hatchling = lone('worker', 'hatchling', 'crosses'), soldier = lone('soldier', 'adult', 'sidesteps');
const aims: Row[] = [
  { what: 'a grown Worker walks on across it', aim: 'bitten mostly, and never killed by one visit', met: grown.crosses.bitten >= 60 && grown.crosses.dead === 0, ...grown.crosses },
  { what: 'a grown Worker runs for the rim at her sign', aim: 'gets away unbitten more often than not', met: grown.runs.clean > 50, ...grown.runs },
  { what: 'a grown Worker steps out of her line', aim: 'nearly always unbitten', met: grown.sidesteps.clean >= 80, ...grown.sidesteps },
  { what: 'a grown Soldier steps out of her line', aim: 'nearly always unbitten', met: soldier.clean >= 80, ...soldier },
  { what: 'a grown Worker creeps across', aim: 'the spider never comes', met: grown.creeps.spiderComes <= 5, ...grown.creeps },
  { what: 'a hatchling Worker walks on across it', aim: 'in danger, and yet off it alive more often than not', met: hatchling.off > 50 && hatchling.bitten > 5, ...hatchling },
  { what: 'nobody is bitten out of the blue', aim: 'at least 1.2 s from her sign to her bite, everybody', met: Math.min(...Object.values(grown).map((r) => r.leastFromSignToBite ?? Infinity), hatchling.leastFromSignToBite ?? Infinity) >= 1.2, ...grown.crosses },
];
say('WHAT WAS ASKED FOR', aims, (r) => `${r.met === true ? 'met   ' : 'MISSED'} ${String(r.what).padEnd(46)} ${String(r.aim).padEnd(52)} ${line(r)}`);

const alone: Row[] = [];
for (const [kind, caste] of CASTES) for (const [stage, name] of STAGES) for (const [plays, words] of WAYS) alone.push({ caste, stage: name, how: words, ...(kind === 'worker' && stage === 'adult' ? grown[plays] : lone(kind, stage, plays, {}, stage === 'adult' ? MANY : FEWER)) });
say('ALONE', alone, (r) => `${String(r.caste).padEnd(8)} ${String(r.stage).padEnd(10)} ${String(r.how).padEnd(60)} ${line(r)}`);

const hunger: Row[] = [];
for (const hungry of [0, 0.3, 0.6, 1]) for (const [kind, stage, who] of [['worker', 'adult', 'grown Worker'], ['worker', 'hatchling', 'hatchling Worker']] as const) hunger.push({ hunger: hungry, who, ...lone(kind, stage, 'crosses', { hunger: hungry }, FEWER) });
say('HOW HUNGRY SHE IS (they walk on across it)', hunger, (r) => `${String(r.hunger).padEnd(4)} ${String(r.who).padEnd(18)} ${line(r)}`);

const flyers: Row[] = [];
for (const [plays, words] of [['lands', 'makes for the rim on foot, and is off when her wings open'], ['waits', 'keeps still until her wings open']] as const) flyers.push({ how: words, ...lone('flyer', 'adult', plays, {}, FEWER) });
say(`A FLYER IN THE THREADS OVER IT (her wings open again after ${SHEET.trips} s)`, flyers, (r) => `${String(r.how).padEnd(60)} ${line(r)}`);

const fights: Row[] = [];
for (const [kind, caste] of CASTES) for (const n of [1, 2, 3]) {
  const all = onSheet(Array.from({ length: n }, (): Walker => ({ kind, plays: 'fights' })), FEWER, { hunger: HUNGRY, most: 240 }), win = share(all, (r) => r.by === 'won'), lose = share(all, (r) => r.by === 'dead'), kept = share(all, (r) => r.by === 'kept');
  fights.push({
    who: `${n} grown ${caste}${n === 1 ? '' : 's'}`, theyWin: win, sheKeepsToHerFunnel: kept, theyLose: lose, neither: Math.max(0, 100 - win - lose - kept), seconds: middle(all.map((r) => r.seconds)), lostOfThem: mean(all, (r) => r.left.filter((left) => left <= 0).length),
    spiderLeft: Math.round(mean(all, (r) => 100 * r.foeLeft)), bitesAtHer: mean(all, (r) => r.struck), plays: all.length,
  });
}
say('THOSE WHO COME FOR HER AND STAY ON HER SHEET', fights, (r) => `${String(r.who).padEnd(18)} win ${String(r.theyWin).padStart(3)} %, she keeps to her funnel ${String(r.sheKeepsToHerFunnel).padStart(3)} %, lose ${String(r.theyLose).padStart(3)} %, neither ${String(r.neither).padStart(3)} %, ${r.seconds ?? '-'} s, ${r.bitesAtHer} bites at her, she has ${r.spiderLeft} % left`);

/** What one of that level has, her points dealt by lot. */
const strong = (level: number, seed: number): HunterStats => {
  const { health = 1, stamina = 1, bite = 1 } = statsOf({ species: SPECIES, level, size: 1, wild: deal(level - 1, eligible(SPECIES), mulberry32(seed)) });
  return { health, stamina, bite };
};
const levels: Row[] = [];
for (const level of [1, 10, 25, 50]) for (const [plays, words] of WAYS.slice(0, 3)) levels.push({ level, how: words, ...told(onSheet([{ kind: 'worker', plays }], FEWER, (i) => ({ hunger: HUNGRY, most: LONG, stats: strong(level, 31 * i + level) }))) });
say('HER LEVEL (a grown Worker)', levels, (r) => `level ${String(r.level).padEnd(3)} ${String(r.how).padEnd(60)} ${line(r)}`);

/** As with the others (`hunters.ts`): the worm's XP for each bite of a grown Worker it takes to bring her down by her health alone, and more for the danger. */
const WORM = { xp: CREATURES.earthworm.xp ?? 0, bites: Math.ceil((CREATURES.earthworm.stats.health?.base ?? 0) / (ABILITIES.bite.damage ?? 1)) }, DANGER = 1.25;
const { stats, mends, xp } = CREATURES[SPECIES], takes = Math.ceil((stats.health?.base ?? 0) / (ABILITIES.bite.damage ?? 1)), even = (takes * WORM.xp) / WORM.bites;
const worth: Row[] = [{ animal: SPECIES, bitesItTakes: takes, atTheWormsRate: Math.round(even), forTheDanger: DANGER, xp: Math.round((even * DANGER) / 10) * 10, inTheGame: xp ?? 0 }];
say('WORTH', worth, (r) => `${r.animal}: ${r.bitesItTakes} bites of a grown Worker. At the worm's ${WORM.xp} XP for ${WORM.bites} bites that is ${r.atTheWormsRate}, with ${Math.round(100 * (DANGER - 1))} % more for the danger ${r.xp}, and the game gives ${r.inTheGame}`);

const { mind, attacks } = MINDS[SPECIES];
if (often === undefined) write(`webs-${SPECIES}`, {
  study: 'On the sheet of the grass spider', says: 'Real funnel webs, the sheet as something to walk on, and the mind the spider has, on the ants’ own health, pace, breath and bites. How somebody plays it is a guess',
  hypothetical: ['how somebody plays it, and how soon she has understood a sign', 'that she is on the rim of the sheet to begin with, and wants across', 'that nobody comes to help, and nobody goes down the funnel after the spider', 'that the ground under the web is flat'], battlesPerMatchup: MANY,
}, { aims, alone, hunger, flyers, fights, levels, worth }, { playedWith: { mind, attacks, animal: { stats, mends }, sheet: SHEET } });
