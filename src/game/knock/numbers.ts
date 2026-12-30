/**
 * PUTTING AN ANIMAL TO SLEEP, in numbers (`data/torpor.json`), and what of it goes by the species. FOUR THINGS ARE KEPT APART, and none of them follows from another (Joshua, 2026-12-30):
 *
 *   HEALTH          none left, and it is dead. A dead one is nobody's
 *   TORPOR          as much as it takes, and it falls asleep. None left, and it wakes up
 *   TAMING          begins at nothing when it falls asleep, and goes up only when it eats
 *   EFFECTIVENESS   how well that went: so many levels it gets on top
 *
 * WHO CAN BE PUT TO SLEEP says its row in `data/creatures.json`, and who can be won over that way `data/tame.json`. An earthworm falls asleep like anybody, and is nobody's afterwards.
 *
 * Pure. The server runs this file.
 */
import type { Living } from '../ants/kinds';
import raw from '../data/torpor.json';
import { jawsOf } from '../fight/prey';
import type { WorldSettings } from '../settings';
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
  readonly sting: DoseRow;
  readonly help: DoseRow & { readonly hurts: number; readonly every: number };
  readonly stacks: number;
  readonly fades: { readonly asleep: number };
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
  const plain = ((recovers ?? 0) / capacity) * most, awake = plain * knockFade;
  return { most, awake, asleep: plain * TORPOR.fades.asleep * sleepFade };
}

/** So much torpor one sting of hers is worth, all of it. */
export const stingOf = (her: Living, { knockPower }: Pick<KnockSettings, 'knockPower'>): number => (TORPOR.sting.atOnce + TORPOR.sting.slowly) * jawsOf(her) * knockPower;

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

/** How gladly it eats meat of that animal, or what an ant gives it out of her crop: 0 only just .. 1 best of all there is meat of. Whoever hunts eats any. */
export const wantsMeat = (species: CreatureKey, of: string): number => {
  const best = bestOf(species), habits = habitsFor(species);
  if (of === OF_CROP) return best <= 0 || habits === null ? 0 : Math.min(1, Math.max(likes(habits, 'nectar'), likes(habits, 'sap')) / best);
  return best <= 0 ? 0 : Math.min(1, gladly(species, of) / best);
};

/** The meat it likes best, in words, or '': one is as good as another. */
export function likesMeat(species: CreatureKey): string {
  const best = MEATS.filter((of) => wantsMeat(species, of) >= 0.99);
  if (best.length === 0 || best.length === MEATS.length) return 'Any meat';
  // Nobody has to read the name of every spider there is.
  const words = [...new Set(best.map((of) => CREATURES[of].meat?.name ?? ''))];
  return words.join(' or ');
}
