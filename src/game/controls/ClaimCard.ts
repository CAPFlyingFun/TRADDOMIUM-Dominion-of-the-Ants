/**
 * "ANT MIMIC IS TAMED. CLAIM IT?" In a room an animal that is tamed belongs to nobody at first (Joshua, 2026-12-31), and whoever fed it first is asked before anybody else (`knock/claim.ts`). This is that question, where the card of a newly won animal comes as well: `Claim it`, or
 * `Pass`, and the next who helped is asked. The line under it is the time she has it to herself. After that it is on the card of the animal, for everybody beside it.
 */
import { ICONS } from './icons';

export interface Offer {
  /** Which animal, by its name in the world, and which of those who ever sat there. */
  readonly who: string;
  readonly generation: number;
  /** `Ant mimic · level 30` */
  readonly called: string;
  /** s she has yet, and what that is of all she was given, 0..1. */
  readonly seconds: number;
  readonly left: number;
}

export class ClaimCard {
  readonly element = document.createElement('section');
  private now: Offer | null = null;
  /** She has said something to this one: it is gone until the host has heard it. */
  private done = '';

  constructor(private readonly onSays: (offer: Offer, claims: boolean) => void) {
    const { element } = this;
    element.className = 'hud-won hud-claim';
    element.hidden = true;
    element.setAttribute('role', 'alertdialog');
    element.innerHTML = `<i>${ICONS.bond}</i><small></small><strong></strong><span></span><div class="won-keeps"><button type="button" data-says="pass">Pass</button><button type="button" class="won-keep" data-says="claim">Claim it</button></div><u class="asked-left"><b></b></u>`;
    element.addEventListener('click', (e) => {
      const says = (e.target as HTMLElement).closest('button')?.dataset.says, { now } = this;
      if (says === undefined || now === null) return;
      this.done = now.who;
      this.show(null);
      this.onSays(now, says === 'claim');
    });
  }

  /** Once a frame, while nothing is in front of it. True: it is on, and whatever else there is to say waits. */
  pass(offer: Offer | null): boolean {
    if (offer?.who !== this.done) this.done = '';
    this.show(this.done === '' ? offer : null);
    return this.now !== null;
  }

  private show(to: Offer | null): void {
    const { element, now } = this, say = (tag: string, words: string): void => {
      const e = element.querySelector(tag) as HTMLElement;
      if (e.textContent !== words) e.textContent = words;
    };
    if (to !== null) {
      if (to.who !== now?.who) {
        say('small', 'Tamed · Unclaimed');
        say('strong', to.called);
        element.setAttribute('aria-label', `${to.called} is tamed. Claim it?`);
      }
      say('span', `You are asked first, for ${Math.max(1, Math.ceil(to.seconds))} s. If you pass, it goes on to others who helped`);
      (element.querySelector('.asked-left b') as HTMLElement).style.transform = `scaleX(${Math.min(1, Math.max(0, to.left)).toFixed(3)})`;
    }
    if (element.hidden !== (to === null)) element.hidden = to === null;
    this.now = to;
  }
}
