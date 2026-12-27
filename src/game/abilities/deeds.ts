/** WHAT A PHONE TELLS THE HOST OF AN ABILITY (`life/happenings.ts`, `Referee.ts`). Pure. */

/** A press that has to be held has begun, it was done, or one that went on is over. */
export const DEEDS = ['begins', 'does', 'ends'] as const;
export type Deed = (typeof DEEDS)[number];

/** Which place of which animal, by the names everybody knows them by, and where that is, cm: x, height, z. */
export interface Target {
  readonly on: string;
  readonly place: number;
  readonly at: readonly [number, number, number];
}
