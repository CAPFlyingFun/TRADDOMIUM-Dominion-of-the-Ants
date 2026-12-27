/**
 * A CONTROL FOR ONE ABILITY, whichever that is: it shows what `cockpit.abilities` says of it and keeps nothing of that itself, so two of them
 * for the same ability always agree. The ring along its edge fills while it is being held, empties while she has to wait, and
 * is what is left of her stamina while it goes on and takes of that. A bar under its name is how much longer it lasts by itself: of Grip, how well her jaws still hold.
 *
 * Pressing it is the thumbs' business (`Controls.ts`). The page is touched only when something looks different.
 */
import type { AbilityNow } from '../abilities/Abilities';
import { ABILITIES, type AbilityId } from '../abilities/table';
import { BUTTON } from './design';
import { SHAPES, type Shape } from './room';

/** So far inside the button's edge the ring runs, points at size 1. */
const INSIDE = 3.2;

/** Once round just inside a button of this shape, clockwise from the middle of its top. */
function round(shape: Shape): string {
  const { w, h } = BUTTON[shape];
  if (shape === 'circle') return `<path d="M${w / 2} ${INSIDE}a${w / 2 - INSIDE} ${w / 2 - INSIDE} 0 1 1-.01 0"/>`;
  const corners = shape === 'hexagon' ? [[0, -2], [1, -1], [1, 1], [0, 2], [-1, 1], [-1, -1]] : [[0, -1], [1, -1], [2, 0], [1, 1], [-1, 1], [-2, 0], [-1, -1]], by = 1 - (2 * INSIDE) / Math.min(w, h);
  const [across, down] = shape === 'hexagon' ? [w / 2, h / 4] : [w / 4, h / 2];
  return `<path d="${corners.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${(w / 2 + x * across * by).toFixed(1)} ${(h / 2 + y * down * by).toFixed(1)}`).join('')}Z"/>`;
}

/** What goes into the button after its picture and its word. */
export const RING = `<i class="ability-ring">${SHAPES.map((shape) => `<svg viewBox="0 0 ${BUTTON[shape].w} ${BUTTON[shape].h}" class="is-${shape}" aria-hidden="true">${round(shape)}${round(shape).replace('/>', ' pathLength="100"/>')}</svg>`).join('')}</i><u class="ability-lasts" hidden><i></i></u>`;
/** The ring is drawn in so many steps, and the bar too. Below these shares of it her stamina and her hold are running out. */
const STEPS = 60, LOW = 0.2, SLIPPING = 0.4;

export class AbilityButton {
  private readonly word: HTMLElement;
  private readonly ring: HTMLElement;
  private readonly bar: HTMLElement;
  private shown = '';
  private landed: number;
  private failed: number;
  private turn = 0;

  constructor(private readonly id: AbilityId, private readonly element: HTMLElement, now: AbilityNow) {
    this.word = element.querySelector('span') as HTMLElement;
    this.ring = element.querySelector('.ability-ring') as HTMLElement;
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
    this.ring.style.setProperty('--left', `${(100 - (100 * ring) / STEPS).toFixed(1)}px`);
    this.ring.classList.toggle('is-empty', ring === 0);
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
