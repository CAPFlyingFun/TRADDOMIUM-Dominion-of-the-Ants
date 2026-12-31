/**
 * "BEN WANTS TO BORROW HOPPER": the question of another player to the owner of an animal (`own/Requests.ts`), where the card of a newly won animal comes as well (`WonCard.ts`). `No` is one tap. `Yes` turns it over: there she takes out what she doesn't want to lend, and the
 * next tap says for how long. It stops nothing, and is gone when the time for an answer is up: the host sees to that.
 */
import { OWNING, TAKEN_BACK, type Right, type Spell } from '../own/contract';
import { rightsWords } from '../own/words';
import { ICONS } from './icons';

/** One of them, in words. */
export interface Question {
  readonly no: number;
  /** The animal, by its name in the world, and what it is called. */
  readonly it: string;
  readonly called: string;
  readonly by: string;
  readonly what: readonly Right[];
  /** What is left of the time to answer, 0..1. */
  readonly left: number;
}
/** What she says to it. */
export interface Answer {
  readonly yes: boolean;
  readonly minutes?: Spell;
  readonly what?: readonly Right[];
}

const SHORT: Readonly<Partial<Record<Right, string>>> = { command: 'Command', feed: 'Feed', deposit: 'Put in', withdraw: 'Take out', heal: 'Heal', ride: 'Ride', steer: 'Control', train: 'Points', name: 'Rename' };
const LEAVES = 'leaves';

export class AskedCard {
  readonly element = document.createElement('section');
  private now: Question | null = null;
  /** What she lends of it, once she has said yes. Null: she hasn't yet. */
  private lends: Set<Right> | null = null;
  /** Those that are answered, until the host has heard it. */
  private readonly done = new Set<number>();

  constructor(private readonly onSays: (question: Question, answer: Answer) => void) {
    const { element } = this, lengths = OWNING.asks.lengths.map((m) => `<button type="button" data-min="${m}">${m} min</button>`).join('');
    element.className = 'hud-won hud-asked';
    element.hidden = true;
    element.setAttribute('role', 'alertdialog');
    element.innerHTML = `<i>${ICONS.bond}</i><small></small><strong></strong><span></span><div class="won-keeps asked-first"><button type="button" data-says="no">No</button><button type="button" class="won-keep" data-says="yes">Yes</button></div>
      <div class="won-keeps asked-what"></div><div class="won-keeps asked-long">${lengths}<button type="button" data-min="${LEAVES}">Until they leave</button></div><div class="won-keeps asked-long"><button type="button" data-min="${TAKEN_BACK}">Until I take it back</button><button type="button" data-says="no">No</button></div><u class="asked-left"><b></b></u>`;
    element.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button'), { now } = this;
      if (b === null || now === null) return;
      const { min, says, right } = b.dataset;
      if (says === 'no') this.answers(now, { yes: false });
      else if (says === 'yes') {
        this.lends = new Set(now.what);
        this.shows(now);
      } else if (right !== undefined && this.lends !== null) {
        if (!this.lends.delete(right as Right)) this.lends.add(right as Right);
        this.shows(now);
      } else if (min !== undefined && this.lends !== null && this.lends.size > 0) {
        this.answers(now, { yes: true, minutes: min === LEAVES ? null : min === TAKEN_BACK ? TAKEN_BACK : Number(min), what: now.what.filter((w) => this.lends?.has(w)) });
      }
    });
  }

  private answers(now: Question, answer: Answer): void {
    this.done.add(now.no);
    this.show(null);
    this.onSays(now, answer);
  }

  /** Once a frame, while nothing is in front of it. True: it is on, and whatever else there is to say waits. */
  pass(all: readonly Question[]): boolean {
    for (const no of this.done) if (!all.some((q) => q.no === no)) this.done.delete(no);
    // The one she is at stays, whatever else is asked meanwhile.
    this.show(all.find((q) => q.no === this.now?.no) ?? all.find((q) => !this.done.has(q.no)) ?? null);
    return this.now !== null;
  }

  private show(to: Question | null): void {
    const { element, now } = this;
    if (to !== null && to.no !== now?.no) {
      this.lends = null;
      this.shows(to);
    }
    if (to !== null) (element.querySelector('.asked-left b') as HTMLElement).style.transform = `scaleX(${Math.min(1, Math.max(0, to.left)).toFixed(3)})`;
    if (element.hidden !== (to === null)) element.hidden = to === null;
    this.now = to;
  }

  private shows(q: Question): void {
    const { element, lends } = this, say = (tag: string, words: string): void => { (element.querySelector(tag) as HTMLElement).textContent = words; };
    say('small', lends === null ? `${q.by} wants to borrow` : `What can ${q.by} do with`);
    say('strong', q.called);
    say('span', lends === null ? `To ${rightsWords(q.what)}. It stays yours` : '');
    element.setAttribute('aria-label', `${q.by} wants to borrow ${q.called}`);
    element.classList.toggle('is-lending', lends !== null);
    (element.querySelector('.asked-what') as HTMLElement).innerHTML = lends === null ? '' : q.what.map((w) => `<button type="button" role="switch" aria-checked="${lends.has(w)}" data-right="${w}">${SHORT[w] ?? rightsWords([w])}</button>`).join('');
    for (const b of element.querySelectorAll<HTMLButtonElement>('[data-min]')) b.disabled = lends !== null && lends.size === 0;
  }
}
