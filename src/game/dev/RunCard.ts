/**
 * WHAT A TEST OR A RECORDING SHOWS: one line with a Stop button while it runs,
 * and what came of it, with ways to take it along, when it is over.
 */
import { copyText, saveFile } from '../ui/handOver';

export interface RunCardOptions {
  readonly label: string;
  readonly again: string;
  /** Left out: Done. */
  readonly done?: string;
  readonly onStop: () => void;
  readonly onAgain: () => void;
  readonly onDone: () => void;
}

export interface RunFile {
  readonly name: string;
  readonly text: string;
  readonly type: string;
}

export class RunCard {
  readonly element = document.createElement('div');
  private readonly live: HTMLElement;
  private readonly words: HTMLElement;
  private readonly stop: HTMLButtonElement;
  private readonly over: HTMLElement;
  private readonly note: HTMLElement;
  private readonly text: HTMLElement;
  private readonly said: HTMLElement;
  private file: RunFile = { name: '', text: '', type: 'text/plain' };

  constructor(options: RunCardOptions) {
    const { element } = this;
    element.className = 'stress';
    element.innerHTML = `
      <div class="stress-live"><span></span><button type="button">Stop</button></div>
      <div class="panel" hidden>
        <div class="panel-card" role="dialog" aria-modal="true">
          <section class="stress-over">
            <h2></h2>
            <p class="stress-note" hidden></p>
            <pre tabindex="0"></pre>
            <p class="stress-said" role="status"></p>
            <div class="stress-row">
              <button type="button" class="panel-big stress-copy">Copy</button>
              <button type="button" class="panel-big stress-save">Save</button>
              <button type="button" class="panel-big stress-again"></button>
              <button type="button" class="panel-big stress-done">Done</button>
            </div>
          </section>
        </div>
      </div>`;
    const find = (name: string): HTMLElement => element.querySelector(name) as HTMLElement;
    this.live = find('.stress-live');
    this.words = find('.stress-live span');
    this.stop = find('.stress-live button') as HTMLButtonElement;
    this.over = find('.panel');
    this.note = find('.stress-note');
    this.text = find('pre');
    this.said = find('.stress-said');
    find('.panel-card').setAttribute('aria-label', options.label);
    find('.stress-again').textContent = options.again;
    if (options.done !== undefined) find('.stress-done').textContent = options.done;
    this.stop.addEventListener('click', options.onStop);
    find('.stress-copy').addEventListener('click', () => void this.copy());
    find('.stress-save').addEventListener('click', () => void this.save());
    find('.stress-again').addEventListener('click', options.onAgain);
    find('.stress-done').addEventListener('click', options.onDone);
  }

  /** While it runs. */
  say(words: string, canStop = true): void {
    this.over.hidden = true;
    this.live.hidden = false;
    if (this.words.textContent !== words) this.words.textContent = words;
    this.stop.hidden = !canStop;
  }

  /** It is over. `text` is to be read here; `file` is what is copied and saved. `note`: what it means, in a sentence or two. */
  show(headline: string, text: string, file: RunFile, note = ''): void {
    this.file = file;
    this.live.hidden = true;
    this.over.hidden = false;
    (this.over.querySelector('h2') as HTMLElement).textContent = headline;
    this.note.textContent = note;
    this.note.hidden = note === '';
    this.text.textContent = text;
    this.text.scrollTop = 0;
    this.said.textContent = '';
  }

  private async copy(): Promise<void> {
    this.said.textContent = (await copyText(this.file.text)) ? 'Copied' : 'Copying didn’t work. Try Save.';
  }

  private async save(): Promise<void> {
    const { name, text, type } = this.file, how = await saveFile(name, text, type);
    if (how !== 'closed') this.said.textContent = how === 'sent' ? 'Saved or sent' : `Saved as ${name}`;
  }

  dispose(): void {
    this.element.remove();
  }
}

/** Such as `dominion-stress-v3.0.27-20261224-0250`. */
export function runName(what: string, version: string): string {
  return `dominion-${what}-${version.split(' ')[0]}-${new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')}`;
}
