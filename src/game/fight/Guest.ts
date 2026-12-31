/**
 * A WORM THAT SOMEBODY ELSE FIGHTS, in a room. On one phone it is led: that one says how it throws itself about, where it digs and when it has got away (`Prey` in `prey.ts`), and tells all others (`net/BeastLine.ts`). On this one she can bite it,
 * hold on to it and follow it down its tunnel like any other. What is left of it the host counts, for all who are at it.
 *
 * Pure.
 */
import type { Led } from '../net/BeastLine';
import type { Wounded } from './contract';
import { HEARD } from './shares';

export class Guest implements Wounded {
  health: number;
  mood: Wounded['mood'] = 'thrashes';
  since = 0;
  unhurt = 0;

  /** `led`: it as the other phone has it now, or null: nobody leads it any more. `left`: what the host says it has, 0..1; 0: it is dead. */
  constructor(readonly size: number, readonly most: number, private readonly led: () => Led | null, private readonly left: () => number) {
    this.health = Math.max(1, most * left());
  }

  get wild(): number {
    const led = this.mood === 'dead' ? null : this.led();
    return led === null || led.limp ? 0 : led.weary;
  }

  step(dt: number): void {
    const { most, mood } = this, left = this.left(), led = this.led();
    this.since += dt;
    this.unhurt += dt;
    if (mood === 'dead') return;
    if (left <= 0) this.health = 0;
    else this.health = Math.max(1, this.unhurt > HEARD ? most * left : Math.min(this.health, most * left));
    const now: Wounded['mood'] = left <= 0 ? 'dead' : led === null ? 'away' : led.under ? 'flees' : 'thrashes';
    if (now === mood) return;
    this.mood = now;
    this.since = 0;
  }

  bite(points: number): void {
    this.unhurt = 0;
    this.health = Math.max(1, this.health - points);
  }

  unbite(points: number): void {
    this.health = Math.min(this.most, this.health + points);
  }
}
