/**
 * WHAT NESTMATES ARE TOLD WHO COME TO HELP. The fight knows the animal and its tunnel; whoever walks the nestmates
 * (`colony/`) knows them. `who` is one of them, by name.
 */
import type { AntBody } from '../ants/body';
import type { Vec3 } from '../vec';

/**
 * Why anybody would go for it. `called`: she has called for help. `hers`: she bites it herself. `ordered`: she has told somebody to. `prowls`: one of hers looks for trouble.
 * What weighs most counts, in that order; who goes for what is said in `orders/rules.ts`.
 */
export type Cause = 'called' | 'hers' | 'ordered' | 'prowls';

/** There as long as there is something to bite: what she fights, or the animal somebody has called about, whether anybody has bitten it yet or not. */
export interface Hunt {
  /** The animal, by name. */
  readonly prey: string;
  readonly why: Cause;
  /** No more than so many find a place on it. */
  readonly most: number;
  /**
   * She holds on to it, and bites, and goes where it goes. False: she isn't there yet, or there is no place for her. Then she walks, or falls:
   * one who was thrown off has `body.mode` 'air' and a velocity, and whoever walks her lets her come down.
   */
  cling(body: AntBody, who: string, length: number, dt: number): boolean;
  /** Where she has to go next to get at it, over the ground and down its tunnel. Null: there is no getting at it. */
  toward(body: AntBody, who: string): Vec3 | null;
  /** She has let go, or was called away. */
  leave(who: string): void;
}
