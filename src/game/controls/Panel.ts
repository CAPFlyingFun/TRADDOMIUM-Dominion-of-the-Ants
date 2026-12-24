/**
 * THE MENU PANEL while playing: resume, settings, leave. She stands still while
 * it is up; the world carries on.
 *
 * TWO PAGES OF SETTINGS. "You" is what this player set for herself (`mine.ts`):
 * it is kept on her phone and changes nobody else's game. "This world" is every
 * number in `settings.ts`: alone she may change them all, and in a room only the
 * player who made it can. Those the game doesn't read yet are shown with their
 * number and nothing to move.
 */
import { terminalSpeed } from '../ants/aero';
import { TEXTURE_CHOICES, type TextureChoice } from '../ground/materials';
import { SHARPNESS_CHOICES, type Sharpness } from '../scene/sharpness';
import { MY_DEFAULTS, MY_DIALS, type Dial, type DialId, type MineBox, type MySettings } from '../mine';
import { SETTING_SPECS, SHARPNESS_AUTO, type SettingGroup, type SettingsBox, type SettingSpec, type WorldSettings } from '../settings';

/** How the island's pictures are getting on (`ground/Pictures.ts`). */
export interface PicturesNow {
  readonly words: string;
  /** For the test info. */
  readonly brief: string;
  onChange(cb: () => void): () => void;
}

export interface PanelOptions {
  readonly settings: SettingsBox;
  readonly mine: MineBox;
  readonly pictures?: PicturesNow;
  readonly changeSetting: (id: string, value: number) => void;
  readonly onLeave: () => void;
  readonly onOpen: (open: boolean) => void;
  /** The player wants to move the controls about. */
  readonly onArrange: () => void;
  /** Start the stress test (`dev/`). Left out where there can't be one. */
  readonly onStress?: () => void;
  /** Record the game for a minute while it is played on (`dev/`). */
  readonly onRecord?: () => void;
  readonly version: string;
}

const TEST_KEY = 'dominion.testInfo';
/** Milliseconds between two changes sent while a slider is dragged, and how long the room has to agree. */
const SEND_EVERY = 90;
const ANSWER_WITHIN = 1500;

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
  return spec.unit === '' ? number : /^[×%]/.test(spec.unit) ? `${number}${spec.unit}` : `${number} ${spec.unit}`;
}

function readTestInfo(): boolean {
  try {
    return localStorage.getItem(TEST_KEY) === '1';
  } catch {
    return false;
  }
}

/** One number that can be moved. */
class Row<D extends Dial> {
  readonly element = document.createElement('div');
  private readonly slider: HTMLInputElement;
  private readonly value: HTMLElement;
  private shown = NaN;

  constructor(readonly spec: D, onChange: (value: number) => void) {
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

/** One thing that is on or off. */
class Switch {
  readonly element = document.createElement('div');
  private readonly button: HTMLButtonElement;

  constructor(label: string, onChange: (on: boolean) => void) {
    this.element.className = 'panel-line panel-choice';
    this.element.innerHTML = '<span></span><button type="button" class="panel-switch" role="switch"><i></i></button>';
    (this.element.querySelector('span') as HTMLElement).textContent = label;
    this.button = this.element.querySelector('button') as HTMLButtonElement;
    this.button.setAttribute('aria-label', label);
    this.button.addEventListener('click', () => onChange(this.button.getAttribute('aria-checked') !== 'true'));
  }

  show(on: boolean): void {
    this.button.setAttribute('aria-checked', String(on));
  }
}

/** One out of a few. */
class Choices<T extends string> {
  readonly element = document.createElement('div');

  constructor(label: string, choices: readonly { readonly id: T; readonly label: string }[], onPick: (id: T) => void) {
    this.element.className = 'panel-choices';
    this.element.setAttribute('role', 'radiogroup');
    this.element.setAttribute('aria-label', label);
    for (const c of choices) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.choice = c.id;
      b.setAttribute('role', 'radio');
      b.textContent = c.label;
      b.addEventListener('click', () => onPick(c.id));
      this.element.append(b);
    }
  }

  show(id: T): void {
    for (const b of this.element.querySelectorAll<HTMLElement>('button')) b.setAttribute('aria-checked', String(b.dataset.choice === id));
  }
}

const GROUPS: readonly (readonly [SettingGroup, string])[] = [['speed', 'Speeds'], ['hop', 'Hopping'], ['fall', 'Falling'], ['world', 'The world']];

type Page = 'mine' | 'world';

export class Panel {
  readonly element = document.createElement('div');
  testInfo = readTestInfo();
  private readonly rows: Row<SettingSpec>[] = [];
  private readonly myRows: Row<(typeof MY_DIALS)[number]>[] = [];
  private readonly offMine: () => void;
  private page: Page = 'mine';
  private readonly falls = document.createElement('div');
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
          <div class="panel-tabs" role="tablist">
            <button type="button" role="tab" data-page="mine">You</button>
            <button type="button" role="tab" data-page="world">This world</button>
          </div>
          <div class="panel-scroll">
            <div class="panel-mine"></div>
            <div class="panel-world">
              <p class="panel-note" role="status"></p>
              <p class="panel-say">The same for everyone in it. In an online room, only the player who made it can change these.</p>
              <div class="panel-live"></div>
              <h3>Not in the game yet</h3>
              <div class="panel-later"></div>
            </div>
          </div>
        </section>
      </div>`;
    const find = (name: string): HTMLElement => element.querySelector(`.panel-${name}`) as HTMLElement;
    this.note = find('note');
    find('version').textContent = options.version;
    this.offMine = this.buildMine(find('mine'));
    const live = find('live');
    const later = find('later');
    for (const [group, title] of GROUPS) {
      const specs = SETTING_SPECS.filter((s) => s.live && s.group === group);
      const head = document.createElement('h3');
      head.textContent = title;
      live.append(head);
      if (group === 'fall') {
        this.falls.className = 'panel-say';
        live.append(this.falls);
      }
      if (group === 'speed') {
        const say = document.createElement('p');
        say.className = 'panel-say';
        say.textContent = 'The soldier and the flyer are slower than the worker at every speed, by as much as they are at Rush.';
        live.append(say);
      }
      for (const spec of specs) {
        const row = new Row(spec, (value) => this.change(spec.id, value));
        this.rows.push(row);
        live.append(row.element);
      }
    }
    for (const spec of SETTING_SPECS) {
      if (!spec.live) {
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
    for (const tab of element.querySelectorAll<HTMLElement>('[data-page]')) tab.addEventListener('click', () => this.show(tab.dataset.page as Page));
    // It puts back the page that is open, not the other one.
    find('reset').addEventListener('click', () => {
      if (this.page === 'mine') {
        // The speed is picked on the stick, not here.
        options.mine.change({ ...MY_DEFAULTS, pace: options.mine.now.pace });
        return;
      }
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

  /** The page that is hers alone. Hands back what stops it listening. */
  private buildMine(into: HTMLElement): () => void {
    const { mine } = this.options;
    const head = (title: string): void => {
      const h = document.createElement('h3');
      h.textContent = title;
      into.append(h);
    };
    head('Controls');
    const arrange = document.createElement('button');
    arrange.type = 'button';
    arrange.className = 'panel-big panel-arrange';
    arrange.textContent = 'Edit controls';
    arrange.addEventListener('click', () => this.options.onArrange());
    into.append(arrange);
    const lock = new Switch('Movement lock', (on) => mine.change({ lock: on }));
    into.append(lock.element);
    const slider = (d: (typeof MY_DIALS)[number]): HTMLElement => {
      const row = new Row(d, (value) => mine.change({ [d.id]: value }));
      this.myRows.push(row);
      into.append(row.element);
      return row.element;
    };
    const dialOf = (id: DialId): (typeof MY_DIALS)[number] => MY_DIALS.find((d) => d.id === id) as (typeof MY_DIALS)[number];
    head('Camera');
    slider(dialOf('fov'));
    const wide = document.createElement('p');
    wide.className = 'panel-say';
    wide.textContent = 'How much you see at once. Lower is closer in, higher is wider. Only what is in view is drawn, so a wider view is slower.';
    into.append(wide);
    head('Sharpness');
    const sharp = new Choices<Sharpness>('Sharpness', SHARPNESS_CHOICES, (id) => mine.change({ sharpness: id }));
    const dots = document.createElement('p');
    dots.className = 'panel-say';
    dots.textContent = `Auto gets a little softer or sharper, ${SHARPNESS_AUTO.step} at a time from ${SHARPNESS_AUTO.least}x to ${SHARPNESS_AUTO.most}x, to hold the frame rate you choose. The others stay as they are: more is sharper and slower.`;
    into.append(sharp.element, dots);
    const hold = slider(dialOf('holdFps'));
    head('Textures');
    const { pictures } = this.options;
    const textures = new Choices<TextureChoice>('Textures', TEXTURE_CHOICES, (id) => mine.change({ textures: id }));
    const how = document.createElement('p');
    how.className = 'panel-say panel-pictures';
    how.setAttribute('role', 'status');
    const depth = new Switch('Depth maps', (on) => mine.change({ depth: on }));
    into.append(textures.element, how, depth.element);
    const say = (): void => {
      how.textContent = pictures?.words ?? '';
    };
    say();
    const offPictures = pictures?.onChange(say);
    head('Motion blur');
    const blur = new Switch('Motion blur', (on) => mine.change({ blur: on }));
    into.append(blur.element);
    for (const id of ['blurFrom', 'blurFull', 'blurStrength'] as const) slider(dialOf(id));
    const { onStress, onRecord } = this.options;
    if (onStress !== undefined || onRecord !== undefined) head('DEV');
    /** Something to try out, and what it does. The panel makes way for it. */
    const run = (name: string, label: string, words: string, go: (() => void) | undefined): void => {
      if (go === undefined) return;
      const what = document.createElement('p'), button = document.createElement('button');
      what.className = 'panel-say';
      what.textContent = words;
      button.type = 'button';
      button.className = `panel-big ${name}`;
      button.textContent = label;
      button.addEventListener('click', () => {
        this.close();
        go();
      });
      into.append(what, button);
    };
    run('panel-record', 'Record 60 seconds', 'Writes down once a second how fast the game is, where you are, where you look and what is drawn, while you play on. Then you can save it as a file and send it.', onRecord);
    run('panel-stress', 'Stress test', 'Fills the ground around you with insects until the game gives in, then says how many it could hold. It takes a few minutes, and you stand still for it.', onStress);
    const show = (s: MySettings): void => {
      for (const row of this.myRows) row.show(s[row.spec.id]);
      lock.show(s.lock);
      blur.show(s.blur);
      textures.show(s.textures);
      depth.show(s.depth);
      sharp.show(s.sharpness);
      hold.hidden = s.sharpness !== 'auto';
    };
    show(mine.now);
    const offMine = mine.onChange(show);
    return () => {
      offMine();
      offPictures?.();
    };
  }

  private show(page: Page): void {
    this.page = page;
    (this.element.querySelector('.panel-mine') as HTMLElement).hidden = page !== 'mine';
    (this.element.querySelector('.panel-world') as HTMLElement).hidden = page !== 'world';
    for (const tab of this.element.querySelectorAll<HTMLElement>('[data-page]')) tab.setAttribute('aria-selected', String(tab.dataset.page === page));
    (this.element.querySelector('.panel-scroll') as HTMLElement).scrollTop = 0;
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
    this.offMine();
    window.clearTimeout(this.sendTimer);
    window.clearTimeout(this.answerTimer);
    this.element.remove();
  }

  private turnTo(page: 'home' | 'set'): void {
    (this.element.querySelector('.panel-home') as HTMLElement).hidden = page !== 'home';
    (this.element.querySelector('.panel-set') as HTMLElement).hidden = page !== 'set';
    if (page === 'set') {
      this.say('');
      this.show(this.page);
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
    // Nobody sets how fast an ant falls. This is what the numbers below come to.
    const falls = (['worker', 'soldier', 'flyer'] as const).map((kind) => `${kind} ${terminalSpeed(kind, now).toFixed(1)}`);
    this.falls.textContent = `Falling flat out, m/s: ${falls.join(', ')}. It follows from the weight, drag and air below.`;
  }

  private readonly giveUp = (): void => {
    if (this.asked.size === 0) return;
    this.asked.clear();
    this.sync(this.options.settings.now);
    this.say('The room kept its own numbers. Only the player who made it can change them.');
  };
}
