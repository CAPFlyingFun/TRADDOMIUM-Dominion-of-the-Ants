/**
 * WHAT SHE IS AT, under the small map: a line for each quest that stands there, and no more than that. A tap on it opens the
 * journal, the arrow folds it to a small mark and back. It is a piece of the layout like the rest.
 *
 * What the tutorial has to say hangs under it (`LessonCard.ts`, `SchoolCard.ts`), and goes wherever it is put.
 *
 * Its box is as high as one line whatever is in it, and more of them hang out below: a piece that was moved is held by its
 * middle, and would wander as quests come and go.
 */
import type { QuestRow } from '../quest/view';
import { TINTS } from '../guide/aims';
import { ICONS } from './icons';
import { painted } from './painted';
import type { Pins } from './pins';

/** `1 / 3`, or '' where there is only once. */
export const countWords = ({ done, of }: Pick<QuestRow, 'done' | 'of'>): string => (of > 1 ? `${Math.floor(Math.min(done, of))} / ${of}` : '');

/** Something to see while the controls are arranged. */
const SAMPLE: readonly Pick<QuestRow, 'task' | 'done' | 'of' | 'seeks'>[] = [{ task: 'Your quests show here', done: 0, of: 1, seeks: null }];

export class QuestTracker {
  readonly element = document.createElement('div');
  private readonly lines: HTMLElement;
  private readonly fold: HTMLButtonElement;
  private quests: readonly QuestRow[] = [];
  private arranging = false;
  private posing = false;
  private saying = false;

  constructor(private readonly pins: Pins, onOpen: () => void, under?: HTMLElement) {
    const { element } = this;
    element.className = 'hud-quests';
    element.innerHTML = `
      <div class="quests-box">
        <div class="quests-plate"><ul></ul></div>
        <button type="button" class="quests-head" aria-label="Quests. Open the journal"></button>
        <button type="button" class="quests-fold">${ICONS.quest}${ICONS.caret}</button>
      </div>`;
    this.lines = element.querySelector('ul') as HTMLElement;
    this.fold = element.querySelector('.quests-fold') as HTMLButtonElement;
    const head = element.querySelector('.quests-head') as HTMLElement;
    head.addEventListener('click', () => {
      // Or a later press of Space on a keyboard would press it again.
      head.blur();
      onOpen();
    });
    this.fold.addEventListener('click', () => {
      this.fold.blur();
      pins.set({ folded: !pins.folded });
      this.draw();
    });
    if (under !== undefined) element.append(under);
    this.draw();
  }

  /** Something is said under it, so it is there even without a quest. Once a frame. */
  say(on: boolean): void {
    if (on === this.saying) return;
    this.saying = on;
    this.draw();
  }

  /** The ones that stand here now. Called when that has changed, not every frame. */
  show(quests: readonly QuestRow[]): void {
    this.quests = quests;
    this.draw();
  }

  /** While the controls are arranged it is there, open and with something in it, or as it is just now (`examples`). */
  sample(on: boolean, examples = true): void {
    this.arranging = on;
    this.posing = on && examples;
    this.draw();
  }

  private draw(): void {
    const { arranging, posing, quests } = this, folded = this.pins.folded && !posing, rows = arranging && quests.length === 0 ? SAMPLE : quests;
    this.element.classList.toggle('is-absent', arranging && !posing && quests.length === 0);
    this.element.hidden = rows.length === 0 && !this.saying;
    this.element.classList.toggle('is-empty', rows.length === 0);
    this.element.classList.toggle('is-folded', folded);
    this.fold.setAttribute('aria-expanded', String(!folded));
    this.fold.setAttribute('aria-label', folded ? 'Show your quests' : 'Fold your quests away');
    this.lines.replaceChildren(...rows.map((q) => {
      const line = document.createElement('li'), task = document.createElement('span'), count = countWords(q);
      task.textContent = q.task;
      if (q.seeks != null) {
        line.innerHTML = painted(q.seeks.sort);
        line.style.color = TINTS[q.seeks.sort];
      }
      line.append(task);
      if (count !== '') {
        const number = document.createElement('b');
        number.textContent = count;
        line.append(number);
      }
      return line;
    }));
  }
}
