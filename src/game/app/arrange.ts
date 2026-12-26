/**
 * A LONG LIST OF CHARACTERS PUT IN ORDER: by when they were played, by name, by level or by what they are, only some kinds, and
 * favourites first. The colony page shows them as they were played last; the rest is ready for its buttons. Pure.
 */
import { ANT_KIND_IDS, type AntKindId } from '../ants/kinds';
import type { Character } from './roster';

export type SortBy = 'played' | 'name' | 'level' | 'kind';

export interface Arrangement {
  readonly by: SortBy;
  /** Only these. Left out: all. */
  readonly kinds?: readonly AntKindId[];
  readonly favouritesOnly?: boolean;
  readonly favouritesFirst?: boolean;
}

type Order = (a: Character, b: Character) => number;
const byName: Order = (a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true });
/** Whoever has just been made hasn't been played: she comes first. */
const byPlayed: Order = (a, b) => (b.seenAt === 0 ? Infinity : b.seenAt) - (a.seenAt === 0 ? Infinity : a.seenAt) || 0;
const ORDERS: Readonly<Record<SortBy, Order>> = {
  played: byPlayed, name: byName,
  level: (a, b) => (b.life?.level ?? 0) - (a.life?.level ?? 0) || byName(a, b),
  kind: (a, b) => ANT_KIND_IDS.indexOf(a.kind) - ANT_KIND_IDS.indexOf(b.kind) || byName(a, b),
};

/** Two that are the same by it stay as they were. */
export function arrange(all: readonly Character[], { by, kinds, favouritesOnly = false, favouritesFirst = false }: Arrangement): readonly Character[] {
  const some = all.filter((c) => (kinds === undefined || kinds.includes(c.kind)) && (!favouritesOnly || c.favourite));
  return some.sort((a, b) => (favouritesFirst ? Number(b.favourite) - Number(a.favourite) : 0) || ORDERS[by](a, b));
}
