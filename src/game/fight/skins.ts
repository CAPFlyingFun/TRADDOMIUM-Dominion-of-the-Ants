/**
 * WHAT AN ANIMAL IS LIKE TO HOLD ON TO, part by part: smooth shell, soft joint, hair and so on (`data/surfaces.json`). Each of them has two numbers, how well feet hold on it and how well jaws do, and the two have little to do with each other: on the back of a beetle
 * both are poor, on a worm her jaws are better than her feet, and on a spider's hair it is the other way round. None of the numbers is approved (Joshua, 2027-01-01).
 *
 * Pure. The server runs this file.
 */
import data from '../data/surfaces.json';
import { isHunter } from '../hunters/acts';
import type { BodyPart } from '../hunters/perches';
import { zoneOf } from '../hunters/places';
import { plain } from '../told';

export type SkinId = 'smooth' | 'joint' | 'moist' | 'dry' | 'hairy' | 'leg' | 'wing' | 'plain';
export interface Skin {
  /** Against plain chitin for feet, 1. */
  readonly feet: number;
  readonly jaws: number;
}
type Parts = Readonly<Record<string, SkinId>> & { readonly all: SkinId };

interface Numbers {
  readonly skins: Readonly<Record<SkinId, Skin>>;
  readonly kinds: Readonly<Record<string, Parts>>;
  readonly feet: { readonly lasts: number; readonly castes: Readonly<Record<string, number>>; readonly young: number; readonly jolt: number; readonly back: number; readonly again: number; readonly slides: number };
  readonly jaws: { readonly least: number; readonly most: number; readonly base: number; readonly strong: number; readonly wild: number; readonly shut: number };
  readonly dangles: { readonly climbs: number; readonly wild: number; readonly toward: number; readonly under: number; readonly drops: number };
}
export const SURFACES = plain(data) as unknown as Numbers;
export const SKINS = SURFACES.skins;
/** Every kind there is a row for. */
export const SKINNED: readonly string[] = Object.freeze(Object.keys(SURFACES.kinds));

const inRow = (species: string, part: string): SkinId => {
  const row = Object.hasOwn(SURFACES.kinds, species) ? SURFACES.kinds[species] : undefined;
  return row === undefined ? 'plain' : Object.hasOwn(row, part) ? row[part] : row.all;
};
/** What is at that place of it, by the number a bite goes by. */
export const skinAt = (species: string, place: number): SkinId => inRow(species, isHunter(species) ? zoneOf(species, place) : 'all');
/** And at that part of one that is only stood on. */
export const skinOn = (species: string, part: BodyPart): SkinId => inRow(species, part.startsWith('leg:') ? 'legs' : part.startsWith('wing:') ? 'wings' : part);
