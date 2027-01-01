/**
 * WHAT THE PLAYER IS TOLD OF HER OWN ANT while going about as an animal, when it goes badly with her: that she is hurt so much that the next thing may be her end, or that she doesn't get on by herself (`Stuck.ts`). The first comes before the second. It is
 * there as long as it is so, and the same one all the while, so that a screen can say it once and keep it at hand (`controls/HelpCard.ts`).
 *
 * Numbers in `data/ride.json` (`steer.low`, `stuck`). Pure.
 */
import { RIDE } from './ride';

export type Need = 'danger' | 'stuck';
export interface Help {
  readonly need: Need;
  readonly title: string;
  readonly words: string;
}

/** An emergency is over only with so much more of her health than it began with. */
const MENDED = 1.35;

/** 90 cm, 2.4 m, 1.2 km. */
export const farWords = (cm: number): string => (cm < 100 ? `${Math.round(cm)} cm` : cm < 100_000 ? `${(cm / 100).toFixed(cm < 10_000 ? 1 : 0)} m` : `${(cm / 100_000).toFixed(1)} km`);

/** Null: she needs nobody. `was`: what was said a moment ago. */
export function helpOf({ health, isStuck, far }: { readonly health: number; readonly isStuck: boolean; readonly far: number }, was: Help | null): Help | null {
  const { low } = RIDE.steer, isLow = health < (was?.need === 'danger' ? low * MENDED : low), need: Need | null = isLow ? 'danger' : isStuck ? 'stuck' : null;
  if (need === null) return null;
  const words = need === 'danger' ? `${Math.max(1, Math.round(health * 100))}% health left, ${farWords(far)} away` : `Your ant is ${farWords(far)} away and struggling to follow.`;
  return was?.need === need && was.words === words ? was : { need, title: need === 'danger' ? 'Your ant is in danger!' : 'Your ant needs assistance!', words };
}
