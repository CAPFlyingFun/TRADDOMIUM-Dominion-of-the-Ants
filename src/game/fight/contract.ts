/**
 * WHAT NESTMATES ARE TOLD WHO COME TO HELP. The fight knows the animal and its tunnel; whoever walks the nestmates
 * (`colony/`) knows them. `who` is one of them, by name.
 */
import type { AntBody } from '../ants/body';
import type { Vec3 } from '../vec';
import type { Mood } from './prey';
import type { Quarry } from './quarry';

/**
 * Why anybody would go for it. `called`: she has called for help. `attacked`: it goes for her. `hers`: she bites it herself. `ordered`: she has told somebody to. `prowls`: one of hers looks for trouble. `struck`: it has struck one of the nest.
 * What weighs most counts, in that order; who goes for what is said in `orders/rules.ts`.
 */
export type Cause = 'called' | 'attacked' | 'hers' | 'ordered' | 'prowls' | 'struck';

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

/** What the fight has to know of an animal that is bitten, whatever sort it is: a worm (`prey.ts`), or one that fights back (`hunters/`). */
export interface Wounded {
  /** How many times the one in the species table. */
  readonly size: number;
  /** Points: how much it can take, and how much of that is left. */
  readonly most: number;
  readonly health: number;
  /** `fights`: it is on its feet and sees to itself. */
  readonly mood: Mood | 'fights';
  /** Seconds it has been at that, and since anything hurt it. */
  readonly since: number;
  readonly unhurt: number;
  /** 0..1: how wildly it throws itself about. Whoever stands on it is thrown, and whoever hangs on it holds on harder. */
  readonly wild: number;
  /** `who`: whose bite that is. `place`: where on it, by number (`quarry.ts`). */
  bite(points: number, place: number, who: string): void;
  /** That can't have been: the host says so. */
  unbite(points: number, place: number): void;
}

/**
 * THE ANIMALS THAT FIGHT BACK, as the fight knows them. What one of them does and where it goes is its own affair (`hunters/`), whether anybody bites it or not. Here it can be bitten, held on to and brought down like any other.
 * Each goes by its name, among the insects as well.
 */
export interface Fighters {
  /** All the places on all of them. */
  readonly quarry: Quarry;
  /** This one, or null: it isn't here, or it is no more. */
  prey(name: string): Wounded | null;
  /** Where the middle of it is just now, or null. Left out: nobody knows. */
  middleOf?(name: string): Vec3 | null;
  /** How it has come to lie, for its `CarcassState`. */
  lineOf(name: string): readonly Vec3[] | null;
  /** It isn't among the living any more: what is left of it lies there (`harvest/`). */
  leave(name: string): void;
}
