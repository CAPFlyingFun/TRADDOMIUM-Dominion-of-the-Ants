/**
 * A SPIDER OR A BEETLE THAT IS HERS. It has a mind like any of its kind (`hunters/mind/`), and here is what that is told (`Serves`): where to be, whom to go for, whom to leave alone, and whether it may see to its hunger. It never climbs after
 * her: while she is up a stem or in the air it waits below.
 *
 *   AT HER PACE   as long as somebody can see it, it goes no faster than its legs can. A beetle falls behind a player who marches, and comes after. When nobody sees it and it is far behind, it hurries
 *   LEFT BEHIND   it is set down behind her, where nobody looks, once she is on the ground again (`behind` in `data/companions.json`): she has flown off or been on a journey, or something stands in its way
 *   LET GO OF      by a player who went about as it, it comes from where that was, on its own feet and no faster than they go (`isLeft`)
 *   WITH HER ON ITS BACK it stands still. And as soon as she is right at a leg and pushes against it, and for a moment after she has let go (`boards` in `data/ride.json`; Joshua, 2027-01-01): else it would walk off from under her. In a fight or running from somebody it
 *                 doesn't, and what she tells it goes before
 *   WITH A PLAYER WHO MOVES IT (`control/`) it goes where she wants, and all it was told waits until she lets go of it
 *   WITH A LOAD it is slower and short of breath sooner (`bag/laden.ts`). Its mind slows it wherever it walks, and here it is told how fast it goes before that
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { stableHash } from '../../engine/world/random';
import { RIDE } from '../control/ride';
import type { Somebody, HunterSeat, Reins, Serves } from '../hunters/mind/contract';
import type { HunterKey } from '../hunters/contract';
import { isHunter } from '../hunters/acts';
import type { Recruited } from '../life/recruited';
import { sortOf } from '../life/names';
import { ORDERS } from '../orders/contract';
import { breathWith, easyShare } from '../bag/laden';
import { statsOfOwn } from '../tame/own';
import { intoFrame, skinGap } from '../hunters/perches';
import { copy, set, v3 } from '../vec';
import { kindFor } from '../wildlife/kinds';
import { Companion, type Begins, type Round } from './Companion';
import { COMPANIONS, type CompanionsOptions } from './contract';
import { Beside } from './places';

const { beside: BESIDE, paces: PACES, behind: BEHIND, hunger: HUNGER, goes: GOES } = COMPANIONS;
/** cm: whoever has got on by less than this hasn't got on. */
const STEP = 8;
/** Anywhere will do. */
const ANYWHERE = 1e6;
/** rad: so far to either side it looks from where it stands beside her. */
const ASIDE = 2.2;
const SALT = 0x0c07;
const { boards: BOARDS } = RIDE, spot = v3(), out = v3();

type Writes<T> = { -readonly [K in keyof T]: T[K] };

/** Hers, her nest's and herself: all but the wild ones. */
const isOurs = (name: string): boolean => sortOf(name) !== 'insect';

export class OnFoot extends Companion {
  readonly length: number;
  /** Its place among the minds, or null: it sleeps. Another one whenever it begins somewhere anew. */
  seat: HunterSeat | null = null;
  /** Whom it is to go for, set from outside before every step. */
  foe: Somebody | null = null;
  /** A player moves it: what she wants of it. Null: nobody does. Whom she has shown it, by name, and s it tries to get at that one yet. */
  reins: Reins | null = null;
  override get isSteered(): boolean {
    return this.reins !== null && !this.isGone;
  }
  prey: string | null = null;
  private tries = 0;
  /** Where it faces, one long, and how fast it is, cm/s. */
  readonly ahead = v3(0, 0, 1);
  speed = 0;
  readonly serves: Writes<Serves> = { spares: isOurs, foe: null, to: null, near: BESIDE.near, pace: 1, faces: null, isFree: false, isMeek: false, reins: null, slows: 1, breathes: (pace, rate, recovers) => breathWith(this.laden, pace / (this.top * this.laden.slows), rate, recovers, this.o.link.settings.now) };
  private readonly species: HunterKey;
  private readonly beside = new Beside();
  /** The middle of its own place, as its mind has it. And where it goes beside her, or null: it doesn't just now. */
  private place: WorldPoint;
  private goesTo: WorldPoint | null = null;
  /** What its mind has eaten that is counted already. */
  private counted = 0;
  /** s it holds still yet for her to climb it. And she has told it something else meanwhile: then not before she has let go and comes anew. */
  private holds = 0;
  private passes = false;
  /** s since she was at it. */
  private away = 0;
  /** Where it was when it had got on last, and how long ago that is, s. */
  private mark: WorldPoint;
  private stuck = 0;
  /** Which way it faced as it came to where it stays, radians. */
  private out: number;

  constructor(r: Recruited, o: CompanionsOptions, begins: Begins) {
    super(r, o, begins);
    if (!isHunter(r.species)) throw new Error(`a ${r.species} has no mind`);
    this.species = r.species;
    this.length = (kindFor(r.species).lengthMm[1] / 10) * r.size;
    this.place = this.mark = this.at;
    this.out = this.heading;
  }

  get claims(): WorldPoint {
    return this.goesTo ?? this.at;
  }

  // ---- Coming and going ------------------------------------------------------------------------------

  protected wakes(): void {
    const self = this, { r, species, at, heading, hunger } = this, { health = 1, stamina = 1, bite = 1 } = statsOfOwn(r) ?? {};
    this.counted = 0;
    this.stuck = 0;
    this.mark = at;
    this.beside.forgets();
    this.seat = { name: r.id, species, size: r.size, stats: { health, stamina, bite }, serves: this.serves, now: { at, heading, hunger }, get at() { return self.place; } };
  }

  protected sleeps(): void {
    this.seat = null;
  }

  protected isAs(hunger: number): void {
    const mind = this.o.beasts.minds.find(this.name);
    if (mind !== null) mind.hunger = hunger;
  }

  put({ at, height, heading = this.heading }: Begins): void {
    Object.assign(this, { at, height, heading });
    if (this.isAwake) this.wakes();
  }

  /** Its body does that by itself. */
  falls(): void {
    this.isDown = true;
    this.doing = 'lies';
  }

  // ---- Before its mind is asked ------------------------------------------------------------------------

  step(round: Round): void {
    const { serves, foe, task, follows, o: { beasts } } = this, { her, standsOn, leader, dt } = round;
    this.place = follows ? her.at : this.own;
    this.goesTo = null;
    this.seesToHunger();
    this.getsTired();
    serves.slows = this.laden.slows;
    serves.foe = foe;
    serves.isMeek = this.mode === 'passive';
    serves.isFree = foe === null && task === undefined && !this.isGone && (!follows || this.starves);
    serves.faces = null;
    serves.near = BESIDE.near;
    serves.reins = this.isGone ? null : this.reins;
    if (this.isGone) return this.leaves(round);
    if (serves.reins !== null) return this.isMoved(serves.reins, dt);
    const climbs = this.holdsFor(round);
    // Whoever rides on somebody who follows her would go round and round.
    if (climbs || standsOn === this.name) {
      if (climbs) serves.isFree = false;
      this.mark = this.at;
      this.stuck = 0;
      return this.waits();
    }
    if (this.starves && foe === null && this.farFrom(this.place) < HUNGER.within) {
      serves.to = null;
      return;
    }
    if (!follows) {
      const far = this.farFrom(this.own);
      if (far > BESIDE.near) this.out = this.heading;
      serves.to = this.stays ? this.own : null;
      serves.pace = this.pace(PACES.catches * far);
      serves.faces = this.stays ? this.looks(round, this.out) : null;
      return;
    }
    const far = this.farFrom(her.at), isSeen = beasts.quarry.isWatched(this.name);
    if (this.farFrom(this.mark) > STEP) {
      this.mark = this.at;
      this.stuck = 0;
    } else this.stuck += dt;
    if (!this.isLeft && her.mode === 'surface' && (far > BEHIND.far || (this.stuck > BEHIND.stuck && far > BEHIND.from && !isSeen))) {
      const place = round.unseen(this);
      if (place !== null) this.put(place);
      return;
    }
    const spread = ORDERS.far[this.obeys.told?.far ?? 'normal'], to = this.beside.now(this, { ...leader, spread }, () => round.taken(this), this.o.country, dt);
    // There is no room beside her: it stands in the water, or up there.
    if (to === null) return this.waits();
    this.goesTo = to;
    this.comesTo(to, round, isSeen);
  }

  /** Does it hold still for her to climb it, or to get down? */
  private holdsFor(round: Round): boolean {
    const { task, foe, obeys: { news }, o: { beasts: { minds } } } = this, isAt = round.standsOn === this.name || this.isClimbed(round), isNear = isAt || this.isMet(round);
    if (news !== this.heard) {
      this.passes = isNear && this.heard >= 0;
      this.heard = news;
      this.holds = 0;
    }
    this.away = isNear ? 0 : this.away + round.dt;
    if (this.away > BOARDS.anew) this.passes = false;
    if (foe !== null || task !== undefined || minds.find(this.name)?.tells.doing === 'flees') this.holds = 0;
    else if (isAt && !this.passes) this.holds = BOARDS.lasts;
    // It waits for whoever comes up to it, and no longer than she does.
    else this.holds = Math.max(this.holds - round.dt, isNear && !this.passes ? round.dt : 0);
    return this.holds > 0;
  }
  /** How many things it had been told when that was looked at last. */
  private heard = -1;

  /** Does she come straight up to it from close by? A wolf spider would be gone before she is there. */
  private isMet({ her, pushes = null }: Round): boolean {
    const dx = this.at.wx - her.at.wx, dz = this.at.wz - her.at.wz, far = Math.hypot(dx, dz);
    return pushes !== null && her.mode === 'surface' && far < BOARDS.comes + this.length && pushes.x * dx + pushes.z * dz > BOARDS.straight * far;
  }

  /** Is she right at a part of it, and pushed toward that? */
  private isClimbed({ her, length, pushes = null }: Round): boolean {
    if (pushes === null || her.mode !== 'surface' || this.farFrom(her.at) > this.length * 2 + length) return false;
    const moves = this.o.beasts.quarry.jointsOf(this.name);
    if (moves === null) return false;
    const gap = skinGap(moves, intoFrame(moves, set(spot, her.at.wx, her.height, her.at.wz), spot), out) * moves.frame.size;
    if (gap > BOARDS.near * length) return false;
    // Out of the skin, over the ground: what she has to go against.
    const { x, z } = moves.frame, { y } = moves.frame, nx = x.x * out.x + y.x * out.y + z.x * out.z, nz = x.z * out.x + y.z * out.y + z.z * out.z, flat = Math.hypot(nx, nz);
    return flat < 1e-3 || -(pushes.x * nx + pushes.z * nz) / flat > BOARDS.toward;
  }

  /** A player moves it. Whatever it goes for it has been shown, and only until she wants to go on. */
  private isMoved(reins: Reins, dt: number): void {
    const { serves } = this;
    serves.isFree = serves.isMeek = false;
    if (reins.strikes && (this.foe === null || reins.speed > 0 || (this.tries -= dt) <= 0)) reins.strikes = false;
    if (!reins.strikes) this.prey = null;
    serves.foe = reins.strikes ? this.foe : null;
    this.waits();
  }

  /** She shows it whom to go for. */
  goesFor(prey: string): void {
    if (this.reins === null) return;
    this.prey = prey;
    this.tries = RIDE.strikes.tries;
    this.reins.strikes = true;
    this.reins.speed = 0;
  }

  /** Somebody is right at its sides who can be thrown. */
  get isBeset(): boolean {
    return this.o.beasts.minds.find(this.name)?.isBesideIt === true;
  }

  /** As fast as it goes with what it has on it, and with what breath it has left, cm/s. Its mind takes off what the load slows it (`Serves.slows`). */
  get fastest(): number {
    return this.isTired ? this.top * easyShare(this.o.link.settings.now) : this.top;
  }

  /** With somebody in its jaws: the share of its top speed that all it has on it leaves it (`control/hold.ts`). 1: there is nobody. */
  light = 1;

  /** And the most it can go so, cm/s, in the same measure: what its inventory slows it is taken off besides, and must not count twice. */
  get most(): number {
    return this.light >= 1 ? this.fastest : Math.min(this.fastest, (this.top * this.light) / this.laden.slows);
  }

  /** It stays right where it is. */
  private waits(): void {
    this.serves.to = this.at;
    this.serves.near = ANYWHERE;
  }

  /** To its place beside her. While she goes that moves, and it moves along: a little faster when it is behind, and slower when it has got ahead of it. */
  private comesTo(to: WorldPoint, round: Round, isSeen: boolean): void {
    const { serves, at, task } = this, { leader: { heading: { x, z } }, goes, going } = round, dx = to.wx - at.wx, dz = to.wz - at.wz, far = Math.hypot(dx, dz);
    if (!isSeen && far > BEHIND.from) {
      serves.to = to;
      serves.pace = this.isLeft ? this.pace(Infinity) : PACES.unseen;
      return;
    }
    const pace = Math.hypot(goes.x, goes.z), isGoing = going > 0 && pace > 0.5, off = isGoing && far < BEHIND.from / 2 ? dx * x + dz * z : far;
    const ahead = isGoing ? pace * BESIDE.ahead : 0;
    serves.to = ahead === 0 ? to : world(to.wx + x * ahead, to.wz + z * ahead);
    serves.near = isGoing ? 0.1 : BESIDE.near;
    serves.pace = task?.order === 'regroup' ? this.pace(Infinity) : this.pace((isGoing ? pace : 0) + PACES.catches * off);
    serves.faces = isGoing ? null : this.looks(round, Math.atan2(x, z) + this.beside.turn);
  }

  /** At so many cm/s, no slower and no faster than one of its kind and its size goes: by the root of its size, as everything on legs. */
  private pace(wants: number): number {
    const { top, laden: { slows }, isTired } = this, [least] = PACES[this.species] as readonly [number, number];
    // As fast as she wants it to be, if it can with that load.
    return Math.min(isTired ? top * easyShare(this.o.link.settings.now) : top, Math.max(least * Math.sqrt(this.r.size), wants / slows));
  }

  /** As fast as its legs can keep up, without a load, cm/s. */
  private get top(): number {
    return (PACES[this.species] as readonly [number, number])[1] * Math.sqrt(this.r.size);
  }

  /** It stands there looking about, one way for a while and then another. */
  private looks({ seconds }: Round, out: number): number {
    const n = Number(this.name.slice(2)), [least, most] = BESIDE.looks, lasts = least + (most - least) * stableHash(n, 0, SALT), turn = Math.floor(seconds / lasts);
    return out + (stableHash(n, turn, SALT + 1) - 0.5) * ASIDE;
  }

  /** Off and away, straight from her. */
  private leaves({ her: { at: { wx, wz } } }: Round): void {
    const { serves, at } = this, dx = at.wx - wx, dz = at.wz - wz, far = Math.hypot(dx, dz) || 1;
    serves.to = world(wx + (dx / far) * GOES.far * 2, wz + (dz / far) * GOES.far * 2);
    serves.pace = this.pace(Infinity) * 0.6;
  }

  // ---- And after it --------------------------------------------------------------------------------------

  /** Where it has got to, and what it is at. */
  notes(): void {
    const { seat, o: { beasts: { minds } } } = this, mind = minds.find(this.name);
    if (seat === null || mind === null || mind.seat !== seat) return;
    const { moved: { at, height, forward }, tells: { doing }, after, breath, hunger, ate, isDead } = mind;
    this.at = world(at.wx, at.wz);
    this.height = height;
    this.heading = Math.atan2(forward.x, forward.z);
    copy(this.ahead, forward);
    this.speed = mind.moved.speed;
    this.breath = breath;
    this.hunger = hunger;
    this.ate += ate - this.counted;
    this.counted = ate;
    if (isDead) this.isDown = true;
    // A blow is felt here before the host has said what is left.
    const wounds = minds.prey(this.name);
    if (wounds !== null) this.hasLeft(wounds.health / wounds.most);
    this.doing = isDead ? 'lies' : after !== null || this.foe !== null ? 'fights' : doing === 'eats' ? 'eats' : this.follows ? 'follows' : this.stays ? (this.farFrom(this.own) > 2 * BESIDE.near ? 'goes' : 'stays') : doing === 'about' ? 'goes' : 'rests';
  }
}
