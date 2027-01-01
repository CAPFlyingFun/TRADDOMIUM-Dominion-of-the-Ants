/**
 * WHAT A BLOW COMES TO, for the host: a mind only says that it has landed, whose it was, on whom and which (`mind/contract.ts`). How strong this very animal is, by its seat and who sits there, the host knows for itself (`wild/`).
 *
 * Pure. The server runs this file.
 */
import { insectParts } from '../life/names';
import type { Being } from '../wild/contract';
import { statsOf } from '../wild/numbers';
import { HUNTER_KEYS, isHunter } from './acts';
import type { HunterKey } from './contract';
import { attackOf, MINDS, pointsOf, type AttackId, type Effect } from './mind/numbers';

/** Is there an attack of that name at all? */
export const isAttack = (id: unknown): id is AttackId => typeof id === 'string' && HUNTER_KEYS.some((species) => hasAttack(species, id));
export const hasAttack = (species: HunterKey, id: string): id is AttackId => Object.hasOwn(MINDS[species].attacks, id);

export interface Hit {
  /** Points it hurts, and the bite of whoever it was, points: what an ail costs goes by that (`life/ails.ts`). */
  readonly points: number;
  readonly bite: number;
  readonly effects: readonly Effect[];
}

/** What this attack of this one comes to, or null: it is none that fights back, or it knows no such attack. */
export function hitOf(who: Pick<Being, 'species' | 'level' | 'size' | 'wild'>, attack: string): Hit | null {
  const { species } = who;
  if (!isHunter(species) || !hasAttack(species, attack)) return null;
  const bite = statsOf(who).bite ?? 0;
  return { points: pointsOf(species, attack, bite), bite, effects: attackOf(species, attack).effects };
}

/** The most that one blow of this one can cost anybody, points: whoever thinks of going for it had better know. 0: it hurts nobody. */
export const worstOf = (who: Pick<Being, 'species' | 'level' | 'size' | 'wild'>): number =>
  isHunter(who.species) ? Math.max(0, ...Object.keys(MINDS[who.species].attacks).map((attack) => hitOf(who, attack)?.points ?? 0)) : 0;

/** So much silk it winds round somebody, in threads of a web (`webs/snare.ts`), by the name of whoever it was. That hurts nobody, and it isn't the host's to say. 0: it is no silk. */
export function silkOf(by: string, attack: AttackId): number {
  const species = insectParts(by)?.species ?? '';
  return isHunter(species) && hasAttack(species, attack) ? attackOf(species, attack).winds ?? 0 : 0;
}

/** What an attack leaves with somebody, by the name of whoever it was: for a phone that has heard of it. */
export function effectsOf(by: string, attack: string): readonly Effect[] {
  const species = insectParts(by)?.species ?? '';
  return isHunter(species) && hasAttack(species, attack) ? attackOf(species, attack).effects : [];
}
