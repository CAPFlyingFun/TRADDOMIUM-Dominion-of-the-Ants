/**
 * THE JOURNAL, over the whole screen and dressed like the settings: her quests by whom they are for, those that come again, and what has added up
 * over all her time here. A tap on a quest tracks it, or lets it go.
 *
 * WHAT COMES AGAIN has a page of its own (`quest/rounds.ts`): what her nest asks for just now, what the region she is in asks for, how long until there are
 * new ones, and below them whatever she has begun before and is still at.
 *
 * It is made anew when it is opened and when the host tells of a change while it is, and is empty the rest of the time.
 */
import type { BoardRow, Journal, Layer, MilestoneRow, QuestRow } from '../quest/view';
import { inWords } from '../quest/words';
import { ICONS } from './icons';
import { MOST_PINNED, type Pins } from './pins';
import { countWords } from './QuestTracker';
import { heading, saying } from './widgets';

type TabId = 'story' | 'local' | 'colony' | 'again' | 'milestones';

/** What she learns for herself is the beginning of her story. */
const TABS: readonly { readonly id: TabId; readonly label: string; readonly layers: readonly Layer[] }[] = [
  { id: 'story', label: 'Story', layers: ['story', 'personal'] },
  { id: 'local', label: 'Local', layers: ['local'] },
  { id: 'colony', label: 'Colony', layers: ['colony'] },
  { id: 'again', label: 'Repeatable', layers: [] },
  { id: 'milestones', label: 'Achievements', layers: [] },
];

const NOTHING: Journal = { quests: [], milestones: [] };
const LEARN_FIRST = 'Finish your first quests, and there will be new work for you here every half hour.';
/** How long until there are new ones. */
const turnWords = (ms: number): string => (ms >= 0 ? `New ones in ${inWords('seconds', Math.ceil(ms / 1000))}` : '');

export interface JournalOptions {
  readonly pins: Pins;
  /** Another quest stands on the screen, or one less. */
  readonly onPinned: () => void;
  readonly onBack: () => void;
  readonly onResume: () => void;
}

export class JournalScreen {
  readonly element = document.createElement('section');
  private readonly tabs: HTMLElement;
  private readonly page: HTMLElement;
  private journal: Journal | null = null;
  /** The page she has turned to, or null: the first with something to do on it. */
  private tab: TabId | null = null;
  /** Where it says how long until there are new ones, and how old the world was when that was looked at last. */
  private clocks: { readonly element: HTMLElement; readonly turnsAt: number }[] = [];
  private worldMs = NaN;

  constructor(private readonly options: JournalOptions) {
    const { element } = this;
    element.className = 'set journal';
    element.hidden = true;
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-modal', 'true');
    element.setAttribute('aria-label', 'Journal');
    element.innerHTML = `
      <header class="set-head">
        <button type="button" class="set-back">Back</button>
        <h2>Journal</h2>
        <button type="button" class="set-resume">Resume</button>
      </header>
      <div class="set-tabs" role="tablist" aria-orientation="vertical"></div>
      <div class="set-pages"><div class="set-page journal-page" id="journal-page" role="tabpanel"></div></div>`;
    this.tabs = element.querySelector('.set-tabs') as HTMLElement;
    this.page = element.querySelector('.journal-page') as HTMLElement;
    (element.querySelector('.set-back') as HTMLElement).addEventListener('click', () => options.onBack());
    (element.querySelector('.set-resume') as HTMLElement).addEventListener('click', () => options.onResume());
  }

  get empty(): boolean {
    return this.journal === null || this.journal.quests.length + this.journal.milestones.length === 0;
  }

  show(on: boolean): void {
    this.element.hidden = !on;
    if (on) this.draw();
    else {
      this.tabs.replaceChildren();
      this.page.replaceChildren();
      this.clocks = [];
    }
  }

  /** A few times a second while the menu is open. */
  pass(worldMs: number): void {
    this.worldMs = worldMs;
    for (const { element, turnsAt } of this.clocks) {
      const words = turnWords(turnsAt - worldMs);
      if (element.textContent !== words) element.textContent = words;
    }
  }

  /** Something in it has changed. */
  tell(journal: Journal | null): void {
    this.journal = journal;
    if (!this.element.hidden) this.draw();
  }

  dispose(): void {
    this.element.remove();
  }

  private draw(): void {
    const { quests, milestones, boards } = this.journal ?? NOTHING;
    const of = ({ id, layers }: (typeof TABS)[number]): readonly QuestRow[] => quests.filter((q) => (q.again === undefined ? layers.includes(q.layer) : id === 'again'));
    const there = TABS.filter((t) => (t.id === 'milestones' ? milestones.length > 0 : of(t).length > 0 || (t.id === 'again' && boards !== undefined)));
    const open = there.find((t) => t.id === this.tab) ?? there.find((t) => of(t).some((q) => !q.finished)) ?? there[0];
    this.clocks = [];
    this.tabs.replaceChildren(...there.map((t) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.id = `journal-${t.id}`;
      button.textContent = t.label;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', String(t === open));
      button.setAttribute('aria-controls', 'journal-page');
      button.addEventListener('click', () => {
        this.tab = t.id;
        this.draw();
        (this.element.querySelector('.set-pages') as HTMLElement).scrollTop = 0;
      });
      return button;
    }));
    if (open === undefined) {
      this.page.replaceChildren(saying('Nothing in here yet.'));
      return;
    }
    this.page.setAttribute('aria-labelledby', `journal-${open.id}`);
    if (open.id === 'milestones') {
      const groups = [...new Set(milestones.map((m) => m.group))];
      this.page.replaceChildren(saying('Everything you have done in this world. It stays when an ant dies.'), ...groups.flatMap((group) => {
        const all = document.createElement('div');
        all.className = 'journal-miles';
        all.append(...milestones.filter((m) => m.group === group).map(milestone));
        return [heading(group), all];
      }));
      return;
    }
    const mine = of(open), finished = mine.filter((q) => q.finished), pinned = this.options.pins.shown(quests);
    const how = finished.length === mine.length ? [] : [saying(this.options.pins.learning ? 'Tap a quest to track it. For now it’s one at a time.' : `Tap a quest to track it, or to let it go. Up to ${MOST_PINNED} at a time.`)];
    if (open.id === 'again') this.page.replaceChildren(...(boards?.length === 0 && mine.length === 0 ? [saying(LEARN_FIRST)] : [...how, ...this.again(mine, boards ?? [], pinned)]));
    else {
      this.page.replaceChildren(
        ...how,
        ...mine.filter((q) => !q.finished).map((q) => this.quest(q, pinned.includes(q))),
        ...(finished.length === 0 ? [] : [heading('Finished'), ...finished.map(done)]),
      );
    }
    this.pass(this.worldMs);
  }

  /** One board after the other, what is still open first, and then what is from before. */
  private again(mine: readonly QuestRow[], boards: readonly BoardRow[], pinned: readonly QuestRow[]): HTMLElement[] {
    const rows = (some: readonly QuestRow[]): HTMLElement[] => [...some.filter((q) => !q.finished).map((q) => this.quest(q, pinned.includes(q))), ...some.filter((q) => q.finished).map(done)];
    const late = mine.filter((q) => q.again?.late === true);
    return [
      ...boards.flatMap((board) => [this.boardHead(board), ...rows(mine.filter((q) => q.layer === board.layer && q.again?.late !== true)), ...(board.full ? [saying('That’s all there is to be earned here for now.')] : [])]),
      ...(late.length === 0 ? [] : [heading('Begun earlier'), ...rows(late)]),
    ];
  }

  private boardHead({ title, place, turnsAt }: BoardRow): HTMLElement {
    const head = document.createElement('div'), where = document.createElement('span'), clock = document.createElement('b');
    head.className = 'journal-board';
    where.textContent = place;
    head.append(heading(title), where, clock);
    this.clocks.push({ element: clock, turnsAt });
    return head;
  }

  private quest(q: QuestRow, pinned: boolean): HTMLElement {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'journal-quest';
    row.setAttribute('aria-pressed', String(pinned));
    row.innerHTML = `<strong></strong><em></em><span class="journal-task"><span></span><b></b></span><span class="journal-xp"></span><i>${ICONS.pin}<small></small></i>`;
    fill(row, q);
    (row.querySelector('i small') as HTMLElement).textContent = pinned ? 'Tracked' : 'Track';
    row.addEventListener('click', () => {
      this.options.pins.toggle(q.id, this.journal?.quests ?? []);
      this.options.onPinned();
      const at = [...this.page.querySelectorAll('.journal-quest')].indexOf(row);
      this.draw();
      this.page.querySelectorAll<HTMLElement>('.journal-quest')[at]?.focus({ preventScroll: true });
    });
    return row;
  }
}

function fill(row: HTMLElement, q: QuestRow): void {
  const say = (what: string, words: string): void => {
    (row.querySelector(what) as HTMLElement).textContent = words;
  };
  say('strong', q.title);
  say('em', `“${q.why}”`);
  // One that is learned bit by bit has all of its steps here, also to read up on once she is through with it.
  say('.journal-task span', q.steps === undefined ? q.task : 'What to do');
  if (q.steps !== undefined) {
    const steps = document.createElement('ol');
    steps.className = 'journal-steps';
    for (const { words, done: isDone } of q.steps) {
      const step = document.createElement('li');
      step.textContent = words;
      step.classList.toggle('is-done', isDone);
      steps.append(step);
    }
    (row.querySelector('.journal-task') as HTMLElement).append(steps);
  }
  say('.journal-task b', countWords(q));
  const { again } = q;
  // At the highest level there is nothing left to learn.
  say('.journal-xp', again === undefined || q.xp > 0 ? `+${q.xp.toLocaleString('en-US')} XP` : '');
  if (again === undefined) return;
  row.classList.add('is-again');
  const small = (what: string, words: string): void => {
    const element = document.createElement('small');
    element.textContent = words;
    (row.querySelector(what) as HTMLElement).append(element);
  };
  small('strong', again.late ? `${again.kind} · ${again.place}` : again.kind);
  if (q.xp > 0 && !q.finished) small('.journal-xp', `${again.share}% of a level`);
}

function done(q: QuestRow): HTMLElement {
  const row = document.createElement('div');
  row.className = 'journal-quest is-finished';
  row.innerHTML = `<strong></strong><em></em><span class="journal-task"><span></span><b></b></span><span class="journal-xp"></span><i>${ICONS.check}</i>`;
  fill(row, q);
  return row;
}

function milestone(m: MilestoneRow): HTMLElement {
  const row = document.createElement('div');
  row.className = 'journal-mile';
  row.innerHTML = '<strong></strong><small></small><div class="journal-track"><div></div></div><b></b><span></span>';
  const say = (what: string, words: string): void => {
    (row.querySelector(what) as HTMLElement).textContent = words;
  };
  say('strong', m.title);
  say('small', `${m.reached} / ${m.of}`);
  say('b', m.now);
  say('span', m.next === '' ? 'All reached' : `Next: ${m.next}`);
  (row.querySelector('.journal-track > div') as HTMLElement).style.transform = `scaleX(${Math.min(1, Math.max(0, m.share)).toFixed(3)})`;
  return row;
}
