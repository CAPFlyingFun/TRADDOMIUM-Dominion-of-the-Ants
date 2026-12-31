/**
 * AN EARTHWORM THAT IS HERS (Joshua, 2026-12-31). It goes about as a worm does, and that is all it can do so far: it digs nothing for her and carries nobody.
 *
 *   SHE STAYS ABOUT     it crawls to its place beside her, and lies there
 *   SHE GOES SOMEWHERE  no worm keeps up with an ant. It goes into the soil, head first and through one hole, and once all of it is down there where nobody sees it, it comes after her as fast as it has to. When she rests it comes up beside her
 *   SOMETHING LIES IN ITS WAY that is too high to crawl over: it goes under that as well, and comes up only where there is room
 *   TOLD TO STAY        or to go somewhere, it does that, in the same way
 *   HUNGRY              and by itself, or starving, it crawls to a dead leaf near it and eats, by day as well. What she gives it, it stays for
 *   WITH A LOAD         it is slower, over the ground and under it (`bag/laden.ts`)
 *
 * So it is never lost and never set down anywhere, and nothing has to be asked but where its head is: the rest of it lies along the way that came (`insects/worm/crawl.ts`), on the ground and in it.
 *
 * Pure.
 */
import { unitsOfMm } from '../../engine/creatures/species';
import { newCreature, type CreatureState } from '../../engine/creatures/state';
import { world, type WorldPoint } from '../../engine/world/coords';
import { stableHash } from '../../engine/world/random';
import { WILD } from '../insects/wild';
import type { Recruited } from '../life/recruited';
import { ORDERS } from '../orders/contract';
import { WORM } from '../settings';
import { Companion, type Begins, type Round } from './Companion';
import { COMPANIONS, type CompanionsOptions } from './contract';
import { Beside, roundHer } from './places';

const { worm: GOES, paces: PACES, behind: BEHIND, hunger: HUNGER, goes: AWAY } = COMPANIONS, [, PACE] = PACES.earthworm as readonly [number, number];
/** cm: so near to its place it is there. It looks so far ahead of its head for what it can't crawl over. */
const THERE = 0.4, AHEAD = 1.2;
/** cm: farther from her than this what lies there hasn't been laid out, and nobody can see whether it crawls through it. */
const LAID = 50;
/** cm: within this it is looked at in every frame, and farther off than that it is a dot. */
const NEAR = 90, FAR = 380;
const SALT = 0x0c5a;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class Crawler extends Companion {
  /** As the engine has a worm. The same object for as long as it is hers. */
  readonly c: CreatureState;
  readonly length: number;
  /** How far its head is under the ground, cm, and how far down that goes. */
  private deep: number;
  private readonly most: number;
  /** It is down there, or on its way: until it comes up again. And how far it has got on since it went, cm: when that is all of itself nothing of it is left up here. */
  private isUnder: boolean;
  private went: number;
  /** It is where it wanted to be, and lies still. */
  private isThere = false;
  /** The way to its place beside her. */
  private readonly beside = new Beside();
  private goal: WorldPoint;
  /** Where there is something to eat for it, and s until it looks again. */
  private meal: WorldPoint | null = null;
  private looks = 0;
  private counted = 0;

  constructor(r: Recruited, o: CompanionsOptions, begins: Begins, was: CreatureState | null) {
    super(r, o, begins);
    const n = Number(r.id.slice(2)), lengthMm = was?.lengthMm ?? WILD.earthworm.lengthMm * r.size, ground = o.country.heightAt(this.at);
    this.length = unitsOfMm(lengthMm);
    this.most = GOES.deep * WORM.thick * r.size;
    this.deep = Number.isFinite(ground) ? Math.min(this.most, Math.max(0, ground - this.height)) : 0;
    this.isUnder = this.deep > this.most / 2;
    this.went = this.isUnder ? Infinity : 0;
    this.goal = this.at;
    this.c = newCreature({ id: r.id, species: 'earthworm', cellKey: '', at: this.at, height: this.height, heading: this.heading, lengthMm, phase: was?.phase ?? stableHash(n, 0, SALT) });
    this.c.behaviour = 'idle';
    o.insects.lead(r.id, null);
  }

  /** Its head, or where that is going to be. */
  get claims(): WorldPoint {
    return this.goal;
  }

  override get room(): number {
    return GOES.room;
  }

  // ---- Coming and going ------------------------------------------------------------------------------

  protected wakes(): void {
    this.o.insects.table.begins(this.c, this.hunger);
    this.c.tier = 'near';
    this.isThere = false;
    this.beside.forgets();
  }

  protected sleeps(): void {
    this.lets();
  }

  protected isAs(hunger: number): void {
    this.o.insects.table.begins(this.c, hunger);
  }

  put({ at, height, heading = this.heading }: Begins): void {
    this.lets();
    this.at = this.goal = world(at.wx, at.wz);
    this.height = height;
    this.heading = heading;
    this.isThere = false;
    this.shows();
  }

  falls(): void {
    this.lets();
    this.isDown = true;
    this.doing = 'lies';
  }

  /** It has no health left, and nothing of it stirs. Every frame, for as long as it lies there. */
  lies(): void {
    const { c } = this, ground = this.o.country.heightAt(this.at);
    if (Number.isFinite(ground)) this.height = ground;
    this.deep = 0;
    this.shows();
    c.behaviour = 'rest';
    this.o.insects.lead(this.name, { at: this.at, height: this.height, heading: this.heading, wild: 0, limp: true, tunnel: false, here: true });
  }

  /** It leaves the leaf it was at. */
  private lets(): void {
    this.meal = null;
    this.c.hostId = null;
  }

  /** As it is, for whoever draws it. */
  private shows(): void {
    const { c, at, height, heading } = this;
    c.at = at;
    c.height = height;
    c.heading = heading;
  }

  // ---- Once a frame ------------------------------------------------------------------------------------

  step(round: Round): void {
    const { c, o: { insects: { table } } } = this, { her, dt, standsOn } = round, far = this.farFrom(her.at);
    c.behaviourS += dt;
    c.tier = far < NEAR ? 'full' : far < FAR ? 'near' : 'far';
    this.hunger = table.tells(c).hunger;
    const ate = table.ateOf(c);
    this.ate += Math.max(0, ate - this.counted);
    this.counted = ate;
    // It stays for what she gives it.
    if (table.isAtTable(c)) {
      this.doing = 'eats';
      return;
    }
    this.seesToHunger();
    if (this.isGone) this.crawls(this.off(round), round, false);
    // Whoever rides on somebody who follows her would go round and round.
    else if (standsOn === this.name) this.rests();
    else if (this.eats(round) || this.follows) {
      if (this.meal === null) this.goesWith(round, far);
    } else this.crawls(this.stays ? this.own : this.at, round, true);
    this.shows();
    const moves = c.behaviour === 'wander' || c.behaviour === 'burrow';
    this.doing = this.isGone ? 'goes' : c.behaviour === 'feed' ? 'eats' : this.follows ? 'follows' : moves ? 'goes' : this.stays ? 'stays' : 'rests';
  }

  /** It has a leaf, or finds one. True: it is at that, and nothing else. */
  private eats(round: Round): boolean {
    const { c, o: { insects: { table } } } = this, may = c.hunger > 0 && (this.starves || !this.follows), home = this.follows ? round.her.at : this.own;
    if (this.meal !== null && (!may || c.hostId === null)) this.lets();
    if (this.meal === null && may && !this.isUnder && this.farFrom(round.her.at) < LAID && (this.looks -= round.dt) <= 0) {
      this.looks = GOES.eats;
      const place = table.seeks(c);
      if (place !== null && Math.hypot(place.at.wx - home.wx, place.at.wz - home.wz) < HUNGER.within) {
        c.hostId = place.id;
        this.meal = place.at;
        this.isThere = false;
      }
    }
    if (this.meal === null) return false;
    this.crawls(this.meal, round, true);
    if (this.isThere && !this.isUnder) this.does('feed');
    return true;
  }

  /** Along with her: to its place, or after her when that is far off. */
  private goesWith(round: Round, far: number): void {
    const { her, leader, dt, still } = round, { country } = this.o;
    if (her.mode === 'surface' && far > BEHIND.far) {
      // She has flown off, or been on a journey. Nobody could see it from there, and it comes up beside her like any other time.
      const at = roundHer(leader, Math.PI, this.length * GOES.out + GOES.dives), ground = country.heightAt(at);
      if (country.isGood(at) && Number.isFinite(ground)) {
        this.deep = this.most;
        this.isUnder = true;
        this.went = Infinity;
        this.put({ at, height: ground - this.deep, heading: Math.atan2(leader.heading.x, leader.heading.z) });
      }
      return;
    }
    // Up in the air or up a stem she is nowhere for it, and it waits below.
    const spread = ORDERS.far[this.obeys.told?.far ?? 'normal'], to = her.mode === 'surface' ? this.beside.now({ at: this.at, length: GOES.room }, { ...leader, spread }, () => round.taken(this), country, dt) : null;
    // While she strolls about it stays up here with her. Once it is down it comes up when she rests, and not in between.
    this.crawls(to ?? this.goal, round, !this.isUnder || still >= GOES.rests);
  }

  /** Off and away, straight from her, and into the ground. */
  private off({ her: { at: { wx, wz } } }: Round): WorldPoint {
    const { at } = this, dx = at.wx - wx, dz = at.wz - wz, far = Math.hypot(dx, dz) || 1;
    return world(wx + (dx / far) * AWAY.far * 2, wz + (dz / far) * AWAY.far * 2);
  }

  private rests(): void {
    if (!this.isUnder) this.does('idle');
  }

  private does(what: CreatureState['behaviour']): void {
    const { c } = this;
    if (c.behaviour === what) return;
    c.behaviour = what;
    c.behaviourS = 0;
  }

  // ---- Over the ground and under it --------------------------------------------------------------------

  /** Another moment on its way there. `mayRise`: it may come up. */
  private crawls(to: WorldPoint, { her, dt }: Round, mayRise: boolean): void {
    const { most, length, o: { country } } = this, near = this.farFrom(her.at) < LAID;
    const far = this.farFrom(to);
    if (this.isThere && Math.hypot(to.wx - this.goal.wx, to.wz - this.goal.wz) > GOES.moves) this.isThere = false;
    if (this.isThere && !this.isUnder) {
      this.does('idle');
      return;
    }
    if (!this.isThere || this.isUnder) this.goal = to;
    if (dt <= 0) return;
    const run = most / GOES.slopes, comesUp = length * GOES.out;
    if (!this.isUnder && (far > GOES.dives || !mayRise || (near && far > THERE && !this.isClear()))) {
      this.isUnder = true;
      this.went = 0;
    }
    if (!this.isUnder && far <= THERE) {
      this.isThere = true;
      this.does('idle');
      return;
    }
    // All of it is down: from here on nobody sees how fast it is.
    const isIn = this.isUnder && this.went > length + run, wants = !this.isUnder ? 0 : !mayRise ? most : Math.min(most, Math.max(0, far - comesUp) * GOES.slopes), rises = this.isUnder && wants < this.deep && (!near || this.isClear());
    // It waits below, so far from its place that it can come up on the way there.
    if (isIn && !mayRise && far < comesUp + run) return;
    // As far as where it is to come up. With something lying over that it goes on slowly until there is room.
    const left = far - comesUp - run * 0.5, hurries = isIn && !rises && left > THERE, pace = hurries ? GOES.under : PACE * Math.sqrt(this.r.size), step = Math.min(pace * this.laden.slows * dt, hurries ? left : Infinity);
    this.turns(to, step, far);
    const at = world(this.at.wx + Math.sin(this.heading) * step, this.at.wz + Math.cos(this.heading) * step), ground = country.heightAt(at), slope = GOES.slopes * step, wanted = this.isUnder && !rises ? most : wants;
    this.at = at;
    this.deep += Math.max(-slope, Math.min(slope, wanted - this.deep));
    if (Number.isFinite(ground)) this.height = ground - this.deep;
    // Whatever has come up has to go down again before it may hurry.
    this.went = rises ? 0 : this.went + step;
    if (this.isUnder && this.deep <= 0 && wants <= 0) this.isUnder = false;
    this.does(this.deep > most / 2 ? 'burrow' : 'wander');
  }

  /** Toward there, no more sharply than its body can follow, but for the last bit: or it would go round and round it. */
  private turns({ wx, wz }: WorldPoint, step: number, far: number): void {
    if (far < 1e-3) return;
    const turn = wrap(Math.atan2(wx - this.at.wx, wz - this.at.wz) - this.heading), much = (GOES.turns + 1.5 / Math.max(0.5, far)) * step;
    this.heading = wrap(this.heading + Math.max(-much, Math.min(much, turn)));
  }

  /** Is there nothing right before its head that it can't crawl over? */
  private isClear(): boolean {
    const { at, heading, r: { size }, o: { insects, isLaidOut } } = this, ahead = world(at.wx + Math.sin(heading) * AHEAD, at.wz + Math.cos(heading) * AHEAD);
    return isLaidOut?.(ahead, this.height + this.deep, AHEAD, true) === false || insects.roomAt(ahead, WORM.thick * size);
  }
}
