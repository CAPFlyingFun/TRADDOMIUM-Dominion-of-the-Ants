/**
 * POINTS DEALT BY CHANCE AGAINST ONE PERCENT A LEVEL. `npx vite-node balance/studies/wild-deal.ts`
 *
 * The report's plan was flat: every wild animal has 1 % more health and bite for each level above the first (`proposed.json`, `levels.wild`). What Joshua and ChatGPT want instead (2026-12-28) is a point a level, dealt by chance among the stats its
 * species has. ONE OR THE OTHER, NEVER BOTH. So that the change is one of character and not of strength, a point has to be worth as many percent as there are stats it could have gone to: with three of them each gets a third of the points, at 3 % a point.
 *
 * `dealt`    what they come to, by level: the mean, the middle eight of ten, and the luckiest and unluckiest of twenty thousand. `flat`: the old rule. `both`: what it would be by mistake, one on top of the other
 * `alike`    two of one kind and level against each other: does the better dealt one win, and is a dealt one as good as a flat one?
 * `breath`   what a point in stamina may be worth without making the dealt ones better than the flat ones
 * `groups`   how many ants the two take that are to fight back (step 6), by level. `smallest`: the first number of them that wins nine times out of ten
 * `alone`    the earthworm by the game's own numbers: how many bites one ant needs, and how much of her breath they take
 * `worms`    the same worm in the simulator against one to five
 * `levels`   who lives where, by how far it is from a nest: real seats round the real nests
 * `homes`    how many of the worms within 20 m of a nest a beginner brings down in one breath, by what the world lets live there
 * `xp`       what a bite is worth by the level of the worm, by how much more XP a level gives
 *
 * The points, the stats, the levels and the XP are asked of the game's own functions, so this is the game and no copy of it.
 *
 * HYPOTHETICAL: `alike`, `breath` and `groups`. The game has neither a spider nor a beetle yet, and those are the workbook's fights. The simulator's worm doesn't know of the game's slower tempo (`wormReaction`), so in `worms` it gets away sooner than it does in the game.
 */
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { mulberry32, stableSeed } from '../../src/engine/world/random';
import { CELL_SPAN } from '../../src/engine/world/objects/cells';
import { WILD } from '../../src/game/insects/wild';
import { ABILITIES } from '../../src/game/abilities/table';
import { biteOf } from '../../src/game/fight/prey';
import { startOf } from '../../src/game/life/growth';
import { insectName } from '../../src/game/life/names';
import { NESTS } from '../../src/game/nest/catalog';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { beingOf, deal } from '../../src/game/wild/being';
import type { LevelSettings } from '../../src/game/wild/contract';
import { metresFromNest, SPREADS } from '../../src/game/wild/levels';
import { statsOf, xpOf } from '../../src/game/wild/numbers';
import { CREATURES, eligible, type CreatureKey } from '../../src/game/wild/species';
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

// ---- Who lives where ------------------------------------------------------------------------------

/** Eight seats of every square round every nest, by how far its middle is from the nearest one. */
const RINGS = [[0, 20], [20, 40], [40, 80], [80, 160], [160, 320]] as const;
const seats = new Map<string, { readonly metres: number; readonly names: readonly string[] }>();
for (const { at: nest } of NESTS) {
  const cx = Math.floor(nest.wx / CELL_SPAN), cz = Math.floor(nest.wz / CELL_SPAN), far = Math.ceil((320 * 100) / CELL_SPAN);
  for (let x = cx - far; x <= cx + far; x += 1) for (let z = cz - far; z <= cz + far; z += 1) {
    if (seats.has(`${x},${z}`)) continue;
    const middle = { wx: (x + 0.5) * CELL_SPAN, wz: (z + 0.5) * CELL_SPAN } as Parameters<typeof metresFromNest>[0];
    seats.set(`${x},${z}`, { metres: Math.min(...NESTS.map((n) => Math.hypot(n.at.wx - middle.wx, n.at.wz - middle.wz))) / 100, names: Array.from({ length: 8 }, (_, n) => insectName('earthworm', x, z, n)) });
  }
}
const inRing = ([from, to]: readonly [number, number]): readonly string[] => [...seats.values()].filter(({ metres }) => metres >= from && metres < to).flatMap(({ names }) => names);
const levels: Row[] = [];
for (const [i, { id }] of SPREADS.entries()) for (const ring of RINGS) {
  const settings: LevelSettings = { ...DEFAULT_SETTINGS, wildSpread: i + 1 }, all = inRing(ring).map((name) => beingOf(WORLD_SEED, name, 0, settings)?.level ?? 0).sort((a, b) => a - b), share = (from: number, to: number): number => cut((100 * all.filter((l) => l >= from && l <= to).length) / all.length);
  levels.push({ spread: id, metresFromNest: `${ring[0]}-${ring[1]}`, seats: all.length, mean: cut(all.reduce((a, b) => a + b, 0) / all.length), middle: at(all, 0.5), highest: all[all.length - 1], to10: share(1, 10), to25: share(11, 25), to50: share(26, 50), to100: share(51, 100), to150: share(101, 150) });
}

const homes: Row[] = [];
for (const home of [1, 10, 25, 50, 150]) for (const stage of ['hatchling', 'juvenile'] as const) {
  // As high as this right at a nest. With 150 the place doesn't matter.
  const all = inRing(RINGS[0]).flatMap((name) => { const who = beingOf(WORLD_SEED, name, 0, { ...DEFAULT_SETTINGS, wildHome: home }); return who === null ? [] : [who]; }), jaws = biteOf({ kind: 'worker', growth: startOf(stage) });
  const bites = all.map((who) => Math.ceil((statsOf(who).health ?? 0) / jaws)).sort((a, b) => a - b);
  homes.push({ highestAtHome: home, ant: `${stage} worker`, worms: all.length, meanLevel: cut(all.reduce((sum, { level }) => sum + level, 0) / all.length), bitesMiddle: at(bites, 0.5), bitesP90: at(bites, 0.9), bitesMost: bites[bites.length - 1], inOneBreathPercent: cut((100 * bites.filter((b) => b <= IN_ONE_BREATH).length) / bites.length) });
}

const xp: Row[] = [];
for (const each of [0, 0.01, 0.02, 0.1]) for (const level of LEVELS) {
  const learns = (xpOf({ species: 'earthworm', level: 1, size: 1 })) * (1 + each * (level - 1)), bites = bitesOf('worker', 'adult', level, 1);
  xp.push({ morePerLevel: each, level, xp: round(learns, 0), bites, xpPerHealth: round(learns / healthOf(level, 1), 3), ofLevel1Percent: Math.round((100 * learns * healthOf(1, 1)) / (healthOf(level, 1) * xpOf({ species: 'earthworm', level: 1, size: 1 }))), inTheGameNow: Math.abs(learns - xpOf({ species: 'earthworm', level, size: 1 })) < 0.01 });
}

write('wild-deal', {
  study: 'Points dealt by chance against one percent a level',
  says: 'What a wild animal has by its level when each level gives one point, dealt by chance among the stats of its species, against the flat rule of 1 % a level. All in times what one of level 1 has. `power`: the root of health × bite, and of the worm, which can’t bite, its health. `both` is what must never be: one on top of the other.',
  hypothetical: ['`alike`, `breath`, `groups` and `smallest`: the game has no spider and no beetle yet, and ants of the workbook’s scale fight them'], battlesPerMatchup: BATTLES, rules: RULES,
}, { dealt: deals, alike, breath, smallest, groups, alone, worms, levels, homes, xp }, { flat: EACH, animals: MANY, rows: Object.fromEntries((['earthworm', ...KEYS] as const).map((key) => [key, CREATURES[key].stats])), madeWith: madeWith() });
