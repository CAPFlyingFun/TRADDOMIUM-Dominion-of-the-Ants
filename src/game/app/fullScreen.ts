/**
 * HOW HIGH THE SCREEN REALLY IS.
 *
 * An iPhone lays a game that was opened from the home screen out a status bar short of the screen, now and then: after it was turned while it was still
 * loading, after loading again, after coming back to it (WebKit 301994). Then `100dvh` and every `inset: 0` stop 59 points early, and a dark strip lies along
 * the bottom (Joshua, 2026-12-27, held sideways: 371 of 430). Having the page laid out afresh (`turning.ts`) doesn't mend that one.
 *
 * So the screen's own height is taken instead. From PocketForge and TOTL (`src/viewport.ts`). `turning.ts` writes it into `--app-h`, and whatever is as high as
 * the screen goes by that. `index.html` does the same by itself until the game has arrived.
 *
 * Pure, but for `laidOut` and `screenHigh`.
 */

/** What the browser says, points of the page. */
export interface Laid {
  readonly wide: number;
  readonly high: number;
  /** The phone's own screen. An iPhone gives it upright, whichever way it is held. */
  readonly screen: readonly [number, number];
  /** Opened from an iPhone's or iPad's home screen: then the page is the whole screen. */
  readonly app: boolean;
}

/** A status bar and a little. Farther off than this it is something else. */
const SHORT = 120;
/** Safari's steps of making a page larger. A game on the home screen has the one of its website. */
const ZOOMS = [0.5, 0.75, 0.85, 1, 1.15, 1.25, 1.5, 1.75, 2, 2.5, 3];

/** How high it is to be, or null where the page isn't the whole screen, or is still as wide as it was the other way up. */
export function fullHeight({ wide, high, screen, app }: Laid): number | null {
  if (!app || wide <= 0 || high <= 0) return null;
  const long = Math.max(...screen), short = Math.min(...screen), upright = high >= wide;
  const across = upright ? short : long, down = upright ? long : short, raw = across / wide;
  const zoom = ZOOMS.find((z) => Math.abs(raw - z) <= z * 0.015);
  if (zoom === undefined) return null;
  const missing = down - high * zoom;
  return missing >= -2 && missing <= SHORT ? Math.round(down / zoom) : null;
}

export function laidOut(): Laid {
  const { innerWidth: wide, innerHeight: high, screen } = window, page = document.documentElement.clientHeight;
  // Which of the two is short isn't always the same one.
  return { wide, high: page > 0 && page < high ? page : high, screen: [screen?.width ?? 0, screen?.height ?? 0], app: (navigator as { standalone?: boolean }).standalone === true };
}

/** Points, for whoever has to know it in a script. */
export const screenHigh = (): number => fullHeight(laidOut()) ?? window.innerHeight;
