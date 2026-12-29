/**
 * WHETHER SHE IS AT IT: her feelers are down, for how long already, and how much of it is there. Whether she may and when she can again is the ability's (`abilities/Abilities.ts`); this carries it out.
 *
 * It begins with a press and goes on by itself. It is over after its time, with another press, or as soon as she can't go on: she takes off, swims, lies down, dies or sets out on a journey. A hop is nothing.
 * While a menu is open no time goes by for it.
 *
 * Pure.
 */
import type { Abilities } from '../abilities/Abilities';
import { FEELERS, LASTS } from './contract';

/** What she would have to do first, in words, or '': she can begin; and whether she could go on. */
export interface Ready {
  readonly not: string;
  readonly goesOn: boolean;
}

export class Feelers {
  isOn = false;
  /** Seconds since it began. */
  age = 0;
  /** How much of it is there, 0..1: all of it at first, then less and less; and when it is over a moment more. */
  there = 0;
  /** How often she has done it, for what is to be another each time. */
  uses = 0;

  /** Once a frame. What comes back is to be said to her, or ''. */
  step(dt: number, abilities: Abilities, { not, goesOn }: Ready): string {
    const can = this.isOn || not === '';
    let says = '';
    // Where she can't, its button is dim, and says why when it is pressed.
    abilities.offer('sense', can, can);
    const wish = abilities.wish('sense');
    if (wish === 'does') {
      if (not !== '') {
        abilities.fails('sense', 'far');
        says = not;
      } else {
        abilities.did('sense', { goesOn: true });
        this.isOn = true;
        this.age = 0;
        this.there = 1;
        this.uses += 1;
      }
    } else if (wish === 'fails' && abilities.why('sense') === 'busy') says = 'Not while you hang on to something';
    if (this.isOn) {
      this.age += dt;
      abilities.lasts('sense', Math.max(0, 1 - this.age / LASTS));
      if (wish === 'ends' || !goesOn || this.age >= LASTS) {
        this.isOn = false;
        abilities.ends('sense', !goesOn);
      }
    }
    // Slowly at first, and at its end there is nothing left of it that could vanish.
    if (this.isOn) this.there = Math.min(1, Math.max(0, (LASTS - this.age) / Math.max(1e-3, LASTS - FEELERS.fades)));
    else this.there = Math.max(0, this.there - dt / FEELERS.goes);
    return says;
  }
}
