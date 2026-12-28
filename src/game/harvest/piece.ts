/**
 * A PIECE CUT OFF A DEAD ANIMAL, to be carried home. How big it is goes by who cuts it: `HARVEST.share` of the most she can lift
 * (`carry/weight.ts`), so by her kind, by how grown she is and by the world's ants. What it is worth goes by its weight. That much was taken off
 * the animal, and that it brings into the store, once. Out of a Worker's cuts comes a quarter more than was taken off, for she wastes less of it (`harvests` in `data/ants.json`).
 *
 * From then on it is a thing like a pebble: grabbed, carried, laid down, climbed on and seen by the same code (`ground/load.ts`).
 *
 * GAME TUNING: by its real weight a worm would be a hundred loads. Here a piece counts for more, and is bigger than it weighs.
 *
 * Pure. The server runs this file.
 */
import { stableHash } from '../../engine/world/random';
import { ANT_KINDS, kindOf, type Ant } from '../ants/kinds';
import { mostFor } from '../carry/weight';
import { DREGS } from '../forage/foods';
import { loadFrom, type Load } from '../ground/load';
import { BALL, LOOK, STRIDE } from '../ground/things';
import { HARVEST, type WorldSettings } from '../settings';

export interface Piece {
  /** The animal it is of, a species. */
  readonly of: string;
  /** What it weighs, mg, and how many points of food it is. */
  readonly mg: number;
  readonly worth: number;
  /** How old the world was when it was cut, ms: it spoils. */
  readonly cut?: number;
}

/** What she would cut off with so much left, points, and how much less there is on the animal then (`takes`). Null: there is nothing. A last scrap she takes along with the rest. */
export function pieceFor(who: Ant, of: string, left: number, settings: WorldSettings): { readonly piece: Piece; readonly takes: number } | null {
  if (left < DREGS) return null;
  const whole = mostFor(who, settings) * HARVEST.share, bite = Math.min(left, whole * HARVEST.perMg), takes = left - bite < DREGS ? left : bite;
  return { piece: { of, mg: Math.round(Math.min(whole, takes / HARVEST.perMg) * 100) / 100, worth: Math.round(takes * ANT_KINDS[kindOf(who)].harvests * 100) / 100 }, takes };
}

export function readPiece(raw: unknown): Piece | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { of, mg, worth, cut } = raw as Record<string, unknown>;
  return typeof of === 'string' && /^[a-z-]{2,24}$/.test(of) && typeof mg === 'number' && mg > 0 && mg < 1e4 && typeof worth === 'number' && worth > 0 && worth < 1e5 ? { of, mg, worth, ...(typeof cut === 'number' && Number.isFinite(cut) ? { cut } : {}) } : null;
}

/** How it is made: a lump longer than it is wide, and no two quite alike. Not so flat that she would turn her head for it. */
const SHAPE = [1, 0.9, 1.3] as const;
const VARIES = 0.06, SALT = 0x3ea7;
/** Its colour, linear, by the animal. */
const TINTS: Readonly<Record<string, readonly [number, number, number]>> = Object.freeze({ earthworm: [0.36, 0.13, 0.1] });

/** The thing it is. The same on every phone. */
export function pieceLoad(name: string, { of, mg }: Piece): Load {
  const n = Number(name.slice(2)), own = (i: number): number => 1 + VARIES * (stableHash(n, i, SALT) * 2 - 1), ball = Math.cbrt((mg / 1000 / HARVEST.density) * (3 / (4 * Math.PI)) / (SHAPE[0] * SHAPE[1] * SHAPE[2]));
  const x = ball * SHAPE[0] * own(1), y = ball * SHAPE[1] * own(2), z = ball * SHAPE[2] * own(3), pieces = new Float32Array(STRIDE);
  pieces.set([x, 0, 0, 0, y, 0, 0, 0, z, 0, 0, 0, ...(TINTS[of] ?? TINTS.earthworm), HARVEST.seen, LOOK.meat, 0, y * 2]);
  return loadFrom(name, BALL, pieces, mg);
}
