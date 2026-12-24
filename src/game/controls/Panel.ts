/**
 * THE MENU while playing: resume, settings, leave. She stands still while it is
 * up; the world carries on. The settings are a screen of their own
 * (`SettingsScreen.ts`).
 */
import { SettingsScreen, type SettingsScreenOptions } from './SettingsScreen';

export type { PicturesNow } from './SettingsScreen';

export interface PanelOptions extends Omit<SettingsScreenOptions, 'onBack' | 'onResume'> {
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

  constructor(private readonly options: PanelOptions) {
    const { element } = this;
    element.className = 'panel';
    element.hidden = true;
    element.innerHTML = `
      <section class="panel-home" role="dialog" aria-modal="true" aria-label="Menu">
        <button type="button" class="panel-big panel-resume">Resume</button>
        <button type="button" class="panel-big panel-settings">Settings</button>
        <button type="button" class="panel-big panel-leave">Leave</button>
        <div class="panel-foot">
          <button type="button" class="panel-switch" role="switch"><i></i>Test info</button>
          <span class="panel-version"></span>
        </div>
      </section>`;
    const find = (name: string): HTMLElement => element.querySelector(`.panel-${name}`) as HTMLElement;
    find('version').textContent = options.version;
    const test = find('switch');
    this.settings = new SettingsScreen({ ...options, onBack: () => this.turnTo('home'), onResume: () => this.close() });
    element.append(this.settings.element);

    find('resume').addEventListener('click', () => this.close());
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

  open(): void {
    if (this.isOpen) return;
    this.turnTo('home');
    this.element.hidden = false;
    this.options.onOpen(true);
  }

  close(): void {
    if (!this.isOpen) return;
    this.settings.show(false);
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

  dispose(): void {
    this.settings.dispose();
    this.element.remove();
  }

  private turnTo(page: 'home' | 'settings'): void {
    (this.element.querySelector('.panel-home') as HTMLElement).hidden = page !== 'home';
    this.settings.show(page === 'settings');
  }
}
