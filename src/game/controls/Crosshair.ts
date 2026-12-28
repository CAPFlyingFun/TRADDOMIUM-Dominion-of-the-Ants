/**
 * THE CROSSHAIR: where the wheel's target comes from (`orders/Sight.ts`). Behind her it stands over her back, in the upper half of the screen, for she herself fills the
 * middle; out of her own eyes it is in the middle. On somebody or something alive it lights up and says who that is, and of her own what they have been told.
 */
import type { CrosshairShown } from '../mine';
import { ORDERS, type Told } from '../orders/contract';
import type { Signals } from '../orders/Signals';
import { ICONS } from './icons';
import { SIGNAL } from './Wheel';

/** What it is pressed as, where it is the button that opens the wheel. */
export const OPENS = `${SIGNAL}open`;

/** What one of hers is at by order, in a word or two, or ''. */
export function toldWords(told: Told | null): string {
  if (told === null) return '';
  const { task, duty, mode } = told, does = task !== undefined ? ORDERS.orders[task.order].name : duty === 'stay' ? ORDERS.orders.stay.name : duty === 'follow' ? ORDERS.orders.follow.name : '';
  return [does, ORDERS.modes[mode].name].filter((w) => w !== '').join(' · ');
}

export class Crosshair {
  readonly element = document.createElement('div');
  private readonly words = document.createElement('span');
  private shown = '';

  constructor() {
    this.element.className = 'crosshair';
    this.element.hidden = true;
    const strokes = 'M15 2.5v6.5M15 21v6.5M2.5 15H9M21 15h6.5M15 15h.01';
    this.element.innerHTML = `<svg viewBox="0 0 30 30"><path d="${strokes}"/><path d="${strokes}"/></svg>`;
    const opens = document.createElement('i');
    opens.innerHTML = ICONS.signal;
    this.element.append(this.words, opens);
  }

  /** Once a frame. `still`: a panel is open, or she is being arranged. `opens`: it is the button for the wheel as well, and then it is there whatever she wants to see of it. */
  show(signals: Signals, want: CrosshairShown, firstPerson: boolean, still: boolean, opens = false): void {
    const { live, isOn, isOpen, near } = signals, alive = live !== null && (live.sort === 'insect' || live.sort === 'ant' || live.sort === 'player'), strokes = want === 'on' || (want === 'target' && alive), there = isOn && !isOpen && !still && (strokes || opens);
    const mine = alive && live.sort === 'ant' ? near.find(({ name }) => name === live.name) : undefined, told = mine === undefined ? '' : toldWords(mine.told), words = alive && strokes ? [live.title, told].filter((w) => w !== '').join(' · ') : '', shown = `${there} ${firstPerson} ${words} ${strokes} ${opens}`;
    if (shown === this.shown) return;
    this.shown = shown;
    this.element.hidden = !there;
    this.element.style.top = `${100 * (firstPerson ? ORDERS.cross.eyes : ORDERS.cross.behind)}%`;
    this.element.classList.toggle('is-on', alive && strokes);
    this.element.classList.toggle('is-bare', !strokes);
    this.element.classList.toggle('is-button', opens);
    if (opens) this.element.dataset.button = OPENS;
    else delete this.element.dataset.button;
    this.words.textContent = words;
  }
}
