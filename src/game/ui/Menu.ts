/**
 * THE WAY IN, after Joshua's flow of 2026-12-31: title, map, how to play, which world or room, which creature, or a new one and
 * her nest, and then into the world. One question on each page, and each page leads to the next with one tap. Her saves and
 * the same settings as in the game (`MenuSettings.ts`) are here too.
 *
 * Plain DOM. It shows what `Roster` knows, changes that when she says so, and hands back whom she wants to play and where. It
 * starts nothing itself and talks to nobody: not before the button that enters the world is there a connection, and for a
 * world of her own there never is one. `Stage` is the ant on her log behind it (`menu/Showcase.ts`); without one the painting stays.
 *
 * All sizes go by one unit, `--u`, which is a point on the phone it was drawn for (932 by 430), so it looks the same on any.
 */
import { ANT_KINDS, type AntKindId } from '../ants/kinds';
import { lookOf, type LookId } from '../ants/looks';
import { FIRST_SPECIES, GROUP_IDS, GROUPS, SPECIES, speciesIn, type GroupId, type SpeciesId } from '../ants/species';
import { strengthsHtml } from '../ants/strengths';
import { MOST_WORLDS, NAME_LONG } from '../app/limits';
import { mostIn, placeKey, samePlace, shelfName, type Character, type Place, type Roster } from '../app/roster';
import { FIRST_WORLD } from '../app/savedGame';
import { shelfOf } from '../app/shelf';
import { updateWords, type Updates } from '../app/updates';
import { ICONS } from '../controls/icons';
import { FIRST_HOME } from '../nest/catalog';
import { HatchPage, type HatchOptions } from './HatchPage';
import { MenuSettings } from './MenuSettings';
import './menu/menu.css';
import { MENU_ICONS } from './menu/icons';
import { MAPS } from './menu/maps';
import { isFull, listed, pingWords, RULES, SERVER_SORTS, type ServerInfo, type ServerRules, type ServerSort } from './menu/servers';
import type { Act, Showcase } from './menu/Showcase';
import { growthOf, homeOfHer, levelWords, metersOf, speciesWords, stageWords } from './menu/words';
import { OUTLINE_PATH, OUTLINE_VIEW } from './IslandMap';
import { counted, homeWords } from './placeNames';

export interface Choice {
  readonly place: Place;
  /** Her player id there. */
  readonly id: string;
  readonly name: string;
  readonly kind: AntKindId;
  readonly speciesId: SpeciesId;
  readonly look: LookId;
  /** The nest she will live in, by name. One who goes on with a life there keeps her own. */
  readonly nest: string;
}

export type Stage = Pick<Showcase, 'show' | 'turn' | 'zoom' | 'light' | 'step' | 'resize' | 'dispose' | 'act' | 'side'>;

export interface MenuOptions {
  readonly version: string;
  readonly roster: Roster;
  /** False until the game's server exists: rooms then say so. */
  readonly online: boolean;
  readonly onChoose: (choice: Choice) => void;
  /** The public servers there are. Left out: there are none yet, and the menu says so. */
  readonly servers?: readonly ServerInfo[];
  /** Puts her on her log. `onReady`: she can be seen. Left out: there is only the painting. */
  readonly stage?: (onReady: () => void) => Stage;
  /** How many players are in each region, by id, where that is known. */
  readonly players?: HatchOptions['players'];
  /** Whether there is a newer version. */
  readonly updates?: Updates;
}

type Screen = 'home' | 'map' | 'type' | 'worlds' | 'room' | 'servers' | 'roster' | 'create' | 'birth' | 'saves';

/** Somebody who is being made, or changed when she has an id. Her group only says which species there are to choose from. */
interface Draft {
  id: string | null;
  name: string;
  group: GroupId;
  speciesId: SpeciesId;
  kind: AntKindId;
  /** Where she comes out, by the nest's name. */
  nest: string;
}

/** What is behind each of them. With her on her log it is the picture without ants. */
const BEHIND: Readonly<Record<Screen, string>> = { home: 'title', map: 'map', type: 'forest', worlds: 'forest', room: 'forest', servers: 'forest', saves: 'forest', roster: 'creature', create: 'creature', birth: 'map' };
/** A finger that has gone no farther than this, points, was a tap. */
const TAP = 6;
/** How much nearer she comes for each point two fingers go apart. */
const PINCH = 0.004;

const pictureOf = (name: string): string => `${import.meta.env.BASE_URL}menu/${name}.webp`;
const text = (value: string): string => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hex = (icon: string): string => `<i class="m-hex"><svg viewBox="0 0 44 48" aria-hidden="true"><path d="M22 1.5 42 12.8v22.400L22 46.500 2 35.200V12.800Z"/></svg>${icon}</i>`;

export class Menu {
  readonly element = document.createElement('div');
  private screen: Screen = 'home';
  private place: Place;
  /** Whom the colony page shows, by id. */
  private chosen: string | null = null;
  private draft: Draft | null = null;
  private hatch: HatchPage | null = null;
  private settings: MenuSettings | null = null;
  private readonly offUpdates: (() => void) | undefined;
  private stage: Stage | null = null;
  private act: Act = 'stand';
  private day = 1;
  private note = '';
  private sort: ServerSort = 'ping';
  private rules: ServerRules | null = null;
  private readonly fingers = new Map<number, { x: number; y: number }>();

  constructor(private readonly options: MenuOptions) {
    const { element, options: { roster } } = this;
    this.place = roster.last?.place ?? { mode: 'solo', world: roster.worlds[0]?.id ?? FIRST_WORLD };
    this.chosen = roster.last?.character.id ?? null;
    element.className = 'menu';
    element.innerHTML = '<div class="m-behind"></div><div class="m-shade"></div><div class="m-page"></div><div class="m-modal" hidden></div>';
    element.addEventListener('click', (e) => this.press(e));
    this.mindKeyboard();
    this.mindFingers();
    this.go('home');
    // The next pages' pictures come while she looks at the title.
    for (const name of ['map', 'forest', 'creature']) new Image().src = pictureOf(name);
    this.offUpdates = options.updates?.onChange(() => {
      if (this.atRest) this.draw();
    });
  }

  /** Once a frame, while no world is open. */
  step(dt: number): void {
    this.stage?.step(dt);
    this.settings?.step(dt);
  }

  resize(): void {
    this.stage?.resize();
  }

  /** Something she should know: why a world didn't open. */
  say(words: string): void {
    this.note = words;
    const at = this.find('.m-note');
    if (at !== null) at.textContent = words;
  }

  /** She is on the title page, and has nothing begun. */
  get atRest(): boolean {
    return this.screen === 'home' && this.settings === null && (this.find('.m-modal') as HTMLElement).hidden;
  }

  dispose(): void {
    this.leaveStage();
    this.hatch?.dispose();
    this.settings?.dispose();
    this.offUpdates?.();
    this.element.remove();
  }

  // ---- Going about -------------------------------------------------------------------

  private find<E extends HTMLElement>(what: string): E | null {
    return this.element.querySelector<E>(what);
  }

  private go(screen: Screen): void {
    this.screen = screen;
    this.hatch?.dispose();
    this.hatch = null;
    const { element } = this;
    element.dataset.screen = screen;
    (this.find('.m-behind') as HTMLElement).style.backgroundImage = `url("${pictureOf(BEHIND[screen])}")`;
    this.draw();
    if (screen === 'roster' || screen === 'create') this.enterStage();
    else this.leaveStage();
  }

  private draw(): void {
    const page = this.find('.m-page') as HTMLElement;
    page.innerHTML = this[this.screen]();
    if (this.screen === 'home') this.offerUpdate();
    if (this.screen === 'birth') this.askWhere(page);
    if (this.screen === 'create' && this.draft !== null) this.describe(this.draft);
    // With more of them than there is room for, whoever is shown is among those in sight.
    if (this.screen === 'roster') page.querySelector('.m-card[aria-pressed="true"]')?.scrollIntoView?.({ block: 'nearest' });
    if (this.note !== '' && this.screen !== 'home' && this.screen !== 'room') this.note = '';
    this.showHer();
  }

  /** The line on top: the way back, what is asked here, and whoever is playing. */
  private head(back: Screen, title: string, words: string): string {
    return `<header class="m-head"><button type="button" class="m-chip m-back" data-go="${back}" aria-label="Back">${MENU_ICONS.back}</button><div><h2>${text(title)}</h2><p>${text(words)}</p></div>${this.me()}</header>`;
  }

  private me(): string {
    return `<button type="button" class="m-chip m-me" data-do="me">${hex(MENU_ICONS.person)}<span>${text(this.options.roster.name)}</span></button>`;
  }

  /** A long button with pointed ends that leads to the next page. `soon`: it says why it can't yet. */
  private bar(icon: string, name: string, small: string, action: string, soon = ''): string {
    return `<button type="button" class="m-bar" ${soon === '' ? action : 'disabled'}>${icon}<span><b>${text(name)}</b><small>${text(small)}</small></span>${soon === '' ? `<i class="m-on">${MENU_ICONS.next}</i>` : `<em class="m-tag">${soon}</em>`}</button>`;
  }

  /** What a page leads back to from her creatures. */
  private get gate(): Screen {
    return this.place.mode === 'solo' ? 'worlds' : this.options.servers?.some((s) => this.place.mode === 'room' && s.room === this.place.room) === true ? 'servers' : 'room';
  }

  // ---- The pages ----------------------------------------------------------------------

  private home(): string {
    const { version, updates } = this.options;
    const big = (icon: string, words: string, action: string, first = false): string => `<button type="button" class="m-big${first ? ' is-first' : ''}" ${action}>${icon}<b>${words}</b></button>`;
    return `${this.me()}
      <div class="m-title"><svg class="m-comb" viewBox="0 0 300 40" aria-hidden="true"><path d="M0 27H124M176 27H300"/><path d="M150.0 2.0L158.7 7.0L158.7 17.0L150.0 22.0L141.3 17.0L141.3 7.0ZM141.3 17.0L150.0 22.0L150.0 32.0L141.3 37.0L132.7 32.0L132.7 22.0ZM158.7 17.0L167.3 22.0L167.3 32.0L158.7 37.0L150.0 32.0L150.0 22.0Z"/></svg><h1>TRADDOMIUM</h1><p>Dominion of the Ants</p></div>
      <nav class="m-main">
        ${big(ICONS.ant, 'Play', 'data-go="map"', true)}
        ${big(MENU_ICONS.gear, 'Settings', 'data-do="settings"')}
      </nav>
      <p class="m-note" role="status">${text(this.note)}</p><p class="m-version">${text(version)}${updates?.can === true ? `<button type="button" class="m-chip is-plain${updates.state === 'ready' ? ' is-news' : ''}" data-do="update" ${updates.state === 'asking' ? 'disabled' : ''}>${text(updateWords(updates))}</button>` : ''}</p>`;
  }

  /** The shape of the real island, from the same coast the game has. */
  private map(): string {
    return `${this.head('home', 'Select Map', 'Choose a region to play.')}
      <div class="m-maps">${MAPS.map((m) => `<button type="button" class="m-map" data-go="type"><svg viewBox="${OUTLINE_VIEW}" aria-hidden="true"><path d="${OUTLINE_PATH}"/></svg><span><b>${m.name}</b><small>${m.of}</small><span>${m.says}</span><em class="m-tag is-open">Available</em></span></button>`).join('')}</div>`;
  }

  private type(): string {
    const { online, servers } = this.options;
    return `${this.head('map', 'Play Type', 'Choose how you want to play.')}
      <div class="m-bars">
        ${this.bar(MENU_ICONS.person, 'Solo', 'Saved on this device. Never goes online.', 'data-go="worlds"')}
        ${this.bar(MENU_ICONS.people, 'Private Multiplayer', 'Play with friends by a room code.', 'data-go="room"', online ? '' : 'Coming soon')}
        ${this.bar(MENU_ICONS.globe, 'Public Multiplayer', 'Official servers, open to everyone.', 'data-go="servers"', online && servers !== undefined ? '' : 'Coming soon')}
      </div>
      <p class="m-small">Online play connects only when you enter the world.</p>`;
  }

  private worlds(): string {
    const { roster } = this.options, was = roster.last?.place;
    return `${this.head('type', 'Your Worlds', 'Select a save to enter.')}
      <div class="m-bars is-list">${roster.worlds.map((w) => {
      const here: Place = { mode: 'solo', world: w.id }, many = roster.charactersIn(here).length;
      return this.bar(MENU_ICONS.folder, w.name, `${many === 0 ? 'No creatures yet' : counted(many, 'creature')} · Local save${was !== undefined && roster.worlds.length > 1 && samePlace(was, here) ? ' · Played last' : ''}`, `data-world="${w.id}"`);
    }).join('')}</div>
      <footer class="m-foot">${roster.worlds.length < MOST_WORLDS ? '<button type="button" class="m-chip" data-do="new-world">+ New world</button>' : ''}<button type="button" class="m-chip" data-go="saves">Manage saves</button></footer>`;
  }

  private room(): string {
    const { roster } = this.options, code = this.place.mode === 'room' ? this.place.room : roster.rooms[0] ?? '';
    return `${this.head('type', 'Private Multiplayer', 'Join a private world by its room code.')}
      <section class="m-panel m-code">
        <label class="m-field"><span>Room code</span><input data-field="code" maxlength="${NAME_LONG}" value="${text(code)}" placeholder="red-ant-7" autocapitalize="none" autocomplete="off" spellcheck="false" enterkeyhint="done"></label>
        <p>3 to 24 letters, numbers or dashes. Whoever knows the code can come in, and the first to use it opens the room.</p>
        ${roster.rooms.length === 0 ? '' : `<div class="m-row">${roster.rooms.slice(0, 5).map((r) => `<button type="button" class="m-chip is-plain" data-room="${r}">${text(r)}</button>`).join('')}</div>`}
        <p class="m-note" role="status">${text(this.note)}</p>
        <button type="button" class="m-go" data-do="enter-room">Choose your creature</button>
      </section>`;
  }

  /** Those there are for everybody, with what she would want to know before she goes in. */
  private servers(): string {
    const { servers = [] } = this.options, shown = listed(servers, this.sort, this.rules), chip = (on: boolean, data: string, words: string): string => `<button type="button" class="m-chip is-plain" ${data} aria-pressed="${on}">${words}</button>`;
    return `${this.head('type', 'Official Servers', 'Select a server to enter.')}
      <div class="m-row">${chip(this.rules === null, 'data-rules=""', 'All')}${(['pve', 'pvp'] as const).map((r) => chip(this.rules === r, `data-rules="${r}"`, RULES[r])).join('')}<span class="m-gap"></span>${SERVER_SORTS.map(([id, words]) => chip(this.sort === id, `data-sort="${id}"`, words)).join('')}</div>
      <div class="m-bars is-list is-wide">${shown.map((s) => `<button type="button" class="m-bar m-server" ${isFull(s) ? 'disabled' : `data-server="${text(s.room)}"`}>${MENU_ICONS.server}<span><b>${text(s.name)}</b><small>${text([RULES[s.rules], ...s.settings].join(' · '))}</small></span><span class="m-count">${s.players} / ${s.most}<small>${isFull(s) ? 'Full' : 'players'}</small></span><span class="m-count">${pingWords(s)}<small>ping</small></span></button>`).join('')}${shown.length === 0 ? '<p class="m-small">No servers here right now.</p>' : ''}</div>`;
  }

  /** Everybody she has there. Whoever is chosen stands on the bark, and her row says more about her. */
  private roster(): string {
    const { roster } = this.options, solo = this.place.mode === 'solo', all = roster.charactersIn(this.place), her = all.find((c) => c.id === this.chosen) ?? all[0] ?? null, where = solo ? roster.worldName(this.place) : `Room ${roster.worldName(this.place)}`;
    this.chosen = her?.id ?? null;
    const head = this.head(this.gate, 'Your Creatures', `${where} · ${her === null ? 'Create your first creature.' : 'Select a creature or create a new one.'}`);
    if (her === null) return `${head}<section class="m-panel m-code"><h3>Nobody lives here yet</h3><p>Every ant begins as a hatchling, and comes out into the world at a nest of your choice.</p><button type="button" class="m-go" data-do="new">Create New</button></section>`;
    const icons = { health: ICONS.heart, stamina: ICONS.bolt, food: ICONS.food, water: ICONS.water };
    const more = (c: Character): string => `<span class="m-more"><small>${[speciesWords(c), homeOfHer(c)].filter((w) => w !== '').join(' · ')}</small>${metersOf(c).map((m) => `<span class="m-meter is-${m.id}" role="img" aria-label="${m.label} ${m.now} of ${m.most}">${icons[m.id]}<span><i style="width:${Math.min(100, (100 * m.now) / Math.max(1, m.most)).toFixed(0)}%"></i></span><b>${m.now} / ${m.most}</b></span>`).join('')}</span>`;
    const row = (c: Character): string => `<button type="button" class="m-card" data-her="${c.id}" aria-pressed="${c.id === her.id}"><i class="m-face is-${c.kind}" style="background-image:url('${pictureOf(c.kind)}')"></i><span><b>${text(c.name)}</b><small>${ANT_KINDS[c.kind].name}${solo ? ` · ${levelWords(c)}` : ''}</small></span><span class="m-grown">${c.life === null ? (solo ? 'Not hatched' : '') : `<small>${stageWords(c)}</small>Growth ${growthOf(c)}%`}</span>${c.id === her.id ? more(c) : ''}</button>`;
    return `${head}
      <div class="m-stage" data-stage></div>
      <div class="m-cards">${all.map(row).join('')}</div>
      <footer class="m-foot"><button type="button" class="m-go" data-do="play">${her.life === null ? 'Enter World' : 'Continue'}</button>${all.length < mostIn(this.place) ? '<button type="button" class="m-chip is-pointed" data-do="new">Create New</button>' : ''}<span class="m-gap"></span><button type="button" class="m-chip" data-do="change">Rename</button><button type="button" class="m-chip" data-do="more" aria-label="Delete ${text(her.name)}">Delete</button></footer>`;
  }

  private create(): string {
    const draft = this.draft as Draft, old = draft.id !== null, acts: readonly (readonly [Act, string, string])[] = [['stand', 'Idle', ICONS.ant], ['walk', 'Walk', ICONS.jump], ['rest', 'Rest', ICONS.rest]];
    // Three things that have nothing to do with one another: any caste of any species. What she is she stays, and only her name can be changed later.
    const { name, latin } = SPECIES[draft.speciesId], row = (words: string, of: string): string => `<div class="m-pick"><span>${words}</span>${of}</div>`;
    const what = old ? `${row('Group', `<p>${GROUPS[draft.group].name}</p>`)}${row('Species', `<p>${name}<em>${latin}</em></p>`)}<p class="m-nature"></p>${row('Caste', `<p>${ANT_KINDS[draft.kind].name}</p>`)}<p class="m-blurb">What she is, she is for life.</p>`
      : `${row('Group', `<div class="m-groups" role="radiogroup" aria-label="Ant group">${GROUP_IDS.map((g) => `<button type="button" role="radio" data-group="${g}" aria-checked="${g === draft.group}">${GROUPS[g].name}</button>`).join('')}<button type="button" disabled>More<small>Later</small></button></div>`)}
        ${row('Species', `<div class="m-species" role="radiogroup" aria-label="Species">${this.speciesOf(draft)}</div>`)}
        <p class="m-blurb is-species"></p><p class="m-nature"></p>
        ${row('Caste', '<div class="m-kinds" role="radiogroup" aria-label="Caste"></div>')}
        <p class="m-blurb is-caste"></p>`;
    const named = `<label class="m-field is-beside"><span>Name</span><input data-field="name" maxlength="${NAME_LONG}" value="${text(draft.name)}" placeholder="Give her a name" autocomplete="off" spellcheck="false" enterkeyhint="done"></label>`;
    return `<section class="m-panel m-make">
        <div class="m-form">${what}
        ${named}
        ${old ? '' : row('Nest', `<button type="button" class="m-nest" data-do="nest">${MENU_ICONS.pin}<span>${text(homeWords(draft.nest))}</span>${MENU_ICONS.next}</button>`)}</div>
        <p class="m-note" role="status"></p>
        <div class="m-ends"><button type="button" class="m-chip" data-do="unmake" aria-label="Back">${MENU_ICONS.back}<span>Back</span></button><button type="button" class="m-go" data-do="made">${old ? 'Save' : 'Create and Enter World'}</button></div>
      </section>
      <div class="m-name"><h2>${old ? 'Rename' : 'Create Creature'}</h2><p>${old ? 'Give her another name.' : 'Choose who she is and her nest.'}</p></div>
      <div class="m-acts" role="radiogroup" aria-label="Preview">${acts.map(([id, words, icon]) => `<button type="button" role="radio" data-act="${id}" aria-checked="${id === this.act}">${icon}<span>${words}</span></button>`).join('')}<button type="button" disabled>${MENU_ICONS.call}<span>Call<small>Later</small></span></button></div>
      <div class="m-stage is-wide" data-stage></div>
      <label class="m-day" aria-label="Daylight">${MENU_ICONS.sun}<input type="range" min="0" max="1" step="0.02" value="${1 - this.day}" data-day>${ICONS.rest}</label>
      <p class="m-hint">${MENU_ICONS.turn}Drag to turn, ${window.matchMedia?.('(pointer: coarse)').matches === true ? 'pinch' : 'scroll'} to zoom</p>`;
  }

  /** Every species of the group she is in. More than there is room for slide by. */
  private speciesOf({ group, speciesId }: Draft): string {
    return speciesIn(group).map((id) => {
      const { short, latin, look } = SPECIES[id];
      return `<button type="button" role="radio" data-species="${id}" aria-checked="${id === speciesId}"><i style="--dot:${lookOf(look).swatch}"></i><span><b>${short}</b><em>${latin.replace(/^(.)\S+/, '$1.')}</em></span></button>`;
    }).join('');
  }

  private birth(): string {
    return '';
  }

  private saves(): string {
    const { roster } = this.options;
    const row = (name: string, words: string, buttons: string): string => `<li><span><b>${text(name)}</b><small>${words}</small></span>${buttons}</li>`;
    return `${this.head('worlds', 'Manage Saves', 'Rename or delete your solo worlds.')}
      <section class="m-panel m-saves"><p>Solo worlds are kept on this device, in this browser. Rooms are kept by the game’s server.</p><ul>
        ${roster.worlds.map((w) => row(w.name, counted(roster.charactersIn({ mode: 'solo', world: w.id }).length, 'creature'), `<button type="button" class="m-chip is-plain" data-rename="${w.id}">Rename</button><button type="button" class="m-chip is-bad" data-erase="${w.id}">Delete</button>`)).join('')}
      </ul></section>`;
  }

  // ---- What a tap does -------------------------------------------------------------------

  private press(e: Event): void {
    const button = (e.target as Element).closest<HTMLElement>('button');
    if (button === null || (button as HTMLButtonElement).disabled || this.hatch?.element.contains(button) === true) return;
    const { roster } = this.options, { dataset: d } = button;
    if (d.go !== undefined) this.go(d.go as Screen);
    else if (d.world !== undefined) this.visit({ mode: 'solo', world: d.world });
    else if (d.server !== undefined) this.visit({ mode: 'room', room: d.server });
    else if (d.sort !== undefined || d.rules !== undefined) {
      this.sort = (d.sort as ServerSort | undefined) ?? this.sort;
      if (d.rules !== undefined) this.rules = d.rules === '' ? null : (d.rules as ServerRules);
      this.draw();
    } else if (d.room !== undefined) (this.find<HTMLInputElement>('[data-field="code"]') as HTMLInputElement).value = d.room;
    else if (d.her !== undefined) {
      this.chosen = d.her;
      this.draw();
    } else if (d.group !== undefined || d.species !== undefined || d.kind !== undefined || d.act !== undefined) this.dress(d);
    else if (d.rename !== undefined) {
      const world = roster.worlds.find((w) => w.id === d.rename);
      this.ask('Rename world', world?.name ?? '', (name) => roster.nameWorld(d.rename as string, name));
    } else if (d.erase !== undefined) this.eraseWorld(d.erase);
    else if (d.do !== undefined) this.follow(d.do);
  }

  /** Over all of it, as in the game, and for the world and the ant she was with last. */
  private openSettings(): void {
    if (this.settings !== null) return;
    const { roster, version } = this.options, { last, worlds } = roster, was = last?.place.mode === 'solo' ? last.place.world : null;
    this.settings = new MenuSettings({
      version, worlds, world: worlds.find((w) => w.id === was)?.id ?? worlds[0]?.id ?? FIRST_WORLD,
      her: last === null ? null : { kind: last.character.kind, name: last.character.name, shelf: shelfOf(shelfName(last.place, last.character.id)) },
      onClose: () => {
        this.settings?.dispose();
        this.settings = null;
        this.note = '';
        this.draw();
      },
    });
    this.element.after(this.settings.element);
  }

  private follow(what: string): void {
    const { roster } = this.options, her = this.chosen === null ? null : roster.characterIn(this.place, this.chosen);
    switch (what) {
      case 'me': this.ask('Your name', roster.name, (name) => { roster.name = name; }); break;
      case 'new-world': this.ask('New world', 'New colony', (name) => {
        const world = roster.addWorld(name);
        if (world !== null) this.visit({ mode: 'solo', world: world.id });
      }); break;
      case 'enter-room': {
        const code = (this.find<HTMLInputElement>('[data-field="code"]')?.value ?? '').trim().toLowerCase();
        if (!/^[a-z0-9][a-z0-9-]{1,22}[a-z0-9]$/.test(code)) {
          this.say('A room code is 3 to 24 letters, numbers or dashes, like red-ant-7.');
          break;
        }
        this.note = '';
        this.visit({ mode: 'room', room: code });
        break;
      }
      case 'settings': this.openSettings(); break;
      case 'update':
        if (this.options.updates?.state === 'ready') this.options.updates.install();
        else void this.options.updates?.ask();
        break;
      case 'new': this.make(null); break;
      case 'change': if (her !== null) this.make(her); break;
      case 'more': if (her !== null) this.eraseHer(her); break;
      case 'play': if (her !== null) this.choose(this.place, her); break;
      case 'unmake': this.go(roster.charactersIn(this.place).length === 0 ? this.gate : 'roster'); break;
      case 'nest':
        this.jot();
        this.go('birth');
        break;
      case 'made': this.made(); break;
      default:
    }
  }

  /** The world or room she wants to play in: who she has there, or a first one. Nothing is opened yet. */
  private visit(place: Place): void {
    this.place = place;
    if (this.options.roster.charactersIn(place).length === 0) this.make(null);
    else this.go('roster');
  }

  private choose(place: Place, { id, name, kind, speciesId, look, nest }: Character): void {
    this.options.roster.play(place, id);
    this.options.onChoose({ place, id, name, kind, speciesId, look, nest });
  }

  // ---- Making somebody -----------------------------------------------------------------------

  private make(her: Character | null): void {
    const taken = this.options.roster.charactersIn(this.place).length;
    this.draft = her === null ? { id: null, name: taken === 0 && this.options.roster.name !== 'Ant' ? this.options.roster.name : '', group: SPECIES[FIRST_SPECIES].group, speciesId: FIRST_SPECIES, kind: 'worker', nest: this.options.roster.last?.character.nest ?? FIRST_HOME } : { id: her.id, name: her.name, group: SPECIES[her.speciesId].group, speciesId: her.speciesId, kind: her.kind, nest: her.nest };
    this.act = 'stand';
    this.go('create');
  }

  /** Something about her is changed: only what has to be is drawn anew, or the keyboard and the page would jump. */
  private dress({ group, species, kind, act }: DOMStringMap): void {
    const { draft } = this;
    if (draft === null) return;
    if (group !== undefined && group !== draft.group) {
      draft.group = group as GroupId;
      [draft.speciesId] = speciesIn(draft.group);
      (this.find('.m-species') as HTMLElement).innerHTML = this.speciesOf(draft);
    }
    if (species !== undefined) draft.speciesId = species as SpeciesId;
    if (kind !== undefined) draft.kind = kind as AntKindId;
    if (act !== undefined) this.act = act as Act;
    this.describe(draft);
    this.showHer();
  }

  /** What is chosen, and what there is to say about it. */
  private describe(draft: Draft): void {
    const { castes, says } = SPECIES[draft.speciesId], kinds = this.find('.m-kinds');
    if (kinds !== null) {
      // Not every species has to have all of them.
      if (!castes.includes(draft.kind)) [draft.kind] = castes;
      if (kinds.dataset.of !== castes.join()) {
        kinds.dataset.of = castes.join();
        kinds.innerHTML = castes.map((k) => `<button type="button" role="radio" data-kind="${k}">${ANT_KINDS[k].name}${ANT_KINDS[k].also === undefined ? '' : `<small>/${ANT_KINDS[k].also}</small>`}</button>`).join('');
      }
      (this.find('.m-blurb.is-species') as HTMLElement).textContent = says;
      (this.find('.m-blurb.is-caste') as HTMLElement).textContent = ANT_KINDS[draft.kind].blurb;
    }
    (this.find('.m-nature') as HTMLElement).innerHTML = strengthsHtml(draft.speciesId);
    for (const [name, is] of [['group', draft.group], ['species', draft.speciesId], ['kind', draft.kind], ['act', this.act]] as const) {
      for (const b of this.element.querySelectorAll<HTMLElement>(`button[data-${name}]`)) b.setAttribute('aria-checked', String(b.dataset[name] === is));
    }
  }

  /** What is in the box for her name, before the page is drawn anew. */
  private jot(): void {
    if (this.draft !== null) this.draft.name = (this.find<HTMLInputElement>('[data-field="name"]')?.value ?? this.draft.name).trim();
  }

  /** Somebody new is played at once: nobody makes an ant to look at a list. */
  private made(): void {
    const { draft, place, options: { roster } } = this;
    if (draft === null) return;
    this.jot();
    if (draft.name === '') {
      (this.find('.m-note') as HTMLElement).textContent = 'Give her a name first.';
      return;
    }
    if (draft.id === null) {
      const her = roster.add(place, draft);
      if (her !== null) this.choose(place, her);
    } else {
      roster.change(place, draft.id, draft);
      this.go('roster');
    }
  }

  /** Where she comes out: a page of its own, for there is an island to choose from. */
  private askWhere(page: HTMLElement): void {
    const { draft, options: { players } } = this;
    this.hatch = new HatchPage({
      last: draft?.nest ?? FIRST_HOME, players,
      onChoose: (nest) => {
        if (draft !== null) draft.nest = nest;
        this.go('create');
      },
      onBack: () => this.go('create'),
    });
    page.append(this.hatch.element);
  }

  // ---- Her on her log ------------------------------------------------------------------------

  private enterStage(): void {
    if (this.stage === null) this.stage = this.options.stage?.(() => this.element.classList.add('is-live')) ?? null;
    if (this.stage !== null) this.stage.side = this.screen === 'create' ? 'create' : 'roster';
    this.showHer();
  }

  private leaveStage(): void {
    this.stage?.dispose();
    this.stage = null;
    this.element.classList.remove('is-live');
  }

  private showHer(): void {
    const { stage, draft, options: { roster } } = this;
    if (stage === null) return;
    if (this.screen === 'create' && draft !== null) {
      stage.act = this.act;
      stage.light(this.day);
      stage.show({ kind: draft.kind, look: SPECIES[draft.speciesId].look, growth: draft.id === null ? 0 : roster.characterIn(this.place, draft.id)?.life?.growth ?? 0 });
      return;
    }
    const her = this.chosen === null ? null : roster.characterIn(this.place, this.chosen);
    stage.act = 'stand';
    stage.light(1);
    stage.show({ kind: her?.kind ?? 'worker', look: her?.look ?? 'natural', growth: her?.life?.growth ?? (this.place.mode === 'room' ? 1 : 0) });
  }

  /** One finger turns her, two bring her nearer. */
  private mindFingers(): void {
    const { element, fingers } = this, apart = (): number => {
      const [a, b] = [...fingers.values()];
      return b === undefined ? 0 : Math.hypot(a.x - b.x, a.y - b.y);
    };
    element.addEventListener('pointerdown', (e) => {
      if ((e.target as Element).closest('[data-stage]') !== null) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    element.addEventListener('pointermove', (e) => {
      const at = fingers.get(e.pointerId);
      if (at === undefined) return;
      const was = apart(), dx = e.clientX - at.x;
      at.x = e.clientX;
      at.y = e.clientY;
      if (fingers.size === 1) this.stage?.turn(dx);
      else if (was > TAP) this.stage?.zoom(1 + (apart() - was) * PINCH);
    });
    for (const end of ['pointerup', 'pointercancel'] as const) element.addEventListener(end, (e) => fingers.delete(e.pointerId));
    element.addEventListener('wheel', (e) => this.stage?.zoom(e.deltaY < 0 ? 1.08 : 0.93), { passive: true });
    element.addEventListener('input', (e) => {
      const { target } = e;
      if (!(target instanceof HTMLInputElement) || target.dataset.day === undefined) return;
      this.day = 1 - Number(target.value);
      this.stage?.light(this.day);
    });
  }

  // ---- Little windows --------------------------------------------------------------------------

  private open(inside: string): HTMLElement {
    const modal = this.find('.m-modal') as HTMLElement;
    modal.innerHTML = `<section class="m-panel" role="dialog" aria-modal="true">${inside}</section>`;
    modal.hidden = false;
    return modal;
  }

  private shut(): void {
    const modal = this.find('.m-modal') as HTMLElement;
    modal.hidden = true;
    modal.replaceChildren();
  }

  private ask(title: string, value: string, then: (value: string) => void): void {
    const modal = this.open(`<h3>${title}</h3><label class="m-field"><input data-field="ask" maxlength="${NAME_LONG}" value="${text(value)}" aria-label="${title}" autocomplete="off" spellcheck="false" enterkeyhint="done"></label><div class="m-ends"><button type="button" class="m-chip" data-no>Cancel</button><button type="button" class="m-go" data-yes>Save</button></div>`);
    (modal.querySelector('[data-no]') as HTMLElement).onclick = () => this.shut();
    (modal.querySelector('[data-yes]') as HTMLElement).onclick = () => {
      const now = (modal.querySelector('input') as HTMLInputElement).value.trim();
      this.shut();
      if (now === '') return;
      then(now);
      this.draw();
    };
  }

  /** A newer version came out while the game was open. She is asked once, and after that it stands beside the version. */
  private offerUpdate(): void {
    const { updates, version } = this.options;
    if (updates === undefined || updates.state !== 'ready' || updates.later) return;
    const modal = this.open(`<h3>Update ready</h3><p>Version ${text(updates.version)} is out. You have ${text(version.split(' ')[0].replace('v', ''))}. Your ants and settings stay as they are.</p><div class="m-ends"><button type="button" class="m-chip" data-no>Later</button><button type="button" class="m-go" data-yes>Update now</button></div>`);
    (modal.querySelector('[data-no]') as HTMLElement).onclick = () => {
      this.shut();
      updates.putOff();
    };
    (modal.querySelector('[data-yes]') as HTMLElement).onclick = () => updates.install();
  }

  /** There is no getting it back, so it takes a second tap, on a button that says what goes. */
  private sure(title: string, words: string, button: string, then: () => void): void {
    const modal = this.open(`<h3>${text(title)}</h3><p>${text(words)}</p><div class="m-ends"><button type="button" class="m-chip" data-no>Keep</button><button type="button" class="m-chip is-bad" data-yes>${text(button)}</button></div>`);
    (modal.querySelector('[data-no]') as HTMLElement).onclick = () => this.shut();
    (modal.querySelector('[data-yes]') as HTMLElement).onclick = () => {
      this.shut();
      then();
      this.draw();
    };
  }

  private eraseHer(her: Character): void {
    const { roster } = this.options, { place } = this;
    const words = place.mode === 'room' ? 'She is only taken off this list. Her life in the room is kept by the server.' : 'Her level, quests and everything she has done are gone for good. The world and your other ants stay.';
    this.sure(`Delete ${her.name}?`, words, `Delete ${her.name}`, () => {
      roster.forget(place, her.id);
      this.chosen = null;
    });
  }

  private eraseWorld(id: string): void {
    const { roster } = this.options, place: Place = { mode: 'solo', world: id }, many = roster.charactersIn(place).length;
    this.sure(`Delete ${roster.worldName(place)}?`, many === 0 ? 'Nobody lives there yet.' : `The world and ${counted(many, 'creature')} in it are gone for good.`, 'Delete world', () => {
      roster.forgetWorld(id);
      if (placeKey(this.place) === id) this.place = { mode: 'solo', world: roster.worlds[0].id };
    });
  }

  // ---- Typing -------------------------------------------------------------------------------------

  /**
   * A phone held sideways has a keyboard over more than half of it: over the very box being typed in, and with nothing on
   * it that puts it away. So while she types only that box is shown, at the top, with a button beside it. Return does the same.
   */
  private mindKeyboard(): void {
    const { element } = this, typed = (e: Event): HTMLInputElement | null => (e.target instanceof HTMLInputElement && e.target.dataset.field !== undefined ? e.target : null);
    let leaving = 0;
    element.addEventListener('focusin', (e) => {
      const field = typed(e);
      if (field === null) return;
      window.clearTimeout(leaving);
      element.classList.add('is-typing');
      for (const label of element.querySelectorAll('.m-field')) label.classList.toggle('is-typed', label.contains(field));
    });
    element.addEventListener('focusout', (e) => {
      if (typed(e) === null) return;
      window.clearTimeout(leaving);
      // Not at once: the tap that ended it may be on a button, which mustn't move from under it.
      leaving = window.setTimeout(() => element.classList.remove('is-typing'), 250);
    });
    element.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) typed(e)?.blur();
    });
    element.addEventListener('pointerdown', (e) => {
      if (element.classList.contains('is-typing') && (e.target as Element).closest('input, button') === null) (document.activeElement as HTMLElement | null)?.blur();
    });
    element.addEventListener('focusout', (e) => {
      const field = typed(e);
      if (field?.dataset.field === 'name' && this.draft !== null) this.draft.name = field.value.trim();
    });
  }
}
