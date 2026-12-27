/**
 * THE PHONE IS TURNED, and the page has to follow.
 *
 * An iPhone tells a page that it was turned before it has worked out the page's new
 * size, and sometimes never works it out: the page stays as wide as it was the other
 * way up, or scrolled a little to one side, until the phone is turned once more
 * (Joshua, 2026-12-23: "When I started in portrait and switched to landscape, the
 * screen didn't update and wasn't centered"). So after every sign of a turn, and once
 * a second besides, the page is looked at:
 *
 *  - lies it where it should? If not, it is put back.
 *  - is it the size it must be, held like this? If not, the "viewport" setting is
 *    written out afresh, which makes the phone work it out again. As in Beyond
 *    Extinction and Galaxy Defenders, but looked at until it is right.
 *  - did its size or the room the notch takes change without anybody being told?
 *    Then they are told now, by an ordinary `resize`.
 */
import { cameraSide, measureGlass } from '../controls/glass';

/** What there is to go by, points. */
export interface Held {
  readonly wide: number;
  readonly high: number;
  /** The phone's own screen. An iPhone gives it upright, whichever way it is held. */
  readonly screen: readonly [number, number];
  /** On its side? `null` where the browser doesn't say. */
  readonly sideways: boolean | null;
  /** Opened from the home screen: then the page is the whole screen. */
  readonly app: boolean;
}

/** Has the page kept the shape it had the other way up? Pure. */
export function isStale({ wide, high, screen, sideways, app }: Held): boolean {
  if (sideways === null) return false;
  if (wide > high !== sideways) return true;
  if (!app) return false;
  const long = Math.max(...screen), short = Math.min(...screen);
  return Math.abs(wide - (sideways ? long : short)) > 1 || Math.abs(high - (sideways ? short : long)) > 1;
}

/** Milliseconds after a turn at which the page is looked at. The turning itself takes about a third of a second. */
const LOOKS = [0, 120, 350, 700, 1200, 2000];
const EVERY = 1000;
/** So often at the most is the setting written out for one turn: in a window of its own a page is never the whole screen. */
const TRIES = 6;

function held(): Held {
  const { orientation } = window.screen as { orientation?: { type?: string } };
  const angle = (window as { orientation?: number }).orientation;
  return {
    wide: window.innerWidth, high: window.innerHeight, screen: [window.screen.width, window.screen.height],
    sideways: orientation?.type !== undefined ? orientation.type.startsWith('landscape') : typeof angle === 'number' ? Math.abs(angle) === 90 : null,
    app: (navigator as { standalone?: boolean }).standalone === true,
  };
}

/** Look after it from here on. Call what comes back to stop. */
export function watchTurning(): () => void {
  const viewport = document.querySelector('meta[name="viewport"]');
  const content = viewport?.getAttribute('content') ?? '';
  const timers = new Set<number>();
  let tries = 0, told = '';
  const size = (): string => [...Object.values(measureGlass()), cameraSide()].join();

  const look = (): void => {
    // With the keyboard up the phone moves the page about as it needs to.
    if (document.activeElement?.matches('textarea, input:not([type="range"], [type="file"])') === true) return;
    if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
    if (viewport !== null && content !== '' && tries < TRIES && isStale(held())) {
      tries += 1;
      viewport.setAttribute('content', 'width=device-width');
      requestAnimationFrame(() => viewport.setAttribute('content', content));
    }
    if (size() !== told) window.dispatchEvent(new Event('resize'));
  };
  const heard = (): void => {
    told = size();
  };
  const turned = (): void => {
    tries = 0;
    for (const t of timers) window.clearTimeout(t);
    timers.clear();
    for (const wait of LOOKS) timers.add(window.setTimeout(look, wait));
  };
  const shown = (): void => {
    if (document.visibilityState === 'visible') turned();
  };

  const upright = window.matchMedia('(orientation: portrait)');
  const every = window.setInterval(look, EVERY);
  // Last of all who listen: whoever measures has done so by then.
  window.addEventListener('resize', heard);
  window.addEventListener('orientationchange', turned);
  window.addEventListener('pageshow', turned);
  document.addEventListener('visibilitychange', shown);
  upright.addEventListener('change', turned);
  heard();
  turned();
  return () => {
    window.clearInterval(every);
    for (const t of timers) window.clearTimeout(t);
    window.removeEventListener('resize', heard);
    window.removeEventListener('orientationchange', turned);
    window.removeEventListener('pageshow', turned);
    document.removeEventListener('visibilitychange', shown);
    upright.removeEventListener('change', turned);
  };
}
