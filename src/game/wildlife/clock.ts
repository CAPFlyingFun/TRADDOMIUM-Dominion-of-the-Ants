/**
 * WHAT ANIMALS DO WHERE NOBODY IS. They forage, hunt and are eaten whether a player is near or not, for the island doesn't turn round the player (Joshua, 2026-12-28). It is a clockwork and no simulation that runs on: for any square of 16 m
 * and any moment of the world it says who is there, where, and what each of them is at. Nobody has to have been there, nothing is saved, and it costs nothing while nobody asks.
 *
 *   SLOTS    time is cut into slots of some minutes, and through all of one everybody stays at one thing: it rests, goes about, eats, or is hungry and looks for food (`data/clock.json`)
 *   HUNGER   goes up evenly, as fast as that kind gets hungry again (`habits.ts`). From a certain hunger on it looks for food, if it is about at that hour: by day, by night, at dusk or always, as the workbook says
 *   HUNTS    the more there is in its square of what it eats, and the more gladly it eats that, the likelier it finds something, and by lot what and whom. Whoever was eaten isn't there for anybody until its kind's time has come again (`wait` in
 *            `data/creatures.json`), and how soon the other one is hungry again goes by how big that was. Sap, nectar, litter and what lies there dead never run out
 *   WEBS     whoever hunts with a web stays in it, and what runs into that is hers by day and by night. She eats it when she is hungry, and what comes meanwhile she wraps: it hangs there (`keeps`) until she is hungry again
 *   BLOCKS   some hours of a square are worked out at once, and played from some hours before that, for the meals of the last hours count. Where one block gives way to the next, some of them are at something else by it. Nobody can see that, for
 *            whoever is awake isn't asked any more
 *
 * THE SAME FOR EVERYBODY, on every phone and on the server, in whichever order squares are asked: all of it follows from the seed, the place, the world's clock and its settings. A hunter takes only from its own square, so no square has to ask
 * another. And there is nothing in here but plain arithmetic and the seed's lots, which come out the same everywhere. The questions (`ASK`) and their salt stand for good.
 *
 * WHAT REALLY HAPPENS COUNTS MORE. Whoever is awake near somebody lives on by its own mind, and the clockwork only says how it begins when it wakes. Whom somebody has killed or hurt is written down (`wild/Wilds.ts`), and that is asked first
 * (`isThere`).
 *
 * IT KNOWS NOTHING of ants, who have a colony of their own, nor of the weather. And where exactly in its square an aphid, a worm or a fly sits is for the engine to say, which lays them out.
 *
 * Pure. The server runs this file.
 */
import { idsIn } from '../../engine/creatures/population';
import { isCreatureId } from '../../engine/creatures/species';
import { world, type WorldPoint } from '../../engine/world/coords';
import { CELL_SPAN, cellCentre, cellsWithin, type ObjectCellId } from '../../engine/world/objects/cells';
import { stableHash, stableSeed } from '../../engine/world/random';
import clock from '../data/clock.json';
import { insectName, insectParts } from '../life/names';
import type { WorldSettings } from '../settings';
import { plain } from '../told';
import { CREATURES, type CreatureKey } from '../wild/species';
import type { Wilds } from '../wild/Wilds';
import { gameHour } from '../world/time';
import { wordOf } from './cast';
import { fillOf, habitsFor, isAbout, likes, type FoodWord, type Habits } from './habits';
import { canLive, homesIn, type Home, type Land } from './homes';
import type { HowMany, Kind } from './kinds';
import type { Wildlife } from './Wildlife';

/** What an animal is at where nobody is. `about`: it goes about its own place for no reason. `hunts`: it is hungry and looks for food, and has found none yet. */
export type Doing = 'rests' | 'about' | 'eats' | 'hunts';

export interface Told {
  /** `i:jumping-spider:12.-7.3` */
  readonly name: string;
  readonly doing: Doing;
  /** Whom or what it eats: an animal's name, or a word (`sap`, `nectar`, `litter`). An animal that is being eaten isn't there for anybody else any more. Null: it isn't eating. */
  readonly on: string | null;
  /** Where it is. Of those the engine lays out, which knows better: the middle of their square. */
  readonly at: WorldPoint;
  /** 0 full .. 1 starving. Of one that eats: as it will be when it is done. */
  readonly hunger: number;
  /** What hangs in her web, wrapped, for later: animals by name, or a word (`ant`: one of nobody's nest). They aren't there for anybody else any more. Left out: nothing does, or it has none. */
  readonly keeps?: readonly string[];
}

/** What of the world's settings goes into it: how many there are of whom, how long a day lasts and how soon somebody new comes. */
export type ClockSettings = HowMany & Pick<WorldSettings, 'dayMinutes' | 'wildWait'>;

/** What each of them is for stands beside it in the data. */
export interface ClockNumbers {
  /** min */
  readonly slot: number;
  readonly block: number;
  readonly before: number;
  readonly goes: number;
  readonly least: number;
  readonly grazes: number;
  readonly rests: number;
  readonly grows: Readonly<Record<FoodWord, number>>;
  readonly web: { readonly ground: number; readonly ants: number; readonly keeps: number; readonly lasts: number };
  readonly light: { readonly dawn: readonly [number, number]; readonly dusk: readonly [number, number] };
}

export interface ClockworkOptions {
  readonly seed: number;
  /** Who lives in a square and how many of each. */
  readonly wildlife: Pick<Wildlife, 'kinds' | 'expected'>;
  /** The land, for where those live whom the engine doesn't lay out. */
  readonly land: Land;
  /** The world's settings: the same object until one of them changes. */
  readonly settings: () => ClockSettings;
  /** Other numbers and other habits than those in the data, to try something out with. */
  readonly numbers?: Partial<ClockNumbers>;
  readonly habits?: (key: CreatureKey) => Habits | null;
}

/** Something it eats: an animal by its kind, or a word for whatever never runs out. */
interface Food {
  readonly kind: Kind | null;
  readonly word: string;
  /** How gladly, 0..1, and how much of its hunger one of them takes away, 0..1. */
  readonly gladly: number;
  readonly fills: number;
}

interface Diet {
  readonly foods: readonly Food[];
  /** Some of that has to be caught. */
  readonly hunts: boolean;
  /** So hungry it gets in a slot, and from so much on it looks for food. */
  readonly rises: number;
  readonly seeks: number;
  /** m² it goes over at a time, and cm it goes from its home. */
  readonly ground: number;
  readonly roams: number;
  /** It hunts with a web, and stays in that. */
  readonly web: boolean;
}

/** All of a kind who live in a square. */
interface Folk {
  readonly kind: Kind;
  readonly key: CreatureKey;
  readonly diet: Diet | null;
  /** So many seats, by their numbers from 0. Or, where the game lays them out itself, these. */
  readonly many: number;
  readonly homes: readonly Home[] | null;
  /** The number all lots of this kind in this square come from. */
  readonly own: number;
  /** ms from when one of them was eaten until somebody new comes. */
  readonly wait: number;
}

interface Square {
  readonly cell: ObjectCellId;
  readonly folks: readonly Folk[];
  readonly plays: Map<number, Play>;
}

interface Moment {
  readonly doing: Doing;
  readonly on: string | null;
  readonly hunger: number;
  readonly keeps?: readonly string[];
}

/** Something that hangs in a web, how much of her hunger it takes away, and since which slot it has. */
interface Kept {
  readonly what: string;
  readonly fills: number;
  readonly slot: number;
}

/** A block of slots, played. */
interface Play {
  /** What each of those who hunt is at, slot by slot. */
  readonly moments: ReadonlyMap<string, readonly Moment[]>;
  /** Whoever has been eaten, and from when to when nobody is there, ms. */
  readonly eaten: ReadonlyMap<string, readonly (readonly [from: number, until: number])[]>;
}

interface Hunter {
  readonly folk: Folk & { readonly diet: Diet };
  readonly i: number;
  readonly name: string;
  readonly own: number;
  readonly moments: Moment[];
  /** In her web, what hangs there longest first. */
  readonly larder: Kept[];
  hunger: number;
  turn: number;
}

/** The numbers as they are in the data. */
export const CLOCK = plain(clock) as ClockNumbers;
/** What never runs out. And an ant that comes by, of nobody's nest: only a web catches those here. */
const WORDS = Object.keys(CLOCK.grows) as readonly FoodWord[], ANT = 'ant';

/** The questions, and their salt: the next free one after `cast.ts`. THEY STAND FOR GOOD: with others everybody would have been somewhere else. */
const SALT = 0x6_1d20, ASK = Object.freeze({ begins: 0, turn: 1, rests: 2, finds: 3, what: 4, whom: 5, x: 6, z: 7, hour: 8 });
/** The same is asked for every time it goes over its ground, and there is room for so many of those in a slot. */
const GOES = 16;
/** A day of fewer slots than this is a short one. */
const SHORT = 6;
/** m² a square has, and of a circle its half width squared times so many. A square of this share of it lies all within. */
const SQUARE = (CELL_SPAN / 100) * (CELL_SPAN / 100), ROUND = 3.1416, WITHIN = 0.7;
/** cm: the squares so near to her are worked out ahead of need, for nobody wakes farther from her than about 6 m. cm she goes until that is looked at again. And ms ahead of time for the next block. */
const NEAR = 800, MOVED = 50, SOON = 60_000, MINUTE = 60_000;
/** So many squares are remembered. */
const KEPT = 64;
const keyOf = ({ cx, cz }: ObjectCellId): number => (cx + 4096) * 8192 + cz + 4096;

const NOBODY: Play = Object.freeze({ moments: new Map(), eaten: new Map() });

/** How light it is at this hour of the game's day, 0..24: 0 the night and 1 the day. */
export function lightAt(hour: number, { dawn, dusk }: ClockNumbers['light'] = CLOCK.light): number {
  const rise = (hour - dawn[0]) / (dawn[1] - dawn[0]), fall = (dusk[1] - hour) / (dusk[1] - dusk[0]);
  return Math.max(0, Math.min(1, rise, fall));
}

/**
 * IS IT THERE TO WAKE UP? The one question for whoever is about to have an animal awake. What has happened to it before somebody's eyes counts first, and only of whoever nobody has touched the clockwork is asked. Whoever is awake already
 * isn't asked about any more but in the book (`Wilds.isIn`): it lives on by its own mind, and nobody vanishes before anybody's eyes because it was somebody's turn to be eaten.
 */
export const isThere = (name: string, worldMs: number, wild: Pick<Wilds, 'isIn' | 'knows'>, clock: Pick<Clockwork, 'isIn'>): boolean => wild.isIn(name, worldMs) && (wild.knows(name, worldMs) || clock.isIn(name, worldMs));

export class Clockwork {
  /** How often a block of a square has been played, for whoever wants to know what it costs. */
  played = 0;
  private readonly numbers: ClockNumbers;
  /** ms in a slot. */
  private readonly slot: number;
  private readonly squares = new Map<number, Square>();
  private readonly diets = new Map<Kind, Diet | null>();
  /** The settings all that was worked out by. */
  private by: ClockSettings | null = null;
  /** Where she was when it was last looked at which squares are near her, and which those are, the nearest first. */
  private asked: WorldPoint | null = null;
  private near: readonly ObjectCellId[] = [];

  constructor(private readonly options: ClockworkOptions) {
    this.numbers = { ...CLOCK, ...options.numbers };
    this.slot = this.numbers.slot * MINUTE;
  }

  // ---- What is asked --------------------------------------------------------------------------

  /** Everybody of this square who is there at this moment of the world, and what each of them is at. `keys`: only of these kinds. By the shore a few of them may be nobody: whoever's spot is in the sea the engine leaves out. */
  of(cell: ObjectCellId, worldMs: number, keys?: readonly CreatureKey[]): readonly Told[] {
    const square = this.square(cell), out: Told[] = [];
    for (const folk of square.folks) {
      if (keys !== undefined && !keys.includes(folk.key)) continue;
      for (let i = 0; i < folk.many; i += 1) {
        const name = nameIn(square, folk, i);
        if (!this.isEaten(square, name, worldMs)) out.push(this.tells(square, folk, i, name, worldMs));
      }
    }
    return out;
  }

  /** One of them. Null: it was eaten and nobody new has come yet, or nobody ever lived there. */
  told(name: string, worldMs: number): Told | null {
    const parts = insectParts(name);
    if (parts === null) return null;
    const square = this.square(parts), folk = square.folks.find(({ key }) => key === parts.species), i = folk === undefined ? -1 : folk.homes === null ? (parts.n < folk.many ? parts.n : -1) : folk.homes.findIndex(({ n }) => n === parts.n);
    return folk === undefined || i < 0 || this.isEaten(square, name, worldMs) ? null : this.tells(square, folk, i, name, worldMs);
  }

  /** Hasn't it been eaten? Of whoever it knows nothing of it says that it is there. */
  isIn(name: string, worldMs: number): boolean {
    const parts = insectParts(name);
    return parts === null || !this.isEaten(this.square(parts), name, worldMs);
  }

  /** Whose seats in a square are empty at this moment, because somebody has eaten whoever sat there. */
  gone(cell: ObjectCellId, worldMs: number): readonly string[] {
    const square = this.square(cell);
    return [...this.play(square, this.blockOf(worldMs)).eaten.keys()].filter((name) => this.isEaten(square, name, worldMs));
  }

  /** Once a frame: works out ahead of need what is near her, one square at a time and the nearest first. Where nothing new has come near, that is nothing. */
  nears(at: WorldPoint, worldMs: number): void {
    this.fresh();
    if (this.asked === null || Math.abs(at.wx - this.asked.wx) > MOVED || Math.abs(at.wz - this.asked.wz) > MOVED) {
      this.asked = at;
      this.near = cellsWithin(at, NEAR);
    }
    for (const ms of [worldMs, worldMs + SOON]) {
      const block = this.blockOf(ms);
      for (const cell of this.near) {
        if (this.squares.get(keyOf(cell))?.plays.has(block) === true) continue;
        this.play(this.square(cell), block);
        return;
      }
    }
  }

  // ---- Who there is ---------------------------------------------------------------------------

  /** The world's settings. When one of them has changed nothing of what was worked out counts any more. */
  private fresh(): ClockSettings {
    const now = this.options.settings();
    if (now === this.by) return now;
    this.by = now;
    this.squares.clear();
    this.diets.clear();
    return now;
  }

  private square(cell: ObjectCellId): Square {
    const { wildWait } = this.fresh(), { squares, options: { seed, wildlife, land } } = this, key = keyOf(cell), known = squares.get(key);
    if (known !== undefined) return known;
    const { cx, cz } = cell, folks: Folk[] = [];
    for (const kind of wildlife.kinds) {
      const { game } = kind, expected = game === null ? 0 : wildlife.expected(kind, cell);
      if (game === null || !(expected > 0)) continue;
      const homes = isCreatureId(game) ? null : homesIn(kind, cell, expected, seed, land), many = isCreatureId(game) ? idsIn(game, seed, cell, expected) : (homes?.length ?? 0);
      if (many > 0) folks.push({ kind, key: game, diet: this.dietOf(kind, game), many, homes, own: stableSeed(cx, cz, seed ^ SALT ^ wordOf(game)), wait: CREATURES[game].wait * MINUTE * wildWait });
    }
    const square = { cell: { cx, cz }, folks, plays: new Map<number, Play>() };
    if (squares.size >= KEPT) squares.clear();
    squares.set(key, square);
    return square;
  }

  /** What a kind lives on, of all that there is in this world. Null: nobody has said what it is like. */
  private dietOf(kind: Kind, key: CreatureKey): Diet | null {
    const { diets, slot, numbers: { grazes, web }, options: { wildlife, habits = habitsFor } } = this, known = diets.get(kind), h = known === undefined ? habits(key) : null;
    if (known !== undefined) return known;
    if (h === null) {
      diets.set(kind, null);
      return null;
    }
    const { hunger: { lasts, seeks }, territory: { roams } } = h, spins = h.hunts === 'web', foods: Food[] = [];
    for (const o of wildlife.kinds) if (o.game !== null && likes(h, o.game) > 0) foods.push({ kind: o, word: o.game, gladly: likes(h, o.game), fills: fillOf(h, o.game) });
    for (const word of WORDS) if (likes(h, word) > 0) foods.push({ kind: null, word, gladly: likes(h, word), fills: grazes });
    if (spins && likes(h, ANT) > 0) foods.push({ kind: null, word: ANT, gladly: likes(h, ANT), fills: fillOf(h, ANT) });
    const diet = { foods, hunts: spins || foods.some((f) => f.kind !== null), rises: slot / (lasts * MINUTE), seeks, ground: spins ? web.ground : ROUND * (roams / 100) * (roams / 100), roams: spins ? 0 : roams, web: spins };
    diets.set(kind, diet);
    return diet;
  }

  // ---- What they are at -----------------------------------------------------------------------

  private readonly blockOf = (worldMs: number): number => Math.floor(worldMs / (this.slot * this.numbers.block));

  private isEaten(square: Square, name: string, worldMs: number): boolean {
    return this.play(square, this.blockOf(worldMs)).eaten.get(name)?.some(([from, until]) => worldMs >= from && worldMs < until) === true;
  }

  private tells(square: Square, folk: Folk, i: number, name: string, worldMs: number): Told {
    const block = this.blockOf(worldMs), goneBy = worldMs / this.slot, slot = Math.floor(goneBy), own = ownOf(folk, i);
    const { doing, on, hunger, keeps = [] } = folk.diet?.hunts === true ? this.play(square, block).moments.get(name)![slot - block * this.numbers.block] : this.alone(folk, own, block, slot);
    // It gets hungrier all the while, but not over a meal.
    const now = doing === 'eats' ? hunger : Math.min(1, hunger + (goneBy - slot) * (folk.diet?.rises ?? 0));
    return { name, doing, on, at: this.placeOf(square, folk, i, own, slot, doing), hunger: now, ...(keeps.length === 0 ? {} : { keeps }) };
  }

  /** What one is at through a slot, so hungry as it is when that begins. `there`: how many there are of a kind just then. `takes`: it has caught one of them, and that is called so. */
  private through(own: number, slot: number, hunger: number, { kind, diet }: Folk, there: (kind: Kind) => number, takes: (kind: Kind, go: number) => string): Moment {
    const { goes, rests, light } = this.numbers;
    if (!isAbout(kind.about, lightAt(this.hourOf(slot), light))) return { doing: 'rests', on: null, hunger };
    if (diet === null || hunger < diet.seeks) return { doing: stableHash(own, slot, SALT + ASK.rests) < rests ? 'rests' : 'about', on: null, hunger };
    let on: string | null = null, left = hunger;
    for (let i = 0; i < goes && left >= diet.seeks; i += 1) {
      const go = slot * GOES + i, food = this.finds(own, go, diet, there);
      if (food === null) continue;
      left = Math.max(0, left - food.fills);
      on = food.kind === null ? food.word : takes(food.kind, go);
    }
    return { doing: on === null ? 'hunts' : 'eats', on, hunger: left };
  }

  /** The same for one who hunts with a web. Whatever has run into it in this slot is hers, hungry or not. What hangs there longest she eats first. */
  private waits(own: number, slot: number, hunger: number, { kind, diet }: Hunter['folk'], larder: Kept[], there: (kind: Kind) => number, takes: (kind: Kind, go: number) => string): Moment {
    const { rests, light, web: { keeps: most, lasts } } = this.numbers, go = slot * GOES, hungry = hunger >= diet.seeks;
    while (larder.length > 0 && slot - larder[0].slot >= lasts) larder.shift();
    const food = hungry || larder.length < most ? this.finds(own, go, diet, there) : null;
    if (food !== null) larder.push({ what: food.kind === null ? food.word : takes(food.kind, go), fills: food.fills, slot });
    const meal = hungry ? larder.shift() : undefined, keeps = larder.map(({ what }) => what);
    if (meal !== undefined) return { doing: 'eats', on: meal.what, hunger: Math.max(0, hunger - meal.fills), keeps };
    const sits = !isAbout(kind.about, lightAt(this.hourOf(slot), light)) || stableHash(own, slot, SALT + ASK.rests) < rests;
    return { doing: hungry ? 'hunts' : sits ? 'rests' : 'about', on: null, hunger, keeps };
  }

  /** The hour of the game's day in the middle of a slot. Where a day lasts no longer than a few slots that would be the same one every time, and it is by lot. */
  private hourOf(slot: number): number {
    const settings = this.fresh();
    return gameHour((slot + (settings.dayMinutes < SHORT * this.numbers.slot ? stableHash(slot, 0, SALT + ASK.hour) : 0.5)) * this.slot, settings);
  }

  /** What it finds when it goes over its ground once, or null: nothing. */
  private finds(own: number, go: number, { foods, ground }: Diet, there: (kind: Kind) => number): Food | null {
    const { grows, least, web } = this.numbers, worth = ({ kind, word, gladly }: Food): number => gladly * (word === ANT ? ground * web.ants : kind === null ? Math.max(least, ground) * grows[word as FoodWord] : (ground * there(kind)) / SQUARE);
    let all = 0;
    for (const f of foods) all += worth(f);
    // The more there is of it the likelier it finds something, but never for certain.
    if (!(stableHash(own, go, SALT + ASK.finds) * (1 + all) < all)) return null;
    let left = stableHash(own, go, SALT + ASK.what) * all, last: Food | null = null;
    for (const food of foods) {
      const w = worth(food);
      if (w <= 0) continue;
      last = food;
      left -= w;
      if (left < 0) break;
    }
    return last;
  }

  /** Whoever hunts nobody lives by itself, and what the others do is nothing to it. */
  private alone(folk: Folk, own: number, block: number, slot: number): Moment {
    const { block: BLOCK, before } = this.numbers, rises = folk.diet?.rises ?? 0;
    let hunger = folk.diet === null ? 0 : stableHash(own, block, SALT + ASK.begins);
    for (let s = block * BLOCK - before; ; s += 1) {
      const now = this.through(own, s, hunger, folk, NONE, NOBODY_AT_ALL);
      if (s >= slot) return now;
      hunger = Math.min(1, now.hunger + rises);
    }
  }

  private play(square: Square, block: number): Play {
    const { plays } = square, known = plays.get(block);
    if (known !== undefined) return known;
    for (const b of [...plays.keys()]) if (b !== block - 1 && b !== block + 1) plays.delete(b);
    const play = this.playedOut(square, block);
    this.played += 1;
    plays.set(block, play);
    return play;
  }

  /** The hunters of a square, slot by slot: in each of them everybody has a turn, in an order by lot. */
  private playedOut(square: Square, block: number): Play {
    const { slot: SLOT, numbers: { block: BLOCK, before } } = this, first = block * BLOCK, hunters: Hunter[] = [];
    for (const folk of square.folks) {
      if (folk.diet?.hunts !== true) continue;
      for (let i = 0; i < folk.many; i += 1) {
        const own = ownOf(folk, i);
        hunters.push({ folk: folk as Hunter['folk'], i, name: nameIn(square, folk, i), own, moments: [], larder: [], hunger: stableHash(own, block, SALT + ASK.begins), turn: 0 });
      }
    }
    if (hunters.length === 0) return NOBODY;
    /** Of every kind those who have been eaten and whom nobody has come for yet, by their place in it, and until when. */
    const away = new Map(square.folks.map((folk) => [folk.kind, { folk, gone: new Map<number, number>() }])), eaten = new Map<string, (readonly [number, number])[]>();
    for (let slot = first - before; slot < first + BLOCK; slot += 1) {
      const now = slot * SLOT;
      for (const { gone } of away.values()) for (const [i, until] of gone) if (until <= now) gone.delete(i);
      for (const h of hunters) h.turn = stableHash(h.own, slot, SALT + ASK.turn);
      hunters.sort((a, b) => a.turn - b.turn || (a.name < b.name ? -1 : 1));
      for (const h of hunters) {
        const { folk, i: self, own } = h, there = (kind: Kind): number => {
          const all = away.get(kind);
          return all === undefined ? 0 : all.folk.many - all.gone.size - (kind === folk.kind ? 1 : 0);
        };
        // Whom it is is by lot, and if that one is gone already it is the next who is there.
        const takes = (kind: Kind, go: number): string => {
          const { folk: whom, gone } = away.get(kind) as { readonly folk: Folk; readonly gone: Map<number, number> };
          let i = Math.floor(stableHash(own, go, SALT + ASK.whom) * whom.many);
          while (gone.has(i) || (whom === folk && i === self)) i = (i + 1) % whom.many;
          const name = nameIn(square, whom, i), until = now + whom.wait;
          gone.set(i, until);
          // Whose time has come again before the block begins is of no more interest to anybody.
          if (until > first * SLOT) eaten.set(name, [...(eaten.get(name) ?? []), [now, until]]);
          return name;
        };
        // Somebody has eaten it. Whoever sits there next has only just come, so hungry as it falls.
        const isGone = away.get(folk.kind)?.gone.has(self) === true;
        if (isGone) h.larder.length = 0;
        const m: Moment = isGone ? { doing: 'about', on: null, hunger: stableHash(own, slot, SALT + ASK.begins) } : folk.diet.web ? this.waits(own, slot, h.hunger, folk, h.larder, there, takes) : this.through(own, slot, h.hunger, folk, there, takes);
        if (slot >= first) h.moments.push(m);
        h.hunger = Math.min(1, m.hunger + folk.diet.rises);
      }
    }
    return { moments: new Map(hunters.map(({ name, moments }) => [name, moments])), eaten };
  }

  /** Where it is through a slot: at home while it rests, and otherwise somewhere about that. */
  private placeOf({ cell }: Square, { kind, homes, diet }: Folk, i: number, own: number, slot: number, doing: Doing): WorldPoint {
    if (homes === null) return cellCentre(cell);
    const { at } = homes[i], far = doing === 'rests' ? 0 : WITHIN * (diet?.roams ?? 0);
    if (far <= 0) return at;
    const there = world(at.wx + (2 * stableHash(own, slot, SALT + ASK.x) - 1) * far, at.wz + (2 * stableHash(own, slot, SALT + ASK.z) - 1) * far);
    return canLive(kind, there, this.options.land) ? there : at;
  }
}

const NONE = (): number => 0, NOBODY_AT_ALL = (): string => '';
const seatOf = ({ homes }: Folk, i: number): number => (homes === null ? i : homes[i].n);
const nameIn = ({ cell: { cx, cz } }: Square, folk: Folk, i: number): string => insectName(folk.key, cx, cz, seatOf(folk, i));
/** The number all lots of one of them come from. It goes by its seat and not by how many live there. */
const ownOf = (folk: Folk, i: number): number => stableSeed(folk.own, seatOf(folk, i), SALT);
