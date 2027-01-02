/**
 * A FLY THAT IS HERS. The engine's own flies go where they like. This one is moved here, in the words the engine has for it (`Behaviour`), so that it is drawn, seated and fed like any other (`insects/`).
 *
 *   SHE GOES SOMEWHERE  it is up at her side, now a little ahead and now a little behind, and goes along: over the ground with her, or as high as she is when she flies or climbs
 *   SHE STANDS          it comes down near her, where she sees it but not in the middle of the picture, on whatever is there: the ground, a leaf, the stem she is on. Now and then it flies up and sits somewhere else close by
 *   SOMEBODY HUNTS      so near that it could be caught, and it is up until that one has gone. A spider of hers it isn't afraid of
 *   HUNGRY              when it is free, or starving, it goes to what any other fly would go to (`Meals.seeks`), eats there and comes back
 *   SHE COMES UP TO IT  gently, and it waits for her where it sits, or she could never give it anything. What she gives it it stays for, as a wild one does (`Meals.offers`)
 *
 *   WITH A LOAD         it is slower and flying takes its breath (`bag/laden.ts`). Out of breath it sits down, wherever she goes, until it has got some back
 *
 *   A PLAYER GOES ABOUT AS IT  (`control/Flown.ts`) and it flies, lands and walks as her own ant would, by its own numbers (`ants/flight.ts`). What it has been told waits. Told to feed it goes to what there is right there, until the stick is pushed
 *
 *   SHE IS ON IT, or climbs it: it sits still for her (`Boarding.ts`), and up in the air it comes down with her first. With somebody on a wing it doesn't take off, whoever wants it to
 *
 * It goes round nothing: a push away from whatever is near keeps it out of the stems. There is nothing in the air to get lost among, and when it is far behind it is fast.
 *
 * Pure.
 */
import { newCreature, type CreatureState } from '../../engine/creatures/state';
import { world, type WorldPoint } from '../../engine/world/coords';
import { stableHash } from '../../engine/world/random';
import { aheadOn, headingOn } from '../../engine/creatures/surface';
import { newBody, STILL, type AntBody } from '../ants/body';
import { FLIERS } from '../ants/flight';
import { isFlying, stepAnt } from '../ants/motion';
import type { Soars } from '../control/Flown';
import { RIDE } from '../control/ride';
import { newHit } from '../ground/surface';
import { WILD } from '../insects/wild';
import type { Recruited } from '../life/recruited';
import { ORDERS } from '../orders/contract';
import { isOwnName } from '../tame/contract';
import { copy, normalize, set, tangent, v3, type Vec3 } from '../vec';
import { GIFTS } from '../wildlife/habits';
import type { Place } from '../wildlife/larder';
import { sitsBack } from '../ants/stamina';
import { fliesWith } from '../bag/laden';
import { Boarding } from './Boarding';
import { Companion, type Begins, type Round } from './Companion';
import { COMPANIONS, type CompanionsOptions } from './contract';
import { blocks, roundHer } from './places';

const { fly: FLY, behind: BEHIND, hunger: HUNGER, goes: GOES } = COMPANIONS, RAD = Math.PI / 180;
/** s it takes off for, and s a player has to be going until that counts. */
const LEAPS = 0.25, SETS_OFF = 0.4;
/** cm: it keeps so far off whatever is there, comes down from so far over a place, and has come down when it is so near. */
const CLEAR = 0.8, OVER = 1.1, THERE = 0.05;
/** cm/s: slower than this it looks the way the player goes, and faster the way it flies. */
const LOOKS = 5;
/** It climbs when it goes up so much as fast as along. */
const CLIMBS = 0.5;
/** So many places are looked at when it wants to sit down, and s until it looks again when none would do. */
const TRIES = 12, AGAIN = 0.6;
/** The first so many of them where she sees it (`sight`). */
const IN_SIGHT = 6;
/** What looks up at least so much is a floor, and what looks up less than this nobody sits down on. cm: nobody else sits as near as this. */
const FLOOR = 0.95, UNDER = -0.2, APART = 0.9;
/** cm: with somebody as far off as this it is only a dot, and moves on at its ease. */
const NEAR = 90, FAR = 380;
/** cm: so far round her everything that lies and stands there is laid out. */
const LAID = 50;
/** s from one look for something to eat to the next. */
const SEEKS = 4;
/** cm: with the player as far off as this it hurries. */
const LAGS = 60;
/** Whoever goes no farther round from straight to it than this, as a cosine, comes up to it. */
const TOWARD = 0.8;
const SALT = 0x0f17, UP: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 });
/** cm/s: slower than this on its feet it stands. A push of the stick as light as this is none. */
const STANDS = 0.3, PUSHED = 0.02;
/** cm: so far round it a place is looked for to come down on with her, in steps, and so many ways round each time. s: until it looks again when there was none, or tries another one when it doesn't get to this. */
const ROUNDS = [0, 3, 7, 14, 28, 55, 110, 220, 440, 800, 1400], WAYS = 12, AGAIN_FOR = 1.5, GIVES_UP = 9;
/** What it comes down on with her looks up at least so much, and for so long a way down it is looked what is in between, in steps. */
const LEVEL = 0.75, FALLS = 40;
const SITS: ReadonlySet<string> = new Set(['idle', 'feed', 'rest']);

/** Where it sits, or is about to. `eats`: there is something for it. */
interface Spot {
  readonly at: WorldPoint;
  readonly height: number;
  readonly up: Vec3;
  readonly eats: boolean;
}

const NOTHING = newHit(), hit = newHit(), side = v3(), on = v3(), to = v3();
const between = ([a, b]: readonly [number, number], t: number): number => a + (b - a) * t;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class OnWings extends Companion {
  /** As the engine has a fly. The same object for as long as it is hers. */
  readonly c: CreatureState;
  readonly length: number;
  private readonly v = v3();
  private readonly n: number;
  private spot: Spot | null = null;
  /** s it is to be up yet, because somebody hunts near it; that it has sat there; that it doesn't look for a place, or for something to eat; and how often it has thrown a lot. */
  private up = 0;
  private sat = 0;
  private waits = 0;
  private looks = 0;
  private lots = 0;
  /** What it has eaten that is counted already. */
  private counted = 0;
  /** The how manyth it is of the flies that come along, from 0: the first is on one side of her, the second on the other, and the next two are over those. */
  rank = 0;
  /** A player goes about as it: what she wants of it. Null: nobody does. */
  reins: Soars | null = null;
  private readonly boarding = new Boarding();
  /** It is to take off as soon as nobody is on a wing any more, and what has been said of that. */
  private wantsUp = false;
  private saidUp = '';
  /** s it has been on its way down with her, s until it looks for a place once more, and how many it has given up. */
  private sinking = 0;
  private rests = 0;
  private skips = 0;
  override get isSteered(): boolean {
    return this.reins !== null && !this.isGone;
  }

  constructor(r: Recruited, o: CompanionsOptions, begins: Begins, was: CreatureState | null) {
    super(r, o, begins);
    const lengthMm = was?.lengthMm ?? WILD.housefly.lengthMm * r.size;
    this.n = Number(r.id.slice(2));
    this.length = lengthMm / 10;
    this.c = newCreature({ id: r.id, species: 'housefly', cellKey: '', at: this.at, height: this.height, heading: this.heading, lengthMm, phase: was?.phase ?? stableHash(this.n, 0, SALT) });
    // When the game is opened it isn't known what it sat on, or whether it sat at all: it comes down anew.
    this.c.behaviour = was !== null && SITS.has(was.behaviour) ? 'idle' : 'fly';
    if (was !== null) this.c.up = was.up;
    if (SITS.has(this.c.behaviour)) this.spot = { at: this.at, height: this.height, up: this.c.up, eats: false };
  }

  get claims(): WorldPoint | null {
    return this.isDown ? this.at : this.spot?.at ?? null;
  }

  private lot(): number {
    return stableHash(this.n, (this.lots += 1), SALT + 1);
  }

  // ---- Coming and going ------------------------------------------------------------------------------

  protected wakes(): void {
    this.o.insects.table.begins(this.c, this.hunger);
    this.c.tier = 'near';
  }

  protected sleeps(): void {
    this.lets();
  }

  protected isAs(hunger: number): void {
    this.o.insects.table.begins(this.c, hunger);
  }

  put({ at, height, heading = this.heading }: Begins): void {
    this.lets();
    Object.assign(this, { at: world(at.wx, at.wz), height, heading });
    set(this.v, 0, 0, 0);
    Object.assign(this.c, { at: this.at, height, heading, up: UP, behaviour: 'fly' });
  }

  falls(): void {
    this.reins = null;
    this.lets();
    this.isDown = true;
    this.doing = 'lies';
    this.height = this.o.insects.sitsOn(this.at);
  }

  /** It leaves whatever it sat at, or was on its way to. */
  private lets(): void {
    this.spot = null;
    this.c.hostId = null;
  }

  // ---- Once a frame ------------------------------------------------------------------------------------

  step(round: Round): void {
    const { c, o: { insects: { table } } } = this, { her, dt } = round, far = this.farFrom(her.at);
    c.behaviourS += dt;
    c.tier = far < NEAR ? 'full' : far < FAR ? 'near' : 'far';
    this.hunger = table.tells(c).hunger;
    const ate = table.ateOf(c);
    this.ate += Math.max(0, ate - this.counted);
    this.counted = ate;
    if (this.reins !== null && !this.isGone) {
      // The picture is of it, however far off her ant is.
      c.tier = 'full';
      return this.isFlown(this.reins, round);
    }
    // It stays for what she gives it.
    if (table.isAtTable(c)) {
      this.doing = 'eats';
      this.sat = 0;
      this.moved();
      return;
    }
    this.breathes(dt);
    this.seesToHunger();
    this.shies(dt);
    if (!this.isGone && this.waitsFor(round)) return;
    if (this.follows && !this.isLeft && far > BEHIND.far && her.mode === 'surface') {
      const place = round.unseen(this);
      if (place !== null) this.put({ ...place, height: place.height + FLY.over * 4 });
    }
    // It was taken from under it.
    if (this.spot?.eats === true && c.hostId === null) this.spot = null;
    if (this.isGone) this.flies(this.off(round), round, FLY.hurries);
    else if (this.up > 0 || this.isWanted(round)) {
      this.lets();
      this.flies(this.follows ? this.beside(round) : this.above(), round);
    } else this.settles(round);
    this.moved();
    this.doing = this.isGone ? 'goes' : c.behaviour === 'feed' ? 'eats' : this.follows ? 'follows' : this.stays ? (SITS.has(c.behaviour) ? 'stays' : 'goes') : SITS.has(c.behaviour) ? 'rests' : 'goes';
  }

  // ---- With her on it --------------------------------------------------------------------------------------

  /** It sits still for her, or comes down with her. False: she isn't at it. */
  private waitsFor(round: Round): boolean {
    const { c, name, at, length, obeys: { news }, o: { insects } } = this, isOn = round.standsOn === name, sits = SITS.has(c.behaviour);
    const climbs = this.boarding.isOn({ name, at, length, news, jointsOf: () => insects.jointsOf?.(name) ?? null }, round, this.up > 0);
    if (!isOn && !(climbs && sits)) return false;
    if (sits) {
      this.spot ??= { at: c.at, height: c.height, up: c.up, eats: false };
      this.sat = 0;
    } else if (!this.comesDownWith(round)) this.flies(set(to, c.at.wx, c.height, c.at.wz), round);
    this.moved();
    this.doing = c.behaviour === 'feed' ? 'eats' : sits ? 'stays' : 'goes';
    return true;
  }

  /** Down with her, on the nearest good place. False: there is none in its reach. */
  private comesDownWith(round: Round): boolean {
    this.rests -= round.dt;
    this.sinking += round.dt;
    if (this.spot !== null && this.sinking > GIVES_UP) {
      // Something is in its way there.
      this.spot = null;
      this.skips += 1;
      this.rests = 0;
    }
    if (this.spot === null) {
      if (this.rests > 0) return false;
      this.rests = AGAIN_FOR;
      this.sinking = 0;
      this.spot = this.goodPlace();
      if (this.spot === null) return false;
    }
    this.comesDown(this.spot, round);
    if (SITS.has(this.c.behaviour)) this.sinking = this.skips = this.rests = 0;
    return true;
  }

  /** The nearest to it that is dry and level, on top of whatever there is. Null: none, out at sea. */
  private goodPlace(): Spot | null {
    const { c, o: { country, still, insects } } = this, first = c.heading;
    let skips = this.skips;
    for (const [i, off] of ROUNDS.entries()) for (let k = 0; k < (i === 0 ? 1 : WAYS); k += 1) {
      const turn = first + (k * Math.PI * 2) / WAYS, at = world(c.at.wx + Math.sin(turn) * off, c.at.wz + Math.cos(turn) * off), floor = country.heightAt(at);
      if (!Number.isFinite(floor) || !country.isGood(at)) continue;
      // Farther off nobody knows yet what stands there.
      const isLaid = off < LAID, top = isLaid ? insects.sitsOn(at) : floor;
      let height = Math.max(c.height, top + OVER * 2);
      for (let n = 0; isLaid && n < FALLS && height > top + THERE; n += 1) {
        const { distance } = still.nearest(at, height, hit);
        if (distance < THERE) break;
        height -= distance * 0.95;
      }
      const isCovered = isLaid && height > top + THERE * 2;
      if (isLaid && still.nearest(at, isCovered ? height : top + THERE, hit).normal.y < LEVEL) continue;
      // Right under it a leaf is as good as the ground. Elsewhere it would have to find its way to it first.
      if ((isCovered && off > 0) || (skips -= 1) >= 0) continue;
      return isCovered ? { at, height: height - hit.distance, up: copy(v3(), hit.normal), eats: false } : { at, height: top, up: UP, eats: false };
    }
    this.skips = 0;
    return null;
  }

  /** Why it can't take off just now, or ''. */
  private get kept(): string {
    return this.o.onWing?.(this.name) ?? '';
  }

  /** Is it to take off in this frame? Wanted once, it does so as soon as nobody is on a wing any more. */
  private takesOff(r: Soars): boolean {
    const isUp = r.body.mode === 'air';
    if (isUp) this.wantsUp = false;
    else if (r.wish.fly) this.wantsUp = true;
    if (!this.wantsUp) {
      this.saidUp = '';
      return isUp && r.wish.fly;
    }
    const why = r.rises ? this.kept : `${this.r.name} can’t take off with so much on it`;
    if (why !== '' && why !== this.saidUp) r.says = why;
    this.saidUp = why;
    if (why === '' || !r.rises) this.wantsUp = false;
    return why === '';
  }

  // ---- A player goes about as it --------------------------------------------------------------------------

  /** As the movement of an ant has it (`ants/body.ts`), just as it is now. */
  asBody(): AntBody {
    const { c, breath, length } = this, body: AntBody = { ...newBody('flyer', c.at, c.height), as: { length, flight: FLIERS.housefly } };
    body.stamina = breath;
    this.embodies(body);
    return body;
  }

  /** Where it has got to by itself its body is. */
  private embodies(body: AntBody): void {
    const { c, v } = this, sits = SITS.has(c.behaviour), up = sits ? c.up : UP;
    body.at = c.at;
    body.height = c.height;
    body.mode = sits ? 'surface' : 'air';
    body.speed = sits ? 0 : Math.hypot(v.x, v.y, v.z);
    copy(body.velocity, v);
    copy(body.up, up);
    aheadOn(up, c.heading, body.forward);
  }

  private isFlown(r: Soars, round: Round): void {
    const { c, v, laden, o: { still, link: { settings: { now } } } } = this, { dt } = round, { body, wish } = r, push = Math.hypot(wish.moveX, wish.moveY);
    this.seesToHunger();
    if (r.lands && body.mode === 'air') {
      this.leavesFood(r);
      if (this.comesDownWith(round)) {
        r.wish = STILL;
        this.moved();
        this.embodies(body);
        this.doing = 'goes';
        return;
      }
      r.hasNowhere = true;
    }
    if (!r.lands) this.sinking = this.skips = this.rests = 0;
    const stays = r.lands && body.mode !== 'air', rises = !stays && this.takesOff(r);
    if (stays) this.wantsUp = false;
    r.hasLanded = stays && body.speed < STANDS;
    if (r.hasLanded) this.boarding.keeps(this.obeys.news);
    r.wish = { ...wish, fly: false };
    if (r.feeds && (push > PUSHED || wish.fly || wish.lift !== 0 || stays)) this.leavesTable(r);
    if (r.feeds && this.feeds(r, round)) {
      // On its way there, and as it eats, it goes by itself.
      this.moved();
      this.embodies(body);
      this.breathes(dt);
      body.stamina = this.breath;
      this.doing = c.behaviour === 'feed' ? 'eats' : 'goes';
      return;
    }
    body.burden = laden.burden;
    const wasUp = body.mode === 'air', slow = stays ? 0 : (isFlying(body) ? laden.slows : 1) * r.light;
    stepAnt(body, { ...wish, moveX: wish.moveX * slow, moveY: wish.moveY * slow, lift: wish.lift > 0 ? wish.lift * r.light : wish.lift, fly: rises, slowed: laden.slows }, still, now, dt);
    this.breath = body.stamina;
    this.isTired = body.spent;
    const isUp = body.mode === 'air', is = !isUp ? (body.speed > STANDS ? 'wander' : 'idle') : !wasUp ? 'takeoff' : c.behaviour === 'takeoff' && c.behaviourS < LEAPS ? 'takeoff' : 'fly';
    if (c.behaviour !== is) {
      c.behaviour = is;
      c.behaviourS = 0;
    }
    c.hostId = null;
    c.at = body.at;
    c.height = body.height;
    // In the air it leans by itself, as it is drawn.
    c.up = isUp ? UP : { ...body.up };
    c.heading = headingOn(c.up, body.forward);
    c.pitch = 0;
    copy(v, body.velocity);
    // Where she leaves it sitting it sits on.
    this.spot = isUp ? null : { at: c.at, height: c.height, up: c.up, eats: false };
    this.moved();
    this.doing = isUp || body.speed > STANDS ? 'goes' : 'rests';
  }

  /** It goes to what there is to eat right here and sits at it. False: that is over, or there is nothing. */
  private feeds(r: Soars, round: Round): boolean {
    const { c } = this;
    if (c.behaviour !== 'feed' && this.spot?.eats !== true && this.kept !== '') {
      r.says = this.kept;
      r.feeds = false;
      return false;
    }
    if (this.spot?.eats !== true) {
      const { table } = this.o.insects, place = table.seeks(c, RIDE.flies.feeds);
      if (place === null) {
        r.feeds = false;
        r.says = table.tells(c).hunger < 0.02 ? `${this.r.name} is full` : 'Nothing it likes is near enough';
        return false;
      }
      this.sitsAt(place);
    }
    if (c.hostId === null || (c.behaviour === 'feed' && c.hunger === 0)) {
      r.says = c.hostId === null ? 'That is gone' : `${this.r.name} has had enough`;
      this.leavesTable(r);
      return false;
    }
    if (c.behaviour !== 'feed' && this.spot !== null) this.comesDown(this.spot, round);
    return true;
  }

  /** It has something else to do than to eat. */
  private leavesFood(r: Soars): void {
    if (r.feeds) this.leavesTable(r);
  }

  private leavesTable(r: Soars): void {
    const { c } = this;
    r.feeds = false;
    this.lets();
    if (c.behaviour === 'feed') c.behaviour = 'idle';
    this.embodies(r.body);
  }

  /** On its feet with what it has on it, cm/s, for a player who goes about as it. */
  get fastest(): number {
    return FLIERS.housefly.walks * this.laden.slows * (this.reins?.light ?? 1);
  }

  /** Is there something for it right here? For the button. */
  get isFedHere(): boolean {
    return this.o.insects.table.finds(this.c, RIDE.flies.feeds);
  }

  private moved(): void {
    const { at, height, heading } = this.c;
    this.at = at;
    this.height = height;
    this.heading = heading;
  }

  /** Without a load it never gets tired. */
  private breathes(dt: number): void {
    const { c, laden, o: { link: { settings: { now } } } } = this;
    this.breath = Math.min(1, Math.max(0, this.breath + dt * (SITS.has(c.behaviour) || laden.felt === 0 ? sitsBack(now) : -fliesWith(laden, this.v.y > CLIMBS * Math.hypot(this.v.x, this.v.z) && this.v.y > LOOKS, now))));
    this.getsTired();
  }

  /** Somebody who hunts is so near that it could be caught. */
  private shies(dt: number): void {
    const { at, height, o: { beasts: { stirs } } } = this;
    this.up -= dt;
    for (const { name, at: there, height: high, radius } of stirs) if (!isOwnName(name) && Math.hypot(there.wx - at.wx, high - height, there.wz - at.wz) < FLY.shy + radius) this.up = FLY.up;
  }

  /** She goes somewhere, or is too far off, and it is to be with her. Up in the air it stays there until she has stood for a while. */
  private isWanted(round: Round): boolean {
    const { her, going, still } = round;
    if (!this.follows || this.isTired || (this.starves && this.farFrom(her.at) < HUNGER.within)) return false;
    if (!SITS.has(this.c.behaviour) && this.spot === null) return her.mode === 'air' || still < FLY.rests;
    return her.mode === 'air' || (going > SETS_OFF && !this.isMet(round)) || Math.hypot(this.farFrom(her.at), this.height - her.height) > FLY.leaves;
  }

  /** She comes up to it, as gently as one goes up to a wild one. */
  private isMet({ her: { at, height }, goes: { x, y, z } }: Round): boolean {
    const dx = this.at.wx - at.wx, dy = this.height - height, dz = this.at.wz - at.wz, pace = Math.hypot(x, y, z);
    return pace < GIFTS.gently && dx * x + dy * y + dz * z > TOWARD * pace * Math.hypot(dx, dy, dz);
  }

  // ---- In the air -----------------------------------------------------------------------------------------

  /** At her side, over the ground, and never lower than she is. */
  private beside({ leader, her, seconds }: Round): Vec3 {
    const { rank, c: { phase }, o: { country } } = this, sway = (every: number, of: number): number => FLY.sways * Math.sin((seconds / every + phase + of) * Math.PI * 2);
    // Two of them don't drift to and fro like one and its picture in a mirror.
    const spread = ORDERS.far[this.obeys.told?.far ?? 'normal'], turn = between(FLY.side, 0.5 - 0.5 * Math.cos((seconds / FLY.drifts + rank * 0.3) * Math.PI * 2)) * RAD, p = roundHer(leader, rank % 2 === 0 ? turn : -turn, FLY.off * spread + leader.length / 2);
    const over = (her.mode === 'air' ? her.height : Math.max(country.heightAt(p) + FLY.over, her.height + FLY.over * 0.6)) + Math.floor(rank / 2) * FLY.higher;
    return set(to, p.wx + sway(3.1, 0), over + sway(2.3, 0.3), p.wz + sway(3.7, 0.6));
  }

  /** Over its own place. */
  private above(): Vec3 {
    const { own, o: { country } } = this;
    return set(to, own.wx, country.heightAt(own) + FLY.over * 1.5, own.wz);
  }

  /** Up and away. */
  private off({ her: { at: { wx, wz } } }: Round): Vec3 {
    const { at, height } = this, dx = at.wx - wx, dz = at.wz - wz, far = Math.hypot(dx, dz) || 1;
    return set(to, wx + (dx / far) * GOES.far * 2, height + 6, wz + (dz / far) * GOES.far * 2);
  }

  /** Through the air toward there, along with her if it goes with her, and off whatever is in its way. `down`: it comes down there, and what is there is no longer in its way. */
  private flies(there: Vec3, { her, goes, dt, leader: { heading: ahead } }: Round, most = 0, down = false): void {
    if (dt <= 0) return;
    const { c, v, o: { still, country } } = this, isOff = SITS.has(c.behaviour), isFree = this.follows && !this.isSteered;
    if (isOff && this.kept !== '') return;
    if (isOff) {
      c.behaviour = 'takeoff';
      c.behaviourS = 0;
      set(v, c.up.x * LOOKS, c.up.y * LOOKS + LOOKS, c.up.z * LOOKS);
      c.up = UP;
    } else if (!down && c.behaviour !== 'fly' && c.behaviourS > LEAPS) c.behaviour = 'fly';
    const dx = there.x - c.at.wx, dy = there.y - c.height, dz = there.z - c.at.wz, far = Math.hypot(dx, dy, dz), hers = isFree ? Math.hypot(goes.x, goes.y, goes.z) : 0;
    const top = Math.max(most, down ? FLY.sinks : far > LAGS ? FLY.hurries : Math.max(FLY.pace, hers * 1.4)) * this.laden.slows, k = far > 1e-6 ? Math.min(top, far * FLY.draws) / far : 0, along = isFree && !down ? this.laden.slows : 0;
    const wx = dx * k + goes.x * along - v.x, wy = dy * k + goes.y * along - v.y, wz = dz * k + goes.z * along - v.z, more = Math.min(1, (FLY.quickens * dt) / (Math.hypot(wx, wy, wz) || 1));
    set(v, v.x + wx * more, v.y + wy * more, v.z + wz * more);
    let x = c.at.wx + v.x * dt, y = c.height + v.y * dt, z = c.at.wz + v.z * dt;
    if (!down) {
      // Farther from her what stands there hasn't been laid out yet, and asking for it takes long. Nobody can see from here what it flies through.
      const { distance, normal: n } = this.farFrom(her.at) < LAID ? still.nearest(world(x, z), y, hit) : NOTHING;
      if (distance < CLEAR) {
        // Out of its way, and no farther into it.
        const into = Math.min(0, v.x * n.x + v.y * n.y + v.z * n.z), out = Math.min(CLEAR - distance, FLY.pace * dt);
        set(v, v.x - n.x * into, v.y - n.y * into, v.z - n.z * into);
        x += n.x * out;
        y += n.y * out;
        z += n.z * out;
      }
      const floor = country.heightAt(world(x, z));
      if (Number.isFinite(floor)) y = Math.max(y, floor + THERE);
    }
    c.at = world(x, z);
    c.height = y;
    const pace = Math.hypot(v.x, v.z), turn = wrap((pace > LOOKS ? Math.atan2(v.x, v.z) : this.isSteered ? c.heading : Math.atan2(ahead.x, ahead.z)) - c.heading), much = FLY.turns * dt;
    c.heading = wrap(c.heading + Math.max(-much, Math.min(much, turn)));
    c.pitch = down ? 0 : Math.atan2(v.y, Math.max(LOOKS * 2, pace)) * 0.5;
  }

  // ---- Sitting -------------------------------------------------------------------------------------------

  /** It sits, or is about to: near her, where it was told to be, or where there is something for it. */
  private settles(round: Round): void {
    const { c } = this, { dt } = round, sits = SITS.has(c.behaviour);
    this.waits -= dt;
    this.looks -= dt;
    if (this.looks <= 0 && !(this.spot?.eats === true) && (this.starves || !this.follows)) {
      this.looks = SEEKS * (0.7 + 0.6 * this.lot());
      this.goesToEat();
    }
    if (sits && this.spot !== null) {
      this.sat += dt;
      // It has had enough, or has sat there for long enough. Told to stay it stays.
      const isFull = this.spot.eats && c.hunger === 0, hops = !this.spot.eats && !this.stays && this.sat > between(FLY.hops, stableHash(this.n, this.lots, SALT + 2));
      if (!isFull && !hops && (this.spot.eats || !this.stays || this.farFrom(this.own) < FLY.lands[1])) return;
      this.lets();
      this.sat = 0;
      this.lot();
    }
    if (this.spot === null && this.waits <= 0) {
      this.waits = AGAIN;
      this.spot = this.follows ? this.nearHer(round) : this.athome();
      this.sat = 0;
    }
    if (this.spot !== null) this.comesDown(this.spot, round);
    // Nowhere to sit: it stays up.
    else this.flies(this.follows ? this.beside(round) : this.above(), round);
  }

  private goesToEat(): void {
    const { c, o: { insects } } = this, place = insects.table.seeks(c);
    if (place === null) return;
    this.sitsAt(place);
  }

  private sitsAt(place: Place): void {
    const { c, o: { insects } } = this;
    c.hostId = place.id;
    this.spot = { at: place.at, height: place.on?.height ?? insects.sitsOn(place.at), up: place.on?.up ?? UP, eats: true };
    this.sat = 0;
  }

  /** Over that place first, and then down onto it. */
  private comesDown({ at, height, up, eats }: Spot, round: Round): void {
    const { c, v } = this, dx = at.wx - c.at.wx, dy = height - c.height, dz = at.wz - c.at.wz, off = dx * up.x + dy * up.y + dz * up.z, aside = Math.hypot(dx - up.x * off, dy - up.y * off, dz - up.z * off);
    if (c.behaviour === 'land' && Math.hypot(dx, dy, dz) < THERE + FLY.sinks * round.dt) {
      set(v, 0, 0, 0);
      Object.assign(c, { at, height, up, pitch: 0, behaviour: eats ? 'feed' : 'idle', behaviourS: 0 });
      this.sat = 0;
      return;
    }
    const isOver = aside < (c.behaviour === 'land' ? OVER : OVER / 3) && -off < OVER * 1.6;
    this.flies(isOver ? set(to, at.wx, height, at.wz) : set(to, at.wx + up.x * OVER, height + up.y * OVER, at.wz + up.z * OVER), round, 0, isOver);
    if (isOver && c.behaviour !== 'land') {
      c.behaviour = 'land';
      c.behaviourS = 0;
    }
  }

  /** Somewhere near her on what she stands on, or null: there is nowhere just now. */
  private nearHer({ her, length, eye, taken }: Round): Spot | null {
    const { still, insects, country } = this.o, { up, forward } = her, first = this.lot() * Math.PI * 2;
    if (her.mode === 'air') return null;
    const others = taken(this);
    tangent(side, forward, up);
    if (Math.hypot(side.x, side.y, side.z) < 0.1) return null;
    normalize(side);
    for (let i = 0; i < TRIES; i += 1) {
      const turn = i < IN_SIGHT ? between(FLY.sight, this.lot()) * RAD * (this.lot() < 0.5 ? -1 : 1) : first + i * 2.399963, off = between(FLY.lands, this.lot()) + length / 2, s = Math.sin(turn) * off, k = Math.cos(turn) * off;
      // Across her up and that way: the plane she stands in.
      set(on, side.x * k + (up.y * side.z - up.z * side.y) * s, side.y * k + (up.z * side.x - up.x * side.z) * s, side.z * k + (up.x * side.y - up.y * side.x) * s);
      let at = world(her.at.wx + on.x + up.x * THERE * 4, her.at.wz + on.z + up.z * THERE * 4), height = her.height + on.y + up.y * THERE * 4;
      for (let j = 0; j < 4; j += 1) {
        const { distance, normal: n } = still.nearest(at, height, hit);
        at = world(at.wx - n.x * distance, at.wz - n.z * distance);
        height -= n.y * distance;
      }
      const { distance, normal: n, kind } = still.nearest(at, height, hit), isFloor = n.y > FLOOR;
      if (Math.abs(distance) > THERE || n.y < UNDER || kind === 'drop' || !country.isGood(at)) continue;
      if (isFloor) height = insects.sitsOn(at);
      if (Math.hypot(at.wx - her.at.wx, height - her.height, at.wz - her.at.wz) > FLY.leaves * 0.8 || others.some((t) => Math.hypot(t.at.wx - at.wx, t.at.wz - at.wz) < t.length / 2 + APART) || blocks(at, height, this.length / 2, { at: her.at, height: her.height, eye }) > 0) continue;
      return { at, height, up: isFloor ? UP : copy(v3(), n), eats: false };
    }
    return null;
  }

  /** Where it was told to be, or was left. */
  private athome(): Spot {
    const { own, o: { insects } } = this, turn = this.lot() * Math.PI * 2, off = this.stays ? 0 : between(FLY.lands, this.lot()), at = world(own.wx + Math.sin(turn) * off, own.wz + Math.cos(turn) * off);
    return { at, height: insects.sitsOn(at), up: UP, eats: false };
  }
}
