/** The bar between the menu and the island. It shows real progress, never a timer. */
export class Loading {
  readonly element = document.createElement('div');
  private readonly bar: HTMLElement;
  private readonly words: HTMLElement;

  constructor() {
    this.element.className = 'loading';
    this.element.innerHTML = '<div class="loading-words" role="status"></div><div class="loading-track"><div class="loading-bar"></div></div>';
    this.words = this.element.querySelector('.loading-words') as HTMLElement;
    this.bar = this.element.querySelector('.loading-bar') as HTMLElement;
    this.show(0, 'Getting ready');
  }

  show(fraction: number, words: string): void {
    this.bar.style.width = `${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%`;
    this.words.textContent = words;
  }

  dispose(): void {
    this.element.remove();
  }
}
