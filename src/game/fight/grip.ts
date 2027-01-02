/**
 * HOW LONG HER JAWS HOLD (Joshua, 2026-12-26: "an ant that has successfully latched on should have better stability, depending on
 * its strength, stamina, size, and the movement of the target"). A grip is full to begin with. While the animal throws itself about it wears
 * down, the faster the wilder it does and the bigger it is; while it is calm it comes back. When nothing is left of it she is thrown off.
 * The numbers are `GRIP` and the world's `gripStrength`.
 *
 * AND IT TIRES HER, calm or wild: 2 % of all her stamina a second, and none comes back before she lets go (Joshua, 2026-12-26). The number stands in
 * `data/abilities.json`, and `gripStamina` is the world's own. Nestmates are tired only by one that throws itself about (`HELP`).
 *
 * Pure.
 */
import { ABILITIES } from '../abilities/table';
import type { AntBody } from '../ants/body';
import type { Living } from '../ants/kinds';
import { spend } from '../ants/stamina';
import { GRIP, type WorldSettings } from '../settings';
import { HELP, jawsOf } from './prey';

/** What it moves like, 0..1, and how big it is, against the one in the species table. */
export interface Struggle {
  readonly wild: number;
  readonly size: number;
}

/** How many seconds she would hold on to it at its wildest, with so much stamina, 0..1. */
export const holdsFor = (who: Living, stamina: number, size: number, settings: WorldSettings): number =>
  (GRIP.lasts * jawsOf(who) * settings.gripStrength * (GRIP.tired + (1 - GRIP.tired) * stamina)) / Math.max(0.3, size);

/** How much of its wildness gets at her grip, and at her feet (`attach.ts`), 0..1. */
export const pulls = (wild: number): number => Math.max(0, (Math.min(1, wild) - GRIP.calm) / (1 - GRIP.calm));

/** What holding on takes of all her stamina, a second, 0..1. The host reckons with it too. */
export const drainOf = (settings: WorldSettings): number => ABILITIES.grip.drain * settings.gripStamina;

/** What a moment of it does to her stamina. For as long as she holds on nothing else does anything to it: nobody calls `tire` for her meanwhile. */
export function strain(body: AntBody, settings: WorldSettings, dt: number): void {
  spend(body, drainOf(settings) * dt);
}

/** What it takes of a nestmate's, a second, 0..1. */
export const costOf = (wild: number, settings: WorldSettings): number => HELP.tires * settings.gripStamina * pulls(wild);

export class Grip {
  /** How much of it is left, 0..1. */
  left = 1;

  step(who: Living, stamina: number, { wild, size }: Struggle, settings: WorldSettings, dt: number): void {
    const pull = pulls(wild);
    this.left = Math.min(1, Math.max(0, this.left + (pull > 0 ? (-pull * dt) / holdsFor(who, stamina, size, settings) : dt / GRIP.back)));
  }
}
