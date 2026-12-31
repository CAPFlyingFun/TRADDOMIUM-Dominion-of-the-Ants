/**
 * WHO TOOK PART in bringing an animal down, and how much of its XP that is worth (Joshua, 2026-12-26: "reward meaningful participation rather
 * than requiring the player to land the final blow"). The host keeps it, for everybody who is at an animal, each by what she did herself.
 *
 *   own     no less than half of all it had to take was hers
 *   beside  she bit it, and so did others
 *   held    she held on to it, and others bit it
 *   helped  she did something for those who were at it. NOTHING IN THE GAME SAYS IT YET: nobody can feed, heal or shield anybody in a fight. Whatever will calls `helped`.
 *   called  she called for help about it, and stood by
 *   little  she did some of it, but less than any of these takes. It is worth what a call is
 *   others  she did nothing for it: whoever goes with her brought it down by themselves
 *
 * EVIDENCE, AND NO CLAIMS. What counts are bites and holds that the host's own `Referee` found right, with the points worked out here from what she is. The bites
 * of nestmates and guardians no phone tells: they are reckoned from how long they hung on. How much an animal can take only her phone knows, so shares are of
 * all that was done to it.
 *
 * NOT FOR STANDING BY. It takes `bites` that landed, or `holds` seconds held, or `helps`, or some of each, or `share` of all of it for whoever bites hard and seldom. What she did
 * is worth half after `halves` seconds and nothing after `within`. Whoever is farther than `near` cm from it, or hasn't stirred a hand for `idle` seconds, gets nothing.
 * `called` and `little` are paid once in `calledEvery` minutes and no more, and no animal is paid for twice.
 *
 * WHO SOMEBODY IS goes by name and by kind, never "me": players side by side each get their own, and a tamed creature is one more kind.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';
import numbers from '../data/merit.json';
import type { WorldSettings } from '../settings';

export const MERIT_NUMBERS = numbers;

/** Only players learn from it so far. */
export type DoerKind = 'player' | 'nestmate' | 'guardian' | 'tamed';
export interface Doer {
  readonly id: string;
  readonly kind: DoerKind;
}

export const WAYS = ['own', 'beside', 'held', 'helped', 'called', 'little', 'others'] as const;
export type Way = (typeof WAYS)[number];

/** How it is with somebody as the animal falls. */
export interface Stands {
  readonly at: WorldPoint;
  /** ms since she did anything with her own hands. */
  readonly idle: number;
}

/** What somebody gets for it: so many percent, for what, and who else was at it most. */
export interface Merit extends Doer {
  readonly way: Way;
  readonly percent: number;
  /** Null: nobody. */
  readonly beside: DoerKind | null;
}

/** What she did, each worth less as time goes by, and when that was worked out last, ms. */
interface Part extends Doer {
  /** All she ever did to it, points. */
  points: number;
  bites: number;
  holds: number;
  helps: number;
  at: number;
  /** When she last did any of it, and when she called about it, ms. */
  did: number;
  called: number;
}

interface Book {
  readonly parts: Map<string, Part>;
  /** Where it was last, as far as anybody touched it. */
  place: WorldPoint | null;
  touched: number;
}

const PAYS: Readonly<Record<Way, keyof WorldSettings>> = { own: 'xpOwn', beside: 'xpBeside', held: 'xpHeld', helped: 'xpHelped', called: 'xpCalled', little: 'xpCalled', others: 'xpOthers' };

export class Merits {
  private readonly books = new Map<string, Book>();
  /** When each of them was last paid for a call, ms, and which animals were paid for and when. */
  private readonly calls = new Map<string, number>();
  private readonly paid = new Map<string, number>();

  /** A bite of so many points landed. */
  bit(who: Doer, on: string, points: number, place: WorldPoint, nowMs: number): void {
    const part = this.partOf(who, on, nowMs, place);
    part.points += points;
    part.bites += 1;
    part.did = nowMs;
  }

  /** She held on for so many seconds. `points`: what whoever bites as long as she hangs there did meanwhile. */
  held(who: Doer, on: string, seconds: number, place: WorldPoint, nowMs: number, points = 0): void {
    const part = this.partOf(who, on, nowMs, place);
    part.holds += seconds;
    part.points += points;
    part.did = nowMs;
  }

  /** She did something for somebody who is at it: `much` is 1 for each time that it was of any use. */
  helped(who: Doer, on: string, nowMs: number, much = 1): void {
    const part = this.partOf(who, on, nowMs);
    part.helps += much;
    part.did = nowMs;
  }

  /** She called for help. `about`: '' is whatever she was at last. */
  called(who: Doer, about: string, nowMs: number): void {
    const on = about !== '' ? about : this.lastOf(who.id);
    if (on !== null) this.partOf(who, on, nowMs).called = nowMs;
  }

  /**
   * It has been brought down. Everybody who had any part in it, and what each of them gets. `stands`: null for whoever is dead or not here.
   * `asks`: she whose phone says so is always among them, whatever she did. Null: no phone does.
   */
  settle(on: string, asks: Doer | null, nowMs: number, settings: WorldSettings, stands: (id: string) => Stands | null): readonly Merit[] {
    const book = this.books.get(on), again = this.paid.has(on);
    this.books.delete(on);
    this.paid.set(on, nowMs);
    const parts = [...(book?.parts.values() ?? [])], all = parts.reduce((sum, p) => sum + p.points, 0);
    parts.forEach((p) => fade(p, nowMs));
    if (asks !== null && !parts.some((p) => p.id === asks.id)) parts.push(newPart(asks, nowMs));
    return parts.map((p): Merit => {
      const others = parts.filter((o) => o !== p && o.points > 0), most = others.reduce<Part | null>((best, o) => (best === null || o.points > best.points ? o : best), null);
      let way: Way = again ? 'others' : this.wayOf(p, all, others.length > 0, book?.place ?? null, stands(p.id), nowMs), percent = settings[PAYS[way]];
      if (way === 'called' || way === 'little') {
        if (nowMs - (this.calls.get(p.id) ?? -Infinity) < settings.xpCalledEvery * 60_000) [way, percent] = ['others', 0];
        else if (percent > 0) this.calls.set(p.id, nowMs);
      }
      return { id: p.id, kind: p.kind, way, percent: again ? 0 : percent, beside: most?.kind ?? null };
    });
  }

  /** Whoever she was, she is somebody else now. */
  forget(who: string): void {
    for (const { parts } of this.books.values()) parts.delete(who);
    this.calls.delete(who);
  }

  /** Animals nobody has touched for long are left alone or gone. */
  tidy(nowMs: number): void {
    const old = nowMs - numbers.forgets * 1000;
    for (const [on, { touched }] of this.books) if (touched < old) this.books.delete(on);
    for (const [on, at] of this.paid) if (at < old) this.paid.delete(on);
  }

  // ---------------------------------------------------------------------------------------

  private wayOf(p: Part, all: number, others: boolean, place: WorldPoint | null, now: Stands | null, nowMs: number): Way {
    if (now === null || place === null || now.idle > numbers.idle * 1000 || Math.hypot(now.at.wx - place.wx, now.at.wz - place.wz) > numbers.near) return 'others';
    const share = all > 0 ? p.points / all : 0, lately = nowMs - p.did < numbers.within * 1000;
    if (lately && share >= numbers.most) return 'own';
    const bites = p.bites / numbers.bites, holds = others ? p.holds / numbers.holds : 0, helps = others ? p.helps / numbers.helps : 0;
    if (lately && (share >= numbers.share || bites + holds + helps >= 1)) return holds > bites && holds >= helps ? 'held' : helps > bites ? 'helped' : 'beside';
    // She called, or she tried: that is something, as long as she stays.
    return nowMs - p.called < numbers.within * 1000 ? 'called' : lately ? 'little' : 'others';
  }

  private partOf(who: Doer, on: string, nowMs: number, place?: WorldPoint): Part {
    const book = this.books.get(on) ?? { parts: new Map<string, Part>(), place: null, touched: nowMs };
    this.books.set(on, book);
    book.touched = nowMs;
    if (place !== undefined) book.place = place;
    const part = book.parts.get(who.id) ?? newPart(who, nowMs);
    book.parts.set(who.id, part);
    fade(part, nowMs);
    return part;
  }

  /** The animal she did anything to last. */
  private lastOf(who: string): string | null {
    let best: string | null = null, at = -Infinity;
    for (const [on, { parts }] of this.books) {
      const did = parts.get(who)?.did ?? -Infinity;
      if (did > at) [best, at] = [on, did];
    }
    return best;
  }
}

const newPart = ({ id, kind }: Doer, nowMs: number): Part => ({ id, kind, points: 0, bites: 0, holds: 0, helps: 0, at: nowMs, did: -Infinity, called: -Infinity });

/** What she did so far, by now. Her share of it all stays what it was. */
function fade(p: Part, nowMs: number): void {
  const k = 0.5 ** (Math.max(0, nowMs - p.at) / 1000 / numbers.halves);
  p.bites *= k;
  p.holds *= k;
  p.helps *= k;
  p.at = nowMs;
}
