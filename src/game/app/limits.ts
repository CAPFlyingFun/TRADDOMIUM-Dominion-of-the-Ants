/**
 * HOW MANY THERE MAY BE of characters, creatures, worlds and rooms. All of it stands in `data/limits.json` and nowhere else
 * (Joshua, 2026-12-26: "centralized configuration rather than hardcoding").
 *
 * WHO WAS MADE AND WHO WAS RECRUITED ARE COUNTED APART. A character is made in the menu; a creature will be won over in the
 * world (`life/recruited.ts`), and never takes the place of a character.
 *
 * A private server brings its own numbers: what it says goes over what stands here for servers. Pure.
 */
import limits from '../data/limits.json';

/** Her own world on this phone, a room, or a private server. */
export type Holds = 'own' | 'room' | 'server';

/** For one player in one world. */
export interface Limits {
  readonly characters: number;
  readonly recruited: number;
}

export const NAME_LONG: number = limits.nameLetters;
export const MOST_WORLDS: number = limits.worlds;
export const MOST_ROOMS: number = limits.rooms;

/** No server gets more than this out of anybody's phone: a list has to stay a list. */
const SENSIBLE = 2_000;
const whole = (v: unknown, or: number): number => (typeof v === 'number' && Number.isInteger(v) && v >= 1 ? Math.min(v, SENSIBLE) : or);

/** `own`: what a private server says for itself. Rubbish in it counts as nothing said. */
export function limitsOf(holds: Holds, own: Partial<Record<keyof Limits, unknown>> = {}): Limits {
  const { characters, recruited } = limits[holds];
  return holds === 'server' ? { characters: whole(own.characters, characters), recruited: whole(own.recruited, recruited) } : { characters, recruited };
}
