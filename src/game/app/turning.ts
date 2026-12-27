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
 *  - is it a status bar too low? That isn't mended by writing it out afresh, so
 *    the screen's own height is written down for everyone (`fullScreen.ts`).
 *  - did its size or the room the notch takes change without anybody being told?
 *    Then they are told now, by an ordinary `resize`.
 */
import { cameraSide, measureGlass } from '../controls/glass';
import { fullHeight, laidOut, type Laid } from './fullScreen';

/** What there is to go by, points. */
export interface Held extends Laid {
  /** On its side? `null` where the browser doesn't say. */
  readonly sideways: boolean | null;
}

/** Has the page kept the shape it had the other way up? Pure. */
export function isStale(held: Held): boolean {
  const { wide, high, sideways, app } = held;
  if (sideways === null) return false;
  if (wide > high !== sideways) return true;
  return app && fullHeight(held) === null;
}

/** Milliseconds after a turn at which the page is looked at. The turning itself takes about a third of a second. */
const LOOKS = [0, 120, 350, 700, 1200, 2000];
const EVERY = 1000;
/** So often at the most is the setting written out for one turn: in a window of its own a page is never the whole screen. */
const TRIES = 6;
/** It is steady when it was the same so often, so many milliseconds apart. */
const STEADY = { every: 60, times: 5 };
/** As high as this or less, points: a phone on its side with the browser's bars over it. */
const LOW = 400;

function held(): Held {
  const { orientation } = window.screen as { orientation?: { type?: string } };
  const angle = (window as { orientation?: number }).orientation;
  return { ...laidOut(), sideways: orientation?.type !== undefined ? orientation.type.startsWith('landscape') : typeof angle === 'number' ? Math.abs(angle) === 90 : null };
}

/** Everything the size of the page has a say in, in one word. */
const size = (): string => [...Object.values(measureGlass()), cameraSide()].join();

/** So high is whatever is as high as the screen (`style.css`), and on a low one some things stand closer together. */
function fit(): void {
  const { style, classList, dataset } = document.documentElement, { high } = measureGlass();
  // From here on `index.html` leaves it to this.
  dataset.fit = 'game';
  if (style.getPropertyValue('--app-h') !== `${high}px`) style.setProperty('--app-h', `${high}px`);
  classList.toggle('is-low', high <= LOW);
}
let lookNow = fit;

/** Resolves once the page has the size it is to have and keeps it, or after `most` milliseconds whatever it is like. For whoever uncovers the game. */
export function settled(most = 2000): Promise<void> {
  return new Promise((done) => {
    let left = Math.ceil(most / STEADY.every), same = 0, was = '';
    const check = (): void => {
      lookNow();
      const now = size();
      same = now === was && !isStale(held()) ? same + 1 : 0;
      was = now;
      left -= 1;
      if (same >= STEADY.times || left <= 0) done();
      else window.setTimeout(check, STEADY.every);
    };
    check();
  });
}

/** Look after it from here on. Call what comes back to stop. */
export function watchTurning(): () => void {
  const viewport = document.querySelector('meta[name="viewport"]');
  const content = viewport?.getAttribute('content') ?? '';
  const timers = new Set<number>();
  let tries = 0, told = '';

  const look = (): void => {
    // With the keyboard up the phone moves the page about as it needs to.
    if (document.activeElement?.matches('textarea, input:not([type="range"], [type="file"])') === true) return;
    if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
    if (viewport !== null && content !== '' && tries < TRIES && isStale(held())) {
      tries += 1;
      viewport.setAttribute('content', 'width=device-width');
      requestAnimationFrame(() => viewport.setAttribute('content', content));
    }
    fit();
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

  lookNow = look;
  // First of all who listen: they measure what is written down here.
  window.addEventListener('resize', fit, true);
  const upright = window.matchMedia('(orientation: portrait)');
  const every = window.setInterval(look, EVERY);
  // Last of all who listen: whoever measures has done so by then.
  window.addEventListener('resize', heard);
  window.addEventListener('orientationchange', turned);
  window.addEventListener('pageshow', turned);
  document.addEventListener('visibilitychange', shown);
  upright.addEventListener('change', turned);
  fit();
  heard();
  turned();
  return () => {
    lookNow = fit;
    window.removeEventListener('resize', fit, true);
    window.clearInterval(every);
    for (const t of timers) window.clearTimeout(t);
    window.removeEventListener('resize', heard);
    window.removeEventListener('orientationchange', turned);
    window.removeEventListener('pageshow', turned);
    document.removeEventListener('visibilitychange', shown);
    upright.removeEventListener('change', turned);
  };
}
