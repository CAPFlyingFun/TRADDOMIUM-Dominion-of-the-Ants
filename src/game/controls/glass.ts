/**
 * THE SCREEN, in points, and what the phone's own edges (the notch, the corners, the home bar) take of it.
 *
 * Pages with text keep inside those edges. The controls and what is on the screen while she walks about don't (Joshua, 2026-12-26: "you shouldn't block part of the
 * screen just because of the island"): of the glass itself only two things are missing, the hole the camera looks out of and the round corners (`devices.ts`).
 */
import { screenHigh } from '../app/fullScreen';
import { findScreen, missingOf, screenOf, screenWords, type Missing, type Screen } from './devices';

export interface Glass {
  readonly wide: number;
  readonly high: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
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
  return { wide: window.innerWidth, high: screenHigh(), left: of('left'), right: of('right'), top: of('top'), bottom: of('bottom') };
}

/** Which way a phone was turned: its upper end, where the camera is, is on the left when it was turned to the left. */
export function cameraSide(): 'left' | 'right' {
  const old = (window as { orientation?: unknown }).orientation, angle = typeof old === 'number' ? old : window.screen?.orientation?.angle ?? 90;
  return angle === -90 || angle === 270 ? 'right' : 'left';
}

/** The screen this is, as far as it can be told, or null. */
export function thisScreen({ left, right }: Glass): Screen | null {
  const { screen } = window;
  return findScreen({ wide: screen?.width ?? 0, high: screen?.height ?? 0, ratio: window.devicePixelRatio || 1, ends: Math.max(left, right), fingers: navigator.maxTouchPoints > 0 });
}

/** How big it is and which screen that is, for the test reports. `picked`: as below. */
export const glassWords = (picked: string): string => `${window.innerWidth} × ${screenHigh()}, ${screenWords(screenOf(picked) ?? thisScreen(measureGlass()))}${picked === 'auto' ? '' : ' (picked)'}`;

/** `picked`: the one she says it is (`mine.ts`), or `auto`. */
export function measureMissing(glass: Glass, picked = 'auto'): Missing {
  const found = screenOf(picked) ?? thisScreen(glass), { left, right, high } = glass, tall = found?.high;
  // A browser held sideways has its bars over the page. How much that is it doesn't say, but how high the glass is it does.
  const own = Math.min(window.screen?.width ?? high, window.screen?.height ?? high), above = tall === own ? Math.max(0, own - high) : 0;
  // An iPhone takes as much off both of its ends, others only off the one with the camera.
  return missingOf(found, glass, left === right ? cameraSide() : left > right ? 'left' : 'right', Math.max(left, right), above);
}
