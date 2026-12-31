/**
 * GETTING CAUGHT IN A WEB, and out of it again (Joshua, 2026-12-28: "could cause the player to get stuck…?"). One of these for each web that is awake: which of its threads hold whom, how fast she still is with that, and what she and others
 * do to the threads.
 *
 *   TOUCHING     dry threads only bend. A sticky one holds on at once, and no dice are thrown for it. On her feet she is slower with each, and when what holds her comes to a good deal more than she pulls, she is CAUGHT: she can turn and pull,
 *                but not go. Without ground under her one is enough for somebody without wings, and two for somebody with. Whoever is far stronger than a thread goes right through and tears it
 *   TANGLING     in a loose web nothing is sticky, and the first thread she brushes only bends. But whoever goes on among them has one round a leg every few cm, and that one holds her as glue would, and doesn't tear by going on (`tangles`)
 *   COMING LOOSE up there she falls clear of it: nothing takes hold of her again before she has something under her feet, or her wings have carried her for a moment. Or she would tumble down all of a wheel, from one turn to the next
 *   THE FEET     of a black widow's web come loose from the ground as soon as somebody touches their sticky end, draw together and pull her up, if she is light enough. There she hangs
 *   STRUGGLING   a pull goes into the weakest thread that holds her. That is quick, takes her breath and shakes all of the web, and whoever throws herself about sticks to more of it
 *   BITING       through one thread after another is slow and hardly shakes it. Others can do that for her, from outside
 *   SILK         the spider throws round her (`wound`) holds like threads of its own, and has to come off as well
 *   A SHEET      of a funnel web holds nobody: it bears whoever walks on it (`sheet.ts`). But every step on it is a jolt where it is set, the heavier she is and the harder she goes the more, and so is coming down on it. Whoever flies
 *                into the threads over it can't open her wings for a moment (`trips`), and comes down. An animal that does has its feet in the mesh, and two of its threads hold it
 *
 * THE SPIDER KNOWS BY THE SHAKING and by nothing else. Each `Shake` is ONE JOLT, never a value for every frame, or a slow phone would feel less than a fast one. How much of it comes to where she sits is `felt.ts`.
 *
 * WITH OTHERS IN A ROOM each of them is held on one phone, the one that walks her, and all others have her as she is there (`mirrors`). What is done to threads and to silk everybody does, so what was done here is noted (`did`), and what was
 * done elsewhere is done here too (`hears`). Who passes it on is `webs/SharedWebs.ts`.
 *
 * WHOEVER HAS ALL BODIES says once a frame who is near it and what she touches (`meets`), puts her where she can be (`keeps`), and lets her go as fast as she still is (`pace`). It says nothing of health, of the host or of how it looks: those
 * read it. All numbers are in `data/webs.json`, each with a line beside it.
 *
 * Pure. The server runs this file.
 */
import { stableHash } from '../../engine/world/random';
import data from '../data/webs.json';
import { plain } from '../told';
import { copy, set, v3, type Vec3 } from '../vec';
import type { Body } from './bodies';
import { knotAt, sortOf, threadsIn, type Pattern, type Sort, type Web } from './contract';
import { SHEET, sheetOf, stepOn, type Sheet } from './sheet';

/** Somebody in it. The same object for as long as she is. */
export interface Held {
  readonly who: string;
  /** What she is to it. How far round she reaches says how big a bundle that is. */
  readonly body: Body;
  /** The seat of its spider: `i:black-widow:12.-7.3`. */
  readonly web: string;
  /** The threads that hold her, and the spider's silk round her, counted in threads. */
  readonly threads: readonly number[];
  readonly wound: number;
  /** She can turn and pull, but not go. */
  readonly caught: boolean;
  /** The point her body hangs at, or null: she has her feet on something, or is on her wings. */
  readonly hangs: Vec3 | null;
  /** The share of her speed that is left to her, 0..1. */
  readonly pace: number;
  /** She is dead, wrapped up and hung away: a bundle for when the spider is hungry again. It pulls at nothing and is nobody's to walk about any more. */
  readonly isStill: boolean;
}

/** Something has shaken it, once: how hard, 0..1 where it was, and where. */
export interface Shake {
  readonly web: string;
  readonly at: Vec3;
  readonly hard: number;
  readonly who: string | null;
}

/** A thread somebody touches (`touching.ts`), and where: 0 at `from` .. 1 at `to`. `sticky`: there is glue on that spot. `near`: cm from the middle of her. */
export interface Touch {
  readonly thread: number;
  readonly along: number;
  readonly sticky: boolean;
  readonly at: Vec3;
  readonly near: number;
}

/** How somebody near it is just now. */
export interface Moment {
  /** The middle of her body, x = wx, y = height, z = wz. */
  readonly at: Vec3;
  readonly touching: readonly Touch[];
  /** How hard she wants to go on, 0..1. */
  readonly wants: number;
  /** Her feet are on something that isn't the web. And: her wings carry her. */
  readonly stands: boolean;
  readonly flies: boolean;
  /** She can't keep her feet out of a mesh: an animal, and no ant. Left out: she can. */
  readonly clumsy?: boolean;
}

/** What was done here since it was asked last, for other phones: how far threads are through by it, so much of a winding round somebody, each jolt, and silk its spider has thrown round one who is held on another phone. */
export interface Did {
  readonly wear: Map<number, number>;
  readonly silk: Map<string, number>;
  readonly shakes: Shake[];
  readonly winds: Map<string, number>;
}

/** How one is held on the phone that walks her. */
export interface HeldThere {
  readonly who: string;
  readonly body: Body;
  /** The threads that have her, and where each does. */
  readonly spots: readonly (readonly [number, Vec3])[];
  readonly wound: number;
  /** How far the outermost winding is through, 0..1. */
  readonly silk: number;
  readonly at: Vec3;
  readonly hangs: boolean;
  /** The thread that has pulled her up, or null. */
  readonly lift: number | null;
}

interface Numbers {
  readonly sticks: Readonly<Partial<Record<Sort, number>>>;
  readonly tangles: { readonly webs: readonly Pattern[]; readonly after: number; readonly holds: number; readonly gives: number };
  readonly caught: number;
  readonly wings: number;
  readonly bears: Readonly<Record<Sort, number>>;
  readonly through: number;
  readonly tough: Readonly<Record<Sort, number>>;
  readonly gives: Readonly<Partial<Record<Sort, number>>>;
  readonly walks: number;
  readonly snaps: number;
  readonly clear: number;
  readonly lifts: { readonly most: number; readonly high: readonly [number, number]; readonly share: number; readonly takes: number; readonly trips: number };
  readonly pull: { readonly does: number; readonly costs: number; readonly holds: number; readonly every: number; readonly wild: number; readonly more: number; readonly swings: number };
  readonly wound: { readonly sticks: number; readonly bears: number; readonly tough: number };
  readonly help: { readonly near: number; readonly high: number; readonly climbs: number; readonly most: number };
  readonly folk: { readonly pulls: number; readonly bites: number; readonly every: readonly [number, number]; readonly least: number; readonly fly: readonly [number, number] };
  readonly jolts: Readonly<Record<'sticks' | 'lifted' | 'pull' | 'tears' | 'bite' | 'parts' | 'through' | 'brushes' | 'every', number>>;
  readonly felt: number;
  readonly steal: number;
}
export const SNARE = plain(data.snare) as Numbers;

/** The question of the web's own seed: does she stick to more? It stands for good. */
const MORE = 0x5_a11e;
/** Of how far she reaches round her, so far under her middle her feet are (`MIDDLE` in `Dangling.ts`, `LEGS` in `bodies.ts`). And cm: a thread that goes up from a sheet trips whoever flies into it so far over that at the least. */
const FEET = 0.2 / 0.55, OVER = 0.3;
/** A thread is through when so little of it is left. */
const THROUGH = 1 - 1e-9;
/** s: so long her own phone has to say that silk has caught her there as well. */
const GUESSED = 1.5;

class Caught implements Held {
  readonly threads: number[] = [];
  /** Where each of them caught her. */
  readonly spots = new Map<number, Vec3>();
  isStill = false;
  /** The middle of her, or null: somebody the spider has only just thrown silk over, and that is told next. */
  at: Vec3 | null = null;
  wound = 0;
  caught = false;
  pace = 1;
  hangs: Vec3 | null = null;
  /** How far the outermost silk round her is through, 0..1. */
  silk = 0;
  /** The thread that pulls her up, from where to where, and since when, s. */
  lift: { readonly thread: number; readonly from: Vec3; readonly to: Vec3; since: number } | null = null;
  /** s until she has her footing again, and since she pulled last. And how often she has pulled. */
  trips = 0;
  rests = Infinity;
  pulled = 0;
  /** Another phone walks her: here she is only as she was told of. */
  theirs = false;
  /** s since this phone has thrown silk round her by itself, and hers hasn't said yet that it is so. Or null: that isn't it. */
  guess: number | null = null;
  constructor(readonly who: string, readonly web: string, public body: Body) {}
}

export class Snare {
  /** Everybody who is in it. The same list every time. */
  readonly held: Held[] = [];
  /** The jolts of this frame, and the threads that have torn in it. */
  readonly shakes: Shake[] = [];
  readonly tore: number[] = [];
  /** Goes up by one whenever a thread tears or is mended. */
  changes = 0;
  /** The thread its spider mends next, by its number, or null: all of it is whole, or nobody lives there. That says whoever has the book of it (`Snares.ts`). */
  next: number | null = null;
  /** Which threads aren't there. */
  readonly torn: ReadonlySet<number>;
  private readonly gone: Set<number>;
  /** How far a thread is through, bitten or strained, 0..1. */
  private readonly wear = new Map<number, number>();
  private readonly all = new Map<string, Caught>();
  /** Those who have just come loose in the air, and s on their wings until something can take hold of them again. */
  private readonly clear = new Map<string, number>();
  /** Everybody who was near it in this frame. And when it was shaken last by somebody who only goes through or goes on, s. */
  private readonly here = new Set<string>();
  private readonly brushed = new Map<string, number>();
  /** Where somebody was who goes on among dry threads that tangle, and how far she has got there since the last one had her, cm. */
  private readonly among = new Map<string, { readonly at: Vec3; gone: number }>();
  private seconds = 0;
  /** Left empty by whoever takes it (`takes`). Null: nobody else has to know. */
  private did: Did | null = null;
  private readonly isLoose: boolean;
  /** Its sheet, if it has one that bears whoever walks on it, or null. */
  readonly sheet: Sheet | null;
  /** Who has her feet on that just now. And who was told of in the last frame and had her feet on nothing then. */
  private readonly treads = new Set<string>();
  private readonly inAir = new Set<string>();
  /** Those who have flown into the threads over it, and s until their wings open again. */
  private readonly tripped = new Map<string, number>();

  /** `name`: the seat of its spider. `torn`: which threads aren't there (`state.ts`). */
  constructor(readonly name: string, readonly web: Web, torn: Iterable<number> = []) {
    this.torn = this.gone = new Set(torn);
    this.isLoose = SNARE.tangles.webs.includes(web.pattern);
    this.sheet = sheetOf(web);
  }

  /** Has she her feet on its sheet just now? */
  walks(who: string): boolean {
    return this.treads.has(who);
  }

  /** Has she flown into the threads over its sheet, and can't open her wings yet? */
  trips(who: string): boolean {
    return this.tripped.has(who);
  }

  readonly isTorn = (thread: number): boolean => this.torn.has(thread);
  /** How far it is through, 0..1. */
  readonly worn = (thread: number): number => this.wear.get(thread) ?? 0;
  /** What holds her, or null: nothing does. */
  of(who: string): Held | null {
    return this.all.get(who) ?? null;
  }

  /** Has it anything to do with her, whether she touches it just now or not? She is in it, or has only just come loose. */
  knows(who: string): boolean {
    return this.all.has(who) || this.clear.has(who);
  }

  // ---- With others in the room -------------------------------------------------------------------

  /** From now on what is done here is noted for others. */
  notes(): void {
    this.did ??= { wear: new Map(), silk: new Map(), shakes: [], winds: new Map() };
  }

  /** What was done here since the last time, or null: nothing. */
  takes(): Did | null {
    const { did } = this;
    if (did === null || did.wear.size + did.silk.size + did.shakes.length + did.winds.size === 0) return null;
    this.did = null;
    this.notes();
    return did;
  }

  private jolts(shake: Shake): void {
    this.shakes.push(shake);
    this.did?.shakes.push(shake);
  }

  /** Is she held on another phone? */
  isTheirs(who: string): boolean {
    return this.all.get(who)?.theirs === true;
  }

  /** How those are held whom this phone walks, or, `still`, what its spider has put by. */
  *told(still: boolean): Generator<HeldThere> {
    for (const { who, theirs, isStill, body, spots, wound, silk, at, hangs, lift } of this.all.values()) if (isStill === still && !theirs && at !== null) yield { who, body, spots: [...spots], wound, silk, at: hangs ?? at, hangs: hangs !== null, lift: lift?.thread ?? null };
  }

  /** Somebody whom another phone walks is held like this. */
  mirrors({ who, body, spots, wound, silk, at, hangs, lift }: HeldThere): void {
    let h = this.all.get(who);
    // What hangs there dead, or is held here, is no other phone's to say.
    if (h !== undefined && !h.theirs) return;
    if (h === undefined) {
      h = this.comes(who, body);
      h.theirs = true;
    }
    h.guess = null;
    h.body = body;
    h.threads.length = 0;
    h.spots.clear();
    for (const [thread, spot] of spots) if (!this.torn.has(thread) && thread < threadsIn(this.web)) {
      h.threads.push(thread);
      h.spots.set(thread, copy(v3(), spot));
    }
    h.wound = wound;
    h.silk = silk;
    h.at = copy(h.at ?? v3(), at);
    if (!hangs) h.hangs = h.lift = null;
    else {
      h.hangs = copy(h.hangs ?? v3(), at);
      h.lift = lift === null || !h.spots.has(lift) ? null : { thread: lift, from: copy(v3(), at), to: copy(v3(), at), since: SNARE.lifts.takes };
    }
    this.settles(h);
  }

  /** What another phone says of it is over: she is free there. */
  lost(who: string): void {
    const h = this.all.get(who);
    if (h?.theirs !== true) return;
    this.all.delete(who);
    this.lists();
  }

  /** Another phone walks her from now on, as she is held: this one has let go of her. */
  handsOver(who: string): void {
    const h = this.all.get(who);
    if (h !== undefined && !h.isStill) h.theirs = true;
  }

  /** What its spider has put by is this, whatever hung here before. */
  keepsAll(all: readonly HeldThere[]): void {
    const here = new Set(all.map(({ who }) => who));
    for (const h of [...this.all.values()]) if (h.isStill && !here.has(h.who)) this.all.delete(h.who);
    for (const { who, body, at, wound, silk } of all) {
      const h = this.all.get(who) ?? this.comes(who, body);
      h.theirs = false;
      h.wound = 0;
      this.stores(who, body, at, wound);
      h.silk = silk;
      this.shifts(who, at);
    }
    this.lists();
  }

  /** The same was done on another phone. `silk` is for whoever walks her, and for what hangs there dead. */
  hears({ wear, silk, shakes }: Omit<Did, 'winds'>): void {
    const { did } = this;
    this.did = null;
    for (const [thread, by] of wear) if (thread >= 0 && thread < threadsIn(this.web) && !this.torn.has(thread)) this.wears(thread, by, 0, null);
    for (const [who, by] of silk) {
      const h = this.all.get(who);
      if (h !== undefined) this.comesOff(h, by);
    }
    for (const shake of shakes) this.shakes.push(shake);
    this.did = did;
  }

  /** How far threads are through that aren't whole: for whoever comes to it only now. */
  worst(thread: number, by: number): void {
    if (thread >= 0 && thread < threadsIn(this.web) && !this.torn.has(thread) && by < THROUGH) this.wear.set(thread, Math.max(by, this.worn(thread)));
  }

  // ---- Once a frame ----------------------------------------------------------------------------

  /** Before anybody is told of. */
  begins(dt: number): void {
    this.seconds += dt;
    this.shakes.length = this.tore.length = 0;
    this.here.clear();
    this.treads.clear();
    for (const [who, left] of this.tripped) {
      if (left > dt) this.tripped.set(who, left - dt);
      else this.tripped.delete(who);
    }
    for (const h of [...this.all.values()]) {
      if (h.guess !== null && (h.guess += dt) > GUESSED) this.lost(h.who);
      h.rests += dt;
      h.trips = Math.max(0, h.trips - dt);
      if (h.lift === null || h.hangs === null) continue;
      h.lift.since += dt;
      const t = Math.min(1, h.lift.since / SNARE.lifts.takes), k = t * (2 - t), { from, to } = h.lift;
      set(h.hangs, from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k, from.z + (to.z - from.z) * k);
    }
  }

  /** Somebody is near it. What holds her from now on, or null: nothing does. */
  meets(who: string, body: Body, { at, touching, wants, stands, flies, clumsy = false }: Moment, dt: number): Held | null {
    this.here.add(who);
    const had = this.all.get(who);
    // Whoever tells of her here walks her.
    if (had !== undefined) had.theirs = false;
    const moves = wants > 0 || flies, onSheet = this.steps(who, body, at, wants, stands && had?.hangs == null);
    if (this.sheet !== null && flies && had === undefined && this.stumbles(who, body, at, touching, clumsy)) return this.of(who);
    // Whoever is farther off than that has been thrown, and it didn't hold.
    if (had !== undefined && had.hangs === null) for (const [thread, spot] of [...had.spots]) if (apart(at, spot) > this.reaches(thread) + SNARE.snaps) this.tears(thread, spot, SNARE.jolts.tears, who);
    const isClear = this.isClear(who, stands, flies, dt);
    let loop: Touch | null = null;
    for (const touch of touching) {
      const { thread, sticky, at: spot } = touch;
      if (this.torn.has(thread)) continue;
      if (body.pulls >= SNARE.through * SNARE.bears[sortOf(this.web, thread)]) {
        if (moves) this.tears(thread, spot, SNARE.jolts.through, who);
      } else if (!sticky || isClear) {
        // On a sheet her steps say it already, and where.
        if (moves && !onSheet) this.brushes(who, spot);
        if (moves && !isClear && this.isLoose && !(had?.threads.includes(thread) ?? false)) loop ??= touch;
      } else {
        const h = this.all.get(who) ?? this.comes(who, body);
        if (!h.threads.includes(thread)) this.catches(h, touch, at, stands);
      }
    }
    if (this.isLoose && moves && this.tangles(who, at, loop !== null) && loop !== null) this.catches(this.all.get(who) ?? this.comes(who, body), loop, at, stands);
    const h = this.all.get(who);
    if (h === undefined) return null;
    h.body = body;
    h.at = copy(h.at ?? v3(), at);
    // On her wings she hangs nowhere, as long as they carry her. And whoever is in the air without them, or too well held for them, hangs where that happened.
    if (flies && !this.isFouled(h)) h.hangs = h.lift = null;
    else if (!stands && h.hangs === null && h.threads.length > 0) h.hangs = copy(v3(), at);
    this.weighs(h);
    if (moves && !h.caught) this.goesOn(h, at, flies ? 1 : wants, dt);
    return this.of(who);
  }

  /** When everybody has been told of: whoever isn't near it any more is out of it. What hangs there dead stays. */
  ends(): void {
    for (const h of [...this.all.values()]) if (!h.isStill && !h.theirs && !this.here.has(h.who)) this.frees(h.who);
    for (const who of this.among.keys()) if (!this.here.has(who)) this.among.delete(who);
    for (const who of this.brushed.keys()) if (!this.here.has(who)) this.brushed.delete(who);
    for (const who of this.clear.keys()) if (!this.here.has(who)) this.clear.delete(who);
    for (const who of this.inAir) if (!this.here.has(who)) this.inAir.delete(who);
    for (const who of this.tripped.keys()) if (!this.here.has(who)) this.tripped.delete(who);
  }

  /** Where she can be, held as she is: where she hangs, or no farther from where a thread caught her than it gives. Changes `at`. True: it holds her back. */
  keeps(who: string, at: Vec3): boolean {
    const h = this.all.get(who);
    if (h === undefined) return false;
    if (h.hangs !== null) {
      copy(at, h.hangs);
      h.at = copy(h.at ?? v3(), at);
      return true;
    }
    let back = false;
    for (const [thread, spot] of h.spots) {
      const most = this.reaches(thread), far = apart(at, spot);
      if (far <= most) continue;
      const k = most / far;
      set(at, spot.x + (at.x - spot.x) * k, spot.y + (at.y - spot.y) * k, spot.z + (at.z - spot.z) * k);
      back = true;
    }
    h.at = copy(h.at ?? v3(), at);
    return back;
  }

  // ---- What she does, and others ---------------------------------------------------------------

  /** One pull, struggling. `near`: what she could swing into, the nearest first. False: it was too soon after the last one, or nothing holds her. What it takes of her breath is `SNARE.pull.costs`, for whoever has that. */
  pulls(who: string, near: readonly Touch[] = []): boolean {
    const h = this.all.get(who), { pull, jolts, wound } = SNARE;
    if (h === undefined || h.rests < pull.every) return false;
    // It does as much as she has gathered since the last one, and most of that comes at the end: whoever hammers at the button is out later for it, not sooner.
    const isWild = h.rests < pull.wild, { pulls } = h.body, gathers = Math.min(1, h.rests / pull.holds), does = pull.does * gathers * gathers;
    h.rests = 0;
    h.pulled += 1;
    this.jolts({ web: this.name, at: this.placeOf(h), hard: Math.min(1, jolts.pull * (pulls < 1 ? pulls : Math.sqrt(pulls))), who });
    const weakest = this.weakestOf(h);
    if (weakest !== null) this.wears(weakest, (does * pulls) / SNARE.bears[sortOf(this.web, weakest)], jolts.tears, who);
    else this.comesOff(h, (does * pulls) / wound.bears);
    if (!isWild || !this.all.has(who) || stableHash(this.web.seed, h.pulled, MORE) >= pull.more) return true;
    const more = near.find(({ thread, sticky, near: far }) => sticky && far <= pull.swings && !this.torn.has(thread) && !h.threads.includes(thread));
    if (more !== undefined) this.holds(h, more, jolts.sticks);
    return true;
  }

  /** What somebody would bite who is held: the silk round her first, and else the thread that caught her nearest to her jaws. Null: nothing holds her. */
  nearestTo(who: string, jaws: Vec3): number | 'silk' | null {
    const h = this.all.get(who);
    if (h === undefined) return null;
    if (h.wound > 0) return 'silk';
    let best: number | null = null, least = Infinity;
    for (const thread of h.threads) {
      const far = apart(this.spotOf(h, thread), jaws);
      if (far >= least) continue;
      least = far;
      best = thread;
    }
    return best;
  }

  /** Where the middle of somebody is who is in it, x = wx, y = height, z = wz, or null: she isn't. The same object from one frame to the next. */
  placed(who: string): Vec3 | null {
    return this.all.get(who)?.at ?? null;
  }

  /** Where that thread has her, or null: it doesn't. One that has pulled her up has come along. */
  spotOn(who: string, thread: number): Vec3 | null {
    const h = this.all.get(who);
    return h === undefined || !h.spots.has(thread) ? null : this.spotOf(h, thread);
  }

  /** How far the next of what holds her is through, 0..1: that is what her pulls go into. */
  givesWay(who: string): number {
    const h = this.all.get(who), thread = h === undefined ? null : this.weakestOf(h);
    return h === undefined ? 0 : thread === null ? h.silk : this.worn(thread);
  }

  /** A bite at a thread, of so many points, by whoever is at it, held or from outside. True: it has parted. */
  bites(thread: number, points: number, who: string | null): boolean {
    if (!(thread >= 0 && thread < threadsIn(this.web)) || this.torn.has(thread)) return false;
    this.jolts({ web: this.name, at: this.middleOf(thread), hard: SNARE.jolts.bite, who });
    this.wears(thread, points / SNARE.tough[sortOf(this.web, thread)], SNARE.jolts.parts, who);
    return this.torn.has(thread);
  }

  /** The same at the silk round somebody. True: one winding of it has come off. */
  bitesSilk(whose: string, points: number, who: string | null): boolean {
    const h = this.all.get(whose);
    if (h === undefined || h.wound <= 0) return false;
    this.jolts({ web: this.name, at: this.placeOf(h), hard: SNARE.jolts.bite, who });
    return this.comesOff(h, points / SNARE.wound.tough);
  }

  /** The spider has thrown silk round her, as much as so many threads. Whoever was free until then is in it now, for as long as that holds her. */
  winds(who: string, body: Body, threads: number, isTheirs = false): void {
    const known = this.all.get(who), h = known ?? this.comes(who, body);
    if (known === undefined && isTheirs) {
      h.theirs = true;
      h.guess = 0;
    }
    // Her own phone hears of it, and says how it is with her then.
    if (h.theirs) this.did?.winds.set(who, (this.did.winds.get(who) ?? 0) + Math.max(0, threads));
    // She may not have touched anything of it until now.
    this.here.add(who);
    h.wound += Math.max(0, threads);
    this.settles(h);
  }

  /** It hangs there dead, wrapped in so many windings of silk: the spider has put it by. Whoever is in it already is that from now on. */
  stores(who: string, body: Body, at: Vec3, threads: number): void {
    const h = this.all.get(who) ?? this.comes(who, body);
    for (const thread of [...h.threads]) this.lets(h, thread);
    h.theirs = false;
    h.isStill = h.caught = true;
    h.pace = 0;
    h.wound = Math.max(h.wound, threads);
    h.at = copy(h.at ?? v3(), at);
    h.hangs = copy(h.hangs ?? v3(), at);
  }

  /** Its spider takes along what hangs there dead, to that place. */
  shifts(who: string, at: Vec3): void {
    const h = this.all.get(who);
    if (h?.isStill !== true) return;
    h.at = copy(h.at ?? v3(), at);
    h.hangs = copy(h.hangs ?? v3(), at);
  }

  /** She shakes all of it herself, so hard. */
  quakes(who: string, at: Vec3, hard: number): void {
    this.jolts({ web: this.name, at: copy(v3(), at), hard, who });
  }

  /** She is out of it: carried off, dead or gone. A thread that had pulled her up is torn. */
  frees(who: string): void {
    const h = this.all.get(who);
    if (h === undefined) return;
    this.all.delete(who);
    this.lists();
    if (h.lift !== null) this.tears(h.lift.thread, h.lift.to, SNARE.jolts.parts, who);
  }

  /** That thread has her no longer, and is as whole as it was: the spider has taken her off it. One that had pulled her up is gone. */
  private lets(h: Caught, thread: number): void {
    h.spots.delete(thread);
    h.threads.splice(h.threads.indexOf(thread), 1);
    if (h.lift?.thread !== thread) return;
    h.lift = null;
    this.gone.add(thread);
    this.wear.delete(thread);
    this.changes += 1;
    this.tore.push(thread);
  }

  /** Its spider has mended this one. */
  mends(thread: number): void {
    if (!this.gone.delete(thread)) return;
    this.changes += 1;
  }

  /** This one has come down by itself: nobody lives there any more. That shakes nothing. */
  falls(thread: number): void {
    this.tears(thread, this.web.at, 0, null);
  }

  // ---- What holds her ----------------------------------------------------------------------------

  /** Has she only just come loose up there? */
  private isClear(who: string, stands: boolean, flies: boolean, dt: number): boolean {
    const { clear } = this, left = clear.get(who);
    if (left === undefined) return false;
    if (stands || left <= 0) return !clear.delete(who);
    if (flies) clear.set(who, left - dt);
    return true;
  }

  /** Somebody goes on among dry threads that tangle. The first she brushes only bends. Has she gone on so far since then that the one she `touches` now is round a leg of hers? */
  private tangles(who: string, at: Vec3, touches: boolean): boolean {
    const was = this.among.get(who);
    if (was === undefined) {
      if (touches) this.among.set(who, { at: copy(v3(), at), gone: 0 });
      return false;
    }
    was.gone += Math.min(1, apart(was.at, at));
    copy(was.at, at);
    if (!touches || was.gone < SNARE.tangles.after) return false;
    was.gone = 0;
    return true;
  }

  private comes(who: string, body: Body): Caught {
    const h = new Caught(who, this.name, body);
    this.all.set(who, h);
    this.lists();
    return h;
  }

  /** A sticky thread has her. One to the ground comes loose there and draws together, and she goes along if she is light enough: the lighter the higher. */
  private catches(h: Caught, touch: Touch, at: Vec3, stands: boolean): void {
    const { web } = this, { lifts, jolts } = SNARE, { thread } = touch, isFoot = sortOf(web, thread) === 'foot';
    this.holds(h, touch, isFoot ? jolts.lifted : jolts.sticks);
    if (!isFoot || h.lift !== null) return;
    if (h.body.weighs > lifts.most) {
      if (stands) h.trips = lifts.trips;
      return;
    }
    const top = knotAt(web, web.from[thread]), foot = knotAt(web, web.to[thread]), long = apart(top, foot);
    const high = Math.min(lifts.share * long, lifts.high[0] + (lifts.high[1] - lifts.high[0]) * (1 - h.body.weighs / lifts.most)) / long;
    h.lift = { thread, from: copy(v3(), at), to: v3(foot.x + (top.x - foot.x) * high, foot.y + (top.y - foot.y) * high, foot.z + (top.z - foot.z) * high), since: 0 };
    h.hangs = copy(v3(), at);
  }

  private holds(h: Caught, { thread, at }: Touch, hard: number): void {
    h.threads.push(thread);
    h.spots.set(thread, copy(v3(), at));
    this.jolts({ web: this.name, at: copy(v3(), at), hard, who: h.who });
    this.weighs(h);
  }

  /** What is nearest to giving way: a thread, or, null, the silk round her. */
  private weakestOf(h: Caught): number | null {
    const { bears, wound } = SNARE;
    let weakest: number | null = null, least = h.wound > 0 ? (1 - h.silk) * wound.bears : Infinity;
    for (const thread of h.threads) {
      const left = (1 - this.worn(thread)) * bears[sortOf(this.web, thread)];
      if (left >= least) continue;
      least = left;
      weakest = thread;
    }
    return weakest;
  }

  private spotOf({ lift, hangs, spots }: Caught, thread: number): Vec3 {
    return lift?.thread === thread && hangs !== null ? hangs : spots.get(thread) ?? this.web.at;
  }

  /** Too much of it is on her wings. */
  private readonly isFouled = ({ threads, wound }: Caught): boolean => threads.length + wound >= SNARE.wings;

  /** So much holds her, against how hard she pulls. */
  private weighs(h: Caught): void {
    const { sticks, caught, wound } = SNARE, { pulls, wings } = h.body;
    if (h.hangs !== null) {
      h.caught = !wings || this.isFouled(h);
      h.pace = h.caught ? 0 : 1;
      return;
    }
    let all = h.wound * wound.sticks;
    for (const thread of h.threads) all += this.isLoose ? SNARE.tangles.holds : sticks[sortOf(this.web, thread)] ?? 0;
    h.caught = all >= caught * pulls;
    h.pace = h.caught || h.trips > 0 ? 0 : 1 - all / (caught * pulls);
  }

  /** Something of what held her is gone. Does anything still? */
  private settles(h: Caught): void {
    if (h.isStill && h.wound > 0) return;
    if (h.threads.length === 0) {
      if (h.hangs !== null) this.clear.set(h.who, SNARE.clear);
      h.hangs = h.lift = null;
    }
    if (h.threads.length > 0 || h.wound > 0) {
      this.weighs(h);
      return;
    }
    if (this.all.get(h.who) === h) this.all.delete(h.who);
    this.lists();
  }

  private lists(): void {
    this.held.length = 0;
    this.held.push(...this.all.values());
  }

  // ---- A sheet that bears her -----------------------------------------------------------------------

  /** Has she her feet on the sheet? Then every step of hers shakes it where she is, and coming down on it does. `stands`: her feet are on something. */
  private steps(who: string, body: Body, at: Vec3, wants: number, stands: boolean): boolean {
    const { sheet, inAir } = this, fell = inAir.has(who);
    if (sheet === null) return false;
    if (stands) inAir.delete(who);
    else inAir.add(who);
    if (!stands || !sheet.isOn(at.x, at.y - FEET * body.round, at.z)) return false;
    this.treads.add(who);
    if (fell) {
      this.brushed.set(who, this.seconds);
      this.jolts({ web: this.name, at: copy(v3(), at), hard: Math.min(1, SHEET.lands * Math.sqrt(body.weighs / WORKER)), who });
    } else if (wants > 0 && this.seconds - (this.brushed.get(who) ?? -Infinity) >= SNARE.jolts.every) {
      this.brushed.set(who, this.seconds);
      this.jolts({ web: this.name, at: copy(v3(), at), hard: stepOn(body, wants), who });
    }
    return true;
  }

  /** She flies into a thread that goes up from the sheet: her wings fold for a moment, and she comes down. True: she is an animal that has its feet in the mesh from now on, where it has come down, and two threads of the sheet hold it. */
  private stumbles(who: string, body: Body, at: Vec3, touching: readonly Touch[], clumsy: boolean): boolean {
    const { sheet, web } = this, top = sheet?.topAt(at.x, at.z) ?? null;
    if (sheet === null || this.tripped.has(who) || !touching.some(({ thread, at: spot }) => !this.torn.has(thread) && sortOf(web, thread) === 'tangle' && spot.y > (sheet.topAt(spot.x, spot.z) ?? Infinity) + OVER)) return false;
    this.tripped.set(who, SHEET.trips);
    this.jolts({ web: this.name, at: copy(v3(), at), hard: SNARE.jolts.brushes, who });
    if (!clumsy || top === null) return false;
    const down = v3(at.x, top + FEET * body.round, at.z), h = this.comes(who, body);
    for (const touch of this.under(down, 2)) this.holds(h, touch, SHEET.lands / 2);
    if (h.threads.length === 0) {
      this.all.delete(who);
      this.lists();
      return false;
    }
    h.at = copy(v3(), down);
    h.hangs = copy(v3(), down);
    this.weighs(h);
    return true;
  }

  /** So many threads of the sheet that are nearest to a spot on it, as if she touched them there. */
  private under(at: Vec3, many: number): Touch[] {
    const { web } = this, found: Touch[] = [];
    for (let thread = 0; thread < threadsIn(web); thread += 1) {
      if (sortOf(web, thread) !== 'sheet' || this.torn.has(thread)) continue;
      const a = knotAt(web, web.from[thread]), b = knotAt(web, web.to[thread]), ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, along = Math.min(1, Math.max(0, ((at.x - a.x) * ux + (at.y - a.y) * uy + (at.z - a.z) * uz) / (ux * ux + uy * uy + uz * uz || 1)));
      const spot = v3(a.x + ux * along, a.y + uy * along, a.z + uz * along), near = apart(spot, at);
      if (found.length < many || near < found[found.length - 1].near) {
        found.push({ thread, along, sticky: false, at: spot, near });
        found.sort((p, q) => p.near - q.near || p.thread - q.thread);
        found.length = Math.min(found.length, many);
      }
    }
    return found;
  }

  // ---- The threads -------------------------------------------------------------------------------

  /** She goes on though she is held. Where it holds her back that strains it. */
  private goesOn(h: Caught, at: Vec3, wants: number, dt: number): void {
    const { jolts, bears, walks } = SNARE;
    this.brushes(h.who, at);
    // A loop only draws tighter when she goes on: it has to be pulled off or bitten through.
    if (this.isLoose) return;
    for (const [thread, spot] of [...h.spots]) if (apart(at, spot) >= 0.98 * this.reaches(thread)) this.wears(thread, (wants * h.body.pulls * dt) / (bears[sortOf(this.web, thread)] * walks), jolts.tears, h.who);
  }

  /** Somebody goes through dry threads, or goes on while she is held: a small jolt now and then. */
  private brushes(who: string, at: Vec3): void {
    const { jolts } = SNARE;
    if (this.seconds - (this.brushed.get(who) ?? -Infinity) < jolts.every) return;
    this.brushed.set(who, this.seconds);
    this.jolts({ web: this.name, at: copy(v3(), at), hard: jolts.brushes, who });
  }

  /** How far from where it caught her it lets her go, cm. */
  private reaches(thread: number): number {
    const { web } = this;
    return (this.isLoose ? SNARE.tangles.gives : SNARE.gives[sortOf(web, thread)] ?? 0) * apart(knotAt(web, web.from[thread]), knotAt(web, web.to[thread]));
  }

  private wears(thread: number, by: number, hard: number, who: string | null): void {
    const now = this.worn(thread) + by;
    if (this.did !== null && by > 0) this.did.wear.set(thread, (this.did.wear.get(thread) ?? 0) + by);
    if (now < THROUGH) this.wear.set(thread, now);
    else this.tears(thread, this.middleOf(thread), hard, who);
  }

  /** The silk round her is worn by so much. True: one winding of it is off. */
  private comesOff(h: Caught, by: number): boolean {
    if (h.wound <= 0) return false;
    if (this.did !== null && (h.theirs || h.isStill)) this.did.silk.set(h.who, (this.did.silk.get(h.who) ?? 0) + by);
    h.silk += by;
    if (h.silk < THROUGH) return false;
    h.silk = 0;
    h.wound = Math.max(0, h.wound - 1);
    this.settles(h);
    return true;
  }

  private tears(thread: number, at: Vec3, hard: number, who: string | null): void {
    if (this.torn.has(thread)) return;
    this.gone.add(thread);
    this.wear.delete(thread);
    this.changes += 1;
    this.tore.push(thread);
    if (hard > 0) this.jolts({ web: this.name, at: copy(v3(), at), hard, who });
    for (const h of [...this.all.values()]) {
      if (!h.spots.delete(thread)) continue;
      h.threads.splice(h.threads.indexOf(thread), 1);
      if (h.lift?.thread === thread) h.lift = null;
      this.settles(h);
    }
  }

  private middleOf(thread: number): Vec3 {
    const { web } = this, a = knotAt(web, web.from[thread]), b = knotAt(web, web.to[thread]);
    return v3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  }

  /** Where she is in it. */
  private placeOf({ hangs, at }: Caught): Vec3 {
    return copy(v3(), hangs ?? at ?? this.web.at);
  }
}

const apart = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** mg: what a grown Worker weighs (`bodies.ts`). */
const WORKER = 1.6;
