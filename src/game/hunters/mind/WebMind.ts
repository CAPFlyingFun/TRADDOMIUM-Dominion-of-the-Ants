/**
 * ONE WHO HUNTS WITH A WEB: the black widow, and the orb weaver in her wheel. All of it is told of the widow here. Where another one goes about it in a way of her own, that is a number of hers or an act (`WebWays` in `numbers.ts`).
 *
 *   SHE SITS        in her tent by day, and out under her web by night (`seatsIn.ts`). Whoever passes near the web, or under it, and touches nothing has nothing to fear. She sees next to nothing
 *   SHE FEELS       what shakes her threads (`Stirs.ts`), and by that alone she knows of anybody. A little makes her turn and listen, a lot makes her come, the hungrier she is the sooner. Whoever is too strong for her, or in too much company,
 *                   she lets be, and gets into her tent
 *   SHE COMES       along her threads (`Climb.ts`). When it grows quiet on the way she stops and listens, and after a while she turns back. She follows nobody who has got out of her web
 *   SILK            comes first. She turns her ball to whoever hangs there and combs silk out of it (`combs`), and that is the sign. Then she throws it
 *   THE BITE        comes only when there is silk round somebody, and has a sign of its own (`drums`). After it she hangs back, out of reach, and lets her venom work
 *   THE MEAL        is where somebody hangs. Somebody small she takes home to her tent. When she isn't hungry she only winds more and more silk round her (`wraps`) and leaves her for later: that one can still be freed. Hungry, she comes back for her.
 *                   A fly or the like she bites then as well, and hangs it away dead (`Held.isStill`). Those are what she eats first when she gets hungry
 *   SHE IS BITTEN   by somebody who comes at her from outside, and fights back or gets away into her tent, as is her way with that one. Whoever hangs in her web may bite as she likes, she goes on. Badly hurt or with too many round her she always
 *                   gets away
 *   SHE MENDS IT    by night, one thread after another. Which one it is just now says the web's own book (`webs/state.ts`), whether anybody looks or not. Whoever looks sees her at it: she works at its one end and then at the other, with her last
 *                   legs, and where it belongs on the ground she lets herself down to fasten it there
 *   SHE IS FRIGHTENED  by somebody big right beside her, by whoever bites her for the first time, and by whoever shakes her web and is too strong for her. The orb weaver throws herself about on her feet then, so that all of her wheel swings and
 *                   nobody can tell any more where she is (`scares`), and whoever has bitten her and is right beside her is knocked away. That takes her breath. When it is no good, for she is bitten once more, badly hurt or has too many round her, she lets herself down on a thread of her own (`down`), hangs
 *                   there for a while and climbs back up. Bitten there again and again she lets go and falls
 *   KNOCKED OUT     she stays in her web, limp, wherever on it that comes over her, and hangs there until she wakes up (Joshua, 2026-12-31: one of them fell out of it and into the tree). Only when the thread she hangs on is torn she falls
 *   BESIDE A TRUNK  or a stone, where her tent is, she keeps off it as far as she is thick (`Beside.ts`): her place on her threads is one thing, and where her body has room another
 *   ON THE GROUND   she is only when there was nothing left for her to hold on to. There she is slow and wants back, up the nearest thread that leads there. Only whoever bites her or won't let her be has to do with her
 *
 * NOTHING COMES WITHOUT A SIGN here either: `combs` and `drums` both take longer than anybody needs to see them. And whatever lands does so by where everybody is in that moment.
 *
 * Pure. The server runs this file.
 */
import { world } from '../../../engine/world/coords';
import { copy, normalize, set, v3, type Vec3 } from '../../vec';
import { longOf } from '../../webs/bodies';
import { sortOf } from '../../webs/contract';
import type { Held } from '../../webs/snare';
import { whatOf } from '../../webs/Snares';
import type { On } from '../../webs/ways';
import { CLOCK } from '../../wildlife/clock';
import { PICKS } from '../../wildlife/habits';
import type { Act } from '../contract';
import { LONG } from '../widow/plan';
import { daresAll, daresOf } from './chance';
import { Beside } from './Beside';
import { Climb } from './Climb';
import type { Around, Doing, HunterSeat, Lodge, Somebody } from './contract';
import { HunterMind, MINDS as REMEMBERS, type Meal } from './HunterMind';
import { wideOf, type Known, type Nears, type Spun } from './Mind';
import { WIDOW, type Make, type WebNumbers } from './numbers';
import { seatsIn, type Post } from './seatsIn';
import { Stirs } from './Stirs';

/** The middle of somebody is so much of her length over where her feet are. */
const MIDDLE = 0.2;
/** Radians: she faces somebody, or has her back to her; and somebody has got too far round while she gave her sign. */
const FACES = 0.35, ASKEW = 0.9;
/** cm at her mean size: no farther than this from where she wants to be she is there. cm and s: somebody has moved so far since she set out that she looks for another way to her, and no sooner than after so long. */
const THERE = 0.2, MOVED = 0.5, AGAIN = 0.4;
/** cm at her mean size: to somebody none of her threads leads to she lets herself down on one of her own, no farther than that, and from no farther aside than that. And a cm aside, or up, is as bad as so many down. */
const DOWN = 9, ASIDE = 2.5, WORSE = 3;
/** cm/s at her mean size: no faster than this she walks up to somebody on the ground, however fast she is on her threads. */
const ON_FOOT = 6.5;
/** cm at her mean size: so near to the foot of a thread she takes hold of it. */
const HOLD = 0.4;
/** cm/s at her mean size: a lunge. And of how fast she comes so much when she hangs back. */
const LUNGES = 4.5, SLOWER = 0.6;
/** cm at her mean size: so near to somebody she is right over her, and there is nothing to turn to. cm/s: so she draws back for her bite, if her fangs have gone past. */
const OVER_HER = 0.4, DRAWS_BACK = 1.6;
/** s: so often she jolts her web while she throws herself about in it, and how hard, 0..1. Bitten once more within so long she has had enough of that. And s until whoever is too near is knocked away by it: up to there it is the sign. */
const SWINGS = 0.24, QUAKES = 0.5, ENOUGH = 8, KNOCKS = 0.85;
/** She gets at nobody who is so far over her back, or on the other side of her web: the cosine of how far. */
const OVERHEAD = 0.75;
/** cm at her mean size: no nearer to the ground than this she lets herself down. */
const OFF_THE_GROUND = 2.5;
/** cm/s²: so she falls, and cm/s: no faster than that. */
const FALLS = 500, FASTEST = 120;
/** Of the time until her silk is round somebody so much goes by before it has left her. */
const FLUNG = 0.45;
/** s: whoever dies no later than this after her bite has died of it, for her venom takes its time. */
const DIED = 9;
/** s: as long as somebody she doesn't dare go for shakes her web she stays in her tent for so much longer. */
const COWERS = 3;
/** So much what somebody is worth to eat counts when she shakes the web, 0 not at all .. 1 for as much as the shaking does. */
const LIKES = 0.5;
/** cm at her mean size: so high over the ground she stops when she lets herself down to fasten a thread there. */
const OVER = 0.9;
/** cm at her mean size: a thread begins so near to how high she stands on the ground that she can take hold of it. s: one she couldn't get to she tries again after so long. */
const LOW = 1.2, TRIES = 10;

/** cm at her mean size: whoever fell asleep no farther than this from one of her threads hung in her web. */
const HUNG = 3;

/** What she is mending: which thread, at which of its ends she is or is on her way to, whether she is there, s until she goes on, at work or after both ends at rest, and when she was at it last. */
interface Job {
  readonly thread: number;
  end: 0 | 1;
  isThere: boolean;
  waits: number;
  at: number;
}
/** s: whoever has been away from it for longer begins there anew. */
const AWAY = 1;

/** All she has of a web. */
interface Home {
  readonly lodge: Lodge;
  readonly climb: Climb;
  readonly stirs: Stirs;
  readonly den: Post;
  readonly post: Post;
}

const apart = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export class WebMind extends HunterMind<WebNumbers> {
  /** Null: she has no web, and lives on the ground. */
  private readonly home: Home | null;
  /** Threads that have come loose from the ground and hold somebody. She goes down beside them, not on them. */
  private readonly laden = new Set<number>();
  /** Where she is bound for on her web: whom to, or which seat, where that one was when she set out, how near to it, by what the web was like then, and how long ago that was, s. '': nowhere. */
  private bound = '';
  private readonly boundAt = v3();
  private boundTo = 0;
  private boundBy = NaN;
  private boundFor = 0;
  /** s until she sets out, or until she comes again: then she hangs back meanwhile. */
  private waits = 0;
  private hangsBack = false;
  /** Throws of silk so far. What she is at has done what it does already. s she has been winding since silk came out of her last. And s it has been quiet on her way. */
  private cast = 0;
  private hasDone = false;
  /** What her last sign was for. And whether she has shown that she is about to set out for this one. */
  private gave: 'silk' | 'bite' = 'silk';
  private hasStirred = false;
  private wound = 0;
  private quiet = 0;
  /** s left in her tent, and until too many can drive her off once more. `beaten`: she has broken off for being hurt, which she does once. `scared`: somebody has bitten her whom she gets away from. */
  private hides = 0;
  private driven = 0;
  private beaten = false;
  private scared = false;
  /** Until when she throws herself about (`age`), and when somebody has bitten her into that last. She has what was hung up in her jaws and is on her way home with it. */
  private wild_ = 0;
  private stung = -Infinity;
  private hauls = false;
  /** Those she has wound up for later who live. s until she tries again to get at one that is dead, for she couldn't. And whom she listens to, by name. */
  private readonly larder = new Set<string>();
  private lean = 0;
  private listens: string | null = null;
  private job: Job | null = null;
  /** She gets to neither end of that one, by what the web was like then. */
  private barred = '';
  /** cm/s she falls. Less than nothing: she doesn't. */
  private drops = -1;
  /** The foot of the thread she makes for on the ground, by what the web was like, and those she couldn't get to and until when, s. */
  private upBy = NaN;
  private upOn: On | null = null;
  private readonly shut = new Map<number, number>();
  private isNew = true;
  private readonly above = v3();
  /** Where the one was whom her bite has brought down, cm from the middle of the web. And: what she eats was hung up for later, so somebody may take it from her. */
  private readonly fell = v3();
  private isStored = false;
  private readonly place = v3();
  /** What keeps her body out of the trunk or stone her web hangs on. */
  private readonly beside: Beside;
  private readonly her = v3();
  private readonly way = v3();

  constructor(seat: HunterSeat, make: Make<WebNumbers> = WIDOW, long = LONG) {
    super(seat, make, long);
    this.beside = new Beside(seat.species, this.size);
    const { lodge } = seat, seats = lodge === undefined ? null : seatsIn(lodge.web, this.n.lower, this.long);
    if (lodge === undefined || seats === null) {
      this.home = null;
      return;
    }
    this.home = { lodge, climb: new Climb(lodge.web, seats.den.on, seats.den.way, this.size), stirs: new Stirs(lodge), ...seats };
    this.tread.leaves();
    this.aloft = true;
  }

  // ---- What she is told ---------------------------------------------------------------------------

  override step(dt: number, health: number, around: Around): void {
    const { home, laden } = this;
    if (home !== null) {
      const { lodge: { held, web }, stirs } = home;
      stirs.hears(this.seat.name, this.n.fades, dt);
      laden.clear();
      for (const { threads } of held) for (const thread of threads) if (sortOf(web, thread) === 'foot') laden.add(thread);
    }
    super.step(dt, health, around);
  }

  override dies(): void {
    super.dies();
    if (this.aloft) this.slips();
  }

  /** Asleep she stays where she hangs: her claws hold on by themselves. One that was asleep when somebody came near is where it came over her. */
  override knocked(): void {
    const { home, drops, isNew, isDead, isAsleep } = this;
    if (isDead || isAsleep) return;
    super.knocked();
    if (home === null || !this.aloft || drops >= 0) return;
    this.meal = null;
    this.hides = this.wild_ = 0;
    this.scared = this.hauls = false;
    this.rests(home);
    if (isNew) this.liesThere(home);
    if (this.aloft) this.begins('sleeps');
  }

  /** On the thread that is nearest to where she fell asleep, or on the ground, if that is where she was. */
  private liesThere({ climb, post, lodge: { web: { at: o } } }: Home): void {
    const { now } = this.seat;
    this.isNew = false;
    if (now?.height === undefined) return;
    const { at: { wx, wz }, height } = now, on = climb.ways.nearest(set(this.her, wx - o.x, height - o.y, wz - o.z), HUNG * this.size, (thread) => climb.ways.bears(thread) && !this.isNoWay(thread));
    if (on !== null) {
      climb.put(on, post.way);
      return;
    }
    this.tread.isPut(now.at, height, v3(0, 1, 0), post.way, 0);
    this.aloft = false;
  }

  /** Whoever shakes her web or hangs in it she knows of, wherever that is. */
  protected override hears(name: string): boolean {
    return this.home !== null && (this.home.stirs.of(name) !== null || this.heldOf(name) !== null);
  }

  protected override sees(k: Known): boolean {
    if (!this.aloft || this.home === null) return super.sees(k);
    const stir = this.home.stirs.of(k.who.name);
    return this.isOn(k) || (stir !== null && stir.ago < 1) || this.gapTo(k) < this.n.feels * this.size;
  }

  /** To whoever hangs in her web she has come herself. */
  protected override suffers(k: Known, dt: number): void {
    if (!this.aloft) super.suffers(k, dt);
    else if (this.isOn(k)) this.meets(k.who.name).minds = true;
  }

  protected isBitten(k: Known): void {
    // Somebody comes after her into her tent. A few of those bites, and she fights again. On her thread there is nothing left but to let go of it.
    if (this.hides > 0) {
      this.hides -= this.n.pauses / 3;
      if (this.hides <= 0 && this.isOnHerThread) this.slips();
    }
    // From whoever hangs in her web she doesn't get away for a bite. And whom she can't get at she can't fight.
    else if (this.aloft && this.heldOf(k.who.name) === null && (this.shies(k) || (this.n.ways.scares !== undefined && !this.bitesBack(k)))) {
      if (this.n.ways.scares !== undefined && this.age - this.stung > ENOUGH) this.frightens();
      else this.scared = true;
      this.stung = this.age;
      if (this.isSign) this.begins(this.idle);
    }
  }

  // ---- What she says --------------------------------------------------------------------------------

  protected get quickest(): number {
    return this.n.hurries;
  }

  override get isCalm(): boolean {
    const { home } = this;
    if (home === null || !this.aloft) return super.isCalm;
    return this.prey === null && this.lasts === 0 && this.drops < 0 && this.meal === null && home.climb.left <= 0 && home.stirs.loudest === null && home.lodge.shakes.length === 0;
  }

  protected override get doing(): Doing {
    if (this.meal !== null) return 'eats';
    if (this.hides > 0) return 'flees';
    if (this.isFrightened || (this.prey === null && this.lasts > 0 && this.act === this.n.ways.scares)) return 'defends';
    if (this.prey !== null) return this.hasReason(this.prey) ? 'defends' : 'hunts';
    if (this.home === null || !this.aloft) return this.after === null ? super.doing : 'defends';
    // One who sits and waits in her web is resting, however hungry she is.
    return this.listens !== null || this.home.climb.left > 0 ? 'about' : 'rests';
  }

  protected override get on(): string | null {
    return this.meal === null ? this.after ?? this.listens : whatOf(this.meal.name);
  }

  override get web(): Lodge | null {
    return this.aloft && this.drops < 0 ? this.home?.lodge ?? null : null;
  }

  /** The thread she is at work on just now, by its number. Null: on none. */
  get mends(): number | null {
    return this.job?.isThere === true && this.prey === null && this.act === this.mending ? this.job.thread : null;
  }

  override get nears(): Nears | null {
    const { prey, aloft, quiet, bound } = this;
    return prey === null || !aloft ? null : quiet > 0 ? 'listens' : bound === prey.who.name ? 'comes' : null;
  }

  /** She stands over somebody and wraps her: nothing else says beforehand that there will be silk round that one. */
  override get warns(): number | null {
    const { act, since, lasts, hasDone, prey, n: { ways: { silk }, casts } } = this;
    return silk.sign !== null || act !== silk.does || this.gave !== 'silk' || hasDone || prey === null ? null : Math.min(1, since / (lasts * casts));
  }

  override get spins(): Spun | null {
    const { prey, spun, act, aloft, since, lasts, n: { ways: { silk, winds }, casts } } = this, who = spun ?? (aloft ? prey?.who ?? null : null);
    if (who === null || (act !== silk.does && act !== winds)) return null;
    return { who, far: act === winds ? 1 : Math.min(1, Math.max(0, since / (lasts * casts) - FLUNG) / (1 - FLUNG)) };
  }

  /** Where the thread of her own begins that she has let herself down on, x = wx, y = height, z = wz. Null: she is on none. */
  get line(): Vec3 | null {
    const { home, above } = this, on = home === null || !this.aloft || this.drops >= 0 ? null : home.climb.on;
    if (home === null || on === null || !('on' in on)) return null;
    const { climb: { ways }, lodge: { web: { at } } } = home, { x, y, z } = ways.at(on.on, above);
    return set(above, at.x + x, at.y + y, at.z + z);
  }

  // ---- What she does next, the most urgent first -----------------------------------------------------

  protected chooses(dt: number): void {
    const { home } = this;
    this.driven -= dt;
    this.lean -= dt;
    this.listens = null;
    if (!this.aloft || home === null) {
      this.onGround(dt);
      return;
    }
    if (this.isNew) this.wakes(home);
    if (this.drops >= 0) this.goesDown(dt);
    else if (this.isAsleep) {
      this.begins('sleeps');
      this.stays(dt);
    }
    else if (this.keepsHold(home) && !this.staggers(dt) && !this.isHung(dt) && !this.getsAway(home, dt) && !this.isWild(home) && !this.eats(dt)) {
      this.heeds(home);
      if (this.prey !== null) this.goesFor(home, this.prey, dt);
      else {
        if (this.meal === null) this.dines(home);
        if (!this.eats(dt)) this.lurks(home, dt);
      }
    }
  }

  /** She is where she would be at this time of day, or at her meal. */
  private wakes(home: Home): void {
    const { climb, post, lodge } = home, { meal } = this, one = meal === null ? undefined : lodge.held.find(({ who, isStill }) => isStill && whatOf(who) === meal.name);
    this.isNew = false;
    if (this.isOut) climb.put(post.on, post.way);
    if (meal === null || one === undefined) return;
    // What she is at hangs there: she sits before it.
    this.carries = null;
    this.meal = { ...meal, name: one.who };
    this.isStored = true;
    const on = this.lays(home, this.meal) ? this.leavesFor(home, one.who) : null;
    if (on !== null) climb.put(on, normalize(set(this.way, this.her.x - climb.p.x, this.her.y - climb.p.y, this.her.z - climb.p.z), post.way));
  }

  // ---- Whom she goes for -----------------------------------------------------------------------------

  /** Whoever hangs there dead is nobody to go for. */
  private heldOf(name: string): Held | null {
    return this.home?.lodge.held.find(({ who, isStill }) => who === name && !isStill) ?? null;
  }

  /** What she makes of a jolt just now: the more the hungrier she is, and less at the time of day when she sits in her tent. */
  private get urge(): number {
    const { hunger, n: { sated, famished, byDay }, habits: { hunger: { seeks } } } = this;
    return (hunger < seeks ? sated + (1 - sated) * (hunger / seeks) : 1 + (famished - 1) * ((hunger - seeks) / Math.max(0.01, 1 - seeks))) * (this.isOut ? 1 : byDay);
  }

  /** Does she dare go for her, strong as that one is and with all who are beside her in the web? */
  private dares(k: Known): boolean {
    const { habits, hunger, counts, health, n } = this;
    return health > n.hurt && k.who.counts <= daresOf(habits, hunger) * counts && this.companyOf(k, habits.begins.beside) <= daresAll(habits, hunger) * counts;
  }

  private heeds(home: Home): void {
    const { prey } = this;
    if (prey !== null && !this.isThere(prey)) {
      // She isn't there any more. Has she died of her bite?
      const isDown = !prey.isUnder && this.bitWhom === prey.who.name && this.age - this.bitAt < DIED;
      this.lets();
      if (isDown) this.sitsDownTo(prey);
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
  private callOf({ stirs, lodge }: Home, k: Known): number {
    const { n, size, prey, around: { temper = 1 } } = this, { who: { name, counts }, bored, likes } = k, held = this.heldOf(name), gap = this.gapTo(k), near = 1 / (1 + gap / PICKS.near);
    if (this.isOn(k)) return 0;
    // Whoever bites her and is within reach, in her web or not.
    if (this.bitesBack(k) && gap < n.spans * size) return 10 * PICKS.angry * near;
    if (held === null) return 0;
    if (k === prey) return 10 * near;
    if (bored > 0) return 0;
    if (this.larder.has(name)) return this.isHungry ? near : 0;
    const much = (stirs.of(name)?.much ?? 0) * this.urge * (1 - LIKES * (1 - likes));
    // When she is full, and enough of it hangs there already, she has no use for more.
    if (much < n.rouses || (counts <= 0 && !this.isHungry && lodge.held.reduce((all, { isStill }) => all + (isStill ? 1 : 0), 0) >= CLOCK.web.keeps)) return 0;
    // Whether she begins with somebody who can defend herself is the world's to say as well, once for a meeting.
    if (counts > 0 && this.meets(name).lot >= temper) return 0;
    if (this.dares(k)) return much * near;
    if (this.n.ways.scares === undefined) this.hides = Math.max(this.hides, COWERS);
    else this.frightens();
    return 0;
  }

  /** That one has bitten her, and will be bitten for it: she fights back, and can get at her. One who throws herself about gets at nobody who is right over her back or on the other side of her web. */
  private bitesBack(k: Known): boolean {
    if (!(k.bit < REMEMBERS && this.answers(k))) return false;
    if (this.n.ways.scares === undefined || !this.aloft) return true;
    const { who: { at, height, length } } = k, { at: { wx, wz }, height: y, up } = this.tread, dx = at.wx - wx, dy = height + MIDDLE * length - y, dz = at.wz - wz;
    return Math.abs(dx * up.x + dy * up.y + dz * up.z) < OVERHEAD * Math.hypot(dx, dy, dz);
  }

  protected override lets(bored = false): void {
    super.lets(bored);
    this.waits = this.cast = this.quiet = this.wound = 0;
    this.hangsBack = this.hasStirred = false;
    this.bound = '';
  }

  // ---- To somebody in her web --------------------------------------------------------------------------

  private goesFor(home: Home, k: Known, dt: number): void {
    const { n, size } = this, { name, counts } = k.who, held = this.heldOf(name), gap = this.gapTo(k), isFoe = this.bitesBack(k);
    this.eyes = k;
    this.after = name;
    // She is out of it.
    if (held === null && !(isFoe && gap < n.spans * size)) {
      this.lets();
      return;
    }
    if (this.waits > 0) {
      this.waits -= dt;
      if (this.hangsBack && gap < n.draws * size) this.goesTo(home, 'den', n.comes * size * SLOWER, dt);
      else {
        this.rests(home);
        this.aims(home, k, false, dt);
      }
      return;
    }
    this.hangsBack = false;
    if (n.ways.stirs !== null && !this.hasStirred && held !== null) {
      this.hasStirred = true;
      this.starts(n.ways.stirs);
      return;
    }
    const wound = held?.wound ?? 0, isFull = !this.isHungry && !isFoe && !this.hasReason(k);
    // She is wound up well, and hangs there until somebody is hungry. Whoever is small is bitten first.
    if (isFull && wound >= n.wraps && counts > 0) {
      this.larder.add(name);
      this.lets();
      return;
    }
    // One throw will do for somebody small. And with none round her any more there is no bite.
    const throws = counts > 0 ? n.silks : 1, isLater = isFull && wound < n.wraps, isWinding = isLater && wound > 0 && this.cast >= throws && n.ways.winds !== n.ways.silk.does;
    // One who has to stand over somebody for it wraps nobody who isn't in her web.
    const isSilk = (held !== null || n.ways.silk.away) && (isLater || wound <= 0 || (this.cast < throws && wound < throws * (this.attack('silk').winds ?? 1))), short = isSilk && !isWinding ? n.flings : isWinding || n.ways.bite.nears !== null ? n.keeps : n.strikes;
    if (gap > (short + THERE) * size) {
      const stir = home.stirs.of(name);
      // Nothing comes from there any more. By touch she knows of her anyway, and by her own silk.
      if (wound <= 0 && gap > n.feels * size && (stir === null || stir.much * this.urge < n.quiet)) {
        this.begins(n.ways.rests);
        this.rests(home);
        this.aims(home, k, false, dt);
        if ((this.quiet += dt) > n.plucks) this.lets();
        return;
      }
      this.quiet = 0;
      this.middleOf(k.who, home, this.her);
      const isThere = this.comesTo(home, name, short * size, n.comes * size, dt);
      if (isThere === null) this.lets(true);
      // That one has swung away from there a little.
      else if (isThere && this.boundFor > AGAIN) this.bound = '';
      return;
    }
    this.quiet = 0;
    if (isWinding) {
      this.winds(home, k, dt);
      return;
    }
    this.begins(n.ways.rests);
    // Right over her there is nothing to turn to.
    if (gap < OVER_HER * size) this.stays(dt);
    else if (this.aims(home, k, isSilk && n.ways.silk.away, dt) > FACES) return;
    if (this.hasBreath(this.attack(isSilk ? 'silk' : 'bite').costs)) this.gives(isSilk ? 'silk' : 'bite');
  }

  /** She turns her round and round with her last legs, and winds more and more silk about her. */
  private winds(home: Home, k: Known, dt: number): void {
    this.begins(this.n.ways.winds);
    this.aims(home, k, true, dt);
    if ((this.wound += dt) < this.n.spins) return;
    this.wound = 0;
    if (this.spends(this.attack('silk').costs)) this.strikes(k, 'silk');
  }

  /** cm from where she holds on to the middle of somebody. */
  private gapTo({ who }: Known): number {
    const { tread: { at: { wx: x, wz: z }, height: h }, beside: { off } } = this, wx = x - off.x, height = h - off.y, wz = z - off.z, { at, height: y, length } = who;
    return Math.hypot(at.wx - wx, y + MIDDLE * length - height, at.wz - wz);
  }

  /** Where the middle of somebody is, cm from the middle of the web. */
  private middleOf({ at, height, length }: Somebody, { lodge: { web: { at: o } } }: Home, out: Vec3): Vec3 {
    return set(out, at.wx - o.x, height + MIDDLE * length - o.y, at.wz - o.z);
  }

  /** A thread that is no way for her: torn, or come loose with somebody on it. */
  private readonly isNoWay = (thread: number): boolean => this.laden.has(thread) || (this.home?.lodge.isTorn(thread) ?? true);

  /** Where on her web she has to go to get at somebody: to the upper end of the thread that has her, for its lower end has come loose, or to where she can let herself down to her best. Null: she gets at her from nowhere. */
  private leavesFor({ climb: { ways, foot, on }, lodge: { web } }: Home, name: string): On | null {
    const { her, way, size, laden } = this;
    if (this.isNoWay(foot.thread)) return null;
    const far = ways.farFrom((foot.t < 0.5 ? web.from : web.to)[foot.thread], this.isNoWay, true);
    let best: On | null = null, least = Infinity;
    for (const thread of this.heldOf(name)?.threads ?? []) {
      if (!laden.has(thread) || far[web.from[thread]] === Infinity) continue;
      const top = ways.placeAt(web.from[thread], this.isNoWay), off = top === null ? Infinity : apart(ways.at(top, way), her);
      if (off >= least) continue;
      least = off;
      best = top;
    }
    if (best !== null) return best;
    const looks = (on: On, less: number): void => {
      const { x, y, z } = ways.at(on, way), aside = Math.hypot(x - her.x, z - her.z), down = y - her.y, off = WORSE * aside + (down > 0 ? down : -WORSE * down) - less;
      if (aside > ASIDE * size || off >= least) return;
      least = off;
      best = on;
    };
    // She hangs on such a thread already, and doesn't climb up again for a better one that is hardly nearer.
    if ('on' in on) looks(on.on, WORSE * size);
    for (const at of ways.around(her, DOWN * size)) if (ways.bears(at.thread) && !this.isNoWay(at.thread) && (at.thread === foot.thread || far[web.from[at.thread]] < Infinity)) looks(at, 0);
    return best;
  }

  /** On her way to whoever is where `her` is, so fast, until she is so near to her, cm. True: she is there. Null: there is no way. */
  private comesTo(home: Home, name: string, short: number, speed: number, dt: number): boolean | null {
    const { climb, lodge } = home, { her, boundAt } = this;
    this.boundFor += dt;
    if (this.bound !== name || this.boundTo !== short || this.boundBy !== lodge.changes || (this.boundFor > AGAIN && apart(boundAt, her) > MOVED)) {
      const on = this.leavesFor(home, name);
      if (on === null || !climb.heads(on, this.isNoWay, her, short)) return null;
      this.isBound(name, short, lodge.changes);
      copy(boundAt, her);
    }
    this.begins(this.n.ways.goes);
    return this.goesOn(home, speed, dt);
  }

  /** She is on no way any more, and stays where that has brought her. */
  private rests({ climb }: Home): void {
    if (climb.left > 0) climb.stops();
    this.bound = '';
  }

  private isBound(to: string, short: number, by: number): void {
    this.bound = to;
    this.boundTo = short;
    this.boundBy = by;
    this.boundFor = 0;
  }

  /** Along the way she is on, so fast. True: she is there. */
  private goesOn(home: Home, speed: number, dt: number): boolean {
    this.wants = speed;
    const isThere = home.climb.climbs(speed, this.n.turns, dt);
    this.clings(home, dt);
    return isThere;
  }

  /** She turns to somebody, or her ball to her, no quicker than that. Returns how far that still is, radians. */
  private aims(home: Home | null, k: Known, away: boolean, dt: number, rate = this.n.turns): number {
    if (this.aloft && home !== null) {
      this.middleOf(k.who, home, this.her);
      return this.facesHer(home, away, dt, rate);
    }
    const { tread } = this, off = Math.abs(tread.turns(tread.heading + k.off + (away ? Math.PI : 0), rate, dt));
    this.stays(dt);
    return off;
  }

  /** The same to where `her` is, on her web. */
  private facesHer(home: Home, away: boolean, dt: number, rate = this.n.turns): number {
    const { her, way } = this, { climb } = home, { p } = climb, s = away ? -1 : 1, off = climb.turns(normalize(set(way, (her.x - p.x) * s, (her.y - p.y) * s, (her.z - p.z) * s), climb.forward), rate, dt);
    this.clings(home, dt);
    return off;
  }

  // ---- Silk and fangs -------------------------------------------------------------------------------------

  protected during(dt: number): void {
    const { act, n, size, home, prey: k } = this, { ways } = n;
    // The cellar spider whirls before her bite as well as in a fright. When a player has shown her somebody it is for her bite, and she keeps her face to that one.
    if (act === ways.scares && !(this.isReined && this.isSign)) {
      this.stays(dt);
      // All of her web goes with her, to and fro.
      if (home !== null && this.aloft && Math.floor(this.since / SWINGS) !== Math.floor((this.since - dt) / SWINGS)) this.quakes(home);
      if (!this.hasDone && this.since >= KNOCKS) this.knocks();
      return;
    }
    if (k === null || !this.isThere(k)) {
      // Whoever it was for isn't there any more.
      this.stays(dt);
      if (this.isSign) this.begins(this.idle);
      return;
    }
    if (this.isSign) {
      const gap = this.gapTo(k), isPast = this.gave === 'bite' && ways.bite.nears === null && gap < n.strikes * size;
      // She is too near for her fangs: she draws back, and has whoever it is before them.
      if (isPast && home !== null && this.aloft && home.climb.backs(DRAWS_BACK * size, n.turns, dt)) this.clings(home, dt);
      else if (gap < OVER_HER * size || this.since >= this.lasts - n.fixes) this.stays(dt);
      else this.aims(home, k, this.gave === 'silk' && ways.silk.away, dt, n.steadies);
    } else if (this.gave === 'bite' && act === ways.bite.nears) this.lunges(home, k, dt);
    else this.stays(dt);
    if (this.hasDone || this.act !== act) return;
    if (act === ways.silk.does && this.since >= n.casts * this.lasts) {
      this.hasDone = true;
      if (this.gapTo(k) < n.spans * size + wideOf(k.who)) this.strikes(k, 'silk');
    } else if (this.gave === 'bite' && act === ways.bite.does && this.since >= n.bites * this.lasts) {
      this.hasDone = true;
      this.waits = this.between(n.misses);
      if (this.isBefore(k)) {
        this.waits = this.between(n.after);
        this.bites(k);
      }
    }
  }

  /** Whoever has bitten her and is that near to her while she throws herself about is knocked away. Not who hangs in her web: that one goes along with it. And nobody who only came to look: she is no danger to those. */
  private knocks(): void {
    const { n: { knocks = 0, wary }, size, near, tread: { at } } = this;
    this.hasDone = true;
    for (const k of near) if (k.bit < wary && this.gapTo(k) < knocks * size + wideOf(k.who) && this.heldOf(k.who.name) === null) this.strikes(k, 'shake', k.who.at.wx - at.wx, k.who.at.wz - at.wz);
  }

  /** Nearer, until she is near enough for her fangs. */
  private lunges(home: Home | null, k: Known, dt: number): void {
    const { n, size, tread } = this, speed = LUNGES * size;
    if (this.aloft && home !== null) {
      const { climb, lodge } = home, on = climb.foot;
      if (this.since <= dt * 1.5 && climb.heads(on, this.isNoWay, this.middleOf(k.who, home, this.her), n.strikes * size)) this.isBound('', 0, lodge.changes);
      this.goesOn(home, speed, dt);
      return;
    }
    if (k.far > n.strikes * size) tread.goes(tread.forward.x, tread.forward.z, speed, dt, true);
    else this.stays(dt);
  }

  /** Is she right before her fangs? */
  private isBefore({ who }: Known): boolean {
    const { n: { jaws, grasp }, size, tread: { at: { wx, wz }, height: y, forward: f } } = this, { at, height, length } = who, j = jaws * size;
    return Math.hypot(at.wx - wx - f.x * j, height + MIDDLE * length - y - f.y * j, at.wz - wz - f.z * j) < grasp * size + wideOf(who);
  }

  protected ends(act: Act): void {
    const { gave, isSign, n: { ways: { silk, bite } } } = this;
    if (isSign) this.goesAhead(gave);
    else if (gave === 'silk' && act === silk.does) this.cast += 1;
    else if (gave === 'bite' && act === bite.nears) this.starts(bite.does);
    else if (gave === 'bite' && act === bite.does) {
      this.hangsBack = this.aloft;
      if (!this.aloft) this.missed = this.waits;
    }
  }

  /** She gives her sign, and that is what she is at from now on. */
  private gives(what: 'silk' | 'bite'): void {
    const { sign } = this.n.ways[what];
    this.gave = what;
    if (sign === null) this.goesAhead(what);
    else this.starts(sign);
  }

  /** It is a sign so far, and nothing has come of it. */
  private get isSign(): boolean {
    return this.act === this.n.ways[this.gave].sign;
  }

  /** She has given her sign, and goes on if somebody is still where that was meant for. */
  private goesAhead(what: 'silk' | 'bite'): void {
    const { n: { ways: { silk, bite }, spans }, size, prey: k } = this;
    if (k === null || !this.isThere(k)) return;
    if (what === 'silk') {
      if (this.gapTo(k) < spans * size + wideOf(k.who) && this.spends(this.attack('silk').costs)) this.starts(silk.does);
    } else if ((Math.abs(this.asideOf(k)) < ASKEW || this.gapTo(k) < OVER_HER * size) && this.gapTo(k) < spans * size && this.spends(this.attack('bite').costs)) this.starts(bite.nears ?? bite.does);
  }

  private starts(act: Act): void {
    this.hasDone = false;
    this.begins(act);
  }

  /** How far somebody is from straight ahead of her, radians. */
  private asideOf({ who: { at, height, length } }: Known): number {
    const { at: { wx, wz }, height: y, forward: f } = this.tread, dx = at.wx - wx, dy = height + MIDDLE * length - y, dz = at.wz - wz;
    return Math.acos(Math.min(1, Math.max(-1, (dx * f.x + dy * f.y + dz * f.z) / Math.max(1e-6, Math.hypot(dx, dy, dz)))));
  }

  /** What she does with her legs while she does nothing. */
  private get idle(): Act {
    return this.aloft ? this.n.ways.rests : 'stands';
  }

  // ---- The meal --------------------------------------------------------------------------------------------

  /** Somebody small she has bitten while she is full stays where she hangs, dead and wrapped. And so it is when she is hungry, if she is one who fetches what hangs there. */
  protected override bites(k: Known): void {
    const { name, counts } = k.who, lodge = this.aloft && counts <= 0 ? this.home?.lodge : undefined, held = this.heldOf(name), at = lodge?.placed(name) ?? null;
    if (lodge === undefined || held === null || at === null || (this.isHungry && this.n.fetches !== true)) {
      super.bites(k);
      lodge?.frees(name);
      return;
    }
    this.taken.push(name);
    this.lets();
    lodge.stores(name, held.body, at, held.wound);
  }

  /** Somebody small she takes home. */
  protected override carriesOff(who: Pick<Somebody, 'name' | 'what' | 'length'>): void {
    super.carriesOff(who);
    this.isStored = false;
    if (this.aloft && this.meal !== null) this.meal.to = null;
  }

  /** What hangs there for later is her meal as soon as she is hungry: whatever has hung there longest. */
  private dines({ lodge }: Home): void {
    const one = this.isHungry && this.lean <= 0 ? lodge.held.find(({ isStill }) => isStill) : undefined;
    if (one === undefined) return;
    this.meal = this.mealOf(one.who, longOf(one.body), null);
    this.isStored = true;
  }

  /** She has brought somebody down, and eats of her where she is. */
  protected override sitsDownTo(k: Known): void {
    super.sitsDownTo(k);
    this.isStored = false;
    if (this.aloft && this.home !== null) copy(this.fell, this.middleOf(k.who, this.home, this.her));
  }

  /** `her` is the middle of what she is eating or is going to eat, if she doesn't have that in her jaws. */
  private lays({ lodge }: Home, { name }: Meal): boolean {
    if (this.carries !== null) return false;
    const at = lodge.placed(name), { web: { at: o } } = lodge;
    if (at === null) copy(this.her, this.fell);
    else set(this.her, at.x - o.x, at.y - o.y, at.z - o.z);
    return true;
  }

  protected override eats(dt: number): boolean {
    const { home, meal, n, size } = this;
    if (!this.aloft || home === null) return super.eats(dt);
    if (meal === null) return false;
    if ((this.isStored && home.lodge.placed(meal.name) === null) || this.near.some((k) => k.bit < REMEMBERS && this.gapTo(k) < n.spans * size)) {
      this.meal = this.carries = null;
      this.hauls = false;
      return false;
    }
    this.eyes = this.after = null;
    if (this.hauls) {
      // It goes along in her jaws.
      const isThere = this.goesTo(home, 'den', n.strolls * size, dt), { p, forward: f } = home.climb, { lodge } = home, { at } = lodge.web, j = n.jaws * size;
      lodge.shifts?.(meal.name, set(this.place, at.x + p.x + f.x * j, at.y + p.y + f.y * j, at.z + p.z + f.z * j));
      this.hauls = !isThere;
      return true;
    }
    if (this.lays(home, meal)) {
      // She goes to it, and sits before it.
      if (apart(home.climb.p, this.her) > (n.strikes + THERE) * size) {
        if (this.comesTo(home, meal.name, n.strikes * size, n.strolls * size, dt) !== null) return true;
        this.meal = null;
        this.lean = TRIES;
        return false;
      }
      // Or she takes it along to where she sits.
      if (this.isStored && n.fetches === true && apart(home.climb.p, home.climb.ways.at(home.den.on, this.way)) > THERE * size) {
        this.hauls = true;
        return true;
      }
      this.rests(home);
      this.begins(n.ways.rests);
      if (this.facesHer(home, false, dt) > FACES) return true;
    } else {
      if (!this.goesTo(home, 'den', n.comes * size, dt)) return true;
      this.begins(n.ways.rests);
      this.stays(dt);
    }
    this.swallows(meal, dt);
    if (this.meal === null) home.lodge.frees(meal.name);
    return true;
  }

  // ---- With nobody in her web --------------------------------------------------------------------------------

  /** To one of her two seats, so fast, and there she faces the way she sits. True: she is there. */
  private goesTo(home: Home, seat: 'den' | 'post', speed: number, dt: number): boolean {
    const { climb, lodge } = home, { on, way } = home[seat], key = `to ${seat}`;
    if (this.bound !== key || this.boundBy !== lodge.changes) {
      // Nothing leads there any more: then as near to it as she gets.
      if (!climb.heads(on, this.isNoWay)) {
        const other = this.nearestTo(home, on);
        if (other === null || !climb.heads(other, this.isNoWay)) climb.stops();
      }
      this.isBound(key, 0, lodge.changes);
    }
    this.begins(climb.left > 0 ? this.n.ways.goes : this.n.ways.rests);
    if (climb.left > 0) return this.goesOn(home, speed, dt);
    climb.turns(way, this.n.turns * 0.4, dt);
    this.clings(home, dt);
    return true;
  }

  /** The place nearest to that one of all that whole threads lead to from where she is, or null: she can go nowhere. */
  private nearestTo({ climb: { ways, foot }, lodge: { web } }: Home, on: On): On | null {
    if (this.isNoWay(foot.thread)) return null;
    const { x, y, z } = ways.at(on, this.way), far = ways.farFrom(foot.t < 0.5 ? web.from[foot.thread] : web.to[foot.thread], this.isNoWay, true);
    let best = -1, least = Infinity;
    for (let k = 0; k < far.length; k += 1) {
      const off = far[k] === Infinity || web.held[k] >= 0 ? Infinity : Math.hypot(web.knots[k * 3] - x, web.knots[k * 3 + 1] - y, web.knots[k * 3 + 2] - z);
      if (off >= least) continue;
      least = off;
      best = k;
    }
    return best < 0 ? null : ways.placeAt(best, this.isNoWay);
  }

  /** She sits where she does at this time of day. When something shakes a little she turns to it and listens. */
  private lurks(home: Home, dt: number): void {
    const { n, size } = this, { climb, stirs, lodge: { web: { at } } } = home, stir = stirs.loudest;
    this.eyes = null;
    if (stir !== null && stir.much * this.urge > n.listens) {
      this.listens = stir.who === '' ? null : stir.who;
      this.eyes = this.near.find(({ who }) => who.name === stir.who) ?? this.small.find(({ who }) => who.name === stir.who) ?? null;
      this.rests(home);
      this.begins(n.ways.rests);
      const { p, up } = climb, { way } = this, dx = stir.at.x - at.x - p.x, dy = stir.at.y - at.y - p.y, dz = stir.at.z - at.z - p.z, d = dx * up.x + dy * up.y + dz * up.z;
      climb.turns(normalize(set(way, dx - up.x * d, dy - up.y * d, dz - up.z * d), climb.forward), n.turns * 0.6, dt);
      this.clings(home, dt);
      return;
    }
    if (!this.seesTo(home, dt)) this.goesTo(home, this.isOut ? 'post' : 'den', n.strolls * size, dt);
  }

  // ---- Her web -----------------------------------------------------------------------------------------------

  /** By night she is at whatever is to be mended next. False: it is day, all of it is whole, or she gets to neither of its ends. */
  private seesTo(home: Home, dt: number): boolean {
    const { n, size } = this, { climb, lodge: { web, next = null, changes } } = home, shut = `${next} ${changes}`;
    if (next === null || !this.isOut || this.barred === shut) {
      this.job = null;
      return false;
    }
    const job = this.job?.thread === next && this.age - this.job.at < AWAY ? this.job : (this.job = { thread: next, end: 0, isThere: false, waits: 0, at: 0 }), knot = (job.end === 0 ? web.from : web.to)[next], other = (job.end === 0 ? web.to : web.from)[next];
    job.at = this.age;
    if (job.waits > 0) {
      job.waits -= dt;
      this.begins(job.isThere ? this.mending : n.ways.rests);
      if (!job.isThere) this.stays(dt);
      else {
        // Her ball is where the thread goes: to its other end, or to where she fastens it, when she hangs over that.
        climb.ways.knot(knot, this.her);
        if (apart(climb.p, this.her) < OVER * size * 0.5) climb.ways.knot(other, this.her);
        this.facesHer(home, true, dt);
        if (job.waits <= 0) {
          job.isThere = false;
          job.waits = job.end === 0 ? 0 : this.between(n.breaks);
          job.end = job.end === 0 ? 1 : 0;
        }
      }
      return true;
    }
    if (this.bound !== `mends ${next} ${job.end}` || this.boundBy !== changes) {
      if (!this.headsFor(home, knot, other)) {
        // To this end nothing leads.
        if (!this.headsFor(home, other, knot)) {
          this.barred = shut;
          return false;
        }
        job.end = job.end === 0 ? 1 : 0;
      }
      this.isBound(`mends ${next} ${job.end}`, 0, changes);
    }
    this.begins(n.ways.goes);
    if (this.goesOn(home, n.strolls * size, dt)) {
      job.isThere = true;
      job.waits = this.between(n.works);
    }
    return true;
  }

  /** To that knot over whole threads, or from the other end of the same thread down a line of her own. False: neither. */
  private headsFor({ climb }: Home, knot: number, other: number): boolean {
    const { ways } = climb, on = ways.placeAt(knot, this.isNoWay);
    if (on !== null && climb.heads(on, this.isNoWay)) return true;
    const from = ways.placeAt(other, this.isNoWay), down = ways.knot(knot, this.her);
    return from !== null && ways.knot(other, this.way).y - down.y < DOWN * this.size && climb.heads(from, this.isNoWay, down, OVER * this.size);
  }

  // ---- To get clear ------------------------------------------------------------------------------------------

  /** What she does with her legs while she works at a thread. */
  private get mending(): Act {
    const { mends, winds } = this.n.ways;
    return mends ?? winds;
  }

  /** She throws herself about, and will for a while yet. */
  private get isFrightened(): boolean {
    return this.aloft && this.age < this.wild_;
  }

  /** She has left her web along a thread of her own. */
  private get isOnHerThread(): boolean {
    return this.aloft && this.home !== null && 'on' in this.home.climb.on;
  }

  private frightens(): void {
    const { blurs = [0, 0] } = this.n;
    if (!this.isFrightened) this.wild_ = this.age + this.between(blurs);
  }

  /** Somebody big is right beside her who isn't in her web and has nothing to do there: one who only goes past, or comes to look at her. */
  private get isShunned(): boolean {
    const { near, prey, size, n: { shuns = 0 } } = this;
    // Whoever is bitten back for it doesn't frighten her.
    return shuns > 0 && near.some((k) => k !== prey && k.unseen === 0 && this.gapTo(k) < shuns * size + wideOf(k.who) && this.heldOf(k.who.name) === null && !this.isKind(k) && !this.bitesBack(k));
  }

  /** She is frightened, and throws herself about so that nobody can tell where she is, for as long as she has the breath. False: she isn't, or she doesn't do that. */
  private isWild(home: Home): boolean {
    const { n: { ways: { scares }, wilds = 0 } } = this;
    if (scares === undefined || this.isOnHerThread) return false;
    if (!this.isFrightened && this.isShunned) this.frightens();
    if (!this.isFrightened || !this.spends(wilds)) return false;
    this.lets();
    this.meal = this.carries = null;
    this.hauls = false;
    this.eyes = null;
    this.rests(home);
    this.starts(scares);
    return true;
  }

  /** One jolt of her own, from where she is. */
  private quakes({ lodge, climb: { p } }: Home): void {
    const { web: { at } } = lodge;
    lodge.quakes?.(this.seat.name, set(this.place, at.x + p.x, at.y + p.y, at.z + p.z), QUAKES);
  }

  /** Down on a thread of her own from where she is, and there she hangs. */
  private letsDown(home: Home, dt: number): void {
    const { climb, lodge } = home, { n: { drops = 0, falls = 0, ways }, size, her } = this;
    if (this.bound !== 'down' || this.boundBy !== lodge.changes) {
      const { x, y, z } = climb.ways.at(climb.foot, this.way), { at } = lodge.web, floor = this.around.ground.groundAt(world(at.x + x, at.z + z)) - at.y;
      if (!climb.heads(climb.foot, this.isNoWay, set(her, x, Math.max(y - drops * size, Math.min(y, floor + OFF_THE_GROUND * size)), z))) climb.stops();
      this.isBound('down', 0, lodge.changes);
    }
    this.begins(ways.dangles ?? ways.rests);
    if (climb.left > 0) this.goesOn(home, falls * size, dt);
    else this.stays(dt);
  }

  /** Into her tent, and she stays there for a while. False: there is no need. */
  private getsAway(home: Home, dt: number): boolean {
    const { n, near, size } = this;
    if (this.hides <= 0) {
      if (!this.beaten && this.health <= n.hurt) this.beaten = true;
      else if (this.driven <= 0 && this.roundHer() > n.crowd * this.counts) {
        this.driven = n.back;
        for (const k of near) if (this.gapTo(k) < n.rounds * size) k.bored = Math.max(k.bored, n.wary);
      } else if (!this.scared) return false;
      this.scared = false;
      this.hides = n.pauses;
      this.wild_ = 0;
    }
    if (this.prey !== null || this.meal !== null) {
      this.lets();
      this.meal = this.carries = null;
      this.hauls = false;
    }
    this.hides -= dt;
    // Not before she has her breath back, and nobody big waits there for her.
    if (this.hides <= 0 && (this.breath < n.rested || this.isShunned)) this.hides = dt;
    this.eyes = null;
    if (n.ways.flees === 'down') this.letsDown(home, dt);
    else this.goesTo(home, 'den', n.comes * size, dt);
    return true;
  }

  /** What all of them count for who are right round her. */
  private roundHer(): number {
    let all = 0;
    for (const k of this.near) if (this.gapTo(k) < this.n.rounds * this.size) all += k.who.counts;
    return all;
  }

  // ---- Where she is ------------------------------------------------------------------------------------------

  protected override stays(dt: number): void {
    const { home } = this;
    if (!this.aloft || home === null) {
      super.stays(dt);
      return;
    }
    if (this.drops >= 0) return;
    home.climb.stays(this.n.turns, dt);
    this.clings(home, dt);
  }

  /** What she is on has torn: then she takes hold of another thread, and that ends the way she was on, wherever it was to lead. False: there is none within reach, and she falls. */
  private keepsHold({ climb }: Home): boolean {
    const { foot: { thread } } = climb, holds = climb.holds(this.isNoWay);
    if (!holds) this.slips();
    else if (climb.foot.thread !== thread) this.bound = '';
    return holds;
  }

  /** She holds on where she is. */
  private clings(home: Home, dt: number): void {
    if (!this.keepsHold(home)) return;
    const { climb: { p, up, forward }, lodge: { web: { at } } } = home;
    const { x, y, z } = this.beside.keeps(this.around.ground, set(this.place, at.x + p.x, at.y + p.y, at.z + p.z), up, forward, this.tread.isAmong, dt);
    this.tread.clings(set(this.place, at.x + p.x + x, at.y + p.y + y, at.z + p.z + z), up, forward, dt);
  }

  private slips(): void {
    this.lets();
    this.meal = this.carries = null;
    this.hides = this.wild_ = 0;
    this.scared = this.hauls = false;
    this.beside.leaves();
    this.drops = 0;
    this.begins(this.n.ways.rests);
  }

  /** Straight down, and the right way up as she goes. */
  private goesDown(dt: number): void {
    const { tread, place, n, beside } = this, { up, forward: f } = tread;
    this.drops = Math.min(FASTEST, this.drops + FALLS * dt);
    // Past the trunk her web hangs on, and not into it.
    const y = tread.height - this.drops * dt, { wx, wz } = beside.falls(this.around.ground, tread.at, y, tread.isAmong), floor = tread.landsOn(wx, wz, tread.height, y), k = 1 - Math.exp(-dt / 0.06);
    // Right on her back there is no shortest way over: she goes over by one side.
    const over = Math.max(0, -up.y) * k, sx = up.y * f.z - up.z * f.y, sz = up.x * f.y - up.y * f.x;
    normalize(set(this.way, up.x * (1 - k) + sx * over, up.y + (1 - up.y) * k, up.z * (1 - k) + sz * over));
    const d = f.x * this.way.x + f.y * this.way.y + f.z * this.way.z, ahead = normalize(v3(f.x - this.way.x * d, f.y - this.way.y * d, f.z - this.way.z * d), v3(1, 0, 0));
    if (floor === null) {
      tread.clings(set(place, wx, y, wz), copy(v3(), this.way), ahead, dt);
      return;
    }
    // What she stands on from now on she feels right where she has come down.
    for (let i = 0; i < 4; i += 1) tread.foresees(wx, wz, floor);
    tread.clings(set(place, wx, floor, wz), copy(v3(), this.way), ahead, dt);
    this.aloft = false;
    this.drops = -1;
    this.missed = this.between(n.misses);
  }

  // ---- On the ground -----------------------------------------------------------------------------------------

  private onGround(dt: number): void {
    if (this.staggers(dt) || this.isHung(dt) || this.hasMissed(dt)) return;
    const { n, size } = this, k = this.foe();
    if (k !== null) {
      this.prey = this.eyes = k;
      this.after = k.who.name;
      if (this.walksUpTo(k, this.gapTo(k), n.strikes * size, Math.min(n.comes, ON_FOOT) * size, dt)) return;
      this.begins('watches');
      if (this.aims(null, k, false, dt) < FACES && this.hasBreath(this.attack('bite').costs)) this.gives('bite');
      return;
    }
    this.lets();
    this.eyes = null;
    if (this.home !== null && this.goesUp(this.home, dt)) return;
    if (this.goesAlong(dt)) return;
    this.wants = n.walks * size;
    this.idles(dt, false);
  }

  protected comesUp(): void {
    this.begins('walks');
    this.wants = this.n.hurries * this.size;
  }

  /** Whoever is right before her and has bitten her or won't let her be. She goes after nobody, unless she belongs to somebody and was told to. */
  private foe(): Known | null {
    const told = this.toldOf();
    if (told !== null) return told;
    let best: Known | null = null;
    for (const k of this.near) {
      if (this.isOn(k) || this.gapTo(k) > this.n.spans * this.size || !(k.bit < REMEMBERS ? this.answers(k) : k.unseen === 0 && this.hasReason(k))) continue;
      if (best === null || k.far < best.far) best = k;
    }
    return best;
  }

  /** Back to her web: to the nearest thread that begins low enough, and up it. False: there is none she could get to. */
  private goesUp(home: Home, dt: number): boolean {
    const { tread, n, size } = this, { climb, lodge } = home, { web } = lodge;
    if (this.upBy !== lodge.changes || this.upOn === null) {
      this.upBy = lodge.changes;
      this.upOn = this.wayUp(home);
    }
    // Where none of its threads comes down there is still the one she has let herself down on, from the middle of it.
    const isOwn = this.upOn === null && n.ways.flees === 'down' && !this.isNoWay(home.den.on.thread), on = isOwn ? home.den.on : this.upOn;
    if (on === null) return false;
    const { x, z } = climb.ways.at(on, this.her), to = world(web.at.x + x, web.at.z + z), far = Math.hypot(to.wx - tread.at.wx, to.wz - tread.at.wz);
    if (far > HOLD * size) {
      this.begins('walks');
      this.wants = n.hurries * size;
      if (tread.walks(to, this.wants, n.turns, dt)) return true;
      this.shut.set(on.thread, this.age + TRIES);
      this.upOn = null;
      return true;
    }
    climb[isOwn ? 'takes' : 'mounts'](on, set(this.place, tread.at.wx - web.at.x, tread.height - web.at.y, tread.at.wz - web.at.z), tread.up, tread.forward);
    tread.leaves();
    this.aloft = true;
    this.bound = '';
    this.goesTo(home, 'den', n.comes * size, dt);
    return true;
  }

  private wayUp({ climb: { ways }, den, lodge: { web } }: Home): On | null {
    const { tread, size, age, shut } = this;
    let best: On | null = null, least = Infinity;
    for (let thread = 0; thread < web.from.length; thread += 1) {
      if (!ways.bears(thread) || this.isNoWay(thread) || (shut.get(thread) ?? 0) > age) continue;
      for (const t of [0, 1]) {
        const knot = (t === 0 ? web.from : web.to)[thread];
        if (web.held[knot] < 0) continue;
        const { x, y, z } = ways.knot(knot, this.way), far = Math.hypot(web.at.x + x - tread.at.wx, web.at.z + z - tread.at.wz);
        if (far >= least || Math.abs(web.at.y + y - tread.height) > LOW * size || ways.between({ thread, t }, den.on, this.isNoWay) === null) continue;
        least = far;
        best = { thread, t };
      }
    }
    return best;
  }
}
