/**
 * ONE BAR for everything that tires her: 100 points for everybody, whatever she is and however young. What differs is how
 * fast running flat out uses it up and how fast it comes back (`life/stats.ts`), and a young one is soon fresh again.
 * `body.stamina` is the share of it she has.
 *
 * ON HER FEET only one thing counts: how fast she really goes, against the fastest she could go, being what she is and as grown as
 * she is (Joshua, 2026-12-26). Standing, all of her breath comes back; at half her top speed none comes and none goes; flat out it
 * goes as fast as it can; and between those it is on the way from one to the other. Where the middle lies, and how fast it
 * comes and goes, are the world's settings. Being tired doesn't make her top speed less, or she would never get out of it.
 *
 * Pure.
 */
import { numberOf, quicker, SECOND_WIND, STAMINA } from '../life/stats';
import type { WorldSettings } from '../settings';
import type { AntBody } from './body';
import { CLIMB_COST, FLY_SECONDS } from './feel';
import { timesOf } from './species';

/** On her feet: the share of her top speed she goes at, 0 standing .. 1 flat out. Or on her wings, level or climbing. Or nothing that counts: falling, or carried by the air. */
export type Effort = number | 'fly' | 'climb' | 'none';

/** Taken at once, for a single effort. */
export function spend(body: AntBody, share: number): void {
  body.stamina = Math.max(0, body.stamina - share / timesOf(body.speciesId, 'stamina'));
  if (body.stamina === 0) body.spent = true;
}

/** How her breath goes at this share of her top speed: 1 comes back as fast as it can, 0 neither, -1 goes as fast as it can. `neutral`: where it is 0, a share too. */
export function breathAt(share: number, neutral: number): number {
  const at = Math.min(1, Math.max(0, share));
  return at <= neutral ? 1 - at / neutral : -(at - neutral) / (1 - neutral);
}

/** What it does to her bar in a second, as a share of it. */
export function rateOf({ kind, growth, repose, speciesId }: AntBody, effort: Effort, { staminaNeutral, staminaRecovery, staminaDrain }: WorldSettings): number {
  if (effort === 'none') return 0;
  // The bar shows a share. Of a species that has more of it the same effort takes a smaller one.
  const all = timesOf(speciesId, 'stamina');
  if (typeof effort === 'string') return (-(effort === 'climb' ? CLIMB_COST : 1) * staminaDrain) / (FLY_SECONDS * all);
  const breath = breathAt(effort, staminaNeutral / 100);
  return (breath > 0 ? breath * numberOf(kind, 'recovers', growth) * quicker(repose, 'recovers') * staminaRecovery : breath * numberOf(kind, 'rush', growth) * staminaDrain) / (STAMINA * all);
}

export function tire(body: AntBody, effort: Effort, settings: WorldSettings, dt: number): void {
  const now = body.stamina + rateOf(body, effort, settings) * dt;
  if (now <= 0) body.spent = true;
  // With her second wind she can go again. Waiting for all of it would keep her on the ground for minutes.
  else if (now >= SECOND_WIND) body.spent = false;
  body.stamina = Math.min(1, Math.max(0, now));
}
