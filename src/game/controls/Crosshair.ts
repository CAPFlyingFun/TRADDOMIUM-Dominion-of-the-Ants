/**
 * THE CROSSHAIR: what it is on is what she looks at (`aim/contract.ts`), for her jaws, her bite and the wheel alike. Behind her it stands over her back, in the upper half of the screen, for she herself fills the
 * middle; out of her own eyes it is in the middle. How it looks is hers to choose (`aim/style.ts`), and so is whether it takes the colour of what it is on.
 *
 * On somebody or something it lights up and says who or what that is: of her own what they have been told, of a thing what it weighs, and how many ants that takes if it is too much for her alone.
 *
 * WHATEVER HAS A NAME CAN BE TRACKED: the pin behind the words marks it, on the compass, on the maps and in the world, and takes the mark off again (Joshua, 2026-12-30). Not a web: that goes by its spider's name.
 *
 * SOMEBODY ALIVE CAN BE LOOKED AT CLOSELY (`inspect/`): the words then have a small "i" and are a button. Only the words are, and only for as long as somebody is there, for the middle of the screen is where the
 * view is turned.
 */
import type { Seen, Target } from '../aim/contract';
import { clearness, crossSvg, SQUARE, toneOf } from '../aim/style';
import { heavyWords, tagWords } from '../aim/words';
import { isSomebody, type Looking } from '../inspect/Looking';
import type { MySettings } from '../mine';
import { ORDERS } from '../orders/contract';
import { toldWords } from '../orders/rules';
import type { Signals } from '../orders/Signals';
import { writeWords } from './AimTag';
import { LOOK, PIN } from './CreatureCard';
import { ICONS } from './icons';
import { SIGNAL } from './Wheel';

/** What it is pressed as, where it is the button that opens the wheel. */
export const OPENS = `${SIGNAL}open`;
/** Milliseconds it has to rest on a thing before it says what that is: she passes over many. */
const RESTS = 260;
/** Points, about: a letter of its words, what is round them, and the small "i". */
const LETTER = 7.2, ROUND = 18, CLOSER = 19, PINS = 24;

export interface CrosshairFrame {
  readonly sees: Seen;
  readonly signals: Signals;
  readonly mine: MySettings;
  readonly firstPerson: boolean;
  /** A panel is open, or the controls are being arranged. */
  readonly still: boolean;
  /** It is the button for the wheel as well, and then it is there whatever she wants to see of it. */
  readonly opens?: boolean;
  /** Whose card is open, and whether there can be one just now. */
  readonly looks?: Pick<Looking, 'isOn' | 'whom' | 'tracked'>;
}

/** The bare ground has no name, and a web goes by its spider's. */
export const isTrackable = ({ sort, name }: Pick<Target, 'sort' | 'name'>): boolean => sort !== 'spot' && sort !== 'web' && name !== '';

export class Crosshair {
  readonly element = document.createElement('div');
  private readonly strokes = document.createElement('b');
  private readonly line = document.createElement('span');
  private readonly words = document.createElement('span');
  private readonly pin = document.createElement('u');
  /** The words beside it, for whoever has something to say near by (`AimTag.ts`): how wide they are, points, and whether they stand over it. Null: there are none. */
  said: { readonly wide: number; readonly over: boolean } | null = null;
  private shown = '';
  private drawn = '';
  private about = '';
  private since = 0;

  constructor() {
    this.element.className = 'crosshair';
    this.element.hidden = true;
    const opens = document.createElement('i');
    opens.innerHTML = ICONS.signal;
    this.pin.innerHTML = ICONS.pin;
    this.pin.setAttribute('role', 'button');
    this.pin.dataset.button = PIN;
    this.line.append(this.words, this.pin);
    this.line.hidden = true;
    this.element.append(this.strokes, this.line, opens);
  }

  /** Once a frame. */
  show({ sees, signals, mine, firstPerson, still, opens: button = false, looks }: CrosshairFrame): void {
    const { on } = sees, isOn = on !== null && on.sort !== 'spot', opens = button && signals.isOn, strokes = mine.crosshair === 'on' || (mine.crosshair === 'target' && isOn), there = sees.isOn && !signals.isOpen && !still && (strokes || opens);
    const words = strokes && isOn ? this.wordsFor(on, sees, signals, mine) : '', tone = toneOf(mine, isOn ? on.stance : undefined), closer = words !== '' && looks?.isOn === true && isSomebody(on), isOpen = closer && looks.whom?.name === on.name;
    const pins = words !== '' && looks?.isOn === true && on !== null && isTrackable(on), tracked = pins && looks.tracked;
    const shown = `${pins} ${tracked} ${there} ${strokes} ${isOn} ${firstPerson} ${opens} ${tone} ${closer} ${isOpen} ${words}`;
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
    this.said = there && words !== '' ? { wide: words.length * LETTER + ROUND + (closer ? CLOSER : 0) + (pins ? PINS : 0), over: firstPerson && !opens } : null;
    writeWords(this.words, words, on === null || isSomebody(on) ? '' : heavyWords(on, mine));
    this.line.hidden = words === '';
    this.line.classList.toggle('is-look', closer);
    this.line.classList.toggle('is-open', isOpen);
    this.line.classList.toggle('is-pin', pins);
    this.pin.hidden = !pins;
    this.pin.classList.toggle('is-on', tracked);
    this.pin.setAttribute('aria-label', tracked ? 'Stop tracking' : 'Track');
    if (closer) this.line.dataset.button = LOOK;
    else delete this.line.dataset.button;
  }

  /** What it is on, in words. Who is alive is named at once, and a thing when it has rested on it for a moment. */
  private wordsFor(on: Target, { far, says }: Seen, { near }: Signals, mine: MySettings): string {
    const now = performance.now();
    if (on.name !== this.about) {
      this.about = on.name;
      this.since = now;
    }
    if (!isSomebody(on)) return now - this.since < RESTS ? '' : tagWords(on, far, mine);
    const hers = near.find(({ name }) => name === on.name);
    return [on.title, hers === undefined ? '' : toldWords(hers.told, (hers.cant?.({ order: 'attack' }) ?? '') === ''), on.sort === 'insect' ? says : ''].filter((w) => w !== '').join(' · ');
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
