/**
 * WINNING ONE ANIMAL OVER, PLAYED OUT, for `tame.ts`: one player on her phone, one animal, and the host between them, a frame at a time.
 *
 * WHAT IS THE GAME'S OWN   the meal from her side (`Tending`: whom she can give something, when it goes wrong, how long it wants to be left in peace) and from the host's (`Tamer`: is she near enough, has she got it, what it comes to, when it is
 *                          hers); the flies and the aphids (`insects/`), and what the jumping spider and the stag beetle have in mind (`hunters/mind/`), all of them on flat open ground with nobody else there
 * WHO PLAYS IS GUESSED     (`PLAYERS`): how fast she comes up to one, how soon she lets go of the stick when the button is there, how soon she sees that it wants more, how often her thumb moves in the middle of a meal
 * WHAT SHE GIVES           a drop out of her crop, or a piece of worm meat as big as she can carry. She comes with a full crop. When that is empty, and after every piece, she has to go for more and come back. A grown Worker's crop holds 25
 *                          drops, one of a quarter's only 10. An aphid is only stroked
 * WHAT ISN'T IN IT         finding the first one, guardians who come along, and others who disturb
 *
 * She walks in a straight line at an even pace. How a real ant walks makes no difference here: whom somebody startles goes by how near and how fast she is.
 */
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { mulberry32 } from '../../src/engine/world/random';
import type { CreatureState } from '../../src/engine/creatures/state';
import type { HunterKey } from '../../src/game/hunters/contract';
import type { Insects } from '../../src/game/insects/Insects';
import { nameOf } from '../../src/game/insects/wild';
import { pieceFor } from '../../src/game/harvest/piece';
import { FOODS } from '../../src/game/forage/foods';
import { cropSpace, inCrop } from '../../src/game/life/crop';
import { grownLife, type Life } from '../../src/game/life/life';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import type { Mood, Trusting } from '../../src/game/tame/contract';
import type { Eaters } from '../../src/game/tame/eaters';
import { Hers } from '../../src/game/tame/Hers';
import { Tamer } from '../../src/game/tame/Tamer';
import { Tending, type InJaws } from '../../src/game/tame/Tending';
import { MEAL, needOf } from '../../src/game/tame/trust';
import { v3, type Vec3 } from '../../src/game/vec';
import type { CreatureKey } from '../../src/game/wild/species';
import { Wilds } from '../../src/game/wild/Wilds';
import { TRUNKS } from '../../src/game/hunters/kinds';
import { at as spotOn, Stage } from '../../tests/game/hunterMindRig';
import { BESIDE, GROUND, live, of, spot } from '../../tests/game/insectRig';

export const FOUR = ['aphid', 'housefly', 'stag-beetle', 'jumping-spider'] as const satisfies readonly CreatureKey[];
export type Winnable = (typeof FOUR)[number];

/** All of it guessed. Between two numbers it is by chance. */
export interface Player {
  /** cm/s: over open ground, and for the last so many cm before it. They are paces of the game: Forage 2, Scout 5, March 10, Rush 16. */
  readonly walks: number;
  readonly comes: number;
  readonly slows: number;
  /** How often she forgets to slow down at all, 0..1. And how fast she goes off from right beside it, cm/s. */
  readonly rushes: number;
  readonly leaves: number;
  /** s until the thumb is off the stick when the button is there. */
  readonly stops: number;
  /** s until she sees that it wants more, and presses. */
  readonly sees: readonly [number, number];
  /** How often her thumb moves in the middle of a meal, 0..1. */
  readonly fidgets: number;
  /** How grown her Worker is, 0..1. The younger she is, the less her crop holds. */
  readonly grown: number;
}
const CAREFUL: Player = { walks: 10, comes: 2, slows: 8, rushes: 0, leaves: 5, stops: 0.35, sees: [0.5, 3], fidgets: 0.02, grown: 1 };
export const PLAYERS = {
  careful: CAREFUL,
  hasty: { walks: 16, comes: 2, slows: 4, rushes: 0.25, leaves: 16, stops: 0.35, sees: [0.2, 1.2], fidgets: 0.2, grown: 1 },
  young: { ...CAREFUL, grown: 0.25 },
} as const satisfies Readonly<Record<string, Player>>;
export type PlayerId = keyof typeof PLAYERS;
export const GIFTS = ['drop', 'meat'] as const;
export type GiftId = (typeof GIFTS)[number];
/**
 * s it takes her to get more honeydew, or to cut off another piece, there and back. A guess, but not a wild one: measured once on the real island, from 87 places on the beach, in grass, in the forest and round the start, the next flower, sap or
 * honeydew was about 1.5 m off, up its stem and all, and from one place in ten more than 2 to 3 m. That is half a minute there and back at March, and she drinks it in three seconds. Among bare rocks there was none within 7 m. One of those holds
 * 20 drops, so that is what she comes back with. How far off a dead worm is nobody can say.
 */
export const FETCHES: Readonly<Record<GiftId, readonly [number, number]>> = { drop: [30, 75], meat: [20, 60] };
/** s until she has found one again that she has lost out of sight. A guess. */
const LOOKS_FOR = 60;

/** One meal that the host has heard of, or an approach that came to nothing. */
export interface Event {
  /** min since the first press. */
  readonly t: number;
  readonly what: 'well' | 'wrong' | 'off' | 'attacked' | 'lost';
  /** What it trusts her after it. */
  readonly trust: number;
  readonly meals: number;
  readonly well: number;
}
export interface Session {
  readonly events: readonly Event[];
  /** Points of honeydew she has given away, and how often she fetched some. */
  readonly gave: number;
  readonly fetched: number;
  /** Where her time went from the first press on, s. What is over is coming near, letting go of the stick, seeing that it wants more, and finding one again. */
  readonly spent: Spent;
}
/** `eats`: over the meals themselves. `waits`: she stands by until it wants more. `fetches`: she is off for a new drop or piece, until she stands before it again. */
export interface Spent {
  eats: number;
  waits: number;
  fetches: number;
}

/** The animal, whichever of the two kinds it is. */
interface Animal extends Eaters {
  readonly name: string;
  /** Its middle and how far round that it goes, and the middle on the ground. */
  place(): { readonly at: Vec3; readonly round: number };
  /** Another frame with her there. */
  step(dt: number, her: Her): void;
  /** It is after her. */
  isAfterHer(): boolean;
  /** It has flown so far that nobody knows of it any more. When she has been away from there for a while it is back at its own place. */
  isGone(): boolean;
  readonly start: WorldPoint;
  readonly height: number;
  dispose(): void;
}
interface Her { at: WorldPoint; x: number; z: number; brings: readonly string[] }

const ME = 'a1', LONG = 0.45, DT = 1 / 30;
/** All of them of the highest level: how long one of a lower takes is read off the same events. */
const WORLD = { ...DEFAULT_SETTINGS, wildLowest: 150, wildHighest: 150 };

async function small(species: 'aphid' | 'housefly', n: number): Promise<Animal> {
  const insects: Insects = await live();
  let c: CreatureState;
  const begins = (): void => insects.update({ passers: [{ at: spot(-400), height: GROUND, length: LONG, speed: 0 }], eye: BESIDE, eyeHeight: GROUND + 2, dt: DT });
  if (species === 'aphid') {
    c = insects.puts({ id: `aphid:75,-50:${n + 1}`, species, cellKey: '75,-50', at: spot(4), height: GROUND, heading: 1, phase: 0.3 });
    begins();
  } else {
    begins();
    const all = of(insects, species);
    c = all[n % all.length];
  }
  const { id } = c, name = nameOf(id) ?? '', now = (): CreatureState => insects.find(id) ?? c;
  return {
    name, height: GROUND, start: world(c.at.wx + 30, c.at.wz + 10),
    place: () => { const it = now(), long = it.lengthMm / 10; return { at: v3(it.at.wx, it.height + long * 0.2, it.at.wz), round: long * 0.5 }; },
    step: (dt, { at, x, z }) => insects.update({ passers: [{ at, height: GROUND, length: LONG, speed: Math.hypot(x, z) }], eye: now().at, eyeHeight: GROUND + 2, dt }),
    moodOf: (who) => insects.moodOf(who), offers: (who, seconds) => insects.offers(who, seconds), had: (who, fills) => insects.had(who, fills), isAfterHer: () => false, isGone: () => insects.find(id) === null, dispose: () => insects.dispose(),
  };
}

function big(species: HunterKey, n: number, hunger: number): Animal {
  const s = new Stage(species, { n, hunger, fps: 1 / DT }), { mind } = s, { name } = mind.moved, her = s.puts(ME, 30, 10), { middle, round } = TRUNKS[species];
  // As in the game: whether it goes for somebody is by its own lot.
  s.temper = WORLD.wildAggression;
  const mouth = (): Vec3 => { const { at, height, forward } = mind.moved; return v3(at.wx + forward.x * round, height + middle, at.wz + forward.z * round); };
  return {
    name, height: 0, start: spotOn(30, 10), place: () => ({ at: v3(mind.moved.at.wx, mind.moved.height + middle, mind.moved.at.wz), round }),
    step: (dt, { at, x, z, brings }) => {
      // As in the game it sees her change her pace a little later than she does (`Beasts.ts`).
      const k = 1 - Math.exp(-dt / 0.07), { going: g } = her;
      Object.assign(her, { at, brings });
      Object.assign(g, { x: g.x + (x - g.x) * k, y: 0, z: g.z + (z - g.z) * k });
      s.step();
    },
    moodOf: (who): Mood | null => (who === name && !mind.isDead ? { calm: mind.isAtEase, fright: mind.frightBy((by) => by === ME), at: mouth() } : null),
    offers: (who, seconds) => who === name && mind.offers(ME, seconds), had: (who, fills) => { if (who === name) mind.had(fills); }, isAfterHer: () => mind.after === ME, isGone: () => false, dispose: () => undefined,
  };
}

/** She goes on until one of the highest level is hers, or for so many minutes. */
export async function session(species: Winnable, player: Player, gift: GiftId, seed: number, minutes = 60): Promise<Session> {
  const roll = mulberry32(seed), between = ([a, b]: readonly [number, number]): number => a + (b - a) * roll();
  const it = species === 'aphid' || species === 'housefly' ? await small(species, seed) : big(species, seed, 0.2 + 0.5 * roll()), wild = new Wilds(), hers = new Hers(), life: Life = { ...grownLife(ME, 'worker'), growth: player.grown }, events: Event[] = [], strokes = species === 'aphid', stand = it.height + 0.15;
  const spent: Spent = { eats: 0, waits: 0, fetches: 0 };
  let won = false, ms = 60_000, gave = 0, fetched = 0, began = -1, away = 0, isOff = false, trust = 0, meals = 0, well = 0;
  // What she carries off a worm in one go.
  const cut = pieceFor({ kind: 'worker', growth: player.grown }, 'earthworm', Infinity, DEFAULT_SETTINGS)?.piece ?? { of: 'earthworm', worth: 0 };
  let piece = 0, jaws: InJaws | null = null;
  const fills = (most = Infinity): void => {
    if (gift === 'drop') life.crop.splice(0, 9, { kind: 'honeydew', amount: Math.min(cropSpace(life), inCrop(life) + most) });
    else jaws = { name: `m:${(piece += 1)}`, of: cut.of, holds: cut.worth };
  }, isOut = (): boolean => !strokes && (gift === 'drop' ? inCrop(life) < MEAL.drop : jaws === null);
  const note = (what: Event['what']): void => { events.push({ t: began < 0 ? 0 : (ms - began) / 60_000, what, trust, meals, well }); };
  fills();
  const tamer = new Tamer({
    wild, settings: () => WORLD, most: () => 100, holds: (_, name) => (jaws?.name === name ? jaws : null), eaten: () => { jaws = null; }, leaves: () => undefined, hers: () => undefined, no: () => undefined, trusts: (_, all: readonly Trusting[]) => hers.trusts(all),
    won: () => { won = true; },
  }), owner = { id: ME, player: 'p-anna01', life };
  const tending = new Tending({
    eaters: it, wild, hers, ask: (ask) => {
      if (ask.ask !== 'feeds') return;
      const had = inCrop(life);
      if (!tamer.feeds(owner, ask, ms)) return;
      gave += had - inCrop(life);
      const t = hers.trust.of(it.name, 0, ms);
      if (won) [trust, meals, well] = [needOf(species, 150), meals + 1, well + 1];
      else if (t !== null) ({ trust, meals, well } = t);
      note(ask.well ? 'well' : 'wrong');
    },
  });
  const her: Her = { at: it.start, x: 0, z: 0, brings: [] };
  let mouth = v3(her.at.wx, stand, her.at.wz), stops = 0, rushes = false, presses = Infinity, fidget = false, fidgets = Infinity, runs = 0;
  while (!won && (ms - Math.max(began, 60_000)) / 60_000 < minutes) {
    ms += DT * 1000;
    if (it.isGone()) {
      // She goes off and comes back to where it lives, and there it is again.
      note('lost');
      her.x = her.z = 0;
      for (const [x, frames] of [[3000, 90], [0, 90]] as const) {
        her.at = world(it.start.wx + x, it.start.wz);
        for (let i = 0; i < frames; i += 1) it.step(DT, her);
      }
      ms += LOOKS_FOR * 1000;
      continue;
    }
    const { at: middle, round } = it.place(), dx = middle.x - her.at.wx, dz = middle.z - her.at.wz, far = Math.hypot(dx, dz) || 1, { now } = tending;
    if (away <= 0 && now !== null) isOff = false;
    if (began >= 0 && tending.isOn) spent.eats += DT;
    else if (began >= 0 && isOff) spent.fetches += DT;
    else if (began >= 0 && now?.dim === true) spent.waits += DT;
    let pace = 0;
    if (runs > 0) {
      // It has gone for her: she gets away, and comes again after a while.
      runs -= DT;
      pace = runs > 12 ? -16 : 0;
    } else if (away > 0) {
      if ((away -= DT) <= 0) fills(FOODS.nectar.holds);
      // Off she goes, and out of its way.
      pace = far - round < 2 ? -player.leaves : far < 40 ? -player.walks : 0;
    } else if (it.isAfterHer()) {
      note('attacked');
      runs = 15;
    } else if (isOut() && !tending.isOn) {
      away = between(FETCHES[gift]);
      isOff = true;
      fetched += 1;
    } else if (!tending.isOn) {
      // As soon as the button is there she stops, or as soon as her thumb does.
      stops = now === null ? player.stops : stops - DT;
      if (far - round > player.slows * 1.5) rushes = roll() < player.rushes;
      if (stops > 0 && far > round) pace = far - round < player.slows && !rushes ? player.comes : player.walks;
    }
    const { reaches } = tending;
    if (tending.isOn && fidget && (fidgets -= DT) <= 0) pace = -player.comes;
    // The last bit she goes by herself, until her mouth is where it is to be.
    else if (reaches !== null && Math.hypot(reaches.at.x - mouth.x, reaches.at.z - mouth.z) > 0.12) pace = MEAL.nears;
    her.x = (dx / far) * pace;
    her.z = (dz / far) * pace;
    her.at = world(her.at.wx + her.x * DT, her.at.wz + her.z * DT);
    her.brings = tending.brings(life, jaws);
    it.step(DT, her);
    // She presses when she has seen that it takes something.
    const ready = now !== null && !now.dim && !tending.isOn;
    mouth = v3(her.at.wx + (dx / far) * 0.2, stand, her.at.wz + (dz / far) * 0.2);
    presses = !ready ? Infinity : presses === Infinity ? between(player.sees) : presses - DT;
    const gives = presses <= 0, wasOn = tending.isOn, had = events.length;
    if (gives && began < 0) began = ms;
    tending.update({ dt: DT, worldMs: ms, settings: WORLD, mouth, speed: Math.abs(pace), life, jaws, near: () => [{ name: it.name, at: middle, round }], on: it.name, foe: null, fights: false, idle: away > 0 || runs > 0, gives });
    if (!wasOn && tending.isOn) {
      fidget = roll() < player.fidgets;
      fidgets = 0.7 + 1.5 * roll();
    }
    if (wasOn && !tending.isOn && events.length === had) note('off');
  }
  it.dispose();
  return { events, gave, fetched, spent };
}
