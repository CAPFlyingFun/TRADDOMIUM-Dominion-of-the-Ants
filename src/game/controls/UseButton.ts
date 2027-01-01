/**
 * A CONTROL FOR SOMETHING SHE CAN DO, whichever that is: a big button, a slot of the hotbar, or a line of the little menu or of the tray her slots are filled from. It shows what `uses.ts` says of it and keeps nothing of that itself, so two of them for the same thing always agree. The ring along its edge fills while it
 * is being held, empties while she has to wait, and is what is left of her stamina while it goes on and takes of that. A bar under its name is how much longer it
 * lasts by itself: of Grip, how well her jaws still hold.
 *
 * Pressing it is the thumbs' business (`Controls.ts`). The page is touched only when something looks different.
 */
import type { SlotUse } from '../hotbar/contract';
import type { Deed } from '../hotbar/sets';
import { WORDS, type Chance } from './interact';
import { labelOf, pictureOf } from './Pills';
import { BUTTON } from './design';
import { FACES, ICONS } from './icons';
import { SLOT } from './places';
import { SHAPES, type Shape } from './room';
import { nowOf, pictureOfUse } from './uses';

/** So far inside the button's edge the ring runs, points at size 1. And how round a slot's corners are. */
const INSIDE = 3.2, IN_SLOT = 1.6, ROUND = 9;

/** Once round just inside a button of this shape, clockwise from the middle of its top. */
function round(shape: Shape): string {
  const { w, h } = BUTTON[shape];
  if (shape === 'circle') return `<path d="M${w / 2} ${INSIDE}a${w / 2 - INSIDE} ${w / 2 - INSIDE} 0 1 1-.01 0"/>`;
  const corners = shape === 'hexagon' ? [[0, -2], [1, -1], [1, 1], [0, 2], [-1, 1], [-1, -1]] : [[0, -1], [1, -1], [2, 0], [1, 1], [-1, 1], [-2, 0], [-1, -1]], by = 1 - (2 * INSIDE) / Math.min(w, h);
  const [across, down] = shape === 'hexagon' ? [w / 2, h / 4] : [w / 4, h / 2];
  return `<path d="${corners.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${(w / 2 + x * across * by).toFixed(1)} ${(h / 2 + y * down * by).toFixed(1)}`).join('')}Z"/>`;
}
/** The same in a rounded square. */
function square(): string {
  const { w, h } = SLOT, r = ROUND, a = IN_SLOT, across = (w - 2 * r - 2 * a).toFixed(1), down = (h - 2 * r - 2 * a).toFixed(1);
  return `<path d="M${w / 2} ${a}H${(w - a - r).toFixed(1)}a${r} ${r} 0 0 1 ${r} ${r}v${down}a${r} ${r} 0 0 1-${r} ${r}h-${across}a${r} ${r} 0 0 1-${r}-${r}v-${down}a${r} ${r} 0 0 1 ${r}-${r}Z"/>`;
}
const twice = (path: string): string => path + path.replace('/>', ' pathLength="100"/>');
const REST = '<u class="ability-lasts" hidden><i></i></u><b class="use-wait" hidden></b><i class="use-why"></i>';
const RING = `<i class="ability-ring">${SHAPES.map((shape) => `<svg viewBox="0 0 ${BUTTON[shape].w} ${BUTTON[shape].h}" class="is-${shape}" aria-hidden="true">${twice(round(shape))}</svg>`).join('')}</i>`;
const SQUARE = `<i class="ability-ring"><svg viewBox="0 0 ${SLOT.w} ${SLOT.h}" class="is-square" aria-hidden="true">${twice(square())}</svg></i>`;

/** What is in it, for a button with a shape and for a slot. */
export const INSIDE_BUTTON = `${FACES}<i class="use-icon"></i><span></span>${RING}${REST}<i class="use-more"></i><kbd hidden></kbd>`;
/** On a slot two words stand under one another, for there is never room for both side by side. */
export function writeWord(slot: HTMLElement, at: HTMLElement, word: string): void {
  at.textContent = word;
  slot.classList.toggle('is-pair', word.includes(' '));
}
export const INSIDE_SLOT = `<i class="use-icon"></i><span></span>${SQUARE}${REST}<b class="use-count" hidden></b><kbd hidden></kbd>`;

/** The ring is drawn in so many steps, and the bar too. Below this share of it her hold is running out. */
const STEPS = 60, SLIPPING = 0.4;
/** What stands in a corner of it when she can't. */
const WHY: Partial<Record<string, string>> = { locked: ICONS.lock, unequipped: ICONS.empty, tired: ICONS.bolt };

export class UseButton {
  private readonly icon: HTMLElement;
  private readonly word: HTMLElement;
  private readonly ring: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly wait: HTMLElement;
  private readonly why: HTMLElement;
  private readonly count: HTMLElement | null;
  /** What it is for. Null: nothing, an empty slot. */
  private use: SlotUse | null | undefined = undefined;
  private shown = '';
  private landed = 0;
  private failed = 0;
  private turn = 0;

  constructor(readonly element: HTMLElement) {
    const find = (what: string): HTMLElement => element.querySelector(what) as HTMLElement;
    this.icon = find('.use-icon');
    this.word = find('span');
    this.ring = find('.ability-ring');
    this.bar = find('.ability-lasts');
    this.wait = find('.use-wait');
    this.why = find('.use-why');
    this.count = element.querySelector('.use-count');
    element.classList.add('is-ability');
  }

  /** `calm`: the controls are being arranged, and it lies there as if she could use it. */
  show(use: SlotUse | null, calm = false): void {
    if (use !== this.use) this.wear(use);
    if (use === null) return;
    const { element } = this, now = nowOf(use), state = calm ? 'ready' : now.state, ring = calm ? 0 : Math.round(STEPS * now.ring), lasts = calm ? STEPS : Math.ceil(now.lasts * STEPS), wait = calm ? 0 : now.wait;
    if (now.landed !== this.landed) this.flash('landed');
    if (now.failed !== this.failed) this.flash('failed');
    this.landed = now.landed;
    this.failed = now.failed;
    const shown = `${state} ${ring} ${lasts} ${wait} ${now.low} ${now.hot} ${now.word} ${now.count}`;
    if (shown === this.shown) return;
    this.shown = shown;
    element.dataset.state = state;
    element.classList.toggle('is-low', now.low && !calm);
    element.classList.toggle('is-hot', now.hot && !calm);
    this.ring.style.setProperty('--left', `${(100 - (100 * ring) / STEPS).toFixed(1)}px`);
    this.ring.classList.toggle('is-empty', ring === 0);
    this.bar.hidden = lasts >= STEPS;
    this.bar.classList.toggle('is-slipping', lasts < STEPS * SLIPPING);
    (this.bar.firstElementChild as HTMLElement).style.transform = `scaleX(${(lasts / STEPS).toFixed(3)})`;
    this.wait.hidden = wait === 0;
    if (wait > 0) this.wait.textContent = String(wait);
    this.why.innerHTML = WHY[state] ?? '';
    if (this.count !== null) {
      this.count.hidden = now.count === null;
      this.count.textContent = now.count === null ? '' : String(now.count);
    }
    if (this.word.textContent === now.word) return;
    writeWord(element, this.word, now.word);
    element.setAttribute('aria-label', now.said ?? now.word);
  }

  /** For what goes by what is before her, and is no ability: Carry with all it does. */
  lend(chance: Chance): void {
    const { element } = this, shown = `${chance.verb} ${chance.dim} ${chance.store}`;
    if (shown === this.shown) return;
    this.shown = shown;
    // Whatever comes after that is put on anew.
    this.use = undefined;
    delete element.dataset.flash;
    element.classList.remove('is-empty', 'is-low', 'is-hot');
    element.dataset.use = '';
    element.dataset.verb = chance.verb;
    element.dataset.state = chance.dim ? 'far' : 'ready';
    this.icon.innerHTML = pictureOf(chance);
    this.word.textContent = WORDS[chance.verb];
    this.ring.classList.add('is-empty');
    this.bar.hidden = this.wait.hidden = true;
    this.why.innerHTML = '';
    element.setAttribute('aria-label', labelOf(chance));
  }

  /** What an animal the player goes about as does with it (`hotbar/sets.ts`). `state`: there is somebody or something for that just now, it is at it, or what it needs for that is full. */
  acts({ word, says, icon, does }: Deed, state: 'ready' | 'far' | 'active' | 'full'): void {
    const { element } = this, shown = `${does} ${word} ${state}`;
    if (shown === this.shown) return;
    this.shown = shown;
    // Whatever comes after that is put on anew.
    this.use = undefined;
    delete element.dataset.flash;
    delete element.dataset.verb;
    element.classList.remove('is-empty', 'is-low', 'is-hot');
    element.dataset.use = '';
    element.dataset.deed = does === 'main' ? icon : does;
    element.dataset.state = state;
    this.icon.innerHTML = ICONS[icon as keyof typeof ICONS];
    writeWord(element, this.word, word);
    this.ring.classList.toggle('is-empty', state !== 'active');
    this.ring.style.setProperty('--left', '0px');
    this.bar.hidden = this.wait.hidden = true;
    this.why.innerHTML = '';
    element.setAttribute('aria-label', says);
  }

  /** It can be set to something else: held for a moment, it asks to what. */
  marks(more: boolean): void {
    if (this.element.classList.contains('has-more') !== more) this.element.classList.toggle('has-more', more);
  }

  private wear(use: SlotUse | null): void {
    const { element } = this;
    this.use = use;
    this.shown = '';
    delete element.dataset.flash;
    delete element.dataset.verb;
    delete element.dataset.deed;
    element.classList.toggle('is-empty', use === null);
    element.dataset.use = use ?? '';
    if (use === null) {
      this.icon.innerHTML = this.why.innerHTML = this.word.textContent = '';
      this.ring.classList.add('is-empty');
      this.bar.hidden = this.wait.hidden = true;
      if (this.count !== null) this.count.hidden = true;
      element.dataset.state = 'none';
      element.setAttribute('aria-label', 'Empty slot');
      return;
    }
    this.icon.innerHTML = pictureOfUse(use);
    const { landed, failed } = nowOf(use);
    this.landed = landed;
    this.failed = failed;
  }

  /** For a moment. Two that look the same take turns, so that one right after another is seen too. */
  private flash(what: 'landed' | 'failed'): void {
    this.turn = 1 - this.turn;
    this.element.dataset.flash = `${what}-${this.turn}`;
  }
}
