/**
 * WHERE A MAP LOOKS: moving it under a thumb, coming nearer and going farther, and whether there is anything new to draw.
 * From TRADDOMIUM v0 (`mapView.ts`, `Minimap.ts`), where it was tried out on Joshua's phone, and brought to this game's own
 * coordinates (`contract.ts`): from the whole island down to a few strides it is one view and one sum.
 *
 * Pure.
 */
import { compassWord, ISLAND_SPAN, world, type WorldPoint } from '../../engine/world/coords';
import { MAPS } from '../settings';
import { offMap, type MapView } from './contract';

/** A thumb that moves less than this, points, meant to tap. Not each way by itself: 11 along both is 15 of travel. */
export const DRAG_SLOP = 12;
export const isDrag = (dx: number, dy: number): boolean => Math.hypot(dx, dy) >= DRAG_SLOP;

const EDGE = ISLAND_SPAN / 2;
const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));

/** No more than the island's own square is shown, or a thumb could lose it. Where that is smaller than the picture it stands in the middle. */
function held(at: WorldPoint, scale: number, wide: number, high: number): WorldPoint {
  const x = Math.max(0, EDGE - (wide * scale) / 2), z = Math.max(0, EDGE - (high * scale) / 2);
  return world(clamp(at.wx, -x, x), clamp(at.wz, -z, z));
}

/** cm to a point where all of the island is in the picture: it is fitted to the shorter side. Before the page is laid out that is nothing, and counts as one point. */
export const widest = (wide: number, high: number): number => ISLAND_SPAN / Math.max(1, Math.min(wide, high));

const inReach = (scale: number, wide: number, high: number): number => clamp(scale, MAPS.closest, widest(wide, high));

export const lookAt = (at: WorldPoint, scale: number, wide: number, high: number, up = 0): MapView => centred({ at, scale: inReach(scale, wide, high), up, wide, high }, at);

/** The same place in a window of another size. */
export const resized = (view: MapView, wide: number, high: number): MapView => lookAt(view.at, view.scale, wide, high, view.up);

export const centred = (view: MapView, at: WorldPoint): MapView => ({ ...view, at: held(at, view.scale, view.wide, view.high) });

/** The finger went so far, points, and the map with it like a sheet of paper: to the right shows what is farther west. */
export const panned = (view: MapView, dx: number, dy: number): MapView => centred(view, offMap(view, view.wide / 2 - dx, view.high / 2 - dy));

/** So many times as much of the world in the picture. The place under a point, the middle unless something else is said, stays under it. */
export function zoomed(view: MapView, by: number, x = view.wide / 2, y = view.high / 2): MapView {
  const under = offMap(view, x, y), next = { ...view, scale: inReach(view.scale * by, view.wide, view.high) }, now = offMap(next, x, y);
  return centred(next, world(view.at.wx + under.wx - now.wx, view.at.wz + under.wz - now.wz));
}

/**
 * How big a share of her strides her small one on a map takes, at so many cm to a point (Joshua, 2026-12-28). Feet that never slip there would hardly move at all, for she is
 * drawn a hundred times as big as she is; at her own pace she runs on ice. So it is something between: half as fast where the ground goes by a quarter as fast.
 */
export const legsAt = (scale: number): number => clamp(MAPS.her.legs.share * Math.sqrt(MAPS.small.ground / scale), MAPS.her.legs.least, MAPS.her.legs.most);

// ---- In words ---------------------------------------------------------------------

/** `NE 041°`. Rounded first and then taken round, or 359.7 would be said to be 360. */
export function bearingWords(bearing: number): string {
  if (!Number.isFinite(bearing)) return '';
  const whole = ((Math.round(bearing) % 360) + 360) % 360;
  return `${compassWord(whole)} ${String(whole).padStart(3, '0')}°`;
}

/** The longest round length that takes no more than `most` points: how many points it is, and what to write on it. */
export function scaleBar(scale: number, most: number): { readonly points: number; readonly words: string } {
  const room = Math.max(1, scale * most), ten = 10 ** Math.floor(Math.log10(room)), long = [5, 2, 1].map((n) => n * ten).find((cm) => cm <= room * (1 + 1e-9)) ?? ten;
  return { points: long / scale, words: long < 100 ? `${long} cm` : long < 100_000 ? `${long / 100} m` : `${long / 100_000} km` };
}

// ---- Is there anything to draw? -------------------------------------------------------

/** All that a picture of the small map was made of. */
export interface Frame {
  readonly at: WorldPoint;
  /** Which way she goes, which way the camera looks, and which way is up, degrees. */
  readonly bearing: number;
  readonly looks: number;
  readonly up: number;
  readonly scale: number;
  /** One number for everything else, which is another whenever something of it is. */
  readonly rest: number;
}

/** Half a dot, and a degree: less than that puts everything where it already is. */
const MOVES = 0.5, TURNS = 1;

const turned = (a: number, b: number): number => Math.abs(((((b - a) % 360) + 540) % 360) - 180);

/**
 * It is asked in every frame, and in nearly every one the answer is no: that is what makes a map next to nothing. Better once
 * too often than an ant who stands where she no longer is. But one who is nowhere, or faces nowhere, isn't drawn: the last
 * good picture stays. `dot`: cm to a dot of the canvas.
 */
export function worthDrawing(shown: Frame | null, next: Frame, dot: number): boolean {
  if (![next.at.wx, next.at.wz, next.bearing, next.looks, next.up].every(Number.isFinite)) return false;
  if (shown === null || shown.rest !== next.rest || shown.scale !== next.scale) return true;
  const slack = Number.isFinite(dot) ? Math.abs(dot) * MOVES : 0;
  if (Math.abs(next.at.wx - shown.at.wx) > slack || Math.abs(next.at.wz - shown.at.wz) > slack) return true;
  return turned(shown.bearing, next.bearing) >= TURNS || turned(shown.looks, next.looks) >= TURNS || turned(shown.up, next.up) >= TURNS;
}
