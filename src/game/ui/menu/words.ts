/**
 * HOW A CHARACTER IS PUT INTO WORDS AND NUMBERS on the menu. Pure.
 */
import { ANT_KINDS } from '../../ants/kinds';
import { SPECIES } from '../../ants/species';
import type { Character } from '../../app/roster';
import { stageOf } from '../../life/growth';
import { mostOf } from '../../life/stats';
import { regionOf } from '../../world/regions';
import { siteOf } from '../../nest/catalog';

export interface Meter {
  readonly id: 'health' | 'stamina' | 'food' | 'water';
  readonly label: string;
  readonly now: number;
  readonly most: number;
}

/** `Worker · Juvenile`, and what is said of one whose life a server keeps, or who is still in her egg. */
export function kindWords({ kind, life }: Character): string {
  const { name } = ANT_KINDS[kind];
  return life === null ? name : `${name} · ${stageOf(life.growth).name}`;
}

export const speciesWords = ({ speciesId }: Pick<Character, 'speciesId'>): string => SPECIES[speciesId].name;

export const levelWords = ({ life }: Character): string => (life === null ? 'New' : `Lv. ${life.level}`);

/** The region she lives in, or ''. */
export const homeOfHer = ({ nest }: Character): string => regionOf(siteOf(nest)?.region ?? '')?.name ?? '';

/** As the bars in the game have them, whole points. */
export function metersOf({ life }: Character): readonly Meter[] {
  if (life === null) return [];
  const bar = (id: Exclude<Meter['id'], 'stamina'>, label: string): Meter => ({ id, label, now: Math.round(life[id] * mostOf(life, id)), most: Math.round(mostOf(life, id)) });
  return [bar('health', 'Health'), { id: 'stamina', label: 'Stamina', now: Math.round(life.stamina * 100), most: 100 }, bar('food', 'Food'), bar('water', 'Water')];
}

export const growthOf = ({ life }: Character): number => Math.min(100, Math.floor((life?.growth ?? 0) * 100));
