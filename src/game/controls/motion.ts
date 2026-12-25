/**
 * THE PHONE'S SENSE OF WHICH WAY IS DOWN. Asks for it, listens, and tells
 * `tilt.ts`. As in Sensor Studio, but for the compass, which isn't wanted here.
 *
 * AN IPHONE ONLY LETS A TAP ASK. Turning tilt on is one. After the game is opened
 * anew it has to be asked for again, so with tilt on, the first touch that ends
 * anywhere does it: where it was allowed before, mostly nothing is shown.
 *
 * There is one of these, as there is one phone: the settings and the thumbs share it.
 */
import { Tilt, upOf } from './tilt';

type Answer = 'granted' | 'denied';
type Asks = { requestPermission?: () => Promise<Answer> };

/** `asking`: a tap is needed first. `waiting`: allowed, and nothing has come yet. */
export type MotionState = 'off' | 'asking' | 'waiting' | 'on' | 'denied' | 'none';

export const MOTION_WORDS: Readonly<Record<MotionState, string>> = {
  off: '',
  asking: 'Your phone will ask to use its motion sensor. Tap Allow.',
  waiting: '',
  on: '',
  denied: 'The motion sensor was not allowed. Close the game all the way, open it again, and tap Allow when it asks.',
  none: 'This device has no motion sensor the game can use.',
};

/** Milliseconds without a word from the sensor before it is taken that there is none. */
const SILENT = 2500;
/** What counts as a tap. */
const TAPS = ['touchend', 'click', 'keydown'] as const;

/** How far the page is turned on the phone, degrees: 90 with its top to the left. The old way of asking means the same on every phone. */
function turned(): number {
  const { orientation } = window as { orientation?: unknown };
  return typeof orientation === 'number' ? orientation : (window.screen?.orientation?.angle ?? 0);
}

export class Motion {
  readonly tilt = new Tilt();
  private now: MotionState = 'off';
  private busy = false;
  private timer = 0;
  private facing = 0;
  private readonly listeners = new Set<() => void>();

  get state(): MotionState {
    return this.now;
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  /** Tilt is wanted, or it isn't. Asks at once if this is a tap, and at the next one if not. */
  want(on: boolean): void {
    if (!on) {
      if (this.now !== 'off') this.stop('off');
      return;
    }
    if (this.now === 'waiting' || this.now === 'on') return;
    const kind = globalThis.DeviceOrientationEvent as (typeof DeviceOrientationEvent & Asks) | undefined;
    if (kind === undefined) this.turn('none');
    else if (typeof kind.requestPermission !== 'function') this.listen();
    else {
      this.turn('asking');
      for (const tap of TAPS) window.addEventListener(tap, this.ask, true);
      this.ask();
    }
  }

  private readonly ask = (): void => {
    const kind = globalThis.DeviceOrientationEvent as unknown as Asks;
    if (this.busy || this.now !== 'asking' || kind.requestPermission === undefined) return;
    this.busy = true;
    // Refused without having been shown to anyone, this throws: it wasn't a tap. The next one may be.
    kind.requestPermission().then((said) => {
      if (this.now !== 'asking') return;
      if (said === 'granted') this.listen();
      else this.stop('denied');
    }, () => {}).finally(() => {
      this.busy = false;
    });
  };

  private listen(): void {
    this.stopAsking();
    this.turn('waiting');
    this.facing = turned();
    window.addEventListener('deviceorientation', this.feel);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      if (this.now === 'waiting') this.turn('none');
    }, SILENT);
  }

  private readonly feel = (e: DeviceOrientationEvent): void => {
    // A computer sends one with nothing in it.
    if (e.beta === null || e.gamma === null) return;
    const facing = turned();
    // Turned the other way round, everything it was measured from is the wrong way up.
    if (facing !== this.facing) this.tilt.forget();
    this.facing = facing;
    this.tilt.feel(upOf(e.beta, e.gamma, facing));
    if (this.now !== 'on') this.turn('on');
  };

  private stopAsking(): void {
    for (const tap of TAPS) window.removeEventListener(tap, this.ask, true);
  }

  private stop(state: MotionState): void {
    this.stopAsking();
    window.removeEventListener('deviceorientation', this.feel);
    clearTimeout(this.timer);
    this.tilt.forget();
    this.turn(state);
  }

  private turn(state: MotionState): void {
    if (state === this.now) return;
    this.now = state;
    for (const cb of [...this.listeners]) cb();
  }
}

export const motion = new Motion();
