/**
 * WHAT A BLOW LEAVES WITH HER FOR A WHILE: venom, a wing that is hurt, being slowed. Which, how strong and for how long is in the row of the attack (`attacks` in `data/hunters.json`).
 *
 * THE SAME AGAIN DOESN'T ADD UP: it begins anew, and the stronger of the two counts. So two spiders are bad, but they are no trap nobody gets out of.
 *
 * THE HOST keeps hers and takes off her health what venom costs. HER PHONE keeps them too, from the same word of the host's (`struck`, `happenings.ts`): there they slow her down, keep her on the ground and stand on the screen. Neither asks the other.
 *
 * Pure. The server runs this file.
 */
import type { Effect, EffectId } from '../hunters/mind/numbers';

export interface Ail {
  readonly id: EffectId;
  /** Of `venom` and `bleeding` points a second, of `slowed` the share of her pace that is gone. Of `wingHurt` it says nothing. */
  strong: number;
  /** Seconds it still lasts, and how long it was to last when it began. */
  left: number;
  lasts: number;
}

/** These take points off her health, so many a second. */
const COSTS: ReadonlySet<EffectId> = new Set<EffectId>(['venom', 'bleeding']);

export class Ails {
  readonly all: Ail[] = [];

  /** What one attack leaves, from somebody with this bite. What happens at once isn't kept (`winded`): it is given back, as a share of all her breath. */
  take(effects: readonly Effect[], bite: number): number {
    let winded = 0;
    for (const { id, strong, lasts } of effects) {
      if (lasts <= 0) {
        if (id === 'winded') winded += strong;
        continue;
      }
      const now = COSTS.has(id) ? strong * bite : strong, was = this.all.find((a) => a.id === id);
      if (was === undefined) this.all.push({ id, strong: now, left: lasts, lasts });
      else {
        was.strong = Math.max(was.strong, now);
        was.left = was.lasts = Math.max(was.left, lasts);
      }
    }
    return Math.min(1, winded);
  }

  /** So many seconds go by. Returns what they have cost her, points. */
  pass(seconds: number): number {
    const { all } = this;
    let costs = 0;
    for (let i = all.length - 1; i >= 0; i -= 1) {
      const a = all[i], t = Math.min(seconds, a.left);
      if (COSTS.has(a.id)) costs += a.strong * t;
      a.left -= seconds;
      if (a.left <= 0) all.splice(i, 1);
    }
    return costs;
  }

  /** How strong that is just now. 0: she hasn't got it. */
  of(id: EffectId): number {
    return this.all.find((a) => a.id === id)?.strong ?? 0;
  }

  clear(): void {
    this.all.length = 0;
  }
}
