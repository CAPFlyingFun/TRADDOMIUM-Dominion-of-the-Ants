/**
 * THE THUMBS. Turns touches and keys into what the ant wants and how the camera
 * turns, and draws the stick and the buttons.
 *
 * Left thumb: a stick that appears where it lands. Right thumb: drag to look,
 * two fingers to zoom, and the buttons. What each finger is doing is worked out
 * in `thumbs.ts`; this file only listens and draws.
 *
 * NOTHING MAY LEAVE HER WALKING. A finger can end in many ways besides lifting:
 * it slides off the glass, a call comes in, the app goes behind another. Each
 * of those lets go of everything.
 *
 * THE LOCK is the one exception, and only on purpose: `travelLock.ts`. A thumb has
 * to be LIFTED on the padlock. A touch the phone takes away, wherever it was,
 * never locks her, and everything in the paragraph above unlocks her too, except
 * the lifting of fingers, which is the whole point of it.
 */
import { MineBox, MODE_NAMES } from '../mine';
import { cockpit, clearCockpit } from './cockpit';
import { INNER_RING, LOCK_AT, pushOf, RUN_PACE, SprintLatch, STICK_REACH, Thumbs, type Move } from './thumbs';
import { LET_GO_WORDS, TravelLock, type LetGo } from './travelLock';

export interface ControlFrame {
  /** −1..1 each, never longer than 1 together. Up is away from the camera. */
  readonly moveX: number;
  readonly moveY: number;
  /** Look drag since the last frame, radians. */
  readonly turn: number;
  readonly tilt: number;
  /** Pinch or wheel since the last frame: above 1 is farther away. */
  readonly zoom: number;
  readonly sprint: boolean;
  readonly pace: number;
  /** Pressed since the last frame. */
  readonly fly: boolean;
  readonly lift: number;
  /** Pressed since the last frame. */
  readonly jump: boolean;
  readonly switchView: boolean;
  /** She keeps going by herself (`course.ts`). `lockX`, `lockY`: which way the push was when she was locked. */
  readonly locked: boolean;
  readonly lockX: number;
  readonly lockY: number;
  /** Locked: how hard she is being steered, −1 left .. 1 right. */
  readonly steer: number;
}

type ButtonId = 'sprint' | 'rise' | 'sink' | 'land' | 'jump' | 'mode' | 'view' | 'lock';

/** Shares of the stick's reach: a sideways wobble that isn't steering, and how far back is a wish to stop. */
const STEER_FROM = 0.2;
const STOP_FROM = 0.45;
/** Milliseconds the reason for unlocking stays up. */
const SAY_FOR = 2600;
/** Points: where the locked stick may stand so that all of it is on the screen, and where it stands for a keyboard. */
const HOME_LEFT = 84;
const HOME_TOP = LOCK_AT + 34;
const HOME_BOTTOM = STICK_REACH + 14;

const CHEVRON_UP = '<svg viewBox="0 0 20 10" aria-hidden="true"><path d="M3 8 10 2l7 6"/></svg>';
const PADLOCK = '<svg viewBox="0 0 20 22" aria-hidden="true"><path d="M5.5 10V7a4.5 4.5 0 0 1 9 0v3"/><rect x="3" y="10" width="14" height="10" rx="2.5"/></svg>';
const CHEVRON_DOWN = '<svg viewBox="0 0 20 10" aria-hidden="true"><path d="m3 2 7 6 7-6"/></svg>';

/** Keys that would scroll the page or press whatever was last clicked. */
const PAGE_KEYS = new Set(['Space', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);

export class Controls {
  private readonly keys = new Set<string>();
  private readonly off: (() => void)[] = [];
  private readonly thumbs = new Thumbs();
  private readonly sprint = new SprintLatch();
  readonly lock = new TravelLock();
  /** The player pulled back to stop. That push is used up: it doesn't also walk her backward. */
  private hush = false;
  /** Where the locked stick stands, screen points. */
  private readonly home = { x: HOME_LEFT, y: 0 };
  private fly = false;
  private jump = false;
  private view = false;
  /** The panel was open last frame, and everything has been let go of. */
  private still = false;

  private readonly layer = document.createElement('div');
  private readonly ring = document.createElement('div');
  private readonly nub = document.createElement('div');
  private readonly lane = document.createElement('div');
  private readonly buttons = new Map<ButtonId, HTMLButtonElement>();
  /** What the buttons last showed, so the page is touched only on a change. */
  private shown = '';
  /** The pointer that landed last. */
  private newest = -1;

  private readonly push: Move = { x: 0, y: 0 };
  private readonly frame = {
    moveX: 0, moveY: 0, turn: 0, tilt: 0, zoom: 1, sprint: false, pace: RUN_PACE, fly: false, lift: 0, jump: false, switchView: false,
    locked: false, lockX: 0, lockY: 1, steer: 0,
  };

  constructor(private readonly surface: HTMLElement, private readonly mine = new MineBox()) {
    clearCockpit();
    this.build();
    this.listen();
    this.show();
  }

  read(): ControlFrame {
    const f = this.frame;
    this.thumbs.take(f);
    if (cockpit.panelOpen) {
      if (!this.still) this.release();
      f.turn = f.tilt = 0;
      f.zoom = 1;
    }
    this.still = cockpit.panelOpen;
    const stick = this.thumbs.stick;
    const right = this.held('KeyD', 'ArrowRight') - this.held('KeyA', 'ArrowLeft');
    const away = this.held('KeyW', 'ArrowUp') - this.held('KeyS', 'ArrowDown');
    const walking = right !== 0 || away !== 0;
    this.thumbs.laneOpen = this.mine.now.lock && !this.lock.on;
    f.steer = 0;
    if (this.lock.on) {
      const sx = stick === null ? 0 : (stick.x - stick.fromX) / STICK_REACH;
      const sy = stick === null ? 0 : (stick.fromY - stick.y) / STICK_REACH;
      if ((sy < -STOP_FROM && -sy > Math.abs(sx)) || away < 0) {
        this.unlock('player');
        this.hush = true;
      } else {
        const aside = Math.min(1, Math.max(0, (Math.abs(sx) - STEER_FROM) / (1 - STEER_FROM)));
        f.steer = Math.min(1, Math.max(-1, Math.sign(sx) * aside + right));
      }
    }
    if (this.hush && away >= 0 && (stick === null || Math.hypot(stick.x - stick.fromX, stick.y - stick.fromY) < STICK_REACH * STEER_FROM)) this.hush = false;
    f.locked = this.lock.on;
    if (this.lock.on || this.hush) {
      f.moveX = 0;
      f.moveY = this.lock.on ? 1 : 0;
      this.sprint.update(false, cockpit.spent);
      f.sprint = this.lock.on && (this.lock.sprint || this.held('ShiftLeft', 'ShiftRight') === 1);
      this.finish(f);
      return f;
    }
    f.sprint = this.sprint.update(stick !== null || walking, cockpit.spent) || this.held('ShiftLeft', 'ShiftRight') === 1;
    if (stick !== null) pushOf(stick.x - stick.fromX, stick.y - stick.fromY, this.push, f.sprint);
    else this.push.x = this.push.y = 0;
    let x = this.push.x + right;
    let y = this.push.y + away;
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    f.moveX = x;
    f.moveY = y;
    this.finish(f);
    return f;
  }

  /** The part of a frame that is the same locked or not. */
  private finish(f: { -readonly [K in keyof ControlFrame]: ControlFrame[K] }): void {
    f.fly = this.fly;
    f.jump = this.jump;
    f.switchView = this.view;
    f.lift = Math.min(1, Math.max(-1, this.held('KeyE') - this.held('KeyQ')
      + (cockpit.airborne && this.thumbs.held('rise') ? 1 : 0) - (this.thumbs.held('sink') ? 1 : 0)));
    this.fly = this.jump = this.view = false;
    this.show();
  }

  /** Stop going by herself. Whoever asks says why, and the player is told when it wasn't her own doing. */
  unlock(why: LetGo): void {
    if (!this.lock.on) return;
    this.lock.drop();
    if (LET_GO_WORDS[why] !== '') {
      cockpit.notice = LET_GO_WORDS[why];
      cockpit.noticeUntil = performance.now() + SAY_FOR;
    }
    this.drawStick();
  }

  /** Go on by herself, the way the push (right and up positive) points. */
  private engage(x: number, y: number, at: { x: number; y: number }): void {
    if (!this.mine.now.lock || cockpit.panelOpen) return;
    const far = Math.hypot(x, y);
    this.frame.lockX = far === 0 ? 0 : x / far;
    this.frame.lockY = far === 0 ? 1 : y / far;
    this.lock.engage();
    this.hush = false;
    this.settle(at);
    this.drawStick();
  }

  /** The locked stick stays where the thumb left it, moved in from the edges so its padlock can be reached. */
  private settle(at: { x: number; y: number }): void {
    this.home.x = Math.max(HOME_LEFT, at.x);
    this.home.y = Math.max(HOME_TOP, Math.min(window.innerHeight - HOME_BOTTOM, at.y));
  }

  get element(): HTMLElement {
    return this.surface;
  }

  /** Let go of every finger and key. */
  release(): void {
    this.unlock(cockpit.panelOpen ? 'menu' : 'away');
    this.hush = false;
    this.thumbs.clear();
    this.keys.clear();
    this.sprint.clear();
    this.fly = this.jump = this.view = false;
    for (const b of this.buttons.values()) b.classList.remove('is-down');
    this.drawStick();
  }

  dispose(): void {
    for (const off of this.off) off();
    this.layer.remove();
  }

  private held(key: string, or = key): number {
    return this.keys.has(key) || this.keys.has(or) ? 1 : 0;
  }

  // ---- What is drawn ------------------------------------------------------

  private build(): void {
    this.layer.className = 'thumbs';
    this.ring.className = 'stick';
    this.nub.className = 'stick-nub';
    const inner = document.createElement('div');
    inner.className = 'stick-inner';
    inner.style.width = inner.style.height = `${INNER_RING * 100}%`;
    this.lane.className = 'lane';
    this.lane.innerHTML = '<i></i><i></i><i></i>';
    this.ring.append(inner, this.lane, this.nub);
    this.layer.append(this.ring);
    const pad = document.createElement('div');
    pad.className = 'pad';
    this.layer.append(pad);
    const add = (id: ButtonId, inside: string, label: string, into: HTMLElement): void => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `thumb-button thumb-${id}`;
      b.innerHTML = inside;
      b.setAttribute('aria-label', label);
      b.tabIndex = -1;
      b.dataset.button = id;
      this.buttons.set(id, b);
      into.append(b);
    };
    add('rise', `${CHEVRON_UP}<span>Fly</span>`, 'Fly', pad);
    add('land', '<span>Land</span>', 'Land', pad);
    add('sink', `<span>Down</span>${CHEVRON_DOWN}`, 'Down', pad);
    add('jump', '<span>Jump</span>', 'Jump', pad);
    add('sprint', '<span>Sprint</span>', 'Sprint', pad);
    add('mode', '<span></span>', 'Speed', this.layer);
    add('view', '<span>View</span>', 'Look through her eyes', this.layer);
    add('lock', PADLOCK, 'Unlock', this.ring);
    this.surface.append(this.layer);
  }

  /** Which buttons there are and how they look. Writes to the page only when something changed. */
  private show(): void {
    const { flies, airborne, spent, firstPerson, panelOpen } = cockpit;
    const { mode } = this.mine.now;
    const now = `${mode} ${+flies + +airborne * 2 + +spent * 4 + +firstPerson * 8 + +panelOpen * 16 + +this.sprint.on * 32 + +this.lock.on * 64 + +this.lock.sprint * 128}`;
    if (now === this.shown) return;
    this.shown = now;
    const b = (id: ButtonId): HTMLButtonElement => this.buttons.get(id) as HTMLButtonElement;
    this.layer.hidden = panelOpen;
    const sprinting = this.lock.on ? this.lock.sprint : this.sprint.on;
    b('sprint').classList.toggle('is-on', sprinting);
    b('sprint').classList.toggle('is-resting', spent);
    b('sprint').setAttribute('aria-pressed', String(sprinting));
    b('rise').hidden = !flies;
    b('rise').classList.toggle('is-resting', spent && !airborne);
    b('rise').classList.toggle('is-lift', airborne);
    b('rise').setAttribute('aria-label', airborne ? 'Up' : 'Fly');
    (b('rise').querySelector('span') as HTMLElement).textContent = airborne ? 'Up' : 'Fly';
    b('sink').hidden = b('land').hidden = !(flies && airborne);
    b('jump').hidden = flies;
    b('jump').classList.toggle('is-resting', spent);
    (b('mode').querySelector('span') as HTMLElement).textContent = MODE_NAMES[mode];
    b('mode').setAttribute('aria-label', `Speed: ${MODE_NAMES[mode]}`);
    b('view').classList.toggle('is-on', firstPerson);
    b('view').setAttribute('aria-pressed', String(firstPerson));
  }

  /** Straight from the touch, not once a frame: the ring must never trail the thumb. */
  private drawStick(): void {
    const s = this.thumbs.stick;
    const locked = this.lock.on;
    const { where, at } = this.thumbs.lane();
    const { classList } = this.ring;
    classList.toggle('is-held', s !== null);
    classList.toggle('is-locked', locked);
    classList.toggle('is-arming', !locked && where === 'arming');
    classList.toggle('is-ready', !locked && where === 'ready');
    // The padlock waits at the end of the lane, and sits close over the ring once she is locked.
    this.ring.style.setProperty('--lock-at', `${locked ? STICK_REACH + 26 : at}px`);
    if (s === null) {
      if (!locked) return;
      this.ring.style.transform = `translate(${this.home.x}px, ${this.home.y}px)`;
      this.nub.style.transform = `translate(0px, ${-STICK_REACH * 0.62}px)`;
      classList.remove('is-running');
      return;
    }
    const dx = s.x - s.fromX;
    const dy = s.y - s.fromY;
    this.ring.style.transform = `translate(${s.fromX}px, ${s.fromY}px)`;
    this.nub.style.transform = `translate(${dx}px, ${dy}px)`;
    classList.toggle('is-running', !locked && Math.hypot(dx, dy) >= STICK_REACH * INNER_RING);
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
      if (cockpit.panelOpen) return;
      const touch = e.pointerType !== 'mouse';
      const button = (e.target as Element).closest<HTMLElement>('[data-button]');
      const id = (button?.dataset.button ?? '') as ButtonId | '';
      const job = thumbs.down(e.pointerId, e.clientX, e.clientY, window.innerWidth, id, touch);
      if (job === null) return;
      this.newest = e.pointerId;
      // A touch stays with what it landed on by itself. A mouse has to be told to.
      if (!touch) surface.setPointerCapture?.(e.pointerId);
      if (id !== '') {
        button?.classList.add('is-down');
        this.press(id);
      }
      if (job === 'stick') this.drawStick();
    });
    this.on<PointerEvent>(window, 'pointermove', (e) => {
      thumbs.move(e.pointerId, e.clientX, e.clientY);
      if (thumbs.stick !== null) this.drawStick();
    });
    const lift = (e: PointerEvent): void => {
      const s = thumbs.stick;
      // Only a finger that really lifted, and only on the padlock itself.
      const lock = e.type === 'pointerup' && s !== null && thumbs.lane(e.pointerId).where === 'ready';
      const from = s === null ? null : { x: s.fromX, y: s.fromY, dx: s.x - s.fromX, dy: s.y - s.fromY };
      if (!thumbs.up(e.pointerId)) return;
      if (lock && from !== null) this.engage(from.dx, -from.dy, from);
      else if (this.lock.on && from !== null && thumbs.stick === null) this.settle(from);
      for (const [id, b] of this.buttons) if (!thumbs.held(id)) b.classList.remove('is-down');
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
    this.on(window, 'orientationchange', drop);
    this.on(document, 'visibilitychange', () => {
      if (document.visibilityState !== 'visible') drop();
    });

    this.on<WheelEvent>(surface, 'wheel', (e) => {
      e.preventDefault();
      thumbs.zoomBy(Math.exp(e.deltaY * 0.001));
    }, false);
    this.on<KeyboardEvent>(window, 'keydown', (e) => {
      if (cockpit.panelOpen || e.target instanceof HTMLInputElement) return;
      if (PAGE_KEYS.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') {
        if (cockpit.flies) this.fly = true;
        else this.jump = true;
      }
      if (e.code === 'KeyC') this.mine.nextMode();
      if (e.code === 'KeyV') this.view = true;
      if (e.code === 'KeyL') this.turnLock();
    }, false);
    this.on<KeyboardEvent>(window, 'keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  private press(id: ButtonId): void {
    if (id === 'sprint') {
      if (this.lock.on) this.lock.sprint = !this.lock.sprint;
      else if (!cockpit.spent) this.sprint.tap();
    }
    if (id === 'lock') this.unlock('player');
    // The same button climbs once she is up, so tap and keep holding just works.
    if (id === 'land' || (id === 'rise' && !cockpit.airborne)) this.fly = true;
    if (id === 'jump') this.jump = true;
    if (id === 'mode') this.mine.nextMode();
    if (id === 'view') this.view = true;
    this.show();
  }

  /** The L key: on, the way the keys push her or straight ahead, and off again. */
  private turnLock(): void {
    if (this.lock.on) {
      this.unlock('player');
      return;
    }
    const x = this.held('KeyD', 'ArrowRight') - this.held('KeyA', 'ArrowLeft');
    const y = this.held('KeyW', 'ArrowUp') - this.held('KeyS', 'ArrowDown');
    this.engage(y > 0 ? x : 0, y > 0 ? y : 1, { x: HOME_LEFT + 40, y: window.innerHeight - HOME_BOTTOM - 20 });
  }

  /** Let go of every finger, or of every one but `keep`. */
  private letGo(keep = -1): void {
    this.thumbs.liftAll(keep);
    for (const [id, b] of this.buttons) if (!this.thumbs.held(id)) b.classList.remove('is-down');
    this.drawStick();
  }
}
