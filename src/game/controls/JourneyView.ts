/**
 * ON THE WAY: dark and quiet, a trail of scent drifting by, and how much of the ground there has come. All that moves is
 * moved by the page itself (`transform` and `opacity`), so it goes on smoothly while the game is busy with that ground.
 */
import { wayWords } from '../ui/placeNames';

/** Specks in the trail, and seconds one takes to come and go. */
const SPECKS = 18, DRIFT = 5.4;
/** Seconds it takes to lift once she is there. */
const LIFTS = 0.45;

export interface Journey {
  /** Where to, by name. */
  readonly to: string;
  /** How much of the ground there has come, 0..1. */
  readonly share: number;
  /** What to say of it instead of where it goes. */
  readonly words?: string;
}

export class JourneyView {
  readonly element = document.createElement('section');
  private readonly words: HTMLElement;
  private readonly bar: HTMLElement;
  private to: string | null = null;
  private share = -1;
  private lifting = 0;

  constructor() {
    const { element } = this;
    element.className = 'hud-journey';
    element.hidden = true;
    // They lie along a slow wave, each a little later than the one before it.
    const specks = Array.from({ length: SPECKS }, (_, i) => {
      const along = i / (SPECKS - 1), up = Math.sin(along * Math.PI * 2.2) * 24 + Math.sin(i * 2.4) * 5, size = 4 + ((i * 7) % 5);
      return `<i style="left:${(along * 100).toFixed(1)}%;top:${(50 + up).toFixed(1)}%;width:${size}px;height:${size}px;animation-duration:${DRIFT}s;animation-delay:${(along * DRIFT - DRIFT).toFixed(2)}s"></i>`;
    });
    element.innerHTML = `<div class="journey-trail" aria-hidden="true">${specks.join('')}</div><p role="status"></p><div class="journey-track"><div></div></div>`;
    this.words = element.querySelector('p') as HTMLElement;
    this.bar = element.querySelector('.journey-track > div') as HTMLElement;
  }

  /** Once a frame, with how many seconds have gone by. */
  show(journey: Journey | null, seconds: number): void {
    const { element } = this;
    if (journey === null) {
      if (this.to !== null) {
        this.to = null;
        this.lifting = LIFTS;
        element.classList.add('is-going');
      }
      if (this.lifting > 0 && (this.lifting -= seconds) <= 0) element.hidden = true;
      return;
    }
    if (journey.to !== this.to) {
      this.to = journey.to;
      this.share = -1;
      this.lifting = 0;
      this.words.textContent = journey.words ?? wayWords(journey.to);
      element.classList.remove('is-going');
      element.hidden = false;
    }
    const share = Math.min(1, Math.max(0, journey.share));
    if (Math.abs(share - this.share) < 0.005 && share !== 1) return;
    if (share === this.share) return;
    this.share = share;
    this.bar.style.transform = `scaleX(${share.toFixed(3)})`;
  }
}
