/**
 * ONE THAT STRIKES ALONG THE GROUND, and not out of the air. The wolf spider runs down what she meets, the cane spider sits quite still and is on somebody in a dart, and the ant-mimic walks up like an ant and lunges from close by. What sets
 * one apart from the other is its numbers (`mind` in `data/hunters.json`) and its body, and nothing in here.
 *
 *   IT COMES NEARER  straight to whoever it has picked, to where that one is going. One that runs is faster than she is, and that takes its breath. One that sneaks creeps the last of the way. It gives up when it has no breath left for its
 *                    strike, when it has been at it for long enough (`patience`), and when she is too far from its own place (`leash`)
 *   THE SIGN         near enough it stops short, and gets up high or goes down (`SIGNS` in `../acts.ts`). It turns after her all the while, but for the last moment
 *   IT RUSHES        at her, faster than anybody runs (`RUSHES`). It bends after her, but only a little: whoever is out of its line in time is missed. The first one it meets is the one it gets
 *   IT HAS HER       and holds her until its fangs have gone in. Then it stands there for a moment, as it does when it has met nobody: that is the time to get at it
 *   AND AGAIN        it goes round her for a while, not too near, before it gives its sign once more (`ready`). Whoever keeps going round it, so that it never has her before it, it gets clear of first: it dashes away from her and turns
 *
 * IT KNOWS WHEN TO STOP. After a few in vain it lets somebody be who has done nothing to it (`tries`). Badly hurt, with too many round it, or now and then as soon as somebody bites it (`runs` in its row of `data/habits.json`) it runs away,
 * and rests until it has its breath back. Running takes breath, whichever way it goes. It keeps enough of it to fight: whoever stays behind it until then it turns on.
 *
 * Pure. The server runs this file.
 */
import { world } from '../../../engine/world/coords';
import { v3 } from '../../vec';
import { ramp, RUSHES, SIGNS } from '../acts';
import type { Act } from '../contract';
import type { Doing } from './contract';
import { HunterMind } from './HunterMind';
import { wideOf, type Known } from './Mind';
import type { RunnerNumbers } from './numbers';

/** Radians: it faces somebody; and somebody is so far to one side that it doesn't bend after her any more. */
const FACES = 0.3, PAST = 1.2;
/** Somebody can have got so many times as far off as it gives its sign from, and it is off all the same. */
const FARTHER = 1.6;
/** Of its length: whoever is so much higher or lower than it stands it runs under or past. */
const OVER = 0.48;
/** When it bites it leans forward, and its fangs are so many times as far ahead of its middle as when it stands. */
const LEANS = 1.2;
/** s: so far ahead it reckons with where somebody is going. */
const MEETS = 2;
/** Once it runs toward somebody it does until it is so much nearer than where it would begin to creep, or it would change all the time behind one who walks away. */
const RUNS_ON = 0.85;
/** cm: to get away it runs toward a place so far off. */
const AWAY = 25;
/** s: so long somebody can keep out of its face while she is near until it gets clear of her, and it forgets that half as quickly. And s: longer than this no dash takes. */
const SLIPS = 1.6, DASHES = 0.9;
/** Of how quickly it turns else: so it bends away from her in a dash. */
const BENDS = 0.5;

export class RunnerMind extends HunterMind<RunnerNumbers> {
  /** The acts of its body that are its sign and what comes after it. */
  private readonly sign: Act = SIGNS[this.species];
  private readonly rush: Act = RUSHES[this.species];
  /** The rush it is at: how fast it is, cm/s, whom it has got hold of, whether it has bitten her, and whether somebody small hasn't noticed it in time. */
  private speed = 0;
  private caught: Known | null = null;
  private hasBit = false;
  private unheard = false;
  /** s left until it may give its sign again. */
  private ready = 0;
  /** s somebody near has kept out of its face, and s left of the dash it gets clear of her with. */
  private slipped = 0;
  private dash = 0;
  /** s left that it runs away, that it rests after that, and until too many can drive it off again. `scared`: somebody has bitten it whom it doesn't fight. `beaten`: it has broken off for being hurt, which it does once. */
  private scared = false;
  private runs = 0;
  private rests = 0;
  private driven = 0;
  private beaten = false;
  private readonly p = v3();

  // ---- What it does next, the most urgent first -----------------------------------------------------

  protected chooses(dt: number): void {
    this.driven -= dt;
    this.ready -= dt;
    if ((!this.isReined && this.getsAway(dt)) || this.staggers(dt) || this.isHung(dt) || this.hasMissed(dt) || (!this.isReined && this.keepsAway(dt)) || this.eats(dt)) return;
    this.picks();
    if (this.prey !== null) this.goesFor(this.prey, dt);
    else if (!this.eats(dt) && !this.goesAlong(dt) && !this.follows(dt) && !this.watches(dt)) this.idles(dt, this.isOut);
  }

  protected get quickest(): number {
    return this.n.hurries;
  }

  protected override get doing(): Doing {
    return this.runs > 0 || this.rests > 0 ? 'flees' : super.doing;
  }

  override get isUnheard(): boolean {
    return this.unheard && (this.act === this.rush || this.act === 'grabs' || this.act === 'bites');
  }

  protected isBitten(by: Known): void {
    if (this.runs > 0) return;
    // Somebody comes after it while it rests. A few of those bites, and it fights again.
    this.rests -= this.n.pauses / 3;
    // Whatever it is in the middle of comes first, if only its own flinching.
    this.scared ||= this.shies(by);
  }

  protected override lets(bored = false): void {
    super.lets(bored);
    this.slipped = this.dash = 0;
  }

  // ---- The hunt --------------------------------------------------------------------------------------

  protected goesFor(k: Known, dt: number): void {
    const { n, size, tread } = this;
    this.eyes = k;
    this.after = k.who.name;
    this.hunting += dt;
    if (this.isInVain(k)) {
      this.lets(true);
      return;
    }
    if (this.dash > 0 && this.dashesOff(k, dt)) return;
    if (k.far > n.strikes * size) {
      if (!this.chases(k, dt)) this.lets(true);
      return;
    }
    // Under it she is out of reach of its jaws.
    if (k.who.counts > 0 && (this.ready > 0 || k.far < (n.jaws - n.grasp) * size)) {
      this.goesRound(k, n.keeps, dt);
      this.mindsRound(k, dt);
      return;
    }
    this.begins('watches');
    this.stays(dt);
    if (Math.abs(tread.turns(tread.heading + k.off, n.turns, dt)) > FACES) {
      this.mindsRound(k, dt);
      return;
    }
    if (this.hasBreath(this.attack('bite').costs)) this.begins(this.sign);
  }

  /** Does she keep going round it? For so long it puts up with that, and then it gets clear of her. */
  private mindsRound({ off, who }: Known, dt: number): void {
    this.slipped = Math.max(0, this.slipped + (who.counts > 0 && Math.abs(off) > FACES ? dt : -dt / 2));
    if (this.slipped < SLIPS) return;
    this.slipped = 0;
    this.dash = DASHES;
  }

  /** Off, the way it faces, and away from her only in a bend: whoever goes round it isn't before it just then, and turning about first would take too long. Until it is as far off as it gives its sign from. False: it is, or something is in its way. */
  private dashesOff({ far, off }: Known, dt: number): boolean {
    const { n, size, tread } = this;
    this.dash -= dt;
    if (this.dash > 0 && far < n.strikes * size) {
      this.begins('walks');
      this.wants = n.flees * size;
      this.pants(dt);
      tread.turns(tread.heading + off + Math.PI, n.turns * BENDS, dt);
      if (tread.goes(Math.sin(tread.heading), Math.cos(tread.heading), this.wants, dt)) return true;
    }
    this.dash = 0;
    return false;
  }

  /** On its feet toward there, as fast as it gets away from anybody. False: there is no getting there. */
  private runsTo(wx: number, wz: number, dt: number): boolean {
    const { n, size, tread } = this;
    this.begins('walks');
    this.wants = n.flees * size;
    this.pants(dt);
    return tread.walks(world(wx, wz), this.wants, n.turns, dt);
  }

  /** What running takes: so much at the pace it goes after somebody, and at any other as much more or less. */
  private pants(dt: number): void {
    const { n, size, seat: { stats } } = this;
    this.breath = Math.max(0, this.breath - (n.tires * (this.wants / (n.hurries * size)) * dt) / stats.stamina);
  }

  /** After her. False: it has no breath left for more than the way home, or there is no getting there. */
  protected chases({ who, far }: Known, dt: number): boolean {
    const { n, tread, seat: { stats } } = this;
    this.comesUp(far);
    this.pants(dt);
    if (this.breath * stats.stamina < this.attack('bite').costs) return false;
    const soon = Math.min(MEETS, far / this.wants);
    return tread.walks(world(who.at.wx + who.going.x * soon, who.at.wz + who.going.z * soon), this.wants, n.turns, dt);
  }

  protected comesUp(far: number): void {
    const { n: { sneaks = 0, creeps = 0, hurries }, size } = this, isNear = far < sneaks * size * (this.act === 'walks' ? RUNS_ON : 1);
    this.begins(isNear ? 'creeps' : 'walks');
    this.wants = (isNear ? creeps : hurries) * size;
  }

  protected during(dt: number): void {
    const { act, sign, rush } = this;
    if (act === sign) this.gathers(dt);
    else if (act === rush) this.rushes(dt);
    else if (act === 'grabs') this.takesHold(dt);
    else if (act === 'bites') this.sinksIn(dt);
    else this.stays(dt);
  }

  /** It has her. It turns to her and draws back until she is right before its jaws, or its fangs would go in beside her. */
  private takesHold(dt: number): void {
    const { caught, n, size, tread } = this;
    if (caught !== null && this.isThere(caught)) {
      tread.turns(tread.heading + caught.off, n.turns, dt);
      const under = LEANS * n.jaws * size - caught.far;
      if (under > 0 && tread.goes(-Math.sin(tread.heading), -Math.cos(tread.heading), Math.min(n.backs * size, under / dt), dt)) return;
    }
    this.stays(dt);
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
      // Whoever has no arms for it has her in its jaws at once.
      this.begins(this.make.acts.grabs === undefined ? 'bites' : 'grabs');
    } else if (!isFree) {
      // It has run into something.
      this.missed = this.between(n.misses);
      this.begins('stands');
    }
  }

  /** The first one it has come upon, big or small. `come`: cm it has just gone. What lies between counts as well, or on a slow phone it would run over somebody. */
  private firstBefore(come: number): Known | null {
    const { n, size, long, p } = this;
    let first: Known | null = null, least = Infinity;
    for (const all of [this.near, this.small]) for (const k of all) {
      if (this.isOn(k) || Math.abs(k.high) > OVER * long) continue;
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
    if (caught === null || this.hasBit) {
      this.stays(dt);
      return;
    }
    this.takesHold(dt);
    if (this.since < n.bites * this.lasts) return;
    this.hasBit = true;
    this.holds = null;
    if (this.isThere(caught) && caught.far < (n.jaws + 2 * n.grasp) * this.size + wideOf(caught.who)) this.bites(caught);
  }

  protected ends(act: Act): void {
    const { n, prey, size, sign, rush } = this;
    if (act === sign) {
      // Whoever has only stepped aside it is off all the same, past her, for it has settled where it goes. Then it stands open.
      if (prey === null || prey.far > FARTHER * n.strikes * size || !this.spends(this.attack('bite').costs)) return;
      this.hunting = this.slipped = 0;
      this.tried += 1;
      this.caught = null;
      this.unheard = !this.isHeardBy(prey);
      this.begins(rush);
    } else if (act === rush) this.missed = this.between(n.misses);
    else if (act === 'grabs') this.begins('bites');
    else if (act === 'bites') {
      this.caught = this.holds = null;
      this.missed = this.between(n.after);
    }
    if (act === rush || act === 'bites') this.ready = this.missed + this.between(n.ready);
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
      } else if (this.spent || !this.scared) return false;
      this.scared = false;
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
    if (from === null || from.far > n.clear || long < 1e-6 || this.runs <= 0 || this.breath <= n.rested) {
      this.runs = 0;
      return false;
    }
    if (!this.runsTo(tread.at.wx + (x / long) * AWAY, tread.at.wz + (z / long) * AWAY, dt)) this.runs = 0;
    return true;
  }

  /** It has got away, and rests until it has some breath again. Whoever comes after it it gets away from once more, as long as it can do that and still fight. False: it has rested, or there is no getting away from her: it turns on her. */
  private keepsAway(dt: number): boolean {
    const { n, size, tread } = this;
    if (this.rests <= 0) return false;
    this.rests -= dt;
    if (this.rests <= 0 && this.breath < n.rested) this.rests = dt;
    const k = this.eyes = this.nearest();
    if (k !== null && k.far < n.rounds * size) {
      if (this.breath <= n.rested) {
        this.rests = 0;
        return false;
      }
      this.runs = n.flight / 2;
    }
    this.begins('watches');
    if (k !== null) tread.turns(tread.heading + k.off, n.turns, dt);
    this.stays(dt);
    return true;
  }
}
