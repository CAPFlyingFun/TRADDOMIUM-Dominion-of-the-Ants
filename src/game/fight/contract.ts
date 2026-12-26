/**
 * WHAT NESTMATES ARE TOLD WHO COME TO HELP. The fight knows the animal and its tunnel; whoever walks the nestmates
 * (`colony/`) knows them. `who` is one of them, by name.
 */
import type { AntBody } from '../ants/body';
import type { WorldPoint } from '../../engine/world/coords';
import type { Vec3 } from '../vec';

export interface Hunt {
  /** The animal, by name. */
  readonly prey: string;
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

/** An animal near her that a call for help would be about, whether anybody has bitten it yet or not. */
export interface Threat {
  /** Its name, as in `Hunt.prey`, and what it is called on the screen. */
  readonly name: string;
  readonly title: string;
  /** Where the nearest of it is, and how far from her, cm. */
  readonly at: WorldPoint;
  readonly height: number;
  readonly away: number;
}
