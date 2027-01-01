/**
 * HOW FAR SHE IS THROUGH THE STAGE SHE IS IN: five small bars that fill one after another, what she is on the left and what she will be on the right
 * (Joshua, 2026-12-27, after Path of Titans: "easy and visible growth bar"). When the last one is full she is the next, and they begin again. Who is grown has none.
 *
 * Hungry or thirsty she doesn't grow (`life/needs.ts`). Then it says what would help.
 */
import { stretchOf } from '../life/growth';
import type { Life } from '../life/life';
import { ENOUGH } from '../life/needs';

const PARTS = 5;

/** What stands on the right: what she will be, or why she isn't growing. */
export const nextWords = ({ food, water }: Pick<Life, 'food' | 'water'>, next: string): string =>
  food <= ENOUGH && water <= ENOUGH ? 'Eat and drink to grow' : food <= ENOUGH ? 'Eat to grow' : water <= ENOUGH ? 'Drink to grow' : `${next} next`;

export class GrowthBar {
  readonly element = document.createElement('div');
  private readonly now: HTMLElement;
  private readonly next: HTMLElement;
  private readonly parts: readonly HTMLElement[];
  private said = '';
  private drawn = -1;
  private grown = false;
  private sampled = false;
  private away = false;

  constructor() {
    const { element } = this;
    element.className = 'hud-growth';
    element.innerHTML = `<div class="growth-words"><b></b><span></span></div><div class="growth-bars" role="img">${'<i><u></u></i>'.repeat(PARTS)}</div>`;
    this.now = element.querySelector('b') as HTMLElement;
    this.next = element.querySelector('span') as HTMLElement;
    this.parts = [...element.querySelectorAll<HTMLElement>('u')];
  }

  /** Once a frame. Writes to the page only what changed. */
  show(grown: number, life: Pick<Life, 'food' | 'water'>, away = false): void {
    // While the player is an animal nobody asks how her ant grows.
    if (away !== this.away) this.element.classList.toggle('is-away', this.away = away);
    const at = stretchOf(grown);
    if ((at === null) !== this.grown) {
      this.grown = at === null;
      this.sample(this.sampled);
    }
    // Whoever only moves it about has to see one.
    const { stage, next, share } = at ?? (stretchOf(0) as NonNullable<typeof at>), words = nextWords(life, next.name), said = `${stage.name}|${words}`;
    if (said !== this.said) {
      this.said = said;
      this.now.textContent = stage.name;
      this.next.textContent = words;
      this.element.classList.toggle('is-paused', words !== `${next.name} next`);
    }
    if (Math.abs(share - this.drawn) < 0.0005) return;
    this.drawn = share;
    this.parts.forEach((part, i) => {
      part.style.transform = `scaleX(${Math.min(1, Math.max(0, share * PARTS - i)).toFixed(3)})`;
    });
    this.parts[0].closest('.growth-bars')?.setAttribute('aria-label', `${Math.floor(share * 100)}% of the way to ${next.name}`);
  }

  /** The controls are being arranged: it is there for everybody then, grown or not. */
  sample(on: boolean): void {
    this.sampled = on;
    this.element.hidden = this.grown && !on;
  }
}
