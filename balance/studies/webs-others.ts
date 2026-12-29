/**
 * THE OTHER SPIDERS IN THEIR WEBS, played out like the black widow (`webs-arena.ts`; hers is `webs.ts`). `npx vite-node balance/studies/webs-others.ts orb-weaver`, some two minutes for each. A second number is how many times each is played, for a quick look: then
 * nothing is written down.
 *
 * INTO A LOOSE WEB somebody gets on her wings or with a leap off the stone it hangs on, right through the middle of it: nobody walks into one on the ground, it hangs too high.
 *
 *   aims      what was asked for, and whether it comes out like that
 *   alone     every caste and stage from the hatchling on, alone, and each way to play it
 *   hunger    how much it matters how hungry the spider is
 *   fights    those who come for the spider: one, two and three of them
 *   levels    the same web with a spider of a higher level in it, her points dealt as the game deals them
 *   worth     what there is to learn from her, against the worm's XP for each bite
 *
 * `clean`: she is out and away before the spider has got at her at all. `dead`: the first of them is. `hung`: after a minute and a half she is in there still. The rest got out with silk round her or bitten.
 *
 * HOW SOMEBODY PLAYS IT is a guess (`Plays`), and so is how soon she knows what has happened to her. Whoever gets through without touching a thread isn't counted.
 */
import { mulberry32 } from '../../src/engine/world/random';
import { ABILITIES } from '../../src/game/abilities/table';
import type { AntKindId } from '../../src/game/ants/kinds';
import type { HunterStats } from '../../src/game/hunters/mind/contract';
import { MINDS } from '../../src/game/hunters/mind/numbers';
import { STAGES, type StageId } from '../../src/game/life/growth';
import type { Pattern } from '../../src/game/webs/contract';
import { SNARE } from '../../src/game/webs/snare';
import { deal } from '../../src/game/wild/being';
import { statsOf } from '../../src/game/wild/numbers';
import { CREATURES, eligible } from '../../src/game/wild/species';
import { caught, type CaughtOptions, type Plays, type Result, type Role } from './webs-arena';
import { write, type Row } from './write';

interface About {
  readonly name: string;
  readonly pattern: Pattern;
  /** Whom she catches first of all, and how somebody comes for her. */
  readonly prey: readonly [AntKindId, string];
  readonly comes: Plays;
  /** When she is out: 0 the darkest night .. 1 broad day. */
  readonly light: number;
}
const ABOUT = {
  'orb-weaver': { name: 'orb weaver', pattern: 'wheel', prey: ['flyer', 'Flyer'], comes: 'hovers', light: 1 },
  'cellar-spider': { name: 'cellar spider', pattern: 'loose', prey: ['worker', 'Worker'], comes: 'hovers', light: 0 },
} as const satisfies Partial<Record<string, About>>;
type Other = keyof typeof ABOUT;

const [wanted = 'orb-weaver', often] = process.argv.slice(2);
if (!(wanted in ABOUT)) throw new Error(`${wanted}: one of ${Object.keys(ABOUT).join(', ')}`);
const SPECIES = wanted as Other, { name: NAME, pattern, prey: [KIND, CASTE], comes: COMES, light }: About = ABOUT[SPECIES];
const MANY = Number(often ?? 100), FEWER = Math.ceil(MANY / 2), HUNGRY = 0.7, HERS: CaughtOptions = { species: SPECIES, pattern, light };

const share = (all: readonly Result[], is: (r: Result) => boolean): number => Math.round((100 * all.filter(is).length) / Math.max(1, all.length));
const mean = (all: readonly Result[], of: (r: Result) => number): number => Math.round((10 * all.reduce((sum, r) => sum + of(r), 0)) / Math.max(1, all.length)) / 10;
const middle = (all: readonly number[]): number | null => {
  const sorted = all.filter(Number.isFinite).sort((a, b) => a - b);
  return sorted.length === 0 ? null : Math.round(10 * sorted[Math.floor(sorted.length / 2)]) / 10;
};
const told = (all: readonly Result[]) => ({
  clean: share(all, (r) => r.by === 'out' && r.silk === Infinity && r.bites === 0), out: share(all, (r) => r.by === 'out'), dead: share(all, (r) => r.by === 'dead'), hung: share(all, (r) => r.by === 'time'), beatsHer: share(all, (r) => r.by === 'won'),
  spiderComes: share(all, (r) => r.came), outAfter: middle(all.map((r) => r.out)), silkAfter: middle(all.map((r) => r.silk)), bittenAfter: middle(all.map((r) => r.bite)), soonestBite: middle([Math.min(...all.map((r) => r.bite))]), bitesTaken: mean(all, (r) => r.bites), plays: all.length,
});
type Told = ReturnType<typeof told>;
const line = (r: Row | Told): string => `clean ${String(r.clean).padStart(3)} %, out ${String(r.out).padStart(3)} %, dead ${String(r.dead).padStart(3)} %, hung ${String(r.hung).padStart(3)} %, out after ${r.outAfter ?? '-'} s, silk after ${r.silkAfter ?? '-'}, bitten after ${r.bittenAfter ?? '-'} (soonest ${r.soonestBite ?? '-'})`;

const CASTES: readonly (readonly [AntKindId, string])[] = [['worker', 'Worker'], ['soldier', 'Soldier'], ['flyer', 'Flyer']];
const WAYS: readonly (readonly [Plays, string])[] = [
  ['calm', 'bites the threads and keeps still'], ['struggles', 'holds the button'], ['learns', 'holds the button until there is silk, then bites'], ['heeds', 'pulls now and then until the spider’s first sign, then in earnest'], ['brave', 'holds the button, and bites the spider when she is there'],
  ['wild', 'hammers on the button'],
];
const lone = (kind: AntKindId, stage: StageId, plays: Plays, options: CaughtOptions = {}, many = MANY): Told => told(caught([{ kind, stage, plays }], many, { ...HERS, ...options }));
const fight = (kind: AntKindId, many: number, options: CaughtOptions = {}): Row => {
  const all = caught(Array.from({ length: many }, (): Role => ({ kind, plays: COMES })), FEWER, { ...HERS, hunger: HUNGRY, most: 240, ...options }), win = share(all, (r) => r.by === 'won'), lose = share(all, (r) => r.by === 'dead'), kept = share(all, (r) => r.by === 'kept');
  return {
    theyWin: win, sheKeepsAway: kept, theyLose: lose, neither: Math.max(0, 100 - win - lose - kept), seconds: middle(all.map((r) => r.seconds)), lostOfThem: mean(all, (r) => r.left.filter((left) => left <= 0).length), spiderLeft: Math.round(mean(all, (r) => 100 * r.foeLeft)), bitesAtHer: mean(all, (r) => r.struck),
    bitesTheFirstTook: mean(all, (r) => r.bites), plays: all.length,
  };
};
const fightLine = (r: Row): string => `win ${String(r.theyWin).padStart(3)} %, she keeps away ${String(r.sheKeepsAway).padStart(3)} %, lose ${String(r.theyLose).padStart(3)} %, neither ${String(r.neither).padStart(3)} %, ${r.seconds ?? '-'} s, ${r.bitesAtHer} bites at her, she has ${r.spiderLeft} % left`;
const say = (title: string, rows: readonly Row[], words: (r: Row) => string): void => {
  console.log(`\n${title}`);
  for (const r of rows) console.log(words(r));
};

// ---- What was asked for: no bite without a sign, and whoever goes at the first sign gets away more often than not. A hatchling may well be in danger, a grown one who keeps her nerve hardly is. ----

const OTHER: readonly [AntKindId, string] = KIND === 'worker' ? ['flyer', 'Flyer'] : ['worker', 'Worker'];
const grown = Object.fromEntries(WAYS.map(([plays]) => [plays, lone(KIND, 'adult', plays)])) as Record<Plays, Told>, hatchling = lone('worker', 'hatchling', 'struggles');
const aims: Row[] = [
  { what: `a grown ${CASTE} keeps her nerve and bites`, aim: 'nearly always out', met: grown.calm.out >= 85, ...grown.calm },
  { what: `a grown ${CASTE} holds the button`, aim: 'mostly out', met: grown.struggles.out >= 70, ...grown.struggles },
  { what: `a grown ${CASTE} minds only the spider’s first sign`, aim: 'gets away more often than not', met: grown.heeds.out > 50, ...grown.heeds },
  { what: `a grown ${OTHER[1]} minds only the spider’s first sign`, aim: 'gets away more often than not', ...((all) => ({ met: all.out > 50, ...all }))(lone(OTHER[0], 'adult', 'heeds')) },
  { what: 'a hatchling struggles', aim: 'in danger, and yet out more often than not', met: hatchling.out > 50, ...hatchling },
];
say('WHAT WAS ASKED FOR', aims, (r) => `${r.met === true ? 'met   ' : 'MISSED'} ${String(r.what).padEnd(56)} ${String(r.aim).padEnd(44)} ${line(r)}`);

const alone: Row[] = [];
for (const [kind, caste] of CASTES) for (const { id: stage, name } of STAGES) for (const [plays, words] of WAYS) alone.push({ caste, stage: name, how: words, ...(kind === KIND && stage === 'adult' ? grown[plays] : lone(kind, stage, plays, {}, stage === 'adult' ? MANY : FEWER)) });
say('ALONE', alone, (r) => `${String(r.caste).padEnd(8)} ${String(r.stage).padEnd(11)} ${String(r.how).padEnd(62)} ${line(r)}`);

const hunger: Row[] = [];
for (const hungry of [0, 0.3, 0.6, 1]) for (const [plays, words] of WAYS.slice(0, 2)) hunger.push({ hunger: hungry, how: words, ...lone(KIND, 'adult', plays, { hunger: hungry }, FEWER) });
say('HOW HUNGRY SHE IS', hunger, (r) => `${String(r.hunger).padEnd(4)} ${String(r.how).padEnd(36)} she comes ${String(r.spiderComes).padStart(3)} %, ${line(r)}`);

const fights: Row[] = [];
for (const [kind, caste] of COMES === 'hovers' ? CASTES.slice(2) : CASTES) for (const n of [1, 2, 3]) fights.push({ who: `${n} grown ${caste}${n === 1 ? '' : 's'}`, ...fight(kind, n) });
say('THOSE WHO COME FOR HER', fights, (r) => `${String(r.who).padEnd(18)} ${fightLine(r)}`);

/** What one of that level has, her points dealt by lot. */
const strong = (level: number, seed: number): HunterStats => {
  const { health = 1, stamina = 1, bite = 1 } = statsOf({ species: SPECIES, level, size: 1, wild: deal(level - 1, eligible(SPECIES), mulberry32(seed)) });
  return { health, stamina, bite };
};
const levels: Row[] = [];
for (const level of [1, 10, 25, 50]) for (const [plays, words] of WAYS.slice(0, 4)) levels.push({ level, how: words, ...told(caught([{ kind: KIND, plays }], FEWER, (i) => ({ ...HERS, stats: strong(level, 31 * i + level) }))) });
say('HER LEVEL', levels, (r) => `level ${String(r.level).padEnd(3)} ${String(r.how).padEnd(62)} ${line(r)}`);

/** As with the others (`hunters.ts`): the worm's XP for each bite of a grown Worker it takes to bring her down by her health alone, and more for the danger. In the game some of them get into a soft spot, so what it gives is a little less. */
const WORM = { xp: CREATURES.earthworm.xp ?? 0, bites: Math.ceil((CREATURES.earthworm.stats.health?.base ?? 0) / (ABILITIES.bite.damage ?? 1)) }, DANGER = 1.25;
const { stats, mends, xp } = CREATURES[SPECIES], takes = Math.ceil((stats.health?.base ?? 0) / (ABILITIES.bite.damage ?? 1)), even = (takes * WORM.xp) / WORM.bites;
const worth: Row[] = [{ animal: SPECIES, bitesItTakes: takes, atTheWormsRate: Math.round(even), forTheDanger: DANGER, xp: Math.round((even * DANGER) / 10) * 10, inTheGame: xp ?? 0 }];
say('WORTH', worth, (r) => `${r.animal}: ${r.bitesItTakes} bites of a grown Worker. At the worm's ${WORM.xp} XP for ${WORM.bites} bites that is ${r.atTheWormsRate}, with ${Math.round(100 * (DANGER - 1))} % more for the danger ${r.xp}, and the game gives ${r.inTheGame}`);

const { mind, attacks } = MINDS[SPECIES];
if (often === undefined) write(`webs-${SPECIES}`, {
  study: `In the web of the ${NAME}`, says: 'Real webs, what holds somebody in them, and the mind the spider has, on the ants’ own health, breath, reach and bites. How somebody plays it is a guess',
  hypothetical: ['how somebody plays it, and how soon she knows what has happened to her', 'that nobody comes to help', 'that the ground under the web is flat'], battlesPerMatchup: MANY,
}, { aims, alone, hunger, fights, levels, worth }, { playedWith: { mind, attacks, animal: { stats, mends }, snare: SNARE } });
