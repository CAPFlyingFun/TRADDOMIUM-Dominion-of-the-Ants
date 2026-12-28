/**
 * WHAT THE SETTINGS ARE MADE OF: a number that slides, a switch, one out of a
 * few, and something to press. Each is a line: what it is on the left, with a
 * word about it below, and what to move on the right.
 */
import type { Dial } from '../mine';

/** The nearest number this setting can hold: whole steps, inside its range. Pure. */
export function snapped(spec: Dial, raw: number): number {
  const steps = Math.round(raw / spec.step) * spec.step;
  return Number(Math.min(spec.max, Math.max(spec.min, steps)).toFixed(4));
}

/** The next step up or down. From an end that isn't a whole step, the next whole one. Pure. */
export function stepped(spec: Dial, from: number, way: 1 | -1): number {
  const steps = from / spec.step;
  const next = way > 0 ? Math.floor(steps + 1e-6) + 1 : Math.ceil(steps - 1e-6) - 1;
  return snapped(spec, next * spec.step);
}

/** `18 cm/s`, `1.2×`, `3`. Pure. */
export function valueText(spec: Dial, value: number): string {
  const number = value.toFixed((String(spec.step).split('.')[1] ?? '').length);
  return spec.unit === '' ? number : /^([×%°]|x$)/.test(spec.unit) ? `${number}${spec.unit}` : `${number} ${spec.unit}`;
}

/** A line of the settings, with room on the right. */
class Line {
  readonly element = document.createElement('div');
  protected readonly control = document.createElement('div');
  private readonly words = document.createElement('small');

  constructor(kind: string, label: string, words = '', labelFor?: string) {
    this.element.className = `set-row ${kind}`;
    const name = document.createElement('div'), title = document.createElement(labelFor === undefined ? 'span' : 'label');
    name.className = 'set-name';
    title.textContent = label;
    if (labelFor !== undefined) (title as HTMLLabelElement).htmlFor = labelFor;
    name.append(title, this.words);
    this.control.className = 'set-control';
    this.element.append(name, this.control);
    this.say(words);
  }

  /** What is said about it. */
  say(words: string): void {
    if (this.words.textContent !== words) this.words.textContent = words;
    this.words.hidden = words === '';
  }

  /** Have a voice read it out when it changes. */
  announce(): this {
    this.words.setAttribute('role', 'status');
    return this;
  }
}

/** One number that can be moved. */
export class Slider<D extends Dial> extends Line {
  private readonly slider: HTMLInputElement;
  private readonly value: HTMLElement;
  private shown = NaN;

  constructor(readonly spec: D, onChange: (value: number) => void, words = '') {
    const id = `set-${spec.id}`;
    super('set-dial', spec.label, words, id);
    this.control.innerHTML = `
      <button type="button" class="set-step">−</button>
      <input id="${id}" type="range" min="${spec.min}" max="${spec.max}" step="any">
      <button type="button" class="set-step">+</button>
      <output for="${id}"></output>`;
    this.value = this.control.querySelector('output') as HTMLElement;
    this.slider = this.control.querySelector('input') as HTMLInputElement;
    const [less, more] = [...this.control.querySelectorAll('button')];
    less.setAttribute('aria-label', `Less: ${spec.label}`);
    more.setAttribute('aria-label', `More: ${spec.label}`);
    const go = (value: number): void => {
      if (value === this.shown) return;
      this.show(value);
      onChange(value);
    };
    less.addEventListener('click', () => go(stepped(spec, this.shown, -1)));
    more.addEventListener('click', () => go(stepped(spec, this.shown, 1)));
    // The slider moves freely under the thumb and the number goes in steps.
    this.slider.addEventListener('input', () => go(snapped(spec, Number(this.slider.value))));
    this.slider.addEventListener('change', () => {
      this.slider.value = String(this.shown);
    });
  }

  show(value: number): void {
    if (value === this.shown) return;
    this.shown = value;
    const words = valueText(this.spec, value);
    this.value.textContent = words;
    this.slider.setAttribute('aria-valuetext', words);
    if (snapped(this.spec, Number(this.slider.value)) !== value) this.slider.value = String(value);
    const share = (value - this.spec.min) / (this.spec.max - this.spec.min);
    this.slider.style.setProperty('--share', `${(share * 100).toFixed(1)}%`);
  }
}

/** One number that goes by another until it is moved: then it is on its own, and Auto hands it back. */
export class OwnSlider<D extends Dial> extends Slider<D> {
  private readonly auto = document.createElement('button');

  constructor(spec: D, onChange: (value: number) => void, onAuto: () => void) {
    super(spec, onChange);
    this.element.classList.add('has-auto');
    this.auto.type = 'button';
    this.auto.className = 'set-auto';
    this.auto.textContent = 'Auto';
    this.auto.setAttribute('aria-label', `${spec.label}: go by the setting at the top`);
    this.auto.addEventListener('click', onAuto);
    this.control.append(this.auto);
  }

  /** Is it on its own? */
  own(yes: boolean): void {
    this.auto.setAttribute('aria-pressed', String(!yes));
  }
}

/** One thing that is on or off. */
export class Switch extends Line {
  private readonly button: HTMLButtonElement;

  constructor(label: string, onChange: (on: boolean) => void, words = '') {
    super('set-onoff', label, words);
    this.control.innerHTML = '<button type="button" class="panel-switch" role="switch"><i></i></button>';
    this.button = this.control.querySelector('button') as HTMLButtonElement;
    this.button.setAttribute('aria-label', label);
    this.button.addEventListener('click', () => onChange(this.button.getAttribute('aria-checked') !== 'true'));
  }

  show(on: boolean): void {
    this.button.setAttribute('aria-checked', String(on));
  }

  /** Can it be moved just now? */
  allow(can: boolean): void {
    this.button.disabled = !can;
  }
}

/** One out of a few. */
export class Choices<T extends string> extends Line {
  constructor(label: string, choices: readonly { readonly id: T; readonly label: string }[], onPick: (id: T) => void, words = '') {
    super('set-pick', label, words);
    this.control.setAttribute('role', 'radiogroup');
    this.control.setAttribute('aria-label', label);
    for (const c of choices) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.choice = c.id;
      b.setAttribute('role', 'radio');
      b.textContent = c.label;
      b.addEventListener('click', () => onPick(c.id));
      this.control.append(b);
    }
  }

  show(id: T): void {
    for (const b of this.control.querySelectorAll<HTMLElement>('button')) b.setAttribute('aria-checked', String(b.dataset.choice === id));
  }
}

/** A colour: a few to tap, and the phone's own way to mix any other. */
export class Swatches extends Line {
  private readonly own = document.createElement('label');
  private readonly mixed = document.createElement('input');

  constructor(label: string, colors: readonly { readonly id: string; readonly label: string }[], onPick: (color: string) => void, words = '') {
    super('set-swatches', label, words);
    this.control.setAttribute('role', 'group');
    this.control.setAttribute('aria-label', label);
    for (const c of colors) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.color = c.id;
      b.style.setProperty('--swatch', c.id);
      b.setAttribute('aria-label', c.label);
      b.addEventListener('click', () => onPick(c.id));
      this.control.append(b);
    }
    this.own.className = 'is-own';
    this.mixed.type = 'color';
    this.mixed.setAttribute('aria-label', `${label}: another one`);
    this.mixed.addEventListener('input', () => onPick(this.mixed.value));
    this.own.append(this.mixed);
    this.control.append(this.own);
  }

  show(color: string): void {
    let known = false;
    for (const b of this.control.querySelectorAll<HTMLElement>('button')) {
      const is = b.dataset.color === color;
      known ||= is;
      b.setAttribute('aria-pressed', String(is));
    }
    this.own.classList.toggle('is-picked', !known);
    this.own.style.setProperty('--swatch', color);
    if (this.mixed.value !== color) this.mixed.value = color;
  }
}

/** One out of many: the phone's own list for it. */
export class Picked<T extends string> extends Line {
  private readonly list: HTMLSelectElement;

  constructor(label: string, first: readonly { readonly id: T; readonly label: string }[], groups: readonly { readonly label: string; readonly choices: readonly { readonly id: T; readonly label: string }[] }[], onPick: (id: T) => void, words = '') {
    super('set-list', label, words);
    const list = document.createElement('select'), option = ({ id, label: says }: { readonly id: T; readonly label: string }): HTMLOptionElement => new Option(says, id);
    list.setAttribute('aria-label', label);
    list.append(...first.map(option), ...groups.map((g) => {
      const group = document.createElement('optgroup');
      group.label = g.label;
      group.append(...g.choices.map(option));
      return group;
    }));
    list.addEventListener('change', () => onPick(list.value as T));
    this.list = list;
    this.control.append(list);
  }

  show(id: T): void {
    if (this.list.value !== id) this.list.value = id;
  }
}

/** Something to press. */
export class Press extends Line {
  constructor(name: string, label: string, button: string, onPress: () => void, words = '') {
    super('set-press', label, words);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = name;
    b.textContent = button;
    b.addEventListener('click', onPress);
    this.control.append(b);
  }
}

export function heading(words: string): HTMLElement {
  const h = document.createElement('h3');
  h.textContent = words;
  return h;
}

export function saying(words: string): HTMLElement {
  const p = document.createElement('p');
  p.className = 'set-say';
  p.textContent = words;
  return p;
}
