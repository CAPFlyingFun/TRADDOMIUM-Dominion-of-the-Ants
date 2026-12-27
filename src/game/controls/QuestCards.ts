/**
 * TWO CARDS that come by themselves: what she has just finished, for a moment at the top, and what the Queen says to
 * somebody new. Neither stops the game or takes a touch that was meant for it.
 *
 * Time on them goes by the frames, so it stands still while the menu is open.
 */
import type { Journal, MilestoneRow, QuestRow } from '../quest/view';
import { ICONS } from './icons';

/** Seconds a finished quest is shown, how long it takes to go, and the pause before the next one. */
const SHOWN = 3.5, GOING = 0.25, PAUSE = 0.2;
/** Seconds the Queen waits until there is something to be seen, and how long her words stay. */
const AFTER = 1, STAYS = 12;
/** In the tutorial anthill she is brief: what there is to do now shows beside it. */
const BRIEF = 7;

export interface News {
  readonly words: string;
  /** What came of it, or ''. */
  readonly gain: string;
}

/** What a milestone just reached is called: `25 drinks`, `On foot · 10 m`. */
export const reachedWords = ({ title, next }: Pick<MilestoneRow, 'title' | 'next'>): string => (title.includes(' ') ? `${title} · ${next}` : `${next} ${title.toLowerCase()}`);

/** What was finished between one journal and the next. */
export function newsOf(before: Journal, now: Journal): readonly News[] {
  const out: News[] = [];
  for (const q of now.quests) {
    if (q.finished && before.quests.some((b) => b.id === q.id && !b.finished)) out.push({ words: q.title, gain: q.xp > 0 ? `+${q.xp} XP` : '' });
  }
  for (const m of now.milestones) {
    const was = before.milestones.find((b) => b.id === m.id);
    if (was !== undefined && m.reached > was.reached && was.next !== '') out.push({ words: `Milestone: ${reachedWords(was)}`, gain: '' });
  }
  return out;
}

export class DoneCard {
  readonly element = document.createElement('div');
  private readonly waiting: News[] = [];
  /** Seconds since the one that is up came, or below 0: none is. */
  private age = -1;

  constructor() {
    this.element.className = 'hud-done';
    this.element.hidden = true;
    this.element.setAttribute('role', 'status');
    this.element.innerHTML = `${ICONS.check}<strong></strong><span></span>`;
  }

  tell(news: readonly News[]): void {
    this.waiting.push(...news);
  }

  /** Once a frame. */
  pass(seconds: number): void {
    const { element } = this;
    if (this.age < 0) {
      const next = this.waiting.shift();
      if (next === undefined) return;
      (element.querySelector('strong') as HTMLElement).textContent = next.words;
      (element.querySelector('span') as HTMLElement).textContent = next.gain;
      element.classList.remove('is-going');
      element.hidden = false;
      this.age = 0;
      return;
    }
    const was = this.age;
    this.age += seconds;
    if (was < SHOWN && this.age >= SHOWN) element.classList.add('is-going');
    if (this.age >= SHOWN + GOING) element.hidden = true;
    if (this.age >= SHOWN + GOING + PAUSE) this.age = -1;
  }
}

/** To somebody who has just hatched, and to one who has been here longer than there were quests. */
const HELLO = { newborn: 'Welcome, little one. We need every one of you.', known: 'There you are. I have work for you.' } as const;
/** When all is learned in the tutorial anthill, and on the other side of it, however she came there. */
export const QUEEN_SAYS = Object.freeze({
  goodbye: 'You’re ready, little one. The world is waiting, and wherever you go, you’re one of us.',
  done: 'Look at you, how you’ve grown! This nest is your home now. Come back whenever you like.',
  skipped: 'So small, and off already? Then be careful out there. This nest is your home.',
});

export class QueenCard {
  readonly element = document.createElement('button');
  private left = 0;
  private stays = STAYS;

  constructor() {
    const { element } = this;
    element.type = 'button';
    element.className = 'hud-queen';
    element.hidden = true;
    element.innerHTML = '<p><small>The Queen</small><span></span></p><div><strong></strong><span></span></div>';
    element.addEventListener('click', () => {
      element.blur();
      this.hush();
    });
  }

  /** What she was saying is of no more use. */
  hush(): void {
    this.left = 0;
    this.element.hidden = true;
  }

  /** `first`: the first thing she is to do, if there is any. */
  speak(newborn: boolean, first: QuestRow | null): void {
    const { element } = this, find = (what: string): HTMLElement => element.querySelector(what) as HTMLElement;
    find('p > span').textContent = HELLO[newborn ? 'newborn' : 'known'];
    find('div').hidden = first === null;
    find('strong').textContent = first?.title ?? '';
    find('div > span').textContent = first?.task ?? '';
    this.left = AFTER + (this.stays = STAYS);
  }

  /** Only a few words. `after`: seconds until then. */
  say(words: string, after = AFTER): void {
    const { element } = this;
    (element.querySelector('p > span') as HTMLElement).textContent = words;
    (element.querySelector('div') as HTMLElement).hidden = true;
    element.hidden = true;
    this.left = after + (this.stays = STAYS);
  }

  /** What is next, and why an ant would do that. She waits until what is finished has been said, or `after` seconds. */
  tell({ why, title, task, intro }: QuestRow, after = SHOWN): void {
    const { element } = this, find = (what: string): HTMLElement => element.querySelector(what) as HTMLElement;
    find('p > span').textContent = why;
    find('div').hidden = false;
    find('strong').textContent = title;
    find('div > span').textContent = task;
    element.hidden = true;
    this.left = after + (this.stays = intro ? BRIEF : STAYS);
  }

  /** She has nothing to say, or has said it. */
  get silent(): boolean {
    return this.left <= 0;
  }

  /** Once a frame. */
  pass(seconds: number): void {
    if (this.left <= 0) return;
    this.left -= seconds;
    const up = this.left > 0 && this.left <= this.stays;
    if (this.element.hidden === up) this.element.hidden = !up;
  }
}
