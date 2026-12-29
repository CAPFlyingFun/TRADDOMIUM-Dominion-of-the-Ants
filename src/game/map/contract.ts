/**
 * WHAT THE MAPS AGREE ON: how a piece of the world lies on a canvas, what is marked on it, and what she knows of it. The small
 * map, the big one and the map of a nest are all drawn by this, and discovery answers it.
 *
 * COORDINATES ARE THE GAME'S OWN and no others: `WorldPoint` in cm, `height` in cm over the sea. North is toward −wz, east
 * toward +wx. A bearing is in degrees, north 0, east 90, as on the compass.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { Painted } from '../controls/painted';

/** A piece of the world on a canvas, in CSS points; whoever owns the canvas has scaled it for the screen's own dots already. */
export interface MapView {
  /** What lies in the middle of it. */
  readonly at: WorldPoint;
  /** How many cm of the world one point is. */
  readonly scale: number;
  /** Which bearing is up, degrees: 0 for north up. */
  readonly up: number;
  readonly wide: number;
  readonly high: number;
}

/** Where a place lies on it, points from its upper left corner. */
export function onMap({ at, scale, up, wide, high }: MapView, wx: number, wz: number): { x: number; y: number } {
  const turn = (up * Math.PI) / 180, east = (wx - at.wx) / scale, south = (wz - at.wz) / scale;
  return { x: wide / 2 + east * Math.cos(turn) + south * Math.sin(turn), y: high / 2 - east * Math.sin(turn) + south * Math.cos(turn) };
}

/** And back. */
export function offMap({ at, scale, up, wide, high }: MapView, x: number, y: number): WorldPoint {
  const turn = (up * Math.PI) / 180, right = (x - wide / 2) * scale, down = (y - high / 2) * scale;
  return { wx: at.wx + right * Math.cos(turn) - down * Math.sin(turn), wz: at.wz + right * Math.sin(turn) + down * Math.cos(turn) } as WorldPoint;
}

/** `colony`: a nestmate, `ally`: somebody in her group. `event`: something that is on for everybody, which there isn't yet; it is always shown. */
export type MarkKind = 'home' | 'nest' | 'beacon' | 'quest' | 'resource' | 'colony' | 'ally' | 'waypoint' | 'landmark' | 'event';

/** Something marked on a map. Never an enemy she hasn't noticed: whoever hands these over has seen to that. */
export interface MapMark {
  readonly id: string;
  readonly kind: MarkKind;
  readonly at: WorldPoint;
  /** cm over the sea. In a nest it says on which floor it is. */
  readonly height: number;
  readonly name: string;
  /** CSS colour. A quest's is the one of its trail and its badge (`TINTS`). */
  readonly tint: string;
  readonly picture: Painted | null;
  /** The nest it is in, by name, or null: outside. */
  readonly within: string | null;
  /** A waypoint's: the mark it was set on, by id. It stands in the place of that one. `lost`: that one was seen here last. */
  readonly on?: string | null;
  readonly lost?: true;
  /** A quest's: the very thing or animal it is on, by name. */
  readonly of?: string;
}

/** What she knows of one nest. Pieces are named by what they are in its plan (`nest/plan.ts`). */
export interface NestKnown {
  /** The rooms she has been in, by their place in `plan.rooms`. */
  readonly rooms: ReadonlySet<number>;
  /** `<tunnel>:<piece>`: the places in `plan.tunnels` and in its `points`, the piece being the one from that point to the next. */
  readonly tunnels: ReadonlySet<string>;
  /** The mouths she knows, by their place in `plan.mouths`. */
  readonly mouths: ReadonlySet<number>;
}

/** What she has discovered, on three scales that have nothing to do with each other. */
export interface Known {
  /** Goes up whenever there is something new, one number for each scale: a map is drawn anew when its own has changed. */
  readonly versions: { readonly island: number; readonly ground: number; readonly nests: number };
  /** The regions she has been in, by id. */
  region(id: string): boolean;
  /** Has she been near enough to have this on the map of the island? Kilometres. */
  island(at: WorldPoint): boolean;
  /** Has she been near enough to have this on the map round her? Centimetres. */
  ground(at: WorldPoint): boolean;
  /** cm: how big the squares are that `island` and `ground` answer for. A mask with one dot for each is as fine as it gets. */
  readonly cells: { readonly island: number; readonly ground: number };
  nest(name: string): NestKnown;
}
