/**
 * THE SCREEN, in points, and what the phone's own edges (the notch, the corners, the home bar) take of it.
 *
 * Pages with text keep inside those edges. The controls and what is on the screen while she walks about don't (Joshua, 2026-12-26: "you shouldn't block part of the
 * screen just because of the island"): of the glass itself only two things are missing, the hole the camera looks out of and the round corners (`missing`).
 */
import type { Room } from './room';

export interface Glass {
  readonly wide: number;
  readonly high: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** What isn't there: where the camera is, or null, and how round the corners are, points. */
export interface Missing {
  readonly hole: Room | null;
  readonly round: number;
}

let edges: HTMLElement | null = null;

/** Measured afresh: turning the phone or the browser's own bars change it. */
export function measureGlass(): Glass {
  if (edges === null || !edges.isConnected) {
    edges = document.createElement('div');
    edges.style.cssText = 'position:fixed;width:0;height:0;visibility:hidden;pointer-events:none;padding:var(--safe-t,0) var(--safe-r,0) var(--safe-b,0) var(--safe-l,0)';
    document.body.append(edges);
  }
  const style = getComputedStyle(edges);
  const of = (side: string): number => parseFloat(style.getPropertyValue(`padding-${side}`)) || 0;
  return { wide: window.innerWidth, high: window.innerHeight, left: of('left'), right: of('right'), top: of('top'), bottom: of('bottom') };
}

/** An island, by Joshua's own measure of his iPhone 15 Plus: so deep in from the edge, and so far up and down from the middle. It comes with an inset at least so wide. */
const ISLAND = Object.freeze({ from: 8, to: 48, half: 65, inset: 55 });
/** A notch reaches from the edge to so much less than the inset, and so far up and down; and an inset narrower than this is only a border. */
const NOTCH = Object.freeze({ less: 14, half: 106, inset: 20 });
/** The corners of a phone that has either, points. The roundest there are. */
const ROUND = 55;

/** `camera`: on which side it is when the phone says nothing of that itself. An iPhone takes as much off both sides. Pure. */
export function missingOf({ wide, high, left, right }: Glass, camera: 'left' | 'right'): Missing {
  const inset = Math.max(left, right);
  if (wide < high || inset < NOTCH.inset) return { hole: null, round: 0 };
  const side = left === right ? camera : left > right ? 'left' : 'right', { from, to, half } = inset >= ISLAND.inset ? ISLAND : { from: 0, to: inset - NOTCH.less, half: NOTCH.half }, top = high / 2 - half, bottom = high / 2 + half;
  return { hole: side === 'left' ? { left: from, right: to, top, bottom } : { left: wide - to, right: wide - from, top, bottom }, round: ROUND };
}

/** Which way a phone was turned: its upper end, where the camera is, is on the left when it was turned to the left. */
export function cameraSide(): 'left' | 'right' {
  const old = (window as { orientation?: unknown }).orientation, angle = typeof old === 'number' ? old : window.screen?.orientation?.angle ?? 90;
  return angle === -90 || angle === 270 ? 'right' : 'left';
}

export const measureMissing = (glass: Glass): Missing => missingOf(glass, cameraSide());
