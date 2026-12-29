/**
 * WHAT GOES ON WHERE NOBODY IS: how many are eaten in a day, how full or hungry whoever hunts is at every hour, and whether anybody gets rare. `npx vite-node balance/studies/wild-clock.ts`, about a minute.
 *
 * Asked of the game's own clockwork (`src/game/wildlife/clock.ts`), in real squares of the island: for every kind of land in an easy, a middling and a hard region so many that are all of that land, through three days of the world. So it goes by the
 * workbook's numbers and the regions, by `data/habits.json` and by `data/clock.json`. Run it again when one of those has changed.
 *
 *   eaten    how many of a kind are eaten on a hectare in a day, and what share of those who live there is missing at a time
 *   hunger   hour by hour: how hungry they are, how many of them starve, and how many are at a meal
 *   supply   what a hunter needs in a day and what it gets, in full meals, and how often it starves, of all its time and of that in which it is about
 *
 * WHAT IF, besides: with aphids and flies as few as the workbook has them (the game has 8 and 50 times as many since v3.0.41), and with a meal that lasts longer.
 */
import { readFileSync } from 'node:fs';
import { world } from '../../src/engine/world/coords';
import { decodeCoarse } from '../../src/engine/world/dem';
import { repairGrid } from '../../src/engine/world/demRepair';
import { HabitatMap, HABITAT_KINDS } from '../../src/engine/world/habitat';
import { Heightfield } from '../../src/engine/world/heightfield';
import { decodeVeg } from '../../src/engine/world/landcover';
import type { ObjectCellId } from '../../src/engine/world/objects/cells';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { islandChannels } from '../../src/engine/world/water/islandChannels';
import { insectParts } from '../../src/game/life/names';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { CREATURES, type CreatureKey } from '../../src/game/wild/species';
import { CLOCK, Clockwork, lightAt, type ClockNumbers } from '../../src/game/wildlife/clock';
import { habitsFor, isAbout, type Habits } from '../../src/game/wildlife/habits';
import { kindFor, LIVE, type Kind } from '../../src/game/wildlife/kinds';
import { HECTARES, Wildlife } from '../../src/game/wildlife/Wildlife';
import { gameHour } from '../../src/game/world/time';
import { write, type Row } from './write';

const EACH = 40, DAYS = 3, SORTS = ['easy', 'middling', 'hard'] as const, MINUTE = 60_000, SLOT = CLOCK.slot * MINUTE, DAY = Math.round((DEFAULT_SETTINGS.dayMinutes * MINUTE) / SLOT), FROM = 10 * DAY;
const bytes = (path: string): ArrayBuffer => {
  const b = readFileSync(path);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const coarse = repairGrid(decodeCoarse(bytes('public/kauai-1025.bin'))).grid, map = new HabitatMap({ landcover: decodeVeg(bytes('public/kauai-veg.bin')), coarse, isChannel: islandChannels(coarse).isChannel }), field = new Heightfield(coarse);
const settings = DEFAULT_SETTINGS, land = { habitatAt: (at: ReturnType<typeof world>) => map.at(at), groundAt: (at: ReturnType<typeof world>) => field.heightAt(at) };
const round = (n: number, digits = 1): number => Math.round(n * 10 ** digits) / 10 ** digits, HUNTERS = LIVE.filter((k) => k.game !== null && habitsFor(k.game)?.hunts !== null).map((k) => k.game as CreatureKey);

/** Squares that are all of one land, in the middle of a region of that sort, from all over the island. */
const wildlife = new Wildlife({ seed: WORLD_SEED, habitatAt: land.habitatAt, settings: () => settings }), places = new Map<string, ObjectCellId[]>();
for (let i = 0; i < 90_000; i += 1) {
  // Every so many squares in each direction, which between them are nobody's multiple.
  const cell = { cx: ((i * 337) % 3400) - 1700, cz: ((i * 911) % 3400) - 1700 }, { lands, shares } = wildlife.square(cell), [first] = lands;
  if (first === 'sea' || shares.length > 1 || lands.some((l) => l !== first)) continue;
  const key = `${first} ${SORTS[shares[0].region.difficulty - 1]}`, there = places.get(key) ?? [];
  if (there.length < EACH) there.push(cell);
  places.set(key, there);
}

interface Said {
  readonly eaten: Map<CreatureKey, number>;
  readonly seats: Map<CreatureKey, number>;
  readonly missing: Map<CreatureKey, number>;
  /** By the hour's slot: hunger, how many starve, look for food and eat, and how many there are of them. */
  readonly hours: { hunger: number; starving: number; hunting: number; eating: number; many: number }[];
  readonly got: number;
}
/** Some days in some squares. */
function lived(clock: Clockwork, by: Wildlife, cells: readonly ObjectCellId[], hunter: CreatureKey, rises = needs(hunter).rises): Said {
  const eaten = new Map<CreatureKey, number>(), seats = new Map<CreatureKey, number>(), missing = new Map<CreatureKey, number>(), hours = Array.from({ length: DAY }, () => ({ hunger: 0, starving: 0, hunting: 0, eating: 0, many: 0 })), add = (to: Map<CreatureKey, number>, key: CreatureKey, n: number): void => void to.set(key, (to.get(key) ?? 0) + n);
  let got = 0;
  for (const cell of cells) {
    for (const kind of by.kinds) add(seats, kind.game as CreatureKey, by.expected(kind, cell));
    const was = new Map<string, number>();
    for (let s = FROM; s < FROM + DAYS * DAY; s += 1) {
      const now = clock.gone(cell, s * SLOT), before = new Set(clock.gone(cell, s * SLOT - 1)), hour = hours[(s - FROM) % DAY];
      for (const name of now) {
        const key = insectParts(name)!.species as CreatureKey;
        add(missing, key, 1);
        if (!before.has(name)) add(eaten, key, 1);
      }
      for (const { name, doing, hunger } of clock.of(cell, s * SLOT, [hunter])) {
        hour.many += 1;
        hour.hunger += hunger;
        if (hunger >= 0.99) hour.starving += 1;
        if (doing === 'hunts') hour.hunting += 1;
        if (doing === 'eats') {
          hour.eating += 1;
          // As hungry as it was an instant before, and how much of that is gone.
          got += Math.max(0, Math.min(1, was.get(name) ?? hunger) - hunger);
        }
        was.set(name, Math.min(1, hunger + rises));
      }
    }
  }
  return { eaten, seats, missing, hours, got };
}
const needs = (key: CreatureKey): { readonly rises: number; readonly seeks: number; readonly lasts: number } => {
  const { hunger: { lasts, seeks } } = habitsFor(key) as Habits;
  return { rises: CLOCK.slot / lasts, seeks, lasts };
};
const clockOf = (by: Wildlife, numbers?: Partial<ClockNumbers>, habits?: (key: CreatureKey) => Habits | null): Clockwork => new Clockwork({ seed: WORLD_SEED, wildlife: by, land, settings: () => settings, numbers, habits });
const asLived = (kinds?: readonly Kind[]): Wildlife => new Wildlife({ seed: WORLD_SEED, habitatAt: land.habitatAt, settings: () => settings, kinds });
const summed = (hours: Said['hours']): Said['hours'][number] => hours.reduce((sum, h) => ({ hunger: sum.hunger + h.hunger, starving: sum.starving + h.starving, hunting: sum.hunting + h.hunting, eating: sum.eating + h.eating, many: sum.many + h.many }), { hunger: 0, starving: 0, hunting: 0, eating: 0, many: 0 });
const share = (part: number, all: number): number => (all <= 0 ? 0 : round((100 * part) / all));

const clock = clockOf(wildlife), eaten: Row[] = [], isTold = new Set<string>(), hunger: Row[] = [], supply: Row[] = [], hourOf = (i: number): number => round(gameHour((FROM + i) * SLOT, settings), 2);
for (const hunter of HUNTERS) for (const landKind of HABITAT_KINDS) for (const sort of SORTS) {
  const cells = places.get(`${landKind} ${sort}`) ?? [];
  if (cells.length < 8) continue;
  const said = lived(clock, wildlife, cells, hunter), hectares = cells.length * HECTARES, hunters = said.seats.get(hunter) ?? 0;
  // Where it is as steep or as low as that nobody of them can live, however many the land would have.
  if (said.hours.every((h) => h.many === 0)) continue;
  // Who is eaten there is the same, whichever of them is asked about.
  for (const { game } of isTold.has(`${landKind} ${sort}`) ? [] : LIVE) {
    const key = game as CreatureKey, seats = said.seats.get(key) ?? 0;
    if (seats <= 0 || (said.eaten.get(key) ?? 0) === 0) continue;
    eaten.push({ land: landKind, region: sort, squares: cells.length, kind: CREATURES[key].name, livePerHectare: round(seats / hectares, 0), eatenPerHectareInADay: round((said.eaten.get(key) ?? 0) / DAYS / hectares), missingAtATimePercent: share(said.missing.get(key) ?? 0, seats * DAYS * DAY) });
  }
  isTold.add(`${landKind} ${sort}`);
  const all = summed(said.hours), out = summed(said.hours.filter((_, i) => isAbout(kindFor(hunter).about, lightAt(gameHour((FROM + i + 0.5) * SLOT, settings)))));
  supply.push({
    land: landKind, region: sort, hunter: CREATURES[hunter].name, huntersPerHectare: round(hunters / hectares, 0), needsMealsADay: round(DEFAULT_SETTINGS.dayMinutes / needs(hunter).lasts, 2), getsMealsADay: round(said.got / Math.max(1, all.many / DAY), 2),
    meanHunger: round(all.hunger / Math.max(1, all.many), 2), starvingPercent: share(all.starving, all.many), starvingWhileAboutPercent: share(out.starving, out.many), findsNothingWhileAboutPercent: share(out.hunting, out.many), eatsWhileAboutPercent: share(out.eating, out.many),
  });
}
/** All lands together, by the hour. */
const everywhere = [...places.entries()].filter(([key]) => /^(grassland|shrubland|forest) /.test(key)).flatMap(([, cells]) => cells.slice(0, 30));
const hourly = (what: string, by: Wildlife, clockwork: Clockwork, hunter: CreatureKey): void => {
  const said = lived(clockwork, by, everywhere, hunter);
  said.hours.forEach((h, i) => hunger.push({ what, hunter: CREATURES[hunter].name, hour: hourOf(i), meanHunger: round(h.hunger / Math.max(1, h.many), 2), starvingPercent: share(h.starving, h.many), lookingForFoodPercent: share(h.hunting, h.many), eatingPercent: share(h.eating, h.many) }));
};
for (const hunter of HUNTERS) hourly('as it is', wildlife, clock, hunter);
hourly('as it is', wildlife, clock, 'stag-beetle');

// ---- What if ----------------------------------------------------------------------------------
const whatIf: Row[] = [], few = asLived(LIVE.map((k) => ({ ...k, times: 1 })));
const { lasts: LASTS } = needs('jumping-spider'), tries: readonly (readonly [string, Wildlife, (key: CreatureKey) => Habits | null])[] = [
  ['as it is', wildlife, habitsFor], ['aphids and flies as few as the workbook has them', few, habitsFor],
  ...[45, 90, 120, 180, 270].filter((lasts) => lasts !== LASTS).map((lasts) => [`a meal of the jumping spider lasts ${lasts} min instead of ${LASTS}`, wildlife, (key: CreatureKey): Habits | null => {
    const h = habitsFor(key);
    return h === null || key !== 'jumping-spider' ? h : { ...h, hunger: { ...h.hunger, lasts } };
  }] as const),
];
for (const [what, by, habits] of tries) for (const sort of SORTS) {
  const cells = [...places.entries()].filter(([key]) => /^(grassland|shrubland|forest) /.test(key) && key.endsWith(sort)).flatMap(([, all]) => all), lasts = habits('jumping-spider')?.hunger.lasts ?? LASTS, said = lived(clockOf(by, undefined, habits), by, cells, 'jumping-spider', CLOCK.slot / lasts), hectares = cells.length * HECTARES;
  const all = summed(said.hours);
  whatIf.push({
    what, region: sort, needsMealsADay: round(DEFAULT_SETTINGS.dayMinutes / lasts, 2), getsMealsADay: round(said.got / Math.max(1, all.many / DAY), 2), meanHunger: round(all.hunger / Math.max(1, all.many), 2), starvingPercent: share(all.starving, all.many), eatingPercent: share(all.eating, all.many),
    ...Object.fromEntries((['housefly', 'aphid', 'jumping-spider'] as const).flatMap((key) => [[`${key}EatenPerHectareInADay`, round((said.eaten.get(key) ?? 0) / DAYS / hectares)], [`${key}MissingPercent`, share(said.missing.get(key) ?? 0, (said.seats.get(key) ?? 0) * DAYS * DAY)]])),
  });
}

write('wild-clock', {
  study: 'What goes on where nobody is', says: '`eaten`: how many of a kind are eaten on a hectare in a day of the world, and what share of its seats is empty at a time. `supply`: what a hunter needs and gets in a day, in full meals. `hunger`: hour by hour. `what-if`: other numbers.',
  hypothetical: ['everything in data/habits.json but where a source is named', 'how much sap, nectar, litter and carrion there is (data/clock.json)'], battlesPerMatchup: null,
}, { eaten, supply, hunger, 'what-if': whatIf }, { clock: CLOCK, habits: Object.fromEntries(LIVE.map(({ game }) => [game, { ...habitsFor(game as CreatureKey)?.hunger, ...habitsFor(game as CreatureKey)?.eats }])), squares: Object.fromEntries([...places].map(([key, cells]) => [key, cells.length])) });
console.table(eaten);
console.table(supply);
console.table(hunger);
console.table(whatIf);
