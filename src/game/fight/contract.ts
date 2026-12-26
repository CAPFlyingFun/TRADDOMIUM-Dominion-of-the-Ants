/**
 * WHAT NESTMATES ARE TOLD WHO COME TO HELP. The fight knows the animal and its tunnel; whoever walks the nestmates
 * (`colony/`) knows them. `who` is one of them, by name.
 */
import type { AntBody } from '../ants/body';
import type { Vec3 } from '../vec';

export interface Hunt {
  /** The animal, by name. */
  readonly prey: string;
  /** No more than so many find a place on it. */
  readonly most: number;
  /** She holds on to it, and bites, and goes where it goes. False: she isn't there yet, or there is no place for her. */
  cling(body: AntBody, who: string, length: number, dt: number): boolean;
  /** Where she has to go next to get at it, over the ground and down its tunnel. Null: there is no getting at it. */
  toward(body: AntBody, who: string): Vec3 | null;
  /** She has let go, or was called away. */
  leave(who: string): void;
}
