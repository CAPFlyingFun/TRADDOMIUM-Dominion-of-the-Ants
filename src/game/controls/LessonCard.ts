/**
 * THE TUTORIAL ON THE SCREEN: one short line under her quests, out of the way of what she looks at, and something on the
 * screen itself that shows what is meant: a thumb that slides where hers is to, or a ring round the button or the bars it is
 * about. It turns green when she has done it, and is gone.
 *
 * A tap opens it: a little more to read, and the button that ends the tutorial. In the settings it can be begun again.
 */
import type { Lessons } from '../lessons/Lessons';
import type { Lesson, Shown } from '../lessons/list';
import { ICONS } from './icons';

/** Points round what is pointed at, and frames between two looks at where that is now: a piece can be moved, and a phone turned. */
const ROUND = 7, LOOKS = 20;
/** Where a thumb looks round: on what glass is free right of the ant, so far down as a share of the screen. It needs so many points for itself, goes so far to either side at the most, and stays so far from her. */
const SLIDE = { y: 0.62, thumb: 26, far: 48, ant: 34, to: 0.86 } as const;
/** What may stand there, and in the way of the card: the pieces round it and the thumb's buttons. */
const BUTTONS = ['fly', 'hop', 'land', 'grab', 'eat', 'bite', 'rest', 'travel'] as const, PIECES = ['map', 'quests', ...BUTTONS] as const;
/** The card may reach so far over a button's box, points, which are hexagons mostly, and stands so far beside it otherwise. */
const OVER = 8, BESIDE = 6;

const RING: ReadonlySet<Shown> = new Set(['eat', 'grab', 'bite', 'call', 'rest', 'fly']);
/** With these the button that ends it all shows without a tap. */
const FIRST: ReadonlySet<string> = new Set(['look', 'walk']);

export interface LessonCardOptions {
  readonly lessons: Lessons;
  /** The piece of the layout of this id, or null. */
  readonly piece: (id: string) => HTMLElement | null;
}

export class LessonCard {
  readonly element = document.createElement('div');
  /** The thumb, or the ring. It lies over the whole screen's middle and is put in its place. */
  readonly pointer = document.createElement('div');
  private shown: Lesson | null = null;
  private praised = false;
  private frames = 0;
  private at = '';
  /** How far it has moved to the left to be clear of the buttons, points. */
  private aside = 0;

  constructor(private readonly options: LessonCardOptions) {
    const { element, pointer } = this, { lessons } = options;
    element.className = 'hud-lesson';
    element.hidden = true;
    element.setAttribute('role', 'status');
    element.innerHTML = `<button type="button" class="lesson-line" aria-expanded="false">${ICONS.check}<span></span>${ICONS.caret}</button><p></p><button type="button" class="lesson-skip">Skip tutorial</button>`;
    pointer.className = 'hud-pointer';
    pointer.hidden = true;
    pointer.innerHTML = '<i></i>';
    const on = (what: string, does: () => void): void => {
      const button = element.querySelector(what) as HTMLButtonElement;
      button.addEventListener('click', () => {
        // Or a later press of Space on a keyboard would press it again.
        button.blur();
        does();
      });
    };
    on('.lesson-line', () => this.open(!lessons.reading));
    on('.lesson-skip', () => {
      lessons.set(false);
      this.show(true);
    });
  }

  private open(on: boolean): void {
    const { element, options: { lessons } } = this;
    lessons.reading = on;
    element.classList.toggle('is-open', on);
    element.querySelector('.lesson-line')?.setAttribute('aria-expanded', String(on));
  }

  /** Once a frame. `free`: nothing else is being said just now. */
  show(free: boolean): void {
    const { element, pointer, options: { lessons } } = this, now = free ? lessons.now : null;
    if (now !== this.shown || lessons.praised !== this.praised) {
      this.shown = now;
      this.praised = lessons.praised;
      this.frames = 0;
      this.at = '';
      element.hidden = now === null;
      element.classList.toggle('is-done', now !== null && lessons.praised);
      if (now !== null) {
        (element.querySelector('span') as HTMLElement).textContent = now.words;
        (element.querySelector('p') as HTMLElement).textContent = now.more;
        element.classList.toggle('is-first', FIRST.has(now.id));
        this.open(lessons.reading && !lessons.praised);
      }
    }
    const looks = this.frames++ % LOOKS === 0;
    if (now !== null && looks) this.clear();
    if (now === null || lessons.praised || now.shown === null) {
      if (!pointer.hidden) pointer.hidden = true;
      return;
    }
    if (looks) this.point(now.shown);
  }

  private boxes(ids: readonly string[]): DOMRect[] {
    return ids.flatMap((id) => this.options.piece(id)?.getBoundingClientRect() ?? []).filter((b) => b.width > 0);
  }

  /** It hangs under the quests, where they are put and where the thumb's buttons may be: then it stands beside those. */
  private clear(): void {
    const { element, aside } = this, own = element.getBoundingClientRect(), right = own.right + aside, left = own.left + aside;
    let by = 0;
    for (const b of this.boxes(BUTTONS)) if (b.top + OVER < own.bottom && b.bottom > own.top && b.left < right && b.right > left) by = Math.max(by, right - b.left + BESIDE);
    if (left - by < 0) by = 0;
    if (Math.abs(by - aside) < 1) return;
    this.aside = by;
    element.style.transform = by === 0 ? '' : `translateX(${(-by * (element.offsetWidth / own.width)).toFixed(1)}px)`;
  }

  /** The free glass to the right of her: its middle, and how far a thumb can go to either side of that. */
  private glass(): { x: number; y: number; far: number } {
    const { y: down, thumb, far, ant, to: most } = SLIDE, y = innerHeight * down, from = innerWidth / 2 + ant;
    let to = innerWidth * most;
    for (const b of [...this.boxes(PIECES), this.element.getBoundingClientRect()]) if (b.left > from && b.top < y + thumb && b.bottom > y - thumb) to = Math.min(to, b.left);
    return { x: (from + to) / 2, y, far: Math.max(0, Math.min(far, (to - from) / 2 - thumb)) };
  }

  private point(what: Exclude<Shown, null>): void {
    const { pointer, options: { piece } } = this;
    let box: { left: number; top: number; width: number; height: number } | null;
    if (what === 'look') {
      const { x, y, far } = this.glass();
      pointer.style.setProperty('--far', `${far.toFixed(0)}px`);
      box = { left: x, top: y, width: 0, height: 0 };
    } else {
      const it = what === 'flask' ? piece('needs')?.querySelector('.vital-crop') : piece(what);
      box = it?.getBoundingClientRect() ?? null;
      if (box !== null && box.width === 0) box = null;
    }
    pointer.hidden = box === null;
    if (box === null) return;
    const kind = what === 'look' ? 'slide' : what === 'stick' ? 'push' : RING.has(what) ? 'ring' : 'frame', { left, top, width, height } = box, now = `${kind} ${left.toFixed(0)} ${top.toFixed(0)} ${width.toFixed(0)} ${height.toFixed(0)}`;
    if (now === this.at) return;
    this.at = now;
    pointer.className = `hud-pointer is-${kind}`;
    const { style } = pointer;
    if (kind === 'slide' || kind === 'push') {
      style.width = style.height = '';
      style.transform = `translate(${(left + width / 2).toFixed(1)}px, ${(top + height / 2).toFixed(1)}px)`;
      return;
    }
    style.width = `${(width + 2 * ROUND).toFixed(1)}px`;
    style.height = `${(height + 2 * ROUND).toFixed(1)}px`;
    style.transform = `translate(${(left - ROUND).toFixed(1)}px, ${(top - ROUND).toFixed(1)}px)`;
  }
}
