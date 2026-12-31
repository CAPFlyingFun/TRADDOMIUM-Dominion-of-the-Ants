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
import { ABILITIES, ABILITY_IDS, isAbilityId, type AbilityId } from '../abilities/table';
import type { Target } from '../aim/contract';
import type { Tag } from '../aim/Highlight';
import { SQUARE } from '../aim/style';
import { RUSH, type PaceId } from '../ants/paces';
import type { AnimalTag } from '../dev/AnimalWatch';
import { isDeed, pageAfter } from '../hotbar/bar';
import { SHOWN, type HotbarBox, type SlotUse } from '../hotbar/contract';
import { Hotbar } from '../hotbar/Hotbar';
import type { ActionId, Hands, KeyCode, KeysBox } from '../keys/contract';
import { isAction, PlayerKeys } from '../keys/keys';
import { Pad } from '../keys/Pad';
import { MineBox } from '../mine';
import { ORDERS } from '../orders/contract';
import { Chooser, PICK as CHOICE, type Spot as SlotAt } from './Chooser';
import { AimTag } from './AimTag';
import { AnimalTags, type Box } from './AnimalTags';
import type { CardRoom } from './cardSpot';
import { ALL_AIMS, cockpit, clearCockpit, hushed } from './cockpit';
import type { CardDoes } from '../inspect/contract';
import { ACT, CARD, CreatureCard, LOOK, PIN, TRACK } from './CreatureCard';
import { Crosshair, OPENS } from './Crosshair';
import type { Point } from './design';
import { measureGlass, measureMissing, type Glass } from './glass';
import { firstHands, handsOf, isOnButton, isTyping } from './hands';
import { HotbarView } from './HotbarView';
import { FACES, ICONS } from './icons';
import { isButton, LayoutBox, type Movable } from './layout';
import { DO, MoreMenu } from './MoreMenu';
import { SEES, ViewMenu } from './ViewMenu';
import { PacePicker } from './PacePicker';
import { leadOf, Leading, NOTHING, WORDS, type Chance, type Lead, type Verb } from './interact';
import { Pills, SAMPLE } from './Pills';
import { holeSpots } from './places';
import type { Room, Spot } from './room';
import { TILT } from '../settings';
import type { Tend } from '../tame/Tending';
import { motion } from './motion';
import { Throttle } from './throttle';
import { LOCK_ROUND, placeStick, ringOf, RINGS, shareOfPush, STICK_NEAR, STICK_RADIUS, STICK_SIDE, STICK_SIZE, Thumbs, within, type Move, type StickSpot } from './thumbs';
import { LET_GO_WORDS, TravelLock, type LetGo } from './travelLock';
import { INSIDE_BUTTON, UseButton } from './UseButton';
import { NEXT, nowOf } from './uses';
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
  /** What she has in her second stomach has a control of its own, so `eat` is only for what is before her. */
  readonly here: boolean;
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
type ButtonId = 'rise' | 'land' | 'jump' | 'main' | 'grab' | 'eat' | 'bite' | 'grip' | 'rest' | 'travel' | 'view' | 'lock';

/** What she can do in a fight and has a button of its own when there is one for each, which goes by the same name. */
const FIGHTS = ['grip', 'bite'] as const satisfies readonly (AbilityId & ButtonId)[];

/** Shares of the stick's reach: a sideways wobble that isn't steering, and how far back is a wish to stop. */
const STEER_FROM = 0.2;
const STOP_FROM = 0.45;
/** Milliseconds the reason for unlocking stays up. */
const SAY_FOR = 2600;
/** What is bigger than the piece of the screen it belongs to, or hangs out of it. */
const HANGS_OUT = '.crosshair > span, .hud-aim, .hud-foe, .hud-heavy, .hud-queen, .hud-quests > *, .hud-side > *, .creature, .chat';
/** Where the drawn thumb rests while she is locked, as a share of the reach. A thumb on the glass moves it from there. */
const LOCKED_REST = 0.72;
/** Milliseconds a slot is held until it asks what is to go in it. */
const HELD = 550;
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

/** What is before her is done with one of these, a button or a key of that name (`interact.ts`). As long as one of them is pressed, they stay what they are. */
const LEADS = ['main', 'act', 'other'] as const;
type LeadId = (typeof LEADS)[number];

/** Keys that would scroll the page or press whatever was last clicked. */
const PAGE_KEYS = new Set(['Space', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
/** Milliseconds from one turn of the wheel that counts as a key to the next: on a flat pad one stroke is dozens. */
const WHEEL_APART = 120;
const NOWHERE: Move = Object.freeze({ x: 0, y: 0 });
/** With a keyboard her attack has a key of its own, and so has what lands her. Carry and drop stay on their key when what she could take could be collected as well: that is on the other one. */
export function onKeys({ main, other }: Lead): readonly Chance[] {
  const all = [...(main.verb === 'strike' || main.verb === 'land' || main.verb === 'attack' ? [] : [main]), ...(other === null ? [] : [other])];
  return other?.verb === 'collect' ? all.reverse() : all;
}

/** A bar for whoever has none: only as long as the game is open. */
export const looseBar = (): HotbarBox => new Hotbar({ who: () => ({ kind: 'worker', growth: 1 }), world: () => ({ fantasyAbilities: 0 }), fought: () => Infinity });

export class Controls {
  /** The keys and buttons that are down, and what each of them does. */
  private readonly keys = new Map<KeyCode, ActionId>();
  /** What is being pressed, by the button or the key it is pressed with: it is let go of with that, whatever lies in the slot by then. */
  private readonly presses = new Map<string, SlotUse>();
  /** The same for what is before her. */
  private readonly doing = new Map<LeadId, Verb>();
  /** What the big button does just now, and the pill. */
  private readonly leading = new Leading();
  /** The slot, or the big button, a finger has landed on: what lies in it, and whether holding it does nothing else. */
  private landed: { readonly finger: number; readonly button: string; readonly at: number; readonly use: SlotUse | null; readonly opens: boolean } | null = null;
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
  /** With a button for each thing: that one was pressed to feed somebody, and she doesn't eat herself for as long as it is held. */
  private giving = false;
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
  private readonly chooser: Chooser;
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
  /** The big one, and those of `FIGHTS`, in the same order. */
  private readonly big: UseButton[] = [];
  private readonly fights: UseButton[] = [];
  /** What the buttons last showed, so the page is touched only on a change. */
  private shown = '';
  /** The pointer that landed last, and where. */
  private newest = -1;
  private readonly newestAt: Move = { x: 0, y: 0 };

  private readonly push: Move = { x: 0, y: 0 };
  private readonly frame = {
    moveX: 0, moveY: 0, turn: 0, tilt: 0, zoom: 1, fly: false, lift: 0, yoke: false, nod: 0, jump: false, grab: false, eat: false, reserve: false, here: false, rest: false, wake: false, pull: false, pulls: false, switchView: false,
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
    this.more = new MoreMenu(box, (tray) => this.makeWay(tray));
    this.chooser = new Chooser(hotbar, (tray) => this.makeWay(tray));
    this.wheel = new Wheel({
      signals: () => cockpit.signals, far: () => this.mine.now.followFar, onFar: (followFar) => this.mine.change({ followFar }), tell: (words) => this.tell(words), onOpen: (parts) => this.makeWay(parts),
      onHelp: () => {
        cockpit.abilities.press('call');
        cockpit.abilities.letGo('call');
      },
    });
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
    this.giving &&= this.thumbs.held('eat');
    f.eat = this.eat || (this.thumbs.held('eat') && !this.giving);
    f.pulls = false;
    for (const [by, verb] of this.doing) {
      if (!this.isOn(by)) this.doing.delete(by);
      else if (verb === 'eat' || verb === 'drink') f.eat = true;
      else if (verb === 'struggle') f.pulls = true;
    }
    f.reserve = this.pressing('reserve');
    f.here = this.layout.fit.buttons === 'hotbar';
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
    off.push(layout.track({ id: 'act', label: 'Second choice', element: this.pills.element, air: { id: 'act', label: 'Second choice' }, only: 'hotbar' }), layout.track({ id: 'more', label: 'More', element: this.more.element, air: { id: 'more', label: 'More' }, only: 'hotbar' }));
    movable('main', INSIDE_BUTTON, pad, { id: 'main', label: 'Bite, Carry, Eat', air: { id: 'main', label: 'Land' }, only: 'hotbar' });
    this.big.push(new UseButton(this.buttons.get('main') as HTMLButtonElement));
    movable('rise', `${FACES}${ICONS.fly}${ICONS.up}<span>Fly</span>`, pad, { id: 'fly', label: 'Fly', air: { id: 'up', label: 'Up' } });
    movable('land', `${FACES}${ICONS.land}<span>Land</span>`, pad, { id: 'land', label: 'Land', airOnly: true, only: 'each' });
    movable('jump', `${FACES}${ICONS.jump}${ICONS.down}<span>Hop</span>`, pad, { id: 'hop', label: 'Hop', air: { id: 'down', label: 'Down' } });
    movable('grab', `${FACES}${ICONS.grab}${ICONS.drop}<span>Carry</span>`, pad, { id: 'grab', label: 'Carry', air: { id: 'grab', label: 'Carry' }, only: 'each' });
    movable('eat', `${FACES}${ICONS.food}${ICONS.water}${ICONS.crop}<span>Eat</span>`, pad, { id: 'eat', label: 'Eat', air: { id: 'eat', label: 'Eat' }, only: 'each' });
    for (const id of FIGHTS) {
      const { name } = ABILITIES[id];
      movable(id, INSIDE_BUTTON, pad, { id, label: name, air: { id, label: name }, only: 'each' });
      this.fights.push(new UseButton(this.buttons.get(id) as HTMLButtonElement));
    }
    movable('rest', `${FACES}${ICONS.rest}<span>Rest</span>`, pad, { id: 'rest', label: 'Rest', groundOnly: true, only: 'each' });
    movable('travel', `${FACES}${ICONS.travel}<span>Travel</span>`, pad, { id: 'travel', label: 'Travel', groundOnly: true, only: 'each' });
    movable('view', `${ICONS.eye}<span>View</span>`, layer, { id: 'view', label: 'View' }, 'How she sees');
    // Last, so they lie over a stick that was put down close to them.
    layer.append(this.bar.element, picker.element);
    off.push(layout.track({ id: 'hotbar', label: 'Hotbar', element: this.bar.element, only: 'hotbar' }), layout.track({ id: 'paces', label: 'Speed', element: picker.element }));
    layer.append(this.creature.element, this.more.tray, this.ways.tray, this.chooser.element, this.label.element, this.cross.element, this.wheel.element);
    add('lock', ICONS.lock, 'Unlock', ring);
    off.push(layout.onChange(() => {
      this.measure();
      this.show();
    }), this.box.onChange(() => this.show()));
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
    if (this.layout.fit.buttons !== 'hotbar') return;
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
    const posing = editing && (cockpit.examples || air !== flying), steers = posing ? null : cockpit.steers;
    const repose = posing ? 'up' : cockpit.repose, grab = posing ? 'ready' : cockpit.grab, eat = posing ? 'eat' : cockpit.eat, eatDim = cockpit.eatDim && !posing, eatOwn = cockpit.eatOwn && !posing, eatStore = cockpit.eatStore && !posing, travel = posing || cockpit.travel;
    /** Not there just now. Arranged, only an outline of it is. */
    const gone = (b: HTMLElement, isGone: boolean): void => {
      b.hidden = isGone && !editing;
      b.classList.toggle('is-absent', isGone && editing);
    };
    const panelOpen = hushed();
    if (this.ways.isOpen) this.ways.show({ eyes: firstPerson, night: this.mine.now.night });
    if (panelOpen) this.putAway();
    this.picker.show({ pace: this.mine.now.pace, going: cockpit.going, speed: cockpit.speed, speeds: cockpit.speeds, most: posing ? RUSH : cockpit.most, flying: flying && !posing });
    const { hands } = cockpit, touch = hands === 'touch', { mine: { now: own }, layout } = this, wings = flies && !tooYoung;
    this.wheel.show(!touch);
    // With a button for each thing there are no slots, and none for this: there the crosshair itself is what opens the wheel.
    this.cross.show({ sees: cockpit.sees, signals: cockpit.signals, mine: own, firstPerson, still: panelOpen || editing, opens: touch && own.buttons === 'each', looks: cockpit.looks });
    this.creature.show(cockpit.looks, panelOpen || editing || this.wheel.isOpen, () => this.cardRoom());
    layout.suit({ buttons: touch ? own.buttons : 'hotbar', slots: SHOWN[hands], wings, grown: cockpit.grown && !(editing && cockpit.examples), screen: own.screen });
    const one = layout.fit.buttons === 'hotbar';
    this.layout.turn(air ? 'air' : 'ground');
    if (one) {
      const byKeys = !touch;
      this.bar.show(SHOWN[hands], byKeys, posing);
      this.leadOn(air, posing);
      const { main, other } = this.leading.now, second = other === null ? [] : [other];
      if (main.verb === 'strike') this.big[0].show(this.hotbar.now.main, posing);
      else this.big[0].lend(main, main.verb === 'struggle' ? cockpit.web?.along : main.verb === 'feed' || main.verb === 'stroke' ? cockpit.tends?.along : 0);
      const chances = byKeys ? onKeys(this.leading.now) : second, none = editing && !posing && chances.length === 0;
      this.pills.show(posing || none ? [SAMPLE] : chances, byKeys);
      this.pills.element.classList.toggle('is-absent', none);
      this.more.show();
    } else {
      cockpit.aims = ALL_AIMS;
      this.fights.forEach((button, i) => {
      const isIts = steers !== null && FIGHTS[i] === 'bite';
      if (isIts) button.lend({ verb: 'attack', dim: !steers.near, store: false });
      else button.show(FIGHTS[i], posing);
      const { element } = button, hides = !posing && !isIts && (steers !== null || !cockpit.abilities.now(FIGHTS[i]).shown);
      if (element.hidden !== (hides && !editing) || element.classList.contains('is-absent') !== (hides && editing)) gone(element, hides);
      });
    }
    const { how, leaps } = steers ?? { how: null, leaps: false };
    const pulls = cockpit.caught && !posing, tends = posing ? null : this.tends;
    const now = `${how}${leaps} ${one} ${touch} ${this.lock.on} ${pulls} ${+flies + +air * 2 + +spent * 4 + +firstPerson * 8 + +panelOpen * 16 + +editing * 32 + +tooYoung * 64 + +eatDim * 128 + +travel * 256 + +eatOwn * 512 + +eatStore * 1024 + +this.isFixed * 2048 + +posing * 4096} ${grab} ${eat} ${repose} ${tends?.verb} ${tends?.dim}`;
    if (now === this.shown) return;
    this.shown = now;
    const b = (id: ButtonId): HTMLButtonElement => this.buttons.get(id) as HTMLButtonElement;
    this.layer.hidden = panelOpen && !editing;
    this.drawStick();
    this.layer.classList.toggle('is-keys', !touch);
    // Without a finger on the glass there is no stick. Locked, it shows that she is.
    this.ring.hidden = !touch && !this.lock.on;
    this.bar.element.hidden = this.pills.element.hidden = !one;
    this.more.element.hidden = b('main').hidden = !one || !touch;
    b('jump').hidden = !touch;
    b('rise').hidden = !touch || (one ? !wings : !flies && !editing);
    if (one) for (const id of ['grab', 'eat', 'rest', 'travel', ...FIGHTS] as const) b(id).hidden = true;
    // Too young for her wings she can still press it, and is told so.
    b('rise').classList.toggle('is-resting', (spent || tooYoung) && !air);
    b('rise').classList.toggle('is-lift', air);
    b('rise').setAttribute('aria-label', air ? 'Up' : 'Fly');
    (b('rise').querySelector('span') as HTMLElement).textContent = air ? 'Up' : 'Fly';
    b('land').hidden = !touch || !air || one;
    // On her feet every ant hops, wings or not. Up in the air the same button is Down.
    b('jump').classList.toggle('is-resting', how !== null ? !leaps : spent && !air);
    b('jump').classList.toggle('is-sink', air);
    // With a button for each thing this is the one she struggles with. A hop is a pull there in any case.
    const hops = air ? 'Down' : pulls && !one ? 'Struggle' : how !== null && leaps ? 'Leap' : 'Hop';
    b('jump').setAttribute('aria-label', hops);
    (b('jump').querySelector('span') as HTMLElement).textContent = hops;
    b('view').classList.toggle('is-on', firstPerson);
    b('view').setAttribute('aria-pressed', String(firstPerson));
    if (one) return;
    // Dim while there is nothing in reach, or nothing she could lift. Up in the air that is nearly always, so there it is gone.
    gone(b('grab'), grab === 'none' && air);
    // What she carries has no use while she moves an animal, and its place is where she gets off.
    const drops = how === 'ride' ? WORDS.dismount : how === 'steer' ? WORDS.leave : grab === 'full' ? 'Drop' : 'Carry';
    b('grab').classList.toggle('is-resting', how === null && (grab === 'none' || grab === 'heavy'));
    b('grab').classList.toggle('is-full', grab === 'full');
    b('grab').setAttribute('aria-label', drops);
    (b('grab').querySelector('span') as HTMLElement).textContent = drops;
    // There only while there is something to be had. It keeps what it last said, so nothing changes under a thumb as it goes.
    gone(b('eat'), how !== null || (eat === null && tends === null));
    if (tends !== null) {
      for (const [what, is] of [['is-water', false], ['is-own', false], ['is-resting', tends.dim]] as const) b('eat').classList.toggle(what, is);
      b('eat').setAttribute('aria-label', WORDS[tends.verb]);
      (b('eat').querySelector('span') as HTMLElement).textContent = WORDS[tends.verb];
    } else if (eat !== null) {
      const says = eat === 'eat' ? 'Eat' : 'Drink';
      b('eat').classList.toggle('is-water', eat === 'drink');
      b('eat').classList.toggle('is-resting', eatDim);
      // Out of the flask and into it, it shows the flask, so that nobody has to wonder where that comes from or goes (Joshua, 2026-12-26).
      b('eat').classList.toggle('is-own', eatOwn || eatStore);
      b('eat').setAttribute('aria-label', eatOwn ? `${says} from your reserve` : eatStore ? `${says} and save it in your reserve` : says);
      (b('eat').querySelector('span') as HTMLElement).textContent = says;
    }
    b('rest').hidden = air;
    b('rest').classList.toggle('is-on', repose !== 'up');
    b('rest').setAttribute('aria-label', NEXT[repose]);
    (b('rest').querySelector('span') as HTMLElement).textContent = NEXT[repose];
    if (air) b('travel').hidden = true;
    else gone(b('travel'), !travel);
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
      if (!id.startsWith(DO) && id !== 'more') this.more.open(false);
      if (!id.startsWith(SEES) && id !== 'view') this.ways.open(false);
      if (!id.startsWith(CHOICE) && !id.startsWith(SLOT)) this.chooser.close();
      if (id === LOOK || id === PIN) this.looked = cockpit.sees.on;
      this.aside = this.wheel.isOpen && job === 'look' ? { finger: e.pointerId, x, y, at: performance.now() } : null;
      // With the wheel open she can walk and look round. Any other button is for something else.
      if (id !== '' && id !== 'lock' && !id.startsWith(SIGNAL) && !this.isSignal(id)) this.wheel.close();
      // A touch stays with what it landed on by itself. A mouse has to be told to.
      if (!touch) surface.setPointerCapture?.(e.pointerId);
      if (id !== '') {
        button?.classList.add('is-down');
        this.press(id, e.pointerId);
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
      else if (tapped.startsWith(CHOICE)) this.chooser.pick(tapped);
      else if (tapped === OPENS) this.signal();
      else if (tapped === LOOK) cockpit.looks.press(this.looked);
      else if (tapped === CARD) cockpit.looks.dismiss();
      else if (tapped.startsWith(ACT)) cockpit.looks.does = tapped.slice(ACT.length) as CardDoes;
      else if (tapped === TRACK) cockpit.looks.marks = true;
      else if (tapped === PIN) cockpit.looks.pins = this.looked;
      else if (tapped.startsWith(SIGNAL)) this.wheel.tap(tapped);
      else if (tapped.startsWith(DO)) this.does(tapped.slice(DO.length));
      else if (tapped !== '' && tapped === this.landed?.button && this.landed.finger === e.pointerId) this.does(this.landed.use);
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
      if (hushed() || this.mouseBusy || this.wheel.isOpen || (this.box.actionOf(key) === 'main' && cockpit.steers === null && !cockpit.abilities.now(this.hotbar.now.main).shown)) return;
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
    const { hotbar: { now }, mine } = this;
    switch (does) {
      case 'main': return this.use(does, now.main);
      case 'act': return this.begin(does, this.onKey(0) ?? 'eat');
      case 'other': return this.begin(does, this.onKey(1) ?? this.onKey(0) ?? 'grab');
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
      case 'page':
        this.chooser.close();
        return this.hotbar.turn(pageAfter(now.page));
      case 'more': return this.openMore();
      default: if (does.startsWith('slot-')) this.use(does, now.pages[now.page][Number(does.slice(5)) - 1]);
    }
  }

  /** What there is before her, and what of it can be seen (`cockpit.aims`). Once a frame. */
  private leadOn(air: boolean, editing: boolean): void {
    const { leading } = this;
    cockpit.holds = cockpit.abilities.is('grip', 'active');
    if (editing) leading.now = air ? leadOf({ ...cockpit, repose: 'up', tends: null, foe: false, holds: false, flying: true, eat: null, grab: 'none' }) : NOTHING;
    else leading.step(cockpit, { held: LEADS.some((id) => this.isOn(id)), speed: cockpit.speed, at: performance.now() });
    const { main: { verb }, other } = leading.now, food = verb === 'eat' || verb === 'drink' || other?.verb === 'eat' || other?.verb === 'drink', things = verb === 'grab' || verb === 'harvest' || other?.verb === 'grab' || other?.verb === 'harvest';
    const { aims } = cockpit, foe = verb === 'strike';
    if (aims.food !== food || aims.things !== things || aims.foe !== foe) cockpit.aims = { food, things, foe };
  }

  /** What the first or the second key for what is before her does, or null: there is nothing. */
  private onKey(nth: 0 | 1): Verb | null {
    return onKeys(this.leading.now)[nth]?.verb ?? null;
  }

  /** What the button to eat with is for instead, where there is one for each thing: whoever wants something from her comes first. */
  private get tends(): Tend | null {
    const { tends, eat } = cockpit;
    return tends !== null && (!tends.dim || eat === null) ? tends : null;
  }

  /** One of the things that can be done with what is before her, and with what it was begun. */
  private begin(by: LeadId, verb: Verb): void {
    this.doing.set(by, verb);
    switch (verb) {
      case 'eat': case 'drink': return void (this.eat = true);
      case 'grab': case 'harvest': case 'drop': case 'deposit': return void (this.grab = true);
      case 'collect': return void (cockpit.collect = true);
      case 'land': return void (this.fly = true);
      case 'struggle': return void (this.pull = true);
      case 'feed': case 'stroke': return void (cockpit.gives = true);
      case 'bite': return this.use(by, 'bite');
      case 'attack': case 'dismount': case 'leave':
        if (cockpit.steers !== null) cockpit.steers[verb === 'attack' ? 'bites' : 'leaves'] = true;
        return;
      // Pressed once more, a grip lets go.
      case 'release':
        cockpit.abilities.press('grip');
        return cockpit.abilities.letGo('grip');
      case 'sleep': return this.lieDown();
      case 'wake': return cockpit.repose === 'sleep' ? this.lieDown() : void (this.wake = true);
      default:
    }
  }

  /** Out in the world her call for help is one of her signals, and the button for it opens the wheel. */
  private isSignal(button: string): boolean {
    if (!cockpit.signals.isOn) return false;
    if (button === 'main') return this.leading.now.main.verb === 'strike' && this.inSlot('main') === 'call';
    return button.startsWith(SLOT) && this.inSlot(Number(button.slice(SLOT.length)) - 1) === 'call';
  }

  private inSlot(at: SlotAt): SlotUse | null {
    const { now } = this.hotbar;
    return at === 'main' ? now.main : now.pages[now.page][at];
  }

  /** The wheel opens, or closes again. `finger`: the one that is on its button, and may stay there. */
  private signal(finger?: number): void {
    const { wheel, newestAt: { x, y } } = this;
    if (wheel.isOpen) {
      wheel.close();
      return;
    }
    this.chooser.close();
    this.picker.open(false);
    this.more.open(false);
    wheel.open(finger === undefined ? undefined : { id: finger, x, y });
  }

  /** What lies in a slot is pressed, with the button or the key of this name. */
  private use(by: string, use: SlotUse | null): void {
    if (use === null) return;
    // On an animal, or going about as one, it is that one that bites.
    if (cockpit.steers !== null && (use === 'bite' || use === 'sting' || by === 'main')) {
      cockpit.steers.bites = true;
      return;
    }
    if (use === 'call' && cockpit.signals.isOn) {
      this.signal();
      return;
    }
    this.presses.set(by, use);
    if (isAbilityId(use)) {
      if (cockpit.abilities.now(use).state === 'unequipped') this.tell(putAway(use));
      else cockpit.abilities.press(use);
    } else if (use !== 'reserve') this.act(use);
  }

  /** `finger`: the one that landed on it. */
  private press(id: string, finger: number): void {
    if (id.startsWith(SLOT) || (id === 'main' && this.leading.now.main.verb === 'strike')) {
      this.pressSlot(id, finger);
      return;
    }
    if (id === 'main' || id === 'act' || id === 'other') {
      const { main, other } = this.leading.now;
      if (id !== 'main' && cockpit.hands === 'keys') this.act(id);
      else if (id === 'main') this.begin(id, main.verb);
      else if (other !== null) this.begin(id, other.verb);
      return;
    }
    // These wait for the finger to lift: it may only be on its way.
    if (id === 'more' || id === 'view' || id.startsWith(SEES) || id === LOOK || id === CARD || id.startsWith(ACT) || id.startsWith(CHOICE) || id.startsWith(DO) || id.startsWith(SIGNAL)) {
      if (id === `${DO}reserve`) this.use(id, 'reserve');
      return;
    }
    if (id === 'lock' && performance.now() - this.lockedAt > LOCK_BOUNCE) this.unlock('player');
    // The same button climbs once she is up, so tap and keep holding just works.
    if (id === 'land' || (id === 'rise' && !cockpit.flying)) this.fly = true;
    if (id === 'jump' && !cockpit.flying) this.jump = true;
    if (id === 'grab' && cockpit.steers !== null) cockpit.steers.leaves = true;
    else if (id === 'grab') this.grab = true;
    if (id === 'eat' && this.tends !== null) this.giving = cockpit.gives = true;
    else if (id === 'eat') this.eat = true;
    if (isAbilityId(id)) this.use(id, id);
    // Any other button goes by the name of what it does.
    else if (isAction(id)) this.act(id);
    this.show();
  }

  /** An ability begins when the finger lands. One that is turned on and off, and what she lies down or travels with, waits until it lifts, for held on the slot asks what is to go in it. */
  private pressSlot(id: string, finger: number): void {
    const { chooser } = this, slot = id === 'main' ? 'main' : Number(id.slice(SLOT.length)) - 1, use = this.inSlot(slot);
    if (chooser.at !== null) {
      if (slot === 'main') chooser.close();
      else chooser.swap(slot);
      return;
    }
    if (this.isSignal(id)) {
      this.signal(finger);
      return;
    }
    const isSwitch = use !== null && isAbilityId(use) && ABILITIES[use].press === 'toggle', waits = use === 'rest' || use === 'travel' || use === 'bag' || isSwitch, isBusy = use !== null && isAbilityId(use) && !isSwitch && (cockpit.abilities.now(use).shown || nowOf(use).state !== 'far' && nowOf(use).state !== 'ready');
    this.landed = { finger, button: id, at: performance.now(), use: waits ? use : null, opens: !isBusy && !(use === 'reserve' && cockpit.reserve !== null) };
    if (!waits) this.use(id, use);
  }

  /** Held for a moment where there is nothing else to be done by it, a slot asks what is to go in it. Once a frame. */
  private holdOn(): void {
    const { landed, thumbs } = this;
    if (landed === null || !landed.opens || performance.now() - landed.at < HELD) return;
    this.landed = null;
    const { button } = landed, use = this.presses.get(button);
    if (thumbs.tapping(landed.finger) !== button) return;
    this.presses.delete(button);
    if (use !== undefined && isAbilityId(use)) cockpit.abilities.still(use);
    const at: SlotAt = button === 'main' ? 'main' : Number(button.slice(SLOT.length)) - 1, element = this.layer.querySelector(`[data-button="${button}"]`);
    this.picker.open(false);
    this.more.open(false);
    if (element !== null) this.chooser.open(at, (at === 'main' ? element : this.bar.element).getBoundingClientRect());
  }

  /** One of what she does besides (`DEED_IDS`), or an ability that has waited for it, once the finger has lifted. */
  private does(what: string | null): void {
    if (isAbilityId(what)) {
      this.use(what, what);
      cockpit.abilities.letGo(what);
      return;
    }
    if (!isDeed(what)) return;
    this.more.open(false);
    if (what !== 'reserve') this.act(what);
  }

  private openMore(): void {
    this.chooser.close();
    this.picker.open(false);
    if (this.layout.fit.buttons === 'hotbar') this.more.open(!this.more.isOpen, cockpit.hands === 'keys');
  }

  /** How she sees: her eyes or from behind, and with Night Vision or without. */
  private openWays(): void {
    this.chooser.close();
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
    this.chooser.close();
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
