import { numbersOf, Pace, readTrace } from '../app/pace';
import { phoneShelf, type Shelf } from '../app/shelf';
import { Traffic } from '../app/traffic';
import type { Cover } from './Cover';

/** How the last one went is kept under this name, on the phone. And the numbers are written so often, ms. */
const KEPT_AS = 'loading', TELLS = 250;

/**
 * Between the menu and the island: how far it is, how long it will still take, and what comes in. Real progress, never a timer (`app/pace.ts`). It is shown on
 * the cover, the same as when the game itself is loaded, whichever way the phone is held (Joshua, 2026-12-27: on its side it was only a bar on black).
 */
export class Loading {
  private readonly pace: Pace;
  private readonly traffic = new Traffic();
  private readonly every: number;
  private says = '';
  /** Bytes there are of a file that isn't all there. */
  private coming = 0;
  /** It was put away in between: that says nothing about how long it takes. */
  private broken = false;
  private over = false;

  constructor(private readonly cover: Pick<Cover, 'close' | 'say' | 'open'>, private readonly shelf: Shelf = phoneShelf) {
    this.pace = new Pace(readTrace(shelf.read(KEPT_AS)));
    this.every = window.setInterval(() => this.write(), TELLS);
    document.addEventListener('visibilitychange', this.away);
    this.show(0, 'Getting ready');
    cover.close();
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
    const { pace: { share, left }, says } = this;
    this.cover.say(share, says, numbersOf(share, left, this.traffic.come(this.coming)));
  }

  /** The world is there: it fades into it. */
  leave(): void {
    this.show(1, this.says);
    const { trace } = this.pace;
    if (trace !== null && !this.broken) this.shelf.write(KEPT_AS, trace);
    this.dispose();
  }

  dispose(): void {
    if (this.over) return;
    this.over = true;
    window.clearInterval(this.every);
    document.removeEventListener('visibilitychange', this.away);
    this.traffic.stop();
    void this.cover.open();
  }
}
