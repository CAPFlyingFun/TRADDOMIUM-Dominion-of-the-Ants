/**
 * TAMED TOGETHER, AND NOBODY'S YET (Joshua, 2026-12-31: "the creature becomes Tamed, Unclaimed, rather than automatically belonging to whoever knocked it out"). Only in a room: alone in a world it is hers at once.
 *
 *   PARTS      what each player has done for it, herself or by those who go with her: the venom, the food, keeping it asleep, keeping others off it. Everybody who has done enough gets something for that, and is remembered as one of the team that tamed it. That alone gives nobody
 *              the animal, nor anything to say about it
 *   THE OFFER  whoever fed it first is asked first, and nobody else can have it for as long as she has to think (`claimFirst`). Passes she, or is she gone or far away, the next who helped is asked: those who fed it by when they began, then the others by how much they did
 *   FOR ALL    is it as soon as somebody has let that time go by, or nobody is left to ask: whoever is near it can claim it, and the first who does has it
 *   THE TIME   is up after `claimTime`. Then it is as wild as before, with the same level and the same points, for nothing about it was changed
 *
 * It is written beside what is known of those that are drowsy (`state.ts`), so it is saved and told like them. Pure. The server runs this file.
 */
import { DEEDS, isSomebody, OWNING, type Deed } from '../own/contract';

/** What one player has done towards it. */
export interface Part extends Readonly<Partial<Record<Deed, number>>> {
  /** Her own id, which never changes. No phone is told. */
  readonly who: string;
  /** When she fed it first, ms of the world. Left out: she hasn't. */
  readonly since?: number;
}

export interface Claim {
  /** How well the taming went, 0..1: what it gets on top goes by that, and is dealt out when somebody claims it. */
  readonly well: number;
  /** When the world is so old, ms, it goes back to the wild. */
  readonly until: number;
  /** Who is asked just now, by her own id, and until when. Left out: it is for everybody who is near. */
  readonly to?: string;
  readonly till?: number;
  /** Those who have been asked. */
  readonly asked?: readonly string[];
  /** To a phone: it is this player who is asked. Or who that is, by the id everybody may know. */
  readonly mine?: true;
  readonly whose?: string;
}

const { helps: HELPS } = OWNING, MOST_PARTS = 64;

/** She has done so much more of that. */
export function withPart(parts: readonly Part[] = [], who: string, what: Deed, much: number, worldMs: number): readonly Part[] {
  if (!(much > 0)) return parts;
  const was = parts.find((p) => p.who === who), since = was?.since ?? (what === 'food' ? Math.round(worldMs) : undefined);
  if (was === undefined && parts.length >= MOST_PARTS) return parts;
  const now: Part = { ...(was ?? { who }), [what]: Math.round(((was?.[what] ?? 0) + much) * 100) / 100, ...(since === undefined ? {} : { since }) };
  return was === undefined ? [...parts, now] : parts.map((p) => (p === was ? now : p));
}

/** How much of the whole each has done, 0..1. Whatever nobody did, such as keeping others off, counts for nobody. */
export function sharesOf(parts: readonly Part[]): ReadonlyMap<string, number> {
  const sums = DEEDS.map((what) => [what, parts.reduce((sum, p) => sum + (p[what] ?? 0), 0)] as const).filter(([, sum]) => sum > 0), all = sums.reduce((n, [what]) => n + HELPS[what], 0);
  return new Map(parts.map((p) => [p.who, sums.reduce((n, [what, sum]) => n + (HELPS[what] * (p[what] ?? 0)) / sum, 0) / Math.max(1e-9, all)]));
}

/** Those who have done enough for it to count. */
export const teamOf = (parts: readonly Part[]): readonly string[] => [...sharesOf(parts)].filter(([, share]) => share >= HELPS.least - 1e-9).map(([who]) => who);

/** In which order they are asked. */
export function orderOf(parts: readonly Part[]): readonly string[] {
  const shares = sharesOf(parts), by = (p: Part): number => shares.get(p.who) ?? 0;
  return [...parts].sort((a, b) => (a.since ?? Infinity) - (b.since ?? Infinity) || by(b) - by(a)).map(({ who }) => who);
}
/** Whoever fed it first, or null: nobody has. */
export const firstOf = (parts: readonly Part[] = []): string | null => parts.reduce<Part | null>((best, p) => (p.since !== undefined && p.since < (best?.since ?? Infinity) ? p : best), null)?.who ?? null;

/** The next who is asked is the first of these who can be. `ms`: for so long. Nobody can, or there is no time for that: it is for all. */
export function offeredOn({ to, till: _, ...claim }: Claim, parts: readonly Part[], can: (who: string) => boolean, ms: number, worldMs: number): Claim {
  const asked = [...(claim.asked ?? []), ...(to === undefined ? [] : [to])], next = ms > 0 ? orderOf(parts).find((who) => !asked.includes(who) && can(who)) : undefined;
  return { ...claim, ...(asked.length === 0 ? {} : { asked }), ...(next === undefined ? {} : { to: next, till: Math.min(claim.until, Math.round(worldMs + ms)) }) };
}
/** She has let her time go by: from now on whoever is near can have it. */
export const forAll = ({ to, till: _, ...claim }: Claim): Claim => (to === undefined ? claim : { ...claim, asked: [...(claim.asked ?? []), to] });

/** Nobody was here for so long, ms: that doesn't count. */
export const waited = ({ until, till, ...claim }: Claim, ms: number): Claim => ({ ...claim, until: Math.round(until + ms), ...(till === undefined ? {} : { till: Math.round(till + ms) }) });

/** As one player is told of it. */
export function claimFor({ to, asked: _, ...claim }: Claim, player: string, idOf?: (player: string) => string | undefined): Claim {
  const whose = to === undefined ? undefined : idOf?.(to);
  return { ...claim, ...(to === player ? { mine: true as const } : {}), ...(whose === undefined ? {} : { whose }) };
}

// ---- Out of a save or off the wire -----------------------------------------------------------------

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isPlayer = (v: unknown): v is string => typeof v === 'string' && /^p-[a-z0-9]{4,20}$/.test(v);

export function readParts(raw: unknown): readonly Part[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).slice(0, MOST_PARTS).flatMap((one): Part[] => {
    const row = (typeof one === 'object' && one !== null ? one : {}) as Record<string, unknown>, { who, since } = row;
    if (!isPlayer(who) || seen.has(who)) return [];
    seen.add(who);
    return [{ who, ...Object.fromEntries(DEEDS.flatMap((what) => (isNumber(row[what]) ? [[what, row[what]]] : []))), ...(isNumber(since) ? { since } : {}) }];
  });
}

export function readClaim(raw: unknown): Claim | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { well, until, to, till, asked, mine, whose } = raw as Record<string, unknown>;
  if (!isNumber(well) || !isNumber(until)) return null;
  const names = (Array.isArray(asked) ? asked : []).filter(isPlayer).slice(0, MOST_PARTS);
  return { well: Math.min(1, well), until, ...(isPlayer(to) ? { to } : {}), ...(isNumber(till) ? { till } : {}), ...(names.length === 0 ? {} : { asked: names }), ...(mine === true ? { mine } : {}), ...(isSomebody(whose) ? { whose } : {}) };
}
