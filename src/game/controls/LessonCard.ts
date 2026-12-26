/**
 * THE TUTORIAL ON THE SCREEN: one short line under her quests, out of the way of what she looks at, and something on the
 * screen itself that shows what is meant: a thumb that slides where hers is to, or a ring round the button or the bars it is
 * about. It turns green when she has done it, and is gone.
 *
 * A tap opens it: a little more to read, and the button that skips the tutorial, or outside the one that ends the tips. In the
 * settings both can be had again.
 */
import type { Lessons } from '../lessons/Lessons';
import type { Lesson, Shown } from '../lessons/list';
import { ICONS } from './icons';

/** Points round what is pointed at, and frames between two looks at where that is now: a piece can be moved, and a phone turned. */
const ROUND = 7, LOOKS = 20;
/** Where a thumb looks round, as shares of the screen: right of the ant and above the buttons. */
const SLIDE = { x: 0.7, y: 0.51 } as const;

const RING: ReadonlySet<Shown> = new Set(['eat', 'grab', 'bite', 'call', 'rest', 'fly', 'hop']);
/** With these the button that ends it all shows without a tap. */
const FIRST: ReadonlySet<string> = new Set(['look', 'walk', 'pace']);

export interface LessonCardOptions {
  readonly lessons: Lessons;
  /** The piece of the layout of this id, or null. */
  readonly piece: (id: string) => HTMLElement | null;
  /** She wants to skip the tutorial. */
  readonly onSkip: () => void;
}

export class LessonCard {
  readonly element = document.createElement('div');
  /** The thumb, or the ring. It lies over the whole screen's middle and is put in its place. */
  readonly pointer = document.createElement('div');
  private shown: Lesson | null = null;
  private praised = false;
  private frames = 0;
  private at = '';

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

  /** Once a frame. `free`: nothing else is being said just now. `visits`: she can leave whenever she likes. */
  show(free: boolean, visits = false): void {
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
        (element.querySelector('.lesson-skip') as HTMLElement).textContent = now.quest === undefined ? 'No more tips' : visits ? 'Leave the tutorial' : 'Skip tutorial';
        element.classList.toggle('is-first', FIRST.has(now.id));
        this.open(lessons.reading && !lessons.praised);
      }
    }
    if (now === null || lessons.praised || now.shown === null) {
      if (!pointer.hidden) pointer.hidden = true;
      return;
    }
    if (this.frames++ % LOOKS === 0) this.point(now.shown);
  }

  private point(what: Exclude<Shown, null>): void {
    const { pointer, options: { piece } } = this;
    let box: { left: number; top: number; width: number; height: number } | null;
    if (what === 'look') box = { left: innerWidth * SLIDE.x, top: innerHeight * SLIDE.y, width: 0, height: 0 };
    else {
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
