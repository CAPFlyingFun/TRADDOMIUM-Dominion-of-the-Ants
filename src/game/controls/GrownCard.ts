/**
 * "YOU'VE GROWN": a big card in the middle of the screen each time she comes to a new stage of her life (Joshua, 2026-12-27), with what that brings
 * (`life/grown.ts`). It goes by itself, or at a tap, and stops nothing: she can walk on under it.
 *
 * Time on it goes by the frames, so it waits while the menu is open.
 */
import type { Gift, Grown } from '../life/grown';
import { ICONS } from './icons';

/** Seconds it stays, longer when there is more to read, and how long it takes to go. */
const STAYS = 6, STAYS_WITH_GIFT = 9, GOING = 0.3;
const PICTURES: Readonly<Record<Gift['what'], string>> = {
  bite: ICONS.bite, grip: ICONS.grip, call: ICONS.ant, helpers: ICONS.ant, fly: ICONS.fly, sense: ICONS.sense, fireball: ICONS.bolt,
  sting: ICONS.bolt, calmSting: ICONS.sleeps, fatigueSting: ICONS.slow, markSting: ICONS.pin, festerSting: ICONS.blood,
};

export class GrownCard {
  readonly element = document.createElement('button');
  private readonly waiting: Grown[] = [];
  private left = 0;

  constructor() {
    const { element } = this;
    element.type = 'button';
    element.className = 'hud-grown';
    element.hidden = true;
    element.addEventListener('click', () => {
      element.blur();
      this.left = Math.min(this.left, GOING);
    });
  }

  tell(what: Grown): void {
    this.waiting.push(what);
  }

  /** Once a frame, while nothing is in front of it. True: it is on, and whatever else there is to say waits. */
  pass(seconds: number): boolean {
    const { element } = this;
    if (this.left <= 0) {
      const next = this.waiting.shift();
      if (next === undefined) return false;
      const line = (tag: string, words: string): HTMLElement => {
        const e = document.createElement(tag);
        e.textContent = words;
        return e;
      };
      element.replaceChildren(line('small', 'You’ve grown'), line('strong', next.stage), line('span', next.words), line('em', next.more), ...next.gifts.map(({ what, name, words }) => {
        const gift = document.createElement('div'), says = document.createElement('p');
        gift.innerHTML = PICTURES[what];
        says.append(line('b', name), line('span', words));
        gift.append(says);
        return gift;
      }));
      element.classList.remove('is-going');
      element.hidden = false;
      this.left = (next.gifts.length > 0 ? STAYS_WITH_GIFT : STAYS) + GOING;
      return true;
    }
    this.left -= seconds;
    element.classList.toggle('is-going', this.left <= GOING);
    if (this.left <= 0) element.hidden = true;
    return true;
  }
}
