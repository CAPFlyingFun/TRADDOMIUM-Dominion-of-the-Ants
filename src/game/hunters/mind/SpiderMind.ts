/**
 * THE JUMPING SPIDER HUNTS. She sees better than anything else of her size, best of all straight ahead. Whom she goes for and why is as with all who hunt (`HunterMind.ts`): flies before anything, when she is hungry. Here is how.
 *
 *   SHE STALKS      nearer and nearer, and close by low and in jerks. When somebody turns round to her or runs she keeps still for a while
 *   THE SIGN        near enough she crouches. A moment before she is off she settles where she will come down, which is where that somebody is just then, and from there on nothing turns her
 *   SHE LEAPS       and bites whoever is where she comes down. Whoever stands in her way is who she comes down on
 *   SHE HAS MISSED  and stands there for a moment with her soft end to whoever got out of the way: that is the time to get at her
 *   SHE IS OFF      again, aside or away, goes round and comes again. She never stays in reach. Every leap takes breath, and without any she staggers
 *
 * SHE KNOWS WHEN TO STOP. She gives up on whoever she can't get at. Badly hurt she springs away, once, and comes back when she has rested. With too many round her she is off as well.
 *
 * WHAT SHE DOES NEXT goes by what is most urgent (`chooses`), and nothing below counts as long as something above it does.
 *
 * Pure. The server runs this file.
 */
import { world } from '../../../engine/world/coords';
import { clamp } from '../acts';
import type { Act } from '../contract';
import { LONG } from '../jumping/plan';
import { RIDE } from '../../control/ride';
import type { Doing, HunterSeat, Reins } from './contract';
import { HunterMind } from './HunterMind';
import { Leap } from './Leap';
import { paceOf, wideOf, type Known } from './Mind';
import { SPIDER, type SpiderNumbers } from './numbers';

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
/** Once she walks toward somebody she does until she is so much nearer than where she would begin to creep, or she would change all the time behind one who walks away. */
const WALKS_ON = 0.85;
/** Questions to the ground in one moment for finding out whether a way is free, and at the very last. And so many it takes to try another way. */
const ASKS = 4, LAST = 8, TRIES = 5;

export class SpiderMind extends HunterMind<SpiderNumbers> {
  /** s left until she may crouch again, and until she may spring aside again. */
  private ready = 0;
  private again = 0;
  /** s she has kept still for somebody, that she goes on all the same, that she has waited for somebody who runs, and that somebody has stood in her way. */
  private still = 0;
  private goesOn = 0;
  private waited = 0;
  private barred = 0;
  /** The leap she is at or about to make: whether it is at somebody, and not only to get clear, whether that one hasn't noticed it in time, whether it is settled where to, whom she has come down on, and whether she has bitten her. */
  private readonly leap: Leap;
  private strikesOut = false;
  private unheard = false;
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
  /** Which of the ways to leap for a player it tries, and whether it is still finding out if that one is free. */
  private hops = 0;
  private isFeeling = false;

  constructor(seat: HunterSeat) {
    super(seat, SPIDER, LONG);
    this.leap = new Leap(this.tread, MIDDLE * this.size);
    this.line = new Leap(this.tread, MIDDLE * this.size);
  }

  // ---- What she does next, the most urgent first ---------------------------------------------------

  protected chooses(dt: number): void {
    this.ready -= dt;
    this.again -= dt;
    this.driven -= dt;
    if ((!this.isReined && this.flees(dt)) || this.staggers(dt) || this.isHung(dt) || this.hasMissed(dt) || (!this.isReined && this.keepsAway(dt)) || this.eats(dt)) return;
    this.picks();
    if (this.prey !== null) this.goesFor(this.prey, dt);
    else if (!this.eats(dt) && !this.goesAlong(dt) && !this.follows(dt) && !this.watches(dt)) this.idles(dt, this.isOut);
  }

  protected get quickest(): number {
    return this.n.hurries;
  }

  override get isAtEase(): boolean {
    return super.isAtEase && this.flights === 0 && this.rests <= 0;
  }

  override get isUnheard(): boolean {
    return this.unheard && (this.act === 'leaps' || this.act === 'lands' || this.act === 'bites');
  }

  protected override get doing(): Doing {
    return this.flights > 0 || this.rests > 0 ? 'flees' : super.doing;
  }

  /** She is after nobody any more. */
  protected override lets(bored = false): void {
    super.lets(bored);
    this.still = this.goesOn = this.waited = this.barred = 0;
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
    if (this.isInVain(k)) {
      this.lets(true);
      return;
    }
    if (!this.isReined && (this.trying >= 0 || this.off || this.isBeset(k)) && this.springs(k, TO_THE_SIDE, this.between(n.springs), dt)) return;
    if (far > n.leaps[1] * size) {
      this.stalks(k, dt);
      return;
    }
    // Somebody who runs she waits for: sooner or later that one stands still.
    const runs = paceOf(who) > n.runs && (this.waited += dt) < n.waits;
    if (this.ready > 0 || runs || !this.isFree(k, dt) || far < n.leaps[0] * size) {
      this.goesRound(k, this.barred > 0 ? n.leaps[1] * KEEPS_OFF : n.keeps, dt);
      this.looksAlong(k, dt);
      return;
    }
    this.begins('watches');
    this.stays(dt);
    if (Math.abs(tread.turns(tread.heading + off, n.turns, dt)) > FACES) return;
    this.waited = 0;
    if (!this.hasBreath(this.attack('bite').costs)) return;
    this.settled = false;
    this.begins('crouches');
  }

  /** Is somebody at her side, where her fangs don't get her? The one she is after she can turn to, so for that one she isn't off as soon, and never for a fly. */
  private isBeset(prey: Known): boolean {
    const beside = BESIDE * this.size;
    if (this.again > 0) return false;
    if (prey.who.counts > 0 && prey.far < beside && Math.abs(prey.off) > ASIDE && this.again <= -this.n.again) return true;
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
    this.comesUp(far);
    // To where somebody is going, and not to where she is, or the spider would always come too late.
    const soon = isFar ? Math.min(MEETS, far / (this.wants + paceOf(who) + 1)) : 0;
    if (!tread.walks(world(who.at.wx + who.going.x * soon, who.at.wz + who.going.z * soon), this.wants, n.turns, dt)) this.lets(true);
  }

  /** Is that so far off that she walks there, and doesn't creep yet? */
  private isFar(far: number): boolean {
    return far > this.n.sneaks * this.size * (this.act === 'walks' ? WALKS_ON : 1);
  }

  /** She is on her way to somebody, on her feet or creeping. */
  protected comesUp(far: number): void {
    const { n, size } = this, isFar = this.isFar(far);
    this.begins(isFar ? 'walks' : 'creeps');
    this.wants = (isFar ? n.hurries : n.creeps) * size;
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
    else if (this.act === 'bites') this.sinksIn(dt);
    else if (this.caught === null) this.stays(dt);
    else {
      this.getsAt(this.caught, dt);
      if (this.since >= this.n.seizes * this.lasts) this.begins('bites');
    }
  }

  private crouches(dt: number): void {
    const { n, tread, size, prey, leap } = this;
    this.stays(dt);
    if (prey === null || !this.isThere(prey)) this.givesUp();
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

  /** Her fangs go in. */
  private sinksIn(dt: number): void {
    const { caught, n, size } = this;
    if (caught === null || this.hasBitten) this.stays(dt);
    else this.getsAt(caught, dt);
    if (caught === null || this.hasBitten || this.since < n.bites * this.lasts) return;
    this.hasBitten = true;
    this.holds = null;
    if (this.isThere(caught) && this.gapOf(caught) <= n.grasp * size * 1.6) this.bites(caught);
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
      if (leap.free !== true || !this.spends(this.attack('bite').costs)) this.givesUp();
      else {
        this.hunting = this.barred = 0;
        this.tried += 1;
        this.unheard = this.prey !== null && !this.isHeardBy(this.prey);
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
    for (const all of [this.near, this.small]) for (const k of all) {
      const gap = this.isInReach(k) ? this.gapOf(k) : Infinity;
      if (gap >= least) continue;
      least = gap;
      this.caught = this.eyes = k;
      this.holds = k.who.name;
    }
  }

  /** Where a player wants her to: as far as she may, and else less far, wherever she can come down. */
  protected override leapsFor(r: Reins, dt: number): boolean {
    const { leap, tread, size, n } = this, { at } = tread, way = r.speed > 0 ? Math.atan2(r.x, r.z) : tread.heading;
    if (this.breath * this.seat.stats.stamina < n.spring) {
      r.says = 'It’s out of breath';
      return false;
    }
    for (; this.hops < RIDE.leaps.length; this.hops += 1) {
      if (!this.isFeeling) {
        const far = RIDE.leaps[this.hops] * n.leaps[1] * r.light;
        if (!leap.lays(at.wx + Math.sin(way) * far * size, at.wz + Math.cos(way) * far * size, clamp(n.rises * far, LOW, HIGH) * size)) continue;
      }
      leap.feels(LAST);
      this.isFeeling = leap.free === null;
      if (this.isFeeling) {
        this.begins('watches');
        this.stays(dt);
        return true;
      }
      if (leap.free !== true) continue;
      this.hops = 0;
      r.leaps = false;
      this.spends(n.spring);
      this.takesOff(false);
      return true;
    }
    this.hops = 0;
    r.says = 'No room to leap there';
    return false;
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
      this.isStartledBy(from);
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

  protected override clears(k: Known, dt: number): boolean {
    return (this.trying >= 0 || (this.again <= 0 && k.far < BESIDE * this.size)) && this.springs(k, TO_THE_SIDE, this.n.springs[0], dt);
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
}
