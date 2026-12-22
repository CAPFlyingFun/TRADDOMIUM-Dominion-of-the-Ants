/**
 * THE MOVEMENT LOCK: cruise control, not an autopilot. She keeps going the way
 * she was going, over whatever is there, until the player or the world stops her.
 * Nothing here steers round anything.
 *
 * It is a switch of its own. The sprint button's latch and the letting-go of
 * fingers (`thumbs.ts`, `Controls.ts`) don't know about it, and only three things
 * turn it on: a thumb LIFTED on the padlock, the L key, and nothing else.
 *
 * Pure.
 */

/** Why it let go. The player's own reasons need no words on the screen. */
export type LetGo = 'player' | 'menu' | 'away' | 'connection' | 'water' | 'landed' | 'stuck';

export const LET_GO_WORDS: Readonly<Record<LetGo, string>> = Object.freeze({
  player: '', menu: '', away: '', connection: '', water: 'Lock off: you’re in the water', landed: 'Lock off: you’ve landed', stuck: 'Lock off: something’s in the way',
});

/** Seconds of getting nowhere before it lets go, and what counts as nowhere: this share of how far she should have come. */
export const STUCK_SECONDS = 1.5;
const NOWHERE = 0.15;

export class TravelLock {
  on = false;
  /** Sprint whenever there is breath for it. The sprint button turns this off and on while she is locked. */
  sprint = true;
  private still = 0;
  private x = 0;
  private y = 0;
  private z = 0;

  engage(): void {
    this.on = true;
    this.sprint = true;
    this.still = 0;
  }

  drop(): void {
    this.on = false;
  }

  /**
   * Once a frame while locked: where she is, cm, and the speed she should have,
   * cm/s. True when she has got nowhere for `STUCK_SECONDS`.
   */
  stuck(x: number, y: number, z: number, speed: number, dt: number): boolean {
    if (this.still === 0 || Math.hypot(x - this.x, y - this.y, z - this.z) > speed * STUCK_SECONDS * NOWHERE) {
      this.x = x;
      this.y = y;
      this.z = z;
      this.still = 0;
    }
    this.still += dt;
    return this.still >= STUCK_SECONDS;
  }
}
