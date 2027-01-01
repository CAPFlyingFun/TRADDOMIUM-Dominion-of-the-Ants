/**
 * PUTTING AN ANIMAL TO SLEEP, in numbers (`data/torpor.json`), and what of it goes by the species. FOUR THINGS ARE KEPT APART, and none of them follows from another (Joshua, 2026-12-30):
 *
 *   HEALTH          none left, and it is dead. A dead one is nobody's
 *   TORPOR          as much as it takes, and it falls asleep. None left, and it wakes up
 *   TAMING          begins at nothing when it falls asleep, and goes up only when it eats
 *   EFFECTIVENESS   how well that went: so many levels it gets on top
 *
 * WHO CAN BE PUT TO SLEEP says its row in `data/creatures.json`, and who can be won over that way `data/tame.json`. WHAT IT EATS THEN is its own prey table's to say (`data/habits.json`): whoever hunts eats any meat and drinks what an ant has in her
 * second stomach, and an earthworm eats what rots on the ground and nothing else (Joshua, 2026-12-31).
 *
 * Pure. The server runs this file.
 */
import type { AbilityId } from '../abilities/table';
import type { Living } from '../ants/kinds';
import raw from '../data/torpor.json';
import { signatureOf, stingRow, SIGNATURE } from './stings';
import { jawsOf } from '../fight/prey';
import { WORM, type WorldSettings } from '../settings';
import { tamingOf } from '../tame/trust';
import { plain } from '../told';
import { statsOf } from '../wild/numbers';
import type { Being } from '../wild/contract';
import { CREATURE_KEYS, CREATURES, type CreatureKey } from '../wild/species';
import { habitsFor, likes } from '../wildlife/habits';

interface DoseRow {
  readonly atOnce: number;
  readonly slowly: number;
  readonly seconds: number;
}
interface Numbers {
  readonly help: DoseRow & { readonly hurts: number; readonly every: number };
  readonly stacks: number;
  readonly fades: { readonly awake: number; readonly asleep: number };
  readonly drowsy: { readonly from: number; readonly slower: number };
  readonly intent: { readonly lasts: number };
  readonly calm: { readonly worth: number; readonly every: number };
  readonly food: { readonly first: number; readonly portion: number; readonly most: number; readonly reach: number };
  readonly quality: { readonly clean: number; readonly hurt: number; readonly poor: number };
}
export const TORPOR = plain(raw) as Numbers;

/** What of the world's settings has a say in it. */
export type KnockSettings = Pick<WorldSettings, 'knockPower' | 'knockFade' | 'sleepFade' | 'sedative' | 'tameSpeed' | 'tameLoss' | 'tameBonus'>;

/** What this very one takes until it sleeps, and how much of that goes again in a second, awake and asleep. Null: it can't be put to sleep. */
export interface Takes {
  readonly most: number;
  readonly awake: number;
  readonly asleep: number;
}
export function takesOf(who: Pick<Being, 'species' | 'level' | 'size' | 'wild'>, { knockFade, sleepFade }: Pick<KnockSettings, 'knockFade' | 'sleepFade'>): Takes | null {
  const { torpor: { capacity, recovers } } = CREATURES[who.species], most = statsOf(who).torpor;
  if (most === null || capacity === null || most <= 0) return null;
  // A strong one takes more, and comes round in the same time.
  const plain = ((recovers ?? 0) / capacity) * most;
  return { most, awake: plain * TORPOR.fades.awake * knockFade, asleep: plain * TORPOR.fades.asleep * sleepFade };
}

/**
 * So much torpor one sting of hers is worth, all of it: what her species' sting is worth (`stings.ts`) times her jaws times what the world allows. `id`: which of
 * her stings, or left out for her signature.
 */
export const stingOf = (her: Living, { knockPower }: Pick<KnockSettings, 'knockPower'>, id: AbilityId = SIGNATURE): number =>
  (stingRow(her.speciesId, id) ?? signatureOf(her.speciesId)).torpor * jawsOf(her) * knockPower;

/** What the prick itself takes off its health, points. */
export const prickOf = (her: Living, id: AbilityId = SIGNATURE): number => (stingRow(her.speciesId, id) ?? signatureOf(her.speciesId)).hurts * jawsOf(her);

/** Can one be won over while it sleeps? */
export const isFedAsleep = (species: CreatureKey): boolean => tamingOf(species).way === 'knockout';

// ---- What it eats ----------------------------------------------------------------------------------

/** Those there is meat of. */
const MEATS = CREATURE_KEYS.filter((key) => CREATURES[key].meat !== undefined);
const gladly = (species: CreatureKey, of: string): number => {
  const habits = habitsFor(species);
  return habits === null ? 0 : Math.max(likes(habits, of), likes(habits, 'carrion'));
};
const BEST = new Map<CreatureKey, number>();
function bestOf(species: CreatureKey): number {
  let best = BEST.get(species);
  if (best === undefined) BEST.set(species, best = Math.max(0, ...MEATS.map((of) => gladly(species, of))));
  return best;
}

/** What is left of any food in an ant's second stomach (`life/crop.ts`): all of them can drink that, and few like it much. */
export const OF_CROP = 'crop';

/** What rots on the ground, a leaf, a twig or a piece of bark, as something laid before one that sleeps. */
export const OF_LITTER = 'litter';
/** How gladly it eats one of those, by its own table and against nothing else. */
const sweetly = (species: CreatureKey): number => { const h = habitsFor(species); return h === null ? 0 : Math.max(likes(h, 'nectar'), likes(h, 'sap')); };
const rotten = (species: CreatureKey): number => { const h = habitsFor(species); return h === null ? 0 : likes(h, 'litter'); };

/** It hunts, or eats what is dead. */
const eatsMeat = (species: CreatureKey): boolean => bestOf(species) > 0 || (habitsFor(species)?.hunts ?? null) !== null;

/** Does it eat that at all while it sleeps: meat of that animal, a drop out of an ant's crop, or what rots? What it doesn't nobody can lay before it. Whoever hunts eats meat of any animal, and drinks a drop. */
export const takesFood = (species: CreatureKey, of: string): boolean => (of === OF_LITTER ? rotten(species) > 0 : eatsMeat(species) || (of === OF_CROP && sweetly(species) > 0));

/** How gladly it eats that: 0 only just, or not at all (`takesFood`) .. 1 best of all there is for it. */
export const wantsFood = (species: CreatureKey, of: string): number => {
  const best = Math.max(bestOf(species), rotten(species));
  // An orb weaver lives on what flies, and there is no meat of that. So one is as good as another to her, as her card says, and none is a poor meal.
  if (best <= 0) return of !== OF_LITTER && of !== OF_CROP && eatsMeat(species) ? 1 : 0;
  return Math.min(1, (of === OF_LITTER ? rotten(species) : of === OF_CROP ? sweetly(species) : gladly(species, of)) / best);
};

/** What it likes best, in words. */
export function likesBest(species: CreatureKey): string {
  if (!takesFood(species, 'meat')) return 'Dead leaves, bark and twigs';
  const best = MEATS.filter((of) => wantsFood(species, of) >= 0.99);
  if (best.length === 0 || best.length === MEATS.length) return 'Any meat';
  // Nobody has to read the name of every spider there is.
  const words = [...new Set(best.map((of) => CREATURES[of].meat?.name ?? ''))];
  return words.join(' or ');
}

/** What is to be brought to it, in a word or two: `meat`, or `dead leaves`. Whoever eats both is brought meat. */
export const foodWord = (species: CreatureKey): string => (takesFood(species, 'meat') ? 'meat' : takesFood(species, OF_LITTER) ? 'dead leaves' : 'something sweet');

/** cm from the end of one that lies there. */
const BY_A_WORM = 4;
/** So near to where it lies she has to be to see to it, cm: beside whichever part of it. Where a worm lies is told by its middle, and it is long. */
export const reachTo = ({ species, size }: Pick<Being, 'species' | 'size'>): number => (species === 'earthworm' ? Math.max(TORPOR.food.reach, (WORM.long * size) / 2 + BY_A_WORM) : TORPOR.food.reach);
