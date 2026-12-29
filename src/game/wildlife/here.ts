/**
 * WHO LIVES WHERE SHE STANDS, in numbers, for the small table on the DEV page (`controls/LivesHere.ts`): so that what the workbook says can be held against what one meets. It asks those the game asks, and works out nothing of its own.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { HabitatKind } from '../../engine/world/habitat';
import { cellAt } from '../../engine/world/objects/cells';
import { CREATURE_KEYS, CREATURES } from '../wild/species';
import type { Budget } from './budget';
import { LIVE, type Kind } from './kinds';
import type { RegionShare } from './shares';
import type { Wildlife } from './Wildlife';

export interface HereRow {
  readonly kind: Kind;
  /** As the screen calls it. */
  readonly name: string;
  /** How many live on a hectare of this square of land, and about how many of those within `WITHIN` of her. */
  readonly perHectare: number;
  readonly near: number;
  /** How many are awake round her just now. */
  readonly awake: number;
}

export interface Here {
  readonly shares: readonly RegionShare[];
  /** What the land of this square is, what there is most of first. */
  readonly lands: readonly HabitatKind[];
  /** Every kind that is switched on, whether it lives here or not. */
  readonly rows: readonly HereRow[];
  /** All that are awake, and how many there may be at the most. */
  readonly awake: number;
  readonly most: number;
}

/** m */
export const WITHIN = 5;
const SHARE = (Math.PI * WITHIN * WITHIN) / 10_000;
/** In the order the game has them everywhere else. */
const ROWS = CREATURE_KEYS.flatMap((game) => LIVE.filter((k) => k.game === game).map((kind) => ({ kind, name: CREATURES[game].name })));

export function whoLivesHere(at: WorldPoint, wildlife: Pick<Wildlife, 'square'>, budget: Pick<Budget, 'awake' | 'all' | 'most'>): Here {
  const { shares, lands, perHectare } = wildlife.square(cellAt(at)), of = (land: HabitatKind): number => lands.filter((l) => l === land).length;
  return {
    shares, lands: [...new Set(lands)].sort((a, b) => of(b) - of(a)), awake: budget.all, most: budget.most,
    rows: ROWS.map(({ kind, name }) => {
      const dense = perHectare.get(kind) ?? 0;
      return { kind, name, perHectare: dense, near: dense * SHARE, awake: budget.awake(kind) };
    }),
  };
}
