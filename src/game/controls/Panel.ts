/**
 * THE MENU while playing: resume, journal, settings, leave. She stands still while it is
 * up; the world carries on. The journal and the settings are screens of their own
 * (`JournalScreen.ts`, `SettingsScreen.ts`).
 */
import { updateWords, type Updates } from '../app/updates';
import { INFO_CHOICES, type InfoChoice } from '../mine';
import type { Journal } from '../quest/view';
import type { Maps } from '../map/Maps';
import { MapScreen } from '../map/MapScreen';
import { JournalScreen, type JournalOptions } from './JournalScreen';
import { TravelPage, type TravelOptions } from './TravelPage';
import type { Ways } from '../ui/ways';
import { AbilitiesPage, type LoadoutOptions } from './AbilitiesPage';
import { SettingsScreen, type SettingsScreenOptions } from './SettingsScreen';
import { BagPage, type BagOptions } from './BagPage';
import { StatsPage, type StatsOptions } from './StatsPage';
import { pointsWords } from '../life/spending';
import { Choices } from './widgets';

export type { PicturesNow } from './SettingsScreen';

type PanelPage = 'home' | 'bag' | 'journal' | 'stats' | 'abilities' | 'map' | 'settings' | 'travel';

export interface PanelOptions extends Omit<SettingsScreenOptions, 'onBack' | 'onResume'>, Pick<JournalOptions, 'pins' | 'onPinned'>, Pick<TravelOptions, 'onTravel' | 'noTravel'> {
  /** What the big map is drawn from. Left out: there is none. */
  readonly maps?: Maps;
  /** What she can do and has equipped. Left out: there is no page for it. */
  readonly loadout?: LoadoutOptions;
  /** Her numbers and the points she can spend. Left out: there is no page for them. */
  readonly stats?: StatsOptions;
  /** What she has collected. Left out: there is no page for it. */
  readonly bag?: BagOptions;
  /** Whether there is a newer version. */
  readonly updates?: Updates;
  readonly onLeave: () => void;
  readonly onOpen: (open: boolean) => void;
}

export class Panel {
  readonly element = document.createElement('div');
  private readonly settings: SettingsScreen;
  private readonly journal: JournalScreen;
  private readonly travel: TravelPage;
  private readonly map: MapScreen | null;
  private readonly abilities: AbilitiesPage | null;
  private readonly stats: StatsPage | null;
  private readonly bag: BagPage | null;
  private readonly offs: (() => void)[] = [];
  private page: PanelPage = 'home';

  constructor(private readonly options: PanelOptions) {
    const { element } = this;
    element.className = 'panel';
    element.hidden = true;
    element.innerHTML = `
      <section class="panel-home" role="dialog" aria-modal="true" aria-label="Menu">
        <button type="button" class="panel-big panel-resume">Resume</button>
        <button type="button" class="panel-big panel-update" hidden><b></b><small>Your game is saved first</small></button>
        <div class="panel-pair">
          <button type="button" class="panel-big panel-stats">Stats<small></small></button>
          <button type="button" class="panel-big panel-abilities">Abilities</button>
        </div>
        <div class="panel-pair">
          <button type="button" class="panel-big panel-journal" hidden>Journal</button>
          <button type="button" class="panel-big panel-map">Map</button>
        </div>
        <div class="panel-pair">
          <button type="button" class="panel-big panel-bag">Inventory</button>
          <button type="button" class="panel-big panel-settings">Settings</button>
        </div>
        <button type="button" class="panel-big panel-leave">Leave</button>
        <p class="panel-where" hidden></p>
        <span class="panel-version"></span>
      </section>`;
    const find = (name: string): HTMLElement => element.querySelector(`.panel-${name}`) as HTMLElement;
    find('version').textContent = options.version;
    // How much it says of how fast it runs, while she plays.
    const { mine } = options, info = new Choices<InfoChoice>('Performance', INFO_CHOICES, (id) => mine.change({ testInfo: id }));
    find('version').before(info.element);
    info.show(mine.now.testInfo);
    this.offs.push(mine.onChange((s) => info.show(s.testInfo)));
    const { updates } = options;
    if (updates !== undefined) {
      const button = find('update'), tell = (): void => {
        button.hidden = updates.state !== 'ready';
        (button.querySelector('b') as HTMLElement).textContent = updateWords(updates);
      };
      button.addEventListener('click', () => updates.install());
      tell();
      this.offs.push(updates.onChange(tell));
    }
    const ways = { onBack: () => this.turnTo('home'), onResume: () => this.close() };
    this.settings = new SettingsScreen({ ...options, ...ways });
    this.journal = new JournalScreen({ pins: options.pins, onPinned: options.onPinned, ...ways });
    this.travel = new TravelPage({ onTravel: options.onTravel, noTravel: options.noTravel, onResume: ways.onResume });
    this.map = options.maps === undefined ? null : new MapScreen({ maps: options.maps, mine, onTravel: options.onTravel, onResume: ways.onResume });
    this.abilities = options.loadout === undefined ? null : new AbilitiesPage({ ...options.loadout, ...ways });
    this.stats = options.stats === undefined ? null : new StatsPage({ ...options.stats, ...ways });
    this.bag = options.bag === undefined ? null : new BagPage({ ...options.bag, ...ways });
    element.append(this.settings.element, this.journal.element, this.travel.element);
    for (const page of [this.map, this.abilities, this.stats, this.bag]) if (page !== null) element.append(page.element);
    find('stats').hidden = this.stats === null;
    find('stats').addEventListener('click', () => this.turnTo('stats'));
    find('bag').hidden = this.bag === null;
    find('bag').addEventListener('click', () => this.turnTo('bag'));
    find('abilities').hidden = this.abilities === null;
    find('abilities').addEventListener('click', () => this.turnTo('abilities'));
    find('map').hidden = this.map === null;
    find('map').addEventListener('click', () => this.turnTo('map'));

    find('resume').addEventListener('click', () => this.close());
    find('journal').addEventListener('click', () => this.turnTo('journal'));
    find('settings').addEventListener('click', () => this.turnTo('settings'));
    find('leave').addEventListener('click', () => options.onLeave());
    // A tap beside the card goes back to the game.
    element.addEventListener('click', (e) => {
      if (e.target === element) this.close();
    });
    // Without a listener for touches iOS never shows a button as pressed.
    element.addEventListener('touchstart', () => {}, { passive: true });
  }

  /** How often she has looked at where she could travel to. The game may stand still behind a page, so this is counted, and not asked for while it is open. */
  travels = 0;

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  /** Nothing of the game is to be seen behind it. */
  get covers(): boolean {
    return this.isOpen && this.map?.covers === true;
  }

  open(page: PanelPage = 'home'): void {
    if (this.isOpen) return;
    // Shown first: the map has to be laid out to know how large it is.
    this.element.hidden = false;
    this.turnTo(page);
    this.options.onOpen(true);
  }

  /** What an animal of hers can do, and its points. */
  openAnimal(id: string, sharing = false): void {
    this.bag?.turnTo(id, sharing);
    this.open('bag');
  }

  close(): void {
    if (!this.isOpen) return;
    this.settings.show(false);
    this.journal.show(false);
    this.travel.show(false);
    this.map?.show(false);
    this.abilities?.show(false);
    this.stats?.show(false);
    this.bag?.show(false);
    this.element.hidden = true;
    this.options.onOpen(false);
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  /** The map's own key: there it is, and away again. */
  turnMap(): void {
    if (this.map === null) return;
    if (!this.isOpen) this.open('map');
    else if (this.page === 'map') this.close();
    else this.turnTo('map');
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

  /** So many points she could spend now. */
  tellPoints(points: number): void {
    (this.element.querySelector('.panel-stats small') as HTMLElement).textContent = points > 0 ? ` · ${pointsWords(points)}` : '';
  }

  /** Where she could go from here, or null while she isn't at a place to go from. */
  tellWays(ways: Ways | null): void {
    this.travel.tell(ways);
  }

  /** Once a frame. `soon`: it is time to look again at what changes slowly. `worldMs`: how old the world is. */
  pass(dt: number, soon: boolean, worldMs = NaN): void {
    if (!this.isOpen) return;
    this.map?.pass(dt);
    if (!soon) return;
    this.journal.pass(worldMs);
    this.travel.pass();
    this.abilities?.pass();
    this.stats?.pass();
    this.bag?.pass();
  }

  /** Where she lives, in words, or ''. */
  tellHome(words: string): void {
    const where = this.element.querySelector('.panel-where') as HTMLElement;
    where.textContent = `Your home: ${words}`;
    where.hidden = words === '';
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.settings.dispose();
    this.journal.dispose();
    this.travel.dispose();
    this.map?.dispose();
    this.abilities?.dispose();
    this.stats?.dispose();
    this.bag?.dispose();
    this.element.remove();
  }

  private turnTo(page: PanelPage): void {
    if (page === 'travel') this.travels += 1;
    this.page = page;
    (this.element.querySelector('.panel-home') as HTMLElement).hidden = page !== 'home';
    this.settings.show(page === 'settings');
    this.journal.show(page === 'journal');
    this.travel.show(page === 'travel');
    this.map?.show(page === 'map');
    this.abilities?.show(page === 'abilities');
    this.stats?.show(page === 'stats');
    this.bag?.show(page === 'bag');
  }
}
