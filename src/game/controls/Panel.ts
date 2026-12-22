/**
 * THE MENU PANEL while playing: resume, settings, leave. She stands still while
 * it is up; the world carries on.
 *
 * Every setting in `settings.ts` is listed. Those the game doesn't read yet are
 * shown with their number and nothing to move.
 */
import { SETTING_SPECS, type SettingsBox, type SettingSpec, type WorldSettings } from '../settings';

export interface PanelOptions {
  readonly settings: SettingsBox;
  readonly changeSetting: (id: string, value: number) => void;
  readonly onLeave: () => void;
  readonly onOpen: (open: boolean) => void;
  readonly version: string;
}

const TEST_KEY = 'dominion.testInfo';
/** Milliseconds between two changes sent while a slider is dragged, and how long the room has to agree. */
const SEND_EVERY = 90;
const ANSWER_WITHIN = 1500;

/** The nearest number this setting can hold: whole steps, inside its range. Pure. */
export function snapped(spec: SettingSpec, raw: number): number {
  const steps = Math.round(raw / spec.step) * spec.step;
  return Number(Math.min(spec.max, Math.max(spec.min, steps)).toFixed(4));
}

/** The next step up or down. From an end that isn't a whole step, the next whole one. Pure. */
export function stepped(spec: SettingSpec, from: number, way: 1 | -1): number {
  const steps = from / spec.step;
  const next = way > 0 ? Math.floor(steps + 1e-6) + 1 : Math.ceil(steps - 1e-6) - 1;
  return snapped(spec, next * spec.step);
}

/** `18 cm/s`, `1.2×`, `3`. Pure. */
export function valueText(spec: SettingSpec, value: number): string {
  const number = value.toFixed(Number.isInteger(spec.step) ? 0 : spec.step < 0.1 ? 2 : 1);
  return spec.unit === '' ? number : /^[×%]/.test(spec.unit) ? `${number}${spec.unit}` : `${number} ${spec.unit}`;
}

function readTestInfo(): boolean {
  try {
    return localStorage.getItem(TEST_KEY) === '1';
  } catch {
    return false;
  }
}

/** One setting that can be moved. */
class Row {
  readonly element = document.createElement('div');
  private readonly slider: HTMLInputElement;
  private readonly value: HTMLElement;
  private shown = NaN;

  constructor(readonly spec: SettingSpec, onChange: (value: number) => void) {
    const id = `set-${spec.id}`;
    this.element.className = 'panel-row';
    this.element.innerHTML = `
      <label for="${id}"></label><output for="${id}"></output>
      <button type="button" class="panel-step">−</button>
      <input id="${id}" type="range" min="${spec.min}" max="${spec.max}" step="any">
      <button type="button" class="panel-step">+</button>`;
    (this.element.querySelector('label') as HTMLElement).textContent = spec.label;
    this.value = this.element.querySelector('output') as HTMLElement;
    this.slider = this.element.querySelector('input') as HTMLInputElement;
    const [less, more] = [...this.element.querySelectorAll('button')];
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

export class Panel {
  readonly element = document.createElement('div');
  testInfo = readTestInfo();
  private readonly rows: Row[] = [];
  private readonly still: { spec: SettingSpec; value: HTMLElement }[] = [];
  private readonly note: HTMLElement;
  private readonly offSettings: () => void;
  /** Changes asked for and not yet seen to have happened. */
  private readonly asked = new Map<string, number>();
  private readonly unsent = new Map<string, number>();
  private sendTimer = 0;
  private answerTimer = 0;

  constructor(private readonly options: PanelOptions) {
    const { element } = this;
    element.className = 'panel';
    element.hidden = true;
    element.innerHTML = `
      <div class="panel-card" role="dialog" aria-modal="true" aria-label="Menu">
        <section class="panel-home">
          <button type="button" class="panel-big panel-resume">Resume</button>
          <button type="button" class="panel-big panel-settings">Settings</button>
          <button type="button" class="panel-big panel-leave">Leave</button>
          <div class="panel-foot">
            <button type="button" class="panel-switch" role="switch"><i></i>Test info</button>
            <span class="panel-version"></span>
          </div>
        </section>
        <section class="panel-set" hidden>
          <header>
            <button type="button" class="panel-back">Back</button>
            <h2>Settings</h2>
            <button type="button" class="panel-reset">Reset</button>
          </header>
          <div class="panel-scroll">
            <p class="panel-note" role="status"></p>
            <div class="panel-live"></div>
            <h3>Not in the game yet</h3>
            <div class="panel-later"></div>
          </div>
        </section>
      </div>`;
    const find = (name: string): HTMLElement => element.querySelector(`.panel-${name}`) as HTMLElement;
    this.note = find('note');
    find('version').textContent = options.version;
    const live = find('live');
    const later = find('later');
    for (const spec of SETTING_SPECS) {
      if (spec.live) {
        const row = new Row(spec, (value) => this.change(spec.id, value));
        this.rows.push(row);
        live.append(row.element);
      } else {
        const line = document.createElement('div');
        line.className = 'panel-line';
        const value = document.createElement('span');
        line.append(spec.label, value);
        this.still.push({ spec, value });
        later.append(line);
      }
    }
    this.sync(options.settings.now);
    this.offSettings = options.settings.onChange((s) => this.sync(s));

    find('resume').addEventListener('click', () => this.close());
    find('settings').addEventListener('click', () => this.turnTo('set'));
    find('back').addEventListener('click', () => this.turnTo('home'));
    find('leave').addEventListener('click', () => options.onLeave());
    find('reset').addEventListener('click', () => {
      for (const row of this.rows) {
        row.show(row.spec.value);
        if (options.settings.now[row.spec.id] !== row.spec.value) this.change(row.spec.id, row.spec.value);
      }
    });
    const test = find('switch');
    const showTest = (): void => test.setAttribute('aria-checked', String(this.testInfo));
    showTest();
    test.addEventListener('click', () => {
      this.testInfo = !this.testInfo;
      showTest();
      try {
        localStorage.setItem(TEST_KEY, this.testInfo ? '1' : '0');
      } catch {
        // Storage can be off or full. The switch works until the game is closed.
      }
    });
    // A tap beside the card goes back to the game.
    element.addEventListener('click', (e) => {
      if (e.target === element) this.close();
    });
    // Without a listener for touches iOS never shows a button as pressed.
    element.addEventListener('touchstart', () => {}, { passive: true });
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  open(): void {
    if (this.isOpen) return;
    this.turnTo('home');
    this.element.hidden = false;
    this.options.onOpen(true);
  }

  close(): void {
    if (!this.isOpen) return;
    this.element.hidden = true;
    this.options.onOpen(false);
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  dispose(): void {
    this.offSettings();
    window.clearTimeout(this.sendTimer);
    window.clearTimeout(this.answerTimer);
    this.element.remove();
  }

  private turnTo(page: 'home' | 'set'): void {
    (this.element.querySelector('.panel-home') as HTMLElement).hidden = page !== 'home';
    (this.element.querySelector('.panel-set') as HTMLElement).hidden = page !== 'set';
    if (page === 'set') {
      this.say('');
      (this.element.querySelector('.panel-scroll') as HTMLElement).scrollTop = 0;
    }
  }

  private say(words: string): void {
    this.note.textContent = words;
    this.note.hidden = words === '';
  }

  /** A slider sends many numbers a second. Send the first at once, then the newest every so often. */
  private change(id: string, value: number): void {
    this.unsent.set(id, value);
    if (this.sendTimer === 0) this.send();
  }

  private readonly send = (): void => {
    this.sendTimer = 0;
    if (this.unsent.size === 0) return;
    this.sendTimer = window.setTimeout(this.send, SEND_EVERY);
    for (const [id, value] of [...this.unsent]) {
      this.unsent.delete(id);
      this.asked.set(id, value);
      this.options.changeSetting(id, value);
    }
    window.clearTimeout(this.answerTimer);
    this.answerTimer = window.setTimeout(this.giveUp, ANSWER_WITHIN);
  };

  /** The world's settings are the truth. A number still on its way there keeps its place under the thumb. */
  private sync(now: WorldSettings): void {
    for (const [id, value] of [...this.asked]) if (now[id as keyof WorldSettings] === value) this.asked.delete(id);
    if (this.asked.size === 0) this.say('');
    for (const row of this.rows) if (!this.asked.has(row.spec.id) && !this.unsent.has(row.spec.id)) row.show(now[row.spec.id]);
    for (const { spec, value } of this.still) value.textContent = valueText(spec, now[spec.id]);
  }

  private readonly giveUp = (): void => {
    if (this.asked.size === 0) return;
    this.asked.clear();
    this.sync(this.options.settings.now);
    this.say('The room kept its own numbers. Only the player who made it can change them.');
  };
}
