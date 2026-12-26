/**
 * THE WAY OUT OF THE TUTORIAL ANTHILL: one button, once she has learned it all, and until then nothing. Whoever wants to go
 * before that is asked once. Whoever is only visiting goes back to where she was, and needn't be asked.
 */
import type { SchoolWay } from '../school/contract';

/** How it is with her in there, for the screen. */
export interface SchoolNow {
  /** She has been through it before. */
  readonly visits: boolean;
  /** She has learned all of it, this time. */
  readonly through: boolean;
}

const ASKS = 'Skip the tutorial?', LOSES = 'You go out as the little hatchling you are, without the growth you’d get for finishing. You can come back to it from Settings.';

export class SchoolCard {
  /** The button, under her quests. */
  readonly element = document.createElement('div');
  /** The question, over everything. */
  readonly question = document.createElement('section');
  private now: SchoolNow | null = null;

  constructor(private readonly onWay: (way: SchoolWay) => void) {
    const { element, question } = this;
    element.className = 'hud-out';
    element.hidden = question.hidden = true;
    element.innerHTML = '<p></p><button type="button"></button>';
    question.className = 'hud-ask';
    question.setAttribute('role', 'alertdialog');
    question.setAttribute('aria-label', ASKS);
    question.innerHTML = `<div><h2>${ASKS}</h2><p>${LOSES}</p><button type="button" class="ask-stay">Keep learning</button><button type="button" class="ask-go">Skip it</button></div>`;
    const on = (button: Element | null, does: () => void): void => button?.addEventListener('click', () => {
      // Or a later press of Space on a keyboard would press it again.
      (button as HTMLElement).blur();
      does();
    });
    on(element.querySelector('button'), () => onWay(this.now?.through === true ? 'done' : 'skip'));
    on(question.querySelector('.ask-stay'), () => this.ask(false));
    on(question.querySelector('.ask-go'), () => {
      this.ask(false);
      onWay('skip');
    });
  }

  /** She has pressed Skip, or Leave. */
  skip(): void {
    if (this.now === null) return;
    if (this.now.visits || this.now.through) this.onWay(this.now.through ? 'done' : 'skip');
    else this.ask(true);
  }

  private ask(on: boolean): void {
    this.question.hidden = !on;
  }

  /** Once a frame. Null: she is out in the world. The same object until something in it changes. */
  show(now: SchoolNow | null): void {
    if (now === this.now) return;
    this.now = now;
    if (now === null) this.ask(false);
    const { element } = this;
    element.hidden = now?.through !== true;
    (element.querySelector('p') as HTMLElement).textContent = now?.visits === true ? 'That was all of it. Go back whenever you like.' : 'You’ve learned it all. Stay as long as you like.';
    (element.querySelector('button') as HTMLElement).textContent = now?.visits === true ? 'Go back outside' : 'Go out into the world';
  }
}
