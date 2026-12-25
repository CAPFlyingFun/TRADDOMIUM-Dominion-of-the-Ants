/**
 * HOW FAR ROUND HER THE FINE THINGS REACH, in cm, and all of it can be moved while it is being looked at (Settings →
 * Graphics → Advanced Detail). Two rows of distances that know nothing of each other: how finely the PICTURES are read, and
 * how much the ground's shader WORKS OUT for a dot. Each has a multiplier, 100% being Joshua's distances as they were
 * (`TEXTURE_LEVELS`, `MATERIAL_LEVELS`), and any distance can be given a number of its own instead.
 *
 * What is drawn changes. What she walks on never does.
 *
 * Pure.
 */
import { MATERIAL_LEVELS, TEXTURE_LEVELS } from '../settings';

export type TextureReach = 'max' | 'high' | 'medium' | 'low' | 'ultraLow' | 'plain';
export type MaterialReach = 'full' | 'blended' | 'sampled' | 'grain';
export type ReachId = TextureReach | MaterialReach;

export interface ReachSpec {
  readonly id: ReachId;
  readonly row: 'texture' | 'material';
  readonly label: string;
  /** cm, at 100%, and the most it can be set to by itself. */
  readonly at: number;
  readonly most: number;
  /** The size of picture it is about, where it is about one. */
  readonly pixels?: number;
}

/** The least and the most a distance can be, cm. The fine mesh of the ground reaches farther than that on every setting. */
export const LEAST_REACH = 0.5, MOST_REACH = 100;

const spec = (row: ReachSpec['row'], id: ReachId, label: string, at: number, pixels?: number): ReachSpec => Object.freeze({ row, id, label, at, most: Math.min(MOST_REACH, at * 4), pixels });

/** Nearest first, in each row. */
export const REACHES: readonly ReachSpec[] = Object.freeze([
  spec('texture', 'max', '2048 pixels to', TEXTURE_LEVELS.max, 2048), spec('texture', 'high', '1024 pixels to', TEXTURE_LEVELS.high, 1024),
  spec('texture', 'medium', '512 pixels to', TEXTURE_LEVELS.medium, 512), spec('texture', 'low', '256 pixels to', TEXTURE_LEVELS.low, 256),
  spec('texture', 'ultraLow', '128 pixels to, then no picture', TEXTURE_LEVELS.ultraLow), spec('texture', 'plain', 'Grain without a picture to', TEXTURE_LEVELS.plain),
  spec('material', 'full', 'Full detail to', MATERIAL_LEVELS.full), spec('material', 'blended', 'Simplified blending to', MATERIAL_LEVELS.blended),
  spec('material', 'sampled', 'Reduced sampling to', MATERIAL_LEVELS.sampled), spec('material', 'grain', 'Procedural grain to, then plain colors', MATERIAL_LEVELS.grain),
]);

/** What a player set: the two multipliers, %, and the distances she gave numbers of their own, cm. */
export interface ReachChoice {
  readonly textureReach: number;
  readonly materialReach: number;
  readonly ownReach: Readonly<Partial<Record<ReachId, number>>>;
}

/** Every distance as it is now, cm. Each is at least the one before it: nothing is finer farther off. */
export function reachesOf({ textureReach, materialReach, ownReach }: ReachChoice): Readonly<Record<ReachId, number>> {
  const out: Partial<Record<ReachId, number>> = {}, last = { texture: 0, material: 0 };
  for (const { id, row, at } of REACHES) {
    const cm = Math.min(MOST_REACH, Math.max(LEAST_REACH, ownReach[id] ?? (at * (row === 'texture' ? textureReach : materialReach)) / 100));
    out[id] = last[row] = Math.max(last[row], cm);
  }
  return Object.freeze(out as Record<ReachId, number>);
}

/** Anything at all turned into distances of her own that are safe to use. */
export function readOwn(raw: unknown): ReachChoice['ownReach'] {
  const from = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}, own: Partial<Record<ReachId, number>> = {};
  for (const { id, most } of REACHES) {
    const v = from[id];
    if (typeof v === 'number' && Number.isFinite(v)) own[id] = Math.min(most, Math.max(LEAST_REACH, v));
  }
  return Object.freeze(own);
}

const cm = (n: number): string => String(Number(n.toFixed(2)));

/** For a report: "50%: 2.5, 4, 5, 6, 10, 25 cm", with a star at each that has a number of its own. */
export function reachWords(choice: ReachChoice, row: ReachSpec['row']): string {
  const now = reachesOf(choice);
  const list = REACHES.filter((r) => r.row === row).map((r) => `${cm(now[r.id])}${choice.ownReach[r.id] === undefined ? '' : '*'}`).join(', ');
  return `${row === 'texture' ? choice.textureReach : choice.materialReach}%: ${list} cm`;
}
