/**
 * THE WILD ONES BY THEIR LEVELS: what the points come to that a level gives, how the levels fall, and what that means for whoever goes hunting. `npx vite-node balance/studies/wild-deal.ts`
 *
 * POINTS DEALT BY CHANCE AGAINST ONE PERCENT A LEVEL.
 * The report's plan was flat: every wild animal has 1 % more health and bite for each level above the first (`proposed.json`, `levels.wild`). What Joshua and ChatGPT want instead (2026-12-28) is a point a level, dealt by chance among the stats its
 * species has. ONE OR THE OTHER, NEVER BOTH. So that the change is one of character and not of strength, a point has to be worth as many percent as there are stats it could have gone to: with three of them each gets a third of the points, at 3 % a point.
 *
 * `dealt`    what they come to, by level: the mean, the middle eight of ten, and the luckiest and unluckiest of twenty thousand. `flat`: the old rule. `both`: what it would be by mistake, one on top of the other
 * `alike`    two of one kind and level against each other: does the better dealt one win, and is a dealt one as good as a flat one?
 * `breath`   what a point in stamina may be worth without making the dealt ones better than the flat ones
 * `groups`   how many ants the two take that are to fight back (step 6), by level. `smallest`: the first number of them that wins nine times out of ten
 * `alone`    the earthworm by the game's own numbers: how many bites one ant needs, and how much of her breath they take
 * `worms`    the same worm in the simulator against one to five
 * `xp`       what a bite is worth by the level of the worm, by how much more XP a level gives
 *
 * THE BANDS (approved by Joshua, 2026-12-28, for v3.0.83) go by how hard the region is: `levels` in `data/creatures.json`. Up to v3.0.82 half of all were under level 26, the same everywhere, and by a nest nobody was over 10 (`before`).
 *
 * `levels`   how they fall: real seats round the real nests, of every kind, in the three sorts of region and with the world's two other settings, against what the bands say. `kinds`: the mean, the middle and the strongest
 * `places`   what there was up to v3.0.82, by how far it was from a nest, and what there is now, by region
 * `hunts`    what a Worker who is growing up needs for a worm in the middle and for a mean one of each sort of region, and for one of level 150
 * `newcomer` how many of the worms she meets a young one brings down in one breath, before and now, and how many of them are strong
 * `pace`     what an hour of worms teaches, before and now: the way to the next one is as long as ever, and the worm at its end is worth more
 *
 * The points, the stats, the levels and the XP are asked of the game's own functions, so this is the game and no copy of it.
 *
 * HYPOTHETICAL: `alike`, `breath` and `groups`. The spider and the beetle are in the game since v3.0.83, but these are the workbook's fights and not the game's: there they leap, charge and are dodged. The simulator's worm doesn't know of the game's slower tempo
 * (`wormReaction`), so in `worms` it gets away sooner than it does in the game. GUESSED: how long the way to the next worm is (`WAYS`).
 */
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { mulberry32, stableSeed } from '../../src/engine/world/random';
import { CELL_SPAN, cellCentre } from '../../src/engine/world/objects/cells';
import { WILD } from '../../src/game/insects/wild';
import { ABILITIES } from '../../src/game/abilities/table';
import { biteOf } from '../../src/game/fight/prey';
import { startOf } from '../../src/game/life/growth';
import { insectName } from '../../src/game/life/names';
import { numberOf, STAMINA } from '../../src/game/life/stats';
import { NESTS } from '../../src/game/nest/catalog';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { beingOf, deal } from '../../src/game/wild/being';
import { levelAt, SPREADS, spreadOf } from '../../src/game/wild/levels';
import { statsOf, xpOf } from '../../src/game/wild/numbers';
import { CREATURE_KEYS, CREATURES, eligible, type CreatureKey } from '../../src/game/wild/species';
import { regionAt } from '../../src/game/world/regions';
import proposed from '../master/proposed.json';
import { battle, type Fighter, type Rules } from '../sim/battle';
import { BATTLES } from '../sim/many';
import type { AntCaste, SpeciesKey, StageKey } from '../sim/master';
import { rngOf, seedOf } from '../sim/rng';
import { liveWorm, workbookSheet, type Sheet } from '../sim/sheet';
import { bout, cut, madeWith, sheetOf } from './combat-kit';
import { raise, round, strengthOf, type Raise } from './progress-lib';
import { write, type Row } from './write';

const LEVELS = [1, 10, 25, 50, 100, 150] as const, MANY = 20_000;
/** Those that are to fight back, as the workbook has them. */
const FIGHTERS = { 'jumping-spider': 'spider.jumping', 'stag-beetle': 'beetle.stag' } as const satisfies Partial<Record<CreatureKey, SpeciesKey>>;
type FighterKey = keyof typeof FIGHTERS;
const KEYS = Object.keys(FIGHTERS) as FighterKey[];

// ---- What it comes to -----------------------------------------------------------------

const EACH = proposed.levels.wild.perLevel;
const flat = (level: number): Raise => ({ health: 1 + EACH * (level - 1), bite: 1 + EACH * (level - 1), stamina: 1 });
/** How many times as much as one of level 1 has, dealt by this chance. */
function dealt(species: CreatureKey, level: number, roll: () => number): Raise {
  const has = statsOf({ species, level, size: 1, wild: deal(level - 1, eligible(species), roll) }), one = statsOf({ species, level: 1, size: 1, wild: {} }), of = (id: 'health' | 'bite' | 'stamina'): number => (has[id] ?? 1) / (one[id] ?? 1);
  return { health: of('health'), bite: of('bite'), stamina: of('stamina') };
}
/** Of one that can't bite it is only how much it can take. */
const powerOf = (species: CreatureKey, by: Raise): number => (eligible(species).includes('bite') ? strengthOf(by) : by.health);
const rollOf = (name: string, i: number): (() => number) => mulberry32(stableSeed(seedOf(name), i, 0));
const at = (sorted: readonly number[], share: number): number => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))];

const deals: Row[] = [];
for (const species of ['earthworm', ...KEYS] as const) for (const level of LEVELS) {
  const all = Array.from({ length: MANY }, (_, i) => dealt(species, level, rollOf(`deal/${species}/${level}`, i))), rule = flat(level);
  const said = (what: string, of: (by: Raise) => number, was: number): void => {
    const v = all.map(of).sort((a, b) => a - b), mean = v.reduce((a, b) => a + b, 0) / MANY;
    deals.push({ species, level, what, flat: round(was), mean: round(mean, 3), ofFlatPercent: round((100 * mean) / was, 1), p10: round(at(v, 0.1)), p50: round(at(v, 0.5)), p90: round(at(v, 0.9)), unluckiest: round(v[0]), luckiest: round(v[MANY - 1]), both: round(mean * was) });
  };
  said('power', (by) => powerOf(species, by), powerOf(species, rule));
  for (const id of eligible(species)) if (id === 'health' || id === 'bite' || id === 'stamina') said(id, (by) => by[id], rule[id]);
}

// ---- Two of a kind ----------------------------------------------------------------------

const RULES: Partial<Rules> = { asleep: 'wakes', most: 900 };
const beast = (species: FighterKey, by: Raise, level: number): Fighter => ({ sheet: raise(workbookSheet({ species: FIGHTERS[species], rank: 'wild', level }), by, level) });
/** So many battles, each between two who are made for it. `score`: what the first of them gets, a draw being half; `seconds`: the median. */
function pairs(name: string, make: (i: number) => readonly [readonly Fighter[], readonly Fighter[]], battles = BATTLES): { readonly score: number; readonly seconds: number; readonly dead: number } {
  const from = seedOf(name), took: number[] = [];
  let score = 0, dead = 0;
  for (let i = 0; i < battles; i += 1) {
    const [a, b] = make(i), r = battle(a, b, rngOf(from + Math.imul(i, 2654435761)), RULES);
    score += r.won === 0 ? 1 : r.won === null ? 0.5 : 0;
    took.push(r.seconds);
    if (r.won === 0) dead += r.sides[0].dead + r.sides[0].asleep;
  }
  took.sort((a, b) => a - b);
  return { score: cut((100 * score) / battles), seconds: cut(at(took, 0.5)), dead: cut(dead / Math.max(1, score), 2) };
}

const alike: Row[] = [];
for (const species of KEYS) for (const level of LEVELS) {
  const name = `alike/${species}/${level}`, two = (i: number): [Raise, Raise] => [dealt(species, level, rollOf(name, 2 * i)), dealt(species, level, rollOf(name, 2 * i + 1))];
  const sorted = Array.from({ length: 2001 }, (_, i) => dealt(species, level, rollOf(`${name}/ranks`, i))).sort((a, b) => strengthOf(a) - strengthOf(b)), rank = (share: number): Raise => sorted[Math.floor(share * 2000)];
  const better = pairs(`${name}/better`, (i) => { const [a, b] = two(i).sort((x, y) => strengthOf(y) - strengthOf(x)); return [[beast(species, a, level)], [beast(species, b, level)]]; });
  const best = pairs(`${name}/best`, () => [[beast(species, rank(0.9), level)], [beast(species, rank(0.1), level)]]), old = pairs(`${name}/flat`, (i) => [[beast(species, two(i)[0], level)], [beast(species, flat(level), level)]], 4 * BATTLES);
  alike.push({ species, level, betterDealtWinsPercent: better.score, p90AgainstP10Percent: best.score, dealtAgainstFlatPercent: old.score, seconds: old.seconds });
}

const breath: Row[] = [];
for (const species of KEYS) for (const each of [0, 0.01, 0.02, 0.03]) for (const level of [50, 100, 150]) {
  const own = CREATURES[species].stats.stamina?.each ?? 0, name = `breath/${species}/${each}/${level}`;
  const r = pairs(name, (i) => { const by = dealt(species, level, rollOf(name, i)); return [[beast(species, { ...by, stamina: 1 + (own > 0 ? (by.stamina - 1) / own : 0) * each }, level)], [beast(species, flat(level), level)]]; }, 4 * BATTLES);
  breath.push({ species, pointInStamina: each, level, dealtAgainstFlatPercent: r.score, inTheGameNow: each === own });
}

// ---- How many it takes --------------------------------------------------------------------

/** Ants that take none of its breath, as the report wants it for whatever fights back: else a crowd simply tires it out. */
const antOf = (caste: AntCaste): Sheet => { const s = sheetOf('workbook neutral', { caste }); return { ...s, attacks: s.attacks.map((a) => ({ ...a, saps: 0, effects: a.effects.filter((e) => e.effect !== 'fatigue') })) }; };
const TRIED: Readonly<Record<'worker' | 'soldier', number>> = { worker: 14, soldier: 9 };
const groups: Row[] = [], smallest: Row[] = [];
for (const species of KEYS) for (const caste of ['worker', 'soldier'] as const) for (const level of LEVELS) for (const rule of ['dealt', 'flat'] as const) {
  const ant: Fighter = { sheet: antOf(caste) }, mine: { n: number; wins: number; dead: number; seconds: number }[] = [];
  for (let n = 1; n <= TRIED[caste]; n += 1) {
    const name = `groups/${species}/${caste}/${level}/${rule}/${n}`, ants = Array.from({ length: n }, () => ant);
    const { score, dead, seconds } = pairs(name, (i) => [ants, [beast(species, rule === 'flat' ? flat(level) : dealt(species, level, rollOf(name, i)), level)]], 500);
    mine.push({ n, wins: score, dead, seconds });
    groups.push({ species, caste, level, rule, ants: n, winsPercent: score, lostPerWin: score === 0 ? null : dead, secondsMedian: seconds });
    if (score >= 99) break;
  }
  const nine = mine.find((r) => r.wins >= 90);
  smallest.push({ species, caste, level, rule, triedUpTo: TRIED[caste], oneAloneWinsPercent: mine[0].wins, nineOfTen: nine?.n ?? null, lostPerWin: nine?.dead ?? null, secondsMedian: nine?.seconds ?? null });
}

// ---- The earthworm of the game ----------------------------------------------------------------

const { bite } = ABILITIES, COSTS = bite.stamina ?? 1, WAITS = bite.cooldown ?? 0, IN_ONE_BREATH = Math.floor((1 - (bite.needs ?? 0)) / COSTS) + 1;
const [least, most] = WILD.earthworm.lengthRangeMm.map((mm) => mm / WILD.earthworm.lengthMm);
/** The mean one of this level: every point it has goes to its health, so it is what any of them has. */
const healthOf = (level: number, size: number): number => statsOf({ species: 'earthworm', level, size, wild: { health: level - 1 } }).health ?? 0;
const bitesOf = (caste: AntCaste, stage: StageKey, level: number, size: number): number => Math.ceil(healthOf(level, size) / biteOf({ kind: caste, growth: startOf(stage) }));
const alone: Row[] = [];
for (const caste of ['worker', 'soldier', 'flyer'] as const) for (const stage of ['hatchling', 'juvenile', 'adult'] as const) for (const level of LEVELS) for (const [who, size] of [['smallest', least], ['mean', 1], ['biggest', most]] as const) {
  const bites = bitesOf(caste, stage, level, size);
  alone.push({ caste, stage, level, worm: who, size: round(size), health: Math.round(healthOf(level, size)), bites, ofABreathPercent: Math.round(100 * bites * COSTS), inOneBreath: bites <= IN_ONE_BREATH, secondsOfBiting: round(bites * WAITS, 0) });
}

const worms: Row[] = [];
for (const caste of ['worker', 'soldier'] as const) for (const level of LEVELS) for (const n of [1, 2, 3, 5]) {
  const by = { health: healthOf(level, 1) / healthOf(1, 1), bite: 1, stamina: 1 }, r = bout(`wild-deal worm ${caste} ${level} ${n}`, Array.from({ length: n }, () => ({ sheet: sheetOf('live', { caste }) })), [{ sheet: raise(liveWorm(1), by, level) }], { multipliers: false });
  worms.push({ caste, level, ants: n, killedPercent: cut(r.wins - r.byFlight), gotAwayPercent: r.byFlight, secondsMedian: r.seconds, breathLeft: r.stamina });
}

// ---- How the levels fall ------------------------------------------------------------------------------

/** The three sorts of region, as `world/regions.ts` numbers them from 1. */
const REGION_SORTS = ['easy', 'middling', 'hard'] as const;
/** The squares within 320 m of any nest, which is where players are: how far their middle is from the nearest one, m, and how hard the region is. */
const squares = new Map<string, { readonly x: number; readonly z: number; readonly metres: number; readonly difficulty: number }>();
for (const { at: nest } of NESTS) {
  const cx = Math.floor(nest.wx / CELL_SPAN), cz = Math.floor(nest.wz / CELL_SPAN), far = Math.ceil((320 * 100) / CELL_SPAN);
  for (let x = cx - far; x <= cx + far; x += 1) for (let z = cz - far; z <= cz + far; z += 1) {
    if (squares.has(`${x},${z}`)) continue;
    const middle = cellCentre({ cx: x, cz: z }), metres = Math.min(...NESTS.map((n) => Math.hypot(n.at.wx - middle.wx, n.at.wz - middle.wz))) / 100;
    if (metres < 320) squares.set(`${x},${z}`, { x, z, metres, difficulty: regionAt(middle).difficulty });
  }
}
const mean = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0) / all.length;
const levels: Row[] = [], kinds: Row[] = [];
for (const [id, bands] of Object.entries(SPREADS)) for (const species of CREATURE_KEYS) {
  const sort = (REGION_SORTS as readonly string[]).indexOf(id), wildSpread = sort >= 0 ? 1 : id === 'alike' ? 2 : 3, there = [...squares.values()].filter(({ difficulty }) => sort < 0 || difficulty === sort + 1);
  const all = there.flatMap(({ x, z }) => [0, 1].map((n) => beingOf(WORLD_SEED, insectName(species, x, z, n), 0, { ...DEFAULT_SETTINGS, wildSpread })?.level ?? 0)).sort((a, b) => a - b), sum = bands.reduce((n, { share }) => n + share, 0);
  bands.forEach(({ to, share }, k) => {
    const from = k === 0 ? 1 : bands[k - 1].to + 1;
    levels.push({ spread: id, species, from, to, meantPercent: cut((100 * share) / sum), foundPercent: cut((100 * all.filter((l) => l >= from && l <= to).length) / all.length, 2) });
  });
  kinds.push({ spread: id, species, seats: all.length, mean: cut(mean(all)), middle: at(all, 0.5), topTenthFrom: at(all, 0.9), over100Percent: cut((100 * all.filter((l) => l > 100).length) / all.length), highest: all[all.length - 1] });
}

/** HOW IT WAS UP TO v3.0.82, to hold the bands against: six parts of 25 levels, each with half as many as the one below it, and nobody over level 10 within 20 m of a nest. From there the highest went up evenly, to 150 at 160 m. */
const WAS = { parts: [32, 16, 8, 4, 2, 1], home: 10, calm: 20, wild: 160 } as const;
function before(rank: number, metres: number): number {
  const highest = Math.round(WAS.home + (150 - WAS.home) * Math.min(1, Math.max(0, (metres - WAS.calm) / (WAS.wild - WAS.calm))));
  let left = rank * WAS.parts.reduce((a: number, b) => a + b, 0), i = 0;
  while (i < WAS.parts.length - 1 && left >= WAS.parts[i]) left -= WAS.parts[i++];
  return 1 + Math.min(highest - 1, Math.floor(((i + Math.min(1, left / WAS.parts[i])) / WAS.parts.length) * highest));
}
/** So many ranks, all alike far apart, whichever way they are put beside something else. */
const RANKS = 20_000, ranks = Array.from({ length: RANKS }, (_, i) => (i * 0.6180339887498949) % 1);
const levelsNow = REGION_SORTS.map((_, i) => ranks.map((rank) => levelAt(rank, 1, 150, spreadOf(DEFAULT_SETTINGS, i + 1))));
/** Places as far from a nest as this, and the level each rank had at one of them after the other. */
const RINGS = [[0, 20], [20, 40], [40, 80], [80, 160], [160, 320]] as const;
const levelsBefore = ([from, to]: readonly [number, number]): readonly number[] => { const there = [...squares.values()].map(({ metres }) => metres).filter((m) => m >= from && m < to); return ranks.map((rank, i) => before(rank, there[(i * 7919) % there.length])); };

const places: Row[] = [];
const placed = (when: string, where: string, all: readonly number[]): void => {
  const sorted = [...all].sort((a, b) => a - b), share = (from: number, to: number): number => cut((100 * sorted.filter((l) => l >= from && l <= to).length) / sorted.length);
  places.push({ when, where, mean: cut(mean(sorted)), middle: at(sorted, 0.5), highest: sorted[sorted.length - 1], to50: share(1, 50), to90: share(51, 90), to110: share(91, 110), to130: share(111, 130), to150: share(131, 150) });
};
for (const ring of RINGS) placed('up to v3.0.82', `${ring[0]}-${ring[1]} m from a nest`, levelsBefore(ring));
REGION_SORTS.forEach((sort, i) => placed('now', `${sort} region`, levelsNow[i]));

// ---- What a worm takes, and what it teaches ------------------------------------------------------------

/** s: she stands at it and bites for as long as it takes. A bite takes some of her breath, standing gives some back all the while, and without enough of it she waits. What the worm does (it throws her off, it digs) comes on top. */
function secondsOf(caste: AntCaste, stage: StageKey, bites: number): number {
  const back = numberOf(caste, 'recovers', startOf(stage)) / STAMINA, least = bite.needs ?? 0;
  let breath = 1, seconds = 0;
  for (let i = 0; i < bites; i += 1) {
    const waits = Math.max(0, (least - breath) / back);
    breath = Math.min(1, breath + (waits + WAITS) * back) - COSTS;
    seconds += waits + WAITS;
  }
  return seconds;
}
const GROWING = ['juvenile', 'adolescent', 'adult'] as const satisfies readonly StageKey[], hunts: Row[] = [];
for (const stage of GROWING) {
  const hunt = (region: string, worm: string, level: number): void => {
    const bites = bitesOf('worker', stage, level, 1);
    hunts.push({ ant: `${stage} worker`, region, worm, level, health: Math.round(healthOf(level, 1)), bites, ofABreathPercent: Math.round(100 * bites * COSTS), seconds: round(secondsOf('worker', stage, bites), 0), xp: Math.round(xpOf({ species: 'earthworm', level, size: 1 })) });
  };
  hunt('any', 'weakest', 1);
  REGION_SORTS.forEach((sort, i) => { hunt(sort, 'in the middle', at([...levelsNow[i]].sort((a, b) => a - b), 0.5)); hunt(sort, 'mean', Math.round(mean(levelsNow[i]))); });
  hunt('any', 'strongest', 150);
}

/** Real worms, for how long they are: that has nothing to do with their level. */
const sizes = [...squares.values()].slice(0, 5000).map(({ x, z }) => beingOf(WORLD_SEED, insectName('earthworm', x, z, 0), 0, DEFAULT_SETTINGS)?.size ?? 1);
const meets = (all: readonly number[], stage: StageKey): { readonly bites: readonly number[]; readonly seconds: number; readonly xp: number } => {
  const bites = all.map((level, i) => bitesOf('worker', stage, level, sizes[i % sizes.length]));
  return { bites, seconds: mean(bites.map((n) => secondsOf('worker', stage, n))), xp: mean(all.map((level, i) => xpOf({ species: 'earthworm', level, size: sizes[i % sizes.length] }))) };
};
const WHERE: readonly (readonly [when: string, where: string, all: readonly number[]])[] = [
  ['up to v3.0.82', 'by a nest', levelsBefore([0, 20])], ['up to v3.0.82', '40 to 80 m from it', levelsBefore([40, 80])], ['up to v3.0.82', '160 m and more', levelsBefore([160, 320])], ...REGION_SORTS.map((sort, i) => ['now', `${sort} region`, levelsNow[i]] as const),
];
const newcomer: Row[] = [], pace: Row[] = [];
for (const stage of ['hatchling', 'juvenile', 'adolescent', 'adult'] as const) for (const [when, where, all] of WHERE) {
  const bites = [...meets(all, stage).bites].sort((a, b) => a - b), over = (l: number): number => cut((100 * all.filter((v) => v > l).length) / all.length);
  newcomer.push({ ant: `${stage} worker`, when, where, meanLevel: cut(mean(all)), over50Percent: over(50), over100Percent: over(100), bitesMiddle: at(bites, 0.5), bitesP90: at(bites, 0.9), bitesMost: bites[bites.length - 1], inOneBreathPercent: cut((100 * bites.filter((b) => b <= IN_ONE_BREATH).length) / bites.length) });
}
/** GUESS: the way from one worm to the next, s, for somebody who does nothing else: 20 or 6 worms an hour is what `progress.ts` guessed when all of them were of level 1 and took a grown Worker 8 s. */
const WAYS = [170, 590] as const;
for (const stage of GROWING) {
  const rows = WHERE.map(([when, where, all]) => { const { seconds, xp, bites } = meets(all, stage); return { when, where, seconds, xp, bites: mean(bites), hour: WAYS.map((way) => (3600 / (way + seconds)) * xp) }; }), [nest] = rows;
  // `times…`: against a worm hunter by a nest as it was up to v3.0.82.
  for (const { when, where, seconds, xp, bites, hour } of rows) pace.push({ ant: `${stage} worker`, when, where, bites: cut(bites), seconds: cut(seconds), xpAWorm: cut(xp), xpAnHourAt20: Math.round(hour[0]), xpAnHourAt6: Math.round(hour[1]), timesAt20: round(hour[0] / nest.hour[0]), timesAt6: round(hour[1] / nest.hour[1]) });
}

const xp: Row[] = [];
for (const each of [0, 0.01, 0.02, 0.1]) for (const level of LEVELS) {
  const learns = (xpOf({ species: 'earthworm', level: 1, size: 1 })) * (1 + each * (level - 1)), bites = bitesOf('worker', 'adult', level, 1);
  xp.push({ morePerLevel: each, level, xp: round(learns, 0), bites, xpPerHealth: round(learns / healthOf(level, 1), 3), ofLevel1Percent: Math.round((100 * learns * healthOf(1, 1)) / (healthOf(level, 1) * xpOf({ species: 'earthworm', level: 1, size: 1 }))), inTheGameNow: Math.abs(learns - xpOf({ species: 'earthworm', level, size: 1 })) < 0.01 });
}

write('wild-deal', {
  study: 'The wild ones by their levels: points dealt by chance, how the levels fall, and what that means for a hunter',
  says: 'What a wild animal has by its level when each level gives one point, dealt by chance among the stats of its species, against the flat rule of 1 % a level. All in times what one of level 1 has. `power`: the root of health × bite, and of the worm, which can’t bite, its health. `both` is what must never be: one on top of the other. And how the levels fall by Joshua’s bands in an easy, a middling and a hard region (v3.0.83), against how they fell before, and what a Worker needs for a worm of such a level.',
  hypothetical: ['`alike`, `breath`, `groups` and `smallest`: the workbook’s fights on the workbook’s scale, not how spider and beetle fight in the game', '`pace`: how long the way from one worm to the next is'], battlesPerMatchup: BATTLES, rules: RULES,
}, { dealt: deals, alike, breath, smallest, groups, alone, worms, xp, levels, kinds, places, hunts, newcomer, pace }, { flat: EACH, animals: MANY, rows: Object.fromEntries((['earthworm', ...KEYS] as const).map((key) => [key, CREATURES[key].stats])), spreads: SPREADS, way: WAYS, madeWith: madeWith() });
