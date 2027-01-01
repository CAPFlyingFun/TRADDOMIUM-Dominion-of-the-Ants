/**
 * THE THUMBS. Turns touches and keys into what the ant wants and how the camera
 * turns, and draws the stick and the buttons.
 *
 * Left thumb: the stick, which rests where the player put it and comes to
 * wherever the thumb lands. Right thumb: drag to look, two fingers to zoom, and
 * the buttons. What each finger is doing is worked out in `thumbs.ts`, and what
 * the stick's rings do to her pace in `pacing.ts`; this file only listens and draws.
 *
 * THE STICK STANDS STILL ONCE IT IS HELD, and its padlock with it. It is put
 * down in one place only, where a new thumb lands (`anchor`). It stays for as long as
 * it is held, and while she is locked until she is unlocked: a thumb that lands
 * meanwhile steers her from wherever it is, and moves nothing.
 *
 * NOTHING MAY LEAVE HER WALKING. A finger can end in many ways besides lifting:
 * it slides off the glass, a call comes in, the app goes behind another. Each
 * of those lets go of everything.
 *
 * THE LOCK is the one exception, and only on purpose: `travelLock.ts`. A thumb has
 * to be LIFTED on the padlock or beyond it. A touch the phone takes away, wherever
 * it was, never locks her, and everything in the paragraph above unlocks her too,
 * except the lifting of fingers, which is the whole point of it.
 */
import { putAway } from '../abilities/loadout';
import { ABILITIES, ABILITY_IDS, isAbilityId } from '../abilities/table';
import type { Target } from '../aim/contract';
import type { Tag } from '../aim/Highlight';
import { SQUARE } from '../aim/style';
import { RUSH, type PaceId } from '../ants/paces';
import type { AnimalTag } from '../dev/AnimalWatch';
import { isDeed, isItem, isPage } from '../hotbar/bar';
import type { HotbarBox, SlotUse } from '../hotbar/contract';
import { Hotbar } from '../hotbar/Hotbar';
import { ANT, menuOf, pickOf, setOf, type ActionSet, type BigId, type Deed } from '../hotbar/sets';
import type { ActionId, Hands, KeyCode, KeysBox } from '../keys/contract';
import { isAction, PlayerKeys } from '../keys/keys';
import { Pad } from '../keys/Pad';
import { MineBox } from '../mine';
import { ORDERS } from '../orders/contract';
import { Arranger } from './Arranger';
import { AimTag } from './AimTag';
import { AnimalTags, type Box } from './AnimalTags';
import type { CardRoom } from './cardSpot';
import { cockpit, clearCockpit, hushed } from './cockpit';
import type { CardDoes } from '../inspect/contract';
import { ACT, CARD, CreatureCard, LOOK, PIN, TRACK } from './CreatureCard';
import { Crosshair, OPENS } from './Crosshair';
import type { Mode, Point } from './design';
import { measureGlass, measureMissing, type Glass } from './glass';
import { firstHands, handsOf, isOnButton, isTyping } from './hands';
import { HotbarView } from './HotbarView';
import { FACES, ICONS } from './icons';
import { isButton, LayoutBox, type Movable } from './layout';
import { DO, EDIT, MoreMenu } from './MoreMenu';
import { SEES, ViewMenu } from './ViewMenu';
import { PacePicker } from './PacePicker';
import { carryOf, Leading, type Chance, type Verb } from './interact';
import { Pills, SAMPLE } from './Pills';
import { holeSpots } from './places';
import type { Room, Spot } from './room';
import { isTaken } from '../control/hold';
import { HOLD, TILT } from '../settings';
import { motion } from './motion';
import { Throttle } from './throttle';
import { LOCK_ROUND, placeStick, ringOf, RINGS, shareOfPush, STICK_NEAR, STICK_RADIUS, STICK_SIDE, STICK_SIZE, Thumbs, within, type Move, type StickSpot } from './thumbs';
import { SET, Submenu } from './Submenu';
import { pickedSting } from '../knock/stings';
import type { SpeciesId } from '../ants/species';
import { LET_GO_WORDS, TravelLock, type LetGo } from './travelLock';
import { INSIDE_BUTTON, UseButton, writeWord } from './UseButton';
import { isThere, nowOf, wordOfUse } from './uses';
import { SIGNAL, Wheel } from './Wheel';

export interface ControlFrame {
  /** Where the stick is, the rim at 1, and never past it. Up is away from the camera. */
  readonly moveX: number;
  readonly moveY: number;
  /** Look drag since the last frame, radians. */
  readonly turn: number;
  readonly tilt: number;
  /** Pinch or wheel since the last frame: above 1 is farther away. */
  readonly zoom: number;
  /** Pressed since the last frame. */
  readonly fly: boolean;
  readonly lift: number;
  /** She is flown by tilting the phone: it answers at once, and the view nods this far down with it, radians. */
  readonly yoke: boolean;
  readonly nod: number;
  /** Pressed since the last frame. */
  readonly jump: boolean;
  readonly grab: boolean;
  /** Eat or Drink: held, for as long as she keeps at it. */
  readonly eat: boolean;
  /** The same, and out of her second stomach, whatever is before her. */
  readonly reserve: boolean;
  /** Pressed since the last frame: lie down, sleep, get up. And: get up, and nothing else. */
  readonly rest: boolean;
  readonly wake: boolean;
  /** Struggle, caught in a web: pressed since the last frame, and still held. */
  readonly pull: boolean;
  readonly pulls: boolean;
  readonly switchView: boolean;
  /** She keeps going by herself (`course.ts`). `lockX`, `lockY`: which way the push was when she was locked. */
  readonly locked: boolean;
  readonly lockX: number;
  readonly lockY: number;
  /** Locked: how hard she is being steered, −1 left .. 1 right. */
  readonly steer: number;
}

/** What the buttons of the pace picker are called, before the pace's own name, and the one that opens it. */
const PACE = 'pace-';
const PICK = 'pace-menu';
type ButtonId = 'rise' | 'land' | 'jump' | 'grab' | 'bite' | 'sting' | 'grip' | 'view' | 'lock';

/** What she can do in a fight, each on a big button that goes by the same name. */
const FIGHTS = ['bite', 'sting', 'grip'] as const;

/** Shares of the stick's reach: a sideways wobble that isn't steering, and how far back is a wish to stop. */
const STEER_FROM = 0.2;
const STOP_FROM = 0.45;
/** Milliseconds the reason for unlocking stays up. */
const SAY_FOR = 2600;
/** What is bigger than the piece of the screen it belongs to, or hangs out of it. */
const HANGS_OUT = '.crosshair > span, .hud-aim, .hud-foe, .hud-heavy, .hud-queen, .hud-quests > *, .hud-side > *, .creature, .chat';
/** Where the drawn thumb rests while she is locked, as a share of the reach. A thumb on the glass moves it from there. */
const LOCKED_REST = 0.72;
const SLOT = 'slot-';
/** Pieces of the screen that are pressed, besides the buttons (`isButton`). All others only say something. */
const PRESSED: ReadonlySet<string> = new Set(['hotbar', 'paces', 'view', 'menu', 'map', 'chat']);
/** What is said in the room, while that is open (`ChatPanel.ts`). It lies over everything else at the left. */
const CHAT = '.chat:not([hidden])';
/** A finger beside the open wheel that has moved less than this, points, and lifts within so long, ms, was a tap: it closes it. */
const TAPS = { slips: 10, ms: 320 };
/** Milliseconds: the thumb that locked her is still on the padlock, and one that bounces isn't a tap to unlock. */
const LOCK_BOUNCE = 250;
/** How far the throttle's handle goes either way from the middle, as a share of the stick's radius. */
const TRAVEL = 0.8;

/** What is before her is done with one of these, a pill or the key for the first of them (`interact.ts`). As long as one of them is pressed, they stay what they are. */
const LEADS = ['act', 'other'] as const;
type LeadId = (typeof LEADS)[number];

/** Keys that would scroll the page or press whatever was last clicked. */
const PAGE_KEYS = new Set(['Space', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
/** Milliseconds from one turn of the wheel that counts as a key to the next: on a flat pad one stroke is dozens. */
const WHEEL_APART = 120;
const NOWHERE: Move = Object.freeze({ x: 0, y: 0 });
/** What Carry says while everything is there to be arranged. */
const POSED: Chance = Object.freeze({ verb: 'grab', dim: false, store: false });
/** A bar for whoever has none: only as long as the game is open. */
export const looseBar = (): HotbarBox => new Hotbar({ who: () => ({ kind: 'worker', growth: 1 }), world: () => ({ fantasyAbilities: 0 }), fought: () => Infinity });

export class Controls {
  /** The keys and buttons that are down, and what each of them does. */
  private readonly keys = new Map<KeyCode, ActionId>();
  /** What is being pressed, by the button or the key it is pressed with: it is let go of with that, whatever lies in the slot by then. */
  private readonly presses = new Map<string, SlotUse>();
  /** The same for what is before her. */
  private readonly doing = new Map<LeadId, Verb>();
  /** What is on the pill just now, and on the second one. */
  private readonly leading = new Leading();
  /** The slot, or the big button that can be set to several things, a finger has landed on: what a tap does, once it lifts, and what holding it opens, if that does nothing else. */
  private landed: { readonly finger: number; readonly button: string; readonly at: number; readonly does: (() => void) | null; readonly opens: 'menu' | 'slots' | null; due?: boolean } | null = null;
  /** What whoever the player moves can do. */
  private set: ActionSet = setOf({ creature: ANT });
  /** What Carry does just now. */
  private carries: Chance = { verb: 'grab', dim: true, store: false };
  /** What was used last. */
  private used: Hands = firstHands();
  private readonly pad = new Pad();
  /** The mouse took hold of a button or of the stick. */
  private mouseBusy = false;
  private wheelAt = -Infinity;
  private readonly off: (() => void)[] = [];
  private readonly thumbs = new Thumbs();
  /** What the stick is while she is flown by tilting the phone. */
  private readonly throttle = new Throttle();
  readonly lock = new TravelLock();
  /** The player pulled back to stop. That push is used up: it doesn't also walk her backward. */
  private hush = false;
  /** Where the stick stands now, where it rests with nobody on it, and how big it is. */
  private anchor: StickSpot = { x: 0, y: 0, lockAt: 0 };
  private rest: StickSpot = this.anchor;
  private size = STICK_SIZE;
  private glass: Glass = { wide: 0, high: 0, left: 0, right: 0, top: 0, bottom: 0 };
  private lockedAt = 0;
  private readonly nubAt: Move = { x: 0, y: 0 };
  private fly = false;
  private jump = false;
  private grab = false;
  private eat = false;
  private lie = false;
  private wake = false;
  private pull = false;
  private view = false;
  /** The panel was open last frame, and everything has been let go of. */
  private still = false;

  private readonly layer = document.createElement('div');
  private readonly ring = document.createElement('div');
  private readonly nub = document.createElement('div');
  private readonly lane = document.createElement('div');
  private readonly rings: HTMLElement[] = [];
  private readonly picker = new PacePicker((tray) => this.makeWay(tray));
  private readonly bar: HotbarView;
  private readonly pills: Pills;
  private readonly more: MoreMenu;
  /** What there is under View. */
  private readonly ways = new ViewMenu((tray) => this.makeWay(tray));
  private readonly submenu = new Submenu((tray) => this.makeWay(tray));
  private readonly arranger: Arranger;
  /** What she can tell others to do, and what she points at (`orders/`). */
  private readonly wheel: Wheel;
  private readonly cross = new Crosshair();
  private readonly label = new AimTag();
  /** Whom she looks at closely (`inspect/`), and whom the crosshair was on as a finger landed on the words under it: she goes on walking, and by the time it lifts that may be somebody else. */
  private readonly creature = new CreatureCard();
  private looked: Target | null = null;
  /** What the animals near her are at, for whoever watches them. */
  private readonly animals = new AnimalTags();
  /** What of the glass was taken when that was looked at last, and when it is to be looked at again, `performance.now()`. */
  private taken: Box[] = [];
  private looksAgain = 0;
  /** The finger that landed beside the wheel while that was open. */
  private aside: { readonly finger: number; readonly x: number; readonly y: number; readonly at: number } | null = null;
  private readonly buttons = new Map<ButtonId, HTMLButtonElement>();
  /** Those of `FIGHTS`, in the same order, and Carry. */
  private readonly fights: UseButton[] = [];
  private load!: UseButton;
  /** What the buttons last showed, so the page is touched only on a change. */
  private shown = '';
  /** The pointer that landed last, and where. */
  private newest = -1;
  private readonly newestAt: Move = { x: 0, y: 0 };

  private readonly push: Move = { x: 0, y: 0 };
  private readonly frame = {
    moveX: 0, moveY: 0, turn: 0, tilt: 0, zoom: 1, fly: false, lift: 0, yoke: false, nod: 0, jump: false, grab: false, eat: false, reserve: false, rest: false, wake: false, pull: false, pulls: false, switchView: false,
    locked: false, lockX: 0, lockY: 1, steer: 0,
  };

  constructor(
    private readonly surface: HTMLElement, private readonly mine = new MineBox(), private readonly layout = new LayoutBox(),
    private readonly box: KeysBox = new PlayerKeys(), private readonly hotbar: HotbarBox = looseBar(),
  ) {
    clearCockpit();
    this.using(this.used);
    this.bar = new HotbarView(hotbar, box);
    this.pills = new Pills(box);
    this.more = new MoreMenu(hotbar, box, (tray) => this.makeWay(tray));
    this.arranger = new Arranger(hotbar, this.bar.element, (tray) => {
      this.layer.classList.toggle('is-arranging', tray !== null);
      this.makeWay(tray);
    });
    this.wheel = new Wheel({
      signals: () => cockpit.signals, far: () => this.mine.now.followFar, onFar: (followFar) => this.mine.change({ followFar }), tell: (words) => this.tell(words), onOpen: (parts) => this.makeWay(parts),
      onHelp: () => {
        cockpit.abilities.press('call');
        cockpit.abilities.letGo('call');
      },
    });
    layout.names = (id, mode) => this.nameOf(id, mode);
    this.build();
    this.listen();
    this.measure();
    this.show();
    const wants = (): void => motion.want(this.mine.now.tilt !== 'off');
    wants();
    this.off.push(this.mine.onChange(wants), this.mine.onChange(() => this.using(this.used)), () => motion.want(false), motion.onChange(() => {
      if (motion.state === 'denied') this.tell('No tilt: the motion sensor was not allowed');
    }));
  }

  /** `dt`: seconds since the last one, for what the phone's tilt does in it. */
  read(dt = 0): ControlFrame {
    const f = this.frame;
    this.thumbs.take(f);
    if (this.mine.now.controller) this.heedPad(f, dt);
    if (hushed()) {
      if (!this.still) this.release();
      f.turn = f.tilt = 0;
      f.zoom = 1;
    }
    this.still = hushed();
    this.holdOn();
    if (cockpit.arranges && !this.still) {
      cockpit.arranges = false;
      this.arrange();
    }
    const { tilt, tiltSense, pitchSense } = this.mine.now, tilted = motion.tilt.read(tilt, cockpit.flying, this.still, tiltSense / 100, pitchSense / 100, dt);
    f.turn += tilted.turn;
    f.tilt += tilted.pitch;
    // Locked, she is steered and the view comes round with her. Otherwise she goes where the view looks.
    if (!this.lock.on) f.turn += tilted.steer * TILT.turn * dt;
    this.changeOver(tilt !== 'off' && motion.tilt.known && cockpit.flying && !cockpit.editing);
    f.yoke = this.throttle.on;
    f.nod = tilted.nod;
    const stick = this.thumbs.stick;
    const { right, away } = this.pushed();
    f.steer = 0;
    const { x: sx, y: down } = this.thumbs.drag(this.push);
    const sy = -down;
    if (this.lock.on) {
      if ((sy < -STOP_FROM && -sy > Math.abs(sx)) || away < -STOP_FROM) {
        this.unlock('player');
        this.hush = true;
      } else {
        const aside = Math.min(1, Math.max(0, (Math.abs(sx) - STEER_FROM) / (1 - STEER_FROM)));
        f.steer = Math.min(1, Math.max(-1, Math.sign(sx) * aside + right + tilted.steer));
      }
    }
    if (this.hush && away > -STEER_FROM && (stick === null || Math.hypot(sx, sy) < STEER_FROM)) this.hush = false;
    f.locked = this.lock.on;
    if (this.lock.on || this.hush) {
      f.moveX = 0;
      f.moveY = this.lock.on ? 1 : 0;
    } else if (this.throttle.on && right === 0 && away === 0) {
      const { throttle } = this, was = throttle.at;
      throttle.feel(stick, 2 * STICK_RADIUS * this.size * TRAVEL);
      if (throttle.at !== was) this.drawStick();
      f.moveX = 0;
      // The stick's middle ring asks for nothing.
      f.moveY = throttle.share === 0 ? 0 : RINGS[0] + (1 - RINGS[0]) * throttle.share;
    } else {
      this.push.x = sx + right;
      this.push.y = sy + away;
      within(this.push, 1);
      f.moveX = this.push.x;
      f.moveY = this.push.y;
    }
    this.finish(f, tilted.lift);
    return f;
  }

  /** She takes off or lands with the phone as her yoke: the stick becomes a throttle, or a stick again. */
  private changeOver(flown: boolean): void {
    const { throttle, thumbs, lock } = this;
    if (flown === throttle.on) return;
    if (flown) {
      // As fast as she was being sent already, so nothing changes with the change.
      const { x, y } = thumbs.drag(this.push);
      throttle.begin(lock.on ? 1 : y < 0 ? shareOfPush(Math.min(1, Math.hypot(x, y))) : 0);
      // It stays where it is put, so there is nothing left for the lock to do.
      lock.drop();
      this.hush = false;
    } else throttle.end();
    thumbs.startAfresh();
    const { stick } = thumbs;
    this.anchor = flown || stick === null || this.isFixed ? this.rest : placeStick(stick.x, stick.y, this.size, this.glass, this.pill());
    this.drawStick();
  }

  /** The part of a frame that is the same locked or not. */
  private finish(f: { -readonly [K in keyof ControlFrame]: ControlFrame[K] }, lift: number): void {
    f.fly = this.fly;
    f.jump = this.jump;
    f.grab = this.grab;
    // A tap is one mouthful, however short it was.
    f.eat = this.eat;
    f.pulls = false;
    for (const [by, verb] of this.doing) {
      if (!this.isOn(by)) this.doing.delete(by);
      else if (verb === 'eat' || verb === 'drink') f.eat = true;
      else if (verb === 'struggle') f.pulls = true;
    }
    f.reserve = this.pressing('reserve');
    // However a press ended, it is over.
    for (const [by, use] of this.presses) {
      if (this.thumbs.held(by) || this.held(by) === 1) continue;
      this.presses.delete(by);
      if (isAbilityId(use) && !this.pressing(use)) cockpit.abilities.letGo(use);
    }
    f.rest = this.lie;
    f.wake = this.wake;
    f.pull = this.pull;
    f.switchView = this.view;
    f.lift = Math.min(1, Math.max(-1, lift + this.held('up') - this.held('down')
      + (cockpit.flying ? +this.thumbs.held('rise') - +this.thumbs.held('jump') : 0)));
    this.fly = this.jump = this.grab = this.eat = this.lie = this.wake = this.pull = this.view = false;
    this.show();
  }

  /** Stop going by herself. Whoever asks says why, and the player is told when it wasn't her own doing. */
  unlock(why: LetGo): void {
    if (!this.lock.on) return;
    this.lock.drop();
    if (LET_GO_WORDS[why] !== '') this.tell(LET_GO_WORDS[why]);
    this.drawStick();
  }

  private tell(words: string): void {
    cockpit.notice = words;
    cockpit.noticeUntil = performance.now() + SAY_FOR;
  }

  /** Go on by herself, the way the push (right and up positive) points. */
  private engage(x: number, y: number): void {
    if (!this.mine.now.lock || hushed() || this.lock.on || this.throttle.on) return;
    const far = Math.hypot(x, y);
    this.frame.lockX = far === 0 ? 0 : x / far;
    this.frame.lockY = far === 0 ? 1 : y / far;
    this.lock.engage();
    this.lockedAt = performance.now();
    this.hush = false;
    this.drawStick();
  }

  get element(): HTMLElement {
    return this.surface;
  }

  /** Let go of every finger and key. */
  release(): void {
    this.unlock(hushed() ? 'menu' : 'away');
    this.hush = false;
    this.throttle.at = 0;
    this.thumbs.clear();
    this.keys.clear();
    this.presses.clear();
    this.doing.clear();
    for (const id of ABILITY_IDS) cockpit.abilities.still(id);
    this.fly = this.jump = this.grab = this.eat = this.lie = this.wake = this.pull = this.view = false;
    this.landed = null;
    this.putAway();
    this.unpress();
    this.drawStick();
  }

  dispose(): void {
    for (const off of this.off) off();
    this.layer.remove();
  }

  /** Is a finger or a key on it? */
  private isOn(id: LeadId): boolean {
    return this.thumbs.held(id) || this.held(id) === 1;
  }

  /** Is a key down that does this? */
  private held(what: string): 0 | 1 {
    for (const does of this.keys.values()) if (does === what) return 1;
    return 0;
  }

  /** Which way the keys and a controller's stick push her. */
  private pushed(): { readonly right: number; readonly away: number } {
    const by = this.mine.now.controller && !hushed() ? this.pad.move : NOWHERE;
    return { right: this.held('right') - this.held('left') + by.x, away: this.held('ahead') - this.held('back') + by.y };
  }

  private pressing(what: SlotUse): boolean {
    for (const use of this.presses.values()) if (use === what) return true;
    return false;
  }

  /** Thumbs or keys: the last one counts, unless she said which. */
  private using(used: Hands): void {
    this.used = used;
    cockpit.hands = handsOf(this.mine.now.touchShown, used);
  }

  // ---- What is drawn ------------------------------------------------------

  private build(): void {
    const { layer, ring, off, layout, picker } = this;
    layer.className = 'thumbs';
    // Under everything else there is.
    layer.append(this.animals.element);
    ring.className = 'stick';
    this.nub.className = 'stick-nub';
    const face = document.createElement('div');
    face.className = 'stick-face';
    ring.append(face);
    for (const share of RINGS) {
      const circle = document.createElement('div');
      circle.className = 'stick-ring';
      circle.style.width = circle.style.height = `${share * 100}%`;
      this.rings.push(circle);
      face.append(circle);
    }
    // Which way is which, between the last ring and the rim.
    face.insertAdjacentHTML('beforeend', '<i class="stick-way"></i>'.repeat(4));
    face.insertAdjacentHTML('beforeend', '<b class="throttle-fill"></b><b class="throttle-name">TILT</b>');
    this.lane.className = 'lane';
    this.lane.innerHTML = '<i></i><i></i><i></i>';
    ring.append(this.lane, this.nub);
    layer.append(ring);
    const pad = document.createElement('div');
    pad.className = 'pad';
    layer.append(pad);
    const add = (id: ButtonId, inside: string, label: string, into: HTMLElement): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `thumb-button thumb-${id}`;
      b.innerHTML = inside;
      b.setAttribute('aria-label', label);
      b.tabIndex = -1;
      b.dataset.button = id;
      this.buttons.set(id, b);
      into.append(b);
      return b;
    };
    off.push(layout.track({ id: 'stick', label: 'Joystick', element: face, size: STICK_SIZE, own: true }));
    const movable = (button: ButtonId, inside: string, into: HTMLElement, item: Omit<Movable, 'element'>, says = item.label): void => {
      off.push(layout.track({ ...item, element: add(button, inside, says, into) }));
    };
    // Under the round ones, so that what they can be hit by beyond their edge takes nothing of those.
    pad.append(this.pills.element, this.more.element);
    off.push(layout.track({ id: 'act', label: 'What’s before her', element: this.pills.element, air: { id: 'act', label: 'What’s before her' } }), layout.track({ id: 'more', label: 'More', element: this.more.element, air: { id: 'more', label: 'More' } }));
    for (const id of FIGHTS) {
      const { name } = ABILITIES[id];
      movable(id, INSIDE_BUTTON, pad, { id, label: name, air: { id, label: name } });
      this.fights.push(new UseButton(this.buttons.get(id) as HTMLButtonElement));
    }
    movable('grab', INSIDE_BUTTON, pad, { id: 'grab', label: 'Carry', air: { id: 'grab', label: 'Carry' } });
    this.load = new UseButton(this.buttons.get('grab') as HTMLButtonElement);
    movable('rise', `${FACES}${ICONS.fly}${ICONS.up}<span>Fly</span>`, pad, { id: 'fly', label: 'Fly', air: { id: 'up', label: 'Up' } });
    movable('land', `${FACES}${ICONS.land}<span>Land</span>`, pad, { id: 'land', label: 'Land', airOnly: true });
    movable('jump', `${FACES}${ICONS.jump}${ICONS.down}<span>Hop</span>`, pad, { id: 'hop', label: 'Hop', air: { id: 'down', label: 'Down' } });
    movable('view', `${ICONS.eye}<span>View</span>`, layer, { id: 'view', label: 'View' }, 'How she sees');
    // Last, so they lie over a stick that was put down close to them.
    layer.append(this.bar.element, picker.element);
    off.push(layout.track({ id: 'hotbar', label: 'Hotbar', element: this.bar.element }), layout.track({ id: 'paces', label: 'Speed', element: picker.element }));
    layer.append(this.creature.element, this.more.tray, this.ways.tray, this.submenu.element, this.arranger.element, this.arranger.ghost, this.label.element, this.cross.element, this.wheel.element);
    add('lock', ICONS.lock, 'Unlock', ring);
    off.push(layout.onChange(() => {
      this.measure();
      this.show();
    }), this.box.onChange(() => {
      this.pills.forget();
      this.show();
    }));
    this.surface.append(layer);
  }

  /** How big the glass is, and so where the stick rests and how big it is. */
  private measure(): void {
    this.glass = measureGlass();
    const { x, y } = this.layout.point('stick') as Point;
    this.size = this.layout.get('stick')?.size ?? STICK_SIZE;
    this.thumbs.radius = STICK_RADIUS * this.size;
    this.rest = placeStick(x, y, this.size, this.glass);
    this.drawStick();
    this.bar.dress(this.layout.look('hotbar'));
    this.creature.look();
    const spots = this.layout.spots(this.layout.mode), act = this.layout.items.filter(isButton).findIndex((i) => i.id === 'act'), at = spots[act];
    if (at !== undefined) this.pills.place(at, spots.filter((o) => o !== at), { left: 0, top: 0, right: this.glass.wide, bottom: this.glass.high });
  }

  /** The phone was turned, or the page is another size: whatever nobody has moved goes where it belongs now. */
  private turned(): void {
    this.putAway();
    this.layout.measure();
    this.measure();
  }

  /** Where the pace picker is, or null while it isn't on the page. */
  private pill(): Room | null {
    const box = this.picker.element.getBoundingClientRect();
    return box.width === 0 ? null : box;
  }

  /** What the card of a creature has to stand beside: all there is on the glass, and where a button comes and goes its place. A piece counts with whatever hangs out of it, and one whose box stays as it is (`spills`) only for what is in it. */
  private cardRoom(): CardRoom {
    const { glass, layout, rest, size } = this, { wide, high } = glass, round = 2 * STICK_RADIUS * size, boxesOf = (element: HTMLElement, spills: boolean): readonly DOMRect[] => {
      const own = element.getBoundingClientRect(), inside = [...element.children].map((e) => e.getBoundingClientRect());
      return spills ? inside : [own, ...inside.filter(({ left, top, right, bottom }) => left < own.left - 2 || top < own.top - 2 || right > own.right + 2 || bottom > own.bottom + 2)];
    };
    const spots = [...layout.items.filter((item) => !isButton(item) && item.id !== 'stick'), ...[...document.querySelectorAll<HTMLElement>(CHAT)].map((element) => ({ id: CHAT, element, spills: undefined }))].flatMap(({ id, element, spills }) => boxesOf(element, spills === true).map((box) => ({ id, box }))).filter(({ box }) => box.width > 0 && box.height > 0);
    const of = (pressed: boolean): Spot[] => spots.filter(({ id }) => PRESSED.has(id) === pressed).map(({ box }) => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2, w: box.width, h: box.height }));
    return {
      wide, high, presses: [...layout.spots(layout.mode), { x: rest.x, y: rest.y, w: round, h: round, shape: 'circle' }, ...of(true)], says: of(false),
      lock: [{ x: rest.x, y: rest.y - rest.lockAt, w: round * LOCK_ROUND, h: round * LOCK_ROUND }], hole: holeSpots(measureMissing(glass, layout.fit.screen).hole),
    };
  }

  /** Whatever something that has opened lies over fades and lets touches through, until that is put away. A list is what the wheel is made of: under that the slots make way too, and only the stick stays. */
  private makeWay(what: DOMRect | readonly DOMRect[] | null): void {
    const isWheel = Array.isArray(what), trays = (what === null ? [] : isWheel ? what : [what]) as readonly DOMRect[];
    for (const { id, element } of this.layout.items) {
      const box = trays.length === 0 || (isWheel ? id === 'stick' : id === 'paces' || id === 'hotbar') ? null : element.getBoundingClientRect();
      element.classList.toggle('is-behind', box !== null && trays.some((tray) => box.left < tray.right && tray.left < box.right && box.top < tray.bottom && tray.top < box.bottom));
    }
    // The hint hangs under the quests, and its place isn't in the layout.
    const hint = document.querySelector<HTMLElement>('.hud-lesson');
    if (hint === null) return;
    const box = isWheel || trays.length === 0 ? null : hint.getBoundingClientRect();
    hint.classList.toggle('is-behind', box !== null && trays.some((tray) => box.left < tray.right && tray.left < box.right && box.top < tray.bottom && tray.top < box.bottom));
  }

  /** The stick stands where it was put, or it comes to the thumb. */
  private get isFixed(): boolean {
    return this.mine.now.stick === 'fixed';
  }

  /** Is a touch here the stick's? On the stick itself, or, for a thumb, right beside it, or anywhere on the side of a floating one. */
  private steers(x: number, y: number, thumb: boolean): boolean {
    const { rest, glass, isFixed } = this, off = Math.hypot(x - rest.x, y - rest.y) / this.thumbs.radius;
    if (off <= 1) return true;
    if (!thumb || isFixed) return thumb && off <= STICK_NEAR;
    return rest.x < glass.wide / 2 ? x < glass.wide * STICK_SIDE : x > glass.wide * (1 - STICK_SIDE);
  }

  /** Something to be said over a thing in the world, or null, and over the animals near her. When the camera is in its place. */
  tag(tag: Tag | null, animals: readonly AnimalTag[] | null = null): void {
    const { crosshair, crossSize } = this.mine.now, { eyes, behind } = ORDERS.cross, isQuiet = hushed() || cockpit.editing || cockpit.signals.isOpen;
    this.label.put(isQuiet ? null : tag, this.glass, crosshair === 'off' ? null : { at: cockpit.firstPerson ? eyes : behind, round: (SQUARE * crossSize) / 200, said: this.cross.said });
    this.animals.put(isQuiet ? null : animals, this.glass, this.covered);
  }

  /** What of the glass is taken: the words over a thing, the buttons, the crosshair, and all that the screen has to say for itself. All but the first is read off the page, and so not more than twice a second. */
  private readonly covered = (): readonly Box[] => {
    const now = performance.now(), { label: { box } } = this;
    if (now >= this.looksAgain) this.looks(now);
    return box === null ? this.taken : [...this.taken, box];
  };

  private looks(now: number): void {
    this.looksAgain = now + 500;
    const parts = [...this.layout.items.map((i) => i.element), this.cross.element, ...document.querySelectorAll<HTMLElement>(HANGS_OUT)];
    this.taken = parts.filter((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden').map((e) => e.getBoundingClientRect()).filter((b) => b.width * b.height > 0);
  }

  /** Which buttons there are and how they look. Writes to the page only when something changed. */
  private show(): void {
    const { flies, tooYoung, flying, spent, firstPerson, editing } = cockpit;
    // The buttons have a layout for each. While they are being arranged, the tab says which.
    const air = editing ? this.layout.mode === 'air' : flying;
    // Arranged, they are as they are just now, or all of them have something in them. The other layout than the one she is in is only ever an example.
    const posing = editing && (cockpit.examples || air !== flying);
    const panelOpen = hushed();
    if (this.ways.isOpen) this.ways.show({ eyes: firstPerson, night: this.mine.now.night });
    if (panelOpen) this.putAway();
    this.picker.show({ pace: this.mine.now.pace, going: cockpit.going, speed: cockpit.speed, speeds: cockpit.speeds, most: posing ? RUSH : cockpit.most, flying: flying && !posing });
    const touch = cockpit.hands === 'touch', { mine: { now: own }, layout } = this, wings = flies && !tooYoung;
    this.wheel.show(!touch);
    // Whom she moves, and so which buttons there are and what lies in her slots. Arranged, they are still those of the one she moves.
    const moved = cockpit.steers, creature = moved === null ? ANT : moved.species ?? 'animal';
    this.set = setOf({ creature, species: cockpit.species, wings, leaps: moved?.leaps === true });
    layout.suit({ keys: !touch, wings, flier: this.set.flies === true, grown: cockpit.grown && !(editing && cockpit.examples), screen: own.screen, creature });
    layout.turn(air ? 'air' : 'ground');
    this.hotbar.turnTo(creature);
    const { set, hotbar } = this, { picks } = hotbar.now, isIn = (id: BigId): boolean => set.buttons.includes(id);
    cockpit.picks = picks;
    // While there is no slot for it, the crosshair itself is what opens the wheel.
    this.cross.show({ sees: cockpit.sees, signals: cockpit.signals, mine: own, firstPerson, still: panelOpen || editing, opens: touch && !hotbar.now.slots.includes('call'), looks: cockpit.looks });
    this.creature.show(cockpit.looks, panelOpen || editing || this.wheel.isOpen, () => this.cardRoom());
    this.bar.show(!touch, posing);
    this.arranger.show();
    this.leadOn(posing, pickOf(set, picks, 'grab') === 'collect');
    this.pills.show(this.leading.now, posing ? 0 : this.along, touch ? null : this.othersKey ? 'other' : '');
    this.pills.element.classList.toggle('is-absent', editing && !posing && this.leading.now.main === null);
    this.more.show();
    this.fights.forEach((button, i) => {
      const deed = set.deeds?.[FIGHTS[i]];
      if (deed !== undefined) button.acts(deed, posing ? 'ready' : this.stateOf(deed));
      else if (isIn(FIGHTS[i])) button.show(FIGHTS[i], posing);
      button.marks(this.choicesOf(FIGHTS[i]) !== null);
    });
    if (isIn('grab')) this.load.lend(this.carries);
    this.load.marks(this.choicesOf('grab') !== null);
    const { how, leaps } = moved ?? { how: null, leaps: false }, flier = set.flies === true;
    const pulls = cockpit.caught && !posing;
    const now = `${how} ${creature} ${set.buttons.join()} ${touch} ${this.lock.on} ${pulls} ${+air + +spent * 4 + +firstPerson * 8 + +panelOpen * 16 + +editing * 32 + +wings * 64 + +this.isFixed * 2048 + +posing * 4096}`;
    if (now === this.shown) return;
    this.shown = now;
    const b = (id: ButtonId): HTMLButtonElement => this.buttons.get(id) as HTMLButtonElement;
    this.layer.hidden = panelOpen && !editing;
    this.drawStick();
    this.layer.classList.toggle('is-keys', !touch);
    // Without a finger on the glass there is no stick. Locked, it shows that she is.
    this.ring.hidden = !touch && !this.lock.on;
    this.more.element.hidden = !touch;
    for (const id of [...FIGHTS, 'grab'] as const) b(id).hidden = !touch || !isIn(id);
    b('jump').hidden = !touch || (!air && !isIn('hop'));
    b('rise').hidden = !touch || !wings || !isIn('fly');
    b('rise').classList.toggle('is-resting', spent && !air);
    b('rise').classList.toggle('is-lift', air);
    const rises = flier ? (air ? 'Ascend' : 'Take off') : air ? 'Up' : 'Fly';
    b('rise').setAttribute('aria-label', rises);
    writeWord(b('rise'), b('rise').querySelector('span') as HTMLElement, rises);
    b('land').hidden = !touch || !air || !isIn('land');
    // On her feet every ant hops, wings or not. Up in the air the same button is Down. In a web a hop is a pull.
    b('jump').classList.toggle('is-resting', how === null && spent && !air);
    this.layer.classList.toggle('is-flier', flier);
    b('jump').classList.toggle('is-sink', air);
    const hops = air ? (flier ? 'Descend' : 'Down') : how !== null && leaps ? 'Leap' : 'Hop';
    b('jump').setAttribute('aria-label', hops);
    (b('jump').querySelector('span') as HTMLElement).textContent = hops;
    // The picture on Hop is of an ant.
    (b('jump').querySelector(':scope > svg') as SVGElement).outerHTML = how !== null && leaps ? ICONS.leap : ICONS.jump;
    b('view').classList.toggle('is-on', firstPerson);
    b('view').setAttribute('aria-pressed', String(firstPerson));
  }

  /** Is the key for Carry the one for the second pill? */
  private get othersKey(): boolean {
    return cockpit.repose !== 'up' || cockpit.steers !== null;
  }

  /** How far the struggle or the meal on the pill has come, or how long until it can be done again, 0..1. */
  private get along(): number {
    const verb = this.leading.now.main?.verb;
    return (verb === 'struggle' ? cockpit.web?.along : verb === 'feed' || verb === 'stroke' ? cockpit.tends?.along : 0) ?? 0;
  }

  /** What a button is called in the editor, for an animal the player moves. Null: as ever. */
  private nameOf(id: string, mode: Mode): string | null {
    const { set } = this, isUp = mode === 'air';
    if (set.flies === true && id === 'rise') return isUp ? 'Ascend' : 'Take off';
    if (set.flies === true && id === 'jump') return isUp ? 'Descend' : null;
    return set.deeds?.[id as BigId]?.word ?? null;
  }

  /** How it is with something an animal she moves does. */
  private stateOf({ does }: Deed): 'ready' | 'far' | 'active' | 'full' {
    const { steers } = cockpit;
    // It has her own ant in what it would need for that.
    if (steers?.takes === 'has' && isTaken(steers.species ?? '', does)) return 'full';
    return steers === null ? 'far' : does === 'shakes' ? (steers.beset ? 'ready' : 'far') : steers.wings?.feeds === true ? 'active' : steers.near ? 'ready' : 'far';
  }

  /** What an animal the player moves does with this button, if that isn't what an ant does with it. True: it does it. */
  private acts(id: string): boolean {
    const deed = this.set.deeds?.[id as BigId], { steers } = cockpit;
    if (deed === undefined || steers === null) return false;
    // Going on by itself it could sit down to nothing.
    if (steers.wings !== null) this.unlock('player');
    if (deed.does === 'main') steers.bites = true;
    else steers.shakes = true;
    return true;
  }

  /** What this button can be set to, or null: it does one thing. In the tutorial anthill there is no word of her inventory until its lesson comes. */
  private choicesOf(id: string): ReturnType<typeof menuOf> {
    return id === 'grab' && !cockpit.hasBag ? null : menuOf(this.set, id);
  }

  /** Straight from the touch, not once a frame: the drawn thumb must never trail the real one. */
  private drawStick(): void {
    const s = this.thumbs.stick;
    const locked = this.lock.on;
    // Nobody on it and nothing to hold: back to where it rests.
    if (s === null && !locked) this.anchor = this.rest;
    const where = this.thumbs.lane();
    const { ring, anchor, nubAt, size, throttle } = this;
    const { classList } = ring;
    classList.toggle('is-throttle', throttle.on);
    classList.toggle('is-held', s !== null);
    // A floating one is there only under a thumb, and to be seen for whoever makes it bigger or smaller.
    classList.toggle('is-away', s === null && !locked && !throttle.on && !this.isFixed && !cockpit.editing);
    classList.toggle('is-locked', locked);
    classList.toggle('has-lock', !locked && s !== null && s.lockAt > 0);
    classList.toggle('is-arming', !locked && where === 'arming');
    classList.toggle('is-ready', !locked && where === 'ready');
    this.thumbs.drag(nubAt);
    const lit = locked || s === null ? 0 : ringOf(Math.hypot(nubAt.x, nubAt.y));
    this.rings.forEach((circle, i) => circle.classList.toggle('is-on', i === lit - 1));
    if (locked) {
      nubAt.y -= LOCKED_REST;
      within(nubAt, 1);
    } else this.thumbs.nub(nubAt);
    if (throttle.on) {
      nubAt.x = 0;
      nubAt.y = (1 - 2 * throttle.at) * TRAVEL;
      ring.style.setProperty('--throttle', throttle.at.toFixed(3));
      this.nub.dataset.at = `${Math.round(throttle.share * 100)}%`;
    }
    ring.style.setProperty('--lock-at', `${(anchor.lockAt / size).toFixed(1)}px`);
    ring.style.transform = `translate(${anchor.x}px, ${anchor.y}px) scale(${size})`;
    this.nub.style.transform = `translate(${(nubAt.x * STICK_RADIUS).toFixed(1)}px, ${(nubAt.y * STICK_RADIUS).toFixed(1)}px)`;
  }

  // ---- What is listened to ------------------------------------------------

  private on<E extends Event>(target: EventTarget, type: string, cb: (e: E) => void, passive = true, capture = false): void {
    target.addEventListener(type, cb as EventListener, { passive, capture });
    this.off.push(() => target.removeEventListener(type, cb as EventListener, { capture }));
  }

  private listen(): void {
    const { surface, thumbs } = this;
    const drop = (): void => this.release();
    const block = (e: Event): void => e.preventDefault();

    this.on<PointerEvent>(surface, 'pointerdown', (e) => {
      if (hushed()) return;
      const touch = e.pointerType !== 'mouse';
      const button = (e.target as Element).closest<HTMLElement | SVGElement>('[data-button]');
      const id = button?.dataset.button ?? '';
      const { clientX: x, clientY: y } = e;
      // While her slots are arranged a finger on one of them, or on what could go in, takes hold of that and does nothing else.
      if (this.arranger.owns(id)) {
        if (!touch) {
          this.mouseBusy = true;
          surface.setPointerCapture?.(e.pointerId);
        }
        this.arranger.down(e.pointerId, id, x, y);
        return;
      }
      // A mouse looks round, unless it takes hold of the stick itself.
      const steers = (touch || cockpit.hands === 'touch') && this.steers(x, y, touch);
      if (!touch) this.mouseBusy = steers || id !== '';
      const { isFixed } = this, spot = isFixed ? this.rest : placeStick(x, y, this.size, this.glass, this.pill()), isStick = !this.lock.on && !this.throttle.on;
      thumbs.lockAt = this.mine.now.lock && isStick ? spot.lockAt : 0;
      // Locked, or as a throttle, it goes by how far the thumb moves from wherever it was put down.
      thumbs.middle = isFixed && isStick ? spot : null;
      const job = thumbs.down(e.pointerId, x, y, steers && (id === '' || id.startsWith(PACE) || id === LOOK || id === CARD || id === TRACK || id === PIN || id.startsWith(ACT)), id);
      if (job === null) return;
      this.newest = e.pointerId;
      Object.assign(this.newestAt, { x, y });
      // Any other touch puts the paces away, and does what it came for.
      if (!id.startsWith(PACE)) this.picker.open(false);
      if (!id.startsWith(DO) && id !== EDIT && id !== 'more') this.more.open(false);
      if (!id.startsWith(SEES) && id !== 'view') this.ways.open(false);
      if (job !== 'stick' && (e.target as Element).closest('.arranger') === null) this.arranger.close();
      // A tap on the button it belongs to puts a submenu away as well, and does nothing else.
      const wasFor = this.submenu.at;
      if (job !== 'stick' && !id.startsWith(SET)) this.submenu.close();
      if (id === LOOK || id === PIN) this.looked = cockpit.sees.on;
      this.aside = this.wheel.isOpen && job === 'look' ? { finger: e.pointerId, x, y, at: performance.now() } : null;
      // With the wheel open she can walk and look round. Any other button is for something else.
      if (id !== '' && id !== 'lock' && !id.startsWith(SIGNAL) && !this.isSignal(id)) this.wheel.close();
      // A touch stays with what it landed on by itself. A mouse has to be told to.
      if (!touch) surface.setPointerCapture?.(e.pointerId);
      if (id !== '') {
        button?.classList.add('is-down');
        if (id !== wasFor) this.press(id, e.pointerId);
      }
      if (job === 'stick') {
        if (isStick) this.anchor = spot;
        this.drawStick();
      }
    });
    this.on<PointerEvent>(window, 'pointermove', (e) => {
      // The finger that opened the wheel and stays down points at what is on it, and turns no camera.
      if (this.wheel.holds(e.pointerId)) {
        this.wheel.drag(e.clientX, e.clientY);
        return;
      }
      if (this.arranger.has(e.pointerId)) {
        this.arranger.move(e.pointerId, e.clientX, e.clientY);
        return;
      }
      const { stick } = thumbs;
      if (thumbs.move(e.pointerId, e.clientX, e.clientY) && !this.lock.on && !this.throttle.on) {
        // It began on a pace, but it is driving her: the stick comes to where it landed.
        const { fromX, fromY } = thumbs.stick ?? { fromX: 0, fromY: 0 };
        this.anchor = this.isFixed ? this.rest : placeStick(fromX, fromY, this.size, this.glass, this.pill());
        this.picker.open(false);
      }
      if (stick === null) this.unpress();
      if (thumbs.stick !== null) this.drawStick();
    });
    const lift = (e: PointerEvent): void => {
      const s = thumbs.stick;
      // Only a finger that really lifted, and only on the padlock itself.
      const lifted = e.type === 'pointerup';
      if (this.wheel.holds(e.pointerId)) {
        this.wheel.lift(e.clientX, e.clientY, lifted);
        thumbs.up(e.pointerId);
        this.unpress();
        return;
      }
      if (this.arranger.has(e.pointerId)) {
        this.arranger.lift(e.pointerId, (e.target as Element | null)?.closest?.<HTMLElement>('[data-button]')?.dataset.button ?? '', e.clientX, e.clientY, lifted);
        return;
      }
      const { aside } = this;
      if (aside?.finger === e.pointerId) {
        this.aside = null;
        if (lifted && Math.hypot(e.clientX - aside.x, e.clientY - aside.y) < TAPS.slips && performance.now() - aside.at < TAPS.ms) this.wheel.close();
      }
      const lock = lifted && thumbs.lane(e.pointerId) === 'ready';
      const tapped = lifted ? thumbs.tapping(e.pointerId) : '';
      if (!thumbs.up(e.pointerId)) return;
      // A pace is picked by a tap, not by landing on it: a thumb may only be on its way to walk her.
      if (tapped === PICK) this.picker.open(!this.picker.isOpen && !cockpit.flying);
      else if (tapped.startsWith(PACE)) this.pick(tapped.slice(PACE.length) as PaceId);
      else if (tapped === 'more') this.openMore();
      else if (tapped === 'view') this.openWays();
      else if (tapped.startsWith(SEES)) this.sees(tapped.slice(SEES.length));
      else if (tapped === EDIT) this.arrange();
      else if (tapped.startsWith(SET)) this.choose(tapped.slice(SET.length));
      else if (tapped === OPENS) this.signal();
      else if (tapped === LOOK) cockpit.looks.press(this.looked);
      else if (tapped === CARD) cockpit.looks.dismiss();
      else if (tapped.startsWith(ACT)) cockpit.looks.does = tapped.slice(ACT.length) as CardDoes;
      else if (tapped === TRACK) cockpit.looks.marks = true;
      else if (tapped === PIN) cockpit.looks.pins = this.looked;
      else if (tapped.startsWith(SIGNAL)) this.wheel.tap(tapped);
      else if (tapped.startsWith(DO)) this.does(tapped.slice(DO.length));
      else if (tapped !== '' && tapped === this.landed?.button && this.landed.finger === e.pointerId) this.landed.does?.();
      if (this.landed?.finger === e.pointerId) this.landed = null;
      if (lock && s !== null) this.engage(s.x - s.fromX, s.fromY - s.y);
      this.unpress();
      this.drawStick();
    };
    // Heard on the way down, so nothing on the page can keep a lift from us.
    this.on<PointerEvent>(window, 'pointerup', lift, true, true);
    this.on<PointerEvent>(window, 'pointercancel', lift, true, true);
    this.on<PointerEvent>(surface, 'lostpointercapture', lift);
    // The phone's own list of fingers. One we still hold that isn't in it ended without telling us.
    const recount = (e: TouchEvent): void => {
      if (e.touches.length === 0) this.letGo();
      else if (e.type === 'touchstart' && e.touches.length === 1) this.letGo(this.newest);
    };
    for (const type of ['touchstart', 'touchend', 'touchcancel']) this.on<TouchEvent>(window, type, recount, true, true);

    // Refusing the touch itself is what stops Safari's magnifier, callout,
    // double-tap zoom and the swipe back from the screen's edge.
    this.on(surface, 'touchstart', block, false);
    this.on(surface, 'contextmenu', block, false);
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) this.on(document, type, block, false);

    this.on(window, 'blur', drop);
    this.on(window, 'pagehide', drop);
    this.on(window, 'orientationchange', () => {
      drop();
      this.turned();
    });
    // From one side to the other the page stays as big as it was, and some phones say it only here.
    if (window.screen?.orientation !== undefined && 'addEventListener' in window.screen.orientation) this.on(window.screen.orientation, 'change', () => this.turned());
    this.on(window, 'resize', () => this.turned());
    this.on(document, 'visibilitychange', () => {
      if (document.visibilityState !== 'visible') drop();
    });

    // Any finger on the glass brings the thumbs' buttons back, wherever it lands.
    this.on<PointerEvent>(window, 'pointerdown', (e) => {
      if (e.pointerType !== 'mouse') this.using('touch');
    }, true, true);

    this.on<WheelEvent>(surface, 'wheel', (e) => {
      e.preventDefault();
      const key = e.deltaY < 0 ? 'WheelUp' : 'WheelDown';
      if (hushed() || this.box.actionOf(key) === null) {
        thumbs.zoomBy(Math.exp(e.deltaY * 0.001));
        return;
      }
      if (e.timeStamp - this.wheelAt < WHEEL_APART) return;
      this.wheelAt = e.timeStamp;
      this.keyDown(key);
      this.keys.delete(key);
    }, false);
    // Only on the world itself: what lies over it is clicked, not bitten. On a phone there are none of these.
    this.on<MouseEvent>(surface, 'mousedown', ({ button }) => {
      const key = `Mouse${button}`;
      // It looks round with the same button, so without anything there to be done it does only that.
      if (hushed() || this.mouseBusy || this.wheel.isOpen || (this.box.actionOf(key) === 'main' && cockpit.steers === null && !cockpit.abilities.now('bite').shown)) return;
      this.keyDown(key);
    });
    this.on<MouseEvent>(window, 'mouseup', ({ button }) => void this.keys.delete(`Mouse${button}`), true, true);
    // While the wheel is open the numbers are what stands on it, and Escape puts it away. Heard before anybody else hears it: to them they mean something else.
    this.on<KeyboardEvent>(window, 'keydown', (e) => {
      if (!this.wheel.isOpen || hushed() || isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const nth = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
      if (nth === null && e.code !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      this.using('keys');
      if (nth === null) this.wheel.close();
      else this.wheel.key(Number(nth[1]));
    }, false, true);
    this.on<KeyboardEvent>(window, 'keydown', (e) => {
      if (hushed() || isTyping(e)) return;
      const does = this.box.actionOf(e.code);
      if (does === 'chat' && isOnButton(e)) return;
      if (PAGE_KEYS.has(e.code) || (does !== null && !(e.ctrlKey || e.metaKey || e.altKey))) e.preventDefault();
      if (e.repeat || does === null) return;
      this.using('keys');
      this.keyDown(e.code);
    }, false);
    this.on<KeyboardEvent>(window, 'keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  /** What a controller says since the last frame, turned into the same as a key would say, and its right stick into a drag. */
  private heedPad(f: { turn: number; tilt: number }, dt: number): void {
    const { pad } = this;
    pad.read(navigator.getGamepads?.() ?? [], dt);
    if (pad.used) this.using('keys');
    for (const key of pad.lifted) this.keys.delete(key);
    for (const key of pad.pressed) {
      const does = this.box.actionOf(key);
      if (does === 'menu' || does === 'map') cockpit.asks = does;
      else if (!hushed()) this.keyDown(key);
    }
    f.turn += pad.look.turn;
    f.tilt += pad.look.tilt;
  }

  /** A key, a button of the mouse or one of a controller. */
  private keyDown(key: KeyCode): void {
    const does = this.box.actionOf(key);
    if (does === null) return;
    this.keys.set(key, does);
    // As long as flying has no key of its own, the one to hop takes her off and sets her down again. On a controller it never has.
    const both = does === 'hop' && cockpit.flies && !cockpit.tooYoung && (key.startsWith('Pad') || this.box.now.fly.length === 0);
    this.act(both ? 'fly' : does);
  }

  /** What is held is read once a frame (`read`); this is what happens at once. The map, the menus and what is in them are the screen's (`Hud.ts`). */
  private act(does: ActionId): void {
    const { mine } = this;
    switch (does) {
      case 'main': return this.use(does, 'bite');
      case 'sting': case 'grip': if (this.set.buttons.includes(does) && !this.acts(does)) this.use(does, this.useOf(does));
        return;
      case 'act': return this.begin(does, this.leading.now.main?.verb ?? null);
      // Lying down there is nothing to be carried, and one more thing to be done.
      case 'other': return this.leading.now.other !== null && this.othersKey ? this.begin(does, this.leading.now.other.verb) : this.carry();
      case 'hop': return void (this.jump ||= !cockpit.flying);
      case 'fly': return void (this.fly ||= cockpit.flies);
      case 'rest': return this.lieDown();
      case 'travel':
        // A slot or a key is there wherever she is.
        if (cockpit.travel) cockpit.wantsAway = true;
        else this.tell('You can’t travel from here. Go to a beacon or to your own nest');
        return;
      case 'bag': return void (cockpit.wantsBag = true);
      case 'view': return void (this.view = true);
      case 'inspect': return cockpit.looks.press(cockpit.sees.on);
      case 'faster': return mine.nextPace();
      case 'slower': return mine.nextPace(-1);
      case 'cruise': return this.turnLock();
      case 'more': return this.openMore();
      default: if (does.startsWith(SLOT)) this.use(does, this.inSlot(does));
    }
  }

  /** What there is before her, and what of it can be seen (`cockpit.aims`). Once a frame. `collect`: that is what Carry is set to. */
  private leadOn(posing: boolean, collect: boolean): void {
    const { leading } = this;
    cockpit.holds = cockpit.abilities.is('grip', 'active');
    if (posing) leading.now = SAMPLE;
    else leading.step(cockpit, { held: LEADS.some((id) => this.isOn(id)), speed: cockpit.speed, at: performance.now(), collect });
    this.carries = posing && cockpit.steers === null ? POSED : carryOf(cockpit, collect);
    const { main, other } = leading.now, { aims, steers, caught, repose } = cockpit, isFree = steers === null && !caught && repose === 'up', food = [main?.verb, other?.verb].some((v) => v === 'eat' || v === 'drink');
    // In a fight nothing that lies about is marked, though Carry would take it.
    const things = isFree && !cockpit.foe && !cockpit.holds, foe = isFree && main?.verb !== 'feed' && main?.verb !== 'stroke';
    if (aims.food !== food || aims.things !== things || aims.foe !== foe) cockpit.aims = { food, things, foe };
  }

  /** One of the things that can be done with what is before her, and with what it was begun. */
  private begin(by: LeadId, verb: Verb | null): void {
    if (verb === null) return;
    this.doing.set(by, verb);
    switch (verb) {
      case 'eat': case 'drink': return void (this.eat = true);
      case 'grab': case 'harvest': case 'drop': case 'deposit': return void (this.grab = true);
      case 'collect': return void (cockpit.collect = true);
      case 'struggle': return void (this.pull = true);
      case 'feed': case 'stroke': return void (cockpit.gives = true);
      case 'dismount': case 'leave':
        if (cockpit.steers !== null) cockpit.steers.leaves = true;
        return;
      case 'lift': case 'lower': return this.carry();
      case 'sleep': return this.lieDown();
      case 'wake': return cockpit.repose === 'sleep' ? this.lieDown() : void (this.wake = true);
      default:
    }
  }

  /** What her Carry button says it does. */
  private carry(): void {
    if (!this.set.buttons.includes('grab')) return;
    // It is the animal's jaws then, and her own ant they are for.
    if (cockpit.steers !== null) cockpit.steers.lifts = true;
    else if (this.carries.verb === 'collect') cockpit.collect = true;
    else this.grab = true;
  }

  /** Out in the world her call for help is one of her signals, and the button for it opens the wheel. */
  private isSignal(button: string): boolean {
    if (!cockpit.signals.isOn) return false;
    return button.startsWith(SLOT) && this.inSlot(button) === 'call';
  }

  private inSlot(button: string): SlotUse | null {
    return this.hotbar.now.slots[Number(button.slice(SLOT.length)) - 1] ?? null;
  }

  /** The wheel opens, or closes again. `finger`: the one that is on its button, and may stay there. */
  private signal(finger?: number): void {
    const { wheel, newestAt: { x, y } } = this;
    if (wheel.isOpen) {
      wheel.close();
      return;
    }
    this.arranger.close();
    this.submenu.close();
    this.picker.open(false);
    this.more.open(false);
    wheel.open(finger === undefined ? undefined : { id: finger, x, y });
  }

  /** What lies in a slot is pressed, with the button or the key of this name. */
  private use(by: string, use: SlotUse | null): void {
    if (use === null) return;
    // On an animal, or going about as one, it is that one that bites.
    if (cockpit.steers !== null && use === 'bite') {
      cockpit.steers.bites = true;
      return;
    }
    if (use === 'call' && cockpit.signals.isOn) {
      this.signal();
      return;
    }
    if (isPage(use) || isItem(use)) {
      this.opens(use);
      return;
    }
    this.presses.set(by, use);
    if (isAbilityId(use)) {
      if (cockpit.abilities.now(use).state === 'unequipped') this.tell(putAway(use));
      else cockpit.abilities.press(use);
    } else if (use !== 'reserve') this.act(use);
  }

  /** A page of the menu, or one of her things to be taken out. */
  private opens(use: SlotUse): void {
    if (isItem(use)) {
      if ((cockpit.items.get(use) ?? 0) > 0) cockpit.takesOut = use;
      else this.tell(`${wordOfUse(use)}: you have none left`);
    } else if (!isThere(use)) this.tell('There is nobody to talk to in a world of your own');
    else if (isPage(use)) cockpit.asks = use;
  }

  /** `finger`: the one that landed on it. */
  private press(id: string, finger: number): void {
    if (id.startsWith(SLOT)) {
      this.pressSlot(id, finger);
      return;
    }
    if (id === 'act' || id === 'other') {
      const { main, other } = this.leading.now;
      this.begin(id, (id === 'act' ? main : other)?.verb ?? null);
      return;
    }
    // These wait for the finger to lift: it may only be on its way.
    if (id === 'more' || id === EDIT || id === 'view' || id.startsWith(SEES) || id === LOOK || id === CARD || id.startsWith(ACT) || id.startsWith(SET) || id.startsWith(DO) || id.startsWith(SIGNAL)) {
      if (id === `${DO}reserve`) this.use(id, 'reserve');
      return;
    }
    if (id === 'lock' && performance.now() - this.lockedAt > LOCK_BOUNCE) this.unlock('player');
    // A button that can be set to several things waits until the finger lifts, for held it asks which. All others act as it lands, and nothing in a fight is a moment later for that.
    const isBig = id === 'grab' || (FIGHTS as readonly string[]).includes(id);
    if (isBig && this.choicesOf(id) !== null) this.landed = { finger, button: id, at: performance.now(), does: () => this.tapBig(id), opens: 'menu' };
    else if (id === 'grab') this.carry();
    else if (isBig && !this.acts(id)) this.use(id, this.useOf(id));
    // The same button climbs once she is up, so tap and keep holding just works.
    if (id === 'land' || (id === 'rise' && !cockpit.flying)) this.fly = true;
    if (id === 'jump' && !cockpit.flying) this.jump = true;
    // Any other button goes by the name of what it does.
    if (!isBig && isAction(id)) this.act(id);
    this.show();
  }

  /** A tap on a big button that has a submenu: what it is set to. */
  private tapBig(id: string): void {
    if (id === 'grab') this.carry();
    else {
      const use = this.useOf(id);
      this.use(id, use);
      if (isAbilityId(use)) cockpit.abilities.letGo(use);
    }
  }

  /** What a big button does: the Sting button does the sting she has chosen (`knock/stings.ts`), every other one what it is called. */
  private useOf(id: string): SlotUse {
    return id === 'sting' ? pickedSting(cockpit.species as SpeciesId, this.hotbar.now.picks.sting) : (id as SlotUse);
  }

  /** What a big button does from now on. */
  private choose(choice: string): void {
    const { submenu: { at } } = this;
    this.submenu.close();
    if (at !== null) this.hotbar.pick(at, choice);
  }

  /** What is held to be eaten begins when the finger lands. All else in a slot waits until it lifts, for held it opens the tray that the slots are filled from. */
  private pressSlot(id: string, finger: number): void {
    if (this.isSignal(id)) {
      this.signal(finger);
      return;
    }
    const use = this.inSlot(id), isSwitch = use !== null && isAbilityId(use) && ABILITIES[use].press === 'toggle', waits = use !== null && (isSwitch || !isAbilityId(use)) && use !== 'reserve', isBusy = use !== null && isAbilityId(use) && !isSwitch && (cockpit.abilities.now(use).shown || !['far', 'ready'].includes(nowOf(use).state));
    this.landed = { finger, button: id, at: performance.now(), does: waits ? () => this.does(use) : null, opens: isBusy || (use === 'reserve' && cockpit.reserve !== null) ? null : 'slots' };
    if (!waits) this.use(id, use);
  }

  /** Held for a moment where there is nothing else to be done by it, a big button opens its submenu, and a slot the tray. Never while the view is being turned. Once a frame. */
  private holdOn(): void {
    const { landed, thumbs } = this;
    if (landed === null || landed.opens === null || performance.now() - landed.at < HOLD * 1000) return;
    // One frame more: after a frame that got stuck the lift may only just be on its way, and a quick tap stays a tap.
    if (!landed.due) {
      landed.due = true;
      return;
    }
    this.landed = null;
    const { button, opens } = landed, use = this.presses.get(button);
    if (thumbs.tapping(landed.finger) !== button || thumbs.looks) return;
    this.presses.delete(button);
    if (use !== undefined && isAbilityId(use)) cockpit.abilities.still(use);
    if (opens === 'slots') {
      this.arrange(Number(button.slice(SLOT.length)) - 1);
      return;
    }
    const choices = this.choicesOf(button), element = this.buttons.get(button as ButtonId);
    if (choices === null || element === undefined) return;
    this.picker.open(false);
    this.more.open(false);
    this.submenu.open(button as BigId, choices, pickOf(this.set, this.hotbar.now.picks, button as BigId), element.getBoundingClientRect());
  }

  /** What lies in her slots is to be changed. `slot`: the one that was held, from 0. */
  private arrange(slot: number | null = null): void {
    this.putAway();
    this.arranger.open(slot);
  }

  /** One of what she does besides (`DEED_IDS`), or an ability that has waited for it, once the finger has lifted. */
  private does(what: string | null): void {
    if (isAbilityId(what)) {
      this.use(what, what);
      cockpit.abilities.letGo(what);
      return;
    }
    this.more.open(false);
    if (isPage(what) || isItem(what)) this.opens(what);
    else if (isDeed(what) && what !== 'reserve') this.act(what);
  }

  private openMore(): void {
    this.arranger.close();
    this.submenu.close();
    this.picker.open(false);
    this.more.open(!this.more.isOpen, cockpit.hands === 'keys');
  }

  /** How she sees: her eyes or from behind, and with Night Vision or without. */
  private openWays(): void {
    this.arranger.close();
    this.submenu.close();
    this.picker.open(false);
    this.more.open(false);
    this.ways.show({ eyes: cockpit.firstPerson, night: this.mine.now.night });
    this.ways.open(!this.ways.isOpen, (this.buttons.get('view') as HTMLElement).getBoundingClientRect());
  }

  private sees(what: string): void {
    if (what === 'night') this.mine.change({ night: !this.mine.now.night });
    else if (what === 'eyes') this.view = true;
  }

  /** Whatever has opened over a control. */
  private putAway(): void {
    this.picker.open(false);
    this.more.open(false);
    this.ways.open(false);
    this.submenu.close();
    this.arranger.close();
    this.wheel.close();
  }

  /** Going by herself she couldn't lie down. */
  private lieDown(): void {
    this.unlock('player');
    this.lie = true;
  }

  /** This pace from now on. She keeps going the way she was going, locked or not. */
  private pick(pace: PaceId): void {
    this.mine.change({ pace });
    this.picker.open(false);
    this.show();
  }

  /** Buttons with no finger on them look it. */
  private unpress(): void {
    for (const b of this.layer.querySelectorAll<HTMLElement | SVGElement>('.is-down')) if (!this.thumbs.held(b.dataset.button ?? '')) b.classList.remove('is-down');
  }

  /** On, the way the keys push her or straight ahead, and off again. */
  private turnLock(): void {
    if (this.lock.on) {
      this.unlock('player');
      return;
    }
    const { right: x, away: y } = this.pushed();
    this.engage(y > 0 ? x : 0, y > 0 ? y : 1);
  }

  /** Let go of every finger, or of every one but `keep`. */
  private letGo(keep = -1): void {
    this.thumbs.liftAll(keep);
    this.unpress();
    this.drawStick();
  }
}
