/**
 * WHAT SHE HAS UNLOCKED, AND WHAT SHE HAS EQUIPPED. Unlocked follows from the table: what is in the game, what her kind can do at her age, what she has learned, and
 * what the world allows. Nobody keeps it.
 *
 * Equipped is all of that but what she has put away. Only what she PUT AWAY is kept, as part of her life: so whatever she grows into is ready
 * to be used the moment it is hers, and a life from before there was a choice has everything.
 *
 * She puts something away or takes it up again only where she is safe, and the host has the last word on that (`Host.onEquip`): in her own nest, and not
 * right after a fight. A resting burrow will be such a place too.
 *
 * Pure. The server runs this file.
 */
import type { Living } from '../ants/kinds';
import { FIGHT, type WorldSettings } from '../settings';
import { ABILITIES, ABILITY_IDS, isAbilityId, isAllowed, isHers, type AbilityId } from './table';

/** Whoever can put something away. */
export interface Equipped extends Living {
  /** What she doesn't use, by name. Left out: nothing. */
  readonly unequipped?: readonly AbilityId[];
}

type World = Pick<WorldSettings, 'fantasyAbilities'>;

export const isUnlocked = (her: Living, id: AbilityId, world: World): boolean => isHers(her, id) && isAllowed(id, world);
export const isEquipped = ({ unequipped }: Pick<Equipped, 'unequipped'>, id: AbilityId): boolean => unequipped === undefined || !unequipped.includes(id);

/** What she can use, in the order of the table. */
export const usableBy = (her: Equipped, world: World): readonly AbilityId[] => ABILITY_IDS.filter((id) => isUnlocked(her, id, world) && isEquipped(her, id));

/** From a save, or off the wire. Undefined: nothing is put away. */
export function readUnequipped(raw: unknown): readonly AbilityId[] | undefined {
  const known = Array.isArray(raw) ? [...new Set((raw as unknown[]).filter(isAbilityId))] : [];
  return known.length === 0 ? undefined : known;
}

/** Without this one, or with it again. */
export const withEquipped = ({ unequipped = [] }: Pick<Equipped, 'unequipped'>, id: AbilityId, on: boolean): readonly AbilityId[] | undefined => readUnequipped(on ? unequipped.filter((other) => other !== id) : [...unequipped, id]);

/** Where she is, as far as it matters here: in her own nest, in the tutorial anthill, or anywhere else. */
export type Shelter = 'nest' | 'school' | null;

/** Why she can't put it away (`on` false) or take it up just now, in words, or ''. `fought`: ms since she was last in a fight. */
export function whyKept({ dead, shelter, fought }: { readonly dead: boolean; readonly shelter: Shelter; readonly fought: number }, on: boolean): string {
  if (dead) return 'You can’t do that now';
  if (shelter === null) return 'You can change these in your own nest';
  if (fought < FIGHT.peace * 1000) return 'You’ve just been in a fight. Wait a little';
  // Every lesson in there needs something of it.
  return shelter === 'school' && !on ? 'You need them all in here' : '';
}

/** What she is told when she presses it all the same. */
export const putAway = (id: AbilityId): string => `${ABILITIES[id].name} is put away. Equip it again in your nest`;
