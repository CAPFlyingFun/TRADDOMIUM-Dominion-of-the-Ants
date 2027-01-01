/**
 * THE PILL over her slots: what she can do just now with what is before her, and beside it a second one where two things are possible (`interact.ts` says what). They come and go. What takes more than one go, or a while until it can be done again, fills it
 * from the left.
 *
 * It is only a picture. `Controls.ts` hears the taps, and says what they were on.
 */
import type { KeysBox } from '../keys/contract';
import { ICONS } from './icons';
import { WORDS, type Chance, type Lead, type Verb } from './interact';
import { ACT, OTHER } from './places';
import { onTop, type Room, type Spot } from './room';

const PICTURES: Readonly<Record<Verb, string>> = {
  struggle: ICONS.struggle, feed: ICONS.feed, stroke: ICONS.stroke, eat: ICONS.food, drink: ICONS.water, grab: ICONS.box, collect: ICONS.bag, harvest: ICONS.harvest, drop: ICONS.drop, deposit: ICONS.deposit, wake: ICONS.up, sleep: ICONS.rest, dismount: ICONS.land, leave: ICONS.ant, lift: ICONS.grab, lower: ICONS.drop,
};
/** Into the flask it shows the flask, so that nobody has to wonder where that goes (Joshua, 2026-12-26). */
export const pictureOf = ({ verb, store }: Chance): string => (store ? ICONS.crop : PICTURES[verb]);
export const labelOf = ({ verb, store }: Chance): string => (store ? `${WORDS[verb]} and save it in your reserve` : verb === 'leave' ? 'Back to your ant' : verb === 'lift' ? 'Pick up your ant' : verb === 'lower' ? 'Put her down' : WORDS[verb]);
/** What they are shown with while the controls are being arranged. */
export const SAMPLE: Lead = Object.freeze({ main: Object.freeze({ verb: 'eat', dim: false, store: false }), other: null });
/** Points between the two, and in how many steps one of them fills. */
const GAP = 6, STEPS = 40;

/** What the keys for the two are called, or '': there is none for it just now. */
export type KeyOf = (nth: 0 | 1) => string;

export class Pills {
  readonly element = document.createElement('div');
  private readonly pills: HTMLButtonElement[] = [];
  private shown = 'nothing yet';
  private filled = -1;

  constructor(private readonly keys: KeysBox) {
    this.element.className = 'acts';
    for (const name of ['act', 'other'] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = name === 'act' ? 'pill' : 'pill pill-other';
      b.tabIndex = -1;
      b.dataset.button = name;
      b.innerHTML = '<u class="pill-fill"></u><i class="use-icon"></i><span></span><kbd hidden></kbd>';
      this.element.append(b);
      this.pills.push(b);
    }
  }

  /** Once a frame: none, one or two. The page is touched only when that changes. `along`: how far the first has come, 0..1. `byKeys`: which key does the second, or null: there are none in her hands. */
  show({ main, other }: Lead, along: number, byKeys: 'act' | 'other' | '' | null): void {
    const shown = `${main === null ? '' : `${main.verb}${+main.dim}${+main.store}`}|${other === null ? '' : `${other.verb}${+other.dim}`}|${byKeys}`, fill = Math.round(along * STEPS);
    if (fill !== this.filled) {
      this.filled = fill;
      (this.pills[0].querySelector('.pill-fill') as HTMLElement).style.transform = `scaleX(${(fill / STEPS).toFixed(3)})`;
    }
    if (shown === this.shown) return;
    this.shown = shown;
    this.pills.forEach((b, i) => {
      const chance = i === 0 ? main : other;
      b.hidden = chance === null;
      if (chance === null) {
        delete b.dataset.verb;
        return;
      }
      const action = i === 0 ? 'act' : byKeys, words = byKeys === null || action === '' || action === null ? '' : this.keys.wordsFor(action), key = b.querySelector('kbd') as HTMLElement;
      b.dataset.verb = chance.verb;
      b.classList.toggle('is-resting', chance.dim);
      (b.querySelector('.use-icon') as HTMLElement).innerHTML = pictureOf(chance);
      (b.querySelector('span') as HTMLElement).textContent = WORDS[chance.verb];
      b.setAttribute('aria-label', labelOf(chance));
      key.textContent = words;
      key.hidden = words === '';
    });
  }

  /** What is written on their keys may be something else now. */
  forget(): void {
    this.shown = 'nothing yet';
  }

  /** On which side the second one stands: where nothing else does. `at`: where the first is, and `others` what else there is. */
  place(at: Spot, others: readonly Spot[], room: Room): void {
    const by = at.w / ACT.w, w = OTHER.w * by, h = OTHER.h * by, x = (at.w + w) / 2 + GAP * by, y = (at.h + h) / 2 + GAP * by;
    const ways = [['left', -x, 0], ['right', x, 0], ['over', 0, -y], ['under', 0, y]] as const;
    const free = ways.find(([, dx, dy]) => {
      const s: Spot = { x: at.x + dx, y: at.y + dy, w, h };
      return s.x - w / 2 >= room.left && s.x + w / 2 <= room.right && s.y - h / 2 >= room.top && s.y + h / 2 <= room.bottom && !others.some((o) => onTop(s, o, 1));
    });
    this.element.dataset.other = free?.[0] ?? 'over';
  }
}
