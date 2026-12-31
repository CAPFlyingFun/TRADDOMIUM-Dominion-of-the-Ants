/**
 * "MAY I RIDE HOPPER?" The host's book of what players have asked an owner for, and what came of it. Only the two of them ever hear of it.
 *
 *   ASKED        it waits for so long (`asks` in `data/own.json`)
 *   YES          a loan, for as long as the owner says, and of as much of what was asked for as she says. Whoever keeps the animal writes it down (`lends` in `rights.ts`)
 *   NO           or no answer: for a while she can't ask about the same animal again
 *   SHE LEAVES   or the animal is no more: nobody has to answer any more
 *
 * WHO MAY ANSWER is `may` with `share`, as for everything. Nothing of this is saved: a question nobody has answered in a minute isn't worth it.
 *
 * It goes by the world's clock, ms, like the loans. Pure. The server runs this file.
 */
import { isRight, NO_TIES, OWNING, type Asker, type Loan, type Owned, type Right, type Spell, type Ties } from './contract';
import { may } from './rights';

const { asks: ASKS, rights: SHARED } = OWNING, SECOND = 1000, MINUTE = 60_000;

/** An animal that somebody asks about. */
export interface Wanted extends Owned {
  readonly id: string;
  readonly name: string;
}

export interface Request {
  /** Whoever answers names it. */
  readonly no: number;
  /** The player who asks, by the id everybody may know, and the animal. */
  readonly by: string;
  readonly it: string;
  readonly what: readonly Right[];
  readonly at: number;
}

/** A length of time as it may be: one of those there are to choose from, or else the shortest. */
const spell = (minutes: Spell): Spell => (typeof minutes !== 'number' || ASKS.lengths.includes(minutes) ? minutes : Math.min(...ASKS.lengths));

export class Requests {
  private made = 0;
  private open: (Request & { readonly owner: string })[] = [];
  /** Until when somebody can't ask about one again, by both. */
  private readonly not = new Map<string, number>();

  constructor(private readonly ties: Ties = NO_TIES) {}

  /** She asks. What the owner is to hear, or why not, in words. */
  asks(who: Asker, it: Wanted, what: readonly Right[], worldMs: number): Request | string {
    this.tidy(worldMs);
    const wants = [...new Set(what)].filter((w) => isRight(w) && !may(who, w, it, worldMs, this.ties)), mine = this.open.filter(({ by }) => by === who.id), { owner } = it;
    if (wants.length === 0) return 'You can do that already';
    if (wants.some((w) => !SHARED[w])) return 'Only its owner can do that';
    if (mine.some((r) => r.it === it.id)) return 'You have asked already';
    const left = (this.not.get(keyOf(who.id, it.id)) ?? -Infinity) - worldMs;
    if (left > 0) return `You can ask about ${it.name} again in ${left > 90 * SECOND ? `${Math.ceil(left / MINUTE)} min` : `${Math.ceil(left / SECOND)} s`}`;
    if (mine.length >= ASKS.byOne) return 'Wait for an answer to what you have asked';
    if (this.open.filter((r) => r.owner === owner).length >= ASKS.toOne) return 'The owner has too many questions to answer just now';
    const request: Request = { no: (this.made += 1), by: who.id, it: it.id, what: wants, at: worldMs };
    this.open.push({ ...request, owner });
    return request;
  }

  /** Those that wait for an answer about this animal, the oldest first. */
  about(it: string): readonly Request[] {
    return this.open.filter((r) => r.it === it).map(({ owner: _, ...request }) => request);
  }

  /** She answers. `what`: of that which was asked for only this. Left out: all of it. `loan`: null, it was a no. Null: there is no such question any more, or it isn't hers to answer. */
  answers(no: number, who: Asker, it: Wanted, yes: boolean, worldMs: number, minutes: Spell = null, what?: readonly Right[]): { readonly request: Request; readonly loan: Loan | null } | null {
    this.tidy(worldMs);
    const found = this.open.find((r) => r.no === no && r.it === it.id);
    if (found === undefined || !may(who, 'share', it, worldMs, this.ties)) return null;
    const { owner: _, ...request } = found, lasts = spell(minutes), lent = request.what.filter((w) => what?.includes(w) !== false), isYes = yes && lent.length > 0;
    this.open = this.open.filter((r) => r !== found);
    if (!isYes) this.waits(request, worldMs);
    return { request, loan: isYes ? { to: request.by, what: lent, until: typeof lasts === 'number' ? Math.round(worldMs + lasts * MINUTE) : lasts } : null };
  }

  /** Now and then. Those nobody has answered in time. */
  tidy(worldMs: number): readonly Request[] {
    const late = this.takes(({ at }) => worldMs - at >= ASKS.waits * SECOND);
    for (const request of late) this.waits(request, request.at + ASKS.waits * SECOND);
    for (const [key, until] of this.not) if (until <= worldMs) this.not.delete(key);
    return late;
  }

  /** This player has left, or that animal is somebody else's or no more: what was open about it. */
  gone(name: string): readonly Request[] {
    return this.takes(({ by, it }) => by === name || it === name);
  }

  private takes(which: (request: Request) => boolean): readonly Request[] {
    const out = this.open.filter(which);
    if (out.length > 0) this.open = this.open.filter((r) => !out.includes(r));
    return out.map(({ owner: _, ...request }) => request);
  }

  private waits({ by, it }: Request, from: number): void {
    this.not.set(keyOf(by, it), from + ASKS.again * SECOND);
  }
}

const keyOf = (by: string, it: string): string => `${by}|${it}`;
