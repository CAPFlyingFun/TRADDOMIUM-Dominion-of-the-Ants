/**
 * THE PILL beside the big button: what else she could do with what is before her, where two things are possible (`interact.ts` says what). With a keyboard
 * there is no big button, and then the first of the two is on a pill as well.
 *
 * It is only a picture. `Controls.ts` hears the taps, and says what they were on.
 */
import type { KeysBox } from '../keys/contract';
import { ICONS } from './icons';
import { WORDS, type Chance, type Verb } from './interact';
import { ACT, OTHER } from './places';
import { onTop, type Room, type Spot } from './room';

const PICTURES: Readonly<Record<Verb, string>> = {
  struggle: ICONS.struggle, feed: ICONS.feed, stroke: ICONS.stroke, bite: ICONS.bite, strike: ICONS.bite, release: ICONS.grip, land: ICONS.land, eat: ICONS.food, drink: ICONS.water, grab: ICONS.grab, collect: ICONS.bag, harvest: ICONS.harvest, drop: ICONS.drop, deposit: ICONS.deposit, wake: ICONS.up, sleep: ICONS.rest, attack: ICONS.bite, dismount: ICONS.land, leave: ICONS.ant,
};
/** Into the flask it shows the flask, so that nobody has to wonder where that goes (Joshua, 2026-12-26). */
export const pictureOf = ({ verb, store }: Chance): string => (store ? ICONS.crop : PICTURES[verb]);
export const labelOf = ({ verb, store }: Chance): string => (store ? `${WORDS[verb]} and save it in your reserve` : verb === 'leave' ? 'Back to your ant' : WORDS[verb]);
/** What it is shown with while the controls are being arranged. */
export const SAMPLE: Chance = Object.freeze({ verb: 'grab', dim: false, store: false });
/** Points between the two. */
const GAP = 6;

export class Pills {
  readonly element = document.createElement('div');
  private readonly pills: HTMLButtonElement[] = [];
  private shown = 'nothing yet';

  constructor(private readonly keys: KeysBox) {
    this.element.className = 'acts';
    for (const name of ['act', 'other'] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = name === 'act' ? 'pill' : 'pill pill-other';
      b.tabIndex = -1;
      b.dataset.button = name;
      b.innerHTML = '<i class="use-icon"></i><span></span><kbd hidden></kbd>';
      this.element.append(b);
      this.pills.push(b);
    }
  }

  /** Once a frame: none, one or two. The page is touched only when that changes. */
  show(chances: readonly Chance[], byKeys: boolean): void {
    const shown = chances.map((c) => `${c.verb}${+c.dim}${+c.store}`).join() + (byKeys ? '|keys' : '');
    if (shown === this.shown) return;
    this.shown = shown;
    this.pills.forEach((b, i) => {
      const chance = i < chances.length ? chances[i] : undefined;
      b.hidden = chance === undefined;
      if (chance === undefined) return;
      const words = byKeys ? this.keys.wordsFor(i === 0 ? 'act' : 'other') : '', key = b.querySelector('kbd') as HTMLElement;
      b.dataset.verb = chance.verb;
      b.classList.toggle('is-resting', chance.dim);
      (b.querySelector('.use-icon') as HTMLElement).innerHTML = pictureOf(chance);
      (b.querySelector('span') as HTMLElement).textContent = WORDS[chance.verb];
      b.setAttribute('aria-label', labelOf(chance));
      key.textContent = words;
      key.hidden = words === '';
    });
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
