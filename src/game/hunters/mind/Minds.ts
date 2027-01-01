/**
 * ALL OF THEM THERE ARE NEAR HER, thinking. Who lives where is asked of whoever knows (`MindsOptions.seats`, for instance `seatsBy` in `lairs.ts`). Each of them near enough gets a mind of its own, and keeps it for as long as it is near.
 *
 *   NEAR HER     within a metre or so: every frame, over whatever lies there
 *   FARTHER OFF  over the bare ground. The pebbles and stems there have not been laid out yet, which takes long, and nobody can see from there what it goes through. In turns, a few times a second, but for one that is after somebody, and one
 *                that is seen well enough (`MindsOptions.isWatched`): that would go by jerks
 *   FAR AWAY     it is let go of. For some minutes it is still known where it was, and when she comes back by then it goes on from there. Who it is and how hurt it is `wild/` remembers
 *   TOO MANY     as soon as more live round her than there is room for among all wild animals (`MindsOptions.room`), the farthest are forgotten as well, though never one that is after somebody
 *
 * THEY ARE THERE FOR EACH OTHER AS WELL. Whoever says who is about (`MindsFrame.all`) needn't speak of them: each of them notices the others as it notices everybody, and a blow that lands on one of them is felt here at once (`Wounds.struck`).
 * They live as far round her as any wild animal stirs, and what they do to each other out there they do whether anybody looks or not.
 *
 * THOSE THAT BELONG TO SOMEBODY (`companions/`) are among them, and fight and are hurt like the others. But whoever walks them says who of them is here and where each begins (`MindsOptions.own`): no distance and no crowd sends one away, and one that
 * has no health left lies there for as long as it is said to be here.
 *
 * One list says where all of them are (`moved`, for `HunterBodies.update`), one whom somebody has to be kept from (`threats`), and three what they have done in this frame, for the host: `blows`, who of them has been brought down by another
 * (`fallen`) and which small animal has been caught (`taken`). They are the same lists every time.
 *
 * WHOEVER BITES ONE asks for its wounds by name (`prey`), and says there where and how hard. `prey` and `leave` are two of the four things a fight wants of `Fighters` (`fight/contract.ts`). The other two, all their places and how a dead one
 * lies, the bodies know (`Hunters`).
 *
 * Pure. The server runs this file.
 */
import { world, type WorldPoint } from '../../../engine/world/coords';
import type { IsLaidOut, SurfaceWorld } from '../../ground/surface';
import { toNearer } from '../../control/both';
import { isOwnName } from '../../tame/contract';
import { v3, type Vec3 } from '../../vec';
import { habitsFor, KNOWN } from '../../wildlife/habits';
import { HUNTER_KEYS } from '../acts';
import type { HunterKey, Moved } from '../contract';
import type { Around, Bar, Blow, HunterSeat, Led, Lodge, SeatNow, Somebody, Threat, Wounded } from './contract';
import { mindOf } from './make';
import { WebMind } from './WebMind';
import type { Mind } from './Mind';
import { pointsOf } from './numbers';
import { TORPOR } from '../../knock/numbers';
import { Wounds } from './Wounds';

export interface MindsOptions {
  /** Those who live within so many cm of there and are about, and whoever lives in a web that is awake (`lodge`). It is asked now and then, not in every frame. */
  readonly seats: (at: WorldPoint, within: number) => readonly HunterSeat[];
  /** The ground with everything that lies and grows on it, and its water, but without animals. */
  readonly ground: SurfaceWorld;
  /** Is this one seen so well that it has to go on in every frame, wherever it is? By its name. Left out: none is. */
  readonly isWatched?: (name: string) => boolean;
  /** It is tamed and waits for somebody to claim it (`knock/claim.ts`). Left out: none ever does. */
  readonly waits?: (name: string) => boolean;
  /** Is everything there that lies near a place? Left out: it always is. */
  readonly isLaidOut?: IsLaidOut;
  /** Those that belong to somebody and are here just now (`HunterSeat.serves`). Asked in every frame: whoever is in it for the first time gets a mind of its own, by its very seat, and whoever isn't in it any more is gone. Left out: nobody does. */
  readonly own?: () => readonly HunterSeat[];
  /** The web one of them lives in, by its name, if its kind lives in one (`hunts` in `data/habits.json`). It is there as long as that is, and gone when that goes to sleep. Null: there is none just now. Left out: nobody has one. */
  readonly lodge?: (name: string) => Lodge | null;
  /** Those that another phone thinks for (`net/BeastLine.ts`): one of them as that has it now, or null; and all of them that are near, as seats, for one of them may come from somewhere else. Left out: this phone thinks for all there are. */
  readonly led?: { /** It is a room at all, and the host counts what is bitten off them. */ readonly isOn: () => boolean; readonly of: (name: string) => Led | null; readonly seats: () => readonly HunterSeat[] };
  /** How many of a kind may think at once, when the nearest of them are so far off, cm, nearest first (`wildlife/budget.ts`). Asked whenever it is asked who lives there. Left out: all of them. */
  readonly room?: (species: HunterKey, far: readonly number[]) => number;
}

export interface MindsFrame {
  /** Where she is, round whom they are, and how high, cm. Left out: on the ground. */
  readonly at: WorldPoint;
  readonly height?: number;
  /** Somewhere else they are to be as well: where her own ant is, while the player goes about as an animal. Left out: nowhere. */
  readonly also?: { readonly at: WorldPoint; readonly height: number };
  /** Everybody they may notice, she among them, and small animals. All that are alive. Of each other they know. */
  readonly all: readonly Somebody[];
  /** Those who bar their way (`Around.bars`). Left out: nobody does. */
  readonly bars?: readonly Bar[];
  /** Where there is something for them that is no animal (`Around.finds`). Left out: nowhere. */
  readonly finds?: Around['finds'];
  /** 0 the darkest night .. 1 broad day. */
  readonly light: number;
  /** So many times as likely they begin with somebody (`Around.temper`). Left out: 1. */
  readonly temper?: number;
  readonly dt: number;
  /** What one of them has left of its health, 0..1, by its name: the host's word. 0: it is dead. */
  readonly left: (name: string) => number;
  /** How deep one of them sleeps, by its name (`Drowsy.depth` in `knock/`): 0 wide awake, 1 drowsy, 2 asleep. Left out: all are awake. */
  readonly depth?: (name: string) => 0 | 1 | 2;
  /** It is tired from a sting (`knock/stings.ts`) and does everything as slowly as a drowsy one. Left out: none is. */
  readonly tired?: (name: string) => boolean;
}

/** cm: so far off they are made, as far as any wild animal stirs (`reachM` in `data/insects.json`), and from so far off they are let go of. */
const LIVES = 600, FORGOTTEN = 720;
/** Of so many at the most it is known where they were (`KNOWN`). */
const MOST = 80;
/** cm she has gone, and s that have passed, until it is asked anew who lives there. */
const GOES = 80, ASKS = 4;
/** cm: so near her it goes by everything there is, and so much farther off not any more, or one on the border would change all the time. That near the game has laid it all out round her (`PlantSolids.prepare`). */
const NEAR = 50, SLACK = 15;
/** cm: so far round its middle it goes about with its feet. */
const SPREADS = 5;
/** One that is farther off thinks in every so many frames. */
const TURNS = 8;
/** So many new ones get up in one frame, the nearest first: when a whole crowd is there at once, not all of them do so in the same. */
const COMES = 3;
/** One that thinks already counts as so much nearer than it is, or two that are equally far off would take turns. */
const KEEPS = 0.85;

const NOBODY: readonly HunterSeat[] = Object.freeze([]);

interface One {
  mind: Mind;
  readonly wounds: Wounds;
  /** As the others see it. */
  readonly self: { -readonly [K in keyof Somebody]: Somebody[K] };
  isNear: boolean;
  /** Another phone thought for it a moment ago. Null: this one does. */
  led: Led | null;
  /** Nobody knows yet how high the ground is where it stands. */
  isNew: boolean;
  /** Seconds it hasn't been moved for yet, and which frame is its turn. */
  waits: number;
  readonly turn: number;
}

export class Minds {
  readonly moved: Moved[] = [];
  readonly threats: Threat[] = [];
  readonly blows: Blow[] = [];
  /** Who has been brought down by which other animal in this frame, by name, and who was so small that it was caught and that was all. */
  readonly fallen: { readonly name: string; readonly by: string }[] = [];
  readonly taken: { readonly name: string; readonly by: string }[] = [];
  private readonly all = new Map<string, One>();
  /** Everybody there is, they themselves as well. */
  private readonly folk: Somebody[] = [];
  /** Where those were that have been let go of, how hungry they were, and when that was, s. */
  private readonly left = new Map<string, SeatNow & { readonly at: WorldPoint; readonly hunger: number; readonly when: number }>();
  private seconds = 0;
  private readonly around: { -readonly [K in keyof Around]: Around[K] };
  private frame = 0;
  private asked: WorldPoint | null = null;
  private askedToo: WorldPoint | null = null;
  /** The other place of this frame, or undefined. */
  private also: MindsFrame['also'];
  private since = Infinity;
  private made = 0;
  /** A piece of the ground has been laid out in this frame, for one of them. */
  private laid = false;

  constructor(private readonly options: MindsOptions) {
    this.around = { all: this.folk, light: 1, ground: options.ground, temper: undefined, finds: undefined, bars: undefined };
  }

  /** The threads of their own that some of them hang on just now, from where to where: x = wx, y = height, z = wz (`webs/WebsView.ts`). */
  *lines(): Generator<{ readonly web: string; readonly from: Vec3; readonly to: Vec3 }> {
    for (const [web, { mind, led }] of this.all) {
      const from = led !== null ? mind.hangsFrom : mind instanceof WebMind ? mind.line : null, { at, height } = mind.moved;
      if (from !== null) yield { web, from, to: v3(at.wx, height, at.wz) };
    }
  }

  /** Once a frame. */
  update({ at, height, also, all, bars, finds, light, temper, dt, left, depth, tired }: MindsFrame): void {
    const { moved, threats, blows, fallen, taken, folk, around } = this;
    this.frame += 1;
    this.since += dt;
    this.seconds += dt;
    this.also = also;
    if (this.asked === null || this.since > ASKS || Math.hypot(this.asked.wx - at.wx, this.asked.wz - at.wz) > GOES || (also !== undefined && (this.askedToo === null || toNearer(also.at, this.askedToo) > GOES))) this.asks(at, left);
    this.owns(left);
    this.joins(at, left);
    folk.length = 0;
    for (const who of all) folk.push(who);
    const isWaiting = (name: string): boolean => this.options.waits?.(name) === true;
    // Those who haven't got up yet nobody can notice, and those who wait to be claimed nobody goes for.
    for (const { mind, self, isNew } of this.all.values()) if (!isNew && !mind.isDead && !(isWaiting(mind.seat.name))) folk.push(self);
    around.bars = bars;
    around.light = light;
    around.temper = temper;
    around.finds = finds;
    moved.length = threats.length = blows.length = fallen.length = taken.length = 0;
    this.laid = false;
    let come = COMES;
    for (const [name, one] of this.all) {
      // One that belongs to another player is here as long as her phone says where.
      if (isOwnName(name) && one.mind.seat.serves === undefined && this.options.led !== undefined && (this.options.led.of(name) === null || (one.mind.isDead && left(name) > 0))) {
        this.all.delete(name);
        continue;
      }
      const led = one.mind.isDead ? null : this.options.led?.of(name) ?? null;
      if (led !== null) {
        this.isLed(name, one, led, at, height, dt, left(name));
        continue;
      }
      if (one.led !== null) this.takesOver(one, left(name));
      const { mind, wounds } = one, { at: there } = mind.moved, far = this.farOff(there, at);
      if ((far > FORGOTTEN && mind.seat.serves === undefined) || this.hasLostItsWeb(mind)) {
        this.letsGo(name, mind);
        continue;
      }
      if (one.isNew && come === 0) continue;
      // Nobody is near her while she flies over them: nothing is laid out there. And whoever comes near goes by everything as soon as that is ready for it.
      const floor = one.isNew ? around.ground.groundAt(there) : mind.moved.height, isNear = this.isBy(there, floor, at, height, NEAR + (one.isNear ? SLACK : 0));
      one.isNear = isNear && (one.isNear || this.isLaidOut(there, floor));
      if (one.isNew) {
        if (isNear && !one.isNear) continue;
        come -= 1;
      }
      one.waits += dt;
      mind.minds(one.isNear);
      if (!one.isNear && !one.isNew && mind.isCalm && !mind.isAsleep && (this.frame + one.turn) % TURNS !== 0 && this.options.isWatched?.(name) !== true) {
        moved.push(mind.moved);
        continue;
      }
      one.isNew = false;
      wounds.step(one.waits, left(name));
      const deep = depth?.(name) ?? 0;
      mind.unclaimed = this.options.waits?.(name) === true;
      if (deep === 2 || mind.unclaimed) mind.knocked();
      else mind.rouses();
      mind.slowed = deep === 1 || tired?.(name) === true ? TORPOR.drowsy.slower : 1;
      mind.step(one.waits, wounds.left, around);
      one.waits = 0;
      this.shows(one);
      moved.push(mind.moved);
      if (mind.threat !== null) threats.push(mind.threat);
      for (const blow of mind.blows) blows.push(blow);
      for (const caught of mind.taken) taken.push({ name: caught, by: name });
    }
    for (const { by, on, attack } of blows) {
      const one = this.all.get(on), other = this.all.get(by);
      if (one === undefined || other === undefined || one.mind.isDead) continue;
      const { species, stats: { bite } } = other.mind.seat;
      one.wounds.struck(pointsOf(species, attack, bite), by);
      if (one.mind.isDead) fallen.push({ name: on, by });
    }
  }

  /** A sting has taken so much of its breath, 0..1, once (`knock/stings.ts`). */
  tires(name: string, share: number): void {
    const mind = this.all.get(name)?.mind;
    if (mind !== undefined) mind.breath = Math.max(0, mind.breath - share);
  }

  /** One that another phone thinks for: it is where that has it. How hurt it is, and that it is dead, the host says to everybody. */
  private isLed(name: string, one: One, led: Led, at: WorldPoint, height: number | undefined, dt: number, left: number): void {
    const { mind, wounds } = one, far = this.farOff(led.at, at);
    if (far > FORGOTTEN) {
      this.letsGo(name, mind);
      return;
    }
    const isNear = this.isBy(led.at, led.height, at, height, NEAR + (one.isNear ? SLACK : 0));
    one.isNear = isNear && (one.isNear || this.isLaidOut(led.at, led.height));
    one.led = led;
    one.isNew = false;
    one.waits = 0;
    mind.isLed(led, wounds.left, this.around);
    wounds.step(dt, left);
    this.shows(one);
    this.moved.push(mind.moved);
    if (mind.threat !== null) this.threats.push(mind.threat);
  }

  /** From here on this phone thinks for it. It goes on from where it is, with a mind of its own, and eats on what it has in its jaws: what else the other one had in mind nobody knows. */
  private takesOver(one: One, left: number): void {
    const { mind: was, wounds } = one;
    one.led = null;
    if (was.isDead) return;
    const { seat, moved: { at, height, forward }, hunger } = was, mind = mindOf({ ...seat, now: { at, height, hunger, heading: Math.atan2(forward.x, forward.z), ...(was.carries === null ? {} : { doing: 'eats' as const, on: was.carries.name }) } });
    one.mind = mind;
    wounds.goesOnWith(mind);
    if (left <= 0) wounds.step(0, left);
  }

  /** Those that another phone thinks for and nobody here knows of yet: they have come from somewhere else, or were awake there sooner. */
  private joins(at: WorldPoint, left: MindsFrame['left']): void {
    for (const seat of this.options.led?.seats() ?? NOBODY) {
      const has = this.all.has(seat.name) ? 0 : left(seat.name), where = has > 0 ? this.options.led?.of(seat.name)?.at : undefined;
      if (where === undefined || this.farOff(where, at) > LIVES) continue;
      this.wakes(this.lodged(seat) ?? seat, has);
    }
  }

  /** Where it is and what it is like by now, for the others. */
  private shows({ mind: { moved: { at, height }, strength }, self }: One): void {
    self.at = at;
    self.height = height;
    self.counts = strength;
  }

  /** It is too far off for anybody to see, or there is no room for it. How it was is known for a while. */
  private letsGo(name: string, { isDead, hunger, moved: { at, height } }: Mind): void {
    const { all, left } = this;
    all.delete(name);
    left.delete(name);
    if (isDead) return;
    if (left.size >= MOST) left.delete(left.keys().next().value as string);
    left.set(name, { at, height, hunger, when: this.seconds });
  }

  /** The seat of one that wakes up: as it was not long ago, but hungrier by so much, or what whoever gave us the seat knows. */
  private woken(seat: HunterSeat): HunterSeat {
    const was = this.left.get(seat.name), ago = was === undefined ? Infinity : this.seconds - was.when;
    this.left.delete(seat.name);
    if (was === undefined || ago > KNOWN) return seat;
    return { ...seat, now: { at: was.at, height: was.height, hunger: Math.min(1, was.hunger + ago / (60 * (habitsFor(seat.species)?.hunger.lasts ?? Infinity))) } };
  }

  /** cm to the nearer of the two places they are thought for. */
  private farOff(p: WorldPoint, at: WorldPoint): number {
    return toNearer(p, at, this.also?.at);
  }

  /** Is either of the two so near to it, with how high they are? */
  private isBy(p: WorldPoint, floor: number, at: WorldPoint, height: number | undefined, within: number): boolean {
    const { also } = this;
    return Math.hypot(p.wx - at.wx, height === undefined ? 0 : height - floor, p.wz - at.wz) < within || (also !== undefined && Math.hypot(p.wx - also.at.wx, also.height - floor, p.wz - also.at.wz) < within);
  }

  /** It lived in a web, and that isn't there any more, or it is another. Once there is one again it is asked anew who lives there. */
  private hasLostItsWeb({ isDead, seat: { name, lodge } }: Mind): boolean {
    if (lodge === undefined || isDead || this.options.lodge?.(name) === lodge) return false;
    this.since = Infinity;
    return true;
  }

  /** With the web it lives in, if it is of a kind that has one, and at home where that hangs. Null: there is none, so it isn't there. One that was brought for trying out may be without. */
  private lodged(seat: HunterSeat): HunterSeat | null {
    if (habitsFor(seat.species)?.hunts !== 'web') return seat;
    const lodge = this.options.lodge?.(seat.name) ?? null;
    return lodge === null ? (seat.eager === true ? seat : null) : { ...seat, lodge, at: world(lodge.web.at.x, lodge.web.at.z) };
  }

  /** Is everything there that lies round it? If it isn't, one piece of it is made now, and no more than one in a frame for all of them together. */
  private isLaidOut(at: WorldPoint, height: number): boolean {
    if (this.laid) return false;
    this.laid = this.options.isLaidOut?.(at, height, SPREADS, true) === false;
    return !this.laid;
  }

  /** Who lives round there now? Whoever is here already stays who it is. One that is dead lies there already. */
  private asks(at: WorldPoint, left: MindsFrame['left']): void {
    const { also, options: { seats } } = this, here = seats(at, LIVES);
    this.asked = at;
    this.askedToo = also?.at ?? null;
    const there = also === undefined ? NOBODY : seats(also.at, LIVES), all = there.length === 0 ? here : [...here, ...there.filter(({ name }) => !here.some((seat) => seat.name === name))];
    this.since = 0;
    const come = all.filter(({ name }) => !this.all.has(name)).map((seat) => this.lodged(seat)).filter((seat) => seat !== null).map((seat) => ({ seat, has: left(seat.name), far: this.farOff(seat.at, at) })).filter(({ has, far }) => has > 0 && far <= LIVES);
    for (const { seat, has } of [...this.roomFor(at, come)].sort((a, b) => a.far - b.far)) this.wakes(this.woken(seat), has);
  }

  /** Those that belong to somebody come and go as whoever walks them says. */
  private owns(left: MindsFrame['left']): void {
    const { all, options: { own } } = this, here = own?.() ?? NOBODY;
    for (const [name, { mind: { seat } }] of all) if (seat.serves !== undefined && !here.includes(seat)) all.delete(name);
    // One that another phone has walked until now, whoever it belongs to, begins here with a mind that is told what to do.
    for (const seat of here) if (all.get(seat.name)?.mind.seat.serves === undefined) this.wakes(seat, left(seat.name));
  }

  private wakes(seat: HunterSeat, has: number): void {
    const mind = mindOf(seat), { name, species } = seat, { moved: { at, height, forward }, going, long, strength } = mind;
    this.made += 1;
    this.all.set(name, {
      mind, wounds: new Wounds(mind, has, this.options.led?.isOn() === true), isNear: false, led: null, isNew: true, waits: 0, turn: this.made,
      self: { name, what: species, at, height, going, faces: forward, length: long, counts: strength, flies: false, hangsOn: null, standsOn: null },
    });
  }

  /** Those of the new ones there is room for: the nearest of them and of those that are here already. Whoever has no room any more is forgotten, unless it is after somebody. */
  private roomFor<T extends { readonly seat: HunterSeat }>(at: WorldPoint, come: readonly T[]): readonly T[] {
    const { room } = this.options, { all } = this, away = (p: WorldPoint): number => this.farOff(p, at);
    if (room === undefined) return come;
    return HUNTER_KEYS.flatMap((species) => {
      const near: { readonly far: number; readonly name: string; readonly one: T | null }[] = [];
      for (const [name, { mind }] of all) if (mind.moved.species === species && mind.seat.serves === undefined && this.options.led?.of(name) == null) near.push({ far: mind.isCalm ? KEEPS * away(mind.moved.at) : 0, name, one: null });
      for (const one of come) if (one.seat.species === species) near.push({ far: away(one.seat.at), name: one.seat.name, one });
      near.sort((a, b) => a.far - b.far);
      const many = room(species, near.map(({ far }) => far));
      for (const { far, name, one } of near.slice(many)) if (one === null && far > 0) this.letsGo(name, (all.get(name) as One).mind);
      return near.slice(0, many).map(({ one }) => one).filter((one) => one !== null);
    });
  }

  /** The mind of this one, or null: it isn't near. */
  find(name: string): Mind | null {
    return this.all.get(name)?.mind ?? null;
  }

  /** Does this phone think for it? */
  isMine(name: string): boolean {
    const one = this.all.get(name);
    return one !== undefined && one.led === null && !one.isNew && !one.mind.isDead;
  }

  /** Somebody on another phone has bitten one this phone thinks for (`Wounds.hears`). */
  hears(name: string, points: number, place: number, by: string): void {
    this.all.get(name)?.wounds.hears(points, place, by);
  }

  /** This one as the others see it, or null: it isn't here, or it is no more. */
  seen(name: string): Somebody | null {
    const one = this.all.get(name);
    return one === undefined || one.isNew || one.mind.isDead ? null : one.self;
  }

  /** Does it go by everything that lies there? Then so do its feet. */
  isOnAll(name: string): boolean {
    return this.all.get(name)?.isNear === true;
  }

  /** The web it hangs in just now, or null: it is in none. */
  webOf(name: string): Lodge | null {
    const one = this.all.get(name);
    return one === undefined ? null : one.led !== null ? (one.led.inWeb ? one.mind.seat.lodge ?? null : null) : one.mind.web;
  }

  /** Its wounds, for whoever fights it, or null: it isn't near, or it is no more. */
  prey(name: string): Wounded | null {
    return this.all.get(name)?.wounds ?? null;
  }

  /** It isn't among the living any more: what is left of it lies there. In the next frame it is asked anew who lives here, and whoever sits in its seat by then gets a mind of its own. */
  leave(name: string): void {
    this.all.delete(name);
    this.since = Infinity;
  }

  /** Questions they put to the ground in the last frame. */
  get questions(): number {
    let all = 0;
    for (const { mind, waits } of this.all.values()) if (waits === 0) all += mind.asked;
    return all;
  }
}
