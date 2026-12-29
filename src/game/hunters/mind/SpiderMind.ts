/**
 * THE JUMPING SPIDER HUNTS. She sees better than anything else of her size, best of all straight ahead, and she goes for whoever is smaller than she is or about as strong.
 *
 *   SHE STALKS      nearer and nearer, and close by low and in jerks. When somebody turns round to her or runs she keeps still for a while
 *   THE SIGN        near enough she crouches. A moment before she is off she settles where she will come down, which is where that somebody is just then, and from there on nothing turns her
 *   SHE LEAPS       and bites whoever is where she comes down. Whoever stands in her way is who she comes down on
 *   SHE HAS MISSED  and stands there for a moment with her soft end to whoever got out of the way: that is the time to get at her
 *   SHE IS OFF      again, aside or away, goes round and comes again. She never stays in reach. Every leap takes breath, and without any she staggers
 *
 * SHE DOESN'T GO FOR EVERYBODY. Whether she does is decided once for every meeting (`Mind.wills`), and mostly she doesn't. Then she turns to whoever that is, watches her, keeps a little out of her way and lets her pass.
 *
 * SHE KNOWS WHEN TO STOP. She goes for nobody who is much stronger, or in company, or too far from her own place, and gives up on whoever she can't get at. Badly hurt she springs away, once, and comes back when she has rested. With too many
 * round her she is off as well.
 *
 * WHAT SHE DOES NEXT goes by what is most urgent (`chooses`), and nothing below counts as long as something above it does.
 *
 * Pure. The server runs this file.
 */
import { world } from '../../../engine/world/coords';
import { clamp } from '../acts';
import type { Act } from '../contract';
import { LONG } from '../spider/plan';
import type { HunterSeat, Somebody } from './contract';
import { Leap } from './Leap';
import { Mind, wideOf, type Known } from './Mind';
import { attackOf, SPIDER, type SpiderNumbers } from './numbers';

/** At her mean size, cm: how far ahead of her middle her fangs go in (`JAWS` in `../places.ts`, as far as they get in `bites`), how high over her feet the middle of her body is, and how near to her middle somebody is right beside her. */
const JAWS = 0.65, MIDDLE = 0.24, BESIDE = 1.35;
/** cm/s at her mean size: so quickly she gets her fangs to whoever she has caught a little beside them. */
const REACHES = 2;
/** Radians: she faces somebody; somebody is at her side and not before her; and somebody she was crouching for has got too far round. */
const FACES = 0.35, ASIDE = 1, ASKEW = 1.1;
/** The least and the most she rises in a leap, cm at her mean size. */
const LOW = 0.3, HIGH = 1.4;
/** cm at her mean size: whoever stands so much higher or lower than where she would come down she doesn't get, and over whoever is so high up in the air she passes under. */
const LEVEL = 0.8, OVER = 0.5;
/** Which ways she tries when she springs, radians from straight away from somebody: aside, and as far away as she can get. */
const TO_THE_SIDE = [1.25, -1.25, 0.8, -0.8, 1.7, -1.7, 0.3, 2.3] as const, AWAY = [0, 0.5, -0.5, 1, -1, 1.5, -1.5] as const;
/** In the air she turns the way she leaps, radians a second. */
const TURNS_ALOFT = 9;
/** Somebody looks that way, as a cosine. s: having kept still for her the spider goes on for so long, whatever she does; and so far ahead she reckons with where somebody is going. */
const LOOKS = 0.6, GOES_ON = 1.6, MEETS = 2.5;
/** s: a way she has found free is free for so long. And for so long she waits for one who stands in it, and then she takes that one. Meanwhile she keeps off by so much of the farthest she leaps: nearer there are more of them. */
const GOOD = 0.35, WAITS = 1.4, KEEPS_OFF = 0.9;
/** s: longer ago than this she has lost sight of somebody. Who has bitten her counts for most for so long, and for something for so long. And who falls so soon after her bite has fallen to it. */
const LOST = 2.5, ANGRY = 3, MINDS = 8, FELL = 4;
/** Somebody who is no prey she looks at from no farther than this, cm, for so long, and then for so long not, s. Once she looks, that one may be so many times as far off, and out of her sight for so long, s. */
const GAZE = 14, GAZES = 3, LOOKS_AWAY = 7, KEEPS_AT = 1.3, BLINKS = 0.8;
/** cm at her mean size: nearer than this she makes way for her. And so much of that goes straight away from her, against what goes to one side. */
const CLEAR = 4.5, STRAIGHT = 0.6;
/** cm at her mean size: so near she comes to where somebody has gone down a hole. And cm: when something is in her way no farther from there than this, it is the hole. */
const BEFORE = 2.6, HOLES = 8;
/** Once she walks toward somebody she does until she is so much nearer than where she would begin to creep, or she would change all the time behind one who walks away. */
const WALKS_ON = 0.85;
/** Questions to the ground in one moment for finding out whether a way is free, and at the very last. And so many it takes to try another way. */
const ASKS = 4, LAST = 8, TRIES = 5;

const paceOf = ({ going: { x, z } }: Somebody): number => Math.hypot(x, z);

export class SpiderMind extends Mind<SpiderNumbers> {
  /** Whom she hunts, for how long without a leap, s, and how often she has leapt at her. */
  private prey: Known | null = null;
  private hunting = 0;
  private leapt = 0;
  /** s left until she comes to herself after a miss, until she may crouch again, and until she may spring aside again. */
  private missed = 0;
  private ready = 0;
  private again = 0;
  /** s she has kept still for somebody, that she goes on all the same, that she has waited for somebody who runs, and that somebody has stood in her way. */
  private still = 0;
  private goesOn = 0;
  private waited = 0;
  private barred = 0;
  /** Which way round she goes. */
  private side: 1 | -1;
  /** The leap she is at or about to make: whether it is at somebody, and not only to get clear, whether it is settled where to, whom she has come down on, and whether she has bitten her. */
  private readonly leap: Leap;
  private strikesOut = false;
  private settled = false;
  private caught: Known | null = null;
  private hasBitten = false;
  /** The way to her prey as it is just now, felt while she goes round; how it was found to be the last time, and how long ago that was, s. */
  private readonly line: Leap;
  private wasFree = false;
  private felt = GOOD;
  /** Which of the ways to spring she tries next, and how far, cm. -1: she isn't looking for one. */
  private trying = -1;
  private far = 0;
  /** She has bitten somebody, and is off at once. */
  private off = false;
  /** Springs left to get away with, and s left that she rests after that, and until too many can drive her off again. `beaten`: she has broken off for being hurt, which she does once. */
  private flights = 0;
  private rests = 0;
  private driven = 0;
  private beaten = false;
  /** Whom she bit last, how long ago, s, and s left that she has had enough. */
  private bitWhom = '';
  private bitAgo = Infinity;
  private fed = 0;
  /** s she has looked at somebody who is no prey. Less than nothing: for so long she doesn't look. */
  private gazes = 0;

  constructor(seat: HunterSeat) {
    super(seat, SPIDER.mind, LONG);
    this.side = this.roll() < 0.5 ? 1 : -1;
    this.leap = new Leap(this.tread, MIDDLE * this.size);
    this.line = new Leap(this.tread, MIDDLE * this.size);
  }

  // ---- What she does next, the most urgent first ---------------------------------------------------

  protected chooses(dt: number): void {
    this.ready -= dt;
    this.again -= dt;
    this.driven -= dt;
    this.fed -= dt;
    this.bitAgo += dt;
    if (this.flees(dt) || this.staggers(dt) || this.isHung(dt) || this.hasMissed(dt) || this.keepsAway(dt)) return;
    this.picks();
    if (this.prey !== null) this.goesFor(this.prey, dt);
    else if (!this.follows(dt) && !this.watches(dt)) this.idles(dt, this.around.light >= this.n.hunts);
  }

  /** She stands there, and looks for whoever that was. */
  private hasMissed(dt: number): boolean {
    if (this.missed <= 0) return false;
    this.missed -= dt;
    this.eyes = null;
    this.begins('stands');
    this.stays(dt);
    return true;
  }

  // ---- Whom she goes for ------------------------------------------------------------------------------

  private picks(): void {
    const { near, n, prey } = this;
    if (prey !== null && !near.includes(prey)) {
      // She isn't there any more. Whom the spider bit a moment ago she has brought down.
      if (this.bitWhom === prey.who.name && this.bitAgo < FELL) this.fed = n.fed;
      this.lets();
      this.loses(prey);
    }
    let best: Known | null = null, least = Infinity;
    for (const k of near) {
      if (!this.isPrey(k)) continue;
      const counts = k.far - (k === this.prey ? 3 : 0) - (k.bit < ANGRY ? 4 : 0);
      if (counts >= least) continue;
      least = counts;
      best = k;
    }
    if (best === this.prey) return;
    this.lets();
    if (best === null) return;
    this.stops();
    this.prey = best;
  }

  /** Would she go for her? */
  private isPrey(k: Known): boolean {
    const { n, size, seat: { at: home, eager = false }, around: { light } } = this, { who, bit, high, unseen, bored } = k;
    if (unseen > LOST || this.isOn(k) || (who.flies && high > 2 * size) || Math.hypot(who.at.wx - home.wx, who.at.wz - home.wz) > n.leash) return false;
    // Whoever has bitten her, whatever she is.
    if (bit < MINDS) return true;
    if (bored > 0 || this.fed > 0 || (light < n.hunts && !eager)) return false;
    // Once she is at it she goes on, though others come to help. She begins with nobody when she is short of breath, with nobody who is too strong or in company, and with others only if that is their lot.
    return k === this.prey || eager || (this.breath > 0.5 && who.counts <= n.dares * this.counts && this.companyOf(k, n.beside) <= n.company * this.counts && this.wills(k));
  }

  /** She is after nobody any more. `bored`: she leaves that one alone for a while. */
  private lets(bored = false): void {
    if (bored && this.prey !== null) this.prey.bored = this.n.bored;
    this.prey = this.after = this.gone = null;
    this.hunting = this.leapt = this.still = this.goesOn = this.waited = this.barred = 0;
    this.trying = -1;
    this.off = false;
    this.looksAnew();
  }

  protected isBitten(): void {
    // Somebody comes after her while she rests. A few of those bites, and she fights again.
    if (this.flights === 0) this.rests -= this.n.pauses / 3;
  }

  // ---- The hunt ------------------------------------------------------------------------------------------

  private goesFor(k: Known, dt: number): void {
    const { n, size, tread } = this, { far, off, who } = k;
    this.eyes = k;
    this.after = who.name;
    this.hunting += dt;
    // There is no getting at her, and she does nothing to the spider.
    if (this.hunting > n.patience || (this.leapt >= n.tries && k.bit > n.patience)) {
      this.lets(true);
      return;
    }
    if ((this.trying >= 0 || this.off || this.isBeset(k)) && this.springs(k, TO_THE_SIDE, this.between(n.springs), dt)) return;
    if (far > n.leaps[1] * size) {
      this.stalks(k, dt);
      return;
    }
    // Somebody who runs she waits for: sooner or later that one stands still.
    const runs = paceOf(who) > n.runs && (this.waited += dt) < n.waits;
    if (this.ready > 0 || runs || !this.isFree(k, dt) || far < n.leaps[0] * size) {
      this.circles(k, dt);
      this.looksAlong(k, dt);
      return;
    }
    this.begins('watches');
    this.stays(dt);
    if (Math.abs(tread.turns(tread.heading + off, n.turns, dt)) > FACES) return;
    this.waited = 0;
    if (!this.hasBreath(attackOf(this.species, 'bite').costs)) return;
    this.settled = false;
    this.begins('crouches');
  }

  /** Is somebody at her side, where her fangs don't get her? The one she is after she can turn to, so for that one she isn't off as soon. */
  private isBeset(prey: Known): boolean {
    const beside = BESIDE * this.size;
    if (this.again > 0) return false;
    if (prey.far < beside && Math.abs(prey.off) > ASIDE && this.again <= -this.n.again) return true;
    return this.near.some((k) => k !== prey && k.far < beside && !this.isOn(k));
  }

  /** Nearer: on her feet while it is far, and from there on low and in jerks. She keeps still for whoever turns round to her or runs. */
  private stalks({ who, far }: Known, dt: number): void {
    const { n, tread } = this, x = tread.at.wx - who.at.wx, z = tread.at.wz - who.at.wz, looks = (x * who.faces.x + z * who.faces.z) / Math.max(0.01, far) > LOOKS, isFar = this.isFar(far);
    const startles = !isFar && this.goesOn <= 0 && (looks || paceOf(who) > n.runs);
    this.goesOn -= dt;
    if (startles || this.still > 0) {
      this.still += dt;
      // For half as long in any case, or she would twitch whenever somebody turns about.
      if (this.still < (startles ? n.freezes : n.freezes / 2)) {
        this.begins('watches');
        tread.turns(Math.atan2(-x, -z), n.turns, dt);
        this.stays(dt);
        return;
      }
      this.still = 0;
      this.goesOn = GOES_ON;
    }
    this.comesUp(isFar);
    // To where somebody is going, and not to where she is, or the spider would always come too late.
    const soon = isFar ? Math.min(MEETS, far / (this.wants + paceOf(who) + 1)) : 0;
    if (!tread.walks(world(who.at.wx + who.going.x * soon, who.at.wz + who.going.z * soon), this.wants, n.turns, dt)) this.lets(true);
  }

  /** Is that so far off that she walks there, and doesn't creep yet? */
  private isFar(far: number): boolean {
    return far > this.n.sneaks * this.size * (this.act === 'walks' ? WALKS_ON : 1);
  }

  /** She is on her way to somebody, on her feet or creeping. */
  private comesUp(isFar: boolean): void {
    const { n, size } = this;
    this.begins(isFar ? 'walks' : 'creeps');
    this.wants = (isFar ? n.hurries : n.creeps) * size;
  }

  /** Whoever she was after has gone down a hole, or is no more. She goes up to where that was, waits there for a while and turns back. False: there is nobody like that. */
  private follows(dt: number): boolean {
    const { n, size, tread, gone } = this;
    if (gone === null) return false;
    const far = Math.hypot(gone.wx - tread.at.wx, gone.wz - tread.at.wz);
    if (this.lingered > 0 || far < BEFORE * size || (far < HOLES && tread.goesRound)) return this.lingers(dt);
    this.eyes = null;
    this.comesUp(this.isFar(far));
    return tread.walks(gone, this.wants, n.turns, dt) || this.lingers(dt);
  }

  /** Round her, sideways and always facing her, and not too near. */
  private circles({ who, far, off }: Known, dt: number): void {
    const { n, size, tread, side } = this, keeps = this.barred > 0 ? n.leaps[1] * KEEPS_OFF : n.keeps, x = (who.at.wx - tread.at.wx) / Math.max(0.01, far), z = (who.at.wz - tread.at.wz) / Math.max(0.01, far);
    this.begins('watches');
    tread.turns(tread.heading + off, n.turns, dt);
    const nearer = clamp((far - keeps * size) * 2, -n.backs * size, n.circles * size), round = n.circles * size * side, wx = x * nearer + z * round, wz = z * nearer - x * round, speed = Math.min(n.backs * size, Math.hypot(wx, wz));
    if (tread.goes(wx / speed, wz / speed, speed, dt)) return;
    // Something is in the way on that side.
    this.side = side > 0 ? -1 : 1;
    this.stays(dt);
  }

  /** Is the way to her free, for a leap, as far as she knows? Somebody who stands in it is waited for, and after a while taken instead. */
  private isFree(k: Known, dt: number): boolean {
    const isBarred = this.firstOn(k) !== null;
    this.barred = Math.max(0, this.barred + (isBarred ? dt : -dt));
    return (this.line.free ?? this.wasFree) && (!isBarred || this.barred > WAITS);
  }

  /** She finds that out while she goes round, a little at a time, and how it was is good for a moment. She begins with it anew when there are questions left for that, and after a while in any case. */
  private looksAlong(k: Known, dt: number): void {
    const { line, tread } = this;
    this.felt += dt;
    if (line.free !== null && this.felt > (tread.left >= TRIES ? GOOD : 2 * GOOD)) {
      this.wasFree = line.free;
      this.felt = 0;
      this.laysAt(line, k, k.far);
    }
    line.feels(ASKS);
  }

  /** What she knew of the way is good no longer. */
  private looksAnew(): void {
    this.line.free = this.wasFree = false;
    this.felt = GOOD;
  }

  /** A leap that way, to have her jaws where somebody is so far off. False: there she couldn't come down, or wouldn't get at her. */
  private laysAt(leap: Leap, { who, far }: Known, stands: number): boolean {
    const { tread: { at }, size, n } = this, long = Math.max(0.3, stands / size - JAWS) * size, share = long / Math.max(0.01, far);
    if (leap.lays(at.wx + (who.at.wx - at.wx) * share, at.wz + (who.at.wz - at.wz) * share, clamp((n.rises * long) / size, LOW, HIGH) * size) && Math.abs(who.height - leap.to.y) < LEVEL * size) return true;
    leap.free = false;
    return false;
  }

  /** How far off the first one is who stands between the spider and that one, or null: nobody does. */
  private firstOn({ who, far }: Known): number | null {
    const { tread: { at } } = this;
    return this.firstIn((who.at.wx - at.wx) / Math.max(0.01, far), (who.at.wz - at.wz) / Math.max(0.01, far), far - 0.1 * this.size, who.name);
  }

  /** How far off the first one is who stands in a line from here, so far, one long, or null. */
  private firstIn(x: number, z: number, long: number, but = ''): number | null {
    const { near, tread: { at }, n, size } = this;
    let first: number | null = null;
    for (const k of near) {
      if (k.who.name === but || !this.isInReach(k)) continue;
      const dx = k.who.at.wx - at.wx, dz = k.who.at.wz - at.wz, on = dx * x + dz * z;
      if (on > 0.2 * size && on < (first ?? long) && Math.abs(dx * z - dz * x) < n.lane * size + wideOf(k.who)) first = on;
    }
    return first;
  }

  /** Can she come down on her at all? Not on one who is on her back or up on her wings. */
  private isInReach(k: Known): boolean {
    return !this.isOn(k) && !(k.who.flies && k.high > OVER * this.size);
  }

  // ---- The leap --------------------------------------------------------------------------------------------

  protected during(dt: number): void {
    if (this.act === 'crouches') this.crouches(dt);
    else if (this.act === 'leaps') this.leaps(dt);
    else if (this.act === 'bites') this.bites(dt);
    else if (this.caught === null) this.stays(dt);
    else {
      this.getsAt(this.caught, dt);
      if (this.since >= this.n.seizes * this.lasts) this.begins('bites');
    }
  }

  private crouches(dt: number): void {
    const { n, tread, size, prey, leap } = this;
    this.stays(dt);
    if (prey === null || !this.near.includes(prey)) this.givesUp();
    else if (this.settled) {
      leap.feels(ASKS);
      if (leap.free === false) this.givesUp();
    } else {
      tread.turns(tread.heading + prey.off, n.steadies, dt);
      if (this.since < this.lasts - n.fixes) return;
      // This is the moment. Where somebody is now is where the spider will come down, and with another one between them, on that one.
      this.settled = true;
      if (Math.abs(prey.off) > ASKEW || prey.far > n.leaps[1] * size * 1.3 || !this.laysAt(leap, prey, this.firstOn(prey) ?? prey.far)) this.givesUp();
    }
  }

  /** She doesn't leap after all, and tries it from the other side. */
  private givesUp(): void {
    this.ready = 0.5;
    this.side = this.side > 0 ? -1 : 1;
    this.looksAnew();
    this.begins('watches');
  }

  private takesOff(strikesOut: boolean): void {
    this.strikesOut = strikesOut;
    this.hasBitten = false;
    this.caught = null;
    this.aloft = true;
    this.leap.starts();
    this.begins('leaps');
  }

  private leaps(dt: number): void {
    const { leap, tread, size, lasts } = this, along = Math.min(1, this.since / lasts), { left } = leap;
    if (this.strikesOut && left > 0.05) {
      // Has somebody got in her way since? Then she comes down on that one. She never turns for it. Whoever is up in the air just then she passes under.
      const first = this.firstIn((leap.to.x - tread.at.wx) / left, (leap.to.z - tread.at.wz) / left, left + JAWS * size);
      if (first !== null && first - JAWS * size < left - 0.05) leap.endsAfter(along, Math.max(0.05, first - JAWS * size));
    }
    tread.turns(leap.way, TURNS_ALOFT, dt);
    leap.flies(along, dt);
    this.wants = tread.pace;
  }

  /** Whoever she has caught is under her claws, and not yet before her fangs: that little she turns and shifts. */
  private getsAt({ far, off }: Known, dt: number): void {
    const { tread, n, size } = this, by = far - JAWS * size, k = by < 0 ? -1 : 1;
    tread.turns(tread.heading + off, n.turns, dt);
    if (Math.abs(by) < 0.02 * size || !tread.goes(k * Math.sin(tread.heading), k * Math.cos(tread.heading), Math.min(REACHES * size, Math.abs(by) / dt), dt, true)) this.stays(dt);
  }

  private bites(dt: number): void {
    const { caught, n, size } = this;
    if (caught === null || this.hasBitten) this.stays(dt);
    else this.getsAt(caught, dt);
    if (caught === null || this.hasBitten || this.since < n.bites * this.lasts) return;
    this.hasBitten = true;
    this.holds = null;
    if (!this.near.includes(caught) || this.gapOf(caught) > n.grasp * size * 1.6) return;
    this.bitWhom = caught.who.name;
    this.bitAgo = 0;
    this.strikes(caught, 'bite');
  }

  /** How far somebody is from her jaws, cm, from skin to skin. */
  private gapOf({ who, high }: Known): number {
    const { tread: { at, heading }, size } = this, x = who.at.wx - at.wx - Math.sin(heading) * JAWS * size, z = who.at.wz - at.wz - Math.cos(heading) * JAWS * size;
    return Math.hypot(x, Math.max(0, Math.abs(high) - OVER * size) * 3, z) - wideOf(who);
  }

  protected ends(act: Act): void {
    const { n, leap } = this;
    if (act === 'crouches') {
      leap.feels(LAST);
      if (leap.free !== true || !this.spends(attackOf(this.species, 'bite').costs)) this.givesUp();
      else {
        this.hunting = this.barred = 0;
        this.leapt += 1;
        this.takesOff(true);
      }
    } else if (act === 'leaps') {
      this.aloft = false;
      this.looksAnew();
      if (this.strikesOut && !this.isDead) this.catches();
      this.begins('lands');
    } else if (act === 'lands') {
      if (this.strikesOut) this.missed = this.between(n.misses);
      else this.ready = this.between(n.ready);
    } else if (act === 'bites') {
      this.caught = this.holds = null;
      this.off = true;
    }
  }

  /** Who is where she has come down? The nearest to her jaws. */
  private catches(): void {
    let least = this.n.grasp * this.size;
    for (const k of this.near) {
      const gap = this.isInReach(k) ? this.gapOf(k) : Infinity;
      if (gap >= least) continue;
      least = gap;
      this.caught = this.eyes = k;
      this.holds = k.who.name;
    }
  }

  // ---- To get clear --------------------------------------------------------------------------------------------

  /** Off, away from that one. She looks for a place to spring to, one after another, and stands there meanwhile. False: there is none, or she hasn't the breath for it. */
  private springs(from: Known, ways: readonly number[], far: number, dt: number): boolean {
    const { leap, tread, size, n, seat: { at: home } } = this, { at } = tread;
    if (this.trying < 0) {
      if (!this.hasBreath(n.spring)) return false;
      this.trying = 0;
      this.far = far * size;
      leap.free = false;
    }
    if (leap.free === null) leap.feels(ASKS);
    while (leap.free === false && this.trying < ways.length && tread.left >= TRIES) {
      const way = Math.atan2(at.wx - from.who.at.wx, at.wz - from.who.at.wz) + ways[this.trying] * this.side, x = at.wx + Math.sin(way) * this.far, z = at.wz + Math.cos(way) * this.far;
      this.trying += 1;
      if (Math.hypot(x - home.wx, z - home.wz) > n.leash || this.near.some(({ who }) => Math.hypot(who.at.wx - x, who.at.wz - z) < 1.8 * size)) continue;
      if (leap.lays(x, z, clamp((n.rises * this.far) / size, LOW, HIGH) * size)) leap.feels(ASKS);
    }
    if (leap.free === true) {
      this.spends(n.spring);
      this.side = this.roll() < 0.5 ? 1 : -1;
      this.takesOff(false);
    } else if (leap.free === null || this.trying < ways.length) {
      this.begins('watches');
      this.stays(dt);
      return true;
    }
    this.trying = -1;
    this.off = false;
    this.again = n.again;
    return this.aloft;
  }

  /** Badly hurt, once, or with too many round her, she is off, with several leaps one after another. */
  private flees(dt: number): boolean {
    const { n, size } = this;
    if (this.flights === 0) {
      if (!this.beaten && this.health <= n.hurt) this.beaten = true;
      else if (this.driven <= 0 && this.roundIt(n.rounds * size) > n.crowd * this.counts) {
        this.driven = n.back;
        // From now on she leaves them all alone, whoever doesn't come after her.
        for (const k of this.near) k.bored = Math.max(k.bored, n.wary);
      } else return false;
      this.flights = n.flight;
      this.rests = n.pauses;
      this.lets();
    }
    const from = this.nearest();
    this.eyes = from;
    if (from !== null && !this.spent && this.springs(from, AWAY, n.springs[1] * 1.1, dt)) {
      if (this.aloft) this.flights -= 1;
      return true;
    }
    this.flights = 0;
    return false;
  }

  /** Whoever of those she sees is nearest. */
  private nearest(): Known | null {
    let best: Known | null = null;
    for (const k of this.near) if (k.unseen < LOST && !this.isOn(k) && (best === null || k.far < best.far)) best = k;
    return best;
  }

  /** She has got away, and rests until she has some breath again. Whoever comes after her she gets away from once more. False: she has rested, and comes back. */
  private keepsAway(dt: number): boolean {
    const { n, size, tread } = this;
    if (this.rests <= 0) return false;
    this.rests -= dt;
    if (this.rests <= 0 && this.breath < n.rested) this.rests = dt;
    const k = this.eyes = this.nearest();
    if (k !== null && (this.trying >= 0 || (this.again <= 0 && k.far < 2.6 * size)) && this.springs(k, AWAY, n.springs[1], dt)) return true;
    this.begins('watches');
    if (k !== null) tread.turns(tread.heading + k.off, n.turns, dt);
    this.stays(dt);
    return true;
  }

  // ---- Somebody who is no prey --------------------------------------------------------------------------------

  /** She turns to look at whoever moves, for a while, and makes way for whoever comes near. False: there is nobody, or she has seen enough of her. */
  private watches(dt: number): boolean {
    const { n, size, tread } = this, k = this.nearest(), looks = this.gazes > 0, isThere = k !== null && k.far < GAZE * (looks ? KEEPS_AT : 1) && k.unseen <= (looks ? BLINKS : 0), isClose = k !== null && k.far < CLEAR * size;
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
    if ((this.trying >= 0 || (this.again <= 0 && k.far < BESIDE * size)) && this.springs(k, TO_THE_SIDE, n.springs[0], dt)) return true;
    this.begins('watches');
    tread.turns(tread.heading + k.off, n.turns, dt);
    if (isClose) this.givesWay(k, dt);
    else this.stays(dt);
    return true;
  }

  /** Out of the line she walks along, to whichever side of it the spider is on already, or she would be driven along before her. Round one who stands there, and away from her. */
  private givesWay({ who, far }: Known, dt: number): void {
    const { n, size, tread, side } = this, { going: { x: gx, z: gz } } = who, x = (tread.at.wx - who.at.wx) / Math.max(0.01, far), z = (tread.at.wz - who.at.wz) / Math.max(0.01, far), pace = paceOf(who), walks = pace > 1;
    const k = walks ? (x * gz - z * gx < 0 ? -1 : 1) / pace : side, wx = x * STRAIGHT + (walks ? gz : z) * k, wz = z * STRAIGHT - (walks ? gx : x) * k, long = Math.hypot(wx, wz);
    if (long > 0.01 && tread.goes(wx / long, wz / long, n.backs * size, dt)) return;
    this.side = side > 0 ? -1 : 1;
    this.stays(dt);
  }
}
