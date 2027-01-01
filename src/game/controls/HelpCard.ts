/**
 * "YOUR ANT NEEDS ASSISTANCE!" While the player goes about as an animal and her own ant, far behind, can't get on by herself or is badly hurt (`control/help.ts`; Joshua, 2026-12-31). What can be done about it: `Locate` shows where she is, on the map, on the
 * compass and in the world, and `Return` is being her again.
 *
 * It comes once, stays for some seconds and folds up into a small button under the player's plate. There it is for as long as she needs somebody, and a tap opens it again. In a fight it doesn't come at all: only the small button does, and when the fight is
 * over and she still needs somebody, the card. It stops nothing and covers neither thumb.
 *
 * `Rescue` is there only where the animal can really carry her (`control/hold.ts`): it goes and gets her, or, from too far off, says so and shows where she is.
 */
import type { Help, Need } from '../control/help';
import { ICONS } from './icons';

/** What the screen asks of the world for it. */
export interface Helping {
  /** Null: she needs nobody. */
  readonly now: () => Help | null;
  /** Something fights just now. */
  readonly fights: () => boolean;
  /** Is it shown where she is? */
  readonly located: () => boolean;
  /** Could the animal take her up? `far`: not from where it is. Left out: no. */
  readonly rescue?: () => 'none' | 'far' | 'near';
  readonly on: (does: 'locate' | 'rescue' | 'return') => void;
}

/** s the card stays by itself. */
export const STAYS = 9;

export class HelpCard {
  readonly element = document.createElement('section');
  readonly button = document.createElement('button');
  private now: Help | null = null;
  /** Which of the two it has come for by itself already. */
  private came: Need | null = null;
  private isOpen = false;
  private left = 0;
  private marked = false;
  private can: 'none' | 'far' | 'near' = 'none';

  constructor(private readonly of: Helping) {
    const { element, button } = this;
    element.className = 'hud-help';
    element.hidden = button.hidden = true;
    element.setAttribute('role', 'alert');
    element.innerHTML = `<i>${ICONS.help}</i><div><strong></strong><span></span></div><div class="help-does"><button type="button" data-does="locate">Locate</button><button type="button" class="card-room" data-does="rescue" hidden>Rescue</button><button type="button" data-does="return">Return</button></div>`;
    button.type = 'button';
    button.className = 'hud-help-again';
    button.innerHTML = ICONS.help;
    button.addEventListener('click', () => this.opens(!this.isOpen));
    element.addEventListener('click', (e) => {
      const does = (e.target as HTMLElement).closest('button')?.dataset.does;
      if (does === 'locate' || does === 'rescue' || does === 'return') this.of.on(does);
      // Read, it makes way. Where she is can be seen now.
      this.opens(false);
    });
  }

  private opens(open: boolean): void {
    this.isOpen = open;
    this.left = open ? STAYS : 0;
  }

  /** Once a frame. `free`: nothing else is in front of the player. True: it is on. */
  pass(dt: number, free: boolean): boolean {
    const { element, button } = this, to = this.of.now(), fights = this.of.fights();
    if (to === null) {
      this.came = null;
      this.opens(false);
    } else if (this.came !== to.need && this.came !== 'danger' && !fights && free) {
      this.came = to.need;
      this.opens(true);
    }
    if (this.isOpen && (this.left -= dt) <= 0) this.opens(false);
    const on = to !== null && this.isOpen && free, marked = this.of.located(), can = to === null ? 'none' : this.of.rescue?.() ?? 'none';
    if (can !== this.can) {
      this.can = can;
      const rescue = element.querySelector('.card-room') as HTMLElement;
      rescue.hidden = can === 'none';
      rescue.classList.toggle('is-far', can === 'far');
    }
    if (to !== null && to !== this.now) {
      const say = (tag: string, words: string): void => { (element.querySelector(tag) as HTMLElement).textContent = words; };
      say('strong', to.title);
      say('div > span', to.words);
      button.setAttribute('aria-label', to.title);
      for (const e of [element, button]) e.classList.toggle('is-danger', to.need === 'danger');
    }
    if (marked !== this.marked) {
      this.marked = marked;
      (element.querySelector('[data-does=locate]') as HTMLElement).setAttribute('aria-pressed', String(marked));
    }
    this.now = to;
    if (element.hidden === on) element.hidden = !on;
    if (button.hidden !== (to === null)) button.hidden = to === null;
    return on;
  }
}
