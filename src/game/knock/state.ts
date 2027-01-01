/**
 * HOW FAR ONE IS FROM FALLING ASLEEP, or from waking up, and what somebody has done for it since: what the host writes down of it (`Drowsing`) and what follows from that for any moment (`atMs`). Nothing has to be sent while it only fades: every
 * phone works out the same from the same few numbers and the world's own time, and so does the host when a world is opened again.
 *
 *   awake     torpor comes on with every dose, and fades while none is coming on
 *   asleep    from the moment it has taken all it can. From then on it only fades, more slowly, unless somebody gives it more
 *   awake     again, as soon as nothing is left. Whatever anybody had begun with it is over
 *   tamed     in a room, and nobody's yet (`claim.ts`). It is awake, and nothing fades or comes on any more
 *
 * WHAT A STING LEAVES IN IT BESIDES is written here too (`Ail`, `stings.ts`), and is kept apart from the torpor as health always has been: a wound that goes on taking from it, breath that is gone,
 * being slowed, scent that can be smelled. One of them keeps the animal in this book while it lasts, so that the mark of a Tropical ant outlives the torpor it came with.
 *
 * Pure. The server runs this file.
 */
import { insectParts } from '../life/names';
import { isSomebody } from '../own/contract';
import type { Vec3 } from '../vec';
import { readClaim, readParts, withPart, type Claim, type Part } from './claim';
import { TORPOR, type Takes } from './numbers';
import { AIL_IDS, type AilId } from './stings';

/** What is still coming on: torpor a second until then, ms of the world. */
export interface Dose {
  readonly rate: number;
  readonly until: number;
}

/**
 * WHAT A STING HAS LEFT IN IT, one for each kind there is (`AIL_IDS`): of `venom` and `festering` points a second that the host takes off its health,
 * of `tired` how much more slowly it does everything, and of `marked` nothing. From `from` until `until`, ms of the world, so every phone sees the same of it.
 */
export interface Ail {
  readonly of: AilId;
  readonly strong: number;
  readonly from: number;
  readonly until: number;
  /** Whose sting it was, her own id that never changes. No phone is told. */
  readonly by?: string;
}

/** Those of them that are still on. */
export const ailsAt = (d: Pick<Drowsing, 'ails'>, worldMs: number): readonly Ail[] => (d.ails ?? []).filter((a) => a.until > worldMs);
/** Is any of them? One that is keeps the animal in the book, however little torpor is left. */
export const stillAiling = (d: Pick<Drowsing, 'ails'>, worldMs: number): boolean => (d.ails ?? []).some((a) => a.until > worldMs);
/** That one of them, or null. */
export const ailOf = (d: Pick<Drowsing, 'ails'>, of: AilId, worldMs: number): Ail | null => ailsAt(d, worldMs).find((a) => a.of === of) ?? null;

/** One more. The same again doesn't add up: it begins anew, and the stronger of the two counts, as a spider's venom does with her (`life/ails.ts`). */
export function withAil(d: Drowsing, ail: Ail): Drowsing {
  const was = ailOf(d, ail.of, ail.from), kept = (d.ails ?? []).filter((a) => a.of !== ail.of && a.until > ail.from);
  return { ...d, ails: [...kept, was === null ? ail : { ...ail, strong: Math.max(ail.strong, was.strong) }] };
}

/** Those it loses the moment it falls asleep: a wound stops taking from one that lies senseless (Joshua, 2026-12-31), and nothing of it may go on eating what the taming is worth. */
const WHILE_AWAKE: ReadonlySet<AilId> = new Set<AilId>(['venom', 'festering']);
export function woundsClosed(d: Drowsing): Drowsing {
  const ails = (d.ails ?? []).filter((a) => !WHILE_AWAKE.has(a.of));
  if (ails.length === (d.ails?.length ?? 0)) return d;
  const { ails: _closed, ...rest } = d;
  return ails.length === 0 ? rest : { ...rest, ails };
}

/** What lies before it: meat of which animal, a drop out of somebody's crop or what rots (`OF_CROP`, `OF_LITTER` in `numbers.ts`), and so many portions. */
export interface Portion {
  readonly of: string;
  readonly many: number;
}

/** What has been done to win it over since it fell asleep. */
export interface Attempt {
  /** Alone in a world: whose it will be, a player's own id that never changes. In a room that is said when it is tamed (`claim.ts`), and nothing goes by this. */
  readonly by?: string;
  /** To a phone: it will be hers, or in a room, she has had a part in it. */
  readonly mine?: true;
  /** To a phone in a room: others are at it, and this player can help. */
  readonly helps?: true;
  /** To a phone in a room: who fed it first, by the id everybody may know. */
  readonly whose?: string;
  /** Points of trust, as with any other way (`needOf` in `tame/trust.ts`). */
  readonly trust: number;
  /** Effectiveness, 0..1. */
  readonly well: number;
  /** Portions it has eaten, and what is left for it. */
  readonly ate: number;
  readonly bag: readonly Portion[];
  /** When it is hungry again, and when it was calmed last, ms of the world. */
  readonly next: number;
  readonly calmed?: number;
}

export interface Drowsing {
  /** Which animal, by its seat, and which of those who ever sat there. */
  readonly name: string;
  readonly generation: number;
  /** Points of torpor, and how old the world was then, ms. */
  readonly torpor: number;
  readonly at: number;
  readonly doses: readonly Dose[];
  /** Since when it sleeps, ms of the world. Left out: it is awake. */
  readonly slept?: number;
  /** Where it was stung last, or lies: x = wx, y = height, z = wz, cm. */
  readonly spot?: Vec3;
  /** Those who help put it to sleep until then, ms of the world, or for as long as nobody has said anything else (`told`), and don't bite to kill. */
  readonly until?: number;
  readonly told?: true;
  readonly attempt?: Attempt;
  /** What stings have left in it (`stings.ts`), of each kind at most one. Left out: nothing has. */
  readonly ails?: readonly Ail[];
  /** In a room: what each player has done to win it over. No phone is told. */
  readonly parts?: readonly Part[];
  /** It is tamed, and nobody's yet. */
  readonly claim?: Claim;
}

/** As it is by then. `woke`: it slept, and since that moment, ms, it doesn't any more. Null: nothing is left of it, and it is awake. */
export function atMs(d: Drowsing, { most, awake, asleep }: Takes, worldMs: number): { readonly now: Drowsing | null; readonly woke: number | null } {
  if (d.claim !== undefined) return { now: { ...d, torpor: 0, at: Math.max(d.at, worldMs), doses: [] }, woke: null };
  let { at: t, torpor, slept } = d;
  const ms = Math.max(t, worldMs);
  for (let i = 0; i < 64 && t < ms; i += 1) {
    let rate = 0, next = ms;
    for (const { rate: more, until } of d.doses) {
      if (until <= t) continue;
      rate += more;
      next = Math.min(next, until);
    }
    // Nothing fades while more is coming on.
    if (rate <= 0) rate = -(slept === undefined ? awake : asleep);
    const seconds = (next - t) / 1000, to = torpor + rate * seconds;
    if (rate > 0 && slept === undefined && to >= most) {
      t = Math.min(next, t + ((most - torpor) / rate) * 1000);
      torpor = most;
      slept = t;
      continue;
    }
    if (rate < 0 && to <= 0) {
      const over = t + (torpor / -rate) * 1000;
      // While a sting's mark or wound is still on it, it stays in the book, with nothing left of its torpor.
      return slept === undefined ? { now: d.told === true || stillAiling(d, ms) ? { ...d, torpor: 0, at: ms, doses: [] } : null, woke: null } : { now: null, woke: over };
    }
    torpor = Math.min(most, to);
    t = next;
  }
  const doses = d.doses.filter(({ until }) => until > ms);
  return { now: { ...d, torpor, at: ms, doses, ...(slept === undefined ? {} : { slept }) }, woke: null };
}

/** One more dose. It counts from now on, so `d` has to be as it is now. */
export function dosed(d: Drowsing, { most }: Pick<Takes, 'most'>, { atOnce, slowly, seconds }: { readonly atOnce: number; readonly slowly: number; readonly seconds: number }, worldMs: number): Drowsing {
  const torpor = Math.min(most, d.torpor + atOnce), doses = [...d.doses];
  if (slowly > 0 && seconds > 0) {
    // Only so many come on at once. What is left of the one that is nearly through comes on with the new one: nothing of it is lost.
    let more = slowly;
    while (doses.length >= TORPOR.stacks) {
      const [{ rate, until }] = doses.splice(doses.reduce((least, { until }, i) => (until < doses[least].until ? i : least), 0), 1);
      more += (rate * Math.max(0, until - worldMs)) / 1000;
    }
    doses.push({ rate: more / seconds, until: Math.round(worldMs + seconds * 1000) });
  }
  return { ...d, torpor, doses, ...(d.slept === undefined && torpor >= most ? { slept: Math.round(worldMs) } : {}) };
}

/** What is still coming on, points. */
export const comingOn = ({ doses }: Pick<Drowsing, 'doses'>, worldMs: number): number => doses.reduce((sum, { rate, until }) => sum + (rate * Math.max(0, until - worldMs)) / 1000, 0);

/** Do those who help put it to sleep, and not to death? */
export const isKnocked = ({ until = -Infinity, told }: Pick<Drowsing, 'until' | 'told'>, worldMs: number): boolean => told === true || until > worldMs;

/** Seconds until it wakes up if nobody gives it more. Of one that is awake, Infinity. */
export function wakesIn(d: Drowsing, { most, asleep }: Takes, worldMs: number): number {
  if (d.slept === undefined || asleep <= 0) return Infinity;
  const last = Math.max(0, ...d.doses.map(({ until }) => until - worldMs)) / 1000;
  return last + Math.min(most, d.torpor + comingOn(d, worldMs)) / asleep;
}

export const portionsIn = (bag: readonly Portion[]): number => bag.reduce((sum, { many }) => sum + many, 0);

// ---- Out of a save or off the wire -----------------------------------------------------------------

const isPoints = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
export const isCm = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e7;

const isPlayerId = (v: unknown): v is string => typeof v === 'string' && /^p-[a-z0-9]{4,20}$/.test(v);
/** Up to v3.0.106 a room wrote down who had laid how many portions before it, and whose it was to be. That was she who had put it to sleep. */
function partsFrom(attempt: unknown): readonly Part[] {
  const { by, fed } = (typeof attempt === 'object' && attempt !== null ? attempt : {}) as Record<string, unknown>;
  if (!Array.isArray(fed)) return [];
  const all = fed.slice(0, 64).reduce<readonly Part[]>((parts, one, i) => (Array.isArray(one) && isPlayerId(one[0]) && isCount(one[1]) ? withPart(parts, one[0], 'food', one[1], i) : parts), []);
  return isPlayerId(by) ? withPart(all, by, 'torpor', 1, 0) : all;
}

function readAttempt(raw: unknown): Attempt | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { by, mine, helps, whose, trust, well, ate, bag, next, calmed } = raw as Record<string, unknown>;
  if (!isPoints(trust) || !isPoints(well) || !isCount(ate) || !isPoints(next)) return null;
  return {
    ...(isPlayerId(by) ? { by } : {}), ...(mine === true ? { mine } : {}), ...(helps === true ? { helps } : {}), ...(isSomebody(whose) ? { whose } : {}), trust, well: Math.min(1, well), ate, next, ...(isPoints(calmed) ? { calmed } : {}),
    bag: (Array.isArray(bag) ? bag : []).slice(0, 30).flatMap((one): Portion[] => {
      const { of, many } = (typeof one === 'object' && one !== null ? one : {}) as Record<string, unknown>;
      return typeof of === 'string' && /^[a-z-]{1,32}$/.test(of) && isCount(many) && many > 0 && many <= TORPOR.food.most ? [{ of, many }] : [];
    }),
  };
}

export function readDrowsing(raw: unknown): Drowsing | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { name, generation, torpor, at, doses, slept, spot, until, told, attempt, ails: hurts, parts: did, claim: claims } = raw as Record<string, unknown>, { x, y, z } = (typeof spot === 'object' && spot !== null ? spot : {}) as Record<string, unknown>, tried = readAttempt(attempt), written = readParts(did), parts = written.length > 0 ? written : partsFrom(attempt), claim = readClaim(claims);
  if (typeof name !== 'string' || insectParts(name) === null || !isCount(generation) || !isPoints(torpor) || !isPoints(at)) return null;
  const ails = (Array.isArray(hurts) ? hurts : []).slice(0, AIL_IDS.length).flatMap((one): Ail[] => {
    const { of, strong, from, until: end, by } = (typeof one === 'object' && one !== null ? one : {}) as Record<string, unknown>;
    return (AIL_IDS as readonly unknown[]).includes(of) && isPoints(strong) && isPoints(from) && isPoints(end) ? [{ of: of as AilId, strong, from, until: end, ...(isPlayerId(by) ? { by } : {}) }] : [];
  });
  return {
    name, generation, torpor, at,
    doses: (Array.isArray(doses) ? doses : []).slice(0, 8).flatMap((one): Dose[] => {
      const { rate, until: end } = (typeof one === 'object' && one !== null ? one : {}) as Record<string, unknown>;
      return isPoints(rate) && isPoints(end) ? [{ rate, until: end }] : [];
    }),
    ...(isPoints(slept) ? { slept } : {}), ...(isCm(x) && isCm(y) && isCm(z) ? { spot: { x, y, z } } : {}), ...(isPoints(until) ? { until } : {}), ...(told === true ? { told } : {}), ...(tried === null ? {} : { attempt: tried }), ...(ails.length === 0 ? {} : { ails }), ...(parts.length === 0 ? {} : { parts }), ...(claim === null ? {} : { claim }),
  };
}
