/**
 * HOW FAR ONE IS FROM FALLING ASLEEP, or from waking up, and what somebody has done for it since: what the host writes down of it (`Drowsing`) and what follows from that for any moment (`atMs`). Nothing has to be sent while it only fades: every
 * phone works out the same from the same few numbers and the world's own time, and so does the host when a world is opened again.
 *
 *   awake     torpor comes on with every dose, and fades while none is coming on
 *   asleep    from the moment it has taken all it can. From then on it only fades, more slowly, unless somebody gives it more
 *   awake     again, as soon as nothing is left. Whatever anybody had begun with it is over
 *
 * Pure. The server runs this file.
 */
import { insectParts } from '../life/names';
import type { Vec3 } from '../vec';
import { TORPOR, type Takes } from './numbers';

/** What is still coming on: torpor a second until then, ms of the world. */
export interface Dose {
  readonly rate: number;
  readonly until: number;
}

/** What lies before it: meat of which animal, a drop out of somebody's crop or what rots (`OF_CROP`, `OF_LITTER` in `numbers.ts`), and so many portions. */
export interface Portion {
  readonly of: string;
  readonly many: number;
}

/** What has been done to win it over since it fell asleep. */
export interface Attempt {
  /** Whose it will be: a player's own id that never changes. A phone is told `mine` and nothing else, and what lies there only of its own. */
  readonly by?: string;
  readonly mine?: true;
  /** To a phone in a room: it will be somebody else's, and this player can help to feed it. */
  readonly helps?: true;
  /** In a room several may feed it: who has laid how many portions before it so far, by their own ids. No phone is told. */
  readonly fed?: readonly (readonly [string, number])[];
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
}

/** As it is by then. `woke`: it slept, and since that moment, ms, it doesn't any more. Null: nothing is left of it, and it is awake. */
export function atMs(d: Drowsing, { most, awake, asleep }: Takes, worldMs: number): { readonly now: Drowsing | null; readonly woke: number | null } {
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
      return slept === undefined ? { now: d.told === true ? { ...d, torpor: 0, at: ms, doses: [] } : null, woke: null } : { now: null, woke: over };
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
    // Only so many come on at once: another takes the place of the one that is nearly through.
    while (doses.length >= TORPOR.stacks) doses.splice(doses.reduce((least, { until }, i) => (until < doses[least].until ? i : least), 0), 1);
    doses.push({ rate: slowly / seconds, until: Math.round(worldMs + seconds * 1000) });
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
function readFed(raw: unknown): Pick<Attempt, 'fed'> {
  const all = (Array.isArray(raw) ? raw : []).slice(0, 64).flatMap((one): (readonly [string, number])[] => (Array.isArray(one) && isPlayerId(one[0]) && isCount(one[1]) ? [[one[0], one[1]]] : []));
  return all.length === 0 ? {} : { fed: all };
}

function readAttempt(raw: unknown): Attempt | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { by, mine, helps, fed, trust, well, ate, bag, next, calmed } = raw as Record<string, unknown>;
  if (!isPoints(trust) || !isPoints(well) || !isCount(ate) || !isPoints(next)) return null;
  return {
    ...(isPlayerId(by) ? { by } : {}), ...(readFed(fed)), ...(mine === true ? { mine } : {}), ...(helps === true ? { helps } : {}), trust, well: Math.min(1, well), ate, next, ...(isPoints(calmed) ? { calmed } : {}),
    bag: (Array.isArray(bag) ? bag : []).slice(0, 30).flatMap((one): Portion[] => {
      const { of, many } = (typeof one === 'object' && one !== null ? one : {}) as Record<string, unknown>;
      return typeof of === 'string' && /^[a-z-]{1,32}$/.test(of) && isCount(many) && many > 0 && many <= TORPOR.food.most ? [{ of, many }] : [];
    }),
  };
}

export function readDrowsing(raw: unknown): Drowsing | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { name, generation, torpor, at, doses, slept, spot, until, told, attempt } = raw as Record<string, unknown>, { x, y, z } = (typeof spot === 'object' && spot !== null ? spot : {}) as Record<string, unknown>, tried = readAttempt(attempt);
  if (typeof name !== 'string' || insectParts(name) === null || !isCount(generation) || !isPoints(torpor) || !isPoints(at)) return null;
  return {
    name, generation, torpor, at,
    doses: (Array.isArray(doses) ? doses : []).slice(0, 8).flatMap((one): Dose[] => {
      const { rate, until: end } = (typeof one === 'object' && one !== null ? one : {}) as Record<string, unknown>;
      return isPoints(rate) && isPoints(end) ? [{ rate, until: end }] : [];
    }),
    ...(isPoints(slept) ? { slept } : {}), ...(isCm(x) && isCm(y) && isCm(z) ? { spot: { x, y, z } } : {}), ...(isPoints(until) ? { until } : {}), ...(told === true ? { told } : {}), ...(tried === null ? {} : { attempt: tried }),
  };
}
