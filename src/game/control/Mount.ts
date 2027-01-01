/**
 * AN ANIMAL AS WHOM THE PLAYER MOVES (`contract.ts`): one she sits on, or one she has taken over. The same wish a thumb makes for an ant becomes a way over the ground and a speed, and the animal's own mind goes by that (`Reins` in
 * `hunters/mind/contract.ts`): with its own feet, round what is too high for it, never into water or down a hole, as fast as its kind goes and no faster, and out of breath as soon as it would be with that load.
 *
 * WHAT A CAMERA AND A STICK WANT TO KNOW OF IT is told as of an ant (`body`). Up is always the sky: it goes over the ground, and a picture that leaned with every pebble under it would make nobody happy.
 *
 * Pure.
 */
import { newBody, type AntBody, type AntIntent } from '../ants/body';
import type { OnFoot } from '../companions/OnFoot';
import type { Reins } from '../hunters/mind/contract';
import { copy, set, v3 } from '../vec';
import type { Steered } from './contract';
import { RIDE, type How } from './ride';

const PUSHED = 0.02;

export class Mount implements Steered {
  readonly body: AntBody;
  /** What its mind is told. The same object for as long as this lasts. */
  readonly reins: Reins = { x: 0, z: 1, speed: 0, strikes: false, leaps: false, light: 1, shakes: false, says: '' };

  /** It is putting somebody down, and stands for that. */
  stays = false;

  /** `least`: how long it counts at the least, cm: she is on it, and has to be in the picture. */
  constructor(readonly animal: OnFoot, readonly how: How, private readonly least: number) {
    this.body = newBody('worker', animal.at, animal.height);
    animal.reins = this.reins;
    this.follows();
  }

  get name(): string {
    return this.animal.name;
  }

  get length(): number {
    return Math.max(this.least, RIDE.camera.long * this.animal.length);
  }

  step(wish: AntIntent): void {
    const { reins, animal } = this, { moveX, moveY, look, right, pace } = wish, push = Math.hypot(moveX, moveY);
    if (wish.jump === true && !this.stays) reins.leaps = true;
    if (push < PUSHED || this.stays) {
      reins.speed = 0;
      return;
    }
    // Away from the camera is away over the ground, however far down that looks.
    const flat = Math.hypot(look.x, look.z), ax = flat > 0.05 ? look.x / flat : -right.z, az = flat > 0.05 ? look.z / flat : right.x, x = ax * moveY + right.x * moveX, z = az * moveY + right.z * moveX, long = Math.hypot(x, z);
    if (long < 1e-6) return;
    reins.x = x / long;
    reins.z = z / long;
    // A load takes from the most it can go, and not from a pace that is below that (Joshua, 2026-12-31).
    reins.speed = Math.min(shareAt(pace) * animal.fastest, animal.most);
  }

  /** When everybody has moved: where it is now. */
  follows(): void {
    const { body, animal } = this, { x, z } = animal.ahead, went = Math.hypot(animal.at.wx - body.at.wx, animal.at.wz - body.at.wz);
    body.at = animal.at;
    body.height = animal.height;
    body.speed = animal.speed;
    body.stamina = animal.breath;
    body.travelled += Math.min(went, animal.length);
    set(body.forward, x, 0, z);
    copy(body.up, SKY);
  }

  /** She lets go of it, and it does again what it was told. */
  over(): void {
    if (this.animal.reins === this.reins) this.animal.reins = null;
    if (this.how === 'steer') this.animal.isLetGo();
  }
}

const SKY = v3(0, 1, 0);

/** Which share of its fastest a pace is, 1 a creep .. 5 a rush, or between two. */
export function shareAt(pace: number): number {
  const { paces } = RIDE, i = Math.min(paces.length - 1, Math.max(0, pace - 1)), from = Math.floor(i), to = Math.min(paces.length - 1, from + 1);
  return paces[from] + (paces[to] - paces[from]) * (i - from);
}
