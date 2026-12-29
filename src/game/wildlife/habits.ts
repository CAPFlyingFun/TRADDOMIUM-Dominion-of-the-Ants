/**
 * HOW EVERY KIND OF ANIMAL LIVES (`data/habits.json`): one row for a kind, by the workbook's id like everything that is about all of them. Every number in the data has a plain line beside it that says what it does. Here they are without.
 *
 * THREE THINGS JOSHUA WANTS KEPT APART (2026-12-28), and they are:
 *
 *   DANGER       what one is capable of hunting or fighting, 0 to 3. The workbook's (`kind.danger`), and never asked when it is decided WHETHER one attacks
 *   AGGRESSION   how likely it begins with somebody in one meeting, when nothing speaks for it or against it. What does is `begins`
 *   HUNTING      how it searches, comes near and catches (`hunts`), and what for: how hungry it is and what it eats how gladly
 *
 * EACH KIND HAS A PREY TABLE OF ITS OWN (`eats`). It goes by the workbook's id, or by a whole group of it (`fly`), or by a word for what is no animal. An ant is told apart where it matters: `ant`, `ant-winged` while she flies, `ant-queen`
 * alone. Whatever isn't in it is nothing to eat (`likes`). How much of its hunger somebody takes away goes by how long both are (`fillOf`), so no row needs a number for each of its prey.
 *
 * NOT ALL OF THEM ARE IN THE GAME. A row is only a row: nobody makes an animal because it has one.
 *
 * Pure. The server runs this file.
 */
import table from '../data/habits.json';
import { plain } from '../told';
import { isCreature, type CreatureKey } from '../wild/species';
import { kindFor, kindOf, type About, type Kind } from './kinds';

/** What there is to eat that is no animal: what runs out of a stem, what is in a flower, what lies rotten on the ground, and what is dead. */
export type FoodWord = 'sap' | 'nectar' | 'litter' | 'carrion';
export type AntWord = 'ant' | 'ant-winged' | 'ant-queen';
/** It lets them come into its web, it sits still until somebody is in reach, it comes nearer and nearer unseen, it runs them down, or several do it. */
export type Way = 'web' | 'ambush' | 'stalks' | 'runs' | 'together';

/** 0 is full and 1 starving. Minutes are the world's own (`worldMs`). */
export interface Hunger {
  readonly lasts: number;
  readonly seeks: number;
  readonly risks: number;
  readonly fills: number;
  readonly takes: number;
}

/** What turns the chance up and down that one begins. The same for all, but for what a row says otherwise. */
export interface Begins {
  readonly parts: number;
  readonly full: number;
  readonly best: number;
  readonly starving: number;
  readonly enough: number;
  readonly morsel: number;
  readonly weaker: number;
  readonly fair: number;
  readonly dares: number;
  readonly bold: number;
  readonly company: number;
  readonly guarded: number;
  readonly beside: number;
  readonly intrudes: number;
  readonly whole: number;
  readonly winded: number;
  readonly far: number;
  readonly quick: number;
  readonly steep: number;
}

export interface Notices {
  readonly sees: number;
  readonly aside: number;
  readonly still: number;
  readonly dark: number;
  readonly feels: number;
}

export interface Defends {
  readonly warns: boolean;
  readonly fights: number;
  readonly runs: number;
  readonly hurt: number;
  /** Null: however many. */
  readonly crowd: number | null;
  readonly rounds: number;
}

export interface Habits {
  /** What the workbook says of it: how dangerous it is, when it is about, how long it is. */
  readonly kind: Kind;
  readonly aggression: number;
  readonly startles: number;
  readonly hunger: Hunger;
  readonly eats: Readonly<Partial<Record<string, number>>>;
  readonly begins: Begins;
  /** Null: the engine has its own (`engine/creatures/species.ts`). */
  readonly notices: Notices | null;
  readonly territory: { readonly roams: number; readonly suffers: number };
  readonly follows: { readonly leash: number; readonly patience: number };
  readonly defends: Defends;
  /** Null: it hunts nobody. */
  readonly hunts: Way | null;
}

type Row = Omit<Habits, 'kind' | 'begins'> & { readonly begins?: Partial<Begins> };

const BEGINS = plain(table.begins) as Begins, LIGHT = plain(table.light) as { readonly day: number; readonly dusk: number };
/** Whom it takes when there are several. */
export const PICKS = plain(table.picks) as { readonly near: number; readonly easy: number; readonly minds: number; readonly angry: number; readonly keeps: number };
/** What it does with whom it has caught, and when it isn't hungry. */
export const MEALS = plain(table.meals) as { readonly aside: readonly [number, number]; readonly least: number; readonly lazes: number };
/** Somebody brings it something it likes (`tame/`). */
export const GIFTS = plain(table.gifts) as { readonly gently: number; readonly near: number; readonly still: number; readonly lingers: number; readonly faces: number };

const BY_ID = new Map(Object.entries(table.kinds).map(([id, raw]): readonly [string, Habits] => {
  const kind = kindOf(id), { begins, ...row } = plain(raw) as Row;
  if (kind === null) throw new Error(`data/habits.json has a row for ${id}, and the workbook knows no such kind`);
  return [id, Object.freeze({ ...row, kind, begins: Object.freeze({ ...BEGINS, ...begins }) })];
}));

/** s: so long it is remembered how hungry one was, and where, that nobody has awake any more. After that the clockwork knows better (`clock.ts`). */
export const KNOWN = 600;

/** All rows there are, in the order of the file. */
export const HABITS: readonly Habits[] = Object.freeze([...BY_ID.values()]);

/** How the kind with this id of the workbook's lives, or null: it has no row. */
export const habitsOf = (id: string): Habits | null => BY_ID.get(id) ?? null;
/** The same for one of the game's animals, by its own key. */
export const habitsFor = (game: CreatureKey): Habits | null => habitsOf(kindFor(game).id);

const FOOD: ReadonlySet<string> = new Set<FoodWord>(['sap', 'nectar', 'litter', 'carrion']), ANTS: ReadonlySet<string> = new Set<AntWord>(['ant', 'ant-winged', 'ant-queen']);
export const isFood = (what: string): what is FoodWord => FOOD.has(what);
export const isAnt = (what: string): what is AntWord => ANTS.has(what);

/** The kind that is meant: by the game's key or by the workbook's id. */
const meant = (what: string): Kind | null => (isCreature(what) ? kindFor(what) : kindOf(what));

/** How whoever is called that lives: by the game's key or by the workbook's id. Null: an ant, or nobody who has a row. */
export function habitsNamed(what: string): Habits | null {
  const kind = meant(what);
  return kind === null ? null : habitsOf(kind.id);
}

/** How gladly it eats that, 0 never to 1 best of all. `what`: one of the game's animals or of the workbook's by its key, an ant by one of the words for her, or a word for what is no animal. */
export function likes({ eats }: Pick<Habits, 'eats'>, what: string): number {
  if (isFood(what)) return eats[what] ?? 0;
  if (isAnt(what)) return eats[what] ?? eats.ant ?? 0;
  const kind = meant(what);
  return kind === null ? 0 : eats[kind.id] ?? eats[kind.group] ?? 0;
}

/** How much of its hunger somebody so long takes away from one that is so long itself, 0..1. */
export const fillBy = ({ hunger: { fills } }: Pick<Habits, 'hunger'>, long: number, own: number): number => Math.min(1, fills * (long / own) ** 2);

/** The usual ant, for whoever has none before it to measure: the red fire ant's usual worker. */
const USUAL_ANT = 'ant.fire.red';

/** How long the usual one of these is, mm. Null: it is no animal, or nobody knows it. */
export const usualMm = (what: string): number | null => meant(isAnt(what) ? USUAL_ANT : what)?.lengthMm[1] ?? null;

/** The same for one of these, each `size` and `own` times as long as the mean of its kind. What is no animal fills it, if it eats that at all. */
export function fillOf(habits: Habits, what: string, size = 1, own = 1): number {
  if (likes(habits, what) <= 0) return 0;
  if (isFood(what)) return 1;
  const mm = usualMm(what);
  return mm === null ? 0 : fillBy(habits, mm * size, habits.kind.lengthMm[1] * own);
}

/** Is it the time of day for one that is about then? `light`: 0 the darkest night to 1 broad day. Whoever is about when it is damp is so by night. */
export function isAbout(about: About, light: number): boolean {
  if (about === 'any') return true;
  if (about === 'day') return light >= LIGHT.day;
  return light < (about === 'dusk' ? LIGHT.dusk : LIGHT.day);
}
