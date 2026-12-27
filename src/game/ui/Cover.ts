/**
 * THE FIRST THING ON THE SCREEN, what is seen while a world is loaded, and what lies over the game while the phone is held upright.
 *
 * It is written into `index.html` with all of its looks, so it is there before any of the game has arrived. This only says what is on it and when it goes. As in
 * Galaxy Defenders the game loads whichever way the phone is held, and when all of it is there it asks for the phone to be turned. The picture is the main
 * menu's: whole where the phone lies on its side, its left part where it is held upright (Joshua, 2026-12-27).
 *
 * WHEN IT GOES is up to here and never to the turn alone: the page has to have its new size first (`settled`), or she would see the game drawn for the old one.
 */
import { numbersOf } from '../app/pace';
import { settled } from '../app/turning';

/** Milliseconds it takes to fade: as long as in `index.html`. */
const FADES = 350;

export interface Upright {
  readonly matches: boolean;
  addEventListener(type: 'change', cb: () => void): void;
}

export class Cover {
  /** It stays, on its side too: the game isn't there yet, or is about to be loaded anew. */
  private held = true;
  /** Goes up with every turn, so that what was begun for the last one is dropped. */
  private turn = 0;

  constructor(
    private readonly element: HTMLElement | null = document.getElementById('cover'),
    private readonly upright: Upright = window.matchMedia('(orientation: portrait) and (pointer: coarse)'),
    private readonly steady: () => Promise<void> = settled,
  ) {
    upright.addEventListener('change', () => {
      this.turn += 1;
      if (upright.matches) {
        if (!this.held) this.loaded();
        this.up();
      } else if (!this.held) void this.away();
    });
  }

  /** Something is being loaded: how much of it is there, 0..1, or null where nobody knows, and the two lines under the bar. */
  say(share: number | null, words: string, numbers: readonly [string, string] = share === null ? ['', ''] : numbersOf(share, null, null)): void {
    this.element?.classList.add('is-loading');
    const bar = this.element?.querySelector<HTMLElement>('.c-bar') ?? null;
    if (bar !== null) {
      bar.classList.toggle('is-unknown', share === null);
      bar.style.width = share === null ? '' : `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%`;
    }
    for (const [name, says] of [['words', words], ['numbers', numbers[0]], ['come', numbers[1]]]) {
      const line = this.element?.querySelector(`.c-${name}`) ?? null;
      if (line !== null && line.textContent !== says) line.textContent = says;
    }
  }

  /** It is all there. Held upright it asks to be turned now. */
  loaded(): void {
    this.element?.classList.remove('is-loading');
  }

  /** The game may be seen. Resolves when it is, or at once while the phone is upright: then it goes when it is turned. */
  async open(): Promise<void> {
    this.held = false;
    if (this.upright.matches) this.loaded();
    // The bar goes with everything else, and not before it.
    else await this.away();
  }

  /** Over everything, until `open`. */
  close(): void {
    this.held = true;
    this.turn += 1;
    this.up();
  }

  /** Over everything until the page is loaded anew. */
  raise(words: string): void {
    this.close();
    this.say(null, words);
  }

  private up(): void {
    this.element?.classList.add('is-up');
    this.element?.classList.remove('is-leaving');
  }

  private async away(): Promise<void> {
    const { element, turn } = this;
    await this.steady();
    if (element === null || this.held || turn !== this.turn || this.upright.matches) return;
    // From now on, held upright, it says to go on with the game and not to begin it.
    element.classList.add('is-leaving', 'is-begun');
    await new Promise((done) => setTimeout(done, FADES));
    if (this.turn === turn) element.classList.remove('is-up', 'is-leaving', 'is-loading');
  }
}
