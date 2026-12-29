/**
 * EVERY WILD ANIMAL IS SOMEBODY (`wild/`; approved by Joshua and ChatGPT, 2026-12-28): it has a level, points dealt to it by chance, a size and an age of its own, and it keeps them. Whoever
 * walks away and comes back finds the same one, and another phone sees the very same.
 *
 * A NAME SAYS WHICH SEAT, A GENERATION SAYS WHO SITS IN IT (`docs/SYSTEMS.md`, "One of its kind"). `i:earthworm:1594.-572.80` is a place in the world where a worm lives. The first one there ever was is
 * generation 0, and every real respawn is one more. Who that is (`Being`) is worked out from the world's seed, the name and the generation (`being.ts`), never by the clock, by who came first or with
 * `Math.random()`. So nothing has to be sent, and nothing is written down of anybody whom nobody has touched. What the world's settings say goes in as well: with another highest level
 * everybody keeps the same rank among all of its kind, and only what level that rank is changes.
 *
 * FOUR THINGS, AND NONE OF THEM FOLLOWS FROM ANOTHER:
 *
 *   level    how strong it has become, 1 to 150. How they are spread is the world's to say, and by a nest nobody is strong (`levels.ts`)
 *   size     how long it is, against the mean of its species: the engine's own draw, the same that is seen
 *   growth   how grown it is, 0 just hatched to 1 adult, as in `Life`. All there are so far are adults
 *   weight   what it weighs in a fight, a number of its species and nobody's own (`data/creatures.json`). Nothing goes by it yet
 *
 * A LEVEL GIVES ONE POINT, for each above the first, AND NOTHING ELSE. A point goes to one of the stats its species has, by lot, one point at a time (`Being.wild`, the pool `wild` in `life/points.ts`), and is worth
 * what that species' row says. There is no bonus of so many percent a level beside it: that was the plan before (1 % of health and bite), and the points have taken its place. On the whole they come to just that
 * much; `balance/studies/wild-deal.ts` shows it and a test holds to it. A stat the game can do nothing with for a species is no stat of its (`ready: false`), and speed is none for anybody.
 * Only two things go by the level itself: how much torpor it takes, on a scale of its own (step 9, nothing uses it yet), and what bringing it down teaches (`numbers.ts`).
 *
 * WHAT HAS HAPPENED TO SOMEBODY is the host's to know (`Wilds.ts`), and it is written down for them alone (`Seat`): hurt, gone for a while, dead until then and then, or no longer the first in that seat.
 *
 *   who works it out      any phone and the host, by the same functions: `beingOf`, `statsOf`, `calledOf`, `xpOf`
 *   who decides           the host: what has been bitten off it, that it is dead, when somebody new comes, what it teaches. A phone says which one it means, and never how strong that is
 *
 * A NEW SPECIES is a row in `data/creatures.json`. The jumping spider and the stag beetle stand there already (`ready: false`): `beingOf` and `statsOf` know them, and nothing in the game makes one yet.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { StageId } from '../life/growth';
import type { Points, StatId } from '../life/points';
import type { WorldSettings } from '../settings';
import type { CreatureKey } from './species';

/** One wild animal, as it was born into the world. What has happened to it since is in its `Seat`. */
export interface Being {
  /** Its seat (`life/names.ts`), and which of those who ever sat there it is. */
  readonly name: string;
  readonly generation: number;
  readonly species: CreatureKey;
  /** What it is among its own, where a species has castes. None of these has. */
  readonly caste: string | null;
  readonly level: number;
  /** The points it was dealt, one for each level above 1. Kept apart from any it will ever get another way. */
  readonly wild: Points;
  /** How many times as long as the mean of its species. */
  readonly size: number;
  readonly growth: number;
  readonly stage: StageId;
  /** Where it is from: the middle of the 16 m square its seat is in. It may have gone out of it. What grows there made it live there. */
  readonly from: WorldPoint;
}

/** What it has: only of the stats the game can use for its species. `torpor`: how much of that it takes until it sleeps, or null: nobody has said. */
export type BeingStats = Readonly<Partial<Record<StatId, number>>> & { readonly torpor: number | null };

/** What of the world's settings says who somebody is. */
export type LevelSettings = Pick<WorldSettings, 'wildLowest' | 'wildHighest' | 'wildHome' | 'wildSpread'>;

/** What has happened to whoever sits there. One that isn't written down is the first, whole and about. */
export interface Seat {
  readonly name: string;
  readonly generation: number;
  /** What it had left of its health, 0..1, and how old the world was then, ms. It mends from then on (`Wilds.leftOf`). Left out: it is whole. */
  readonly left?: number;
  readonly at?: number;
  /** Nobody is there before the world is so old, ms: it has gone under for a while, or (`dead`) somebody new has yet to come. */
  readonly until?: number;
  readonly dead?: true;
}
