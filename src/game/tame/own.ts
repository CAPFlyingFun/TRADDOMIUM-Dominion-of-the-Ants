/**
 * ONE THAT IS HERS, as numbers: what it has, how time goes by for it, what a meal does for it, and who of them comes along. The record is `life/recruited.ts`, whoever keeps it is `Tamer.ts`, and how it goes about beside her is for whoever
 * walks it to say.
 *
 *   HUNGER    as with any other of its kind, by the clock of its own row in `data/habits.json`. Starving it mends no more, and that is all: nobody of hers starves to death
 *   HEALTH    mends as in the wild (`mends` in `data/creatures.json`)
 *   NEVER LOST   without any health left it lies there, and after a while it is back in her nest with a little of it
 *
 * Pure. The server runs this file.
 */
import { BAG, isRotting, type Item } from '../bag/bag';
import { isHunter } from '../hunters/acts';
import { isFedAsleep, OF_CROP, OF_LITTER, takesFood, wantsFood } from '../knock/numbers';
import { sortOf } from '../life/names';
import type { Recruited } from '../life/recruited';
import type { OrderId, Told } from '../orders/contract';
import { habitsFor } from '../wildlife/habits';
import type { BeingStats } from '../wild/contract';
import { CREATURES, isCreature } from '../wild/species';
import { ownStats } from './bonus';
import { canBe } from './can';
import { DROP, type Gift } from './contract';
import { MEAL, OWN, worthAs, worthOf } from './trust';

const MINUTE = 60_000;

/** What it can do, with all three sets of its points. Null: a species only a newer version of the game knows. */
export const statsOfOwn = ({ species, size, life, points }: Pick<Recruited, 'species' | 'size' | 'life' | 'points'>): BeingStats | null => (isCreature(species) ? ownStats(species, life.level, size, points) : null);

/** Can it fight at all, and does it come along by itself? */
export const canFight = (species: string): boolean => isHunter(species);
export const canFollow = (species: string): boolean => canBe(species, 'commanded');

/** It is about: it has some health left, and hasn't been put by. */
export const isUp = ({ until, steered }: Pick<Recruited, 'until' | 'steered'>): boolean => until === undefined && steered !== 'away';

/** Those who come along, the one who was told first first. */
export const along = (hers: readonly Recruited[]): Recruited[] => hers.filter((r) => isUp(r) && r.told?.duty === 'follow').sort((a, b) => (a.told as Told).no - (b.told as Told).no || a.since - b.since);
/** Does this one fight beside her? Only so many of those who come along do, as many as the world lets (`companionsFight`). */
export const fightsAlong = (hers: readonly Recruited[], id: string, most: number): boolean => along(hers).filter(({ species }) => canFight(species)).slice(0, most).some((r) => r.id === id);

/** Why this one can't do what it is told, or ''. `comes`: how many come along with her already, or are to by the same word. `most`: as many as the world lets. */
export function whyNotIt({ name, species, told }: Pick<Recruited, 'name' | 'species' | 'told'>, order: OrderId | undefined, comes: number, most: number): string {
  if ((order === 'attack' || order === 'mine') && !canFight(species)) return `${name} is no fighter`;
  if (order === 'carry') return `${name} can’t carry anything`;
  if (order !== 'follow' && order !== 'regroup' && order !== 'move') return '';
  if (!canFollow(species)) return `${name} hardly walks at all. Carry it`;
  return order === 'move' || told?.duty === 'follow' || comes < most ? '' : most === 0 ? 'Nobody comes along in this world' : `No more than ${most} can come along`;
}

/** So many seconds go by for it. `home`: it had no health left, and is back in her nest now. */
export function passes(r: Recruited, seconds: number, worldMs: number): 'home' | null {
  const { species, life } = r;
  if (!isCreature(species)) return null;
  if (r.until !== undefined) {
    if (worldMs < r.until) return null;
    delete r.until;
    delete r.at;
    life.health = OWN.begins;
    if (r.told !== undefined) {
      const { task: _, at: __, ...told } = r.told;
      r.told = { ...told, duty: 'free' };
    }
    return 'home';
  }
  if (r.steered === 'away' || !(seconds > 0)) return null;
  const { lasts } = habitsFor(species)?.hunger ?? { lasts: Infinity };
  life.lived += seconds;
  life.food = Math.max(0, life.food - seconds / (lasts * 60));
  if (life.food > 0) life.health = Math.min(1, life.health + seconds / (CREATURES[species].mends * 60));
  return null;
}

/** Hungry, and with something in its bag that it likes: it eats a piece of that by itself. What that was, or null: nothing. */
export function eatsOwn(r: Recruited): Item | null {
  const { bag, life, species } = r;
  if (bag === undefined || !isUp(r) || life.food > BAG.eats) return null;
  let best: Item | null = null, most = 0;
  for (const item of bag) {
    // A pebble goes by the same sort of name as a leaf: what it is made of tells them apart.
    const fills = item.piece !== undefined ? fillsOf(species, item.name, item.piece.of, item.piece.worth) : isRotting(item.look) ? fillsOf(species, item.name) : 0;
    if (fills <= most) continue;
    most = fills;
    best = item;
  }
  if (best === null) return null;
  life.food = Math.min(1, life.food + most);
  const stay = bag.filter((item) => item !== best);
  if (stay.length > 0) r.bag = stay;
  else delete r.bag;
  return best;
}

/** So many points are off its health. True: that was the last of it, and it lies there. */
export function isHurt(r: Recruited, points: number, worldMs: number): boolean {
  if (r.until !== undefined || !(points > 0)) return false;
  const most = statsOfOwn(r)?.health ?? 0;
  r.life.health = most <= 0 ? r.life.health : Math.max(0, r.life.health - points / most);
  if (r.life.health > 0) return false;
  r.until = Math.round(worldMs + OWN.back * MINUTE);
  return true;
}

/** How much of its hunger a gift takes away, 0..1. 0: it doesn't eat that. One that was won over in its sleep eats what it ate then (`knock/numbers.ts`): any meat, and a drop when there is nothing better, or only what rots. */
export function fillsOf(species: string, gift: Gift, of?: string, holds = 0): number {
  if (!isCreature(species)) return 0;
  if (!isFedAsleep(species)) return Math.min(1, (OWN.fills * worthOf(species, gift, of, holds)) / MEAL.worth);
  const sort = sortOf(gift), what = gift === DROP ? OF_CROP : sort === 'piece' ? of : sort === 'thing' ? OF_LITTER : undefined;
  return what === undefined || !takesFood(species, what) ? 0 : Math.min(1, (OWN.fills * worthAs(Math.max(0.01, wantsFood(species, what)), gift, holds)) / MEAL.worth);
}
