/**
 * THE ON-SCREEN INFORMATION while playing: who she is and how she is at the top
 * left, compass, place and clock at the top, and words only when something needs
 * saying. How fast she goes is with the controls, because it is picked there
 * (`PacePicker.ts`).
 *
 * `update` is called every frame and compares before it writes. What moves (the
 * compass, the bars) moves by `transform`, which costs no layout.
 */
import { heapsOf, isFood, type Item } from '../bag/bag';
import type { FoeNow } from '../fight/Fight';
import './controls.css';
import type { AntBody } from '../ants/body';
import { mostFor } from '../carry/weight';
import type { Bears } from '../aim/words';
import type { BagOptions } from './BagPage';
import type { CallNow } from '../colony/contract';
import type { AntDetail } from '../graphics';
import { ANT_KINDS, canFly } from '../ants/kinds';
import { isFlying } from '../ants/motion';
import { levelAt, PACES, speedAt } from '../ants/paces';
import { MineBox, type InfoChoice } from '../mine';
import type { LinkState, LinkStatus } from '../net/link';
import { farTo, nextOf, type Aim } from '../guide/aims';
import type { Way } from '../trail/Trails';
import type { Shelf } from '../app/shelf';
import type { Updates } from '../app/updates';
import type { Maps } from '../map/Maps';
import { Minimap } from '../map/Minimap';
import { Lessons } from '../lessons/Lessons';
import { cropSpace, inCrop } from '../life/crop';
import type { Grown } from '../life/grown';
import type { Recruited } from '../life/recruited';
import { pointsLeft, type Life } from '../life/life';
import { isDead } from '../life/needs';
import { pointsWords } from '../life/spending';
import type { Journal, QuestRow } from '../quest/view';
import { trianglesWords, type Triangles } from '../scene/triangles';
import type { SettingsBox, WorldSettings } from '../settings';
import { homeWords } from '../ui/placeNames';
import type { Ways } from '../ui/ways';
import { itemUse } from '../hotbar/bar';
import { PAGE_IDS, type HotbarBox, type ItemUse, type SlotUse } from '../hotbar/contract';
import type { KeysBox } from '../keys/contract';
import { PlayerKeys } from '../keys/keys';
import { AskLine } from './AskLine';
import type { LoadoutOptions } from './AbilitiesPage';
import type { StatsOptions } from './StatsPage';
import { besideChat, chatRoom } from './chatRoom';
import { ChatView, type RoomChat } from './ChatView';
import { cockpit, NO_ITEMS } from './cockpit';
import { DeathCard } from './DeathCard';
import { measureGlass, measureMissing } from './glass';
import { GrowthBar } from './GrowthBar';
import { GrownCard } from './GrownCard';
import { AskedCard, type Answer, type Question } from './AskedCard';
import { WonCard } from './WonCard';
import { ClaimCard, type Offer } from './ClaimCard';
import { HelpCard, type Helping } from './HelpCard';
import { compactWords, framesWords, UNKNOWN, type Lately } from './frameWords';
import { isOnButton, isTyping } from './hands';
import { ICONS } from './icons';
import type { Verb } from './interact';
import { JourneyView, type Journey } from './JourneyView';
import { LayoutBox } from './layout';
import { LayoutEditor } from './LayoutEditor';
import type { LifeTrials } from './LifeTests';
import { Needs } from './Needs';
import { Panel, type PicturesNow } from './Panel';
import { AilStrip, PerilView } from './PerilView';
import { Pins } from './pins';
import { LessonCard } from './LessonCard';
import { DoneCard, newsOf, QUEEN_SAYS, QUEEN_WORKS, QueenCard } from './QuestCards';
import { QuestMarks, STRIP, TAG } from './QuestMarks';
import { QuestTracker } from './QuestTracker';
import type { Room } from './room';
import { SchoolCard, type SchoolNow } from './SchoolCard';
import type { SchoolWay } from '../school/contract';
import { Vitals } from './Vitals';

export interface HudFrame {
  readonly body: AntBody;
  /** Whom the player goes about as, somewhere else than her: the compass is that one's. Left out: her. */
  readonly looks?: AntBody;
  /** How it is with her, as the host has it. */
  readonly life: Life;
  /** What she died of, in words, while she lies there. Else null. */
  readonly end: string | null;
  readonly topSpeed: number;
  /** Such as `BJ22-b5`. */
  readonly place: string;
  readonly clock: string;
  readonly link: LinkStatus;
  /** Frames a second, counted twice a second, and what the slowest moment lately came to. */
  readonly fps: number;
  readonly slowest: number;
  /** And over the last two seconds. Read only while it is shown. */
  readonly lately?: Lately;
  /** How sharp the picture is just now, in words. */
  readonly sharpness: string;
  /** What the last picture was drawn with. */
  readonly triangles: Triangles;
  readonly loadingSquares: number;
  /** How much of the graphics chosen is there, 0..1. */
  readonly arrived: number;
  /** Her quests and what has added up. The same object until something in it changes. Left out: nothing is known of any. */
  readonly journal?: Journal | null;
  /** How old the world is, ms: by that there are new ones. */
  readonly worldMs?: number;
  /** Where the nearest of what they ask for is, for those that stand on the screen. The same object until something in it changes. */
  /** How far off the nearest animal is that she could hunt, cm. Left out: there is none. */
  readonly prey?: number;
  readonly aims?: readonly Aim[];
  /** She is in a nest. */
  readonly within?: boolean;
  /** How it is with her in the tutorial anthill, or null: she is out in the world. The same object until something in it changes. */
  readonly school?: SchoolNow | null;
  /** Whom she fights, and how much of it is left, points. The same object until that changes. */
  readonly foe?: FoeNow | null;
  /** What she has in her jaws and in her inventory just now, and what that has room for, mg. */
  readonly bears?: Bears;
  /** What there is to call her nestmates about, or '', and what has come of a call. Left out: there is nobody to call. */
  readonly call?: { readonly about: string; readonly now: CallNow } | null;
  /** What each of her guardians is at, a line for each, when she wants to be told (Settings → DEV). */
  readonly guards?: readonly string[];
  /** How to get to one of them where the way isn't straight. */
  readonly wayOf?: (aim: Aim) => Way | null;
  /** Where she could travel from the place she stands at. The same object until something in it changes. */
  readonly ways?: Ways | null;
  /** She is on her way somewhere far, or null. */
  readonly journey?: Journey | null;
}

export interface HudOptions {
  readonly settings: SettingsBox;
  /** What she keeps on this phone besides her world. */
  readonly shelf?: Shelf;
  /** What this player set for herself. */
  readonly mine?: MineBox;
  /** Where she put the controls, which key does what, and what lies in her slots. */
  readonly layout?: LayoutBox;
  readonly keys?: KeysBox;
  readonly hotbar?: HotbarBox;
  readonly pictures?: PicturesNow;
  /** Send a change to the world. In a room, only its creator's changes stick. */
  readonly changeSetting: (id: string, value: number) => void;
  /** Start the stress test, or the wildlife test. Left out where there can't be one. */
  readonly onStress?: () => void;
  readonly onWildlife?: () => void;
  /** Record the game for a minute while it is played on. */
  readonly onRecord?: () => void;
  readonly onAuto?: () => void;
  readonly onSlow?: () => void;
  readonly onSlowGround?: () => void;
  readonly trials?: LifeTrials;
  /** She wants to go out of the tutorial anthill, or back into it. */
  readonly onSchool?: (way: SchoolWay) => void;
  /** She wants to travel to the place of this name. */
  readonly onTravel?: (to: string) => void;
  /** Why she can't just now, in words, or ''. */
  readonly noTravel?: (to: string) => string;
  /** What she can do and has equipped. Left out: there is no page for it. */
  readonly loadout?: LoadoutOptions;
  /** Her numbers and the points she can spend. Left out: there is no page for them. */
  /** What she has collected (`bag/`). Left out: no page for it. */
  readonly bag?: BagOptions;
  readonly stats?: StatsOptions;
  /** What her maps are drawn from. Left out: she has none. */
  readonly maps?: Maps;
  /** One of hers is to be called that. */
  readonly onNamed?: (id: string, name: string) => void;
  /** The points of an animal of hers go where the game thinks best. */
  readonly onSpread?: (id: string) => void;
  /** What other players ask her about her animals, and her answer. Left out: there is nobody else. */
  readonly asked?: { readonly now: () => readonly Question[]; readonly on: (question: Question, answer: Answer) => void };
  /** In a room: a tamed one that is nobody's yet, and that she is asked about first. Null: there is none. Left out: there never is. */
  readonly claims?: { readonly now: () => Offer | null; readonly on: (offer: Offer, claims: boolean) => void };
  /** When her own ant needs somebody while the player goes about as an animal. Left out: nobody ever does. */
  readonly helps?: Helping;
  /** What is said in the room she is in. Left out: it is a world of her own, and there is nobody to talk to. */
  readonly chat?: RoomChat;
  /** How many triangles an ant of her kind has, drawn this fine. */
  readonly antTriangles?: (detail: AntDetail) => number | null;
  readonly updates?: Updates;
  readonly onLeave: () => void;
  readonly version: string;
  /** It is only there to be arranged, and what isn't drawn without a world has something in its place. */
  readonly still?: boolean;
}

/** Frames between two readings of numbers that flicker: ten a second, and two. */
const SOON = 6;
/** The test info goes by the clock, ms: by frames, a slow phone would be told late how slow it is. */
const TELL = 250;
/** Milliseconds of loading before it is worth a word, and how long a refused move is talked about. */
const LOADING_AFTER = 2000;
const REFUSED_FOR = 4000;
/** What she is told, once, when a layout she had made for herself was brought along, and how long, ms. */
const KEPT_WORDS = 'Your own layout is kept. To see the new one: Edit controls, Designs, Standard', KEPT_FOR = 9000;

const NOWHERE: readonly Aim[] = [];
/** One who has lived no longer than this, seconds, and learned nothing yet, has just hatched. */
const NEWBORN = 20;
/** Nearer than this, cm, she is by what she is to climb, and with her back turned so far from up she is climbing. */
const BY_CLIMB = 6, STEEP = 0.6;
/** The mark in a room is so many times smaller than the room; and she stands so near its floor, cm. */
const IN_ROOM = 2;

/** What to say while the graphics she chose are on their way, or ''. Pure. */
export const arrivingWords = (arrived: number): string => (arrived < 1 ? `Updating graphics, ${Math.floor(arrived * 100)}%` : '');

/** What has come of her call, or '' when there is nothing to say. Pure. */
export function callWords({ state, coming, there, seconds }: CallNow): string {
  if (state === 'none') return 'Nobody is near enough';
  if (state === 'coming') return `${coming} ${coming === 1 ? 'nestmate' : 'nestmates'} on the way · ${Math.max(1, Math.round(seconds))} s`;
  return state === 'there' ? (coming > 0 ? `Help is here, ${coming} more coming` : there === 1 ? 'Help is here' : `Help is here: ${there} nestmates`) : '';
}

/** What to say about the connection, or '' when there is nothing to say. Pure. */
export function linkWords(state: LinkState): string {
  switch (state) {
    case 'connecting': return 'Joining the room';
    case 'reconnecting': return 'Connection lost. Trying to get back in.';
    case 'full': return 'This room is full. Leave from the menu and try another.';
    case 'failed': return 'Can’t reach the room. Leave from the menu and try again.';
    case 'left': return 'You’re no longer in this room. Leave from the menu to go back.';
    default: return '';
  }
}

/** An element that is only written to when its text or its presence changes. */
class Line {
  private words = '';

  constructor(readonly element: HTMLElement) {
    element.hidden = true;
  }

  say(words: string): void {
    if (words === this.words) return;
    this.words = words;
    if (words !== '') this.element.textContent = words;
    this.element.hidden = words === '';
  }

  /**
   * While the controls are arranged: something to see, or `null`: whatever was last said. `real`: the words are only there to have a place where nothing is said
   * just now, and aren't to be seen.
   */
  sample(words: string | null, real = false): void {
    const { element } = this, now = this.words !== '' && (words === null || real);
    element.textContent = now ? this.words : words ?? '';
    element.hidden = !now && words === null;
    element.classList.toggle('is-absent', !now && words !== null && real);
  }
}

/**
 * Points: how wide the line of a quest is, what hangs under it at the most and at the least, and what the Queen says at the most; so much between the two, and no farther down than this they are beside each other.
 * And of the compass: half of it at the most, its middle from the top where nobody has moved it, and how near a line may come to it.
 */
const CARDS = { line: 149.1, under: 224, least: 149, queen: 350, apart: 8, high: 120, compass: 118.5, top: 17, beside: 5 } as const;

/** Pieces of the screen that only say something: under the open chat they would show through what is said there. Not for less than so many points of them. */
const SAYS: ReadonlySet<string> = new Set(['side', 'place', 'needs', 'growth', 'compass', 'quests', 'alert']);
const EDGE_ONLY = 4;
/** And those that stand along the lower edge, which it keeps clear of. */
const LOW: ReadonlySet<string> = new Set(['needs', 'growth', 'hotbar', 'paces']);
/** And those that are in the middle at the top themselves. */
const MIDDLE: ReadonlySet<string> = new Set(['compass', 'place', 'alert']);
/** Points: as much as a lesson under her quests takes, whether there is one just now or not. */
const LESSON = 60;
/** The lesson of the tutorial anthill that she is at. */
const NOTHING_HAD: readonly string[] = Object.freeze([]);
/** Seconds from when she meets something until the Queen speaks of it. */
const MEETS_AFTER = 0.3;
const NO_QUESTIONS: readonly Question[] = Object.freeze([]);
const lessonOf = ({ quests }: Journal): QuestRow | undefined => quests.find((q) => q.now === true) ?? quests.find((q) => q.intro && !q.finished);

export class Hud {
  readonly element = document.createElement('div');
  private readonly panel: Panel;
  private readonly strip: HTMLElement;
  private readonly vitals = new Vitals();
  private readonly peril = new PerilView();
  private readonly ails = new AilStrip();
  private readonly needs = new Needs();
  private readonly growth = new GrowthBar();
  private readonly grown = new GrownCard();
  private readonly won = new WonCard((id, name) => this.options.onNamed?.(id, name), (id, itself) => (itself ? this.options.onSpread?.(id) : this.panel.openAnimal(id)));
  private readonly asks = new AskedCard((question, answer) => this.options.asked?.on(question, answer));
  private readonly claims = new ClaimCard((offer, claims) => this.options.claims?.on(offer, claims));
  private readonly helps: HelpCard;
  private readonly chat: ChatView;
  private readonly end = new DeathCard();
  private readonly journey = new JourneyView();
  private readonly pins: Pins;
  private readonly marks: QuestMarks;
  private readonly done = new DoneCard();
  private readonly queen = new QueenCard();
  private readonly lessons: Lessons;
  private readonly lesson: LessonCard;
  private readonly tracker: QuestTracker;
  private readonly map: Minimap | null;
  private readonly place: Line;
  private readonly alert: Line;
  /** What she has hold of is too heavy for her, and the button that asks for help with it. */
  private readonly ask: AskLine;
  private readonly people: Line;
  private readonly loading: Line;
  /** How fast it runs, in one line or in all of them. */
  private readonly test: Line;
  private readonly guards: Line;
  private readonly mine: MineBox;

  private frames = 0;
  private stripAt = NaN;
  private placeShown = '';
  private clockShown = '';
  private playersShown = 0;
  private loadingSince: number | null = null;
  private refused = 0;
  private refusedUntil = 0;
  private toldAt = -Infinity;
  private journal: Journal | null = null;
  /** The quests she is at: those that stand on the screen. And those that are behind her, by id. */
  pinned: readonly QuestRow[] = [];
  private behind: readonly string[] = [];
  /** The way out of the tutorial anthill, and how it was with her in there in the last frame. */
  private readonly out: SchoolCard;
  private school: SchoolNow | null = null;
  /** When the last frame was, ms. */
  private frameAt = 0;
  private greeted = false;
  private home: string | null = null;
  private foe: HudFrame['foe'] = null;
  /** She could call for help now, and has called. */
  private calls = { can: false, called: false };
  private callShown = '';
  private ways: Ways | null = null;
  /** How much of that there was when it was last told. */
  private told: InfoChoice = 'off';
  /** How many points she can spend, as the mark on the menu's button says. */
  private points = 0;
  /** What her paces were last worked out for. */
  private pacedFor: { kind: string; growth: number; settings: WorldSettings } | null = null;
  /** The lesson the Queen spoke of last, by id, or null. */
  private toldOf: string | null = null;
  /** The lessons about what she meets that the Queen has spoken of since the game began, by id. */
  private readonly met = new Set<string>();
  private readonly layout: LayoutBox;
  private readonly keys: KeysBox;
  private readonly off: (() => void)[] = [];
  private editor: LayoutEditor | null = null;
  private after: () => void = () => {};

  constructor(private readonly options: HudOptions) {
    const { element } = this;
    this.mine = options.mine ?? new MineBox();
    this.keys = options.keys ?? new PlayerKeys();
    this.pins = new Pins(options.shelf);
    this.lessons = new Lessons(options.shelf);
    const piece = (id: string): HTMLElement | null => this.pieceOf(id);
    this.out = new SchoolCard((way) => options.onSchool?.(way), piece);
    this.lesson = new LessonCard({ lessons: this.lessons, onSkip: () => this.out.skip(), piece, inMenu: (what) => this.isInMenu(what), moreKey: () => (cockpit.hands === 'keys' ? this.keys.wordsFor('more') : '') });
    const under = document.createElement('div');
    under.className = 'hud-under';
    under.append(this.lesson.element, this.out.element);
    this.tracker = new QuestTracker(this.pins, () => this.panel.open('journal'), under);
    element.className = 'hud';
    element.innerHTML = `
      <div class="hud-top">
        <div class="hud-compass"><div class="hud-dial" aria-hidden="true"><div class="hud-strip">${stripMarks()}</div></div><div class="hud-aim"></div><div class="hud-marks" aria-hidden="true"></div></div>
        <div class="hud-foe" hidden><span></span><b></b><i><u></u></i><div class="foe-knock" hidden><small></small><p><span>Health</span><i><u class="is-health"></u></i><b></b></p><p><span>Torpor</span><i><u class="is-torpor"></u></i><b></b></p><strong></strong></div><em hidden></em><button type="button" class="foe-call">Call for help</button></div>
        <div class="hud-place"></div>
        <div class="hud-alert" role="status"></div>
      </div>
      <div class="hud-side">
        <div class="hud-test"></div>
        <div class="hud-test hud-guards"></div>
        <div class="hud-people"></div>
        <div class="hud-loading"></div>
      </div>
      <button type="button" class="hud-menu" aria-label="Menu">${ICONS.menu}<b hidden></b></button>`;
    element.prepend(this.peril.element, this.end.element, this.journey.element, this.vitals.element, this.needs.element, this.growth.element, this.tracker.element);
    const find = (name: string): HTMLElement => element.querySelector(`.hud-${name}`) as HTMLElement;
    this.chat = new ChatView({ chat: options.chat, mine: this.mine, shelf: options.shelf, room: () => this.chatRoom(), onPlaced: (room) => this.underChat(room) });
    find('place').after(this.queen.element, this.done.element, this.chat.toasts);
    this.ask = new AskLine(() => cockpit.signals, () => this.mine.now.followFar, find('alert'));
    find('alert').after(this.ask.element);
    this.queen.element.closest('.hud-top')?.before(this.lesson.pointer);
    this.marks = new QuestMarks(find('marks'), find('aim'));
    find('foe').querySelector('button')?.addEventListener('click', (e) => {
      (e.currentTarget as HTMLElement).blur();
      cockpit.abilities.press('call');
      cockpit.abilities.letGo('call');
    });
    this.strip = find('strip');
    this.place = new Line(find('place'));
    this.alert = new Line(find('alert'));
    this.people = new Line(find('people'));
    this.loading = new Line(find('loading'));
    this.test = new Line(find('test'));
    this.guards = new Line(find('guards'));
    this.panel = new Panel({
      settings: options.settings, pins: this.pins, onPinned: () => this.pin(), onTravel: (to) => options.onTravel?.(to), noTravel: options.noTravel, maps: options.maps, loadout: options.loadout, stats: options.stats, bag: options.bag, updates: options.updates, keys: this.keys, mine: this.mine, pictures: options.pictures, changeSetting: options.changeSetting, onLeave: options.onLeave, version: options.version,
      onOpen: (open) => {
        cockpit.panelOpen = open;
        element.classList.toggle('is-open', open);
        if (open) this.chat.rest();
      },
      onArrange: () => this.arrange(),
      tutorial: { on: () => !this.lessons.off, set: (on) => this.lessons.set(on), school: () => this.school, begin: () => options.onSchool?.('visit'), leave: () => this.out.skip() },
      onStress: options.onStress,
      onWildlife: options.onWildlife,
      onRecord: options.onRecord,
      onAuto: options.onAuto,
      onSlow: options.onSlow,
      onSlowGround: options.onSlowGround,
      trials: options.trials,
      antTriangles: options.antTriangles,
    });
    this.layout = options.layout ?? new LayoutBox();
    // In a world of her own there is nobody to talk to. While it is only there to be arranged everything is.
    cockpit.pages = PAGE_IDS.filter((page) => options.still === true || (page === 'map' ? options.maps : page === 'stats' ? options.stats : page === 'abilities' ? options.loadout : page === 'chat' ? options.chat : page) !== undefined);
    for (const [name, label] of [['vitals', 'Portrait and name'], ['needs', 'Stamina, health, food and water'], ['growth', 'Growth'], ['quests', 'Quests'], ['compass', 'Compass'], ['place', 'Place and time'], ['alert', 'Messages'], ['side', 'Loading, players, performance'], ['menu', 'Menu']]) {
      this.off.push(this.layout.track({ id: name, label, element: find(name), ...(name === 'compass' ? { hangs: () => (this.marks.tagged ? TAG : 0) } : name === 'side' || name === 'quests' ? { spills: true as const } : {}) }));
    }
    this.map = options.maps === undefined ? null : new Minimap(options.maps, this.mine, () => this.layout.get('map')?.size ?? 1, () => this.panel.open('map'));
    if (this.map !== null) {
      this.queen.element.closest('.hud-top')?.before(this.map.element);
      this.off.push(this.layout.track({ id: 'map', label: 'Minimap', element: this.map.element }));
    } else if (options.still === true) {
      const map = document.createElement('div');
      map.className = 'hud-map is-still';
      map.innerHTML = ICONS.pin;
      this.queen.element.closest('.hud-top')?.before(map);
      this.off.push(this.layout.track({ id: 'map', label: 'Minimap', element: map }));
    }
    if (this.chat.panel !== null) element.append(this.chat.panel.element);
    element.append(this.chat.button);
    this.off.push(this.layout.track({ id: 'chat', label: 'Chat', element: this.chat.button }));
    this.helps = new HelpCard(this.options.helps ?? { now: () => null, fights: () => false, located: () => false, on: () => {} });
    this.vitals.element.append(this.helps.button);
    element.append(this.grown.element, this.won.element, this.claims.element, this.asks.element, this.helps.element, this.panel.element, this.out.question);
    const low = (): void => {
      // The two of them are one piece then, in two parts.
      for (const part of [this.needs, this.growth]) part.element.classList.toggle('is-wide', this.layout.low);
      this.fitCards();
      this.chat.fit();
    };
    low();
    this.off.push(this.layout.onChange(low));
    const menu = find('menu');
    menu.addEventListener('click', () => {
      // Or a later press of Space on a keyboard would press it again.
      menu.blur();
      this.panel.open();
    });
    // A tap makes no click of its own while the other thumb is still on the glass.
    element.addEventListener('touchend', (e) => {
      const button = (e.target as Element).closest('button');
      // Not cancelable: that finger was scrolling the panel.
      if (e.touches.length === 0 || button === null || !e.cancelable) return;
      const { clientX: x, clientY: y } = e.changedTouches[0];
      const box = button.getBoundingClientRect();
      if (x < box.left || x > box.right || y < box.top || y > box.bottom) return;
      e.preventDefault();
      button.click();
    }, { passive: false });
    window.addEventListener('keydown', this.onKey);
  }

  /** With what she is at up in one line with the compass, what hangs under it comes beside what the Queen says: both are narrower then. */
  private fitCards(): void {
    const at = this.layout.point('quests'), { style } = this.element, { wide } = measureGlass();
    const room = at === undefined || at.y > CARDS.high ? Infinity : at.x + (CARDS.line * (this.layout.get('quests')?.size ?? 1)) / 2 - wide / 2 - CARDS.apart;
    const tight = room > 0 && room < CARDS.queen / 2 + CARDS.under, under = Math.max(CARDS.least, room - CARDS.queen / 2);
    style.setProperty('--under-w', tight ? `${under.toFixed(0)}px` : '');
    style.setProperty('--queen-w', tight ? `${Math.max(CARDS.least, 2 * (room - under)).toFixed(0)}px` : '');
    // A longer line of hers ends before the compass, if that is right beside it, and doesn't lie over what is marked there.
    const compass = this.layout.point('compass') ?? { x: wide / 2, y: CARDS.top }, { size = 1 } = this.layout.get('quests') ?? {}, line = (CARDS.line * size) / 2;
    const end = compass.x + Math.max(75, Math.min(CARDS.compass, wide / 2 - 190)) * (this.layout.get('compass')?.size ?? 1) + CARDS.beside;
    const free = at === undefined || Math.abs(at.y - compass.y) > CARDS.high / 4 || end > at.x - line ? Infinity : (at.x + line - end) / size;
    style.setProperty('--quests-w', free < CARDS.under ? `${free.toFixed(0)}px` : '');
    this.tracker.element.classList.toggle('is-tight', free < CARDS.under);
  }

  /** Where there is room for the chat now: read off the page, so only when it opens or the screen has changed. */
  private chatRoom(): Room {
    const glass = measureGlass(), { hole } = measureMissing(glass, this.layout.fit.screen), of = (element: Element | undefined): Room | null => {
      const box = element?.getBoundingClientRect();
      return box === undefined || box.width === 0 ? null : box;
    }, piece = (id: string): Room | null => of(this.layout.items.find((i) => i.id === id)?.element);
    return chatRoom({
      glass, camera: hole !== null && hole.left < glass.wide / 2 ? hole.right : 0, button: piece('chat'), portrait: piece('vitals'), stick: piece('stick'),
      low: this.layout.items.filter(({ id }) => LOW.has(id)).flatMap(({ element }) => [of(element), ...[...element.children].map(of)]).filter((r) => r !== null),
    });
  }

  /** As long as it is there, what comes up at the top in the middle stands beside it, and what only says something and would be under it makes way. */
  private underChat(room: Room | null): void {
    const { element: hud, layout, tracker } = this, boxesOf = (element: Element): Room[] => [element, ...element.children].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0);
    const under = tracker.element.querySelector('.hud-under')?.getBoundingClientRect(), lesson = under === undefined || under.width === 0 ? [] : [{ left: under.left, top: under.top, right: under.right, bottom: under.top + LESSON }];
    const beside = room === null ? null : besideChat(room, measureGlass(), CARDS.queen / 2, [...layout.items.filter(({ id }) => !MIDDLE.has(id)).flatMap(({ element }) => boxesOf(element)), ...lesson]);
    hud.classList.toggle('has-chat', beside !== null);
    hud.style.setProperty('--beside', beside === null ? '' : `${beside.left.toFixed(1)}px`);
    hud.style.setProperty('--free', beside === null ? '' : `${beside.wide.toFixed(1)}px`);
    for (const { id, element } of layout.items) {
      if (!SAYS.has(id)) continue;
      const parts = room === null ? [] : boxesOf(element);
      element.classList.toggle('is-under-chat', room !== null && parts.some((b) => b.left < room.right - EDGE_ONLY && b.right > room.left + EDGE_ONLY && b.top < room.bottom - EDGE_ONLY && b.bottom > room.top + EDGE_ONLY));
    }
  }

  /** Is it something she finds only behind the three dots, for it lies in none of her slots? */
  private isInMenu(what: string): boolean {
    const { hotbar } = this.options;
    return hotbar !== undefined && hotbar.spare.includes(what as SlotUse);
  }

  /** What to point at for something: the piece of the layout of that name, or wherever that is just now, on the pill, in a slot or in the little menu. */
  private pieceOf(id: string): HTMLElement | null {
    // The menu's own button, and the one that asks for help with something heavy, are no pieces of the layout.
    if (id === 'menu') return this.element.querySelector<HTMLElement>('.hud-menu');
    if (id === 'ask') return document.querySelector<HTMLElement>('.ask-help');
    const own = this.layout.items.find((i) => i.id === id)?.element ?? null, pad = this.layout.items.find((i) => i.id === 'bite')?.element.closest<HTMLElement>('.thumbs') ?? null;
    if (own !== null) return own;
    const call = this.element.querySelector<HTMLElement>('.foe-call:not([hidden])');
    if (pad === null) return id === 'call' ? call : null;
    const find = (what: string): HTMLElement | null => pad.querySelector<HTMLElement>(what), does = (...verbs: Verb[]): HTMLElement | null => find(verbs.map((v) => `.pill[data-verb="${v}"]:not([hidden])`).join());
    if (id === 'pill') return find('.pill:not(.pill-other):not([hidden])');
    if (id === 'other') return find('.pill-other:not([hidden])');
    // The wheel is open, and the call for help is on it.
    if (id === 'call' && cockpit.signals.isOpen) return find('.wheel .is-help');
    if (id === 'eat') return does('eat', 'drink');
    if (id === 'struggle') return does('struggle');
    if (id === 'collect') return does('collect') ?? find('.thumb-grab[data-verb="collect"]:not([hidden])');
    if (id === 'rest' && cockpit.repose !== 'up') return does('sleep') ?? does('wake');
    // What is open before what isn't.
    return find(`.more-tray:not([hidden]) [data-button="do-${id}"]`) ?? find(`.hotbar .slot[data-use="${id}"]`) ?? call ?? (!this.isInMenu(id) ? null : id === 'call' && cockpit.signals.isOn ? find('.crosshair') : find('.more:not([hidden])'));
  }

  /** The big map lies over all of the game, and nothing of that is to be seen. */
  get covers(): boolean {
    return this.panel.covers;
  }

  /** How often she has looked at where she could travel to. */
  get travels(): number {
    return this.panel.travels;
  }

  /** A few words from the Queen. */

  queenSays(words: string): void {
    this.queen.say(words, 0.5);
  }

  /** Behind the loading screen: what would take a moment is done now. */
  warm(): void {
    this.map?.warm();
  }

  update(f: HudFrame): void {
    // What shows is only there to be moved.
    if (cockpit.editing) return;
    const { body, link } = f;
    const now = performance.now(), passed = Math.min(0.25, (now - this.frameAt) / 1000);
    this.frameAt = now;
    this.stock(f.life.bag);
    cockpit.species = body.speciesId ?? '';
    // Of whoever the player moves.
    const by = cockpit.steers?.how === 'steer' ? cockpit.steers.wings : undefined;
    cockpit.flies = by === undefined ? ANT_KINDS[body.kind].fliesFrom !== null : by !== null;
    cockpit.tooYoung = by === undefined && cockpit.flies && !canFly(body);
    cockpit.flying = by === undefined ? isFlying(body) : by?.flying === true;
    cockpit.spent = by?.spent ?? body.spent;
    cockpit.stamina = body.stamina;
    cockpit.repose = body.repose;
    const soon = this.frames % SOON === 0;
    this.frames++;

    if (!(Math.abs(cockpit.bearing - this.stripAt) < 0.25)) {
      this.stripAt = cockpit.bearing;
      const turn = ((this.stripAt % 360) + 360) % 360;
      this.strip.style.transform = `translateX(${(-turn * STRIP).toFixed(1)}px)`;
    }
    if (f.life.home !== this.home) {
      this.home = f.life.home;
      this.panel.tellHome(homeWords(this.home));
    }
    this.away(f, passed);
    this.map?.update(cockpit.flying, cockpit.panelOpen || cockpit.testing, passed);
    this.chat.pass(passed, cockpit.panelOpen || cockpit.testing);
    this.panel.pass(passed, soon, f.worldMs);
    const moved = this.schooled(f);
    this.quests(f, passed, soon, moved);
    this.fights(f);
    this.teach(f, passed);
    if (f.place !== this.placeShown || f.clock !== this.clockShown) {
      this.placeShown = f.place;
      this.clockShown = f.clock;
      this.place.say(`${f.place} · ${f.clock}`);
    }
    const it = cockpit.steers?.how === 'steer' ? cockpit.steers : null;
    this.vitals.show(body, f.life.level, this.mine.now.carryLimit ? mostFor(body, this.options.settings.now) : null, f.bears, it);
    this.needs.show(f.life, body, it?.vitals, it?.rides);
    this.peril.show({ glows: this.mine.now.hurtGlow, signs: this.mine.now.foeSign });
    this.ails.show(cockpit.perils.ails, this.needs.element.classList.contains('is-wide') ? this.vitals.element : this.needs.element, cockpit.web);
    this.growth.show(body.growth, f.life, it !== null);
    cockpit.grown = body.growth >= 1;
    this.end.show(f.end);
    // With the jolt of every single pebble taken out, but no later than she is.
    cockpit.speed += ((cockpit.steers?.speed ?? body.speed) - cockpit.speed) * 0.35;
    if (soon) this.pace(body);
    if (soon && this.options.stats !== undefined) this.toSpend(this.options.stats.learning() || isDead(f.life) ? 0 : pointsLeft(f.life));

    if (this.layout.brings) {
      this.layout.brings = false;
      cockpit.notice = KEPT_WORDS;
      cockpit.noticeUntil = now + KEPT_FOR;
    }
    if (link.refused > this.refused) this.refusedUntil = now + REFUSED_FOR;
    this.refused = link.refused;
    this.alert.say(linkWords(link.state) || (now < this.refusedUntil ? 'The room moved you back' : now < cockpit.noticeUntil ? cockpit.notice : cockpit.testing ? '' : arrivingWords(f.arrived)));
    this.ask.show(cockpit.panelOpen || cockpit.testing || cockpit.editing, now);
    const players = link.state === 'online' ? link.players : 0;
    if (players !== this.playersShown) {
      this.playersShown = players;
      this.people.say(players === 0 ? '' : players === 1 ? 'Nobody else here yet' : `${players} players here`);
    }

    if (f.loadingSquares === 0) this.loadingSince = null;
    else this.loadingSince ??= now;
    const { testInfo } = this.mine.now;
    this.loading.say(this.loadingSince !== null && now - this.loadingSince > LOADING_AFTER && testInfo !== 'detailed' ? 'Loading land nearby' : '');

    if (testInfo === 'off') this.test.say('');
    // Asked for just now, it doesn't wait.
    if (now - this.toldAt < TELL && testInfo === this.told) return;
    this.told = testInfo;
    this.toldAt = now;
    this.guards.say((f.guards ?? []).join('\n'));
    this.panel.tell(f.fps, f.slowest, arrivingWords(f.arrived));
    const { lately = UNKNOWN } = f;
    if (testInfo === 'compact') this.test.say(compactWords(f.fps, lately));
    else if (testInfo === 'detailed') {
      const room = link.roundTripMs === null ? '' : `\n${link.roundTripMs.toFixed(0)} ms to the room, ${link.refused} moves refused`;
      const { pictures, maps } = this.options, dress = pictures === undefined ? '' : ` · ${pictures.brief}`, map = maps === undefined || !this.mine.now.minimap ? '' : `\nSmall map: ${maps.cost.words}`;
      this.test.say(`${framesWords(f.fps, f.slowest, lately)}\nSharpness: ${f.sharpness}\nTriangles: ${trianglesWords(f.triangles)}\n${f.loadingSquares} squares loading${dress}${map}${room}`);
    }
  }

  /** She has points to spend: how many stands small on the button of the menu, and beside Stats in it. Nothing moves and nothing is said of it. */
  private toSpend(points: number): void {
    if (points === this.points) return;
    this.points = points;
    const menu = this.element.querySelector('.hud-menu') as HTMLElement, mark = menu.querySelector('b') as HTMLElement;
    mark.hidden = points <= 0;
    mark.textContent = points > 99 ? '99+' : String(points);
    menu.setAttribute('aria-label', points > 0 ? `Menu, ${pointsWords(points)} to spend` : 'Menu');
    this.panel.tellPoints(points);
  }

  /** What is in her inventory, for her slots, and what is to be taken out of it: one of that kind, and it lies before her. */
  private stock(bag: readonly Item[] | undefined): void {
    if (bag !== this.bagged) {
      this.bagged = bag;
      cockpit.items = bag === undefined || bag.length === 0 ? NO_ITEMS : new Map(heapsOf(bag).map((heap): [ItemUse, number] => [itemUse(heap), heap.names.length]));
    }
    const { takesOut } = cockpit;
    if (takesOut === null) return;
    cockpit.takesOut = null;
    const names = heapsOf(bag ?? []).find((heap) => itemUse(heap) === takesOut)?.names ?? [];
    if (names.length > 0) this.options.bag?.on({ does: 'drop', names: names.slice(-1) });
  }
  private bagged: readonly Item[] | undefined = undefined;

  /** Travelling: what there is to choose from, and the way there. */
  private away({ ways = null, journey = null }: HudFrame, passed: number): void {
    if (ways !== this.ways) {
      this.ways = ways;
      this.panel.tellWays(ways);
    }
    const { asks } = cockpit;
    if (asks !== null) {
      cockpit.asks = null;
      if (asks === 'menu' || asks === 'map') this.asked(asks === 'map');
      else if (asks === 'chat') this.chat.open(true);
      else if (asks === 'edit') {
        // The menu is what stills the game meanwhile. It makes way at once.
        this.panel.open('settings');
        this.arrange();
      }
      else this.panel.open(asks);
    }
    if (cockpit.wantsBag) {
      cockpit.wantsBag = false;
      if (this.options.bag !== undefined) this.panel.open('bag');
    }
    if (cockpit.wantsAway) {
      cockpit.wantsAway = false;
      if (ways !== null) this.panel.open('travel');
    }
    this.journey.show(journey, passed);
  }

  /** Into the tutorial anthill, through all of it, and out again. True when she has gone in or out: her quests are others now. */
  private schooled({ school = null }: HudFrame): boolean {
    const was = this.school, moved = this.journal !== null && (was === null) !== (school === null);
    this.out.show(school);
    if (school === was) return false;
    this.school = school;
    // Of what was to be done on the one side nothing goes for the other.
    if (moved) this.queen.hush();
    if (moved && school !== null) {
      // Once more from the first thing on.
      this.pins.startAfresh();
      this.lessons.startAfresh();
    } else if (moved && was !== null && !was.visits) this.queen.say(QUEEN_SAYS[was.through ? 'done' : 'skipped']);
    else if (this.journal !== null && school?.through === true && was?.through === false && !school.visits) this.queen.say(QUEEN_SAYS.goodbye, 3.5);
    return moved;
  }

  /** What she is at, where that is, and what has just come of it. `moved`: what she was at before has nothing to do with it. */
  private quests(f: HudFrame, passed: number, soon: boolean, moved: boolean): void {
    const { journal = null, aims = NOWHERE, wayOf, body, life, end, journey = null } = f;
    if (journal !== this.journal) {
      if (this.journal !== null && journal !== null && !moved) {
        this.done.tell(newsOf(this.journal, journal));
        // What the Queen was about to say of a lesson that is behind her by now is no use to her: she hears of the one that is hers now instead (two at the store are done in one meal).
        const before = this.journal, now = lessonOf(journal), stale = this.toldOf !== null && journal.quests.some((q) => q.id === this.toldOf && q.finished), next = now !== undefined && (stale || !before.quests.some((b) => b.id === now.id)) ? now : undefined;
        // One that wasn't there before comes of what she has just done, and the Queen says why.
        if (next !== undefined) this.queen.tell(next);
        else if (stale) this.queen.hush();
        this.toldOf = next?.id ?? (stale ? null : this.toldOf);
      } else if (moved && this.school !== null && journal !== null && journal.quests.length > 0) this.queen.tell(lessonOf(journal) ?? journal.quests[0], 1);
      this.journal = journal;
      this.panel.tellJournal(journal);
      if (journal !== null) this.greet(life);
      this.pin();
    }
    this.marks.show(f.looks ?? body, cockpit.bearing, aims, soon, f.looks === undefined ? wayOf : undefined);
    // What she reads has to wait while something else is in front of it.
    if (cockpit.panelOpen || cockpit.testing || end !== null || journey !== null || this.grown.pass(passed) || this.won.pass(passed) || this.claims.pass(this.options.claims?.now() ?? null) || this.asks.pass(this.options.asked?.now() ?? NO_QUESTIONS)) {
      this.helps.pass(passed, false);
      return;
    }
    if (this.helps.pass(passed, true)) return;
    // The first time that there is work for her that comes again she is told so, when nothing else is being said.
    if (!this.pins.works && (journal?.boards?.length ?? 0) > 0 && this.queen.silent && this.done.element.hidden) {
      this.pins.set({ works: true });
      this.queen.say(QUEEN_WORKS);
    }
    // The wheel is where her card is: whoever has opened it has understood.
    if (cockpit.signals.isOpen && !this.queen.silent) this.queen.hush();
    this.done.pass(passed);
    this.queen.pass(passed);
  }

  /** Help lies in one of her slots: then it needs no button in the middle of the screen. */
  private get callInBar(): boolean {
    return this.options.hotbar?.now.slots.includes('call') === true;
  }

  /** Whom she fights, and calling for help: before the first bite too, when something big is near. */
  private fights({ foe = null, call = null }: HudFrame): void {
    const about = call?.about ?? '', words = call === null ? '' : callWords(call.now), could = cockpit.abilities.now('call').shown, can = could && !this.callInBar, health = this.mine.now.foeHealth, shown = `${about}|${words}|${could}|${can}|${health}`;
    if (foe === this.foe && shown === this.callShown) return;
    this.foe = foe;
    this.callShown = shown;
    this.calls = { can: could, called: words !== '' };
    // What it can still take shows in how it moves. Only who has asked for it sees it in numbers (`mine.ts`).
    const element = this.element.querySelector('.hud-foe') as HTMLElement, part = (tag: string): HTMLElement => element.querySelector(tag) as HTMLElement, torpor = foe?.torpor, sees = foe !== null && health && torpor === undefined, there = foe !== null && (sees || foe.health > 0);
    element.hidden = !there && !can && words === '';
    if (element.hidden) return;
    part('span').textContent = foe?.name ?? (about === '' ? 'Nestmates' : about);
    part('b').hidden = part('i').hidden = !sees;
    if (sees) {
      part('b').textContent = `${foe.health} / ${foe.most}`;
      part('u').style.transform = `scaleX(${(foe.health / foe.most).toFixed(3)})`;
    }
    const knock = element.querySelector('.foe-knock') as HTMLElement;
    knock.hidden = foe === null || torpor === undefined;
    if (foe !== null && torpor !== undefined) {
      const [wounds, sleep] = [...knock.querySelectorAll('p')], bar = (line: Element, has: number, most: number): void => {
        (line.querySelector('u') as HTMLElement).style.transform = `scaleX(${Math.min(1, has / Math.max(1, most)).toFixed(3)})`;
        (line.querySelector('b') as HTMLElement).textContent = `${has.toLocaleString('en-US')} / ${most.toLocaleString('en-US')}`;
      };
      bar(wounds, foe.health, foe.most);
      bar(sleep, torpor.has, torpor.most);
      (knock.querySelector('small') as HTMLElement).textContent = torpor.tames ? 'Wild · Knockout tame' : 'Wild · Can’t be tamed asleep';
      (knock.querySelector('strong') as HTMLElement).textContent = torpor.stings <= 0 ? 'Falling asleep' : `About ${torpor.stings} more ${torpor.stings === 1 ? 'sting' : 'stings'} to knock it out`;
    }
    const line = element.querySelector(':scope > em') as HTMLElement;
    line.textContent = words;
    line.hidden = words === '';
    part('button').hidden = !can;
  }

  /** She has come to a new stage of her life. */
  grew(what: Grown): void {
    this.grown.tell(what);
  }

  /** An animal is hers from now on. */
  trusted(it: Recruited): void {
    this.won.tell(it);
  }

  /** The page of one of hers on which she shares it. */
  opensShares(id: string): void {
    this.panel.openAnimal(id, true);
  }

  /** Something to be proud of, for a moment at the top. */
  cheer(words: string, gain: string): void {
    this.done.tell([{ words, gain }]);
  }

  /** The line of the tutorial that is on, when nothing else is being said and she can do what it asks. */
  private teach({ body, life, end, prey = Infinity, aims = NOWHERE, wayOf, within = false, journey = null }: HudFrame, passed: number): void {
    // In the tutorial anthill, and when she has just met something, what to do now stands beside what the Queen says about it: a hunter doesn't wait until she is through.
    const free = !cockpit.panelOpen && !cockpit.testing && this.grown.element.hidden && this.won.element.hidden && this.claims.element.hidden && this.asks.element.hidden && end === null && journey === null && (this.school !== null || this.pinned[0]?.first !== undefined || (this.queen.silent && this.done.element.hidden));
    if (free) {
      const at = this.pinned.length === 1 ? this.pinned[0] : null, aim = at === null ? undefined : aims.find((a) => a.quest === at.id), top = aim?.shape === 'top' ? aim.foot : null;
      const { abilities } = cockpit, bite = abilities.now('bite'), grip = abilities.now('grip');
      this.lessons.pass({
        quest: at?.id ?? null, count: at?.done ?? 0, finished: this.behind,
        away: aim === undefined ? Infinity : wayOf?.(aim)?.left ?? farTo(body, nextOf(body, aim)), leads: aim !== undefined && aim.shape !== 'mouth',
        there: aim?.shape === 'go' && Math.hypot(aim.at.wx - body.at.wx, aim.at.wz - body.at.wz) < aim.round * IN_ROOM && Math.abs(aim.height - body.height) < IN_ROOM,
        bearing: cockpit.bearing, travelled: body.travelled, food: life.food, water: life.water, held: inCrop(life), flask: inCrop(life) / cropSpace(life),
        mouth: cockpit.eatDim ? null : cockpit.eat, mouthFrom: cockpit.eatOwn ? 'flask' : 'here', saved: cockpit.reserve !== null, grabs: cockpit.grabs, carries: cockpit.carries, collects: cockpit.collects, bagged: (life.bag ?? []).filter(({ look }) => isFood(look)).length,
        full: cockpit.eatStore, school: this.school !== null, pace: this.mine.now.pace, stamina: body.stamina, repose: body.repose,
        byClimb: top !== null && Math.hypot(top.at.wx - body.at.wx, top.at.wz - body.at.wz) < BY_CLIMB, steep: body.mode === 'surface' && body.up.y < STEEP,
        canFly: canFly(body), flying: isFlying(body), caught: cockpit.caught, prey, canBite: bite.shown && bite.near && cockpit.web === null, bites: bite.landed, canGrip: grip.shown && grip.near, grips: grip.landed, canCall: this.calls.can, called: this.calls.called, foe: this.foe !== null,
        senses: abilities.now('sense').state === 'active', wheel: cockpit.signals.isOpen, lacks: cockpit.signals.lacks !== null, points: this.points, had: at?.had ?? NOTHING_HAD, taming: cockpit.taming, hunts: aims.some((a) => a.sort === 'prey' && a.shape === 'mouth' && !within && a.what !== 'Way out'),
      }, passed);
    }
    this.lesson.show(free, this.school);
    this.tracker.say(!this.lesson.element.hidden || !this.out.element.hidden);
  }

  /** The Queen speaks to everybody who has just hatched, and once to whoever was here before she had anything to say. */
  private greet(life: Life): void {
    if (this.greeted) return;
    this.greeted = true;
    const newborn = life.lived < NEWBORN && life.firsts.length === 0;
    if (!newborn && this.pins.greeted) return;
    if (newborn) {
      this.pins.startAfresh();
      this.lessons.startAfresh();
    }
    this.pins.set({ greeted: true });
    const first = this.journal === null ? undefined : lessonOf(this.journal);
    if (newborn && first !== undefined) this.queen.tell(first, 1);
    else this.queen.speak(newborn, this.journal?.quests.find((q) => !q.finished) ?? null);
  }

  /** One of her first quests that she is near to by now, or null. */
  comesNear(quest: string | null): void {
    if (quest === this.pins.near) return;
    this.pins.near = quest;
    this.pin();
    // A lesson for the first time she meets something: the Queen says what there is to know of it, once.
    const met = quest === null ? undefined : this.pinned.find((q) => q.id === quest && q.first !== undefined);
    if (met === undefined || this.met.has(met.id)) return;
    this.met.add(met.id);
    this.queen.tell(met, MEETS_AFTER);
  }

  /** Which quests she is at has changed, or something about one of them. */
  private pin(): void {
    const quests = this.journal?.quests ?? [];
    this.behind = quests.filter((q) => q.finished).map((q) => q.id);
    // In the tutorial anthill it is one at a time.
    this.pins.learning = quests.some((q) => q.intro && !q.finished);
    this.pinned = this.pins.shown(quests);
    this.tracker.show(this.pinned);
  }

  /** What the pace picker says: what each pace is for this ant in this world, and which one she is really at. */
  private pace(body: AntBody): void {
    const { steers } = cockpit;
    if (steers !== null) {
      // An animal's own, as fast as it goes with her.
      this.pacedFor = null;
      cockpit.speeds = steers.paces.map((cm) => `${Number(cm.toFixed(1))} cm/s`);
      cockpit.going = cockpit.speed < 0.3 ? 0 : 1 + steers.paces.filter((cm) => cm < cockpit.speed * 0.95).length;
      cockpit.going = Math.min(steers.paces.length, cockpit.going);
      return;
    }
    const { kind, mode } = body, settings = this.options.settings.now, { pacedFor } = this;
    // While she grows they change so slowly that a hundredth of her growing is soon enough.
    if (pacedFor === null || pacedFor.kind !== kind || pacedFor.settings !== settings || Math.abs(pacedFor.growth - body.growth) >= 0.01) {
      this.pacedFor = { kind, growth: body.growth, settings };
      cockpit.speeds = PACES.map((_, i) => `${Number(speedAt(body, i + 1, settings).toFixed(2))} cm/s`);
    }
    const level = mode === 'air' ? 0 : levelAt(body, cockpit.speed, settings);
    // On the line between two paces it stays with the one it had.
    if (Math.abs(level - cockpit.going) > 0.58 || level < 0.5) cockpit.going = Math.round(level);
  }

  /** The menu makes way, and everything that can be moved shows, with something in it. `done`: what comes after it, or else it is back into the game. */
  arrange(done = (): void => this.panel.close()): void {
    if (this.editor !== null) return;
    this.after = done;
    this.dressForMoving(true);
    this.editor = new LayoutEditor(this.layout, () => this.arranged(), (on) => this.pose(on), this.options.still === true ? null : () => {
      cockpit.arranges = true;
      this.arranged();
    });
    this.element.append(this.editor.element);
    this.editor.open();
  }

  private arranged(): void {
    this.editor?.dispose();
    this.editor = null;
    this.dressForMoving(false);
    this.after();
  }

  private dressForMoving(on: boolean): void {
    cockpit.editing = on;
    this.layout.refresh();
    this.element.classList.toggle('is-arranging', on);
    this.pose(on && cockpit.examples);
  }

  /** What is shown while the controls are arranged: what is there just now, or an example in every piece. Without examples a piece with nothing in it is only an outline. */
  private pose(examples: boolean): void {
    const { editing } = cockpit;
    cockpit.examples = examples;
    this.alert.sample(editing ? 'Messages show here' : null, !examples);
    this.loading.sample(examples ? 'Loading land nearby' : null);
    this.tracker.sample(editing, examples);
    this.growth.sample(examples);
    this.chat.arrange(editing, examples);
    if (examples) this.marks.sample(true);
    else this.marks.again();
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    const does = this.keys.actionOf(e.code), map = does === 'map', chat = does === 'chat', isBusy = this.panel.isOpen || this.editor !== null;
    if ((does !== 'menu' && !map && !chat) || e.repeat || cockpit.testing || ((map || chat) && isTyping(e))) return;
    // The chat's key opens it and is ready to write. Escape puts it away before it brings the menu.
    if (chat) {
      if (!isBusy && !isOnButton(e)) this.chat.open(true);
    } else if (e.code === 'Escape' && !isBusy && this.chat.isOpen) this.chat.close();
    else this.asked(map);
  };

  /** The map's key, or the menu's. */
  private asked(map: boolean): void {
    if (this.editor !== null) {
      if (!map && !this.editor.back()) this.arranged();
    } else if (map) this.panel.turnMap();
    else this.panel.toggle();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.editor?.dispose();
    for (const off of this.off) off();
    this.chat.dispose();
    this.panel.dispose();
    cockpit.panelOpen = cockpit.editing = false;
    this.element.remove();
  }
}

/** Marks for a turn and a half, so the strip never shows its end. */
function stripMarks(): string {
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  let out = '';
  for (let d = -90; d <= 450; d += 15) {
    const name = d % 45 === 0 ? names[(((d / 45) % 8) + 8) % 8] : '';
    const kind = name === '' ? 'tick' : name.length === 1 ? 'main' : 'half';
    out += `<i class="hud-${kind}${name === 'N' ? ' hud-north' : ''}" style="left:${(d * STRIP).toFixed(1)}px">${name}</i>`;
  }
  return out;
}
