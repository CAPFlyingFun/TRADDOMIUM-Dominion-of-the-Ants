/**
 * THE WAY IN: your name, your ant, and either your own world or a room.
 * Plain DOM. It hands back what was chosen and starts nothing itself.
 */
import { ANT_KINDS, ANT_KIND_IDS, isAntKindId, type AntKindId } from '../ants/kinds';
import type { Quality } from '../world/Island';

export interface Choice {
  readonly mode: 'solo' | 'room';
  readonly room: string;
  readonly name: string;
  readonly kind: AntKindId;
  readonly quality: Quality;
}

export interface MenuOptions {
  readonly version: string;
  /** False until the game's server exists: the room button then says so. */
  readonly online: boolean;
  readonly onChoose: (choice: Choice) => void;
}

const KEY = 'dominion.menu';

interface Remembered {
  name: string;
  kind: AntKindId;
  quality: Quality;
  room: string;
}

function remembered(): Remembered {
  const out: Remembered = { name: 'Ant', kind: 'worker', quality: 'medium', room: '' };
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Remembered>;
    if (typeof raw.name === 'string' && raw.name.trim() !== '') out.name = raw.name.slice(0, 24);
    if (isAntKindId(raw.kind)) out.kind = raw.kind;
    if (raw.quality === 'low' || raw.quality === 'medium' || raw.quality === 'high') out.quality = raw.quality;
    if (typeof raw.room === 'string') out.room = raw.room.slice(0, 24);
  } catch {
    // Storage can be off or full. The menu still works; it just forgets.
  }
  return out;
}

export class Menu {
  readonly element = document.createElement('div');
  private readonly saved = remembered();

  constructor(private readonly options: MenuOptions) {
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
          <select class="menu-quality"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select>
        </label>
      </div>
      <div class="menu-row menu-go">
        <button class="menu-solo">Play solo</button>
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
    q<HTMLSelectElement>('.menu-quality').value = this.saved.quality;
    q('.menu-version').textContent = options.version;
    q<HTMLButtonElement>('.menu-solo').onclick = () => this.go('solo');
    const join = q<HTMLButtonElement>('.menu-join');
    join.disabled = !options.online;
    q<HTMLInputElement>('.menu-code').disabled = !options.online;
    join.onclick = () => this.go('room');
    if (!options.online) this.say('Online rooms need the game’s server, which isn’t set up yet.');
    this.pick(this.saved.kind);
    this.mindKeyboard();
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
    this.saved.quality = q<HTMLSelectElement>('.menu-quality').value as Quality;
    this.saved.room = q<HTMLInputElement>('.menu-code').value.trim().toLowerCase();
    if (mode === 'room' && !/^[a-z0-9][a-z0-9-]{1,22}[a-z0-9]$/.test(this.saved.room)) {
      this.say('A room code is 3 to 24 letters, numbers or dashes, like red-ant-7.');
      return;
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(this.saved));
    } catch {
      // See `remembered`.
    }
    this.options.onChoose({ mode, room: this.saved.room, name: this.saved.name, kind: this.saved.kind, quality: this.saved.quality });
  }

  dispose(): void {
    this.element.remove();
  }
}
