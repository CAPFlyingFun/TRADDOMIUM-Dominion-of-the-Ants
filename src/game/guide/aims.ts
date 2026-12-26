/**
 * WHERE TO LOOK FOR WHAT A QUEST ASKS FOR: one aim for each quest that stands on the screen. `Guide.ts` finds them, the
 * compass and the marks in the world (`MarkView.ts`) show them, in one colour for each sort, so that the drop beside a quest,
 * the dot on the compass and the light over the ground are seen to belong together.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { lengthWords } from '../quest/words';
import type { Seeks } from '../quest/view';

export type Sort = Seeks['sort'];

/** `take`: a thing to be had where it lies. `go`: a place to go to, or a way in or out. `top`: to climb. */
export type MarkShape = 'take' | 'go' | 'top';

export interface Aim {
  /** The quest it is for. */
  readonly quest: string;
  readonly sort: Sort;
  /** What is there, for the screen: `Dew`, `Way out`. */
  readonly what: string;
  readonly at: WorldPoint;
  /** cm above the sea. */
  readonly height: number;
  /** How far round its middle it goes, cm. */
  readonly round: number;
  readonly shape: MarkShape;
}

/** Water and food as their bars are. */
export const TINTS: Readonly<Record<Sort, string>> = Object.freeze({ water: '#63bdff', food: '#a3dc52', seed: '#ffc247', climb: '#cf9bff' });

export interface Standing {
  readonly at: WorldPoint;
  readonly height: number;
}

export const farTo = ({ at, height }: Standing, to: Standing): number => Math.hypot(to.at.wx - at.wx, to.height - height, to.at.wz - at.wz);

/** Nearer than this, cm, she is there. */
const HERE = 1;
/** From this much higher or lower on, cm, up and down say more than how far it is. */
const STEEP = 2;

/** `85 cm`, `1.2 m`, `14 cm up`, `here`. */
export function rangeWords(from: Standing, to: Standing): string {
  const flat = Math.hypot(to.at.wx - from.at.wx, to.at.wz - from.at.wz), over = to.height - from.height;
  if (Math.hypot(flat, over) < HERE) return 'here';
  if (Math.abs(over) > STEEP && Math.abs(over) > flat) return `${lengthWords(Math.abs(over))} ${over > 0 ? 'up' : 'down'}`;
  return lengthWords(Math.hypot(flat, over));
}
