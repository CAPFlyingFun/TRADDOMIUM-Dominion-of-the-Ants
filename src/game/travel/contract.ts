/**
 * TRAVELLING FAR: from one marked place to another that she knows of. What a phone asks, what the host answers, and what is
 * known of the places. How it is decided is `travel/travel.ts`, how it looks `travel/BeaconView.ts`.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';

/** A place to travel to and from. Its name never changes: `b:kealia.0` is the middle of a region, `.1` and up lie hidden round it. */
export interface Beacon {
  readonly name: string;
  readonly region: string;
  readonly at: WorldPoint;
  /** Everybody who knows of the region knows of it. The others have to be found. */
  readonly main: boolean;
}

/** Why she can't go, for the host to say and the phone to put into words. */
export type NoTravel = 'unknown' | 'notHere' | 'carrying' | 'moving' | 'soon' | 'fought' | 'dead' | 'full';

/** What a phone is told when it asked and nothing comes of it. */
export const NO_TRAVEL: Readonly<Record<NoTravel, string>> = Object.freeze({
  unknown: 'You don’t know the way there yet',
  notHere: 'Travel from a pheromone beacon, or from your own nest',
  carrying: 'Put down what you’re carrying first',
  moving: 'Stand still to travel',
  soon: 'You’ve only just arrived. Wait a little',
  fought: 'You’ve just been in a fight. Wait a little',
  dead: '',
  full: 'There’s no room there right now',
});
