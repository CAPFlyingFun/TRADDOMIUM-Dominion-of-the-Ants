/**
 * THE CROSSHAIR: what it is on is what she looks at (`aim/contract.ts`), for her jaws, her bite and the wheel alike. Behind her it stands over her back, in the upper half of the screen, for she herself fills the
 * middle; out of her own eyes it is in the middle. How it looks is hers to choose (`aim/style.ts`), and so is whether it takes the colour of what it is on.
 *
 * On somebody or something it lights up and says who or what that is: of her own what they have been told, of a thing what it weighs.
 */
import type { Seen, Target } from '../aim/contract';
import { clearness, crossSvg, SQUARE, toneOf } from '../aim/style';
import { tagWords } from '../aim/words';
import type { MySettings } from '../mine';
import { ORDERS, type Told } from '../orders/contract';
import type { Signals } from '../orders/Signals';
import { ICONS } from './icons';
import { SIGNAL } from './Wheel';

/** What it is pressed as, where it is the button that opens the wheel. */
export const OPENS = `${SIGNAL}open`;
/** Milliseconds it has to rest on a thing before it says what that is: she passes over many. */
const RESTS = 260;

/** What one of hers is at by order, in a word or two, or ''. */
export function toldWords(told: Told | null): string {
  if (told === null) return '';
  const { task, duty, mode } = told, does = task !== undefined ? ORDERS.orders[task.order].name : duty === 'stay' ? ORDERS.orders.stay.name : duty === 'follow' ? ORDERS.orders.follow.name : '';
  return [does, ORDERS.modes[mode].name].filter((w) => w !== '').join(' · ');
}

const isAlive = ({ sort }: Target): boolean => sort === 'insect' || sort === 'ant' || sort === 'player';

export interface CrosshairFrame {
  readonly sees: Seen;
  readonly signals: Signals;
  readonly mine: MySettings;
  readonly firstPerson: boolean;
  /** A panel is open, or the controls are being arranged. */
  readonly still: boolean;
  /** It is the button for the wheel as well, and then it is there whatever she wants to see of it. */
  readonly opens?: boolean;
}

export class Crosshair {
  readonly element = document.createElement('div');
  private readonly strokes = document.createElement('b');
  private readonly words = document.createElement('span');
  private shown = '';
  private drawn = '';
  private about = '';
  private since = 0;

  constructor() {
    this.element.className = 'crosshair';
    this.element.hidden = true;
    const opens = document.createElement('i');
    opens.innerHTML = ICONS.signal;
    this.element.append(this.strokes, this.words, opens);
  }

  /** Once a frame. */
  show({ sees, signals, mine, firstPerson, still, opens: button = false }: CrosshairFrame): void {
    const { on } = sees, isOn = on !== null && on.sort !== 'spot', opens = button && signals.isOn, strokes = mine.crosshair === 'on' || (mine.crosshair === 'target' && isOn), there = sees.isOn && !signals.isOpen && !still && (strokes || opens);
    const words = strokes && isOn ? this.wordsFor(on, sees, signals, mine) : '', tone = toneOf(mine, isOn ? on.stance : undefined), shown = `${there} ${strokes} ${isOn} ${firstPerson} ${opens} ${tone} ${words}`;
    this.draw(mine);
    if (shown === this.shown) return;
    this.shown = shown;
    this.element.hidden = !there;
    this.element.style.top = `${100 * (firstPerson ? ORDERS.cross.eyes : ORDERS.cross.behind)}%`;
    this.element.classList.toggle('is-on', isOn && strokes);
    this.element.classList.toggle('is-bare', !strokes);
    this.element.classList.toggle('is-button', opens);
    this.element.classList.toggle('is-eyes', firstPerson);
    this.strokes.style.color = tone;
    this.strokes.style.opacity = clearness(mine.crossOpacity, isOn).toFixed(2);
    if (opens) this.element.dataset.button = OPENS;
    else delete this.element.dataset.button;
    this.words.textContent = words;
  }

  /** What it is on, in words. Who is alive is named at once, and a thing when it has rested on it for a moment. */
  private wordsFor(on: Target, { far }: Seen, { near }: Signals, mine: MySettings): string {
    const now = performance.now();
    if (on.name !== this.about) {
      this.about = on.name;
      this.since = now;
    }
    if (!isAlive(on)) return now - this.since < RESTS ? '' : tagWords(on, far, mine);
    const hers = on.sort === 'ant' ? near.find(({ name }) => name === on.name) : undefined;
    return [on.title, hers === undefined ? '' : toldWords(hers.told)].filter((w) => w !== '').join(' · ');
  }

  /** Its shape and size, when she has chosen another. */
  private draw(mine: MySettings): void {
    const { crossStyle, crossSize, crossLine, crossEdge, crossOpacity } = mine, drawn = `${crossStyle} ${crossSize} ${crossLine} ${crossEdge} ${crossOpacity}`;
    if (drawn === this.drawn) return;
    this.drawn = drawn;
    this.shown = '';
    this.strokes.innerHTML = crossSvg(mine);
    this.element.style.setProperty('--across', `${(SQUARE * crossSize) / 100}px`);
  }
}
