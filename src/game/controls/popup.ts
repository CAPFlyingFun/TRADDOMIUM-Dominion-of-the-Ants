/** WHAT OPENS OVER A CONTROL and is put away again: on that side of it where there is room, and all of it on the glass. */
import { measureGlass } from './glass';

/** Points to the control, and to the phone's own edges. */
const GAP = 8, EDGE = 8;

/** `over`: the control it belongs to. One that has no place on the page just now is taken to be in the lower middle. `where`: beside it, toward the middle of the glass, and not over it. */
export function laidOver(tray: HTMLElement, over: DOMRect, where: 'over' | 'aside' = 'over'): void {
  const glass = measureGlass(), { offsetWidth: w, offsetHeight: h, style } = tray, isThere = over.width > 0;
  const at = isThere ? over : { left: glass.wide / 2, right: glass.wide / 2, top: glass.high * 0.8, bottom: glass.high * 0.8 };
  const low = glass.left + EDGE, high = glass.wide - glass.right - EDGE - w, isTall = isThere && (where === 'aside' || at.bottom - at.top > 2 * (at.right - at.left));
  const between = (v: number, from: number, to: number): number => Math.max(from, Math.min(Math.max(from, to), v)), middle = (at.left + at.right) / 2;
  let x = between(middle - w / 2, low, high), y = at.top - GAP - h;
  if (isTall) {
    // Beside one that stands upright.
    x = between(middle > glass.wide / 2 ? at.left - GAP - w : at.right + GAP, low, high);
    y = (at.top + at.bottom - h) / 2;
  } else if (y < EDGE) y = at.bottom + GAP;
  style.left = `${x.toFixed(1)}px`;
  style.top = `${between(y, EDGE, glass.high - EDGE - h).toFixed(1)}px`;
}
