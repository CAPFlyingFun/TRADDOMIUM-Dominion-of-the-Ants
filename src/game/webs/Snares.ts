/**
 * ALL WEBS NEAR HER, and whoever is in them: one `Snare` for each web that is awake, whom it holds, which of its threads are torn by now, and what the host has to hear of that.
 *
 *   WHICH ARE AWAKE   says whoever hangs them in the world (`near`). One that somebody is still in stays awake until she is out of it
 *   WHAT IS TORN      begins with what the host's book says (`state.ts`), as she has mended it by then. What tears here is told to the host, all that is torn at once and not much oftener than once a second. What she has mended meanwhile is whole
 *                     again, whoever stands there
 *   WHAT HANGS THERE  when it wakes: what its spider has put by while nobody was there and what she is eating (`stores`), or, if somebody was there only just now, what was left of that
 *   WHO IS IN ONE     anybody with a body: her, her guardians and nestmates, a fly, a spider that isn't at home there. In one web at a time. Whoever was put somewhere else, home or into another's jaws, is out of it
 *
 * ONCE A FRAME: `begins`, then `meets` for everybody who has moved, `ends` last. What each of them may do besides is in `Snare`.
 *
 * Pure.
 */
import type { WorldLink } from '../net/link';
import { copy, v3, type Vec3 } from '../vec';
import type { Body } from './bodies';
import type { Web } from './contract';
import { placesIn, type Put } from './larder';
import { Snare, type Held, type Moment, type Touch } from './snare';
import { inOrder, mendedBy, tornBy } from './state';
import { touching } from './touching';

/** A web that hangs near her, and the seat of its spider: `i:black-widow:12.-7.3`. */
export interface Hung {
  readonly name: string;
  readonly web: Web;
}

export interface SnaresOptions {
  /** Those that are near enough for anybody to walk into. */
  readonly near: () => readonly Hung[];
  readonly link: Pick<WorldLink, 'webs' | 'worldMs' | 'settings' | 'ask'>;
  /** What hangs in one when it wakes up, by its spider's seat: what she is eating just then, and what she keeps for later. Left out: nothing. */
  readonly stores?: (name: string) => { readonly meal: Put | null; readonly keeps: readonly Put[] };
  /** How far a web has moved there in the picture, cm, for the wind and for what shakes it (`WebsView.ts`). Left out: it doesn't. */
  readonly sways?: (web: Web, at: Vec3, out: Vec3) => Vec3;
  /** What somebody is to a web whom none was told of just now, for she hangs on to something else, by name. Null: she isn't here. */
  readonly bodyOf?: (who: string) => Body | null;
}

/** So many windings of silk are round what hangs there for later. */
const BUNDLE = 6;
/** ms of the world: for so long what hangs in a web that has gone to sleep is as it was left. After that it is as the clockwork says. */
const AS_LEFT = 600_000;
/** What a bundle goes by that has no name of its own: one after the other in each web. */
const BUNDLED = 'x:';
/** s between two times the host is told of one web. */
const TELLS = 1;
/** ms of the world from one look at a web nobody lives in to the next: it falls to pieces by itself. */
const FALLS = 6000;
/** cm, and cm/s besides: whoever is farther than that from where she was a frame ago was put there by somebody else. */
const PUT = 6, FASTEST = 250;

/** Nothing of it is torn. */
const WHOLE = { next: null, until: Infinity };

/** So many webs are remembered as they were left. */
const KEPT = 40;
/** What is in a bundle: an animal by its name, or a word (`ant`). */
export const whatOf = (who: string): string => (who.startsWith(BUNDLED) ? who.slice(who.indexOf('.') + 1) : who);

interface Awake {
  readonly snare: Snare;
  /** How far its outermost knot is from its middle, cm. */
  readonly wide: number;
  /** What has torn here and isn't in the book yet, whether the host has to hear of it, and s until it may. And how often anything had torn or been mended when that was looked at last. */
  readonly mine: Set<number>;
  news: boolean;
  wait: number;
  changes: number;
  /** What is torn by the book, as it was looked at last, and until when nothing in that changes by itself, ms of the world. */
  book: ReadonlySet<number>;
  read: number;
  until: number;
}

interface Somebody {
  /** Where she was left in the last frame. */
  readonly at: Vec3;
  body: Body;
  snare: Snare | null;
  seen: boolean;
}

export class Snares {
  private readonly awake = new Map<string, Awake>();
  private readonly all = new Map<string, Somebody>();
  private readonly touches: Touch[] = [];
  /** What hung in a web when it went to sleep, and when that was, ms of the world. */
  private readonly left = new Map<string, { readonly at: number; readonly all: readonly Put[] }>();

  constructor(private readonly options: SnaresOptions) {}

  /** The web of the spider who sits in that seat. Null: it isn't awake. */
  of(name: string): Snare | null {
    return this.awake.get(name)?.snare ?? null;
  }

  /** The web somebody is held in, or null: she is free. It needn't be her own doing: its spider may have thrown silk over her. */
  webOf(who: string): Snare | null {
    const known = this.all.get(who)?.snare ?? null;
    if (known !== null && known.of(who) !== null) return known;
    for (const { snare } of this.awake.values()) if (snare.of(who) !== null) return snare;
    return null;
  }

  /** What holds her, or null: nothing does. */
  heldBy(who: string): Held | null {
    return this.webOf(who)?.of(who) ?? null;
  }

  /** The web whose sheet she has her feet on just now, or null: she is on none. That holds nobody. */
  walksOn(who: string): Snare | null {
    for (const { snare } of this.awake.values()) if (snare.walks(who)) return snare;
    return null;
  }

  /** Has she flown into the threads over a sheet, and can't open her wings yet? */
  trips(who: string): boolean {
    for (const { snare } of this.awake.values()) if (snare.trips(who)) return true;
    return false;
  }

  /** Where somebody who hangs is drawn: where that is, and along with the web as the wind has it and as others shake it. Null: she doesn't hang. Only for the eye. */
  drawnAt({ hangs, web }: Held): Vec3 | null {
    const { sways } = this.options, snare = this.of(web);
    if (hangs === null || sways === undefined || snare === null) return hangs;
    const { x, y, z } = sways(snare.web, hangs, v3());
    return v3(hangs.x + x, hangs.y + y, hangs.z + z);
  }

  /** What hangs there wrapped up, by what it is: an animal's name, or a word (`ant`). Null: it doesn't. */
  bundle(name: string, what: string): Held | null {
    return this.of(name)?.held.find(({ who, isStill }) => isStill && whatOf(who) === what) ?? null;
  }

  /** No web is awake: there is nothing to walk into. */
  get isQuiet(): boolean {
    return this.awake.size === 0;
  }

  /** Is there a web so near to this place, cm, that somebody there might touch it? */
  isBy(at: Vec3, within: number): boolean {
    for (const { snare: { web: { at: mid } }, wide } of this.awake.values()) if (Math.abs(at.x - mid.x) < wide + within && Math.abs(at.y - mid.y) < wide + within && Math.abs(at.z - mid.z) < wide + within) return true;
    return false;
  }

  /** Whoever of those is held nearest to there: no farther over the ground than `flat`, and no more than `high` over it, cm. Null: nobody. */
  nearestHeld(to: Vec3, flat: number, high: number, suits: (held: Held) => boolean): { readonly who: string; readonly snare: Snare; readonly at: Vec3 } | null {
    let best: { readonly who: string; readonly snare: Snare; readonly at: Vec3 } | null = null, least = flat;
    for (const { snare } of this.awake.values()) for (const held of snare.held) {
      const { who } = held, at = snare.placed(who), far = at === null ? Infinity : Math.hypot(at.x - to.x, at.z - to.z);
      if (at === null || far > least || at.y - to.y > high || to.y - at.y > flat || !suits(held)) continue;
      least = far;
      best = { who, snare, at };
    }
    return best;
  }

  // ---- Once a frame ------------------------------------------------------------------------

  /** Before anybody moves. */
  begins(dt: number): void {
    const { awake, options: { near, link } } = this, here = near(), worldMs = link.worldMs();
    for (const [name, a] of awake) {
      // The same web, or made anew: that is another one, once nobody is in it who could mind.
      if (a.snare.held.every((h) => h.isStill) && !here.some((h) => h.name === name && h.web === a.snare.web)) {
        this.sleeps(name, a, worldMs);
        continue;
      }
      a.snare.begins(dt);
      this.reads(a, worldMs);
    }
    for (const { name, web } of here) if (!awake.has(name)) this.wakes(name, web, worldMs);
    for (const s of this.all.values()) s.seen = false;
  }

  /** Somebody is there, the middle of her at `at` (x = wx, y = height, z = wz), and goes on like that. What holds her from now on, or null: nothing does. `at` becomes where she can be. */
  meets(who: string, body: Body, at: Vec3, going: Omit<Moment, 'at' | 'touching'>, dt: number): Held | null {
    if (this.isQuiet) return null;
    const jumped = this.isElsewhere(who, at, dt), s = this.all.get(who) ?? { at: copy(v3(), at), body, snare: null, seen: true };
    this.all.set(who, s);
    s.body = body;
    s.seen = true;
    s.snare = this.webOf(who);
    let held: Held | null = null;
    if (s.snare !== null) held = this.goes(s.snare, who, body, at, jumped ? at : s.at, going, dt);
    else {
      for (const { snare, wide } of this.awake.values()) {
        // On her way since the last frame she may have come right through it.
        const { at: mid } = snare.web, off = wide + body.round + Math.hypot(at.x - s.at.x, at.y - s.at.y, at.z - s.at.z);
        if (Math.abs(at.x - mid.x) > off || Math.abs(at.y - mid.y) > off || Math.abs(at.z - mid.z) > off) continue;
        held = this.goes(snare, who, body, at, jumped ? at : s.at, going, dt);
        if (this.touches.length === 0) continue;
        s.snare = snare;
        break;
      }
    }
    copy(s.at, at);
    return held;
  }

  /** Has somebody put her elsewhere since the last frame, home, or thrown far? Then she is out of it. */
  isElsewhere(who: string, at: Vec3, dt: number): boolean {
    const s = this.all.get(who);
    if (s === undefined || Math.hypot(at.x - s.at.x, at.y - s.at.y, at.z - s.at.z) <= PUT + FASTEST * dt) return false;
    s.snare?.frees(who);
    return true;
  }

  /** What she could swing into where she is, pulling: the nearest first. */
  round(who: string, within: number): readonly Touch[] {
    const s = this.all.get(who);
    return s?.snare == null ? [] : touching(s.snare.web, s.snare.isTorn, { at: s.at, round: within }, []);
  }

  /** The spider of that web has thrown silk round somebody, as much as so many threads. False: neither of them is here any more. */
  winds(name: string, who: string, threads: number): boolean {
    const snare = this.of(name), body = this.all.get(who)?.body ?? this.options.bodyOf?.(who) ?? null;
    if (snare === null || body === null) return false;
    snare.winds(who, body, threads);
    return true;
  }

  /** She is out of it: carried off, dead and gone, or home. */
  frees(who: string): void {
    this.webOf(who)?.frees(who);
    this.all.delete(who);
  }

  /** When everybody has moved. Whoever wasn't there is out of it. */
  ends(dt: number): void {
    const worldMs = this.options.link.worldMs();
    for (const a of this.awake.values()) {
      a.snare.ends();
      this.tells(a, worldMs, dt);
    }
    for (const [who, { seen }] of this.all) if (!seen) this.all.delete(who);
  }

  /** Nobody is out there, and for nobody time goes by: all webs sleep. */
  rest(): void {
    if (this.awake.size === 0) return;
    for (const who of [...this.all.keys()]) this.frees(who);
    this.ends(Infinity);
    for (const [name, a] of this.awake) this.sleeps(name, a, this.options.link.worldMs());
  }

  // ------------------------------------------------------------------------------------------

  private wakes(name: string, web: Web, worldMs: number): void {
    const { link } = this.options, { knots } = web;
    let wide = 0;
    for (let k = 0; k < knots.length; k += 3) wide = Math.max(wide, Math.hypot(knots[k], knots[k + 1], knots[k + 2]));
    const book = new Set(tornBy(web, link.webs.of(name), worldMs, link.settings.now));
    const snare = new Snare(name, web, book), was = this.left.get(name), { meal = null, keeps = [] } = this.options.stores?.(name) ?? {}, kept = was !== undefined && worldMs - was.at < AS_LEFT ? was.all : keeps;
    // What she is at comes first, and once: it may be one of those she had put by.
    const one = meal === null ? -1 : kept.findIndex(({ what }) => what === meal.what), puts = meal === null ? kept : [meal, ...kept.filter((_, i) => i !== one)];
    this.awake.set(name, { snare, wide, mine: new Set(), news: false, wait: 0, changes: 0, book, read: -1, until: 0 });
    placesIn(web, snare.isTorn, puts.length).forEach((at, i) => snare.stores(`${BUNDLED}${i}.${puts[i].what}`, puts[i].body, at, BUNDLE));
  }

  /** Nobody is near it any more. */
  private sleeps(name: string, a: Awake, worldMs: number): void {
    this.tells(a, worldMs, Infinity);
    this.awake.delete(name);
    this.left.delete(name);
    this.left.set(name, { at: worldMs, all: a.snare.held.filter((h) => h.isStill).map(({ who, body }) => ({ what: whatOf(who), body })) });
    if (this.left.size > KEPT) this.left.delete(this.left.keys().next().value as string);
  }

  private goes(snare: Snare, who: string, body: Body, at: Vec3, was: Vec3, going: Omit<Moment, 'at' | 'touching'>, dt: number): Held | null {
    touching(snare.web, snare.isTorn, { at, round: body.round, was }, this.touches);
    // Over its sheet she may touch no thread at all, and stand on it all the same.
    if (this.touches.length === 0 && !snare.knows(who) && snare.sheet?.isOver(at.x, at.y, at.z) !== true) return null;
    const held = snare.meets(who, body, { at, touching: this.touches, ...going }, dt);
    if (held !== null) snare.keeps(who, at);
    return held;
  }

  /** What the book says, once it says something else: she has mended a thread, or somebody new has built all of it anew, or a piece of it has come down by itself. */
  private reads(a: Awake, worldMs: number): void {
    const { link: { webs, settings: { now } } } = this.options, { snare, mine } = a;
    if (a.read === webs.changes && worldMs < a.until) return;
    const state = webs.of(snare.name), torn = a.book = new Set(tornBy(snare.web, state, worldMs, now)), { next, until } = state === undefined ? WHOLE : mendedBy(state, worldMs, now);
    a.read = webs.changes;
    a.until = state?.left === undefined ? until : worldMs + FALLS;
    snare.next = next;
    for (const thread of mine) if (state?.torn.includes(thread) === true) mine.delete(thread);
    for (const thread of snare.torn) if (!torn.has(thread) && !mine.has(thread)) snare.mends(thread);
    for (const thread of torn) if (!snare.isTorn(thread)) snare.falls(thread);
  }

  /** The host hears what somebody has torn here, and what was torn before: all of it, in the order in which it will be mended. */
  private tells(a: Awake, worldMs: number, dt: number): void {
    const { snare: { changes, torn } } = a;
    if (changes !== a.changes) for (const thread of torn) if (!a.book.has(thread) && !a.mine.has(thread)) {
      a.mine.add(thread);
      a.news = true;
    }
    a.changes = changes;
    a.wait -= dt;
    if (!a.news || a.wait > 0) return;
    const { link } = this.options, { snare: { name, web }, mine } = a, state = link.webs.of(name);
    a.news = false;
    a.wait = TELLS;
    link.ask({ ask: 'web', web: name, torn: inOrder(web, [...(state === undefined ? [] : mendedBy(state, worldMs, link.settings.now).torn), ...mine]) });
  }
}
