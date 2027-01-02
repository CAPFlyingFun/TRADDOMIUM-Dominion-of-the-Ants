/**
 * WHO IS ON AN ANIMAL, and goes where it goes. Two different things:
 *
 *   HOLDING ON   her jaws are in one of its places, and she goes where that goes until she lets go or is thrown off (`grip.ts`). A nestmate who helps takes hold by herself and sits there. The player's own ant does so only when her feet have slipped: then she dangles (`dangle.ts`), and may
 *                climb back on.
 *   STANDING ON  her feet are on it, as on anything else. It takes her along, and she walks about on it as she likes.
 *
 * Everybody has a place of her own, by name, so any number of ants can be at different places of one animal.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import type { AntBody } from '../ants/body';
import { copy, cross, dot, normalize, set, v3, type Vec3 } from '../vec';
import { hang, newHung } from './dangle';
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
  /** Her feet stood there before they slipped, and she dangles from that very spot. Left out: she has taken hold by herself, and sits at the place. */
  readonly from?: Footing;
  /** Where that was a frame ago. */
  was?: Vec3;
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
/** Her feet are on it when it is no farther than this from them, cm; and what goes farther than this in a frame, cm, has been put somewhere else and hasn't taken her along. A fly goes 120 cm in a second, and a leg that whips round or a spider that leaps isn't much slower: whether she keeps her hold then is her feet's to say (`attach.ts`). */
const ON_IT = 0.05, LEAPS = 8;
/** How fast what she stands on goes is known from the last so many s: where it is going and not how it shakes. Nothing takes her along faster than the second of these, cm/s, or up faster than the third: a whip of its back is no springboard, and the host lets nobody hop that high (`hopLimits`). */
const GOES = 0.25, FASTEST = 90, RISES = 8;

const seat = newSeat(), spot = v3(), side = v3(), out3 = v3(), hung = newHung();

export class Holds {
  private readonly by = new Map<string, Hold>();
  private readonly stands = new Map<string, Footing>();
  /** How fast what they are on takes them along, cm/s. */
  private readonly going = new Map<string, Vec3>();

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

  /** Her feet have slipped and her jaws close on it right there, at the free place nearest to that, no farther than `most`, cm. Null: others hold on all round it, or she wasn't on it. */
  catches(who: string, most: number): { readonly place: number; readonly does: () => void } | null {
    const was = this.stands.get(who);
    if (was === undefined || !this.quarry.seatOf(was.id, was.place, seat)) return null;
    const { x, y, z } = outOfSeat(seat, was.from, spot), at = v3(seat.at.x + x, seat.at.y + y, seat.at.z + z), up = outOfSeat(seat, was.up, v3()), face = outOfSeat(seat, was.face, v3());
    const place = this.freeBy({ id: was.id, place: was.place, gap: 0 }, who, at, most);
    if (place === null || !this.quarry.seatOf(was.id, place, seat)) return null;
    const from: Footing = { id: was.id, place, from: inSeat(seat, set(spot, at.x - seat.at.x, at.y - seat.at.y, at.z - seat.at.z), v3()), up: inSeat(seat, up, v3()), face: inSeat(seat, face, v3()) };
    return { place, does: () => {
      this.by.set(who, { id: was.id, place, out: from.up, face: from.face, grip: new Grip(), wait: 0, from });
      this.stands.delete(who);
    } };
  }

  /** She dangles there for another moment. `climbs`: so far she is back on her feet, 0..1. Leaves the spot her jaws are at in `into`. False: it is gone. */
  dangles(who: string, body: AntBody, dt: number, { long, floor, climbs, clock }: { readonly long: number; readonly floor: number; readonly climbs: number; readonly clock: number }, into: Vec3): boolean {
    const hold = this.by.get(who), from = hold?.from;
    if (hold === undefined || from === undefined || !this.quarry.seatOf(from.id, from.place, seat)) return false;
    const { x, y, z } = outOfSeat(seat, from.from, spot), at = set(into, seat.at.x + x, Math.max(seat.at.y + y, floor + 0.02), seat.at.z + z), n = normalize(outOfSeat(seat, from.up, out3)), face = outOfSeat(seat, from.face, spot);
    hang(at, n, face, long, floor, clock, hung);
    const c = climbs * climbs * (3 - 2 * climbs), k = Math.min(1, dt / CLINGS), a = hung.at;
    const tx = a.x + (at.x - a.x) * c, ty = a.y + (at.y - a.y) * c, tz = a.z + (at.z - a.z) * c;
    if (hold.was !== undefined) this.went(who, hold.was, at, dt);
    copy((hold.was ??= v3()), at);
    body.at = world(body.at.wx + (tx - body.at.wx) * k, body.at.wz + (tz - body.at.wz) * k);
    body.height += (ty - body.height) * k;
    const { up, forward } = hung, e = k * (1 - c) + c;
    normalize(set(body.up, body.up.x + (up.x + (n.x - up.x) * c - body.up.x) * e, body.up.y + (up.y + (n.y - up.y) * c - body.up.y) * e, body.up.z + (up.z + (n.z - up.z) * c - body.up.z) * e));
    faceAlong(body, set(spot, body.forward.x + (forward.x + (face.x - forward.x) * c - body.forward.x) * e, body.forward.y + (forward.y + (face.y - forward.y) * c - body.forward.y) * e, body.forward.z + (forward.z + (face.z - forward.z) * c - body.forward.z) * e));
    body.mode = 'surface';
    body.speed = 0;
    body.repose = 'up';
    return true;
  }

  /** Straight out of the skin where she dangles, or null. */
  outAt(who: string, out: Vec3): Vec3 | null {
    const from = this.by.get(who)?.from;
    return from === undefined || !this.quarry.seatOf(from.id, from.place, seat) ? null : normalize(outOfSeat(seat, from.up, out));
  }

  /** And which way she faced there when her feet slipped. */
  facedAt(who: string, out: Vec3): Vec3 | null {
    const from = this.by.get(who)?.from;
    return from === undefined || !this.quarry.seatOf(from.id, from.place, seat) ? null : outOfSeat(seat, from.face, out);
  }

  /** Her feet are on it again, right where they slipped. */
  climbs(who: string, body: AntBody): boolean {
    const from = this.by.get(who)?.from;
    if (from === undefined || !this.quarry.seatOf(from.id, from.place, seat)) return false;
    const { x, y, z } = outOfSeat(seat, from.from, spot);
    body.at = world(seat.at.x + x, seat.at.z + z);
    body.height = seat.at.y + y;
    normalize(outOfSeat(seat, from.up, body.up));
    faceAlong(body, outOfSeat(seat, from.face, spot));
    this.by.delete(who);
    this.stands.set(who, from);
    return true;
  }

  letGo(who: string): void {
    this.by.delete(who);
  }

  /** How fast what somebody is on, or was on a moment ago, takes her along, cm/s. */
  goes(who: string): Vec3 {
    return this.going.get(who) ?? STILL;
  }

  /** She has been taken there from where she was. */
  private went(who: string, was: Vec3, { x, y, z }: Vec3, dt: number): void {
    if (dt <= 0) return;
    let v = this.going.get(who);
    if (v === undefined) this.going.set(who, v = v3());
    const k = 1 - Math.exp(-dt / GOES);
    set(v, v.x + ((x - was.x) / dt - v.x) * k, v.y + ((y - was.y) / dt - v.y) * k, v.z + ((z - was.z) / dt - v.z) * k);
    const fast = Math.hypot(v.x, v.y, v.z);
    if (fast > FASTEST) set(v, (v.x * FASTEST) / fast, (v.y * FASTEST) / fast, (v.z * FASTEST) / fast);
    v.y = Math.min(v.y, RISES);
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
  ride(who: string, body: AntBody, dt: number): void {
    const was = this.stands.get(who);
    if (was === undefined) {
      this.going.delete(who);
      return;
    }
    this.stands.delete(who);
    if (body.mode !== 'surface' || !this.quarry.seatOf(was.id, was.place, seat)) return;
    const { x, y, z } = outOfSeat(seat, was.from, spot), to = v3(seat.at.x + x, seat.at.y + y, seat.at.z + z);
    if (Math.hypot(to.x - body.at.wx, to.y - body.height, to.z - body.at.wz) > LEAPS) return;
    this.went(who, set(side, body.at.wx, body.height, body.at.wz), to, dt);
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

  /** At which of its places she stands, or null. */
  placeUnder(who: string): number | null {
    return this.stands.get(who)?.place ?? null;
  }

  /** The animal somebody stands on just now, or null. */
  under(who: string): string | null {
    return this.stands.get(who)?.id ?? null;
  }
}

const STILL: Vec3 = Object.freeze(v3());

/** She faces that way, as near as her feet let her. */
function faceAlong(body: AntBody, way: Vec3): void {
  const d = dot(way, body.up);
  set(body.forward, way.x - body.up.x * d, way.y - body.up.y * d, way.z - body.up.z * d);
  if (Math.hypot(body.forward.x, body.forward.y, body.forward.z) < 1e-3) cross(body.forward, body.up, Math.abs(body.up.x) < 0.7 ? set(side, 1, 0, 0) : set(side, 0, 0, 1));
  normalize(body.forward);
}
