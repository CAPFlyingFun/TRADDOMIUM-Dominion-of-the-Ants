/**
 * THE COMMAND WHEEL (Joshua, 2026-12-28): what she can tell others to do, round the middle of the screen, in this game's brown and amber. On the left whom she means, on the
 * right how they are to take fights and how far behind her they keep. `orders/Signals.ts` knows what it is all about and says why something can't be said just now: that is
 * dim, and a tap on it tells the reason.
 *
 * TWO WAYS TO USE IT, with the same button. A tap opens it and it stays: a tap on one of them says it, a tap on the middle, beside it or on its button again closes it. Or
 * the finger stays down, goes a little way toward one of them and lifts: that one is said. Lifted where it was, nothing is. With keys, the numbers say it and Escape closes it.
 *
 * IN THE MIDDLE stands what it is all about: what the crosshair was on, or, if she has hold of something or points at something that can be carried, that, with what it weighs and how many ants it takes.
 *
 * She can walk and look round meanwhile. Whatever the crosshair was on as it opened stays the target.
 *
 * It is only a picture: `Controls.ts` hears the touches and the keys.
 */
import { weightWords } from '../aim/words';
import { handsWords } from '../carry/weight';
import { ORDERS, MODE_IDS, WHO_IDS, FAR_IDS, type FarId, type ModeId, type WhoId } from '../orders/contract';
import { RING, type RingId, type Signals } from '../orders/Signals';
import { measureGlass } from './glass';
import { ICONS } from './icons';

/** What everything on it is pressed as, before its own name. */
export const SIGNAL = 'signal-';
const WHO = 'who-', MODE = 'mode-', FAR = 'far-', SHUT = 'close';

const PICTURE: Readonly<Record<RingId, string>> = { help: ICONS.help, attack: ICONS.bite, knockout: ICONS.sleeps, mine: ICONS.mine, gather: ICONS.gather, move: ICONS.move, carry: ICONS.carry, stay: ICONS.stay, follow: ICONS.follow, regroup: ICONS.regroup, resume: ICONS.resume };
const MODE_PICTURE: Readonly<Record<ModeId, string>> = { passive: ICONS.passive, defensive: ICONS.defensive, assist: ICONS.assist, aggressive: ICONS.aggressive };
const NAMES: Readonly<Record<RingId, string>> = { ...Object.fromEntries(RING.filter((id) => id !== 'help').map((id) => [id, ORDERS.orders[id as Exclude<RingId, 'help'>].name])), help: 'Help!' } as Record<RingId, string>;
/** The number key of each. Carry came later: the others keep theirs, and it has the last one of the row. For Knock out there is none left. */
const KEYS: Readonly<Record<RingId, number>> = { ...Object.fromEntries(RING.filter((id) => id !== 'carry' && id !== 'knockout').map((id, i) => [id, i + 1])), carry: 0, knockout: -1 } as Record<RingId, number>;
const SAYS: Readonly<Record<RingId, string>> = { ...Object.fromEntries(RING.filter((id) => id !== 'help').map((id) => [id, ORDERS.orders[id as Exclude<RingId, 'help'>].says])), help: 'Call your nestmates to the rescue' } as Record<RingId, string>;
const WHO_NAMES: Readonly<Record<Exclude<WhoId, 'one'>, string>> = { guardians: 'Guardians', colony: 'Nestmates', creatures: 'Creatures', all: 'Everyone' };
const FAR_NAMES: Readonly<Record<FarId, string>> = { close: 'Close', normal: 'Normal', far: 'Far' };

/** Points from the middle of the wheel to the middle of its buttons, and what a screen has to have for all of it at full size. */
const ROUND = 117, NEEDS = { wide: 700, high: 412 };
/** Points a finger that stays down has to go before it means one of them; and how long it may stay, ms, and still have been a tap. */
export const REACHES = 26, TAPS = 320;
/** ms the middle says what came of it. */
const SAYS_FOR = 2400;

/** Which of so many round the middle a way this long points at, from the top on round to the right, or null: it is still in the middle. */
export function pointed(dx: number, dy: number, many = RING.length): number | null {
  if (Math.hypot(dx, dy) < REACHES) return null;
  const turn = Math.atan2(dx, -dy) / (Math.PI * 2);
  return (Math.round((turn < 0 ? turn + 1 : turn) * many)) % many;
}

export interface WheelOptions {
  readonly signals: () => Signals;
  /** She calls for help. */
  readonly onHelp: () => void;
  readonly onFar: (far: FarId) => void;
  readonly far: () => FarId;
  /** Why something can't be said, for a moment at the top: for whoever has let go of the wheel already. While it is open its middle says so. */
  readonly tell: (words: string) => void;
  /** Whatever it lies over makes way: the box of each part of it, or nothing any more. */
  readonly onOpen: (parts: readonly DOMRect[]) => void;
}

export class Wheel {
  readonly element = document.createElement('div');
  private readonly ring = new Map<RingId, HTMLElement>();
  private readonly who = new Map<WhoId, HTMLElement>();
  private readonly modes = new Map<ModeId, HTMLElement>();
  private readonly fars = new Map<FarId, HTMLElement>();
  private readonly middle: HTMLElement;
  /** The finger that opened it and is still down: where it landed and when, and which of them it points at. */
  private held: { readonly finger: number; readonly x: number; readonly y: number; readonly at: number; to: number | null; moved: boolean } | null = null;
  /** What the middle says for a while instead of what it is all about, and until when, ms. */
  private said = '';
  private saidUntil = 0;
  private wasOpen = false;
  private shown = '';

  constructor(private readonly options: WheelOptions) {
    const { element } = this, make = (into: HTMLElement, name: string, className: string, inside: string): HTMLElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.tabIndex = -1;
      b.className = className;
      b.dataset.button = SIGNAL + name;
      b.innerHTML = inside;
      into.append(b);
      return b;
    }, part = (className: string): HTMLElement => {
      const div = document.createElement('div');
      div.className = className;
      element.append(div);
      return div;
    };
    element.className = 'wheel';
    element.hidden = true;
    const who = part('wheel-side is-who'), ring = part('wheel-ring'), how = part('wheel-side is-how');
    for (const id of WHO_IDS) this.who.set(id, make(who, WHO + id, 'wheel-chip', '<span></span><b></b>'));
    RING.forEach((id, i) => {
      const b = make(ring, id, `wheel-one is-${id}`, `${PICTURE[id]}<span>${NAMES[id]}</span><kbd>${KEYS[id] < 0 ? '' : KEYS[id]}</kbd>`), turn = (i / RING.length) * Math.PI * 2;
      b.style.left = `${(Math.sin(turn) * ROUND).toFixed(1)}px`;
      b.style.top = `${(-Math.cos(turn) * ROUND).toFixed(1)}px`;
      this.ring.set(id, b);
    });
    this.middle = make(ring, SHUT, 'wheel-mid', '<b></b><em></em><span></span><i></i>');
    for (const id of MODE_IDS) this.modes.set(id, make(how, MODE + id, 'wheel-chip', `${MODE_PICTURE[id]}<span>${ORDERS.modes[id].name}</span>`));
    const far = document.createElement('div');
    far.className = 'wheel-far';
    far.innerHTML = '<p>Follow distance</p>';
    how.append(far);
    for (const id of FAR_IDS) this.fars.set(id, make(far, FAR + id, 'wheel-chip', `<span>${FAR_NAMES[id]}</span>`));
  }

  get isOpen(): boolean {
    return this.options.signals().isOpen;
  }

  /** `finger`: the one that opened it, and where it is. Left out: a key did. */
  open(finger?: { readonly id: number; readonly x: number; readonly y: number }): void {
    const signals = this.options.signals();
    signals.far = this.options.far();
    signals.open();
    this.held = finger === undefined || !signals.isOpen ? null : { finger: finger.id, x: finger.x, y: finger.y, at: performance.now(), to: null, moved: false };
  }

  close(): void {
    this.held = null;
    this.options.signals().close();
  }

  /** Is this the finger that opened it? */
  holds(finger: number): boolean {
    return this.held?.finger === finger;
  }

  /** That finger has moved. */
  drag(x: number, y: number): void {
    const { held } = this;
    if (held === null) return;
    held.to = pointed(x - held.x, y - held.y);
    held.moved ||= held.to !== null;
  }

  /** And has lifted. `really`: the phone hasn't just taken it away. */
  lift(x: number, y: number, really: boolean): void {
    const { held } = this;
    if (held === null) return;
    this.drag(x, y);
    this.held = null;
    if (!this.isOpen) return;
    if (really && held.to !== null) this.pick(RING[held.to], true);
    // A tap leaves it open. One that went out and came back to the middle, or stayed there for long, meant to say nothing.
    else if (!really || held.moved || performance.now() - held.at > TAPS) this.close();
  }

  /** One of its own was tapped: `signal-attack`. */
  tap(button: string): void {
    const name = button.slice(SIGNAL.length), signals = this.options.signals();
    if (name === SHUT) this.close();
    else if (name.startsWith(WHO)) {
      const who = name.slice(WHO.length) as WhoId;
      if (who === 'creatures' && signals.count(who) === 0) this.answer(signals.noCreatures);
      else signals.pick(who);
    } else if (name.startsWith(MODE)) this.say(name.slice(MODE.length) as ModeId);
    else if (name.startsWith(FAR)) {
      signals.far = name.slice(FAR.length) as FarId;
      this.options.onFar(signals.far);
      if (signals.count(signals.who) > 0 && signals.whyNot('far') === '') signals.say('far');
    } else this.pick(name as RingId);
  }

  /** The number of one of them was pressed. */
  key(number: number): void {
    const id = RING.find((one) => KEYS[one] === number);
    if (id !== undefined) this.pick(id);
  }

  /** `closes`: whatever comes of it, for the finger has gone. */
  private pick(id: RingId, closes = false): void {
    const signals = this.options.signals(), no = signals.whyNot(id);
    if (no !== '') {
      if (closes) {
        this.options.tell(no);
        this.close();
      } else this.answer(no);
      return;
    }
    if (id === 'help') this.options.onHelp();
    else signals.say(id);
    this.close();
  }

  /** How they take fights is no order: it stays, and so does the wheel. */
  private say(mode: ModeId): void {
    const signals = this.options.signals(), no = signals.whyNot(mode);
    if (no !== '') this.answer(no);
    else signals.say(mode);
  }

  /** For a while in its middle. */
  private answer(words: string): void {
    this.said = words;
    this.saidUntil = performance.now() + SAYS_FOR;
  }

  /** Once a frame. Writes to the page only when something has changed. */
  show(byKeys: boolean): void {
    const signals = this.options.signals(), { element, held } = this;
    if (signals.isOpen !== this.wasOpen) {
      this.wasOpen = signals.isOpen;
      element.hidden = !signals.isOpen;
      this.shown = '';
      if (signals.isOpen) {
        const { wide, high } = measureGlass();
        element.style.setProperty('--k', Math.min(1.12, wide / NEEDS.wide, high / NEEDS.high).toFixed(3));
        this.options.onOpen([...element.children].map((part) => (part.classList.contains('wheel-ring') ? this.boxOfRing(part) : part.getBoundingClientRect())));
      } else {
        this.held = null;
        this.said = '';
        this.options.onOpen([]);
      }
    }
    if (!signals.isOpen) return;
    if (signals.heard !== '') {
      this.answer(signals.heard);
      signals.heard = '';
    }
    if (this.said !== '' && performance.now() > this.saidUntil) this.said = '';
    const no = RING.map((id) => signals.whyNot(id)), { target, who, mode, far, chosen } = signals, counts = WHO_IDS.map((id) => signals.count(id)), to = held?.to ?? null, all = signals.hearing();
    const one = all.length === 1 ? all[0].called : `${all.length} ${who === 'guardians' ? 'guardians' : who === 'colony' ? 'nestmates' : who === 'creatures' ? 'creatures' : 'allies'}`, heard = all.length === 0 ? 'Nobody hears you' : one;
    // What she has hold of comes before what lies about and before whoever listens to her, whose name stands beside it anyway. An animal, or something to eat, comes before both.
    const { load } = signals, isLoad = load !== null && (to === null ? target === null || target.sort === 'spot' || target.sort === 'thing' || (load.held && signals.near.some(({ name }) => name === target.name)) : RING[to] === 'carry'), carries = isLoad && this.said === '' ? `${weightWords(load.mg)} · ${handsWords(load)}` : '';
    const shown = `${no.map((w) => +(w !== '')).join('')} ${target?.name}|${target?.title} ${load?.name}|${carries} ${who} ${mode} ${far} ${chosen?.name} ${counts.join()} ${to} ${heard} ${byKeys} ${this.said}`;
    if (shown === this.shown) return;
    this.shown = shown;
    element.classList.toggle('is-keys', byKeys);
    element.classList.toggle('is-held', held !== null && held.moved);
    RING.forEach((id, i) => {
      const b = this.ring.get(id) as HTMLElement;
      b.classList.toggle('is-off', no[i] !== '');
      b.classList.toggle('is-at', to === i);
      b.setAttribute('aria-label', no[i] === '' ? `${NAMES[id]}. ${SAYS[id]}` : `${NAMES[id]}. ${no[i]}`);
    });
    WHO_IDS.forEach((id, i) => {
      const b = this.who.get(id) as HTMLElement;
      b.hidden = id === 'one' && chosen === null;
      b.classList.toggle('is-there', id === who);
      b.classList.toggle('is-off', counts[i] === 0);
      (b.querySelector('span') as HTMLElement).textContent = id === 'one' ? chosen?.called ?? '' : WHO_NAMES[id];
      (b.querySelector('b') as HTMLElement).textContent = id === 'one' || (id === 'creatures' && !signals.owns) ? '' : String(counts[i]);
    });
    const deaf = signals.whyNot('far') !== '';
    for (const [id, b] of this.modes) {
      b.classList.toggle('is-there', id === mode);
      b.classList.toggle('is-off', deaf);
      b.setAttribute('aria-label', `${ORDERS.modes[id].name}. ${ORDERS.modes[id].says}`);
    }
    for (const [id, b] of this.fars) b.classList.toggle('is-there', id === far);
    const say = (tag: string, words: string): void => { (this.middle.querySelector(tag) as HTMLElement).textContent = words; };
    const { said } = this;
    // What it is, and under it how strong: beside each other there is no room for both.
    say('b', to !== null ? NAMES[RING[to]] : said !== '' ? '' : isLoad ? load.title : target === null ? 'No target' : target.title.replace(' · ', '\n'));
    say('em', carries);
    say('span', to !== null ? no[to] || heard : said !== '' ? said : heard);
    say('i', to !== null ? '' : held !== null ? 'Slide to one' : 'Close');
  }

  private boxOfRing(part: Element): DOMRect {
    const { left, top } = part.getBoundingClientRect(), r = (ROUND + 34) * Number(this.element.style.getPropertyValue('--k'));
    return new DOMRect(left - r, top - r, 2 * r, 2 * r);
  }
}
