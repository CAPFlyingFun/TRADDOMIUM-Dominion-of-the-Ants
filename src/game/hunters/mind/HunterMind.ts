/**
 * ONE THAT HUNTS OTHER ANIMALS. How it comes near somebody and strikes is its own (`SpiderMind.ts` stalks and leaps, `RunnerMind.ts` strikes along the ground). What is the same for all who hunt is here:
 *
 *   WHY IT HUNTS     it is hungry. Who isn't hungry goes for nobody but for whoever has come into its territory or has given it a reason
 *   WHOM IT TAKES    it looks over everybody it notices, of every kind, and takes the one who is worth most to it: by how gladly it eats that one, how much of her there is, how easy she is and how near (`picks` in `data/habits.json`). A player is
 *                    prey like any other ant, and nothing special. Whether it begins with her at all is decided for the whole meeting (`Mind.wills`)
 *   WHAT IT EATS     somebody small goes along in its jaws, a little aside, and is eaten there, and farther on when somebody comes near. Whoever was bigger it eats where she lies. It stands there for as long as that takes and is less hungry
 *                    for it. Whoever bites it puts an end to the meal
 *   WHOM IT WATCHES  whoever is no prey it turns to for a while, and makes way for her when she comes near, unless she comes slowly and with something it likes (`Mind.isKind`)
 *
 * ONE THAT BELONGS TO SOMEBODY goes for whom it is told to and for whoever bites it, and for nobody else but small prey when it is hungry and nobody needs it (`worthToHer`). Whom it has brought down it leaves for her.
 *
 * THE LENGTHS HERE are a jumping spider's, and everybody else's are so many times as much as they are as many times as long (`big`).
 *
 * Pure. The server runs this file.
 */
import { world, type WorldPoint } from '../../../engine/world/coords';
import { insectParts } from '../../life/names';
import { isOwnName } from '../../tame/contract';
import { fillBy, habitsNamed, isAnt, isFood, MEALS, PICKS, usualMm } from '../../wildlife/habits';
import { clamp } from '../acts';
import { LONG } from '../jumping/plan';
import { daresOf } from './chance';
import type { Doing, Serves, Somebody } from './contract';
import { Mind, paceOf, type Known } from './Mind';
import type { HunterNumbers } from './numbers';

/** s: longer ago than this it has lost sight of somebody. Who has bitten it counts for most for so long, and for something for so long. And who falls so soon after its bite has fallen to it. */
export const LOST = 2.5, ANGRY = 3, MINDS = 8, FELL = 4;
/** cm for one as long as the jumping spider: small prey that sits so much higher or lower than it stands it can't get at. And what flies so high over it nobody can. */
const GETS_AT = 1, FLIES = 2;
/** Somebody who is no prey it looks at from no farther than this share of how far it sees, for so long, and then for so long not, s. Once it looks, that one may be so many times as far off, and out of its sight for so long, s. */
const GAZE = 0.5, GAZES = 3, LOOKS_AWAY = 7, KEEPS_AT = 1.3, BLINKS = 0.8;
/** cm, the same: nearer than this it makes way for her. And so much of that goes straight away from her, against what goes to one side. Whoever brings it something it keeps its eyes on from so many times as far off. */
const CLEAR = 4.5, STRAIGHT = 0.6, EAGER = 2;
/** cm, the same: so near it comes to where somebody has gone down a hole. And cm: when something is in its way no farther from there than this, it is the hole. */
const BEFORE = 2.6, HOLES = 8;
/** cm, the same: so near it stands to somebody big it eats, and so near to where it carries somebody small. s: longer than this it is on its way to neither. */
const TABLE = 1.2, THERE = 0.4, LONG_WAY = 6;
/** cm: so far from where it is to be one that belongs to somebody leaves its meal, when it is needed. */
const NEEDED = 30;
/** So many places it thinks of to carry somebody to. */
const TRIES = 5;

/** What it eats. */
export interface Meal {
  readonly name: string;
  /** Where it goes for that: to where she lies, or to where it carries her. Null: it is there. And how long it has been on its way, s. */
  to: WorldPoint | null;
  walked: number;
  /** So much of its hunger all of it takes away, how long that takes, s, and how much of it is over. */
  readonly fill: number;
  readonly lasts: number;
  eaten: number;
}

export abstract class HunterMind<N extends HunterNumbers = HunterNumbers> extends Mind<N> {
  /** Whom it is after, for how long without having tried anything, s, and how often it has tried. */
  protected prey: Known | null = null;
  protected hunting = 0;
  protected tried = 0;
  /** s left until it comes to itself after a miss. */
  protected missed = 0;
  /** Which way round it goes. */
  protected side: 1 | -1;
  protected meal: Meal | null = null;
  /** Whom it bit last, and when. */
  protected bitWhom = '';
  protected bitAt = -Infinity;
  /** s it has looked at somebody who is no prey. Less than nothing: for so long it doesn't look. */
  private gazes = 0;
  /** So many times as long as the mean jumping spider it is. */
  private readonly big: number;

  constructor(...of: ConstructorParameters<typeof Mind<N>>) {
    super(...of);
    this.big = (of[2] / LONG) * this.size;
    this.side = this.roll() < 0.5 ? 1 : -1;
    const { doing, on = null } = this.seat.now ?? {};
    if (doing === 'eats' && on !== null) this.isAtIt(on);
  }

  override get isAtEase(): boolean {
    return super.isAtEase && this.meal === null && this.missed <= 0;
  }

  protected override forgetsAll(): void {
    if (this.prey !== null) this.lets();
    this.meal = this.carries = null;
  }

  protected override pauses(dt: number): boolean {
    return this.hasMissed(dt);
  }

  // ---- One of hers that has no web -------------------------------------------------------------

  /** Whom it has been told to go for, if that one is there. For those who go after nobody on the ground of their own accord. */
  protected toldOf(): Known | null {
    if (this.seat.serves === undefined) return null;
    for (const all of [this.near, this.small]) for (const k of all) if (this.isShown(k.who.name) && !this.isOn(k) && this.isThere(k)) return k;
    return null;
  }

  /** It walks up to somebody it has been told to go for, until its fangs get there. False: it is near enough, or can't get any nearer, or nobody has told it to. */
  protected walksUpTo(k: Known, gap: number, near: number, wants: number, dt: number): boolean {
    if (gap <= near || !this.isShown(k.who.name)) return false;
    this.begins('walks');
    this.wants = wants;
    return this.tread.walks(k.who.at, wants, this.n.turns, dt);
  }

  // ---- Whom it goes for -----------------------------------------------------------------------

  /** Once in every moment in which nothing holds it. */
  protected picks(): void {
    const { prey, near, small, seat: { serves } } = this;
    if (prey !== null && !this.isThere(prey)) {
      // She isn't there any more. Whom it bit a moment ago it has brought down, unless she has got away down a hole.
      const isDown = !prey.isUnder && this.bitWhom === prey.who.name && this.age - this.bitAt < FELL;
      this.lets();
      if (serves !== undefined) this.stops();
      else if (isDown) this.sitsDownTo(prey);
      else if (prey.who.counts > 0) this.loses(prey);
    }
    let best: Known | null = null, most = 0;
    for (const all of [near, small]) for (const k of all) {
      const worth = this.worthOf(k);
      if (worth <= most) continue;
      most = worth;
      best = k;
    }
    if (best === this.prey) return;
    this.lets();
    if (best === null) return;
    this.stops();
    this.prey = best;
  }

  /** What somebody is worth to it just now. 0: it doesn't go for her. */
  private worthOf(k: Known): number {
    const { big, habits, hunger, counts, seat: { eager = false, serves } } = this, { who, bit, high, far, unseen, bored } = k, isHers = k === this.prey;
    if (unseen > LOST || this.isOn(k) || (who.flies && high > FLIES * big)) return 0;
    const near = (isHers ? PICKS.keeps : 1) / (1 + far / PICKS.near);
    if (serves !== undefined) return this.worthToHer(k, serves) * near;
    // Whoever has bitten it, whatever she is, and however far from its own place that was.
    if (bit < MINDS) return this.answers(k) ? PICKS.minds * (bit < ANGRY ? PICKS.angry : 1) * near : 0;
    if (bored > 0 || !this.isOut || this.fromHome(who.at) > this.n.leash) return 0;
    const wants = Math.max(this.isHungry ? this.foodIn(k) : 0, who.counts > 0 ? this.quarrelWith(k) : 0);
    if (wants <= 0) return 0;
    // Once it is at it, it goes on, though others come to help. It begins with nobody when it is short of breath, and with others only if that is their lot.
    if (!isHers && !eager && (this.breath <= habits.begins.winded || !this.wills(k))) return 0;
    return wants * near * (1 - (1 - PICKS.easy) * Math.min(1, who.counts / counts / daresOf(habits, hunger)));
  }

  /** And to one that belongs to somebody: first whom it is told to go for, then whoever bites it, and then what it eats, when nobody needs it. */
  private worthToHer(k: Known, { foe, isMeek, isFree }: Serves): number {
    const { who, bit, bored } = k;
    // Driven off, or in vain, it gets its breath back and goes for that one again: it was told to.
    if (who.name === foe?.name) return PICKS.minds * PICKS.angry;
    if (bored > 0) return 0;
    if (bit < MINDS && !isMeek) return PICKS.minds;
    if (!isFree || !this.isHungry || who.counts > 0 || this.fromHome(who.at) > this.n.leash || (k !== this.prey && !this.wills(k))) return 0;
    return this.foodIn(k);
  }

  /** What it is worth to it to get at somebody without wanting to eat her. One that was brought for trying out wants an ant before anything. */
  private quarrelWith(k: Known): number {
    if (this.seat.eager === true && isAnt(k.who.what)) return PICKS.angry;
    return this.hasReason(k) || this.intrudes(k) ? PICKS.minds : 0;
  }

  /** What somebody is worth as a meal, 0..1. Of small ones only those that sit where it can get at them. */
  private foodIn({ who: { counts, length, flies }, likes, high }: Known): number {
    if (likes <= 0 || (counts <= 0 && (flies || Math.abs(high) > GETS_AT * this.big))) return 0;
    return likes * Math.min(1, fillBy(this.habits, length, this.long) / this.habits.begins.enough);
  }

  /** Has somebody small noticed in time that it leaps at her? That is a lot for every leap (`runs` in her own row). Whoever is bigger sees to herself. */
  protected isHeardBy({ who: { what, counts } }: Known): boolean {
    return counts > 0 || this.roll() < (habitsNamed(what)?.defends.runs ?? 0);
  }

  /** It is after nobody any more. `bored`: it leaves that one alone for a while. */
  protected lets(bored = false): void {
    if (bored && this.prey !== null) this.prey.bored = this.n.bored;
    this.prey = this.after = this.gone = null;
    this.hunting = this.tried = 0;
  }

  /** Is there no getting at her? It has been at it for too long without having tried anything, or has tried too often, and she does nothing to it. */
  protected isInVain({ bit }: Known): boolean {
    const { n: { patience, tries } } = this;
    return this.hunting > patience || (this.tried >= tries && bit > patience);
  }

  /** Its bite has landed. That is the end of somebody small, and whoever is bigger has to be fought. */
  protected bites(k: Known): void {
    const { who: { name, counts } } = k;
    if (counts <= 0) {
      this.taken.push(name);
      this.lets();
      // One that belongs to somebody is never lost: it stays where it has fallen (`tame/own.ts`).
      if (!isOwnName(name)) this.carriesOff(k.who);
      return;
    }
    this.bitWhom = name;
    this.bitAt = this.age;
    this.strikes(k, 'bite');
  }

  /** It stands there, and looks for whoever that was. */
  protected hasMissed(dt: number): boolean {
    if (this.missed <= 0) return false;
    this.missed -= dt;
    this.eyes = null;
    this.begins('stands');
    this.stays(dt);
    return true;
  }

  // ---- The meal ---------------------------------------------------------------------------------

  /** It has brought somebody down, and eats of her where she lies. */
  protected sitsDownTo({ who: { name, length }, place }: Known): void {
    this.meal = this.mealOf(name, length, place);
  }

  /** It has caught somebody small, and goes a little aside with her. */
  protected carriesOff({ name, what, length }: Pick<Somebody, 'name' | 'what' | 'length'>): void {
    this.carries = { name, what, length };
    this.meal = this.mealOf(name, length, this.aside(this.roll() * Math.PI * 2));
  }

  /** It was at that when it woke up, in the middle of it (`SeatNow`). */
  private isAtIt(on: string): void {
    const what = insectParts(on)?.species ?? on, mm = usualMm(what);
    if (mm === null && !isFood(what)) return;
    // What is no animal fills it (`fillOf`).
    this.meal = this.mealOf(on, mm === null ? Infinity : mm / 10, null);
    this.meal.eaten = this.meal.lasts / 2;
    if (mm !== null && habitsNamed(what)?.kind.danger === 0) this.carries = { name: on, what, length: mm / 10 };
  }

  protected mealOf(name: string, length: number, to: WorldPoint | null): Meal {
    const { habits } = this, fill = fillBy(habits, length, this.long);
    return { name, to, walked: 0, fill, lasts: Math.max(MEALS.least, fill * habits.hunger.takes), eaten: 0 };
  }

  /** Somewhere that way, a little off, though not in a hole and not too far from its own place. */
  private aside(way: number): WorldPoint | null {
    const { tread, n: { leash } } = this, { at: { wx, wz } } = tread, far = this.between(MEALS.aside) * this.size;
    for (let i = 0; i < TRIES; i += 1) {
      const a = way + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * 0.8, x = wx + Math.sin(a) * far, z = wz + Math.cos(a) * far;
      if (!tread.isHole(x, z) && this.fromHome(world(x, z)) < leash) return world(x, z);
    }
    return null;
  }

  /** It eats, or is on its way to where it will. False: there is nothing to eat, or somebody has put an end to that. */
  protected eats(dt: number): boolean {
    const { meal, carries, tread, n, size, big, seat: { serves } } = this, to = serves?.to ?? null, isNeeded = serves !== undefined && !serves.isFree && (serves.foe !== null || (to !== null && Math.hypot(to.wx - tread.at.wx, to.wz - tread.at.wz) > NEEDED));
    if (meal === null) return false;
    if (isNeeded || this.near.some((k) => k.bit < MINDS && k.unseen <= LOST)) {
      this.meal = this.carries = null;
      return false;
    }
    this.eyes = this.after = null;
    if (meal.to === null && carries !== null) {
      const comes = this.nearest();
      if (comes !== null && comes.far < CLEAR * big) {
        meal.to = this.aside(tread.heading + comes.off + Math.PI);
        meal.walked = 0;
      }
    }
    if (meal.to !== null) {
      const far = Math.hypot(meal.to.wx - tread.at.wx, meal.to.wz - tread.at.wz);
      this.begins('walks');
      this.wants = n.walks * size;
      if (far > (carries === null ? TABLE : THERE) * big && (meal.walked += dt) < LONG_WAY && tread.walks(meal.to, this.wants, n.turns, dt)) return true;
      meal.to = null;
      tread.forgets();
    }
    this.begins('stands');
    this.stays(dt);
    this.swallows(meal, dt);
    return true;
  }

  /** So much longer it has been eating. */
  protected swallows(meal: Meal, dt: number): void {
    meal.eaten += dt;
    this.fills((meal.fill * dt) / meal.lasts);
    if (meal.eaten >= meal.lasts) this.meal = this.carries = null;
  }

  /** A hungry one that is about and has found nobody yet is hunting too: it looks for something to eat. */
  protected override get doing(): Doing {
    return this.meal !== null ? 'eats' : this.isHungry && this.isOut && this.on === null ? 'hunts' : super.doing;
  }

  protected override get on(): string | null {
    return this.meal?.name ?? super.on;
  }

  // ---- Between two strikes ----------------------------------------------------------------------------

  /** Round her, sideways and always facing her, and so far off, cm at its mean size. */
  protected goesRound({ who, far, off }: Known, keeps: number, dt: number): void {
    const { n, size, tread, side } = this, x = (who.at.wx - tread.at.wx) / Math.max(0.01, far), z = (who.at.wz - tread.at.wz) / Math.max(0.01, far);
    this.begins('watches');
    tread.turns(tread.heading + off, n.turns, dt);
    const nearer = clamp((far - keeps * size) * 2, -n.backs * size, n.circles * size), round = n.circles * size * side, wx = x * nearer + z * round, wz = z * nearer - x * round, speed = Math.min(n.backs * size, Math.hypot(wx, wz));
    if (tread.goes(wx / speed, wz / speed, speed, dt)) return;
    // Something is in the way on that side.
    this.side = side > 0 ? -1 : 1;
    this.stays(dt);
  }

  // ---- Somebody it was after has gone down a hole --------------------------------------------------

  /** On its way to somebody who is so far off. */
  protected abstract comesUp(far: number): void;

  /** It goes up to where that was, waits there for a while and turns back. False: there is nobody like that. */
  protected follows(dt: number): boolean {
    const { n, big, tread, gone } = this;
    if (gone === null) return false;
    const far = Math.hypot(gone.wx - tread.at.wx, gone.wz - tread.at.wz);
    if (this.lingered > 0 || far < BEFORE * big || (far < HOLES && tread.goesRound)) return this.lingers(dt);
    this.eyes = null;
    this.comesUp(far);
    return tread.walks(gone, this.wants, n.turns, dt) || this.lingers(dt);
  }

  // ---- Somebody who is no prey ----------------------------------------------------------------------

  /** Whoever of those it sees is nearest. */
  protected nearest(): Known | null {
    let best: Known | null = null;
    for (const k of this.near) if (k.unseen < LOST && !this.isOn(k) && (best === null || k.far < best.far)) best = k;
    return best;
  }

  /** It gets clear of somebody right beside it in a way of its own. False: it has none, or there is no need. */
  protected clears(_k: Known, _dt: number): boolean {
    return false;
  }

  /** It turns to look at whoever moves, for a while, and makes way for whoever comes near. False: there is nobody, or it has seen enough of her. */
  protected watches(dt: number): boolean {
    const { n, big, tread } = this, k = this.nearest(), looks = this.gazes > 0, isThere = k !== null && k.far < GAZE * n.sees * (looks ? KEEPS_AT : 1) && k.unseen <= (looks ? BLINKS : 0), isKind = k !== null && this.isKind(k), isClose = k !== null && k.far < CLEAR * big * (isKind ? EAGER : 1);
    if ((this.gazes < 0 && !isClose) || !isThere) {
      this.gazes += this.gazes < 0 ? Math.min(dt, -this.gazes) : -Math.min(dt, this.gazes);
      return false;
    }
    this.gazes = Math.max(0, this.gazes) + dt;
    if (this.gazes > GAZES && !isClose) {
      this.gazes = -LOOKS_AWAY;
      return false;
    }
    this.stops();
    this.eyes = k;
    if (!isKind && this.clears(k, dt)) return true;
    this.begins('watches');
    tread.turns(tread.heading + k.off, n.turns, dt);
    if (isClose && !isKind) this.givesWay(k, dt);
    else this.stays(dt);
    return true;
  }

  /** Out of the line she walks along, to whichever side of it this one is on already, or it would be driven along before her. Round one who stands there, and away from her. */
  private givesWay({ who, far }: Known, dt: number): void {
    const { n, size, tread, side } = this, { going: { x: gx, z: gz } } = who, x = (tread.at.wx - who.at.wx) / Math.max(0.01, far), z = (tread.at.wz - who.at.wz) / Math.max(0.01, far), pace = paceOf(who), walks = pace > 1;
    const k = walks ? (x * gz - z * gx < 0 ? -1 : 1) / pace : side, wx = x * STRAIGHT + (walks ? gz : z) * k, wz = z * STRAIGHT - (walks ? gx : x) * k, long = Math.hypot(wx, wz);
    if (long > 0.01 && tread.goes(wx / long, wz / long, n.backs * size, dt)) return;
    this.side = side > 0 ? -1 : 1;
    this.stays(dt);
  }
}
