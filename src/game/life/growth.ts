/**
 * GROWING UP: five stages, and how big and how able she is at any moment in them.
 *
 * The sizes, speeds and shares are Joshua's own, from TRADDOMIUM v0.5.0 (`castes.ts`: 5.5, 6.8, 8, 9.1 and 10 mm).
 * THIS IS THE GAME'S, NOT NATURE'S: a real ant comes out of her cocoon as big as she will ever be, and never grows.
 *
 * Between two stages she is between them, on a straight line: nobody ever grows by a jump, and a line can't overshoot.
 * Everything is a share of a grown ant of her kind, so at the end she is exactly what `data/ants.json` says.
 *
 * Pure. The server runs this file.
 */
import growth from '../data/growth.json';

export type StageId = 'hatchling' | 'juvenile' | 'adolescent' | 'subadult' | 'adult';

/** What grows with her, each a share of an adult's: how long she is, how fast on her feet and her wings, how long she keeps it up, how much she can take, and how much she can lift and bite. */
export type Growing = 'size' | 'speed' | 'stamina' | 'health' | 'strength';

export type Stage = Readonly<Record<Growing, number>> & {
  readonly id: StageId;
  readonly name: string;
  /** How grown she is when it begins, 0..1. */
  readonly from: number;
};

export const STAGES = growth.stages as readonly Stage[];

/** The stage she is in. */
export function stageOf(grown: number): Stage {
  let now = STAGES[0];
  for (const s of STAGES) if (grown >= s.from) now = s;
  return now;
}

/** How grown she is when a stage begins. */
export const startOf = (id: StageId): number => (STAGES.find((s) => s.id === id) as Stage).from;

/** How much of an adult's she has by now. */
export function shareAt(grown: number, of: Growing): number {
  const now = stageOf(grown), next = STAGES[STAGES.indexOf(now) + 1];
  return next === undefined ? now[of] : now[of] + ((next[of] - now[of]) * Math.max(0, grown - now.from)) / (next.from - now.from);
}

/** How long she is, as a share of an adult of her kind. */
export const sizeAt = (grown: number): number => shareAt(grown, 'size');
