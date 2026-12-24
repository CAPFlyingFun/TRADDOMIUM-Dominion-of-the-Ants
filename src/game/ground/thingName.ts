/**
 * EVERY THING ON THE GROUND HAS A NAME: which size, which square, and which one
 * in it. Because a square is the same on every phone, so is the name, and it is
 * all that has to be said for everybody to know which pebble is meant.
 *
 * Pure. The server runs this file.
 */
import { ISLAND_SPAN, world, type WorldPoint } from '../../engine/world/coords';
import { BITS, CLASSES, GRAINS } from './things';

export interface ThingAddress {
  readonly size: number;
  readonly ix: number;
  readonly iz: number;
  /** Its first piece among the square's things: a bent twig is several. */
  readonly i: number;
}

export const nameOf = (size: number, ix: number, iz: number, i: number): string => `${size}.${ix}.${iz}.${i}`;

const NAME = /^(\d)\.(-?\d{1,7})\.(-?\d{1,7})\.(\d{1,3})$/;

/** A square's side, cm. */
export const spanOf = (size: number): number => CLASSES[size].pitch * CLASSES[size].places;

/** What a name stands for, or null when nothing on the island could be called that. */
export function addressOf(name: unknown): ThingAddress | null {
  const m = typeof name === 'string' ? NAME.exec(name) : null;
  if (m === null) return null;
  const size = Number(m[1]), ix = Number(m[2]), iz = Number(m[3]), i = Number(m[4]);
  if (size < GRAINS || size > BITS || nameOf(size, ix, iz, i) !== name) return null;
  const { places } = CLASSES[size], most = ISLAND_SPAN / 2 / spanOf(size) + 1;
  // No place has more than three pieces.
  return Math.abs(ix) > most || Math.abs(iz) > most || i >= places * places * 3 ? null : { size, ix, iz, i };
}

/** The middle of the square it belongs to: as near as anyone knows who doesn't make the square. */
export const squareMiddle = (a: ThingAddress): WorldPoint => world((a.ix + 0.5) * spanOf(a.size), (a.iz + 0.5) * spanOf(a.size));
