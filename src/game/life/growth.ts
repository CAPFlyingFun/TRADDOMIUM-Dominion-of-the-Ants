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

/** What changes with her, each against an adult's: how long she is, how fast on her feet and her wings, how much she can lift and bite, and how tightly she turns. How much health she has, and the like, is in `stats.ts`. */
export type Growing = 'size' | 'speed' | 'strength' | 'turn';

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

/** Where she is between two of five values, one for the beginning of each stage. */
export function between(values: readonly number[], grown: number): number {
  const i = STAGES.indexOf(stageOf(grown)), now = values[i];
  return i + 1 === STAGES.length ? now : now + ((values[i + 1] - now) * Math.max(0, grown - STAGES[i].from)) / (STAGES[i + 1].from - STAGES[i].from);
}

const LINES: Readonly<Record<Growing, readonly number[]>> = { size: STAGES.map((s) => s.size), speed: STAGES.map((s) => s.speed), strength: STAGES.map((s) => s.strength), turn: STAGES.map((s) => s.turn) };

/** How much of an adult's she has by now. */
export const shareAt = (grown: number, of: Growing): number => between(LINES[of], grown);

/** How long she is, as a share of an adult of her kind. */
export const sizeAt = (grown: number): number => shareAt(grown, 'size');
