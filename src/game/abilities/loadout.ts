/**
 * WHAT SHE HAS UNLOCKED, AND WHAT SHE HAS EQUIPPED. Unlocked follows from the table: what is in the game, what her kind can do at her age, what she has learned, and
 * what the world allows. Nobody keeps it.
 *
 * Equipped is all of that but what she has put away. Only what she PUT AWAY is kept, as part of her life: so whatever she grows into is ready
 * to be used the moment it is hers, and a life from before there was a choice has everything.
 *
 * Pure. The server runs this file.
 */
import type { Living } from '../ants/kinds';
import type { WorldSettings } from '../settings';
import { ABILITY_IDS, isAbilityId, isAllowed, isHers, type AbilityId } from './table';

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
