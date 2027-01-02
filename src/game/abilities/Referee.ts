/**
 * WAS THAT RIGHT? The host's own book of what everybody does with her abilities. A phone shows what she does at once and says so; the host checks it here, by the
 * ability's name and the same table, and when it can't have been so the phone is told and takes it back.
 *
 *   HERS   she can do that, by what she is and how grown, and hasn't put it away (`loadout.ts`).
 *   PACE   not again before the table lets her. A wire that hands on two at once is no reason to turn one down, so what counts is how many there are in all.
 *   HOLD   one that has to be held was begun long enough ago.
 *   JAWS   nobody takes hold with her jaws of her own accord any more (v3.0.120). Her feet have slipped, and the lot for her jaws (`fight/attach.ts`) is drawn here as well, out of the same things: it has to have come out well.
 *   REACH  what she does it to is no farther from her than she reaches, by where the host has her.
 *   PLACE  there is such a place on such an animal, and nobody else holds on there (`APART`), or right beside it.
 *   BREATH what it takes is reckoned here too, and so is what holding on takes a second, out of as much as she has by her species and her points (`life/stats.ts`). She may have
 *          less than that, never more. When nothing can be left she has to let go.
 *
 * Nestmates and guardians are walked by a phone and go by their own rules (`colony/calls.ts`, `guard/`). Of these only where they hold on is kept, so that everybody has a place of her own.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { bodyLength, type Living } from '../ants/kinds';
import { chanceOf, lotOf, type Slip } from '../fight/attach';
import { drainOf } from '../fight/grip';
import { APART } from '../fight/Holds';
import { PLACES } from '../fight/prey';
import { skinAt } from '../fight/skins';
import { guardPartsOf } from '../guard/contract';
import { insectParts } from '../life/names';
import { ownTimes } from '../life/stats';
import type { WorldSettings } from '../settings';
import type { Deed, Target } from './deeds';
import { isEquipped, putAway, type Equipped } from './loadout';
import { isStingId } from '../knock/stings';
import { ABILITIES, isAllowed, isHers, reachOf, type AbilityId } from './table';

export interface Claimant extends Equipped {
  readonly id: string;
  readonly at: WorldPoint;
  readonly height: number;
  /** She can do nothing: she lies dead, or isn't there yet. */
  readonly down: boolean;
  /** A nestmate or a guardian. */
  readonly mate: boolean;
}

export interface Held {
  readonly on: string;
  readonly place: number;
}

interface Book {
  readonly begun: Map<AbilityId, number>;
  /** When she may do it again, ms. */
  readonly next: Map<AbilityId, number>;
  held: Held | null;
  /** The most stamina she can have, 0..1, while she holds on. */
  breath: number;
  readonly mate: boolean;
  /** When her feet slipped last, by the world's clock, and when she stung last, by the host's own, ms. */
  slipped: number;
  stung: number;
}

/** What the host knows of a slip besides: the world's clock, ms, and how wild it has last heard the animal to be, 0..1. */
export interface Slipped {
  readonly told: Slip | null;
  readonly worldMs: number;
  readonly wild: number;
}

/** A message may be so late or so early, ms; she and the animal may have moved so far since the host heard of her, cm; and so much less breath than nothing, 0..1, before she is made to let go. */
const LATE = 300, MOVED = 6, GRACE = 0.05;
/** A slip is no older than this by the time it is heard of, ms, and her jaws are on it for a sting no longer than this. */
const FRESH = 5000, ANCHORED = 1500;

export class Referee {
  private readonly books = new Map<string, Book>();

  /** Why it can't have been so, in words a player can read, or '': it was right. */
  judge(her: Claimant, id: AbilityId, deed: Deed, target: Target | null, stamina: number, nowMs: number, settings: WorldSettings, slipped: Slipped | null = null): string {
    if (deed === 'ends') {
      const book = this.books.get(her.id);
      if (book !== undefined && id === 'grip') book.held = null;
      return '';
    }
    const spec = ABILITIES[id];
    if (her.down || !isHers(her, id) || !isAllowed(id, settings)) return 'You can’t do that';
    // What nobody presses nobody can put away.
    if (spec.press !== null && !isEquipped(her, id)) return putAway(id);
    const book = this.bookOf(her);
    if (deed === 'begins') {
      book.begun.set(id, nowMs);
      return '';
    }
    if (spec.range !== null && (target === null || !this.reaches(her, id, target, settings))) return 'Nothing in reach';
    if (id === 'grip' && target !== null && !this.isFree(target, her.id)) return 'Somebody else is holding on there';
    if (!her.mate) {
      const breath = book.held === null ? stamina : Math.min(stamina, book.breath), next = book.next.get(id) ?? -Infinity;
      if (spec.needs !== null && breath < spec.needs - GRACE) return 'Out of breath. Rest for a moment';
      if (nowMs < next - LATE) return 'Not so fast';
      if (spec.press === 'hold' && nowMs - (book.begun.get(id) ?? Infinity) < spec.hold * 1000 - LATE) return 'Hold it a little longer';
      if (id === 'grip' && target !== null && !this.caught(her, book, target, slipped, nowMs, settings)) return 'You lost your hold';
      if (isStingId(id)) book.stung = nowMs;
      book.begun.delete(id);
      // Early by a little it waits all the longer for the one after.
      book.next.set(id, Math.max(nowMs, next) + (spec.cooldown ?? 0) * 1000);
      book.breath = Math.max(0, breath - (spec.stamina ?? 0) / ownTimes(her, 'stamina'));
    }
    if (id === 'grip' && target !== null) book.held = { on: target.on, place: target.place };
    return '';
  }

  /** So many seconds have gone by. `whoIs`: what she is just now, by whose breath it goes. Returns those who can't have any left and still hold on: they have to let go. */
  step(seconds: number, settings: WorldSettings, whoIs: (id: string) => Living | undefined): string[] {
    const spent: string[] = [];
    for (const [who, book] of this.books) {
      if (book.held === null || book.mate) continue;
      const her = whoIs(who);
      book.breath -= (drainOf(settings) * seconds) / (her === undefined ? 1 : ownTimes(her, 'stamina'));
      if (book.breath > -GRACE) continue;
      book.held = null;
      spent.push(who);
    }
    return spent;
  }

  /** Where she holds on, as far as the host knows. */
  heldBy(who: string): Held | null {
    return this.books.get(who)?.held ?? null;
  }

  /** Everybody who holds on to something. */
  *holding(): Generator<readonly [string, Held]> {
    for (const [who, { held }] of this.books) if (held !== null) yield [who, held];
  }

  /** The animal is dead or gone: nobody holds on to it any more, or none of these. */
  gone(on: string, isOf: (who: string) => boolean = () => true): void {
    for (const [who, book] of this.books) if (book.held?.on === on && isOf(who)) book.held = null;
  }

  /** She is somewhere else now, or not here at all, and those who go with her with her. */
  forget(who: string): void {
    this.books.delete(who);
    for (const other of [...this.books.keys()]) if (guardPartsOf(other)?.owner === who) this.books.delete(other);
  }

  // ---------------------------------------------------------------------------------------

  private bookOf({ id, mate }: Claimant): Book {
    const was = this.books.get(id);
    if (was !== undefined) return was;
    const book: Book = { begun: new Map(), next: new Map(), held: null, breath: 1, mate, slipped: -Infinity, stung: -Infinity };
    this.books.set(id, book);
    return book;
  }

  /** Have her jaws caught hold, when her feet slipped? One slip is one lot. */
  private caught(her: Claimant, book: Book, { on, place }: Target, slipped: Slipped | null, nowMs: number, settings: WorldSettings): boolean {
    const told = slipped?.told ?? null;
    if (told === null || slipped === null || Math.abs(slipped.worldMs - told.at) > FRESH || told.at <= book.slipped) return false;
    book.slipped = told.at;
    const as = { wild: Math.max(told.wild, slipped.wild), shut: told.shut && nowMs - book.stung < ANCHORED };
    return lotOf(her.id, on, told.at) < chanceOf(her, skinAt(insectParts(on)?.species ?? '', place), as, settings);
  }

  private reaches(her: Claimant, id: AbilityId, { on, place, at: [x, y, z] }: Target, settings: WorldSettings): boolean {
    const places = PLACES[insectParts(on)?.species ?? ''] ?? 0, long = bodyLength(her, settings);
    return Number.isInteger(place) && place >= 0 && place < places && Math.hypot(x - her.at.wx, y - her.height, z - her.at.wz) <= long + reachOf(id, long) + MOVED;
  }

  private isFree({ on, place }: Held, who: string): boolean {
    for (const [other, { held }] of this.books) if (other !== who && held?.on === on && Math.abs(held.place - place) < APART) return false;
    return true;
  }
}
