/**
 * WHO IS ON AN ANIMAL, and goes where it goes. Two different things:
 *
 *   HOLDING ON   her jaws are in one of its places. She hangs there and does nothing by herself until she lets go or is thrown off (`grip.ts`).
 *   STANDING ON  her feet are on it, as on anything else. While it is calm it takes her along, and she walks about on it as she likes.
 *
 * Everybody has a place of her own, by name, so any number of ants can be at different places of one animal.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import type { AntBody } from '../ants/body';
import { copy, cross, dot, normalize, set, v3, type Vec3 } from '../vec';
import { isOwnName } from '../tame/contract';
import { Grip } from './grip';
import { inSeat, newSeat, outOfSeat, type Quarry, type Touch } from './quarry';

/** Where on it somebody holds on, and the way out of it to her and the way she faces, by the place's own three ways. */
export interface Hold {
  readonly id: string;
  readonly place: number;
  readonly out: Vec3;
  readonly face: Vec3;
  readonly grip: Grip;
  /** Seconds until she bites again. */
  wait: number;
}

/** What she stands on, and how she stands there: from its middle, the way up and the way she faces, by the place's own ways. */
interface Footing {
  readonly id: string;
  readonly place: number;
  readonly from: Vec3;
  readonly up: Vec3;
  readonly face: Vec3;
}

/** She is drawn onto it in this time, s. */
const CLINGS = 0.06;
/** Two hold on no nearer together than so many places. */
export const APART = 4;
/** Her feet are on it when it is no farther than this from them, cm; and what goes farther than this in a frame, cm, has not taken her along: a wild one, and one that is somebody's, for that may be a fly, which goes 120 cm in a second. */
const ON_IT = 0.05, LEAPS = 1.5, FLIES = 8;

const seat = newSeat(), spot = v3(), side = v3();

export class Holds {
  private readonly by = new Map<string, Hold>();
  private readonly stands = new Map<string, Footing>();

  constructor(private readonly quarry: Quarry) {}

  at(who: string): Hold | undefined {
    return this.by.get(who);
  }

  /** Is this place free for her? */
  isFree({ id, place }: Pick<Touch, 'id' | 'place'>, who: string): boolean {
    for (const [other, h] of this.by) if (other !== who && h.id === id && Math.abs(h.place - place) < APART) return false;
    return true;
  }

  /** The free place nearest to one, no farther from her jaws than `most`, cm, or null: others hold on all round it. */
  freeBy(touch: Touch, who: string, { x, y, z }: Vec3, most: number): number | null {
    const { id } = touch, many = this.quarry.placesOf(id);
    for (let off = 0; off <= APART; off += 1) for (const place of off === 0 ? [touch.place] : [touch.place - off, touch.place + off]) {
      if (place < 1 || place > many - 2 || !this.isFree({ id, place }, who) || !this.quarry.seatOf(id, place, seat)) continue;
      if (off === 0 || Math.hypot(x - seat.at.x, y - seat.at.y, z - seat.at.z) - seat.r < most) return place;
    }
    return null;
  }

  /** Her jaws close on it there: from here on she goes where that goes. */
  take(who: string, id: string, place: number, body: AntBody, wait = 0): Hold | null {
    if (!this.quarry.seatOf(id, place, seat)) return null;
    const out = set(spot, body.at.wx - seat.at.x, body.height - seat.at.y, body.at.wz - seat.at.z), along = dot(out, seat.z);
    set(out, out.x - seat.z.x * along, out.y - seat.z.y * along, out.z - seat.z.z * along);
    if (Math.hypot(out.x, out.y, out.z) < 1e-3) copy(out, seat.y);
    // On its back rather than at its side, where the ground would be in her way.
    out.y = Math.max(out.y, 0.25 * seat.r);
    normalize(out);
    const hold: Hold = { id, place, out: inSeat(seat, out, v3()), face: inSeat(seat, body.forward, v3()), grip: new Grip(), wait };
    this.by.set(who, hold);
    this.stands.delete(who);
    return hold;
  }

  letGo(who: string): void {
    this.by.delete(who);
  }

  /** Nobody holds on any more, or nobody but her. */
  clear(but?: string): void {
    for (const who of [...this.by.keys()]) if (who !== but) this.by.delete(who);
  }

  /** Whoever holds on goes where it goes. Leaves her place in `into`, the point her jaws are at. False: she is on her own feet. */
  carry(who: string, body: AntBody, dt: number, into?: Vec3): boolean {
    const hold = this.by.get(who);
    if (hold === undefined || !this.quarry.seatOf(hold.id, hold.place, seat)) return false;
    const k = Math.min(1, dt / CLINGS), out = outOfSeat(seat, hold.out, spot);
    // Under it she would be in the ground.
    if (out.y < 0.1) out.y = 0.1;
    normalize(out);
    copy(body.up, out);
    const r = seat.r + 0.01, x = seat.at.x + out.x * r, y = seat.at.y + out.y * r, z = seat.at.z + out.z * r;
    if (into !== undefined) set(into, seat.at.x + out.x * seat.r * 0.9, seat.at.y + out.y * seat.r * 0.9, seat.at.z + out.z * seat.r * 0.9);
    body.at = world(body.at.wx + (x - body.at.wx) * k, body.at.wz + (z - body.at.wz) * k);
    body.height += (y - body.height) * k;
    faceAlong(body, outOfSeat(seat, hold.face, spot));
    body.mode = 'surface';
    body.speed = 0;
    body.repose = 'up';
    return true;
  }

  /** Before she takes a step: what she stands on has moved since the last frame, and she with it. */
  ride(who: string, body: AntBody): void {
    const was = this.stands.get(who);
    if (was === undefined) return;
    this.stands.delete(who);
    if (body.mode !== 'surface' || !this.quarry.seatOf(was.id, was.place, seat)) return;
    const { x, y, z } = outOfSeat(seat, was.from, spot), to = v3(seat.at.x + x, seat.at.y + y, seat.at.z + z);
    if (Math.hypot(to.x - body.at.wx, to.y - body.height, to.z - body.at.wz) > (isOwnName(was.id) ? FLIES : LEAPS)) return;
    body.at = world(to.x, to.z);
    body.height = to.y;
    normalize(outOfSeat(seat, was.up, body.up));
    faceAlong(body, outOfSeat(seat, was.face, spot));
  }

  /** And when she has: is she on one, and where? */
  stand(who: string, body: AntBody): void {
    this.stands.delete(who);
    if (body.mode !== 'surface' || this.by.has(who)) return;
    const touch = this.quarry.touch(body.at, body.height, ON_IT, null, true);
    if (touch === null || !this.quarry.seatOf(touch.id, touch.place, seat)) return;
    this.stands.set(who, {
      id: touch.id, place: touch.place, from: inSeat(seat, set(spot, body.at.wx - seat.at.x, body.height - seat.at.y, body.at.wz - seat.at.z), v3()), up: inSeat(seat, body.up, v3()), face: inSeat(seat, body.forward, v3()),
    });
  }

  /** The animal somebody stands on just now, or null. */
  under(who: string): string | null {
    return this.stands.get(who)?.id ?? null;
  }
}

/** She faces that way, as near as her feet let her. */
function faceAlong(body: AntBody, way: Vec3): void {
  const d = dot(way, body.up);
  set(body.forward, way.x - body.up.x * d, way.y - body.up.y * d, way.z - body.up.z * d);
  if (Math.hypot(body.forward.x, body.forward.y, body.forward.z) < 1e-3) cross(body.forward, body.up, Math.abs(body.up.x) < 0.7 ? set(side, 1, 0, 0) : set(side, 0, 0, 1));
  normalize(body.forward);
}
