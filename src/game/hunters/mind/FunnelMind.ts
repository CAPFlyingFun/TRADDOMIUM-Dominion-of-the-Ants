/**
 * THE GRASS SPIDER AT HER FUNNEL (`docs/WEBS.md`). Her web is a sheet that isn't sticky and a tube at its edge (`webs/funnel.ts`), and for her it is ground (`webs/sheet.ts`): she runs on it faster than anybody, and whoever else walks there has her
 * feet in its mesh at every step.
 *
 *   SHE WAITS       a little way down her tube, facing out, her first legs on the sheet. By day and by night. Whoever passes under the sheet or beside it has nothing to fear from her
 *   SHE FEELS       every step on the sheet (`Stirs.ts`), and where it was set. Steps add up and die away: one who creeps or keeps still is hardly there for her, one who runs is at once. A little makes her turn to it, a lot makes her come, the
 *                   hungrier she is the sooner. Whether she begins with somebody who can defend herself is one lot for the whole meeting, held against what the world says (`temper`), as with all who live in webs
 *   THE SIGN        she comes up into the mouth and drums on the sheet with her first legs (`drums`). Only as long as she still feels steps: when it has grown quiet she listens for a while, and goes back in
 *   SHE RUSHES OUT  (`darts`) to where somebody will be if she goes on as she went a moment before the sign ended, bending after her only a little: whoever turns out of that line in time, or is off the sheet, is missed. Past the rim she
 *                   never goes
 *   SHE HAS HER     takes hold, bites, and DRAGS her back into the funnel (`drags`). Somebody small is dead by then and is eaten in there. Somebody who can fight she lets go of in the mouth, backs away down the tube and lets her venom work,
 *                   and comes again if that one is still on her sheet
 *   SHE GETS AWAY   badly hurt, with too many round her, or bitten by somebody she doesn't fight or can't get at: backwards down the tube, her fangs toward whoever comes after her, and out of its back door. There she sits on the ground until it
 *                   is quiet, and climbs back in
 *   OFF HER SHEET   she is slow and after nobody. Only whoever bites her there and stays right before her is bitten back
 *
 * NOTHING COMES WITHOUT A SIGN, and whatever lands does so by where everybody is in that moment.
 *
 * Pure. The server runs this file.
 */
import { world } from '../../../engine/world/coords';
import { copy, normalize, set, v3, type Vec3 } from '../../vec';
import { sheetOf, type Sheet } from '../../webs/sheet';
import { whatOf } from '../../webs/Snares';
import { PICKS } from '../../wildlife/habits';
import { ramp } from '../acts';
import type { Act } from '../contract';
import { daresAll, daresOf } from './chance';
import type { Around, Doing, HunterSeat, Lodge, Somebody } from './contract';
import { HunterMind, MINDS as REMEMBERS, type Meal } from './HunterMind';
import { wideOf, type Known, type Nears } from './Mind';
import type { FunnelNumbers, Make } from './numbers';
import { Stirs } from './Stirs';

/** The middle of somebody is so much of her length over where her feet are. */
const MIDDLE = 0.2;
/** Radians: she faces somebody. */
const FACES = 0.3;
/** cm at her mean size: so near to where she wants to be she is there. */
const THERE = 0.12;
/** Of what she makes of a jolt so much is lost for somebody she doesn't eat at all. */
const LIKES = 0.5;
/** s: whoever is too strong for her she cowers from so long, deep in her tube. And s: so long ago at the most a step was felt for her to give her sign. */
const COWERS = 3, FRESH = 0.45;
/** Of her length: whoever is so much higher or lower than her jaws they don't meet. */
const OVER = 0.6;
/** When she bites she leans forward, and her fangs are so many times as far ahead of her middle as when she stands. */
const LEANS = 1.2;
/** Radians: so far to either side she tries when the sheet ends before her, by turns. */
const ASIDE = [0.5, -0.5, 1, -1, 1.5, -1.5] as const;
/** s: no farther ahead than this she reckons with where somebody is going. */
const LEADS = 0.5;
/** Of her length: no farther down her tube than this she lies more and more as the sheet does, the nearer to its mouth she is. */
const LIES = 0.9;
/** cm: so far past where she aimed her rush goes on, and so far from the rim she stops. s: how soon she lies as the sheet does. */
const PAST = 1.2, LEANS_IN = 0.06;
/** s she falls so fast at the most, cm/s, and by so much more every second. */
const FALLS = 500, FASTEST = 120;
/** cm: so far from her back door she sits on the ground, and so near to it she climbs in. */
const OUTSIDE = 3, DOOR = 0.7;

type Where = 'tube' | 'sheet' | 'ground';

interface Home {
  readonly lodge: Lodge;
  readonly sheet: Sheet;
  readonly stirs: Stirs;
  /** The way up out of the mouth onto the sheet (`Sheet.ramp`, `Sheet.lip`). */
  readonly ramp: number;
  readonly lip: Vec3;
}

export class FunnelMind extends HunterMind<FunnelNumbers> {
  /** Null: she has no web, and lives on the ground. */
  private readonly home: Home | null;
  private where: Where = 'ground';
  /** In her tube: so far down it, cm from its mouth. Less than nothing: on the ramp up to the sheet. */
  private down = 0;
  /** s until she gives her sign, s it has been quiet meanwhile, and whom she listens to, by name. */
  private waits = 0;
  private quiet = 0;
  private listens: string | null = null;
  /** Her rush: where it goes, x and z, how far she has come and how far it is. Whom she has got hold of, whether she has bitten her, and s she has dragged her. */
  private readonly aim = v3();
  private run = 0;
  private far = 0;
  private caught: Known | null = null;
  private hasBit = false;
  private hauled = 0;
  private unheard = false;
  /** s she keeps deep in her tube, s she stays out of her back door, and until too many can drive her off again. `beaten`: she has got away for being hurt, which she does once. `scared`: somebody has bitten her whom she gets away from. */
  private cowers = 0;
  private hides = 0;
  private driven = 0;
  private beaten = false;
  private scared = false;
  /** What she eats hangs in her web as a bundle: its name there. */
  private stored: string | null = null;
  /** cm/s she falls. Less than nothing: she doesn't. */
  private drops = -1;
  private isNew = true;
  private readonly p = v3();
  private readonly up = v3(0, 1, 0);
  private readonly ahead = v3();
  private readonly lean = v3(0, 1, 0);
  private readonly q = v3();

  constructor(seat: HunterSeat, make: Make<FunnelNumbers>, long: number) {
    super(seat, make, long);
    const { lodge } = seat, sheet = lodge === undefined ? null : sheetOf(lodge.web);
    if (lodge === undefined || sheet === null) {
      this.home = null;
      return;
    }
    this.home = { lodge, sheet, stirs: new Stirs(lodge), lip: sheet.lip, ramp: sheet.ramp };
    this.where = 'tube';
    this.down = this.n.lurks * this.size;
    this.tread.heading = Math.atan2(sheet.out.x, sheet.out.z);
    this.tread.leaves();
    this.aloft = true;
  }

  // ---- What she is told ---------------------------------------------------------------------------

  override step(dt: number, health: number, around: Around): void {
    this.home?.stirs.hears(this.seat.name, this.n.fades, dt);
    super.step(dt, health, around);
  }

  /** Killed on her sheet or in her tube she comes down first, and dies on the ground under it. */
  override dies(): void {
    super.dies();
    if (this.aloft) this.slips();
  }

  /** Asleep she lies where it came over her, on her sheet or in her tube, until she wakes up. One that was asleep when somebody came near is where she lay. */
  override knocked(): void {
    const { home, drops, isNew, isDead, isAsleep } = this;
    if (isDead || isAsleep) return;
    super.knocked();
    if (home === null || !this.aloft || drops >= 0) return;
    this.meal = this.stored = null;
    this.hides = this.cowers = 0;
    this.scared = false;
    if (isNew) this.liesThere(home);
    if (this.aloft) this.begins('sleeps');
  }

  private liesThere({ sheet }: Home): void {
    const { tread, seat: { now } } = this;
    this.isNew = false;
    if (now?.height === undefined) return;
    const { at: { wx, wz }, height } = now, down = sheet.downAt(wx, height, wz);
    if (down !== null) {
      this.where = 'tube';
      this.down = down;
      return;
    }
    const isOn = sheet.isOn(wx, height, wz, 0.45 + 0.4 * this.size), { heading } = tread;
    tread.isPut(now.at, height, v3(0, 1, 0), v3(Math.sin(heading), 0, Math.cos(heading)), 0);
    this.where = isOn ? 'sheet' : 'ground';
    this.aloft = isOn;
    if (isOn) tread.leaves();
  }

  /** Whoever shakes her sheet she knows of, wherever on it that is. */
  protected override hears(name: string): boolean {
    return this.home !== null && this.home.stirs.of(name) !== null;
  }

  protected override sees(k: Known): boolean {
    if (!this.aloft || this.home === null) return super.sees(k);
    const stir = this.home.stirs.of(k.who.name);
    return this.isOn(k) || (stir !== null && stir.ago < 1) || this.gapTo(k) < this.n.feels * this.size;
  }

  /** In her web nobody is a bother for being near: only whoever is on her. */
  protected override suffers(k: Known, dt: number): void {
    if (!this.aloft) super.suffers(k, dt);
    else if (this.isOn(k)) this.meets(k.who.name).minds = true;
  }

  protected isBitten(k: Known): void {
    // Somebody comes after her where she hides. A few of those bites, and she fights again.
    if (this.hides > 0) this.hides -= this.n.pauses / 3;
    else if (this.aloft && (this.shies(k) || !this.bitesBack(k) || (this.home !== null && !this.reaches(this.home, k.who)))) {
      this.scared = true;
      if (this.act === this.sign) this.begins('watches');
    }
  }

  // ---- What she says --------------------------------------------------------------------------------

  private get sign(): Act {
    return 'drums';
  }

  protected get quickest(): number {
    return this.n.rushes;
  }

  override get isCalm(): boolean {
    const { home } = this;
    if (home === null || !this.aloft) return super.isCalm;
    return this.prey === null && this.lasts === 0 && this.drops < 0 && this.meal === null && this.hides <= 0 && this.cowers <= 0 && home.stirs.loudest === null && home.lodge.shakes.length === 0 && Math.abs(this.down - this.n.lurks * this.size) < THERE * this.size;
  }

  override get isUnheard(): boolean {
    return this.unheard && (this.act === 'darts' || this.act === 'grabs' || this.act === 'bites');
  }

  protected override get doing(): Doing {
    if (this.meal !== null) return 'eats';
    if (this.hides > 0 || this.cowers > 0) return 'flees';
    if (this.prey !== null) return this.hasReason(this.prey) ? 'defends' : 'hunts';
    if (this.home === null || !this.aloft) return this.after === null ? super.doing : 'defends';
    // One who sits and waits in her funnel is resting, however hungry she is.
    return this.listens !== null ? 'about' : 'rests';
  }

  protected override get on(): string | null {
    return this.meal === null ? this.after ?? this.listens : whatOf(this.meal.name);
  }

  /** On her way to somebody on her sheet she is from the moment she shows herself. */
  override get nears(): Nears | null {
    const { prey, aloft, act } = this;
    return prey === null || !aloft ? null : this.quiet > 0 ? 'listens' : act === 'darts' || act === this.sign ? 'comes' : null;
  }

  // ---- What she does next, the most urgent first -----------------------------------------------------

  protected chooses(dt: number): void {
    const { home } = this;
    this.driven -= dt;
    this.listens = null;
    if (this.drops >= 0) {
      this.goesDown(dt);
      return;
    }
    if (!this.aloft || home === null) {
      this.onGround(dt);
      return;
    }
    if (this.isNew) this.wakes(home);
    if (this.isAsleep) {
      this.begins('sleeps');
      this.stays(dt);
      return;
    }
    if (this.staggers(dt) || this.isHung(dt) || this.getsAway(home, dt) || this.hasMissed(dt) || this.cowering(home, dt)) return;
    if (this.eats(dt)) return;
    this.heeds(home);
    if (this.prey !== null) this.goesFor(home, this.prey, dt);
    else {
      if (this.meal === null) this.dines(home);
      if (!this.eats(dt)) this.lurks(home, dt);
    }
  }

  /** What she was at when somebody came near: a meal that hangs in her web she has before her. */
  private wakes({ lodge }: Home): void {
    const { meal } = this, one = meal === null ? undefined : lodge.held.find(({ who, isStill }) => isStill && whatOf(who) === meal.name);
    this.isNew = false;
    if (meal === null || one === undefined) return;
    this.carries = null;
    this.meal = { ...meal, name: one.who };
    this.stored = one.who;
  }

  // ---- Whom she goes for -----------------------------------------------------------------------------

  /** What she makes of a jolt just now: the more the hungrier she is. */
  private get urge(): number {
    const { hunger, n: { sated, famished, byDay }, habits: { hunger: { seeks } } } = this;
    return (hunger < seeks ? sated + (1 - sated) * (hunger / seeks) : 1 + (famished - 1) * ((hunger - seeks) / Math.max(0.01, 1 - seeks))) * (this.isOut ? 1 : byDay);
  }

  /** Does she dare go for her, strong as that one is and with all who are beside her? */
  private dares(k: Known): boolean {
    const { habits, hunger, counts, health, n } = this;
    return health > n.hurt && k.who.counts <= daresOf(habits, hunger) * counts && this.companyOf(k, habits.begins.beside) <= daresAll(habits, hunger) * counts;
  }

  /** Is she on the sheet or in the tube, where her feet take her? */
  private reaches({ sheet }: Home, { at, height, length }: Somebody): boolean {
    return sheet.isOn(at.wx, height, at.wz, 0.45 + 0.4 * length) || sheet.downAt(at.wx, height + MIDDLE * length, at.wz) !== null;
  }

  private heeds(home: Home): void {
    const { prey } = this;
    if (prey !== null && !this.isThere(prey)) {
      // She isn't there any more. Has she died of her bite?
      const isDown = !prey.isUnder && this.bitWhom === prey.who.name && this.age - this.bitAt < REMEMBERS;
      this.lets();
      if (isDown && this.reaches(home, prey.who)) this.sitsDownTo(prey);
      return;
    }
    let best: Known | null = null, most = 0;
    for (const all of [this.near, this.small]) for (const k of all) {
      const calls = this.callOf(home, k);
      if (calls <= most) continue;
      most = calls;
      best = k;
    }
    if (best === prey) return;
    this.lets();
    if (best === null) return;
    this.prey = best;
    this.waits = this.between(this.n.sets);
  }

  /** How much somebody calls for her just now. 0: she lets her be. */
  private callOf(home: Home, k: Known): number {
    const { n, prey, around: { temper = 1 } } = this, { who: { name, counts }, bored, likes } = k, gap = this.gapTo(k), near = 1 / (1 + gap / PICKS.near);
    if (this.isOn(k) || !this.reaches(home, k.who)) return 0;
    // Whoever bites her and is on her sheet.
    if (this.bitesBack(k)) return 10 * PICKS.angry * near;
    if (k === prey) return 10 * near;
    if (bored > 0) return 0;
    const much = (home.stirs.of(name)?.much ?? 0) * this.urge * (1 - LIKES * (1 - likes));
    // Somebody small is a meal and nothing else: when she is full she lets it sit there.
    if (much < n.rouses || (counts <= 0 && (!this.isHungry || likes <= 0))) return 0;
    // Whether she begins with somebody who can defend herself is the world's to say as well, once for a meeting.
    if (counts > 0 && this.meets(name).lot >= temper) return 0;
    if (this.dares(k)) return much * near;
    this.cowers = Math.max(this.cowers, COWERS);
    return 0;
  }

  /** That one has bitten her, and will be bitten for it: she fights back. */
  private bitesBack(k: Known): boolean {
    return k.bit < REMEMBERS && this.answers(k);
  }

  protected override lets(bored = false): void {
    super.lets(bored);
    this.waits = this.quiet = this.hauled = 0;
    this.caught = this.holds = null;
  }

  // ---- To somebody on her sheet ------------------------------------------------------------------------

  private goesFor(home: Home, k: Known, dt: number): void {
    const { n, size } = this, stir = home.stirs.of(k.who.name), gap = this.gapTo(k), isFoe = this.bitesBack(k);
    this.eyes = k;
    this.after = k.who.name;
    this.hunting += dt;
    if (!isFoe && this.isInVain(k)) {
      this.lets(true);
      return;
    }
    // Right before her fangs: there is nothing to rush at.
    if (gap < n.strikes * size) {
      this.stops_(home, dt);
      if (this.turnsTo(home, k, dt) < FACES && this.hasBreath(this.attack('bite').costs)) this.begins(this.sign);
      return;
    }
    // Up into the mouth, to where the sheet begins.
    if (this.where === 'tube' && this.down > THERE * size) {
      this.begins('walks');
      this.climbs(home, 0, n.comes * size, true, dt);
      return;
    }
    this.begins('watches');
    this.stops_(home, dt);
    const faces = this.turnsTo(home, k, dt);
    // It has grown quiet out there: she listens, and after a while she goes back in.
    if (!isFoe && (stir === null || stir.ago > FRESH)) {
      this.quiet += dt;
      if (this.quiet > n.plucks) this.lets(true);
      return;
    }
    this.quiet = 0;
    if ((this.waits -= dt) > 0 || Math.abs(faces) > FACES) return;
    if (this.hasBreath(this.attack('bite').costs)) this.begins(this.sign);
  }

  /** From her middle to the middle of somebody, cm. */
  private gapTo({ who: { at, height, length } }: Known): number {
    const { tread } = this;
    return Math.hypot(at.wx - tread.at.wx, height + MIDDLE * length - tread.height - MIDDLE * this.long, at.wz - tread.at.wz);
  }

  /** She turns to somebody, where she is. Returns how far that still is, rad. */
  private turnsTo(home: Home, { who: { at } }: Known, dt: number, rate = this.n.turns): number {
    const { tread } = this, to = Math.atan2(at.wx - tread.at.wx, at.wz - tread.at.wz);
    if (this.where !== 'tube') return tread.turns(to, rate, dt);
    // In her tube she faces up it or down it, and nothing else.
    const out = home.sheet.out, isUp = (at.wx - tread.at.wx) * out.x + (at.wz - tread.at.wz) * out.z >= 0 || this.down < home.sheet.wide[0];
    return tread.turns(isUp ? Math.atan2(out.x, out.z) : Math.atan2(-out.x, -out.z), rate, dt);
  }

  protected during(dt: number): void {
    const { home, act } = this;
    if (home === null || !this.aloft) {
      if (act === 'bites') this.sinksIn(null, dt);
      else this.stays(dt);
      return;
    }
    if (act === this.sign) this.gathers(home, dt);
    else if (act === 'darts') this.rushes(home, dt);
    else if (act === 'grabs') this.takesHold(home, dt);
    else if (act === 'bites') this.sinksIn(home, dt);
    else this.stops_(home, dt);
  }

  /** The sign: she turns after her, but for the last moment. Then it is settled where she goes. */
  private gathers(home: Home | null, dt: number): void {
    const { n, prey } = this;
    if (home === null) this.stays(dt);
    else this.stops_(home, dt);
    if (prey === null || !this.isThere(prey)) this.begins('watches');
    else if (this.since < this.lasts - n.fixes) {
      if (home === null) this.tread.turns(this.tread.heading + prey.off, n.steadies, dt);
      else this.turnsTo(home, prey, dt, n.steadies);
      // To where she will be if she goes on as she goes: whoever only walks on is met, and whoever turns aside after this is missed.
      const { who: { at, going } } = prey, soon = n.fixes + Math.min(LEADS, prey.far / (n.rushes * this.size));
      set(this.aim, at.wx + going.x * soon, 0, at.wz + going.z * soon);
    }
  }

  private rushes(home: Home, dt: number): void {
    const { n, size, tread, prey, aim } = this, speed = this.wants = n.rushes * size * ramp(0, n.starts, this.since), come = speed * dt;
    // Up the ramp first, if she is still in the mouth.
    if (this.where === 'tube') {
      if (!this.climbs(home, -home.ramp, speed, true, dt)) return;
      this.where = 'sheet';
      this.run = 0;
      this.far = Math.hypot(aim.x - tread.at.wx, aim.z - tread.at.wz) + PAST * size;
      tread.heading = Math.atan2(aim.x - tread.at.wx, aim.z - tread.at.wz);
    }
    if (prey !== null && this.isThere(prey) && Math.abs(prey.off) < 1.2) tread.turns(tread.heading + prey.off, n.bends, dt);
    const isFree = this.goes(home, Math.sin(tread.heading), Math.cos(tread.heading), come, dt, false), first = this.firstBefore(come);
    this.run += come;
    if (first !== null) {
      this.caught = this.eyes = first;
      this.holds = first.who.name;
      this.hasBit = false;
      this.begins('grabs');
    } else if (!isFree || this.run >= this.far) {
      // The sheet ends there, or she has run past where somebody was.
      this.missed = this.between(n.misses);
      this.begins('stands');
    }
  }

  /** The first one she has come upon, big or small. `come`: cm she has just gone. */
  private firstBefore(come: number): Known | null {
    const { n, size, long, q } = this;
    let first: Known | null = null, least = Infinity;
    for (const all of [this.near, this.small]) for (const k of all) {
      if (this.isOn(k) || Math.abs(k.who.height - this.tread.height) > OVER * long) continue;
      const { x, z } = this.fromIt(k.who.at, q), wide = n.grasp * size + wideOf(k.who);
      if (Math.abs(x) > wide || z < n.jaws * size - wide - come || z > n.jaws * size + wide || z >= least) continue;
      least = z;
      first = k;
    }
    return first;
  }

  /** She has her. She turns to her and draws back until she is right before her jaws. */
  private takesHold(home: Home | null, dt: number): void {
    const { caught, n, size, tread } = this;
    if (caught !== null && this.isThere(caught) && home !== null && this.where === 'sheet') {
      tread.turns(tread.heading + caught.off, n.turns, dt);
      const under = LEANS * n.jaws * size - caught.far;
      if (under > 0 && this.goes(home, -Math.sin(tread.heading), -Math.cos(tread.heading), Math.min(n.backs * size * dt, under), dt, true)) return;
    }
    if (home === null) this.stays(dt);
    else this.stops_(home, dt);
  }

  /** Her fangs go in. */
  private sinksIn(home: Home | null, dt: number): void {
    const { n, size } = this, who = this.caught ?? this.prey;
    if (who === null || this.hasBit) {
      if (home === null) this.stays(dt);
      else this.stops_(home, dt);
      return;
    }
    this.takesHold(home, dt);
    if (this.since < n.bites * this.lasts) return;
    this.hasBit = true;
    if (!this.isThere(who) || this.gapTo(who) > (n.jaws + 2 * n.grasp + n.strikes) * size + wideOf(who.who)) {
      this.holds = null;
      return;
    }
    this.bites(who);
    // Somebody who lives she keeps in her jaws: she is going to be dragged off.
    if (who.who.counts <= 0 || home === null) this.holds = null;
    else this.holds = who.who.name;
  }

  protected ends(act: Act): void {
    const { n, prey, home } = this;
    if (act === this.sign) {
      if (prey === null || !this.spends(this.attack('bite').costs)) return;
      this.hunting = 0;
      this.tried += 1;
      this.caught = null;
      this.hasBit = false;
      this.unheard = !this.isHeardBy(prey);
      // Somebody right before her she bites where she is. To anybody else she rushes out.
      if (home === null || !this.aloft || this.gapTo(prey) < n.strikes * this.size) this.begins('bites');
      else this.begins('darts');
    } else if (act === 'darts') this.missed = this.between(n.misses);
    else if (act === 'grabs') this.begins('bites');
    else if (act === 'bites') {
      this.caught = null;
      if (this.holds === null || home === null || !this.aloft) {
        this.holds = null;
        this.missed = this.between(this.carries === null ? n.after : [0, 0]);
      } else this.hauled = 0;
    }
  }

  /** After a rush or a bite she stands there for a moment, and then she is off home. With somebody in her jaws she is off at once. */
  protected override hasMissed(dt: number): boolean {
    const { home, n, size } = this;
    if (home === null || !this.aloft) return super.hasMissed(dt);
    if (this.holds !== null) return this.drags(home, dt);
    if (this.missed > 0) {
      this.missed -= dt;
      this.eyes = null;
      // Out on the sheet she stands open. In her tube she has backed away, and lets her venom work.
      if (this.where === 'sheet' || this.carries !== null) {
        this.begins('stands');
        this.stops_(home, dt);
      } else {
        this.begins('creeps');
        this.climbs(home, (n.lurks + n.draws) * size, n.backs * size, true, dt);
      }
      return true;
    }
    // Back into the mouth, from wherever she has got to.
    if (this.where === 'sheet' && this.prey === null) {
      this.begins(this.carries === null ? 'walks' : 'drags');
      this.comesHome(home, n.comes * size, dt);
      return true;
    }
    return false;
  }

  /** With somebody in her jaws, back to the mouth and down into it. There she lets go of her. True: she is at it. */
  private drags(home: Home, dt: number): boolean {
    const { n, size } = this;
    this.begins('drags');
    this.hauled += dt;
    this.wants = n.drags * size;
    const k = this.caught ?? this.prey, isThere = k !== null && this.isThere(k) && k.who.name === this.holds;
    if (isThere && this.hauled < n.hauls && !this.comesHome(home, this.wants, dt, (n.lurks + n.pulls) * size)) return true;
    this.holds = this.caught = null;
    this.missed = this.between(n.after);
    return true;
  }

  // ---- The meal ---------------------------------------------------------------------------------

  /** Somebody small she has caught goes home in her jaws, and is eaten there. */
  protected override carriesOff({ name, what, length }: Pick<Somebody, 'name' | 'what' | 'length'>): void {
    this.carries = { name, what, length };
    this.meal = this.mealOf(name, length, null);
  }

  /** Hungry, with nothing before her: what she has put by. */
  private dines({ lodge }: Home): void {
    if (!this.isHungry) return;
    const one = lodge.held.find(({ isStill }) => isStill);
    if (one === undefined) return;
    this.meal = this.mealOf(one.who, one.body.round / 0.55, null);
    this.stored = one.who;
  }

  protected override eats(dt: number): boolean {
    const { home, meal, n, size } = this;
    if (home === null || !this.aloft) return super.eats(dt);
    if (meal === null) return false;
    if (this.near.some((k) => k.bit < REMEMBERS && k.unseen <= 2.5)) {
      this.meal = this.carries = this.stored = null;
      return false;
    }
    this.eyes = this.after = null;
    // Whoever lies out on the sheet she eats there. Everything else in her tube.
    if (meal.to !== null) {
      const far = Math.hypot(meal.to.wx - this.tread.at.wx, meal.to.wz - this.tread.at.wz);
      if (far > 0.8 * this.long && (meal.walked += dt) < 6) {
        this.begins('walks');
        if (this.where === 'sheet') {
          if (!this.walksTo(home, meal.to.wx, meal.to.wz, n.comes * size, dt)) meal.walked = 6;
        } else if (this.climbs(home, -home.ramp, n.comes * size, true, dt)) this.where = 'sheet';
        return true;
      }
      meal.to = null;
    } else if (this.where === 'sheet' || this.down < (n.lurks + n.pulls) * size - THERE) {
      this.begins(this.carries === null ? 'walks' : 'drags');
      this.comesHome(home, n.drags * size, dt, (n.lurks + n.pulls) * size);
      return true;
    }
    this.begins('stands');
    this.stops_(home, dt);
    if (this.stored !== null) {
      // What hung in her web for later is before her jaws now.
      const { tread } = this, one = home.lodge.held.find(({ who }) => who === this.stored);
      if (one === undefined) {
        this.meal = this.stored = null;
        return false;
      }
      home.lodge.shifts?.(one.who, set(this.q, tread.at.wx + tread.forward.x * n.jaws * size, tread.height + tread.forward.y * n.jaws * size + MIDDLE * this.long, tread.at.wz + tread.forward.z * n.jaws * size));
    }
    this.swallows(meal, dt);
    return true;
  }

  protected override swallows(meal: Meal, dt: number): void {
    super.swallows(meal, dt);
    if (this.meal !== null || this.stored === null) return;
    this.home?.lodge.frees(this.stored);
    this.stored = null;
  }

  // ---- With nothing on her mind ----------------------------------------------------------------------

  /** In the mouth of her funnel. A little shaking makes her turn to it. */
  private lurks(home: Home, dt: number): void {
    const { n, size } = this, loud = home.stirs.loudest;
    this.eyes = this.after = null;
    if (this.where === 'sheet') {
      this.begins('walks');
      this.comesHome(home, n.strolls * size, dt);
      return;
    }
    const to = n.lurks * size;
    if (Math.abs(this.down - to) > THERE * size) {
      this.begins('walks');
      this.climbs(home, to, n.strolls * size, true, dt);
      return;
    }
    if (loud !== null && loud.who !== '' && loud.much * this.urge >= n.listens) {
      this.listens = loud.who;
      this.begins('watches');
    } else this.begins('sits');
    this.stops_(home, dt);
  }

  /** Whoever is too strong for her she keeps away from, deep in her tube. */
  private cowering(home: Home, dt: number): boolean {
    const { n, size } = this;
    if (this.cowers <= 0) return false;
    this.cowers -= dt;
    this.lets();
    if (this.where === 'sheet') {
      this.begins('walks');
      this.comesHome(home, n.flees * size, dt);
    } else {
      this.begins('creeps');
      this.climbs(home, Math.min(home.sheet.deep - 0.5 * this.long, (n.lurks + n.cowers) * size), n.backs * size, true, dt);
    }
    return true;
  }

  // ---- To get clear -------------------------------------------------------------------------------------

  /** Backwards down her tube and out of its back door, when she is badly hurt, has too many round her, or is bitten by somebody she doesn't fight. False: there is no need. */
  private getsAway(home: Home, dt: number): boolean {
    const { n, size, near } = this;
    if (this.hides <= 0) {
      if (!this.beaten && this.health <= n.hurt) this.beaten = true;
      else if (this.driven <= 0 && this.roundHer() > n.crowd * this.counts) {
        this.driven = n.back;
        for (const k of near) k.bored = Math.max(k.bored, n.wary);
      } else if (!this.scared) return false;
      this.scared = false;
      this.hides = n.pauses;
      this.lets();
      this.meal = this.carries = this.stored = null;
      this.missed = 0;
    }
    this.eyes = null;
    if (this.where === 'sheet') {
      this.begins('walks');
      this.wants = n.flees * size;
      this.comesHome(home, this.wants, dt);
      return true;
    }
    // Her fangs toward the mouth, and backwards.
    this.begins('creeps');
    this.wants = n.flees * size;
    if (!this.climbs(home, home.sheet.deep, this.wants, true, dt)) return true;
    this.leaves(home);
    return true;
  }

  private roundHer(): number {
    let all = 0;
    for (const k of this.near) if (this.gapTo(k) < this.n.rounds * this.size) all += k.who.counts;
    return all;
  }

  /** Out of her back door, onto the ground there. */
  private leaves({ sheet }: Home): void {
    const { tread } = this, [last] = sheet.tube.slice(-1), [before = last] = sheet.tube.slice(-2), far = Math.hypot(last.x - before.x, last.z - before.z) || 1, x = last.x + ((last.x - before.x) / far) * DOOR, z = last.z + ((last.z - before.z) / far) * DOOR;
    const floor = this.floorAt(x, z);
    for (let i = 0; i < 4; i += 1) tread.foresees(x, z, floor);
    tread.clings(set(this.p, x, floor, z), set(this.up, 0, 1, 0), normalize(set(this.ahead, before.x - last.x, 0, before.z - last.z), v3(1, 0, 0)), 0);
    this.aloft = false;
    this.where = 'ground';
  }

  private floorAt(x: number, z: number): number {
    const down = this.tread.comesDown(x, z);
    return Number.isFinite(down) ? down : this.around.ground.groundAt(world(x, z));
  }

  // ---- Where she is ------------------------------------------------------------------------------------------

  protected override stays(dt: number): void {
    const { home } = this;
    if (!this.aloft || home === null) super.stays(dt);
    else if (this.drops < 0) this.stops_(home, dt);
  }

  /** She keeps where she is, on her sheet or in her tube. */
  private stops_(home: Home, dt: number): void {
    if (this.where === 'tube') this.sits_(home, dt);
    else this.goes(home, 0, 0, 0, dt, true);
  }

  /** In her tube or on the ramp out of it, so far down, facing as she faces: out of it or into it. */
  private sits_({ sheet, ramp: long, lip }: Home, dt: number): void {
    const { p, up, ahead, tread } = this, facesOut = Math.sin(tread.heading) * sheet.out.x + Math.cos(tread.heading) * sheet.out.z >= 0;
    const r = sheet.inTube(Math.max(0, this.down), p, up, ahead);
    if (this.down < 0) {
      // The ramp: from the mouth of the tube up to the sheet, and as she comes up she lies more and more as the sheet does.
      const t = Math.min(1, -this.down / Math.max(1e-6, long)), top = v3();
      sheet.topAt(lip.x, lip.z, top);
      set(p, p.x + (lip.x - p.x) * t, p.y + (lip.y - p.y) * t, p.z + (lip.z - p.z) * t);
      normalize(set(up, up.x + (top.x - up.x) * t, up.y + (top.y - up.y) * t, up.z + (top.z - up.z) * t));
      normalize(set(ahead, -(lip.x - sheet.mouth.x), -(lip.y - p.y) * (1 - t), -(lip.z - sheet.mouth.z)), ahead);
      const d = ahead.x * up.x + ahead.y * up.y + ahead.z * up.z;
      normalize(set(ahead, ahead.x - up.x * d, ahead.y - up.y * d, ahead.z - up.z * d));
    }
    else if (this.down < LIES * this.long) {
      // Right in the mouth she lies over its lip, as the sheet does there, her end down the tube: so she is seen from out on the sheet, and sees.
      const t = 1 - this.down / (LIES * this.long), top = v3();
      sheet.topAt(lip.x, lip.z, top);
      normalize(set(up, up.x + (top.x - up.x) * t, up.y + (top.y - up.y) * t, up.z + (top.z - up.z) * t));
      const d = ahead.x * up.x + ahead.y * up.y + ahead.z * up.z;
      normalize(set(ahead, ahead.x - up.x * d, ahead.y - up.y * d, ahead.z - up.z * d), v3(-sheet.out.x, 0, -sheet.out.z));
    }
    // Where it is narrower than she is thick she is nearer to its middle.
    const thick = this.n.thick * this.size, lifts = Math.max(0, thick - 0.5 * r) * (this.down >= 0 ? 1 : 0);
    set(p, p.x + up.x * lifts, p.y + up.y * lifts, p.z + up.z * lifts);
    if (facesOut) set(ahead, -ahead.x, -ahead.y, -ahead.z);
    copy(this.lean, up);
    tread.clings(p, up, ahead, dt);
    // Which way she faces over the ground stays hers to say: straight up a steep tube it would be nowhere.
    tread.heading = facesOut ? Math.atan2(sheet.out.x, sheet.out.z) : Math.atan2(-sheet.out.x, -sheet.out.z);
  }

  /** Along her tube to so far down it, facing out (`out`) whichever way she goes. True: she is there. */
  private climbs(home: Home, to: number, speed: number, out: boolean, dt: number): boolean {
    const { tread } = this, off = to - this.down, step = speed * dt, o = home.sheet.out;
    this.wants = speed;
    this.down = Math.abs(off) <= step ? to : this.down + Math.sign(off) * step;
    tread.heading = out ? Math.atan2(o.x, o.z) : Math.atan2(-o.x, -o.z);
    this.sits_(home, dt);
    return this.down === to;
  }

  /** On the sheet that way, one long, so far. `through`: it needn't be her way, and she looks for none other. False: the sheet ends there, and she stays where she is. */
  private goes({ sheet }: Home, x: number, z: number, far: number, dt: number, through: boolean): boolean {
    const { tread, p, up, lean, ahead } = this, { at: { wx, wz }, heading } = tread;
    let nx = wx + x * far, nz = wz + z * far, top = sheet.topAt(nx, nz, up), went = true;
    if (top === null && far > 0 && !through) {
      // Round the mouth, or along the rim.
      for (const a of ASIDE) {
        const c = Math.cos(a), s = Math.sin(a);
        nx = wx + (x * c + z * s) * far;
        nz = wz + (z * c - x * s) * far;
        top = sheet.topAt(nx, nz, up);
        if (top !== null) break;
      }
    }
    if (top === null) {
      went = false;
      nx = wx;
      nz = wz;
      top = sheet.topAt(nx, nz, up) ?? tread.height;
    }
    const k = dt > 0 ? 1 - Math.exp(-dt / LEANS_IN) : 1, s = Math.sin(heading), c = Math.cos(heading);
    normalize(set(lean, lean.x + (up.x - lean.x) * k, lean.y + (up.y - lean.y) * k, lean.z + (up.z - lean.z) * k));
    const d = s * lean.x + c * lean.z;
    normalize(set(ahead, s - lean.x * d, -lean.y * d, c - lean.z * d), v3(s, 0, c));
    tread.clings(set(p, nx, top, nz), lean, ahead, dt);
    tread.heading = heading;
    return went;
  }

  /** On the sheet toward that spot, turning as she goes. False: there is no getting there. */
  private walksTo(home: Home, x: number, z: number, speed: number, dt: number): boolean {
    const { tread, n } = this, way = Math.atan2(x - tread.at.wx, z - tread.at.wz), off = tread.turns(way, n.turns, dt), pace = speed * Math.min(1, Math.max(0.15, Math.cos(off) * 1.4 - 0.4));
    this.wants = speed;
    return this.goes(home, Math.sin(way), Math.cos(way), Math.min(pace * dt, Math.hypot(x - tread.at.wx, z - tread.at.wz)), dt, false);
  }

  /** Home from wherever she is: over the sheet to where the ramp comes out, down that, and into the tube so far, cm. True: she is there. */
  private comesHome(home: Home, speed: number, dt: number, to = this.n.lurks * this.size): boolean {
    const { tread, size } = this, { lip, ramp: long } = home;
    this.wants = speed;
    if (this.where === 'sheet') {
      const far = Math.hypot(lip.x - tread.at.wx, lip.z - tread.at.wz);
      if (far > 2 * THERE * size + speed * dt) {
        if (!this.walksTo(home, lip.x, lip.z, speed, dt)) this.where = 'tube';
        else return false;
      }
      this.where = 'tube';
      this.down = -long;
    }
    return this.climbs(home, to, speed, true, dt);
  }

  // ---- She falls ---------------------------------------------------------------------------------------------

  private slips(): void {
    this.lets();
    this.meal = this.carries = this.stored = null;
    this.hides = this.cowers = 0;
    this.scared = false;
    this.drops = 0;
  }

  /** Straight down, and the right way up as she goes. */
  private goesDown(dt: number): void {
    const { tread, p, up, ahead } = this, { at: { wx, wz }, forward: f } = tread, k = 1 - Math.exp(-dt / 0.06);
    this.drops = Math.min(FASTEST, this.drops + FALLS * dt);
    const y = tread.height - this.drops * dt, floor = this.around.ground.groundAt(world(wx, wz));
    normalize(set(up, tread.up.x * (1 - k), tread.up.y + (1 - tread.up.y) * k, tread.up.z * (1 - k)));
    const d = f.x * up.x + f.y * up.y + f.z * up.z;
    normalize(set(ahead, f.x - up.x * d, f.y - up.y * d, f.z - up.z * d), v3(1, 0, 0));
    if (y > floor) {
      tread.clings(set(p, wx, y, wz), up, ahead, dt);
      return;
    }
    for (let i = 0; i < 4; i += 1) tread.foresees(wx, wz, floor);
    tread.clings(set(p, wx, floor, wz), up, ahead, dt);
    this.aloft = false;
    this.where = 'ground';
    this.drops = -1;
  }

  // ---- On the ground -----------------------------------------------------------------------------------------

  private onGround(dt: number): void {
    if (this.staggers(dt) || this.isHung(dt) || super.hasMissed(dt)) return;
    const { n, size, tread, home } = this, k = this.foe();
    if (k !== null) {
      // Only her fangs, where she stands: she runs at nobody out here.
      this.prey = this.eyes = k;
      this.after = k.who.name;
      if (this.walksUpTo(k, this.gapTo(k), n.strikes * size, n.flees * size, dt)) return;
      this.begins('watches');
      if (Math.abs(tread.turns(tread.heading + k.off, n.turns, dt)) < FACES && this.hasBreath(this.attack('bite').costs)) this.begins(this.sign);
      else this.stays(dt);
      return;
    }
    this.lets();
    this.eyes = null;
    if (home === null) {
      if (this.goesAlong(dt)) return;
      this.wants = n.walks * size;
      this.idles(dt, false);
      return;
    }
    // By her back door, until it is quiet. Then in again.
    const { sheet } = home, [last] = sheet.tube.slice(-1), far = Math.hypot(last.x - tread.at.wx, last.z - tread.at.wz), comes = this.nearest();
    this.hides -= dt;
    if (this.hides > 0 || (comes !== null && comes.far < n.clear * size)) {
      if (comes !== null && comes.far < n.clear * size) {
        // Away from whoever is near, as far as she gets on foot, but no farther from her door than she dares.
        const away = tread.heading + comes.off + Math.PI;
        this.begins('walks');
        this.wants = n.walks * size;
        if (far < n.leash && tread.walks(world(tread.at.wx + Math.sin(away) * OUTSIDE, tread.at.wz + Math.cos(away) * OUTSIDE), this.wants, n.turns, dt)) return;
      }
      this.begins('stands');
      this.stays(dt);
      return;
    }
    if (far > DOOR + THERE) {
      this.begins('walks');
      this.wants = n.walks * size;
      if (tread.walks(world(last.x, last.z), this.wants, n.turns, dt) && far > DOOR + this.wants * dt) return;
    }
    tread.leaves();
    this.aloft = true;
    this.where = 'tube';
    this.down = sheet.deep;
    this.scared = false;
    this.sits_(home, dt);
  }

  protected comesUp(): void {
    this.begins('walks');
    this.wants = this.n.walks * this.size;
  }

  /** Whoever is right before her and has bitten her. She goes after nobody, unless she belongs to somebody and was told to. */
  private foe(): Known | null {
    const told = this.toldOf();
    if (told !== null) return told;
    let best: Known | null = null;
    for (const k of this.near) {
      if (this.isOn(k) || this.gapTo(k) > this.n.strikes * this.size || !this.bitesBack(k)) continue;
      if (best === null || k.far < best.far) best = k;
    }
    return best;
  }
}
