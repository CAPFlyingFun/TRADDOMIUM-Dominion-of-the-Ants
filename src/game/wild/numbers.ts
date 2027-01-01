/**
 * WHAT SOMEBODY HAS, and what there is to learn from it. Each in one line:
 *
 *   a stat    = what its species has at level 1 × its size, where the row says so × (1 + each × the points in it)
 *   torpor    = what its species takes at level 1 × (1 + 0.06 × (level − 1)), as in ARK. On a scale of its own (`src/game/knock/`)
 *   the XP    = what its species teaches at level 1 × its size, three times at the most × (1 + 0.01 × (level − 1))
 *
 * EACH ONCE. The points are the level already, so no stat knows the level itself.
 *
 * WHAT BRINGING ONE DOWN TEACHES goes up just as fast as it can take more, one percent a level. So a bite is worth the same at any level: whoever goes for a strong one learns more for more work, and nobody gets on
 * faster by going round looking for strong ones, or for weak ones. Each is paid for once, by its name and its generation, and the next one in that seat takes its time (`Wilds.ts`). Who gets how much of it is `merit/`.
 *
 * Pure. The server runs this file.
 */
import creatures from '../data/creatures.json';
import { BIGGEST } from '../harvest/carcass';
import { grownBy, type StatId } from '../life/points';
import type { Being, BeingStats } from './contract';
import { CREATURES, eligible } from './species';

const { perLevel } = creatures;

/** What it has of each stat the game can use for it. `among`: of those (whoever is won over has all of its species' own, `tame/bonus.ts`). */
export function statsOf({ species, level, size, wild }: Pick<Being, 'species' | 'level' | 'size' | 'wild'>, among: readonly StatId[] = eligible(species)): BeingStats {
  const { stats, torpor: { capacity } } = CREATURES[species], out: Partial<Record<StatId, number>> = {};
  for (const id of among) {
    const row = stats[id];
    if (row !== undefined) out[id] = row.base * (row.bySize === true ? size : 1) * grownBy(wild[id] ?? 0, { kind: 'line', each: row.each });
  }
  return { ...out, torpor: capacity === null ? null : capacity * (1 + perLevel.torpor * (level - 1)) };
}

/** What there is to learn from bringing it down, all of it. */
export const xpOf = ({ species, level, size }: Pick<Being, 'species' | 'level' | 'size'>): number => (CREATURES[species].xp ?? 0) * Math.min(BIGGEST, size) * (1 + perLevel.xp * (level - 1));

/** What it is called on the screen: `Earthworm · level 12`. */
export const calledOf = ({ species, level }: Pick<Being, 'species' | 'level'>): string => `${CREATURES[species].name} · level ${level}`;
