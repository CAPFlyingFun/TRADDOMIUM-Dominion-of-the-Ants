/**
 * THE WAY IN: your name, your ant, and either your own world or a room. Whoever begins in a world is asked where (`HatchPage.ts`).
 * Plain DOM. It hands back what was chosen and starts nothing itself.
 */
import { ANT_KINDS, ANT_KIND_IDS, isAntKindId, type AntKindId } from '../ants/kinds';
import { LEVELS, presetOf, PRESETS, type Level } from '../graphics';
import { MineBox } from '../mine';
import { FIRST_HOME } from '../nest/catalog';
import { HatchPage, type HatchOptions } from './HatchPage';

export interface Choice {
  readonly mode: 'solo' | 'room';
  readonly room: string;
  readonly name: string;
  readonly kind: AntKindId;
  /** The nest she would like to begin in, by name. One who goes on with a life there keeps her own. */
  readonly nest: string;
}

export interface MenuOptions {
  readonly version: string;
  /** False until the game's server exists: the room button then says so. */
  readonly online: boolean;
  readonly onChoose: (choice: Choice) => void;
  /** There is a world of her own to go back to, and this lets go of it for good. */
  readonly begun?: boolean;
  readonly onForget?: () => void;
  /** How many players are in each region, by id, where that is known. */
  readonly players?: HatchOptions['players'];
}

const KEY = 'dominion.menu';

interface Remembered {
  name: string;
  kind: AntKindId;
  room: string;
  nest: string;
  /** The rooms she has a life in, the latest first. */
  rooms: readonly string[];
}

/** The most rooms that are remembered. */
const MOST_ROOMS = 30;

function remembered(): Remembered {
  const out: Remembered = { name: 'Ant', kind: 'worker', room: '', nest: FIRST_HOME, rooms: [] };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Remembered>;
    if (typeof raw.name === 'string' && raw.name.trim() !== '') out.name = raw.name.slice(0, 24);
    if (isAntKindId(raw.kind)) out.kind = raw.kind;
    if (typeof raw.room === 'string') out.room = raw.room.slice(0, 24);
    if (typeof raw.nest === 'string') out.nest = raw.nest.slice(0, 24);
    // Up to v3.0.45 only the last one was written down.
    out.rooms = Array.isArray(raw.rooms) ? raw.rooms.filter((r): r is string => typeof r === 'string').slice(0, MOST_ROOMS) : out.room === '' ? [] : [out.room];
  } catch {
    // Storage can be off or full. The menu still works; it just forgets.
  }
  return out;
}

function remember(what: Remembered): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(what));
  } catch {
    // See `remembered`.
  }
}

/** She has been let into this room, and has a life there from now on. */
export function rememberRoom(room: string): void {
  const now = remembered();
  remember({ ...now, rooms: [room, ...now.rooms.filter((r) => r !== room)].slice(0, MOST_ROOMS) });
}

export class Menu {
  readonly element = document.createElement('div');
  /** Before what is remembered: it takes the old graphics choice out of there. */
  private readonly mine = new MineBox();
  private readonly saved = remembered();
  private begun: boolean;
  private hatch: HatchPage | null = null;

  constructor(private readonly options: MenuOptions) {
    this.begun = options.begun === true;
    this.element.className = 'menu';
    this.element.innerHTML = `
      <div class="menu-head">
        <div class="menu-over">TRADDOMIUM</div>
        <h1>Dominion of the Ants</h1>
      </div>
      <div class="menu-ants" role="radiogroup" aria-label="Your ant"></div>
      <div class="menu-row">
        <label>Name <input class="menu-name" maxlength="24" autocomplete="off" spellcheck="false" enterkeyhint="done"></label>
        <button type="button" class="menu-done">Done</button>
        <label>Graphics
          <select class="menu-quality">${LEVELS.map((l) => `<option value="${l.id}">${l.label}</option>`).join('')}</select>
        </label>
      </div>
      <div class="menu-row menu-go">
        <button class="menu-solo"></button>
        <button type="button" class="menu-anew">Start over</button>
        <span class="menu-room"><input class="menu-code" maxlength="24" placeholder="room code" autocapitalize="none" autocomplete="off" spellcheck="false" enterkeyhint="done"><button class="menu-join">Join room</button></span>
      </div>
      <p class="menu-note" role="status"></p>
      <div class="menu-version"></div>`;
    const q = <T extends HTMLElement>(s: string): T => this.element.querySelector(s) as T;
    const ants = q('.menu-ants');
    for (const id of ANT_KIND_IDS) {
      const b = document.createElement('button');
      b.className = 'menu-ant';
      b.dataset.kind = id;
      b.setAttribute('role', 'radio');
      b.innerHTML = `<strong>${ANT_KINDS[id].name}</strong><span>${ANT_KINDS[id].blurb}</span>`;
      b.onclick = () => this.pick(id);
      ants.append(b);
    }
    q<HTMLInputElement>('.menu-name').value = this.saved.name;
    q<HTMLInputElement>('.menu-code').value = this.saved.room;
    // The presets of the settings screen. What she set for herself there is none of them, and stays as long as it is not touched here.
    const preset = q<HTMLSelectElement>('.menu-quality'), now = presetOf(this.mine.now);
    if (now === 'custom') preset.add(new Option('Custom', 'custom'));
    preset.value = now;
    q('.menu-version').textContent = options.version;
    q<HTMLButtonElement>('.menu-solo').onclick = () => this.go('solo');
    this.offerAnew(q('.menu-solo'), q('.menu-anew'));
    const join = q<HTMLButtonElement>('.menu-join');
    join.disabled = !options.online;
    q<HTMLInputElement>('.menu-code').disabled = !options.online;
    join.onclick = () => this.go('room');
    if (!options.online) this.say('Online rooms need the game’s server, which isn’t set up yet.');
    this.pick(this.saved.kind);
    this.mindKeyboard();
  }

  /** She goes on where she left off, or lets go of that world. Letting go takes two taps, for there is no getting it back. */
  private offerAnew(solo: HTMLButtonElement, anew: HTMLButtonElement): void {
    const show = (begun: boolean): void => {
      this.begun = begun;
      solo.textContent = begun ? 'Continue' : 'Play solo';
      anew.hidden = !begun;
    };
    let sure = 0;
    const calm = (): void => {
      window.clearTimeout(sure);
      sure = 0;
      anew.textContent = 'Start over';
    };
    anew.onclick = () => {
      if (sure === 0) {
        anew.textContent = 'Tap again to erase this world';
        sure = window.setTimeout(calm, 4000);
        return;
      }
      calm();
      this.options.onForget?.();
      show(false);
    };
    show(this.begun);
  }

  /**
   * A phone held sideways has a keyboard over more than half of it: over the very box being typed in, and with nothing on
   * it that puts it away. So while she types only that box is shown, at the top, with a button beside it. Return
   * does the same.
   */
  private mindKeyboard(): void {
    let leaving = 0;
    const typed = (e: Event): HTMLInputElement | null => (e.target instanceof HTMLInputElement ? e.target : null);
    this.element.addEventListener('focusin', (e) => {
      if (typed(e) === null) return;
      window.clearTimeout(leaving);
      this.element.classList.add('is-typing');
      this.element.classList.toggle('is-room', typed(e)?.classList.contains('menu-code') === true);
    });
    this.element.addEventListener('focusout', (e) => {
      if (typed(e) === null) return;
      window.clearTimeout(leaving);
      // Not at once: the tap that ended it may be on a button, which mustn't move from under it.
      leaving = window.setTimeout(() => this.element.classList.remove('is-typing', 'is-room'), 250);
    });
    this.element.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) typed(e)?.blur();
    });
    const close = (): void => (document.activeElement as HTMLElement | null)?.blur();
    (this.element.querySelector('.menu-done') as HTMLElement).onclick = close;
    // A tap beside it, too.
    this.element.addEventListener('pointerdown', (e) => {
      if (this.element.classList.contains('is-typing') && (e.target as Element).closest('input, label, button, select') === null) close();
    });
  }

  say(words: string): void {
    (this.element.querySelector('.menu-note') as HTMLElement).textContent = words;
  }

  private pick(kind: AntKindId): void {
    this.saved.kind = kind;
    for (const b of this.element.querySelectorAll<HTMLElement>('.menu-ant')) b.setAttribute('aria-checked', String(b.dataset.kind === kind));
  }

  private go(mode: 'solo' | 'room'): void {
    const q = <T extends HTMLElement>(s: string): T => this.element.querySelector(s) as T;
    this.saved.name = q<HTMLInputElement>('.menu-name').value.trim() || 'Ant';
    const preset = q<HTMLSelectElement>('.menu-quality').value as Level | 'custom';
    if (preset !== 'custom' && preset !== presetOf(this.mine.now)) this.mine.change(PRESETS[preset]);
    this.saved.room = q<HTMLInputElement>('.menu-code').value.trim().toLowerCase();
    if (mode === 'room' && !/^[a-z0-9][a-z0-9-]{1,22}[a-z0-9]$/.test(this.saved.room)) {
      this.say('A room code is 3 to 24 letters, numbers or dashes, like red-ant-7.');
      return;
    }
    remember(this.saved);
    if (mode === 'solo' ? this.begun : this.saved.rooms.includes(this.saved.room)) this.choose(mode);
    else this.askWhere(mode);
  }

  private choose(mode: 'solo' | 'room'): void {
    const { room, name, kind, nest } = this.saved;
    this.options.onChoose({ mode, room, name, kind, nest });
  }

  /** She begins in that world, so she says where. */
  private askWhere(mode: 'solo' | 'room'): void {
    this.hatch?.dispose();
    this.hatch = new HatchPage({
      last: this.saved.nest, players: this.options.players,
      onChoose: (nest) => {
        this.saved.nest = nest;
        remember(this.saved);
        this.choose(mode);
      },
      onBack: () => {
        this.hatch?.dispose();
        this.hatch = null;
      },
    });
    this.element.append(this.hatch.element);
  }

  dispose(): void {
    this.element.remove();
  }
}
