/**
 * A CONTROL FOR ONE ABILITY, whichever that is: it shows what `cockpit.abilities` says of it and keeps nothing of that itself, so two of them
 * for the same ability always agree. The ring round its picture fills while it is being held, empties while she has to wait, and
 * is what is left of her stamina while it goes on and takes of that. A bar under its name is how much longer it lasts by itself: of Grip, how well her jaws still hold.
 *
 * Pressing it is the thumbs' business (`Controls.ts`). The page is touched only when something looks different.
 */
import type { AbilityNow } from '../abilities/Abilities';
import { ABILITIES, type AbilityId } from '../abilities/table';

/** What goes into the button after its picture and its word. */
export const RING = '<svg class="ability-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><circle cx="50" cy="50" r="46" pathLength="100"/></svg><u class="ability-lasts" hidden><i></i></u>';
/** The ring is drawn in so many steps, and the bar too. Below these shares of it her stamina and her hold are running out. */
const STEPS = 60, LOW = 0.2, SLIPPING = 0.4;

export class AbilityButton {
  private readonly word: HTMLElement;
  private readonly arc: SVGElement;
  private readonly bar: HTMLElement;
  private shown = '';
  private landed: number;
  private failed: number;
  private turn = 0;

  constructor(private readonly id: AbilityId, private readonly element: HTMLElement, now: AbilityNow) {
    this.word = element.querySelector('span') as HTMLElement;
    this.arc = element.querySelector('.ability-ring circle + circle') as SVGElement;
    this.bar = element.querySelector('.ability-lasts') as HTMLElement;
    element.classList.add('is-ability');
    this.landed = now.landed;
    this.failed = now.failed;
  }

  /** `editing`: the controls are being arranged, and it lies there as if she could use it. `stamina`: hers, 0..1. */
  show(now: AbilityNow, stamina: number, editing: boolean): void {
    const { element, id } = this, { name, stop, drain } = ABILITIES[id], state = editing ? 'ready' : now.state, on = state === 'active';
    const ring = Math.round(STEPS * (state === 'holding' ? now.held : on ? (drain > 0 ? stamina : 1) : state === 'cooling' ? now.cooling : 0)), lasts = on ? Math.ceil(now.lasts * STEPS) : STEPS;
    const shown = `${state} ${ring} ${lasts} ${editing || now.shown}`;
    if (now.landed !== this.landed) this.flash('landed');
    if (now.failed !== this.failed) this.flash('failed');
    this.landed = now.landed;
    this.failed = now.failed;
    if (shown === this.shown) return;
    this.shown = shown;
    element.hidden = !editing && !now.shown;
    element.dataset.state = state;
    element.classList.toggle('is-low', on && drain > 0 && stamina < LOW);
    this.arc.style.strokeDashoffset = String(100 - (100 * ring) / STEPS);
    this.arc.style.opacity = ring === 0 ? '0' : '1';
    this.bar.hidden = lasts >= STEPS;
    this.bar.classList.toggle('is-slipping', lasts < STEPS * SLIPPING);
    (this.bar.firstElementChild as HTMLElement).style.transform = `scaleX(${(lasts / STEPS).toFixed(3)})`;
    const word = on ? stop ?? name : name;
    if (this.word.textContent === word) return;
    this.word.textContent = word;
    element.setAttribute('aria-label', word);
  }

  /** For a moment. Two that look the same take turns, so that one right after another is seen too. */
  private flash(what: 'landed' | 'failed'): void {
    this.turn = 1 - this.turn;
    this.element.dataset.flash = `${what}-${this.turn}`;
  }
}
