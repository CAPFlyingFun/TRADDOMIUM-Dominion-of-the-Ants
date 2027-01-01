/**
 * HUD DESIGNS: the ones that come with the game, the ones this player saved, and
 * the ways in and out for one of them: copy, paste, save as a file, open a file.
 * Edit controls → Designs.
 *
 * Loading one replaces what is on the screen at once, so there is an Undo. What
 * comes from outside is read by `design.ts`, which lets nothing through but places.
 */
import { cleanName, designText, LONGEST_NAME, LONGEST_TEXT, OLD_READY, parseDesign, readDesign, READY, written, type Design } from './design';
import type { LayoutBox } from './layout';
import { copyText, saveFile } from '../ui/handOver';

/** Since v3.0.111. What was saved before lies under the other name, and stays there for an older version of the game. */
const KEY = 'dominion.hudShelf', BEFORE = 'dominion.hudDesigns';
/** Milliseconds in which a second tap on Delete means it. */
const SURE_FOR = 3000;

/** The designs saved on this phone, the newest first. */
export function savedDesigns(): Design[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(BEFORE) ?? '[]');
    return Array.isArray(raw) ? raw.map(readDesign).filter((d) => d !== null && d.name !== '') as Design[] : [];
  } catch {
    return [];
  }
}

function keep(designs: readonly Design[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(designs.map(written)));
    return true;
  } catch {
    return false;
  }
}

/** What the file is called: `dominion-hud-left-thumb.json`. */
export const fileName = (name: string): string => `dominion-hud-${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'mine'}.json`;

const isReady = (name: string): boolean => [...OLD_READY, ...READY.map((d) => d.name)].some((ready) => ready.toLowerCase() === name.toLowerCase());

export class Shelf {
  readonly element = document.createElement('div');
  private readonly mine: HTMLElement;
  private readonly name: HTMLInputElement;
  private readonly said: HTMLElement;
  private readonly undo: HTMLButtonElement;
  private readonly paste: HTMLElement;
  private readonly pasted: HTMLTextAreaElement;
  private before: Design | null = null;
  private leaving = 0;

  constructor(private readonly layout: LayoutBox, onClose: () => void) {
    const { element } = this;
    element.className = 'shelf';
    element.innerHTML = `
      <div class="shelf-card" role="dialog" aria-modal="true" aria-label="HUD designs">
        <header><h2>HUD designs</h2><button type="button" class="shelf-back">Back</button></header>
        <div class="shelf-list"><h3>Ready-made</h3><div class="shelf-ready"></div><h3>Yours</h3><div class="shelf-mine"></div></div>
        <div class="shelf-side">
          <h3 class="shelf-first">Save what’s on your screen</h3>
          <div class="shelf-pair shelf-name"><input type="text" maxlength="${LONGEST_NAME}" placeholder="Name it" aria-label="Name" autocomplete="off" spellcheck="false" enterkeyhint="done"><button type="button" class="shelf-save">Save</button></div>
          <h3 class="shelf-first">Share it</h3>
          <div class="shelf-pair shelf-share"><button type="button" class="shelf-copy">Copy</button><button type="button" class="shelf-file">Save as file</button></div>
          <h3>Load one</h3>
          <div class="shelf-pair shelf-load"><button type="button" class="shelf-clip">Paste</button><label class="shelf-open">Open file<input type="file" accept=".json,.txt,application/json,text/plain"></label></div>
          <div class="shelf-paste" hidden><textarea placeholder="Press and hold here, then Paste" aria-label="The design as text" autocapitalize="none" autocomplete="off" spellcheck="false"></textarea><button type="button" class="shelf-take">Load this</button></div>
          <div class="shelf-foot"><p role="status"></p><button type="button" class="shelf-undo" hidden>Undo</button></div>
        </div>
      </div>`;
    const find = <E extends HTMLElement>(what: string): E => element.querySelector(what) as E;
    this.mine = find('.shelf-mine');
    this.name = find('.shelf-name input');
    this.said = find('.shelf-foot p');
    this.undo = find('.shelf-undo');
    this.paste = find('.shelf-paste');
    this.pasted = find('textarea');
    this.title();
    for (const design of READY) find('.shelf-ready').append(this.row(design));
    this.list();

    find('.shelf-back').addEventListener('click', onClose);
    find('.shelf-save').addEventListener('click', () => this.save());
    find('.shelf-copy').addEventListener('click', () => void this.copy());
    find('.shelf-file').addEventListener('click', () => void this.toFile());
    find('.shelf-clip').addEventListener('click', () => void this.fromClipboard());
    find('.shelf-take').addEventListener('click', () => this.take(this.pasted.value));
    const file = find<HTMLInputElement>('.shelf-open input');
    file.addEventListener('change', () => void this.fromFile(file));
    this.undo.addEventListener('click', () => {
      if (this.before === null) return;
      layout.use(this.before);
      this.before = null;
      this.title();
      this.say('It’s back the way it was');
    });
    // Beside the card: back to moving things.
    element.addEventListener('click', (e) => {
      if (e.target === element && !element.classList.contains('is-typing')) onClose();
    });
    this.mindKeyboard();
  }

  dispose(): void {
    window.clearTimeout(this.leaving);
    this.element.remove();
  }

  // ---- What there is ------------------------------------------------------

  private row(design: Design, onDelete?: () => void): HTMLElement {
    const row = document.createElement('div');
    row.className = 'shelf-row';
    const name = document.createElement('span');
    name.textContent = design.name;
    row.append(name);
    const button = (words: string, act: (b: HTMLButtonElement) => void): void => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = words;
      b.setAttribute('aria-label', `${words} ${design.name}`);
      b.addEventListener('click', () => act(b));
      row.append(b);
    };
    button('Load', () => this.load(design));
    if (onDelete !== undefined) {
      let sure = 0;
      button('Delete', (b) => {
        if (performance.now() < sure) {
          onDelete();
          return;
        }
        sure = performance.now() + SURE_FOR;
        b.textContent = 'Sure?';
        window.setTimeout(() => {
          b.textContent = 'Delete';
        }, SURE_FOR);
      });
    }
    return row;
  }

  private list(): void {
    const designs = savedDesigns();
    this.mine.replaceChildren(...designs.map((d) => this.row(d, () => {
      keep(savedDesigns().filter((o) => o.name !== d.name));
      this.list();
      this.say(`Deleted ${d.name}`);
    })));
    if (designs.length === 0) this.mine.innerHTML = '<p class="shelf-none">None saved yet</p>';
  }

  /** What it was last saved as. A ready-made one that is changed needs a name of its own. */
  private title(): void {
    const { name } = this.layout.now();
    this.name.value = isReady(name) ? '' : name;
  }

  private say(words: string): void {
    this.said.textContent = words;
    this.undo.hidden = this.before === null;
  }

  // ---- In and out ---------------------------------------------------------

  private save(): void {
    const name = cleanName(this.name.value);
    this.name.blur();
    if (name === '') {
      this.say('Give it a name first');
      return;
    }
    if (isReady(name)) {
      this.say('That name is a ready-made one’s. Pick another.');
      return;
    }
    const design = this.layout.now(name), rest = savedDesigns().filter((d) => d.name.toLowerCase() !== name.toLowerCase());
    if (!keep([design, ...rest])) {
      this.say('This phone wouldn’t keep it. Copy it instead.');
      return;
    }
    this.layout.use(design);
    this.name.value = name;
    this.list();
    this.say(`Saved as ${name}`);
  }

  private async copy(): Promise<void> {
    const text = this.layout.text(this.name.value);
    if (await copyText(text)) {
      this.say('Copied. Paste it anywhere.');
      return;
    }
    this.paste.hidden = false;
    this.pasted.value = text;
    this.say('Copying didn’t work. Select the text here instead.');
  }

  private async toFile(): Promise<void> {
    const file = fileName(cleanName(this.name.value));
    const how = await saveFile(file, this.layout.text(this.name.value), 'application/json');
    if (how !== 'closed') this.say(how === 'sent' ? 'Saved or sent' : `Saved as ${file}`);
  }

  private async fromClipboard(): Promise<void> {
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      this.paste.hidden = false;
      this.pasted.value = '';
      this.say('Paste it into the box, then tap Load this');
      return;
    }
    this.take(text, 'What you copied isn’t a HUD design');
  }

  private async fromFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    if (file === undefined) return;
    try {
      this.take(file.size > LONGEST_TEXT ? '' : await file.text(), 'That file isn’t a HUD design');
    } catch {
      this.say('That file couldn’t be read');
    }
    // Or the same file could not be picked twice.
    input.value = '';
  }

  private take(text: string, otherwise = 'That isn’t a HUD design'): void {
    this.pasted.blur();
    const design = parseDesign(text);
    if (design === null) {
      this.say(otherwise);
      return;
    }
    this.load(design);
  }

  private load(design: Design): void {
    this.paste.hidden = true;
    this.before = this.layout.now();
    const spared = this.spare(this.before);
    this.layout.use(design);
    this.title();
    this.say(`Loaded${design.name === '' ? '' : ` ${design.name}`}${spared === '' ? '' : `. Yours is kept as ${spared}`}`);
  }

  /** What she had made of her screen and never saved is saved before another one takes its place. Returns under which name, or ''. */
  private spare(was: Design): string {
    // Whichever was moved first, it is the same design.
    const plain = (d: Design): string => designText({ ...d, name: '' }).split(/,?\n/).sort().join('\n'), all = savedDesigns(), own = plain(was);
    if ([...READY, ...all].some((d) => plain(d) === own)) return '';
    const names = all.map((d) => d.name.toLowerCase());
    let name = 'My layout';
    for (let i = 2; names.includes(name.toLowerCase()); i += 1) name = `My layout ${i}`;
    if (!keep([{ ...was, name }, ...all])) return '';
    this.list();
    return name;
  }

  /** As in the menu: a phone held sideways has a keyboard over the very box being typed in, so only that box shows. */
  private mindKeyboard(): void {
    const typed = (e: Event): boolean => e.target === this.name || e.target === this.pasted;
    this.element.addEventListener('focusin', (e) => {
      if (!typed(e)) return;
      window.clearTimeout(this.leaving);
      this.element.classList.add('is-typing');
    });
    this.element.addEventListener('focusout', (e) => {
      if (!typed(e)) return;
      window.clearTimeout(this.leaving);
      // Not at once: the tap that ended it may be on a button, which mustn't move from under it.
      this.leaving = window.setTimeout(() => this.element.classList.remove('is-typing'), 250);
    });
    this.name.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) this.save();
    });
    this.element.addEventListener('pointerdown', (e) => {
      if (this.element.classList.contains('is-typing') && e.target === this.element) (document.activeElement as HTMLElement | null)?.blur();
    });
  }
}
