/**
 * WILD ANIMALS IN A ROOM, FROM THE PHONE'S SIDE of the wire: where those are that this phone thinks for, and where those are to be drawn that another phone does (`beasts.ts` says how, `wild/Herd.ts` who).
 *
 * WHO THINKS FOR ONE isn't agreed on beforehand. Each phone thinks for every animal near its ant that nobody else is known to walk, and says so. If somebody was quicker the host says where that one has it, and from then on it is led from there
 * (`of`). As soon as nobody walks it any more this phone goes on with it from where it was, and says so again.
 *
 * HOW OFTEN: one that is at something, or that runs, ten times a second, one that goes about four times, and one that stands there once. With no other player anywhere near all of them once a second, for only the host has to know. Of one
 * nobody else has near, only a third as often: from there it looks the same. In between each phone draws them on their way from one place to the next (`Track`). Flies and aphids nobody else is near to aren't told of at all.
 * What is said once a second is said of all of them at once, by one clock: a dozen that stand about are one message then and not twelve, and every message counts with a server that is free.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Act } from '../hunters/contract';
import type { OwnSeen } from '../tame/contract';
import { RIDE, type Rides } from '../control/ride';
import type { Stands } from '../control/Stands';
import { v3, type Vec3 } from '../vec';
import { BEASTS, BEASTS_AT_ONCE, writeBeasts, type InTheirJaws, type Walked } from './beasts';
import type { MateLineOptions } from './MateLine';
import { Track } from './Others';
import { newWirePose, packTurn, SPEED_STEPS, STEPS_PER_CM } from './pose';

/** ms between two words of one, by what it is at. */
const BUSY_MS = 95, GOES_MS = 240, STANDS_MS = 1_000;
/** cm: to somebody farther off than this from one it is told of so many times less often. And ms: a small one that sits there. */
const CLOSE = 350, FAR_LESS = 3, SITS_MS = 1_800;
/** ms without a word until it is taken for free. The host frees it sooner, if it is still there. */
const SILENT = 4_500;
/** So many are remembered; then those that are free are forgotten. */
const MOST = 150;
/** ms: so long it takes the host at the most to say whose it is. */
const CLAIMED = 1_500;
/** cm: another player nearer than this could see one of those round my ant. */
const COMPANY = 2_200;
/** What it goes about at. At anything else it is busy. */
const CALM: ReadonlySet<Act> = new Set<Act>(['stands', 'walks', 'watches', 'hangs', 'sits', 'lies', 'sleeps']), STILL: ReadonlySet<Act> = new Set<Act>(['stands', 'hangs', 'sits', 'lies', 'sleeps']);

/** One of them as this phone has it. */
export interface Mine {
  readonly name: string;
  readonly at: WorldPoint;
  readonly height: number;
  readonly up: Vec3;
  readonly forward: Vec3;
  readonly speed: number;
  readonly act: Act;
  readonly since: number;
  readonly weary: number;
  readonly after: string | null;
  readonly holds: boolean;
  readonly inWeb: boolean;
  readonly under?: boolean;
  readonly limp?: boolean;
  readonly wants?: boolean;
  readonly spins?: boolean;
  readonly carries?: InTheirJaws;
  /** Where the thread begins it hangs on, x = wx, y = height, z = wz. */
  readonly line?: Vec3;
  /** A fly or an aphid. */
  readonly isSmall?: boolean;
}

/** One that another phone walks, as it is to be shown now. The same object every time. */
export type Led = { -readonly [K in keyof Required<Omit<Mine, 'carries' | 'line' | 'isSmall'>>]: Required<Mine>[K] } & { carries: InTheirJaws | null; line: Vec3 | null };

/** Somebody was thrown by an animal another phone walks: me, or one of those my phone walks. */
export interface Flung {
  readonly who: string;
  readonly by: string;
  /** cm/s */
  readonly way: Vec3;
}

/** Somebody else has bitten one that this phone walks. */
export interface Bit {
  readonly on: string;
  readonly by: string;
  readonly place: number;
  readonly points: number;
}

/** What was said of it, until it is time for that. */
interface Said {
  readonly t: number;
  readonly w: Walked;
}

interface One {
  readonly track: Track;
  readonly said: Said[];
  readonly led: Led;
  now: Walked;
  /** Host time from which `now` counts. */
  from: number;
  heardAt: number;
  free: boolean;
}

const round = Math.round, pose = newWirePose();
const toWire = (m: Mine, free = false): Walked => ({
  name: m.name, x: round(m.at.wx * STEPS_PER_CM), z: round(m.at.wz * STEPS_PER_CM), height: round(m.height * STEPS_PER_CM), turn: packTurn(m.up, m.forward), speed: round(Math.min(1000, m.speed) * SPEED_STEPS), act: m.act, since: m.since, weary: m.weary,
  after: m.after, holds: m.holds, inWeb: m.inWeb, free, under: m.under === true, limp: m.limp === true, wants: m.wants === true,
  ...(m.spins === true ? { spins: true } : {}), ...(m.carries === undefined ? {} : { carries: m.carries }), ...(m.line === undefined ? {} : { line: [round(m.line.x * STEPS_PER_CM), round(m.line.y * STEPS_PER_CM), round(m.line.z * STEPS_PER_CM)] as const }),
});

/** Is it time to speak of it again? */
const isDue = (at: number, gap: number, now: number): boolean => (gap >= STANDS_MS ? Math.floor(now / gap) !== Math.floor(at / gap) : now - at >= gap - 5);

export class BeastLine {
  private readonly all = new Map<string, One>();
  /** Those this phone has spoken of: when it did last, and what it was. */
  private readonly told = new Map<string, { at: number; act: Act; w: Walked }>();
  private readonly holds = new Map<string, string>();
  /** Those she fights, and until when nobody else's word on them counts, ms. */
  private readonly claimed = new Map<string, number>();
  private flungs: Flung[] = [];
  private bits: Bit[] = [];
  private toldAt = -Infinity;

  /** `hostNow`: the host's clock, ms. `isNear`: is another player so near to my ant, or to that place, cm? */
  constructor(private readonly options: MateLineOptions, private readonly hostNow: () => number, private readonly isNear: (within: number, from?: WorldPoint) => boolean, private readonly walks: (id: string) => boolean = () => false) {}

  /** In a world of one's own there is nobody else to walk them, and nothing of this is said. The host says which it is. */
  isShared = false;

  // ---- Those this phone walks ------------------------------------------------------------------------

  /** All of them, once a frame. */
  tell(mine: () => Iterable<Mine>): void {
    const { options, told } = this, now = options.now();
    if (!this.isShared || now - this.toldAt < BUSY_MS) return;
    this.toldAt = now;
    const company = this.isNear(COMPANY), news: Walked[] = [], here = new Set<string>();
    for (const m of mine()) {
      if (this.of(m.name) !== null) continue;
      here.add(m.name);
      if (m.isSmall === true && !company) {
        here.delete(m.name);
        continue;
      }
      const was = told.get(m.name), often = m.wants === true && (company || was?.w.wants !== true) ? BUSY_MS : !company && (m.after === null || STILL.has(m.act)) ? STANDS_MS : !CALM.has(m.act) || m.speed > 12 || m.after !== null ? BUSY_MS : m.speed > 0.05 ? GOES_MS : m.isSmall === true ? SITS_MS : STANDS_MS;
      const gap = !company || m.wants === true || often >= STANDS_MS || this.isNear(CLOSE, m.at) ? often : Math.min(STANDS_MS, often * FAR_LESS);
      if (was !== undefined && was.act === m.act && was.w.wants === (m.wants === true) && (was.w.spins === true) === (m.spins === true) && was.w.carries?.name === m.carries?.name && !isDue(was.at, gap, now) && !(was.w.speed > 0 && m.speed === 0 && company)) continue;
      const w = toWire(m);
      told.set(m.name, { at: now, act: m.act, w });
      news.push(w);
    }
    for (const [name, { w }] of told) if (!here.has(name)) {
      told.delete(name);
      // Somebody else has it, or it is too far off by now.
      if (this.of(name) === null) news.push({ ...w, free: true });
    }
    for (let i = 0; i < news.length; i += BEASTS_AT_ONCE) options.send(writeBeasts(BEASTS, now, news.slice(i, i + BEASTS_AT_ONCE)));
  }

  /** Is this one mine to think for, as far as anybody knows? */
  isMine(name: string): boolean {
    return this.of(name) === null;
  }

  // ---- Those another phone walks -----------------------------------------------------------------------

  seen(stamp: number, all: readonly Walked[]): void {
    const hostNow = this.hostNow(), heardAt = this.options.now();
    for (const w of all) {
      let one = this.all.get(w.name);
      if (w.free) {
        if (one !== undefined) one.free = true;
        this.told.delete(w.name);
        continue;
      }
      if (one === undefined || one.free) {
        this.all.set(w.name, one = { track: new Track(w.name), said: [], now: w, from: -Infinity, heardAt, free: false, led: { name: w.name, at: world(0, 0), height: 0, up: { x: 0, y: 1, z: 0 }, forward: { x: 0, y: 0, z: 1 }, speed: 0, act: w.act, since: 0, weary: 0, after: null, holds: false, inWeb: false, under: false, limp: false, wants: false, spins: false, carries: null, line: null } });
        one.from = stamp;
      } else one.said.push({ t: stamp, w });
      if (w.wants) this.claimed.delete(w.name);
      this.told.delete(w.name);
      one.heardAt = heardAt;
      Object.assign(pose, { x: w.x, z: w.z, height: w.height, turn: w.turn, speed: w.speed });
      one.track.hear(stamp, pose, hostNow);
      if (one.said.length > 30) one.said.shift();
    }
    if (this.all.size > MOST) for (const [name, { free }] of this.all) if (free) this.all.delete(name);
  }

  /** One that another phone walks, as it is now, or null: none does. */
  readonly of = (name: string): Led | null => {
    const one = this.all.get(name);
    if (one === undefined || one.free || (this.claimed.get(name) ?? -Infinity) > this.options.now()) return null;
    if (this.options.now() - one.heardAt > SILENT) {
      one.free = true;
      return null;
    }
    const hostNow = this.hostNow(), shown = one.track.draw(hostNow), { led, said } = one, then = hostNow - one.track.late;
    if (shown === null) return null;
    // What it is at changes when it is seen to be there, and not before.
    while (said.length > 0 && said[0].t <= then) {
      const { t, w } = said.shift() as Said;
      one.from = t;
      one.now = w;
    }
    const { now } = one, { pose: p } = shown;
    led.at = p.at;
    led.height = p.height;
    led.up = p.up;
    led.forward = p.forward;
    led.speed = p.speed;
    led.act = now.act;
    led.since = Math.max(0, now.since + (then - one.from) / 1000);
    led.weary = now.weary;
    led.after = now.after;
    led.holds = now.holds;
    led.inWeb = now.inWeb;
    led.under = now.under;
    led.limp = now.limp;
    led.wants = now.wants;
    led.spins = now.spins === true;
    led.carries = now.carries ?? null;
    led.line = now.line === undefined ? null : v3(now.line[0] / STEPS_PER_CM, now.line[1] / STEPS_PER_CM, now.line[2] / STEPS_PER_CM);
    return led;
  };

  /** She has begun to fight this one: from now on it goes by that, whoever thought for it until then. If somebody else was quicker the host says so. */
  claims(name: string): void {
    // What was heard last counts, though it isn't seen to be so yet: or two who want it would take it from one another without end.
    const one = this.all.get(name), heard = one === undefined || one.free ? undefined : one.said.at(-1)?.w ?? one.now;
    if (heard?.wants !== true) this.claimed.set(name, this.options.now() + CLAIMED);
  }

  /** The names of all of them. */
  names(): Iterable<string> {
    return this.all.keys();
  }

  // ---- What goes on between somebody and one of them ----------------------------------------------------

  /** Whose jaws are in which animal, of all those near. Null: hers aren't in any. */
  hangs(who: string, on: string | null): void {
    if (on === null) this.holds.delete(who);
    else this.holds.set(who, on);
  }

  readonly holdOf = (who: string): string | null => this.holds.get(who) ?? null;

  // ---- Who is on one, or goes about as one (`control/`) ---------------------------------------------------

  private readonly riders = new Map<string, Rides>();

  rides(who: string, now: Rides | null): void {
    if (now === null) this.riders.delete(who);
    else this.riders.set(who, now);
  }

  /** What somebody goes about on, or as: me too. The same object as long as that lasts. Null: she goes on her own feet. */
  readonly rideOf = (who: string): Rides | null => this.riders.get(who) ?? null;

  // ---- Who stands on one by herself (`control/Stands.ts`) ---------------------------------------------------

  private readonly standers = new Map<string, { readonly now: Stands; readonly at: number }>();

  stands(who: string, now: Stands | null, worldMs: number): void {
    if (now === null) this.standers.delete(who);
    else this.standers.set(who, { now, at: worldMs });
  }

  /** Where on an animal she stands, or null: on none, or nothing has been heard of it for a while. */
  standsOf(who: string, worldMs: number): Stands | null {
    const it = this.standers.get(who);
    return it === undefined || worldMs - it.at > RIDE.stands.forgets * 1000 ? null : it.now;
  }

  /** Who is on this one, or goes about as it, by her id, or null: nobody. */
  riderOf(animal: string): string | null {
    for (const [who, { on }] of this.riders) if (on === animal) return who;
    return null;
  }

  // ---- Those that are somebody else's own ----------------------------------------------------------------

  private readonly own = new Map<string, OwnSeen>();
  private readonly waits = new Map<string, OwnSeen>();
  private tamed: string[] = [];

  owned(all: readonly OwnSeen[]): void {
    for (const one of all) {
      if (!this.own.has(one.id) && one.seat !== undefined) this.tamed.push(one.seat);
      this.own.set(one.id, one);
      if (one.waits === undefined) this.waits.delete(one.id);
      else this.waits.set(one.id, one);
    }
  }

  /** Those of others that wait somewhere, far from their players (`own/Waiting.ts`). */
  *waiting(): Generator<OwnSeen> {
    for (const one of this.waits.values()) if (!this.walks(one.id)) yield one;
  }

  /** Where somebody else's is, whoever walks it, or null: nobody has said. */
  placeOf(id: string): { readonly at: WorldPoint; readonly height: number } | null {
    const led = this.of(id), at = led === null ? this.waits.get(id)?.waits : undefined;
    return led ?? (at === undefined ? null : { at: world(at[0], at[2]), height: at[1] });
  }

  /** What there is to know of one that another phone walks, or null: nobody has said, or this phone walks it, whoever it belongs to. */
  readonly ownOf = (id: string): OwnSeen | null => (this.walks(id) ? null : this.own.get(id) ?? null);

  /** The seats of those that have become somebody's since it was asked last: nobody sits there any more, and nobody has died. */
  takeTamed(): readonly string[] {
    const { tamed } = this;
    if (tamed.length > 0) this.tamed = [];
    return tamed;
  }

  flung(one: Flung): void {
    this.flungs.push(one);
  }

  bit(one: Bit): void {
    this.bits.push(one);
  }

  /** What there is of that since it was asked last. */
  takeFlungs(): readonly Flung[] {
    const { flungs } = this;
    if (flungs.length > 0) this.flungs = [];
    return flungs;
  }

  takeBits(): readonly Bit[] {
    const { bits } = this;
    if (bits.length > 0) this.bits = [];
    return bits;
  }

  /** Let in, for the first time or again: the host is about to say all of it. */
  welcomed(isShared: boolean): void {
    this.isShared = isShared;
    this.all.clear();
    this.told.clear();
    this.holds.clear();
    this.riders.clear();
    this.standers.clear();
    this.claimed.clear();
    this.own.clear();
    this.waits.clear();
    this.flungs = [];
    this.bits = [];
    this.toldAt = -Infinity;
  }
}
