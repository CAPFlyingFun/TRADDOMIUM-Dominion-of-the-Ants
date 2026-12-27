/**
 * THE TUTORIAL ON THE SCREEN: one short line under her quests, out of the way of what she looks at, and something on the
 * screen itself that shows what is meant: a thumb that slides where hers is to, or a ring round the button or the bars it is
 * about. It turns green when she has done it, and is gone.
 *
 * A tap opens it: a little more to read, and the button that skips the tutorial, or outside the one that ends the tips. In the
 * settings both can be had again.
 */
import { screenHigh } from '../app/fullScreen';
import type { Lessons } from '../lessons/Lessons';
import type { Lesson, Shown } from '../lessons/list';
import { Beside, boxesOf, BUTTONS } from './beside';
import type { SchoolNow } from './SchoolCard';
import { ICONS } from './icons';

/** Points round what is pointed at, and frames between two looks at where that is now: a piece can be moved, and a phone turned. */
const ROUND = 7, LOOKS = 20;
/** Where a thumb looks round: on what glass is free right of the ant, so far down as a share of the screen. It needs so many points for itself, goes so far to either side at the most, and stays so far from her. */
const SLIDE = { y: 0.62, thumb: 26, far: 48, ant: 34, to: 0.86 } as const;
/** What may stand there. */
const PIECES = ['map', 'quests', ...BUTTONS] as const;

const RING: ReadonlySet<Shown> = new Set(['eat', 'grab', 'bite', 'grip', 'call', 'rest', 'reserve', 'fly', 'hop']);
/** With these the button that ends it all shows without a tap. */
const FIRST: ReadonlySet<string> = new Set(['look', 'walk', 'pace']);

export interface LessonCardOptions {
  readonly lessons: Lessons;
  /** The piece of the layout of this id, or null. */
  readonly piece: (id: string) => HTMLElement | null;
  /** She has the hotbar, and so other buttons than one for each thing. */
  readonly bar?: () => boolean;
  /** What is written on the key for the little menu while there is no button for it to see, or ''. */
  readonly moreKey?: () => string;
  /** She wants to skip the tutorial. */
  readonly onSkip: () => void;
}

export class LessonCard {
  readonly element = document.createElement('div');
  /** The thumb, or the ring. It lies over the whole screen's middle and is put in its place. */
  readonly pointer = document.createElement('div');
  private shown: Lesson | null = null;
  private praised = false;
  private bar = false;
  private key = '';
  private school: SchoolNow | null = null;
  private frames = 0;
  private at = '';
  private readonly beside: Beside;

  constructor(private readonly options: LessonCardOptions) {
    const { element, pointer } = this, { lessons } = options;
    this.beside = new Beside(element, options.piece);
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
      if (this.shown?.quest !== undefined) {
        this.open(false);
        options.onSkip();
        return;
      }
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

  /** Once a frame. `free`: nothing else is being said just now. `school`: how it is with her in the tutorial anthill. */
  show(free: boolean, school: SchoolNow | null = null): void {
    const { element, pointer, options: { lessons } } = this, now = free ? lessons.now : null, bar = this.options.bar?.() === true, key = this.options.moreKey?.() ?? '';
    if (now !== this.shown || bar !== this.bar || key !== this.key || lessons.praised !== this.praised || school !== this.school) {
      this.shown = now;
      this.bar = bar;
      this.key = key;
      this.school = school;
      this.praised = lessons.praised;
      this.frames = 0;
      this.at = '';
      element.hidden = now === null;
      element.classList.toggle('is-done', now !== null && lessons.praised);
      if (now !== null) {
        (element.querySelector('span') as HTMLElement).textContent = ((bar ? now.bar?.words : undefined) ?? now.words).replace('Tap •••', key === '' ? '$&' : `Press ${key}`);
        (element.querySelector('p') as HTMLElement).textContent = (bar ? now.bar?.more : undefined) ?? now.more;
        const skip = element.querySelector('.lesson-skip') as HTMLElement;
        skip.textContent = now.quest === undefined ? 'No more tips' : school?.visits === true ? 'Leave the tutorial' : 'Skip tutorial';
        // Out of the tutorial anthill only where the world lets her go.
        skip.hidden = now.quest !== undefined && school?.mayGo !== true;
        element.classList.toggle('is-first', FIRST.has(now.id));
        this.open(lessons.reading && !lessons.praised);
      }
    }
    const looks = this.frames++ % LOOKS === 0;
    if (now !== null && looks) this.beside.look();
    const what = (bar ? now?.bar?.shown : undefined) ?? now?.shown ?? null;
    if (now === null || lessons.praised || what === null) {
      if (!pointer.hidden) pointer.hidden = true;
      return;
    }
    if (looks) this.point(what);
  }

  /** The free glass to the right of her: its middle, and how far a thumb can go to either side of that. */
  private glass(): { x: number; y: number; far: number } {
    const { y: down, thumb, far, ant, to: most } = SLIDE, y = screenHigh() * down, from = innerWidth / 2 + ant;
    let to = innerWidth * most;
    for (const b of [...boxesOf(this.options.piece, PIECES), this.element.getBoundingClientRect()]) if (b.left > from && b.top < y + thumb && b.bottom > y - thumb) to = Math.min(to, b.left);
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
