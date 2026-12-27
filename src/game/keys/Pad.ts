/**
 * A CONTROLLER, read once a frame, for a browser never says that a button of one went down. What its buttons do is `data/pad.json`: the same actions as the keys', so
 * whatever can be done with a thumb or a key can be done with it, and there is nothing in the game that knows of controllers but this and `Controls.ts`.
 *
 * Its sticks are the joystick, and a drag over the glass that goes on for as long as she holds it. In the menus it does nothing yet but open and close them.
 * Prepared and off: Settings → DEV.
 *
 * Pure.
 */
import pad from '../data/pad.json';
import type { KeyCode } from './contract';

/** What a browser tells of one (`Gamepad`). */
export interface PadLike {
  readonly connected: boolean;
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean }[];
}

/** One stick, right and down positive as the browser has it: nothing near its middle, and all of it at its rim. Pure. */
export function stickOf(x = 0, y = 0): { readonly x: number; readonly y: number } {
  const far = Math.hypot(x, y);
  if (!(far > pad.dead)) return { x: 0, y: 0 };
  const share = Math.min(1, (far - pad.dead) / (1 - pad.dead)) / far;
  return { x: x * share, y: y * share };
}

export class Pad {
  /** The left stick: right and ahead positive. And how far the view turns and tilts in this frame, radians. */
  readonly move = { x: 0, y: 0 };
  readonly look = { turn: 0, tilt: 0 };
  /** The buttons that went down and those that came up since the last frame. */
  readonly pressed: KeyCode[] = [];
  readonly lifted: KeyCode[] = [];
  private readonly down = new Set<KeyCode>();

  /** Is it in her hands just now? */
  get used(): boolean {
    const { move, look } = this;
    return this.pressed.length > 0 || move.x !== 0 || move.y !== 0 || look.turn !== 0 || look.tilt !== 0;
  }

  /** The first that is there counts. One that is pulled out lets go of everything. */
  read(pads: readonly (PadLike | null)[], dt: number): void {
    const one = pads.find((p) => p?.connected === true), { move, look, pressed, lifted, down } = this, left = stickOf(one?.axes[0], one?.axes[1]), right = stickOf(one?.axes[2], one?.axes[3]);
    move.x = left.x;
    move.y = 0 - left.y;
    // Slow at first, so that she can aim with it.
    const quick = Math.hypot(right.x, right.y) * dt;
    look.turn = right.x * quick * pad.turn;
    look.tilt = right.y * quick * pad.tilt;
    pressed.length = lifted.length = 0;
    for (let i = 0; i < Math.max(pad.buttons.length, one?.buttons.length ?? 0); i += 1) {
      const key = `Pad${i}`, is = one?.buttons[i]?.pressed === true;
      if (is === down.has(key)) continue;
      (is ? pressed : lifted).push(key);
      if (is) down.add(key);
      else down.delete(key);
    }
  }
}
