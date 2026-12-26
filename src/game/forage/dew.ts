/**
 * DROPS OF DEW: the fresh water of a land that has none drawn yet. They are thrown on a grid of their own over the whole
 * island, a good many round every nest, where young ants drink, and one here and there everywhere else. Where they lie
 * follows from the place and the world's seed alone, so every phone and the host have the same ones. How high the ground
 * is there each phone knows for itself, and by the sea it leaves them out.
 *
 * Pure. The server runs this file.
 */
import foods from '../data/foods.json';
import { world, type WorldPoint } from '../../engine/world/coords';
import { WORLD_SEED } from '../../engine/world/objects/seed';
import { stableHash } from '../../engine/world/random';
import { nestAround } from '../nest/catalog';

const { apart, wide, nearHome, elsewhere, offTheMound } = foods.dewdrops;
const SALT = (0x0dee ^ Math.imul(WORLD_SEED | 0, 0x9e37_79b1)) | 0;

/** cm from one place of the grid to the next. */
export const DEW_APART = apart;

export interface Dewdrop {
  readonly at: WorldPoint;
  /** Across, cm, when it is full. */
  readonly wide: number;
}

/** The drop in this place of the grid, or null where there is none. */
export function dewAt(gx: number, gz: number): Dewdrop | null {
  const roll = (question: number): number => stableHash(gx, gz, SALT + question);
  const at = world((gx + 0.15 + 0.7 * roll(1)) * apart, (gz + 0.15 + 0.7 * roll(2)) * apart), nest = nestAround(at.wx, at.wz, nearHome.within);
  if (nest !== null && Math.hypot(at.wx - nest.at.wx, at.wz - nest.at.wz) < offTheMound) return null;
  if (roll(0) >= (nest === null ? elsewhere : nearHome.chance)) return null;
  return { at, wide: wide[0] + (wide[1] - wide[0]) * roll(3) };
}
