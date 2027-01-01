/**
 * ONE BAR for everything that tires her: 100 points for every caste, however young. What differs is how
 * fast running flat out uses it up and how fast it comes back (`life/stats.ts`), and a young one is soon fresh again.
 * `body.stamina` is the share of it she has.
 *
 * SOME HAVE MORE OF IT, by their species and by the points they have put there. What anything costs is points and the same for everybody, so it takes a smaller share of
 * a longer bar: she runs, flies, bites and holds on longer. And as many points come back a second, so a longer one also takes longer to fill.
 *
 * ON HER FEET only one thing counts: how fast she really goes, against the fastest she could go, being what she is and as grown as
 * she is (Joshua, 2026-12-26). Standing, all of her breath comes back; at half her top speed none comes and none goes; flat out it
 * goes as fast as it can, and faster with a load (`body.burden`, `CARRY.tires`); and between those it is on the way from one to the other. Where the middle lies, and how fast it
 * comes and goes, are the world's settings. Being tired doesn't make her top speed less, or she would never get out of it.
 *
 * Pure.
 */
import { mostOf, numberOf, ownTimes, quicker, SECOND_WIND, STAMINA } from '../life/stats';
import { CARRY, type WorldSettings } from '../settings';
import type { AntBody } from './body';
import { flightOf } from './kinds';

/** On her feet: the share of her top speed she goes at, 0 standing .. 1 flat out. Or on her wings, level or climbing. Or nothing that counts: falling, or carried by the air. */
export type Effort = number | 'fly' | 'climb' | 'none';

/** Taken at once, for a single effort. `share`: of the 100 points everybody has. Of hers it may be less. */
export function spend(body: AntBody, share: number): void {
  body.stamina = Math.max(0, body.stamina - share / ownTimes(body, 'stamina'));
  if (body.stamina === 0) body.spent = true;
}

/** How her breath goes at this share of her top speed: 1 comes back as fast as it can, 0 neither, -1 goes as fast as it can. `neutral`: where it is 0, a share too. */
export function breathAt(share: number, neutral: number): number {
  const at = Math.min(1, Math.max(0, share));
  return at <= neutral ? 1 - at / neutral : -(at - neutral) / (1 - neutral);
}

/** What it does to her bar in a second, as a share of it. */
export function rateOf(body: AntBody, effort: Effort, settings: WorldSettings): number {
  const { staminaNeutral, staminaRecovery, staminaDrain } = settings;
  if (effort === 'none') return 0;
  if (typeof effort === 'string') {
    const { lasts, climbCosts } = flightOf(body);
    return (-(1 + CARRY.tires * (body.burden ?? 0)) * (effort === 'climb' ? climbCosts : 1) * staminaDrain) / (lasts * ownTimes(body, 'stamina'));
  }
  if (body.as !== undefined) return sitsBack(settings);
  const { kind, growth, repose, burden = 0 } = body, loaded = 1 + CARRY.tires * burden, breath = breathAt(effort, staminaNeutral / 100);
  return (breath > 0 ? breath * numberOf(kind, 'recovers', growth) * quicker(repose, 'recovers') * staminaRecovery : breath * numberOf(kind, 'rush', growth) * staminaDrain * loaded) / mostOf(body, 'stamina');
}

/** The share of it that comes back in a second to a fly that sits, or walks about: as to a Flyer who lies down. */
export const sitsBack = ({ staminaRecovery }: WorldSettings): number => (numberOf('flyer', 'recovers', 1) * quicker('rest', 'recovers') * staminaRecovery) / STAMINA;

export function tire(body: AntBody, effort: Effort, settings: WorldSettings, dt: number): void {
  const now = body.stamina + rateOf(body, effort, settings) * dt;
  if (now <= 0) body.spent = true;
  // With her second wind she can go again. Waiting for all of it would keep her on the ground for minutes.
  else if (now >= SECOND_WIND) body.spent = false;
  body.stamina = Math.min(1, Math.max(0, now));
}
