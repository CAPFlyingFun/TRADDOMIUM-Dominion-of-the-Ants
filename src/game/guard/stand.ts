/**
 * WHERE THEY STAND WHEN SOMEBODY IS AFTER HER: between him and her (Joshua and ChatGPT, 2026-12-28: "improve their defensive positioning and physical interception"). It knows nothing of guardians, so that
 * later companions can stand in the way as well: it takes anybody who can walk, whomever they go with, and any `Threat`.
 *
 * WHOEVER STANDS NEAR HER HAS THE SHORTER WAY. He has to go all round them, and they only turn with him. So they keep close to her and don't run out to meet him: a few cm off while he is far away, and right
 * at her when he is there, just so far out that he doesn't reach her over them.
 *
 *   THE STRAIGHT WAY to her is closed first, one of them against each who is after her, the most urgent first. The Major takes the most dangerous, if she is there nearly as soon as another.
 *   THE WAYS ROUND come next, to the left and the right of the most urgent, so near beside it that he can't get through between: an arc round her that turns with him.
 *   WHOEVER ONLY LEANS ON THEM slides in between two, and is stopped there, and nobody moves for it: if they went on turning with him, they would push him on round her, and he them. His legs say which it is: they
 *   take him straight at her, and those of one who goes round her to the side. With him they turn at once.
 *   ARE THERE MORE OF THEM than there is anybody to stand against, one of hers sees to all who come from one side, and the others close the ways round. So it is with players on other phones however many they are: they are
 *   seen where they were a moment ago, and one alone can't step aside for what she sees too late, but three who stand still are a wall for all of them.
 *   DO TWO OF THEM CROSS, hers don't: they change whom they stand against, and each keeps to her own side.
 *   ONE WHO HAS GOT THROUGH is walked out again: she goes round him till she is between him and her, and then outward, and he can't but go back before her.
 *   WHOEVER IS HURT or out of breath is no wall. She keeps to the far side of her.
 *   FROM ONE SIDE OF HER TO THE OTHER they go past her and not through her, and when either way is as long, behind her and not before her nose.
 *
 * Who stands against whom is thought about a few times a second, and each keeps to her own unless another is clearly nearer. Where that is just now is worked out in every frame, from where he and she are about
 * to be: he is seen where he was a moment ago, and getting there takes them a moment too.
 *
 * ON WHATEVER SHE STANDS ON, the ground, a wall or a stem: all of it is reckoned in the plane under her feet, as angles round her.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { roomFor } from '../fight/inTheWay';
import type { Threat } from '../fight/threat';
import { cross, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';
import { GUARD_NUMBERS } from './contract';

const { ring: RING, lead: LEAD, choice: CHOICE, back: BACK } = GUARD_NUMBERS.wards, RAD = Math.PI / 180;
/** So many frames are remembered: a second at 120 of them. */
const MARKS = 128;
/** s: longer than any of this lasts. cm/s: slower than this he goes round her neither way. */
const NEVER = 9, SLIDES = 2.5;
/** He leans on them as long as his legs take him no more to the side than so many times as much as toward her, and goes round her from so many times on. cm: only so near to them does it matter. cm/s: she stands, or
 * goes slower than this: on the run his legs say little about it. */
const LEANS = [0.7, 1.4] as const, NEAR = 1, STANDS = 6;
/** cm/s and s: whoever has kept so near to them at no more than this for so long they let go to and fro a little before they move for it. */
const KEEPS = 8, PATIENCE = 0.4;
/** s: whoever is seen later than this one alone can't hold: by the time she steps aside he is somewhere else. And so many times as far round as is still one side, for one who was on it. */
const SOON = 0.05, HOLDS_ON = 1.5;
/** Whoever stands no farther round than so many times as far as they stand from each other is beside her, and shuts the way between the two. */
const BESIDE = 1.3;
/** Radians: so near to straight between the two she begins to walk one out who has got through, and so far round him she goes at a time till she is there. */
const WALKS_OUT = 0.9, A_STEP = 1.2;
/** Of the room two of them need, so much is left between her and whoever goes past her. */
const PAST_HER = 0.85;
/** So much of the room between two is left between him and whoever stands before him when he counts as through. Where he only leans in between two of them there is more. */
const WELL_IN = 0.3;

/** Whom they go with, as she is just now, and where she was so many seconds ago. */
export interface Ward {
  readonly at: WorldPoint;
  readonly height: number;
  /** Out of what she stands on. */
  readonly up: Vec3;
  /** How she gets on, cm/s. */
  readonly going: Vec3;
  /** Hers, cm. */
  readonly length: number;
  readonly past: Past;
}

/** Where somebody was in the last second or so. */
export class Past {
  private readonly marks = new Float64Array(4 * MARKS);
  private head = 0;
  private count = 0;

  /** Once a frame. */
  note({ wx, wz }: WorldPoint, height: number, dt: number): void {
    const { marks } = this;
    this.head = (this.head + 1) % MARKS;
    this.count = Math.min(MARKS, this.count + 1);
    marks.set([wx, height, wz, dt], this.head * 4);
  }

  forget(): void {
    this.count = 0;
  }

  /** Where that was so many seconds ago, or as long ago as is known. */
  before(seconds: number, out: Vec3): Vec3 {
    const { marks, head, count } = this;
    let k = head, left = seconds;
    for (let i = 1; i < count && left > marks[k * 4 + 3] * 0.5; i += 1) {
      left -= marks[k * 4 + 3];
      k = (k + MARKS - 1) % MARKS;
    }
    return set(out, marks[k * 4], marks[k * 4 + 1], marks[k * 4 + 2]);
  }
}

/** One who can stand somewhere, as she is just now. */
export interface Able {
  readonly n: number;
  readonly at: WorldPoint;
  readonly height: number;
  /** Hers, cm, and the fastest she goes, cm/s. */
  readonly length: number;
  readonly speed: number;
  readonly major: boolean;
  /** She is hurt or out of breath. */
  readonly rests: boolean;
}

/** What one of them is to close, and where that is now. */
interface Post {
  /** Whom she stands against, by name, or null: nobody, she keeps out of it. */
  against: string | null;
  /** 0: straight in his way. 1, 2 ..: so many places round to the left of that, and below nothing to the right. */
  side: number;
  /** Round her, radians, and out from her, cm. */
  turn: number;
  out: number;
  /** He has got past her, and she walks him out again. */
  inside: boolean;
  /** cm from there to where she is to be in the end: somebody is in between, and she goes round him. */
  rest: number;
  /** Which way from her she really is, and how far round it is from one of them to the next, radians. */
  stands: number;
  step: number;
  readonly place: Vec3;
  readonly looks: Vec3;
}

/** How one who is after her is to her: which way from her, radians, and how far, cm; how fast he comes nearer (less than nothing) and goes round her, cm/s; and how urgent he is. */
interface Bearing {
  t: Threat;
  turn: number;
  far: number;
  comes: number;
  slides: number;
  urgent: number;
  /** Which way round her he goes, 1 to the left. For a moment another way changes nothing. */
  round: 1 | -1;
  /** Which way from her the one straight in his way stands. */
  faced: number;
  /** 0..1: he only leans on them, and doesn't go round her. And how long he has kept near to them, s. */
  leans: number;
  keeps: number;
}

/** What is worked out for one of them. */
type Aimed = Pick<Post, 'turn' | 'out' | 'inside' | 'rest' | 'step'>;

const one = v3(), two = v3(), off = v3(), way = v3();
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a)), sq = (a: number): number => a * a;

export class Wall {
  private readonly posts = new Map<number, Post>();
  private readonly bearings: Bearing[] = [];
  /** By name, whoever is after her. */
  private readonly known = new Map<string, Bearing>();
  private readonly ways: { readonly of: Bearing; readonly side: number }[] = [];
  /** Whose ways round are closed. */
  private main: string | null = null;
  private her: Ward | null = null;

  /** Is there anybody to be kept off? */
  get isUp(): boolean {
    return this.bearings.length > 0;
  }

  /** What this one does, in words, or ''. */
  wordsOf(n: number): string {
    const post = this.posts.get(n);
    return post === undefined ? '' : post.against === null ? 'keeps out of it' : post.side === 0 ? 'stands in his way' : 'closes a way round';
  }

  /** Once a frame: whom she is to be kept from, and how she is. */
  sees(her: Ward, threats: readonly Threat[], dt: number): void {
    const { bearings, known } = this;
    this.her = her;
    bearings.length = 0;
    if (threats.length === 0) {
      if (known.size > 0) {
        known.clear();
        this.posts.clear();
        this.main = null;
      }
      return;
    }
    // Two ways square to each other along what she stands on.
    normalize(tangent(one, Math.abs(her.up.x) < 0.9 ? EAST : SOUTH, her.up));
    cross(two, her.up, one);
    const stands = Math.max(0, 1 - Math.hypot(her.going.x, her.going.y, her.going.z) / STANDS);
    for (const t of threats) {
      let b = known.get(t.name);
      if (b === undefined) known.set(t.name, b = { t, turn: 0, far: 0, comes: 0, slides: 0, urgent: 0, round: 1, faced: NaN, leans: 0, keeps: 0 });
      b.t = t;
      // One who is walked by another phone is seen here where he was a moment ago, and there SHE is seen where she was a moment before that: while she runs he is at her heels there and seems to be 5 cm behind her here.
      // What counts is how it looks to him, for there he bites, and there they are in his way. So he is held against where she was then.
      her.past.before(2 * t.late, off);
      set(off, t.at.wx - off.x, t.height - off.y, t.at.wz - off.z);
      set(way, t.going.x - her.going.x, t.going.y - her.going.y, t.going.z - her.going.z);
      const x = dot(off, one), z = dot(off, two), far = Math.hypot(x, z), vx = dot(way, one), vz = dot(way, two);
      // Right over her he has no side. Then it is the one he had.
      if (far > 0.05) b.turn = Math.atan2(z, x);
      b.far = far;
      b.comes = vx * Math.cos(b.turn) + vz * Math.sin(b.turn);
      b.slides = vz * Math.cos(b.turn) - vx * Math.sin(b.turn);
      b.urgent = t.danger / (0.4 + far / Math.max(2, -b.comes));
      if (Math.abs(b.slides) > SLIDES) b.round = b.slides < 0 ? -1 : 1;
      set(way, t.wants.x - her.going.x, t.wants.y - her.going.y, t.wants.z - her.going.z);
      const wx = dot(way, one), wz = dot(way, two), inward = -(wx * Math.cos(b.turn) + wz * Math.sin(b.turn)), aside = Math.abs(wz * Math.cos(b.turn) - wx * Math.sin(b.turn));
      const close = far < t.reach + t.length / 2 + NEAR;
      b.leans = close ? Math.min(1, Math.max(0, (LEANS[1] - aside / Math.max(1, inward)) / (LEANS[1] - LEANS[0]))) * stands : 0;
      b.keeps = close && Math.hypot(b.slides, b.comes) < KEEPS ? b.keeps + dt : 0;
      this.faces(b);
      bearings.push(b);
    }
    if (known.size > threats.length) for (const [name, b] of known) if (!bearings.includes(b)) known.delete(name);
  }

  /** Which way whoever stands against him faces: where he is about to be. But where somebody stands on the side he has slid to, and he only leans on them or has kept near for a while, nobody moves for a little of it. */
  private faces(b: Bearing): void {
    if (Number.isNaN(b.faced)) b.faced = b.turn;
    const { t, turn, far, comes, slides, leans, keeps, faced } = b, soon = 2 * t.late + LEAD.own, near = Math.max(t.reach + t.length / 2, far + Math.min(0, comes) * soon), lead = Math.max(-LEAD.most, Math.min(LEAD.most, Math.atan2(slides * soon * LEAD.share, near)));
    const calm = RING.slack * Math.min(1, Math.max(0, keeps / PATIENCE - 1)), lean = RING.slack * leans;
    let left = 0, right = 0;
    if (calm > 0 || lean > 0) for (const p of this.posts.values()) {
      const own = p.against === t.name;
      if (p.against === null || (own && p.side === 0)) continue;
      if (own && p.side > 0) left = Math.max(left, p.step * calm);
      if (own && p.side < 0) right = Math.max(right, p.step * calm);
      // One who leans is stopped only by whoever really stands there, whomever she sees to.
      const beside = wrap(p.stands - faced);
      if (Math.abs(beside) > p.step * BESIDE) continue;
      if (beside > 0) left = Math.max(left, beside * lean);
      else right = Math.max(right, -beside * lean);
    }
    // One who leans is pushed by them, and not by his own legs: he isn't going to be anywhere else.
    const off = wrap(turn + lead * ((lead > 0 ? left : right) > 0 ? 1 - leans : 1) - faced);
    b.faced = wrap(faced + (off > left ? off - left : off < -right ? off + right : 0));
  }

  /** A few times a second: who stands against whom. */
  shares(all: readonly Able[]): void {
    const { posts, bearings, ways, her } = this;
    if (her === null || bearings.length === 0) return;
    for (const n of [...posts.keys()]) if (!all.some((a) => a.n === n)) posts.delete(n);
    const free = all.filter((a) => !a.rests), stood = new Set([...posts.values()].filter((p) => p.side === 0).map((p) => p.against)), worth = (b: Bearing): number => b.urgent * (stood.has(b.t.name) ? CHOICE.stays : 1);
    for (const { n, rests } of all) if (rests) this.post(n, null, 0);
    bearings.sort((a, b) => worth(b) - worth(a));
    // Straight in the way of each of them, or, if they are too many for that or seen too late, of the first from each side. Whoever has had nobody for himself gets somebody only when he is well away from the others.
    ways.length = 0;
    const few = bearings.length > free.length;
    for (const of of bearings) {
      if (ways.length === free.length) break;
      const same = CHOICE.same * RAD * (stood.has(of.t.name) ? 1 : HOLDS_ON);
      if (!((few || of.t.late > SOON) && ways.some((w) => Math.abs(wrap(w.of.turn - of.turn)) < same))) ways.push({ of, side: 0 });
    }
    // Whoever is left closes the ways round, and first the one he is turning to.
    const before = bearings.find((b) => b.t.name === this.main), main = before !== undefined && before.urgent * CHOICE.stays > bearings[0].urgent ? before : bearings[0];
    this.main = main.t.name;
    for (let k = 1; ways.length < free.length; k += 1) ways.push({ of: main, side: (k % 2 === 1 ? (k + 1) / 2 : -k / 2) * main.round });
    const worst = Math.max(...bearings.map((b) => b.t.danger));
    for (const { of, side } of ways) {
      const { name, danger } = of.t;
      let best = -1, least = Infinity;
      for (const [i, a] of free.entries()) {
        const was = posts.get(a.n);
        this.aims(of, side, a, spot);
        // The Major to where it is most dangerous, if one is more so than the rest.
        const major = a.major && side === 0 && danger === worst && bearings.every((b) => b === of || b.t.danger < worst) ? CHOICE.major : 0;
        const cost = soonest(a, this.at(spot.turn, spot.out, place), her.going) - major - (was?.against === name && was.side === side ? CHOICE.keeps : 0);
        if (cost >= least) continue;
        least = cost;
        best = i;
      }
      this.post(free.splice(best, 1)[0].n, name, side);
    }
  }

  private post(n: number, against: string | null, side: number): void {
    const p = this.posts.get(n);
    if (p === undefined) this.posts.set(n, { against, side, turn: 0, out: 0, inside: false, rest: 0, stands: 0, step: 0, place: v3(), looks: v3() });
    else {
      p.against = against;
      p.side = side;
    }
  }

  /** Once a frame, after that: where all of them are to be now. */
  lays(all: readonly Able[]): void {
    const { posts, known, her } = this;
    if (her === null || this.bearings.length === 0) return;
    for (const a of all) {
      const p = posts.get(a.n);
      if (p !== undefined) p.stands = this.turnOf(a);
    }
    for (const a of all) for (const b of all) if (a.n < b.n) this.switches(posts.get(a.n), posts.get(b.n));
    for (const a of all) {
      const p = posts.get(a.n), of = p === undefined || p.against === null ? undefined : known.get(p.against);
      if (p !== undefined && of !== undefined) this.aims(of, p.side, a, p);
    }
    // Two who stand against two from one side stand beside each other, and not in each other: whoever is on the left stays there.
    for (let k = 0; k < 2; k += 1) for (const a of all) for (const b of all) {
      const p = a.n < b.n ? posts.get(a.n) : undefined, o = posts.get(b.n);
      if (p === undefined || o === undefined || p.against === null || o.against === null || p.inside || o.inside) continue;
      const gap = wrap(o.turn - p.turn), room = angleOf(RING.apart * roomFor(a.length, b.length), Math.max(0.3, (p.out + o.out) / 2));
      if (Math.abs(gap) >= room) continue;
      const middle = p.turn + gap / 2, left = (Math.abs(gap) > room * 0.5 ? gap : wrap(o.stands - p.stands)) < 0 ? -1 : 1;
      p.turn = middle - (left * room) / 2;
      o.turn = middle + (left * room) / 2;
    }
    for (const a of all) {
      const p = posts.get(a.n);
      if (p === undefined) continue;
      if (p.against === null) this.keepsOut(a, p);
      this.roundHer(a, p);
      const t = p.against === null ? null : known.get(p.against)?.t ?? null;
      this.at(p.turn, p.out, p.place);
      if (t === null) set(p.looks, her.at.wx - p.place.x, her.height - p.place.y, her.at.wz - p.place.z);
      else set(p.looks, t.at.wx - p.place.x, t.height - p.place.y, t.at.wz - p.place.z);
    }
  }

  /** Two who stand against two change with each other when that is the shorter way for both. */
  private switches(p: Post | undefined, o: Post | undefined): void {
    if (p === undefined || o === undefined || p.against === null || o.against === null || p.against === o.against || p.side !== 0 || o.side !== 0) return;
    const his = this.known.get(p.against), other = this.known.get(o.against);
    if (his === undefined || other === undefined) return;
    const now = sq(wrap(his.turn - p.stands)) + sq(wrap(other.turn - o.stands)), then = sq(wrap(other.turn - p.stands)) + sq(wrap(his.turn - o.stands));
    if (then + CHOICE.switches > now) return;
    p.against = other.t.name;
    o.against = his.t.name;
  }

  /** Where this one is to be now, x = wx, y = height, z = wz, and which way she looks there. Null: nobody has told her yet. */
  postOf(n: number): { readonly place: Vec3; readonly rest: number; readonly looks: Vec3 } | null {
    return this.posts.get(n) ?? null;
  }

  /** The place in his way, or so many round to the side of it, for this one: `turn` and `out` of it. */
  private aims({ t, turn, far, comes, faced }: Bearing, side: number, a: Able, into: Aimed): void {
    const her = this.her as Ward, room = roomFor(a.length, t.length);
    // Just so far from her that he doesn't reach her over whoever stands there.
    const ring = Math.max(roomFor(a.length, her.length), (her.length + t.length) * 0.5 + t.reach - room + RING.spare);
    // How near he will be by the time they are there.
    const near = Math.max(ring + room, far + Math.min(0, comes) * (2 * t.late + LEAD.own));
    into.out = Math.max(ring, Math.min(RING.most, (near - room) * RING.share));
    into.step = angleOf(RING.apart * room, into.out);
    into.inside = side === 0 && far < ring + room * WELL_IN;
    into.rest = 0;
    if (into.inside) {
      // He is through. Where she is from him: `in` her ward's side of him, and `by` the side.
      this.flat(a, spot2);
      const c = Math.cos(turn), s = Math.sin(turn), x = spot2.x - far * c, z = spot2.z - far * s, inward = -(x * c + z * s), by = z * c - x * s, round = Math.abs(Math.atan2(by, inward));
      into.turn = turn;
      into.out = ring;
      if (round < WALKS_OUT) return;
      // She isn't between the two yet, and straight on she would only push him to her. So round him, close by, a good step at a time.
      const next = Math.max(0, round - A_STEP) * (by < 0 ? -1 : 1), i = far - Math.cos(next) * room, b = Math.sin(next) * room;
      into.turn = turn + Math.atan2(b, i);
      into.out = Math.hypot(b, i);
      into.rest = Math.hypot(i - ring, b);
      return;
    }
    into.turn = faced + side * into.step;
  }

  /** Is she whom they go with in the way there? Then past her first, close by. */
  private roundHer(a: Able, p: Post): void {
    const { length, going } = this.her as Ward, past = PAST_HER * roomFor(a.length, length);
    this.flat(a, spot2);
    const { x, z } = spot2, tx = Math.cos(p.turn) * p.out, tz = Math.sin(p.turn) * p.out, dx = tx - x, dz = tz - z, long = dx * dx + dz * dz, t = long > 0 ? -(x * dx + z * dz) / long : 0;
    if (t <= 0 || t >= 1) return;
    let nx = x + dx * t, nz = z + dz * t;
    const near = Math.hypot(nx, nz);
    if (near >= past) return;
    // Right through her: either side of the way there will do, and it is the one that isn't before her.
    if (near < past * 0.5) set(way, -dz, 0, dx);
    else set(way, nx, 0, nz);
    normalize(way);
    nx = way.x;
    nz = way.z;
    if (near < past * 0.5 && nx * dot(going, one) + nz * dot(going, two) > 0) {
      nx = -nx;
      nz = -nz;
    }
    p.turn = Math.atan2(nz, nx);
    p.out = past;
    p.rest += Math.hypot(tx - nx * past, tz - nz * past);
  }

  /** On the far side of her from all of them. */
  private keepsOut({ n }: Able, p: Post): void {
    let x = 0, z = 0;
    for (const { turn, far, t } of this.bearings) {
      x += (Math.cos(turn) * t.danger) / (1 + far);
      z += (Math.sin(turn) * t.danger) / (1 + far);
    }
    p.turn = Math.atan2(-z, -x) + ((n % 3) - 1) * 0.35;
    p.out = BACK;
    p.rest = 0;
  }

  /** Where she is from her along what they stand on, cm: x along the first of the two ways, z along the second. */
  private flat({ at, height }: Able, into: { x: number; z: number }): void {
    const her = this.her as Ward, x = at.wx - her.at.wx, y = height - her.height, z = at.wz - her.at.wz;
    into.x = x * one.x + y * one.y + z * one.z;
    into.z = x * two.x + y * two.y + z * two.z;
  }

  private turnOf(a: Able): number {
    this.flat(a, spot2);
    return Math.atan2(spot2.z, spot2.x);
  }

  private at(turn: number, out: number, into: Vec3): Vec3 {
    const { at, height } = this.her as Ward, c = Math.cos(turn) * out, s = Math.sin(turn) * out;
    return set(into, at.wx + one.x * c + two.x * s, height + one.y * c + two.y * s, at.wz + one.z * c + two.z * s);
  }
}

const EAST: Vec3 = Object.freeze(v3(1, 0, 0)), SOUTH: Vec3 = Object.freeze(v3(0, 0, 1)), spot: Aimed = { turn: 0, out: 0, inside: false, rest: 0, step: 0 }, spot2 = { x: 0, z: 0 }, place = v3();

/** How far round two are from each other who stand so far apart, so far out. */
const angleOf = (apart: number, out: number): number => 2 * Math.asin(Math.min(0.9, apart / (2 * Math.max(1e-3, out))));

/** s until she can be at a place that goes along with somebody, or a long time: she is behind it and no faster. */
function soonest({ at, height, speed }: Able, to: Vec3, { x: gx, y: gy, z: gz }: Vec3): number {
  const x = to.x - at.wx, y = to.y - height, z = to.z - at.wz, a = speed * speed - gx * gx - gy * gy - gz * gz, b = x * gx + y * gy + z * gz, c = x * x + y * y + z * z;
  if (a > 1) return Math.min(NEVER, (b + Math.sqrt(b * b + a * c)) / a);
  return b >= 0 ? NEVER : Math.min(NEVER, c / (-2 * b));
}
