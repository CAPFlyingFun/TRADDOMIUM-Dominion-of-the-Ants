/**
 * AN ANIMAL THAT WAS BROUGHT DOWN, as the host keeps it: which one, how big, and how it has come to lie, as a line of points
 * along its body. That is all a phone needs to lay it there again, after a save as well. How much is left of it is its source's
 * to say (`forage/Stock.ts`), and when that is used up or spoiled this is forgotten too.
 *
 * The same few numbers tell the way of a worm's tunnel (`fight/tunnel.ts`).
 *
 * Pure. The server runs this file.
 */
import { ISLAND_SPAN } from '../../engine/world/coords';
import { insectParts, sortOf } from '../life/names';
import { v3, type Vec3 } from '../vec';
import { CREATURES, isCreature } from '../wild/species';

/** x = wx, y = height, z = wz, in whole steps of 1/32 cm: the first point, and from each point to the next. */
export type Line = readonly number[];

export interface CarcassState {
  readonly name: string;
  /** How many times the one in the species table. */
  readonly size: number;
  readonly line: Line;
}

export const STEPS = 32;
/** The most points of a line, and how far apart two of them may be, cm. */
export const MOST_POINTS = 96;
const APART = 12;
/** The biggest an animal is taken for, times the one in the species table. */
export const BIGGEST = 3;

/** All that dead animals and a worm have left behind in a world, for the save and for a phone that comes in. */
export interface Left<T> {
  readonly carcasses: readonly CarcassState[];
  readonly tunnel: T | null;
}

const meatOf = (name: string): { readonly name: string; readonly holds: number } | undefined => {
  const species = insectParts(name)?.species ?? '';
  return isCreature(species) ? CREATURES[species].meat : undefined;
};

/** How much food there is in the one of this name when it is this big, points. */
export const mostIn = (name: string, size: number): number => (meatOf(name)?.holds ?? 0) * Math.min(1, size);
/** And what that is called: `Worm meat`. */
export const meatNameOf = (name: string): string => meatOf(name)?.name ?? 'Meat';

export function packLine(points: readonly Vec3[]): number[] {
  const out: number[] = [];
  let x = 0, y = 0, z = 0;
  for (const p of points) {
    const px = Math.round(p.x * STEPS), py = Math.round(p.y * STEPS), pz = Math.round(p.z * STEPS);
    out.push(px - x, py - y, pz - z);
    x = px;
    y = py;
    z = pz;
  }
  return out;
}

export function unpackLine(line: Line): Vec3[] {
  const out: Vec3[] = [];
  let x = 0, y = 0, z = 0;
  for (let i = 0; i + 2 < line.length; i += 3) out.push(v3((x += line[i]) / STEPS, (y += line[i + 1]) / STEPS, (z += line[i + 2]) / STEPS));
  return out;
}

export function readLine(raw: unknown): Line | null {
  if (!Array.isArray(raw) || raw.length < 3 || raw.length % 3 !== 0 || raw.length > MOST_POINTS * 3) return null;
  const far = (ISLAND_SPAN / 2) * STEPS;
  return raw.every((v, i) => Number.isSafeInteger(v) && Math.abs(v as number) <= (i < 3 ? far : APART * STEPS)) ? raw as number[] : null;
}

export function readCarcass(raw: unknown): CarcassState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { name, size, line } = raw as Record<string, unknown>, points = readLine(line);
  return sortOf(name) === 'insect' && typeof size === 'number' && size > 0 && size < 20 && points !== null ? { name: name as string, size, line: points } : null;
}

/** `count` places evenly along a soft line through the points, from the first to the last. */
export function softly(points: readonly Vec3[], count: number): Vec3[] {
  const last = points.length - 1, get = (i: number): Vec3 => points[Math.min(last, Math.max(0, i))];
  return Array.from({ length: count }, (_, n) => {
    const s = count < 2 ? 0 : (n / (count - 1)) * last, i = Math.min(last - 1, Math.floor(s)), t = s - i, a = get(i - 1), b = get(i), c = get(i + 1), d = get(i + 2);
    const on = (p: number, q: number, r: number, o: number): number => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - o) * t * t + (3 * q - p - 3 * r + o) * t * t * t);
    return last < 1 ? v3(b.x, b.y, b.z) : v3(on(a.x, b.x, c.x, d.x), on(a.y, b.y, c.y, d.y), on(a.z, b.z, c.z, d.z));
  });
}
