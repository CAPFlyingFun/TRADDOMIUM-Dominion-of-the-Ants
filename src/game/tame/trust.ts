/**
 * HOW MUCH IT TRUSTS HER, and what a meal comes to. Each in one line:
 *
 *   what it takes      = trust of its size + perLevel × (level − 1)
 *   a meal             = 100 × (½ + ½ × how gladly it eats that, against what it likes best) × what is in it against a drop, once at the least and twice at the most
 *   being stroked      = 100
 *   a mistake          = − 100, and one meal more that didn't go well
 *   whom it forgets    after ten minutes without a meal, 100 every two minutes
 *
 * How gladly one eats something is what its own prey table says (`likes` in `wildlife/habits.ts`). What it doesn't eat nobody can give it, so that can't go wrong.
 *
 * Pure. The server runs this file.
 */
import data from '../data/tame.json';
import { insectParts, sortOf } from '../life/names';
import { plain } from '../told';
import { habitsFor, isFood, likes, type Habits } from '../wildlife/habits';
import { isCreature, type CreatureKey } from '../wild/species';
import { DROP, STROKE, WAYS, type Gift, type Trusting, type Way } from './contract';

type Size = keyof Pick<typeof data.sizes, 'small' | 'middle' | 'large'>;
interface BySize {
  readonly trust: number;
  readonly perLevel: number;
  /** s */
  readonly every: number;
}
export interface Taming extends BySize {
  readonly way: Way;
  /** It comes along by itself once it is hers. */
  readonly follows: boolean;
}
interface Numbers {
  readonly sizes: Readonly<Record<Size, BySize>>;
  readonly kinds: Readonly<Record<CreatureKey, Partial<BySize> & { readonly way: Way; readonly size: Size; readonly follows?: boolean }>>;
  readonly meal: { readonly worth: number; readonly least: number; readonly most: number; readonly drop: number; readonly takes: number; readonly reach: number; readonly nears: number; readonly settles: number; readonly peace: number; readonly again: number };
  readonly forgets: { readonly after: number; readonly each: number };
  readonly bonus: { readonly most: number; readonly earned: number };
  readonly own: { readonly back: number; readonly begins: number; readonly fills: number; readonly honeydew: number };
}
const { sizes, kinds, meal, forgets, bonus, own: ofHers } = plain(data) as Numbers;
export const MEAL = meal, FORGETS = forgets, BONUS = bonus, OWN = ofHers;

const TAMING = Object.freeze(Object.fromEntries(Object.entries(kinds).map(([kind, { way, size, ...own }]): [string, Taming] => {
  if (!WAYS.includes(way) || sizes[size] === undefined) throw new Error(`data/tame.json: nobody knows how to win over a ${kind}`);
  return [kind, Object.freeze({ follows: true, ...sizes[size], ...own, way })];
}))) as Readonly<Record<CreatureKey, Taming>>;

/** How one of these is won over, and how long that takes. */
export const tamingOf = (species: CreatureKey): Taming => TAMING[species];
/** Can anybody do it in peace? */
export const canBeWon = (species: string): species is CreatureKey => isCreature(species) && (TAMING[species].way === 'feeds' || TAMING[species].way === 'strokes');

/** Points of trust it takes until it is hers. */
export const needOf = (species: CreatureKey, level: number): number => TAMING[species].trust + TAMING[species].perLevel * (Math.max(1, level) - 1);

// ---- A meal ----------------------------------------------------------------------------------------

/** What is in a gift, for its prey table: any one of these, whichever it likes best. `of`: the animal a piece of meat is from. */
export function wordsOf(gift: Gift, of?: string): readonly string[] {
  if (gift === DROP) return ['nectar', 'sap'];
  const sort = sortOf(gift);
  return sort === 'piece' ? ['carrion', ...(of === undefined ? [] : [of])] : sort === 'thing' ? ['litter'] : [];
}
const bestOf = ({ eats }: Habits): number => Math.max(0, ...Object.values(eats).map((v) => v ?? 0));

/** How gladly it would have that, 0 not at all .. 1 best of all. */
export function wantsOf(species: CreatureKey, gift: Gift, of?: string): number {
  const { way } = TAMING[species], habits = habitsFor(species);
  if (way === 'strokes') return gift === STROKE ? 1 : 0;
  if (way !== 'feeds' || habits === null) return 0;
  const best = bestOf(habits);
  return best <= 0 ? 0 : Math.max(0, ...wordsOf(gift, of).map((what) => likes(habits, what))) / best;
}

/** Points of trust such a meal is worth when it goes well. 0: it doesn't eat that. `holds`: points of food that are in it, of what is in her jaws. */
export const worthOf = (species: CreatureKey, gift: Gift, of?: string, holds = 0): number => worthAs(wantsOf(species, gift, of), gift, holds);

/** The same, of one that would have it so gladly. */
export function worthAs(wants: number, gift: Gift, holds: number): number {
  if (wants <= 0) return 0;
  if (gift === STROKE) return meal.worth;
  const much = gift === DROP ? 1 : Math.min(meal.most, Math.max(1, holds / meal.drop));
  return meal.worth * (meal.least + (1 - meal.least) * wants) * much;
}

/** What it likes, in words: `something sweet and meat`. What it hardly eats isn't said. Of one that is stroked, or that nobody can win over, ''. */
export function likedBy(species: CreatureKey): string {
  const habits = habitsFor(species);
  if (TAMING[species].way !== 'feeds' || habits === null) return '';
  const all: Record<string, number> = {}, best = bestOf(habits);
  for (const [what, much = 0] of Object.entries(habits.eats)) {
    const word = what === 'sap' || what === 'nectar' ? 'something sweet' : what === 'litter' ? 'rotten leaves' : isFood(what) ? 'meat' : what === 'fly' ? 'flies' : '';
    if (word !== '') all[word] = Math.max(all[word] ?? 0, much / best);
  }
  const words = Object.entries(all).sort((a, b) => b[1] - a[1]).filter(([, much]) => much >= SAID).map(([word]) => word);
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}
/** What it likes less than this, against what it likes best, isn't worth a word. */
const SAID = 0.3;

// ---- Trust -----------------------------------------------------------------------------------------

const MINUTE = 60_000;

/** What is left of its trust by then: whom nobody sees to forgets. */
export function trustBy({ trust, at }: Trusting, worldMs: number): number {
  const over = worldMs - at - forgets.after * MINUTE;
  return over <= 0 ? trust : Math.max(0, trust - meal.worth * Math.floor(over / (forgets.each * MINUTE) + 1e-9));
}

/** s until it takes something from her again, and how long that is in all. 0: it does now. After a bite it wants to be left alone for longer. */
export function waitsFor(species: CreatureKey, { at, meals, bitten = -Infinity }: Trusting, worldMs: number): { readonly left: number; readonly of: number } {
  const { every } = TAMING[species], fed = meals > 0 ? every - (worldMs - at) / 1000 : 0, sore = meal.peace - (worldMs - bitten) / 1000;
  return sore > fed ? { left: Math.max(0, sore), of: meal.peace } : { left: Math.max(0, fed), of: every };
}

/** How it is after one more meal, worth so much. `went` false: that was a mistake. */
export function after(was: Trusting | null, who: Pick<Trusting, 'name' | 'generation' | 'by'>, worth: number, went: boolean, worldMs: number): Trusting {
  const { trust, meals, well, bitten } = was === null ? { trust: 0, meals: 0, well: 0, bitten: undefined } : { ...was, trust: trustBy(was, worldMs) };
  return { ...who, trust: Math.max(0, trust + (went ? worth : -meal.worth)), meals: meals + 1, well: well + (went ? 1 : 0), at: Math.round(worldMs), ...(bitten === undefined ? {} : { bitten }) };
}

/** And after she or hers have bitten it. That is a mistake if it had any trust in her; whoever goes on biting has made only the one. */
export function bitten(was: Trusting | null, who: Pick<Trusting, 'name' | 'generation' | 'by'>, worldMs: number): Trusting {
  const again = was?.bitten !== undefined && worldMs - was.bitten < meal.again * 1000, now = Math.round(worldMs);
  if (was === null || was.meals <= 0) return { ...who, trust: 0, meals: 0, well: 0, at: now, bitten: now };
  return { ...(again ? was : after(was, who, 0, false, worldMs)), bitten: now };
}

/** The share of its meals that went well, 0..1. */
export const wellOf = ({ meals, well }: Pick<Trusting, 'meals' | 'well'>): number => (meals <= 0 ? 1 : well / meals);

/** So many good meals it takes, one after another, each worth so much. */
export const mealsFor = (species: CreatureKey, level: number, worth: number): number => Math.ceil(needOf(species, level) / worth - 1e-9);

/** Out of a save or off the wire, or null: that is nobody's trust. One of a species only a newer version knows is kept as it is. */
export function readTrusting(raw: unknown): Trusting | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { name, generation, by, trust, meals, well, at, bitten: hurt } = raw as Record<string, unknown>, isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0, isPoints = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  if (typeof name !== 'string' || insectParts(name) === null || !isCount(generation) || !isPoints(trust) || !isCount(meals) || !isCount(well) || well > meals || !isPoints(at)) return null;
  return { name, generation, ...(typeof by === 'string' && /^p-[a-z0-9]{4,20}$/.test(by) ? { by } : {}), trust, meals, well, at, ...(isPoints(hurt) ? { bitten: hurt } : {}) };
}
