/**
 * THE HOST'S PART OF SHARED ANIMALS, in a room (`docs/CREATURES.md`, v3.0.108): what an owner shares and lends, who asks for what, and with whom an animal goes along. Alone in a world there is nobody to share with, and nothing of this happens.
 *
 *   SHARED OR LENT    is written down with the animal (`rights.ts`), and whoever is near it and may do something with it is told of it (`lent`): what its page needs and what she may, never who else may
 *   ASKED             goes to its owner and to nobody else (`Requests.ts`), and her answer to whoever asked
 *   IT GOES ALONG     with whoever told it last to go somewhere or for somebody. As long as that isn't its owner it is walked by that player's phone. All else stays its owner's: its hunger goes by her time, and she hears how it is
 *   AND COMES BACK    when she may not any more, says that it is to do as it likes, has left it behind, has left or lost her connection, or when its owner has told it something
 *   ITS OWNER LEAVES  and her animals go with her, as always
 *
 * Whose animals they are and what is written of them is the `Tamer`'s. This only decides, and lets those know who have to.
 *
 * Pure. The server runs this file.
 */
import type { Recruited } from '../life/recruited';
import type { HostMessage } from '../net/protocol';
import type { Command, OrderId } from '../orders/contract';
import { canFollow, isUp } from '../tame/own';
import type { Tamer } from '../tame/Tamer';
import type { Vec3 } from '../vec';
import { asksFor } from '../control/ride';
import { BORROWS, OWNING, TAKEN_BACK, type Asker, type Loan, type Right, type Shares, type Ties, type Until } from './contract';
import { byNow, lends, recalled, shared } from './rights';
import { Requests } from './Requests';
import { rightsWords } from './words';
import { SOMEBODYS, type Asked, type Lent, type OwnAsk } from './wire';

/** A player who is here, with her phone. */
export interface Here extends Asker {
  readonly name: string;
  /** Where she is, cm: x = wx, y = height, z = wz. */
  readonly at: Vec3;
}

export interface LenderOptions {
  readonly tamer: Tamer;
  readonly ties?: Ties;
  /** Everybody who is here with her phone, out in the world. */
  readonly here: () => readonly Here[];
  /** Whoever has a place in the room, her connection gone or not, by either of her ids. Null: she has left. */
  readonly seated: (who: string) => (Asker & { readonly name: string }) | null;
  readonly send: (id: string, message: HostMessage) => void;
  readonly says: (id: string, words: string) => void;
  /** Another phone walks it from now on: whoever did lets go, and all who are near hear so. */
  readonly handsOver: (name: string) => void;
  /** Where it was last, cm, or null: nobody knows. */
  readonly placeOf: (r: Recruited) => Vec3 | null;
  readonly saves: () => void;
  /** She who leads it goes about as it just now, or on it (`control/`): then it is never left behind, however far from her own ant it is. Left out: nobody ever does. */
  readonly isOut?: (id: string) => boolean;
  /** What she whom it goes along with has to be allowed: to tell it something, or, as long as she is on it, that (`control/`). Left out: always the first. */
  readonly needs?: (id: string) => Right;
}

/** ms from one look at all of this to the next. */
const LOOKS = 400;
/** cm: whoever is so near one is told of it, and forgets it when she is so far off. One that was told to stay is left behind when she who told it is farther than this. */
const NEAR = 1_000, FAR = 1_300, BEHIND = 900;
/** It goes along with whoever says one of these. */
const COMES: ReadonlySet<OrderId | undefined> = new Set<OrderId>(['follow', 'regroup', 'move', 'attack', 'mine']);

const far = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Of several loans to the same player the one that lasts longest. Undefined: there are none. */
const longestOf = (loans: readonly Loan[]): Until | undefined => (loans.length === 0 ? undefined : loans.some(({ until }) => until === TAKEN_BACK) ? TAKEN_BACK : loans.some(({ until }) => until === null) ? null : Math.max(...loans.map(({ until }) => until as number)));

export class Lender {
  private readonly requests: Requests;
  /** What each player here has been told of which animal, by her id. */
  private readonly told = new Map<string, Map<string, string>>();
  private lookedAt = -Infinity;
  /** To whom it was just said that this one isn't lent to her any more. */
  private readonly farewells = new Set<string>();

  constructor(private readonly options: LenderOptions) {
    this.requests = new Requests(options.ties);
  }

  // ---- What players say ----------------------------------------------------------------------------------

  hears(her: Here, ask: OwnAsk, worldMs: number): void {
    if (ask.ask === 'shares') this.shares(her, ask.who, shared(this.options.tamer.find(ask.who)?.shares, ask.what, ask.whom), worldMs);
    else if (ask.ask === 'asks') this.asks(her, ask.who, ask.what, worldMs);
    else if (ask.ask === 'answers') this.answers(her, ask, worldMs);
    else this.recalls(her, ask.who, ask.from, worldMs);
  }

  private shares(her: Here, id: string, shares: Shares | undefined, worldMs: number): void {
    const { tamer, saves } = this.options, r = tamer.allows(her, id, 'share', worldMs);
    if (r === null || !tamer.sharesAre(r, shares, worldMs)) return;
    saves();
    this.looks(worldMs);
  }

  private asks(her: Here, id: string, what: readonly Right[], worldMs: number): void {
    const { tamer, seated, says, here } = this.options, r = tamer.find(id), owner = r === null ? null : seated(r.owner);
    if (r === null || owner === null || !here().some((o) => o.id === owner.id)) return says(her.id, 'Its owner isn’t here just now');
    // What can be done with its kind only the host knows for certain: she asks for all there is, and what goes with no such animal is left out.
    const can = asksFor(r.species), asked = this.requests.asks(her, r, what.filter((w) => !BORROWS.includes(w) || can.includes(w)), worldMs);
    if (typeof asked === 'string') return says(her.id, asked);
    says(her.id, `You have asked ${owner.name}`);
    this.tellsAsked(r.owner);
  }

  private answers(her: Here, { who, no, yes, minutes, what }: OwnAsk & { readonly ask: 'answers' }, worldMs: number): void {
    const { tamer, seated, says } = this.options, r = tamer.find(who), answer = r === null ? null : this.requests.answers(no, her, r, yes, worldMs, minutes, what);
    this.tellsAsked(her.player);
    if (r === null || answer === null) return;
    const { request: { by }, loan } = answer;
    if (loan === null) return says(by, `${her.name} said no`);
    // Whoever has left meanwhile is lent nothing.
    if (seated(by) === null) return says(her.id, 'That player has left');
    this.lends(her, r, loan, worldMs);
  }

  private lends(her: Here, r: Recruited, loan: Loan, worldMs: number): void {
    const { says, seated } = this.options, shares = lends(r.shares, loan);
    if (shares === null) return says(her.id, 'It is lent to too many players already');
    this.shares(her, r.id, shares, worldMs);
    const { until } = loan, spell = (leaves: string, owner: string): string => (until === null ? `until ${leaves}` : until === TAKEN_BACK ? `until ${owner} back` : `for ${Math.round((until - worldMs) / 60_000)} min`);
    says(loan.to, `${her.name} lends you ${r.name} ${spell('you leave', 'it is taken')}: ${rightsWords(loan.what as readonly Right[])}`);
    says(her.id, `${seated(loan.to)?.name ?? 'That player'} can use ${r.name} ${spell('they leave', 'you take it')}`);
  }

  /** Its owner takes it back, or whoever it was lent to gives it back. */
  private recalls(her: Here, id: string, from: string, worldMs: number): void {
    const { tamer, saves, says, seated } = this.options, r = tamer.find(id);
    if (r === null || (her.id !== from && tamer.allows(her, id, 'share', worldMs) === null) || !tamer.sharesAre(r, recalled(r.shares, from), worldMs)) return;
    saves();
    this.isOver(r, from, her.id === from ? null : her.name);
    if (her.id === from) says(seated(r.owner)?.id ?? '', `${her.name} has given ${r.name} back`);
    this.looks(worldMs);
  }

  /** What was lent to her is over. `by`: who has taken it back, or null: she has given it back, or the time is up. */
  private isOver(r: Recruited, to: string, by: string | null): void {
    this.farewells.add(`${to} ${r.id}`);
    this.options.says(to, by === null ? `${r.name} is back with its owner` : `${by} has taken ${r.name} back`);
  }

  /** Has she only just heard that it isn't lent to her any more, and why? Then nobody has to tell her so again. */
  hasHeard(to: string, id: string): boolean {
    return this.farewells.has(`${to} ${id}`);
  }

  // ---- With whom it goes -----------------------------------------------------------------------------------

  /** Those of these names have just been told something by her. */
  obeyed(her: Asker, names: readonly string[], { order }: Pick<Command, 'order'>, worldMs: number): void {
    const { tamer, handsOver } = this.options;
    for (const id of names) {
      const r = tamer.find(id), leader = tamer.leaderOf(id);
      if (r === null || order === undefined) continue;
      if (r.owner === her.player) {
        if (leader === null) continue;
        tamer.isBack(r);
      } else if (order === 'resume') {
        if (leader?.id === her.id) this.comesBack(r, worldMs);
        continue;
      } else {
        if (leader?.id === her.id || !COMES.has(order) || !canFollow(r.species)) continue;
        tamer.goesWith(r, her);
      }
      tamer.tellHow(r, worldMs);
      this.tells(r, worldMs);
      handsOver(id);
    }
  }

  /** She is on it, or goes about as it (`control/`): her phone walks it from now on. */
  takes(her: Asker, r: Recruited, worldMs: number): void {
    const { tamer, handsOver } = this.options;
    if (r.owner === her.player) tamer.isBack(r);
    else tamer.goesWith(r, her);
    tamer.tellHow(r, worldMs);
    this.tells(r, worldMs);
    handsOver(r.id);
  }

  /** And no more. It is with its owner again, and does what it was told last. */
  lets(her: Asker, r: Recruited, worldMs: number): void {
    const { tamer, handsOver } = this.options;
    if (tamer.leaderOf(r.id)?.id !== her.id || !tamer.isBack(r)) return;
    tamer.tellHow(r, worldMs);
    this.tells(r, worldMs);
    handsOver(r.id);
  }

  /** It is its owner's to walk again. */
  private comesBack(r: Recruited, worldMs: number, owns?: string): void {
    const { tamer, seated, here, handsOver, saves } = this.options, owner = seated(r.owner);
    if (!tamer.isBack(r)) return;
    const { at } = r, there = owner === null ? undefined : here().find(({ id }) => id === owner.id)?.at;
    tamer.comesBack(r, owner?.id ?? owns ?? r.told?.by ?? 'a0', at !== undefined && there !== undefined && far(at, there) < NEAR);
    tamer.tellHow(r, worldMs);
    this.tells(r, worldMs);
    handsOver(r.id);
    saves();
  }

  // ---- What everybody hears ------------------------------------------------------------------------------------

  /** She has come in, or come back: her phone knows nothing yet, or still walks one that went along with her before her connection broke. All that is lent to her follows as she is seen to be near it. */
  greets({ id, player }: Asker): void {
    this.told.delete(id);
    this.options.send(id, { kind: 'lent', lent: [] });
    if (this.asked(player).length > 0) this.tellsAsked(player);
  }

  /** She has left the room. */
  leaves(her: Asker, worldMs: number): void {
    const { tamer, saves, says } = this.options, owners = new Set(this.requests.gone(her.id).map(({ it }) => tamer.find(it)?.owner));
    for (const r of tamer.outOfHand()) if (tamer.leaderOf(r.id)?.id === her.id || r.owner === her.player) this.comesBack(r, worldMs, r.owner === her.player ? her.id : undefined);
    for (const r of tamer.of(her.player)) for (const { by } of this.requests.gone(r.id)) says(by, `${r.name}’s owner has left`);
    if (tamer.left(her.id, worldMs)) saves();
    this.told.delete(her.id);
    for (const owner of owners) if (owner !== undefined) this.tellsAsked(owner);
    this.looks(worldMs);
  }

  private asked(owner: string): readonly Asked[] {
    const { tamer } = this.options;
    return tamer.of(owner).flatMap(({ id }) => this.requests.about(id)).map(({ no, by, it, what, at }) => ({ no, by, it, what, until: at + OWNING.asks.waits * 1000 }));
  }

  private tellsAsked(owner: string): void {
    const to = this.options.seated(owner);
    if (to !== null) this.options.send(to.id, { kind: 'asked', asked: this.asked(owner) });
  }

  /** Now and then: questions nobody has answered, loans that are over, those that have been left behind, and who has come near one. */
  step(nowMs: number, worldMs: number): void {
    if (nowMs - this.lookedAt < LOOKS) return;
    this.lookedAt = nowMs;
    this.farewells.clear();
    const { tamer, says } = this.options, late = this.requests.tidy(worldMs);
    for (const { by, it } of late) says(by, `Nobody has answered about ${tamer.find(it)?.name ?? 'it'}`);
    for (const owner of new Set(late.map(({ it }) => tamer.find(it)?.owner))) if (owner !== undefined) this.tellsAsked(owner);
    this.looks(worldMs);
  }

  private looks(worldMs: number): void {
    const { tamer, here, saves, says, seated } = this.options, all = here();
    for (const r of tamer.outOfHand()) {
      const left = byNow(r.shares, worldMs);
      if (left !== r.shares) {
        const over = new Set((r.shares?.lent ?? []).filter((loan) => left?.lent?.includes(loan) !== true).map(({ to }) => to));
        tamer.sharesAre(r, left, worldMs);
        saves();
        for (const to of over) {
          this.isOver(r, to, null);
          says(seated(r.owner)?.id ?? '', `The time is up: ${r.name} is no longer lent to ${seated(to)?.name ?? 'that player'}`);
        }
      }
      const leader = tamer.leaderOf(r.id), her = leader === null ? undefined : all.find(({ id }) => id === leader.id);
      if (leader !== null && (her === undefined || seated(r.owner) === null || !isUp(r) || tamer.allows(her, r.id, this.options.needs?.(r.id) ?? 'command', worldMs) === null || (r.told?.duty !== 'follow' && this.options.isOut?.(r.id) !== true && far(this.placeOf(r, her.at), her.at) > BEHIND))) this.comesBack(r, worldMs);
      this.tells(r, worldMs, all);
    }
    // And those nobody may do anything with any more.
    for (const [id, of] of this.told) for (const name of [...of.keys()]) if (tamer.find(name) === null || (tamer.find(name)?.shares === undefined && tamer.leaderOf(name) === null)) {
      of.delete(name);
      this.options.send(id, { kind: 'lent', lent: [], gone: [name] });
    }
  }

  private placeOf(r: Recruited, or: Vec3): Vec3 {
    return this.options.placeOf(r) ?? r.at ?? or;
  }

  /** Whoever may do something with it and is near it, or goes along with it, hears how it is, if that is news to her. */
  private tells(r: Recruited, worldMs: number, all = this.options.here()): void {
    const { tamer, send, seated } = this.options, owner = seated(r.owner), leader = tamer.leaderOf(r.id);
    for (const her of all) {
      if (her.player === r.owner) continue;
      let of = this.told.get(her.id);
      const had = of?.get(r.id), leads = leader?.id === her.id, isNear = leads || far(this.placeOf(r, her.at), her.at) < (had === undefined ? NEAR : FAR), may = owner === null || !isNear ? [] : tamer.rightsOf(her, r, worldMs);
      if (may.length === 0) {
        if (had !== undefined) {
          of?.delete(r.id);
          send(her.id, { kind: 'lent', lent: [], gone: [r.id] });
        }
        continue;
      }
      const loans = (r.shares?.lent ?? []).filter(({ to }) => to === her.id), until = longestOf(loans);
      const key = `${tamer.versionOf(r)} ${may.join()} ${leads} ${until}`;
      if (key === had) continue;
      if (of === undefined) this.told.set(her.id, of = new Map());
      of.set(r.id, key);
      const { shares: _, led: __, team: ___, ...it } = tamer.copyOf(r), lent: Lent = { it: { ...it, owner: SOMEBODYS }, by: owner?.id ?? 'a0', may, ...(until === undefined ? {} : { until }), ...(leads ? { leads } : {}) };
      send(her.id, { kind: 'lent', lent: [lent] });
    }
  }

  /** Its owner has been told something of it: whoever it goes along with has to know as well, and at once. */
  changed(r: Recruited, worldMs: number): void {
    if (this.options.tamer.leaderOf(r.id) !== null) this.tells(r, worldMs);
  }
}
