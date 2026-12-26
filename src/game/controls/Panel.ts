/**
 * THE MENU while playing: resume, journal, settings, leave. She stands still while it is
 * up; the world carries on. The journal and the settings are screens of their own
 * (`JournalScreen.ts`, `SettingsScreen.ts`).
 */
import type { Journal } from '../quest/view';
import { JournalScreen, type JournalOptions } from './JournalScreen';
import { TravelPage, type TravelOptions } from './TravelPage';
import type { Ways } from '../ui/ways';
import { SettingsScreen, type SettingsScreenOptions } from './SettingsScreen';

export type { PicturesNow } from './SettingsScreen';

type PanelPage = 'home' | 'journal' | 'settings' | 'travel';

export interface PanelOptions extends Omit<SettingsScreenOptions, 'onBack' | 'onResume'>, Pick<JournalOptions, 'pins' | 'onPinned'>, Pick<TravelOptions, 'onTravel'> {
  readonly onLeave: () => void;
  readonly onOpen: (open: boolean) => void;
}

const TEST_KEY = 'dominion.testInfo';

function readTestInfo(): boolean {
  try {
    return localStorage.getItem(TEST_KEY) === '1';
  } catch {
    return false;
  }
}

export class Panel {
  readonly element = document.createElement('div');
  testInfo = readTestInfo();
  private readonly settings: SettingsScreen;
  private readonly journal: JournalScreen;
  private readonly travel: TravelPage;

  constructor(private readonly options: PanelOptions) {
    const { element } = this;
    element.className = 'panel';
    element.hidden = true;
    element.innerHTML = `
      <section class="panel-home" role="dialog" aria-modal="true" aria-label="Menu">
        <button type="button" class="panel-big panel-resume">Resume</button>
        <button type="button" class="panel-big panel-journal" hidden>Journal</button>
        <button type="button" class="panel-big panel-settings">Settings</button>
        <button type="button" class="panel-big panel-leave">Leave</button>
        <p class="panel-where" hidden></p>
        <div class="panel-foot">
          <button type="button" class="panel-switch" role="switch"><i></i>Test info</button>
          <span class="panel-version"></span>
        </div>
      </section>`;
    const find = (name: string): HTMLElement => element.querySelector(`.panel-${name}`) as HTMLElement;
    find('version').textContent = options.version;
    const test = find('switch');
    const ways = { onBack: () => this.turnTo('home'), onResume: () => this.close() };
    this.settings = new SettingsScreen({ ...options, ...ways });
    this.journal = new JournalScreen({ pins: options.pins, onPinned: options.onPinned, ...ways });
    this.travel = new TravelPage({ onTravel: options.onTravel, onResume: ways.onResume });
    element.append(this.settings.element, this.journal.element, this.travel.element);

    find('resume').addEventListener('click', () => this.close());
    find('journal').addEventListener('click', () => this.turnTo('journal'));
    find('settings').addEventListener('click', () => this.turnTo('settings'));
    find('leave').addEventListener('click', () => options.onLeave());
    const showTest = (): void => test.setAttribute('aria-checked', String(this.testInfo));
    showTest();
    test.addEventListener('click', () => {
      this.testInfo = !this.testInfo;
      showTest();
      try {
        localStorage.setItem(TEST_KEY, this.testInfo ? '1' : '0');
      } catch {
        // Storage can be off or full. The switch works until the game is closed.
      }
    });
    // A tap beside the card goes back to the game.
    element.addEventListener('click', (e) => {
      if (e.target === element) this.close();
    });
    // Without a listener for touches iOS never shows a button as pressed.
    element.addEventListener('touchstart', () => {}, { passive: true });
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  open(page: PanelPage = 'home'): void {
    if (this.isOpen) return;
    this.turnTo(page);
    this.element.hidden = false;
    this.options.onOpen(true);
  }

  close(): void {
    if (!this.isOpen) return;
    this.settings.show(false);
    this.journal.show(false);
    this.travel.show(false);
    this.element.hidden = true;
    this.options.onOpen(false);
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  /** How fast the game is just now, for the top of the settings, and what it is busy with, or ''. */
  tell(fps: number, slowest: number, busy: string): void {
    if (this.isOpen) this.settings.tell(fps, slowest, busy);
  }

  /** Her quests and milestones have changed. */
  tellJournal(journal: Journal | null): void {
    this.journal.tell(journal);
    (this.element.querySelector('.panel-journal') as HTMLElement).hidden = this.journal.empty;
  }

  /** Where she could go from here, or null while she isn't at a place to go from. */
  tellWays(ways: Ways | null): void {
    this.travel.tell(ways);
  }

  /** Where she lives, in words, or ''. */
  tellHome(words: string): void {
    const where = this.element.querySelector('.panel-where') as HTMLElement;
    where.textContent = `Your home: ${words}`;
    where.hidden = words === '';
  }

  dispose(): void {
    this.settings.dispose();
    this.journal.dispose();
    this.travel.dispose();
    this.element.remove();
  }

  private turnTo(page: PanelPage): void {
    (this.element.querySelector('.panel-home') as HTMLElement).hidden = page !== 'home';
    this.settings.show(page === 'settings');
    this.journal.show(page === 'journal');
    this.travel.show(page === 'travel');
  }
}
