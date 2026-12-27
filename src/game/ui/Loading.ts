/** Milliseconds it takes to fade: as long as in `style.css`. */
const FADES = 450;

import type { Cover } from './Cover';

/** The bar between the menu and the island. It shows real progress, never a timer, and which version this is. Held upright the cover shows the same. */
export class Loading {
  readonly element = document.createElement('div');
  private readonly bar: HTMLElement;
  private readonly words: HTMLElement;

  constructor(version: string, private readonly cover: Pick<Cover, 'say' | 'loaded'> | null = null) {
    this.element.className = 'loading';
    this.element.innerHTML = '<div class="loading-words" role="status"></div><div class="loading-track"><div class="loading-bar"></div></div><div class="loading-version"></div>';
    (this.element.querySelector('.loading-version') as HTMLElement).textContent = version;
    this.words = this.element.querySelector('.loading-words') as HTMLElement;
    this.bar = this.element.querySelector('.loading-bar') as HTMLElement;
    this.show(0, 'Getting ready');
  }

  show(fraction: number, words: string): void {
    this.bar.style.width = `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%`;
    this.words.textContent = words;
    this.cover?.say(fraction, words);
  }

  /** The world is there: it fades into it. */
  leave(): void {
    this.cover?.loaded();
    this.element.classList.add('is-leaving');
    setTimeout(() => this.dispose(), FADES);
  }

  dispose(): void {
    this.cover?.loaded();
    this.element.remove();
  }
}
