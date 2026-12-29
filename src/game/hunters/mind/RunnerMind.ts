/**
 * ONE THAT RUNS ITS PREY DOWN, as wolf spiders do, and the cane spider when she is hungry.
 *
 *   IT RUNS          straight at whoever it has picked, to where that one is going, and faster than she is. That takes its breath. It gives up when it has none left for its charge, when it has run for long enough (`patience`), and when
 *                    she is too far from its own place (`leash`)
 *   THE SIGN         near enough it stops short and gets up high (`sign`). It turns after her all the while, but for the last moment
 *   IT RUSHES        at her, faster than anybody runs (`rush`). It bends after her, but only a little: whoever is out of its line in time is missed. The first one it meets is the one it gets
 *   IT HAS HER       and holds her until its fangs have gone in. Then it stands there for a moment, as it does when it has met nobody: that is the time to get at it
 *
 * IT KNOWS WHEN TO STOP. Badly hurt, with too many round it, or now and then as soon as somebody bites it (`runs` in its row) it runs away, and rests until it has its breath back.
 *
 * Which acts of its body its sign and its rush are its own numbers say. IT HAS NO BODY IN THE GAME YET: its numbers are in `data/hunters-next.json`, and nobody makes one but the tests.
 *
 * Pure. The server runs this file.
 */
import { world } from '../../../engine/world/coords';
import { v3 } from '../../vec';
import { ramp } from '../acts';
import type { Act } from '../contract';
import type { Doing } from './contract';
import { HunterMind } from './HunterMind';
import { wideOf, type Known } from './Mind';
import type { RunnerNumbers } from './numbers';

/** Radians: it faces somebody; somebody has got too far round while it gave its sign; and somebody is so far to one side that it doesn't bend after her any more. */
const FACES = 0.3, ASKEW = 0.9, PAST = 1.2;
/** Somebody can have got so many times as far off as it gives its sign from, and it is off all the same. */
const FARTHER = 1.6;
/** cm at its mean size: whoever is so much higher or lower than it stands it runs under or past. */
const OVER = 1.2;
/** s: so far ahead it reckons with where somebody is going. */
const MEETS = 2;
/** cm: to get away it runs toward a place so far off. */
const AWAY = 25;
/** s: a bite so short ago drives it off at once, if that is its way with that one. */
const JUST_NOW = 0.1;

export class RunnerMind extends HunterMind<RunnerNumbers> {
  /** The rush it is at: how fast it is, cm/s, whom it has got hold of, whether it has bitten her, and whether somebody small hasn't noticed it in time. */
  private speed = 0;
  private caught: Known | null = null;
  private hasBit = false;
  private unheard = false;
  /** s left that it runs away, that it rests after that, and until too many can drive it off again. `beaten`: it has broken off for being hurt, which it does once. */
  private runs = 0;
  private rests = 0;
  private driven = 0;
  private beaten = false;
  private readonly p = v3();

  // ---- What it does next, the most urgent first -----------------------------------------------------

  protected chooses(dt: number): void {
    this.driven -= dt;
    if (this.getsAway(dt) || this.staggers(dt) || this.isHung(dt) || this.hasMissed(dt) || this.keepsAway(dt) || this.eats(dt)) return;
    this.picks();
    if (this.prey !== null) this.goesFor(this.prey, dt);
    else if (!this.eats(dt) && !this.follows(dt) && !this.watches(dt)) this.idles(dt, this.isOut);
  }

  protected get quickest(): number {
    return this.n.hurries;
  }

  protected override get doing(): Doing {
    return this.runs > 0 || this.rests > 0 ? 'flees' : super.doing;
  }

  override get isUnheard(): boolean {
    return this.unheard && (this.act === this.n.rush || this.act === 'grabs' || this.act === 'bites');
  }

  protected isBitten(): void {
    // Somebody comes after it while it rests. A few of those bites, and it fights again.
    if (this.runs <= 0) this.rests -= this.n.pauses / 3;
  }

  // ---- The hunt --------------------------------------------------------------------------------------

  protected goesFor(k: Known, dt: number): void {
    const { n, size, tread } = this;
    this.eyes = k;
    this.after = k.who.name;
    if ((this.hunting += dt) > n.patience) {
      this.lets(true);
      return;
    }
    if (k.far > n.strikes * size) {
      if (!this.chases(k, dt)) this.lets(true);
      return;
    }
    this.begins('watches');
    this.stays(dt);
    if (Math.abs(tread.turns(tread.heading + k.off, n.turns, dt)) > FACES || !this.hasBreath(this.attack('bite').costs)) return;
    this.begins(n.sign);
  }

  /** After her, on its feet. False: it has no breath left for more than the way home, or there is no getting there. */
  protected chases({ who, far }: Known, dt: number): boolean {
    const { n, tread, seat: { stats } } = this;
    this.breath = Math.max(0, this.breath - (n.tires * dt) / stats.stamina);
    if (this.breath * stats.stamina < this.attack('bite').costs) return false;
    this.comesUp();
    const soon = Math.min(MEETS, far / this.wants);
    return tread.walks(world(who.at.wx + who.going.x * soon, who.at.wz + who.going.z * soon), this.wants, n.turns, dt);
  }

  protected comesUp(): void {
    this.begins('walks');
    this.wants = this.n.hurries * this.size;
  }

  protected during(dt: number): void {
    const { act, n: { sign, rush } } = this;
    if (act === sign) this.gathers(dt);
    else if (act === rush) this.rushes(dt);
    else if (act === 'bites') this.sinksIn(dt);
    else this.stays(dt);
  }

  /** The sign: it turns after her, but for the last moment. */
  private gathers(dt: number): void {
    const { n, tread, prey } = this;
    this.stays(dt);
    if (prey === null || !this.isThere(prey)) this.begins('watches');
    else if (this.since < this.lasts - n.fixes) tread.turns(tread.heading + prey.off, n.steadies, dt);
  }

  private rushes(dt: number): void {
    const { n, size, tread, prey } = this;
    if (prey !== null && this.isThere(prey) && Math.abs(prey.off) < PAST) tread.turns(tread.heading + prey.off, n.bends, dt);
    this.speed = this.wants = n.rushes * size * ramp(0, n.starts, this.since);
    const isFree = tread.goes(Math.sin(tread.heading), Math.cos(tread.heading), this.speed, dt, true), first = this.firstBefore(this.speed * dt);
    if (first !== null) {
      this.caught = this.eyes = first;
      this.holds = first.who.name;
      this.hasBit = false;
      this.begins('grabs');
    } else if (!isFree) {
      // It has run into something.
      this.missed = this.between(n.misses);
      this.begins('stands');
    }
  }

  /** The first one it has come upon, big or small. `come`: cm it has just gone. What lies between counts as well, or on a slow phone it would run over somebody. */
  private firstBefore(come: number): Known | null {
    const { n, size, p } = this;
    let first: Known | null = null, least = Infinity;
    for (const all of [this.near, this.small]) for (const k of all) {
      if (this.isOn(k) || Math.abs(k.high) > OVER * size) continue;
      const { x, z } = this.fromIt(k.who.at, p), wide = n.grasp * size + wideOf(k.who);
      if (Math.abs(x) > wide || z < n.jaws * size - wide - come || z > n.jaws * size + wide || z >= least) continue;
      least = z;
      first = k;
    }
    return first;
  }

  /** Its fangs go in. */
  private sinksIn(dt: number): void {
    const { caught, n } = this;
    this.stays(dt);
    if (caught === null || this.hasBit || this.since < n.bites * this.lasts) return;
    this.hasBit = true;
    this.holds = null;
    if (this.isThere(caught) && caught.far < (n.jaws + 2 * n.grasp) * this.size + wideOf(caught.who)) this.bites(caught);
  }

  protected ends(act: Act): void {
    const { n, prey, size } = this;
    if (act === n.sign) {
      if (prey === null || Math.abs(prey.off) > ASKEW || prey.far > FARTHER * n.strikes * size || !this.spends(this.attack('bite').costs)) return;
      this.hunting = 0;
      this.caught = null;
      this.unheard = !this.isHeardBy(prey);
      this.begins(n.rush);
    } else if (act === n.rush) this.missed = this.between(n.misses);
    else if (act === 'grabs') this.begins('bites');
    else if (act === 'bites') {
      this.caught = this.holds = null;
      this.missed = this.between(n.after);
    }
  }

  // ---- To get clear -------------------------------------------------------------------------------------

  /** It runs, away from all of them, for so long or until nobody is near. False: there is no need. */
  private getsAway(dt: number): boolean {
    const { n, size, tread, near } = this;
    if (this.runs <= 0) {
      if (!this.beaten && this.health <= n.hurt) this.beaten = true;
      else if (this.driven <= 0 && this.roundIt(n.rounds * size) > n.crowd * this.counts) {
        this.driven = n.back;
        for (const k of near) k.bored = Math.max(k.bored, n.wary);
      } else if (this.spent || !near.some((k) => k.bit < JUST_NOW && this.shies(k))) return false;
      this.runs = n.flight;
      this.rests = n.pauses;
      this.lets();
    }
    this.runs -= dt;
    const from = this.nearest();
    this.eyes = null;
    let x = 0, z = 0;
    for (const { who: { at }, far } of near) {
      x += (tread.at.wx - at.wx) / Math.max(0.1, far * far);
      z += (tread.at.wz - at.wz) / Math.max(0.1, far * far);
    }
    const long = Math.hypot(x, z);
    if (from === null || from.far > n.clear || long < 1e-6 || this.runs <= 0) {
      this.runs = 0;
      return false;
    }
    this.comesUp();
    if (!tread.walks(world(tread.at.wx + (x / long) * AWAY, tread.at.wz + (z / long) * AWAY), this.wants, n.turns, dt)) this.runs = 0;
    return true;
  }

  /** It has got away, and rests until it has some breath again. Whoever comes after it it gets away from once more. False: it has rested, and comes back. */
  private keepsAway(dt: number): boolean {
    const { n, size, tread } = this;
    if (this.rests <= 0) return false;
    this.rests -= dt;
    if (this.rests <= 0 && this.breath < n.rested) this.rests = dt;
    const k = this.eyes = this.nearest();
    if (k !== null && k.far < n.rounds * size) this.runs = n.flight / 2;
    this.begins('watches');
    if (k !== null) tread.turns(tread.heading + k.off, n.turns, dt);
    this.stays(dt);
    return true;
  }
}
