/** SETTINGS → COPY AND SHARE: her own settings out of the game and back in, as text or as a file. Loading replaces what she has at once, so there is an Undo. */
import type { MineBox, MySettings } from '../mine';
import { LONGEST, parseSettings, SETTINGS_FILE, settingsText } from '../settingsFile';
import { copyText, saveFile } from '../ui/handOver';
import { heading, saying } from './widgets';

export class SharePage {
  private readonly said: HTMLElement;
  private readonly undo: HTMLButtonElement;
  private readonly paste: HTMLElement;
  private readonly pasted: HTMLTextAreaElement;
  private before: MySettings | null = null;
  private leaving = 0;

  /** `typing`: whether the keyboard is up, so that whoever holds this page can make room. */
  constructor(into: HTMLElement, private readonly mine: MineBox, private readonly version: string, typing: (on: boolean) => void) {
    into.append(saying('Your own settings: graphics, water, camera and controls. The world’s numbers and your button layout aren’t in it. Button layouts are shared from Edit controls.'));
    const box = document.createElement('div');
    box.className = 'share';
    box.innerHTML = `
      <div class="share-paste" hidden><textarea placeholder="Press and hold here, then Paste" aria-label="Settings as text" autocapitalize="none" autocomplete="off" spellcheck="false"></textarea><button type="button" class="share-take">Load this</button></div>
      <div class="share-out"><button type="button" class="share-copy">Copy</button><button type="button" class="share-file">Save as file</button></div>
      <div class="share-in"><button type="button" class="share-clip">Paste</button><label class="share-open">Open file<input type="file" accept=".json,.txt,application/json,text/plain"></label></div>
      <div class="share-foot"><p role="status"></p><button type="button" class="share-undo" hidden>Undo</button></div>`;
    const find = <E extends HTMLElement>(what: string): E => box.querySelector(what) as E;
    find('.share-out').before(heading('Share yours'));
    find('.share-in').before(heading('Load some'));
    this.said = find('.share-foot p');
    this.undo = find('.share-undo');
    this.paste = find('.share-paste');
    this.pasted = find('textarea');
    into.append(box);
    find('.share-copy').addEventListener('click', () => void this.copy());
    find('.share-file').addEventListener('click', () => void this.toFile());
    find('.share-clip').addEventListener('click', () => void this.fromClipboard());
    find('.share-take').addEventListener('click', () => this.take(this.pasted.value));
    const file = find<HTMLInputElement>('.share-open input');
    file.addEventListener('change', () => void this.fromFile(file));
    this.undo.addEventListener('click', () => {
      if (this.before === null) return;
      mine.change({ ...this.before, pace: mine.now.pace });
      this.before = null;
      this.say('They’re back the way they were');
    });
    this.pasted.addEventListener('focus', () => {
      window.clearTimeout(this.leaving);
      typing(true);
    });
    this.pasted.addEventListener('blur', () => {
      window.clearTimeout(this.leaving);
      // Not at once: the tap that ended it may be on a button, which mustn't move from under it.
      this.leaving = window.setTimeout(() => typing(false), 250);
    });
  }

  opened(): void {
    this.paste.hidden = true;
    this.pasted.value = '';
    this.say('');
  }

  dispose(): void {
    window.clearTimeout(this.leaving);
  }

  private say(words: string): void {
    this.said.textContent = words;
    this.undo.hidden = this.before === null;
  }

  private async copy(): Promise<void> {
    const text = settingsText(this.mine.now, this.version);
    if (await copyText(text)) {
      this.say('Copied. Paste it anywhere.');
      return;
    }
    this.paste.hidden = false;
    this.pasted.value = text;
    this.say('Copying didn’t work. Select the text here instead.');
  }

  private async toFile(): Promise<void> {
    const how = await saveFile(SETTINGS_FILE, settingsText(this.mine.now, this.version), 'application/json');
    if (how !== 'closed') this.say(how === 'sent' ? 'Saved or sent' : `Saved as ${SETTINGS_FILE}`);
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
    this.take(text, 'What you copied isn’t a settings file');
  }

  private async fromFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    if (file === undefined) return;
    try {
      this.take(file.size > LONGEST ? '' : await file.text(), 'That file isn’t a settings file');
    } catch {
      this.say('That file couldn’t be read');
    }
    // Or the same file could not be picked twice.
    input.value = '';
  }

  private take(text: string, otherwise = 'That isn’t a settings file'): void {
    this.pasted.blur();
    const next = parseSettings(text, this.mine.now);
    if (next === null) {
      this.say(otherwise);
      return;
    }
    this.paste.hidden = true;
    this.before = this.mine.now;
    this.mine.change(next);
    this.say('Loaded');
  }
}
