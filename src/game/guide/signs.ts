/**
 * WHICH MARKS STAND FOR WHAT SHE IS SHOWN. What lies on the ground has one. What is high up has two: one where it is, that
 * points at it, and a big ring round the foot of what she has to climb.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { Painted } from '../controls/painted';
import type { Aim, Sort } from './aims';

/** `tip`: over the top of what is to be climbed. `high`: round something to eat or drink that is high up. `foot`: where one begins to climb. `pin`: on what she tracks, a fine ring and next to no beam, for that one has its own shining line. */
export type Look = 'take' | 'go' | 'mouth' | 'tip' | 'high' | 'foot' | 'pin';

export interface Sign {
  readonly sort: Sort;
  readonly look: Look;
  readonly at: WorldPoint;
  readonly height: number;
  /** How far round its middle it goes, cm. */
  readonly round: number;
  /** Its beam reaches at least so high, cm. */
  readonly up: number;
  /** It is on what she tracks: which of her marks that is, and what is there. It goes along with that one. */
  readonly pin?: { readonly id: string; readonly picture: Painted | null };
}

/** How much room the ring at a foot leaves round the stem, cm, and how far over the top its beam goes. */
const FOOT = 1.1, OVER = 1.5;

export const signsOf = (aims: readonly Aim[]): Sign[] => aims.flatMap(({ quest, sort, shape, at, height, round, foot, pin }): Sign[] => {
  if (pin !== undefined) return [{ sort, look: 'pin', at, height, round, up: 0, pin: { id: quest, picture: pin.picture } }];
  if (foot === null) return [{ sort, look: shape === 'top' ? 'tip' : shape, at, height, round, up: 0 }];
  return [
    { sort, look: shape === 'top' ? 'tip' : 'high', at, height, round, up: 0 },
    { sort, look: 'foot', at: foot.at, height: foot.height, round: FOOT, up: height - foot.height + OVER },
  ];
});
