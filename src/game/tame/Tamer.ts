/**
 * THE HOST'S PART OF WINNING ANIMALS OVER, and of everything that is somebody's own from then on (`contract.ts` says who says what). It knows the players only by what it needs of them (`Owner`), and the host lends it the rest (`TamerOptions`).
 *
 *   A MEAL          her phone says how it went. Here it is checked that it could have been: that this animal is there and can be won over, that it takes something again, that she has got it, and that it eats that. Then it is taken from
 *                   her, and written into the book. What can't have been comes to nothing, and her phone hears how it really is
 *   IT IS HERS      as soon as there is trust enough: a number of its own, a name that fits it, the points on top, and its seat in the wild is free
 *   HOW IT IS       with each of them goes by the time (`own.ts`) as long as its player is here. Where they are, and what they have eaten by themselves, her phone says (`OwnReport`)
 *   WHO MAY DO WHAT with one of them is asked in one place (`own/rights.ts`), and nowhere here is anybody's id held against its owner's for that
 *   WHAT IT IS TOLD is for the commander as with anybody (`orders/Commander.ts`): it asks here who of hers would hear it (`hearers`), and why one can't
 *
 * WHAT HER PHONE IS TOLD: all of it when she comes in, then whatever has changed. How hungry and how well they are is looked at every few seconds, and told of those whose bars look different by now: most of them stand about all day, and one is half a kilobyte.
 *
 * Pure. The server runs this file.
 */
import { BITE } from '../forage/foods';
import { NAME_LONG } from '../app/limits';
import { inCrop, takeOut } from '../life/crop';
import { isDead, takeIn } from '../life/needs';
import { xpFor, type Life } from '../life/life';
import { sortOf } from '../life/names';
import { countOf, STAT_IDS, sumOf, type Points } from '../life/points';
import { gainedBy, hasRoom, keptRecruited, levelBy, spareOf, readAllRecruited, type Recruited } from '../life/recruited';
import { mostOf } from '../life/stats';
import { FIRST_MODE, type Command, type Told } from '../orders/contract';
import type { Hearer } from '../orders/Commander';
import { NO_TIES, type Asker, type Right, type Shares, type Ties } from '../own/contract';
import { afterLeaving, byNow, may, rightsOf } from '../own/rights';
import type { WorldSettings } from '../settings';
import type { Being } from '../wild/contract';
import { isCreature } from '../wild/species';
import type { Wilds } from '../wild/Wilds';
import { bonusFor, nameFor, poolsFor, spendable } from './bonus';
import { readAllTrusting, TrustBook } from './book';
import { DROP, ownName, STROKE, type Gift, type OwnReport, type Spread, type Trusting } from './contract';
import { spread } from './spread';
import { along, eatsOwn, canFollow, fillsOf, isHurt, isUp, passes, whyNotIt } from './own';
import { canBeWon, MEAL, needOf, OWN, waitsFor, wellOf, worthOf } from './trust';

/** A player, as far as it matters here. */
export interface Owner {
  readonly id: string;
  /** The id that never changes. */
  readonly player: string;
  readonly life: Life;
}

/** What is in her jaws: the animal a piece of meat is from, and points of food in it. */
export interface Held {
  readonly of?: string;
  readonly holds: number;
}

export type Fighter = Pick<Being, 'species' | 'level' | 'size' | 'wild'>;

export interface TamerOptions {
  readonly wild: Wilds;
  readonly settings: () => WorldSettings;
  /** So many one player may own here. */
  readonly most: () => number;
  /** What she has in her jaws, if it goes by that name. Null: she hasn't. */
  readonly holds: (her: Owner, name: string) => Held | null;
  /** It has been eaten. */
  readonly eaten: (her: Owner, name: string) => void;
  /** One of hers has eaten something that isn't meat out of its own bag: a leaf, by its name. Nobody has it any more. */
  readonly gone?: (name: string) => void;
  /** Nobody sits there any more: it is somebody's. */
  readonly leaves: (name: string, worldMs: number) => void;
  /** To this player's own phone: how it is with some that trust her, and with some that are hers; and those that are no more. */
  readonly trusts: (player: string, all: readonly Trusting[]) => void;
  readonly hers: (player: string, all: readonly Recruited[], gone: readonly string[]) => void;
  /** There is trust enough. True: it isn't hers for that, and is seen to elsewhere. Left out: it is hers. */
  readonly tames?: (her: Owner, it: Being, well: number, worldMs: number) => boolean;
  /** It has just become hers. `it`: who it was in the wild. */
  readonly won: (her: Owner, one: Recruited, it: Being) => void;
  /** Nothing came of what she asked for, and why. */
  readonly no: (her: Owner, words: string) => void;
  /** Somebody is on this one, or goes about as it (`control/`), and it hears nobody else: why, in words, or ''. Left out: nobody ever is. */
  readonly taken?: (id: string) => string;
  /** Who belongs with whom. Left out: nobody does. */
  readonly ties?: Ties;
}

export interface TameSave {
  readonly recruited?: readonly Recruited[];
  readonly trusting?: readonly Trusting[];
  /** How many were ever won over here: no number is given twice. */
  readonly won?: number;
}

export type FeedAsk = { readonly who: string; readonly generation: number; readonly gives: Gift; readonly well: boolean };

const MINUTE = 60_000;
/** s: word of a meal travels unevenly, so one may be so much too soon. */
const EARLY = 1;
/** ms of the world: so often a phone hears how hungry and how well hers are, and that one is being bitten. And so many of hers are told of at once. */
const TELLS = 10_000, SORE = 3000, AT_ONCE = 7;
/** Of that a phone hears as soon as so much of a bar has gone or come. And where one is that goes along with somebody else, and how much breath it has: its owner's phone doesn't walk it. cm, and a share. */
const SHOWS = 0.01, STRAYED = 100, BREATH = 0.1;
/** Nobody is ever off the island, cm. */
const isPlace = ({ x, y, z }: OwnReport['at']): boolean => [x, y, z].every((v) => Number.isFinite(v) && Math.abs(v) < 1e7);

export class Tamer {
  readonly book = new TrustBook();
  private all: Recruited[] = [];
  private made = 0;
  /** Those that go along with somebody else than their owner just now, by name (`own/Lender.ts`): her phone walks them. Nothing of it is saved. */
  private readonly leads = new Map<string, Asker>();
  /** Goes up with everything anybody is told of one of them. */
  private readonly versions = new WeakMap<Recruited, number>();
  /** How it was with each of them when its owner was told last. */
  private readonly shown = new WeakMap<Recruited, { readonly food: number; readonly health: number; readonly stamina: number; readonly at: Recruited['at'] }>();
  /** When it was looked at all of a player's last, and she was told of a bite in one, ms of the world. */
  private readonly toldAt = new Map<string, number>();
  private readonly soreAt = new Map<string, number>();

  constructor(private readonly options: TamerOptions) {}

  /** All of this player's own. */
  of(player: string): Recruited[] {
    return this.all.filter((r) => r.owner === player);
  }

  /** The one of that name, whoever it belongs to. */
  find(id: string): Recruited | null {
    return this.all.find((r) => r.id === id) ?? null;
  }

  /** All that are out in the world somewhere. */
  out(): readonly Recruited[] {
    return this.all.filter(({ at }) => at !== undefined);
  }

  /** The one of that name, if she may do that with it. */
  allows(who: Pick<Owner, 'id' | 'player'>, id: string, what: Right, worldMs: number): Recruited | null {
    const r = this.find(id);
    return r !== null && may(who, what, r, worldMs, this.options.ties ?? NO_TIES) ? r : null;
  }

  /** All she may do with it. */
  rightsOf(who: Asker, r: Recruited, worldMs: number): readonly Right[] {
    return rightsOf(who, r, worldMs, this.options.ties ?? NO_TIES);
  }

  /** The player whose phone walks it: whoever it goes along with, and else its owner. */
  walkerOf(r: Recruited): string {
    return this.leads.get(r.id)?.player ?? r.owner;
  }

  /** With whom it goes along instead of its owner, or null. */
  leaderOf(id: string): Asker | null {
    return this.leads.get(id) ?? null;
  }

  /** The one of that name, if it is this player's phone that walks it. */
  walkedBy(player: string, id: string): Recruited | null {
    const r = this.find(id);
    return r !== null && this.walkerOf(r) === player ? r : null;
  }

  /** The one that was won over out of this seat, or null: none was. */
  wonFrom(seat: string, generation: number): Recruited | null {
    return this.all.find(({ born }) => born?.seat === seat && born.generation === generation) ?? null;
  }

  // ---- To a phone ------------------------------------------------------------------------------------

  /** She has come in: all there is to say. */
  greet({ player }: Owner, worldMs: number): void {
    const trusting = this.book.list(worldMs, player), hers = this.of(player);
    if (trusting.length > 0) this.options.trusts(player, trusting);
    if (hers.length > 0) this.tell(player, hers, worldMs);
  }

  private tell(player: string, all: readonly Recruited[], worldMs: number, gone: readonly string[] = []): void {
    if (all.length === this.of(player).length) this.toldAt.set(player, worldMs);
    for (const r of all) {
      this.versions.set(r, this.versionOf(r) + 1);
      this.shown.set(r, { food: r.life.food, health: r.life.health, stamina: r.life.stamina, at: r.at });
    }
    for (let i = 0; i < Math.max(1, all.length); i += AT_ONCE) this.options.hers(player, all.slice(i, i + AT_ONCE).map((r) => this.copyOf(r)), i === 0 ? gone : []);
  }

  /** Do its bars look different from when its owner was told last? */
  private looksOther(r: Recruited): boolean {
    const was = this.shown.get(r), { life: { food, health, stamina }, at } = r;
    if (was === undefined || Math.abs(was.food - food) >= SHOWS || Math.abs(was.health - health) >= SHOWS || (health >= 1) !== (was.health >= 1) || (food <= 0) !== (was.food <= 0)) return true;
    if (!this.leads.has(r.id)) return false;
    return Math.abs(was.stamina - stamina) >= BREATH || (at === undefined) !== (was.at === undefined) || (at !== undefined && was.at !== undefined && Math.hypot(at.x - was.at.x, at.z - was.at.z) >= STRAYED);
  }

  /** As it is just now, for a phone. */
  copyOf(r: Recruited): Recruited {
    const led = this.leads.get(r.id)?.id;
    return { ...r, life: { ...r.life }, ...(led === undefined ? {} : { led }) };
  }

  versionOf(r: Recruited): number {
    return this.versions.get(r) ?? 0;
  }

  /** Its owner hears how it is with it, whoever has done something with it. */
  tellHow(r: Recruited, worldMs: number): void {
    this.tell(r.owner, [r], worldMs);
  }

  private tellTrust(t: Trusting): void {
    if (t.by !== undefined) this.options.trusts(t.by, [t]);
  }

  // ---- A meal ----------------------------------------------------------------------------------------

  /** She has fed one or stroked it, or that went wrong. True: something has to be written down. */
  feeds(her: Owner, ask: FeedAsk, worldMs: number): boolean {
    if (isDead(her.life)) return false;
    return sortOf(ask.who) === 'own' ? this.feedsOwn(her, ask, worldMs) : this.feedsWild(her, ask, worldMs);
  }

  private feedsWild(her: Owner, { who, generation, gives, well }: FeedAsk, worldMs: number): boolean {
    const { book, options: { wild, settings, most, no } } = this, it = wild.who(who, settings()), { player } = her, room = most();
    if (it === null || it.generation !== generation || !wild.isIn(who, worldMs) || !canBeWon(it.species)) return false;
    const was = book.of(who, generation, worldMs, player), nothing: Trusting = was ?? { name: who, generation, by: player, trust: 0, meals: 0, well: 0, at: Math.round(worldMs) };
    if (!hasRoom(this.all, player, room)) {
      no(her, `You have as many animals as you can look after: ${room}`);
      return false;
    }
    const has = this.has(her, gives), worth = has === null ? 0 : worthOf(it.species, gives, has.of, has.holds);
    if (worth <= 0 || (was !== null && waitsFor(it.species, was, worldMs).left > EARLY)) {
      this.tellTrust(nothing);
      return false;
    }
    if (well) this.takes(her, gives);
    const now = book.fed(who, generation, player, worth * this.options.settings().tameSpeed, well, worldMs);
    if (well && now.trust >= needOf(it.species, it.level)) {
      if (this.options.tames?.(her, it, wellOf(now), worldMs) !== true) this.wins(her, it, wellOf(now), worldMs);
    } else this.tellTrust(now);
    return true;
  }

  /** Has she got that to give? A drop is only one when there is enough for it. */
  private has(her: Owner, gives: Gift): Held | null {
    if (gives === STROKE) return { holds: 0 };
    if (gives === DROP) return inCrop(her.life, 'honeydew') >= MEAL.drop ? { holds: MEAL.drop } : null;
    return this.options.holds(her, gives);
  }

  private takes(her: Owner, gives: Gift): void {
    if (gives === DROP) takeOut(her.life, 'honeydew', MEAL.drop);
    else if (gives !== STROKE) this.options.eaten(her, gives);
  }

  /** Has she room for another? Why not, in words, or ''. */
  noRoom(player: string): string {
    const most = this.options.most();
    return hasRoom(this.all, player, most) ? '' : `You have as many animals as you can look after: ${most}`;
  }

  /** It is hers, and private. `team`: who else has helped. `well`: how well that went, 0..1. By meals (`feeds`), or while it slept (`knock/Knocks.ts`). */
  wins(her: Owner, it: Being, well: number, worldMs: number, team: readonly string[] = []): void {
    const { wild, leaves, won, settings } = this.options, { player, life: { home } } = her, points = poolsFor(wild.seed, it), given = bonusFor(it.level, well, settings().tameBonus / 100), hers = this.of(player), comes = canFollow(it.species) && along(hers).length < settings().companions;
    const one: Recruited = {
      id: ownName((this.made += 1)), owner: player, species: it.species, name: nameFor(wild.seed, it, new Set(hers.map(({ name }) => name))), home, steered: 'itself', since: Math.round(worldMs),
      born: { seat: it.name, generation: it.generation }, size: Math.round(it.size * 1e4) / 1e4, points, ...(given > 0 ? { given } : {}), told: { no: 0, by: her.id, mode: FIRST_MODE, duty: comes ? 'follow' : 'stay', far: 'normal' },
      life: { growth: it.growth, level: levelBy(points) + given, xp: 0, health: wild.leftOf(it.name, worldMs), stamina: 1, food: 1, water: 1, lived: 0 }, abilities: [], ...(team.length === 0 ? {} : { team }),
    };
    this.all.push(one);
    leaves(it.name, worldMs);
    this.over(it.name, worldMs);
    this.tell(player, [one], worldMs);
    won(her, one, it);
  }

  /** Food for one of hers, or honeydew from it. */
  private feedsOwn(her: Owner, { who, gives, well }: FeedAsk, worldMs: number): boolean {
    const r = this.allows(her, who, gives === STROKE ? 'withdraw' : 'feed', worldMs), has = this.has(her, gives);
    if (r === null || !isUp(r) || !well || has === null) return false;
    if (gives === STROKE) {
      // Only an aphid has anything to give for that.
      if (r.species !== 'aphid' || worldMs - (r.gave ?? -Infinity) < (OWN.honeydew * 60 - EARLY) * 1000) return false;
      if (takeIn(her.life, 'food', BITE * mostOf(her.life, 'food'), 'honeydew') <= 0) {
        this.options.no(her, 'You’re full, and so is your reserve');
        return false;
      }
      r.gave = Math.round(worldMs);
    } else {
      const fills = fillsOf(r.species, gives, has.of, has.holds);
      if (fills <= 0) return false;
      this.takes(her, gives);
      r.life.food = Math.min(1, r.life.food + fills);
    }
    this.tellHow(r, worldMs);
    return true;
  }

  // ---- What happens to the wild ones ---------------------------------------------------------------------

  /** This player, or somebody who goes with her, has bitten that one. */
  bitten(name: string, generation: number, player: string, worldMs: number): void {
    const { book, soreAt } = this, was = book.of(name, generation, worldMs, player), now = book.hurt(name, generation, player, worldMs);
    // Bite after bite of a fight is no news.
    if (was !== null && was.meals === now.meals && worldMs - (soreAt.get(name) ?? -Infinity) < SORE) return;
    soreAt.set(name, worldMs);
    this.tellTrust(now);
  }

  /** It is dead, or somebody's: whoever was winning it over has nothing to do with it any more. */
  over(name: string, worldMs: number): void {
    this.soreAt.delete(name);
    for (const { by, generation } of this.book.over(name)) this.tellTrust({ name, generation, by, trust: 0, meals: 0, well: 0, at: Math.round(worldMs) });
  }

  tidy(worldMs: number): void {
    this.book.tidy(worldMs, (name) => this.options.wild.generationOf(name));
    for (const r of this.all) this.sharesAre(r, byNow(r.shares, worldMs), worldMs);
    for (const [name, at] of this.soreAt) if (worldMs - at > MINUTE) this.soreAt.delete(name);
  }

  // ---- Hers -----------------------------------------------------------------------------------------------

  /** So many seconds go by for all that are hers. True: one is back in its nest, and that has to be written down. */
  pass({ player }: Owner, seconds: number, worldMs: number): boolean {
    const hers = this.of(player), home = hers.filter((r) => passes(r, seconds, worldMs) === 'home');
    if (hers.length === 0) return false;
    const ate = hers.filter((r) => {
      const what = eatsOwn(r);
      if (what !== null && what.piece === undefined) this.options.gone?.(what.name);
      return what !== null;
    });
    if (ate.length > 0) this.tell(player, ate, worldMs);
    if (worldMs - (this.toldAt.get(player) ?? -Infinity) >= TELLS) {
      this.toldAt.set(player, worldMs);
      const others = hers.filter((r) => home.includes(r) || this.looksOther(r));
      if (others.length > 0) this.tell(player, others, worldMs);
    } else if (home.length > 0) this.tell(player, home, worldMs);
    return home.length > 0 || ate.length > 0;
  }

  /** What her phone, which walks them, says of some of them. */
  walked({ player }: Owner, all: readonly OwnReport[]): void {
    for (const { id, at, stamina, ate = 0 } of all) {
      const r = this.walkedBy(player, id);
      if (r === null || r.steered === 'away') continue;
      if (isPlace(at)) r.at = { x: at.x, y: at.y, z: at.z };
      r.life.stamina = Math.min(1, Math.max(0, stamina));
      if (r.until === undefined) r.life.food = Math.min(1, r.life.food + Math.min(1, Math.max(0, ate)));
    }
  }

  /** One of those this player's phone walks as somebody who strikes, for whoever works out what that comes to (`hunters/blows.ts`). Null: it doesn't walk it, or it lies there. */
  fighter(id: string, player: string): Fighter | null {
    const r = this.walkedBy(player, id);
    if (r === null || !isUp(r) || !isCreature(r.species)) return null;
    const { species, size, life: { level }, points: { wild, bonus, earned } } = r;
    return { species, level, size, wild: sumOf(wild, bonus, earned) };
  }

  /** So many points have been struck off one of hers. Null: nobody has that one. True: it lies there now. */
  struck(id: string, points: number, worldMs: number): boolean | null {
    const r = this.find(id);
    if (r === null) return null;
    const lies = isHurt(r, points, worldMs);
    this.tellHow(r, worldMs);
    return lies;
  }

  /** A wild one has caught it: it has no health left. False: there is no such one, or it lay there already. */
  caught(id: string, worldMs: number): boolean {
    return this.struck(id, Infinity, worldMs) === true;
  }

  /** Those who would hear this player, and why one of them can't do what she says. `worldMs`: left out, those that are only lent to her for a while don't. */
  hearers(her: Pick<Owner, 'id' | 'player'>, worldMs = Infinity): Hearer[] {
    return this.asHearers(this.all.filter((r) => may(her, 'command', r, worldMs, this.options.ties ?? NO_TIES)), her.player);
  }

  /** The one of that name, as somebody who has done what it was told: only the phone that walks it can say so. */
  doer({ player }: Pick<Owner, 'player'>, id: string): Hearer | null {
    const r = this.walkedBy(player, id);
    return r === null ? null : this.asHearers([r], player)[0] ?? null;
  }

  private asHearers(some: readonly Recruited[], player: string): Hearer[] {
    const { companions } = this.options.settings(), isWith = (r: Recruited): boolean => this.walkerOf(r) === player;
    // Only those that go with her already have a place: one that goes with somebody else has to find one.
    let comes = along(some.filter(isWith)).length;
    return some.filter((r) => isUp(r) && r.at !== undefined).map((r) => ({
      name: r.id, called: r.name, kind: null, group: 'creatures' as const, told: r.told ?? null, at: r.at as OwnReport['at'], tell: (told: Told | null) => {
        if (told === null) delete r.told;
        else r.told = told;
      },
      cant: ({ order }: Pick<Command, 'order'>): string => {
        const taken = this.options.taken?.(r.id) ?? '';
        if (taken !== '') return taken;
        const told = isWith(r) ? r.told : undefined, no = whyNotIt({ ...r, told }, order, comes, companions);
        if (no === '' && (order === 'follow' || order === 'regroup') && told?.duty !== 'follow') comes += 1;
        return no;
      },
    }));
  }

  /** Those of these names, after they were told something: this player's own. */
  tellOf(player: string, ids: ReadonlySet<string>, worldMs: number): void {
    const some = this.of(player).filter(({ id }) => ids.has(id));
    if (some.length > 0) this.tell(player, some, worldMs);
  }

  /** The same, each to its owner. */
  tellOwners(ids: ReadonlySet<string>, worldMs: number): void {
    for (const owner of new Set(this.all.filter(({ id }) => ids.has(id)).map((r) => r.owner))) this.tellOf(owner, ids, worldMs);
  }

  // ---- What is shared and lent (`own/`) --------------------------------------------------------------------

  /** Others may do that with it from now on. False: nothing is different. */
  sharesAre(r: Recruited, shares: Shares | undefined, worldMs: number): boolean {
    if (shares === r.shares) return false;
    if (shares === undefined) delete r.shares;
    else r.shares = shares;
    this.tellHow(r, worldMs);
    return true;
  }

  /** This player has left: what was lent to her until then is over. True: something was, and that has to be written down. */
  left(id: string, worldMs: number): boolean {
    let news = false;
    for (const r of this.all) news = this.sharesAre(r, afterLeaving(r.shares, id), worldMs) || news;
    return news;
  }

  /** All of them that others may do something with, or that go along with somebody else. */
  outOfHand(): readonly Recruited[] {
    return this.all.filter((r) => r.shares !== undefined || this.leads.has(r.id));
  }

  /** It goes along with her from now on, though it isn't hers. */
  goesWith(r: Recruited, { id, player }: Asker): void {
    this.leads.set(r.id, { id, player });
  }

  /** It is with its owner again. False: it was. */
  isBack(r: Recruited): boolean {
    return this.leads.delete(r.id);
  }

  /** And it comes back to her: along with her if there is room, else it waits where it is (Joshua, 2027-01-01: “Preserve location”). `by`: her id, and `here`: she is in the room. Else it is at home. */
  comesBack(r: Recruited, by: string, here: boolean): void {
    const { companions } = this.options.settings(), { told, at } = r, others = along(this.of(r.owner)).filter((o) => o !== r && !this.leads.has(o.id)).length;
    if (!isUp(r)) return;
    const comes = canFollow(r.species) && others < companions, stays = !comes && here && at !== undefined;
    r.told = { no: told?.no ?? 0, by, mode: told?.mode ?? FIRST_MODE, duty: comes ? 'follow' : stays ? 'stay' : 'free', ...(stays ? { at } : {}), far: 'normal' };
    if (!comes && !stays) delete r.at;
  }

  // ---- What she does with them -----------------------------------------------------------------------------

  /** She calls it something else. False: that is no name, or not hers. */
  names(her: Pick<Owner, 'id' | 'player'>, id: string, name: string, worldMs: number): boolean {
    const r = this.allows(her, id, 'name', worldMs), called = [...name].slice(0, NAME_LONG).join('').trim();
    if (r === null || called === '' || called === r.name) return false;
    r.name = called;
    this.tellHow(r, worldMs);
    return true;
  }

  /** Its player puts points of its into these stats. Why not, in words, or ''. */
  trains(her: Pick<Owner, 'id' | 'player'>, id: string, on: Points, worldMs: number): string {
    const r = this.allows(her, id, 'train', worldMs), many = countOf(on);
    if (r === null || !isCreature(r.species)) return 'You can’t do that now';
    const can = spendable(r.species), left = spareOf(r);
    if (left <= 0 || many > left) return left <= 0 ? 'No points left. Every level gives it one' : `It has only ${left} to spend`;
    for (const stat of STAT_IDS) if ((on[stat] ?? 0) > 0 && !can.includes(stat)) return `${r.name} has no use for that`;
    r.points = { ...r.points, earned: sumOf(r.points.earned, on) };
    this.tellHow(r, worldMs);
    return '';
  }

  /** All the points it has left go where the game thinks best (`spread.ts`). Why not, in words, or ''. */
  spreads(her: Pick<Owner, 'id' | 'player'>, id: string, way: Spread, worldMs: number): string {
    const r = this.allows(her, id, 'train', worldMs);
    return r === null || !isCreature(r.species) ? 'You can’t do that now' : this.trains(her, id, spread(spareOf(r), r.species, way), worldMs);
  }

  /**
   * Up to v3.0.100 what it got for being won over was dealt by chance. Once, and for nothing, its player takes that back and puts it where she wants: just as many points, out of the one set and into those that are left to spend.
   * What it had in the wild, what she has spent and its level stay as they are. After that there is nothing left that was dealt so, and that is why it is only once.
   */
  anew(her: Pick<Owner, 'id' | 'player'>, id: string, worldMs: number): string {
    const r = this.allows(her, id, 'train', worldMs), dealt = r === null ? 0 : countOf(r.points.bonus);
    if (r === null || dealt <= 0) return 'There is nothing to take back';
    r.points = { ...r.points, bonus: {} };
    r.given = (r.given ?? 0) + dealt;
    this.tellHow(r, worldMs);
    return '';
  }

  /** So much is learned from a fight by those of hers who were beside her. Returns who has come to a new level. */
  learns({ player }: Pick<Owner, 'player'>, xp: number, beside: (at: OwnReport['at']) => boolean, worldMs: number): readonly Recruited[] {
    const { tameXp, tameLevels } = this.options.settings(), hers = along(this.all.filter((r) => this.walkerOf(r) === player)).filter(({ at }) => at !== undefined && beside(at)), worth = xp * tameXp, grown: Recruited[] = [];
    if (hers.length === 0 || !(worth > 0)) return grown;
    for (const r of hers) {
      const { life, level } = { life: r.life, level: r.life.level };
      let gained = gainedBy(r);
      if (gained >= tameLevels) continue;
      life.xp += worth;
      // What the next one takes goes by how many it has gained with her, and not by how strong it was in the wild.
      while (gained < tameLevels && life.xp >= xpFor(gained + 1)) {
        life.xp -= xpFor(gained + 1);
        life.level += 1;
        gained += 1;
      }
      if (gained >= tameLevels) life.xp = 0;
      if (life.level > level) grown.push(r);
    }
    this.tellOwners(new Set(hers.map(({ id }) => id)), worldMs);
    return grown;
  }

  /** She lets it go, for good. */
  frees(her: Pick<Owner, 'id' | 'player'>, id: string, worldMs: number): boolean {
    const r = this.allows(her, id, 'free', worldMs);
    if (r === null) return false;
    this.all = this.all.filter((other) => other !== r);
    this.leads.delete(id);
    this.tell(r.owner, [], worldMs, [id]);
    return true;
  }

  // ---- A save ----------------------------------------------------------------------------------------------

  open({ recruited, trusting, won }: { readonly recruited?: unknown; readonly trusting?: unknown; readonly won?: unknown }): void {
    this.all = readAllRecruited(recruited);
    // Nobody is here yet as a world is opened: what was lent until somebody leaves is over.
    this.leads.clear();
    for (const r of this.all) {
      delete r.led;
      const shares = afterLeaving(r.shares, null);
      if (shares === undefined) delete r.shares;
      else r.shares = shares;
    }
    this.book.clear();
    for (const t of readAllTrusting(trusting)) if (t.by !== undefined) this.book.put(t);
    const highest = Math.max(0, ...this.all.map(({ id }) => Number(id.slice(2))));
    this.made = Math.max(highest, typeof won === 'number' && Number.isSafeInteger(won) && won > 0 ? won : 0);
  }

  /** What there is of it. A world in which nobody ever did anything of the kind has no word of it. */
  save(worldMs: number): TameSave {
    const trusting = this.book.list(worldMs);
    return { ...(this.all.length === 0 ? {} : { recruited: this.all.map(keptRecruited) }), ...(this.made === 0 ? {} : { won: this.made }), ...(trusting.length === 0 ? {} : { trusting }) };
  }
}
