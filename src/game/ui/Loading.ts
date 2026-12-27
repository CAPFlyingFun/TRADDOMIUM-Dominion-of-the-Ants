import { numbersOf, Pace, readTrace } from '../app/pace';
import { phoneShelf, type Shelf } from '../app/shelf';
import { Traffic } from '../app/traffic';
import type { Cover } from './Cover';

/** Milliseconds it takes to fade: as long as in `style.css`. */
const FADES = 450;
/** How the last one went is kept under this name, on the phone. And the numbers are written so often, ms. */
const KEPT_AS = 'loading', TELLS = 250;

/**
 * The bar between the menu and the island, how far it is, how long it will still take, what comes in, and which version this is. Real progress, never a timer
 * (`app/pace.ts`). Held upright the cover shows the same.
 */
export class Loading {
  readonly element = document.createElement('div');
  private readonly bar: HTMLElement;
  private readonly lines: Readonly<Record<'words' | 'numbers' | 'come', HTMLElement>>;
  private readonly pace: Pace;
  private readonly traffic = new Traffic();
  private readonly every: number;
  private says = '';
  /** Bytes there are of a file that isn't all there. */
  private coming = 0;
  /** It was put away in between: that says nothing about how long it takes. */
  private broken = false;

  constructor(version: string, private readonly cover: Pick<Cover, 'say' | 'loaded'> | null = null, private readonly shelf: Shelf = phoneShelf) {
    this.element.className = 'loading';
    this.element.innerHTML = '<div class="loading-words" role="status"></div><div class="loading-track"><div class="loading-bar"></div></div><div class="loading-numbers"></div><div class="loading-come"></div><div class="loading-version"></div>';
    const find = (name: string): HTMLElement => this.element.querySelector(`.loading-${name}`) as HTMLElement;
    find('version').textContent = version;
    this.lines = { words: find('words'), numbers: find('numbers'), come: find('come') };
    this.bar = find('bar');
    this.pace = new Pace(readTrace(shelf.read(KEPT_AS)));
    this.every = window.setInterval(() => this.write(), TELLS);
    document.addEventListener('visibilitychange', this.away);
    this.show(0, 'Getting ready');
  }

  private readonly away = (): void => {
    this.broken = true;
  };

  show(fraction: number, words: string, coming = 0): void {
    this.pace.tell(fraction);
    this.says = words;
    this.coming = coming;
    this.write();
  }

  private write(): void {
    const { pace: { share, left }, says, lines } = this, numbers = numbersOf(share, left, this.traffic.come(this.coming));
    this.bar.style.width = `${Math.round(share * 1000) / 10}%`;
    for (const [line, now] of [[lines.words, says], [lines.numbers, numbers[0]], [lines.come, numbers[1]]] as const) if (line.textContent !== now) line.textContent = now;
    this.cover?.say(share, says, numbers);
  }

  /** The world is there: it fades into it. */
  leave(): void {
    this.show(1, this.says);
    const { trace } = this.pace;
    if (trace !== null && !this.broken) this.shelf.write(KEPT_AS, trace);
    this.rest();
    this.element.classList.add('is-leaving');
    setTimeout(() => this.dispose(), FADES);
  }

  private rest(): void {
    window.clearInterval(this.every);
    document.removeEventListener('visibilitychange', this.away);
    this.traffic.stop();
    this.cover?.loaded();
  }

  dispose(): void {
    this.rest();
    this.element.remove();
  }
}
