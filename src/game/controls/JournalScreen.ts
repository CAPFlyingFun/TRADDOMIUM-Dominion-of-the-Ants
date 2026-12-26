/**
 * THE JOURNAL, over the whole screen and dressed like the settings: her quests by whom they are for, and what has added up
 * over all her time here. A tap on a quest tracks it, or lets it go.
 *
 * It is made anew when it is opened and when the host tells of a change while it is, and is empty the rest of the time.
 */
import type { Journal, Layer, MilestoneRow, QuestRow } from '../quest/view';
import { ICONS } from './icons';
import { MOST_PINNED, type Pins } from './pins';
import { countWords } from './QuestTracker';
import { heading, saying } from './widgets';

type TabId = 'story' | 'local' | 'colony' | 'milestones';

/** What she learns for herself is the beginning of her story. */
const TABS: readonly { readonly id: TabId; readonly label: string; readonly layers: readonly Layer[] }[] = [
  { id: 'story', label: 'Story', layers: ['story', 'personal'] },
  { id: 'local', label: 'Local', layers: ['local'] },
  { id: 'colony', label: 'Colony', layers: ['colony'] },
  { id: 'milestones', label: 'Milestones', layers: [] },
];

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
  private tab: TabId = 'story';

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
    const { quests, milestones } = this.journal ?? { quests: [], milestones: [] };
    const of = (tab: (typeof TABS)[number]): readonly QuestRow[] => quests.filter((q) => tab.layers.includes(q.layer));
    const there = TABS.filter((t) => (t.id === 'milestones' ? milestones.length : of(t).length) > 0), open = there.find((t) => t.id === this.tab) ?? there[0];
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
      const all = document.createElement('div');
      all.className = 'journal-miles';
      all.append(...milestones.map(milestone));
      this.page.replaceChildren(saying('Everything you have done in this world. It stays when an ant dies.'), all);
      return;
    }
    const mine = of(open), finished = mine.filter((q) => q.finished), pinned = this.options.pins.shown(quests);
    this.page.replaceChildren(
      ...(finished.length === mine.length ? [] : [saying(this.options.pins.learning ? 'Tap a quest to track it. For now it’s one at a time.' : `Tap a quest to track it, or to let it go. Up to ${MOST_PINNED} at a time.`)]),
      ...mine.filter((q) => !q.finished).map((q) => this.quest(q, pinned.includes(q))),
      ...(finished.length === 0 ? [] : [heading('Finished'), ...finished.map(done)]),
    );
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
  say('.journal-task span', q.task);
  say('.journal-task b', countWords(q));
  say('.journal-xp', `+${q.xp} XP`);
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
  say('small', m.reached === 0 ? '' : `${m.reached} reached`);
  say('b', m.now);
  say('span', m.next === '' ? 'All reached' : `Next: ${m.next}`);
  (row.querySelector('.journal-track > div') as HTMLElement).style.transform = `scaleX(${Math.min(1, Math.max(0, m.share)).toFixed(3)})`;
  return row;
}
