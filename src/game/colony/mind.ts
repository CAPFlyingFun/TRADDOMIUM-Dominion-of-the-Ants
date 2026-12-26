/**
 * WHAT A NESTMATE DOES NEXT. Everybody has a day of her own: when she rests and what she is mostly at in between follows from her
 * number, her nest and the world's clock, so no two go the same round, and whoever comes back to a nest after a while finds
 * them where their day has brought them. On top of that comes how things stand: whoever is hungry or thirsty sees to that
 * first, nobody goes for what there is none of, and where enough are at something already she does something else.
 *
 * WORKERS mostly look about, look for food and water and carry home, SOLDIERS mostly patrol, guard and go along with somebody.
 * Neither is barred from anything: it is all a matter of how much they like it (`data/colony.json`).
 *
 * WHO COMES WHEN SOMEBODY CALLS is decided here too: those who can be there soon enough, soldiers first.
 *
 * Nothing in here knows the ground or walks a step: that is `Colony.ts`.
 *
 * Pure.
 */
import { stableHash } from '../../engine/world/random';
import type { AntKindId } from '../ants/kinds';
import numbers from '../data/colony.json';
import type { Activity } from './contract';

export const COLONY_NUMBERS = numbers;

/** What she can set out for. `seed`, `sweet`, `dew` and `meat` are looked for, taken home and put where they belong. */
export const WISHES = ['explores', 'seed', 'sweet', 'dew', 'meat', 'guards', 'patrols', 'escorts', 'rests'] as const;
export type Wish = (typeof WISHES)[number];
type Work = Exclude<Wish, 'rests'>;
const WORK = WISHES.filter((w): w is Work => w !== 'rests');

const { rhythm, likes, most, needs, call } = numbers;
const SALT = 0x3ab7;
/** A number of her own, 0..1: the same on every phone for the same question. */
export const dice = (seed: number, n: number, question: number): number => stableHash(seed * 64 + n, question, SALT);
const between = ([a, b]: readonly number[], t: number): number => a + (b - a) * t;

/** What her day says she is at. */
export interface Day {
  readonly wish: Wish;
  /** Seconds of the world's age: since when, and until when. */
  readonly from: number;
  readonly until: number;
  /** Another number for every such piece of her day, for whatever else is left to chance in it. */
  readonly piece: number;
}

function likely(kind: AntKindId, roll: number, weigh: (work: Work) => number): Work | null {
  const weights = WORK.map((w) => likes[kind][w] * weigh(w)), all = weights.reduce((a, b) => a + b, 0);
  if (!(all > 0)) return null;
  let left = roll * all;
  for (let i = 0; i < WORK.length; i += 1) if ((left -= weights[i]) < 0) return WORK[i];
  return WORK[weights.length - 1];
}

/** `seed`: her nest's. `seconds`: how old the world is. */
export function dayOf(seed: number, n: number, kind: AntKindId, seconds: number): Day {
  const cycle = between(rhythm.cycle, dice(seed, n, 1)), rests = cycle * between(rhythm.rests, dice(seed, n, 2)), at = seconds + cycle * dice(seed, n, 3), round = Math.floor(at / cycle), into = at - round * cycle, start = seconds - into;
  if (into < rests) return { wish: 'rests', from: start, until: start + rests, piece: round * 8 };
  const slots = Math.round(between(rhythm.slots, dice(seed, n, 10 + round))), long = (cycle - rests) / slots, slot = Math.min(slots - 1, Math.floor((into - rests) / long)), piece = round * 8 + slot + 1;
  // Something dead lies about only now and then: no day is built on it.
  return { wish: likely(kind, dice(seed, n, 100 + piece), (w) => (w === 'meat' ? 0 : 1)) as Work, from: start + rests + slot * long, until: start + rests + (slot + 1) * long, piece };
}

/** How it is with her, 0..1. */
export interface Having {
  readonly food: number;
  readonly water: number;
}

/** What the others of her nest are at, and what there is to be had. */
export interface AtHome {
  /** How many are at this. */
  at(wish: Wish): number;
  /** There is some of it, as far as anybody knows. */
  has(wish: 'seed' | 'sweet' | 'dew' | 'meat'): boolean;
  /** There is somebody out there to go along with. */
  readonly company: boolean;
}

/** `roll`: 0..1, another one each time she is asked. */
export function chooses(kind: AntKindId, day: Day, her: Having, home: AtHome, roll: number): Wish {
  const can = (w: Work): boolean => home.at(w) < most[w] && (w === 'escorts' ? home.company : w === 'seed' || w === 'sweet' || w === 'dew' || w === 'meat' ? home.has(w) : true);
  // What she needs herself comes before everything.
  if (her.water < needs.enough && her.water <= her.food && home.has('dew')) return 'dew';
  if (her.food < needs.enough && home.has('sweet')) return 'sweet';
  if (day.wish === 'rests' && home.at('rests') < most.rests) return 'rests';
  return likely(kind, roll, (w) => (can(w) ? (w === day.wish ? numbers.today : 1) : 0)) ?? 'explores';
}

/** What others see her at while she is on her way to what she set out for. */
export const doingOf = (wish: Wish): Activity => (wish === 'seed' || wish === 'sweet' || wish === 'dew' || wish === 'meat' ? 'seeks' : wish);

// ---- A call ----------------------------------------------------------------------

/** One who has heard it. */
export interface Hearer {
  readonly name: string;
  readonly kind: AntKindId;
  readonly doing: Activity;
  /** Seconds she would take to be there from where she is, running. */
  readonly seconds: number;
}

/** What it takes her to let go of what she is at, seconds. */
export const letsGo = (doing: Activity): number => (doing === 'rests' ? call.resting : doing === 'hauls' ? call.hauling : doing === 'guards' ? call.guarding : 0);

/**
 * Who comes: whoever can be there soon enough, and no more than there is something for them to do. Soldiers go first, though a
 * worker who is much nearer goes before one who is far off. One who guards stays, so that nursery and store are never left
 * alone. `most`: how many can be of use.
 */
export function answers(all: readonly Hearer[], limit: number = call.most): readonly string[] {
  const free = all.filter(({ doing, seconds }) => doing !== 'answers' && doing !== 'fights' && seconds + letsGo(doing) <= call.within);
  const guards = free.filter(({ doing }) => doing === 'guards').sort((a, b) => b.seconds - a.seconds);
  // The farthest of the guards, for the others are of more use.
  const stays = guards.length > 0 && guards.length === all.filter(({ doing }) => doing === 'guards').length ? guards[0].name : '';
  const cost = ({ kind, doing, seconds }: Hearer): number => seconds + letsGo(doing) - (kind === 'soldier' ? call.soldiersFirst : 0);
  return free.filter(({ name }) => name !== stays).sort((a, b) => cost(a) - cost(b)).slice(0, limit).map(({ name }) => name);
}
