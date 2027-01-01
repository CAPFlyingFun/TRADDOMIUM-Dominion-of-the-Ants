/**
 * IS A FIGHT WORTH IT FOR HER ANT? While the player is somebody else she protects the animal by herself, and is neither to throw her life away nor to stand by (Joshua, 2026-12-31: “Avoid suicidal attacks”, “Don’t make the ant passive, either”). What
 * the fight would cost her is held against what she has:
 *
 *   ONE BLOW    what the worst of that one's blows costs, and how many of them she has to be able to take
 *   FOR WHOM    they are fewer when it goes for the animal and not for her
 *   WHO HELPS   and fewer with each one who bites it as well: the animal, a guardian, somebody else of hers
 *   HOW LONG    and fewer when it has hardly any health left itself
 *   WHERE TO    with somebody faster than she is right upon her there is no getting away: then she bites
 *
 * Nobody's health, blows or speed are changed by any of it. Numbers in `data/ride.json` (`guards`). Pure.
 */
import { RIDE } from './ride';

const { guards: G } = RIDE;

export interface Odds {
  /** Her health, points, and that she is badly hurt. */
  readonly points: number;
  readonly isHurt: boolean;
  /** What one blow of that one costs at the most, points, and what it has left of its own health, 0..1. */
  readonly worst: number;
  readonly left: number;
  /** It is after her, and not after the animal. */
  readonly onHer: boolean;
  /** How many bite it besides her. */
  readonly helpers: number;
  /** How far it is from her, cm, and whether it is faster than she is. */
  readonly far: number;
  readonly isFaster: boolean;
}

/** The health she has to have for this fight, points. */
export const costs = ({ worst, left, onHer, helpers }: Odds): number => (worst * G.dares * (onHer ? 1 : G.shared) * Math.max(G.spent, Math.min(1, left))) / (1 + G.helped * helpers);

/** `goes`: she fights it. `hurt`: she would, if she weren't as badly hurt as she is. `strong`: it would be her end. */
export type Dares = 'goes' | 'hurt' | 'strong';

export function dares(odds: Odds): Dares {
  const { points, isHurt, onHer, far, isFaster } = odds, isStrong = points <= costs(odds);
  if (onHer && isFaster && far < G.cornered) return 'goes';
  return isStrong ? 'strong' : isHurt ? 'hurt' : 'goes';
}
