/**
 * THE PILL that says what she would do with what is before her, and a second, smaller one beside it where two things are possible (`interact.ts` says which).
 * What it does is settled when the finger lands: as long as that stays, the words under it stay too.
 *
 * It is only a picture. `Controls.ts` hears the taps, by the name the button goes by just then.
 */
import type { KeysBox } from '../keys/contract';
import { ICONS } from './icons';
import { chancesOf, KEYS, PRESSES, WORDS, type Before, type Chance, type Verb } from './interact';
import { ACT, OTHER } from './places';
import { onTop, type Room, type Spot } from './room';

const PICTURES: Readonly<Record<Verb, string>> = { eat: ICONS.food, drink: ICONS.water, grab: ICONS.grab, harvest: ICONS.harvest, drop: ICONS.drop, deposit: ICONS.deposit, wake: ICONS.up, sleep: ICONS.rest };
const SAMPLE: readonly Chance[] = [{ verb: 'grab', dim: false, store: false }];
/** Points between the two. */
const GAP = 6;

export class Pills {
  readonly element = document.createElement('div');
  private readonly pills: HTMLButtonElement[] = [];
  private shown = 'nothing yet';

  constructor(private readonly keys: KeysBox) {
    this.element.className = 'acts';
    for (const name of ['pill', 'pill pill-other']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = name;
      b.tabIndex = -1;
      b.innerHTML = '<i class="use-icon"></i><span></span><kbd hidden></kbd>';
      this.element.append(b);
      this.pills.push(b);
    }
  }

  /** Once a frame. `held`: a finger is on one of them. */
  show(now: Before, { held, byKeys, editing }: { readonly held: boolean; readonly byKeys: boolean; readonly editing: boolean }): void {
    if (held) return;
    const chances = editing ? SAMPLE : chancesOf(now), shown = chances.map((c) => `${c.verb}${+c.dim}${+c.store}`).join() + (byKeys ? '|keys' : '');
    if (shown === this.shown) return;
    this.shown = shown;
    this.pills.forEach((b, i) => {
      const chance = i < chances.length ? chances[i] : undefined;
      b.hidden = chance === undefined;
      if (chance === undefined) return;
      const { verb, dim, store } = chance, action = KEYS[verb], words = byKeys && action !== null ? this.keys.wordsFor(action) : '', key = b.querySelector('kbd') as HTMLElement;
      b.dataset.button = PRESSES[verb];
      b.dataset.verb = verb;
      b.classList.toggle('is-resting', dim);
      // Into the flask it shows the flask, so that nobody has to wonder where that goes (Joshua, 2026-12-26).
      (b.querySelector('.use-icon') as HTMLElement).innerHTML = store ? ICONS.crop : PICTURES[verb];
      (b.querySelector('span') as HTMLElement).textContent = WORDS[verb];
      b.setAttribute('aria-label', store ? `${WORDS[verb]} and save it in your reserve` : WORDS[verb]);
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
