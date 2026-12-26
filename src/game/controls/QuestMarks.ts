/**
 * WHERE TO, on the compass: a small mark at the bearing of each quest on the screen that has a place. One that lies
 * outside the piece of compass there is to see waits at its edge, on the side to turn to.
 *
 * What moves is as wide as the compass and moves by `transform`, so its own half is how far a mark may go.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { MOST_PINNED } from './pins';

/** Points of compass strip to a degree. */
export const STRIP = 1.9;
/** Nearer than this, cm, she is there, and which way it is says nothing any more. */
const THERE = 3;

/** Which way something is, degrees: north is 0, east is 90. North is toward −wz. */
export const bearingTo = (from: WorldPoint, to: WorldPoint): number => ((Math.atan2(to.wx - from.wx, from.wz - to.wz) * 180) / Math.PI + 360) % 360;

/** From one bearing to another the short way round, −180..180. */
export const turnTo = (from: number, to: number): number => ((((to - from) % 360) + 540) % 360) - 180;

export class QuestMarks {
  private readonly marks: { readonly element: HTMLElement; shown: number }[] = [];
  private places: readonly WorldPoint[] = [];

  constructor(into: HTMLElement) {
    for (let i = 0; i < MOST_PINNED; i++) {
      const element = document.createElement('i');
      element.hidden = true;
      into.append(element);
      this.marks.push({ element, shown: NaN });
    }
  }

  go(places: readonly WorldPoint[]): void {
    this.places = places;
  }

  /** Once a frame. */
  show(here: WorldPoint, bearing: number): void {
    for (let i = 0; i < this.marks.length; i++) {
      const mark = this.marks[i], to = i < this.places.length ? this.places[i] : null;
      const gone = to === null || Math.hypot(to.wx - here.wx, to.wz - here.wz) < THERE;
      if (mark.element.hidden !== gone) mark.element.hidden = gone;
      if (gone || to === null) continue;
      const at = turnTo(bearing, bearingTo(here, to)) * STRIP;
      if (Math.abs(at - mark.shown) < 0.4) continue;
      mark.shown = at;
      mark.element.style.transform = `translateX(clamp(-50%, ${at.toFixed(1)}px, 50%))`;
    }
  }
}
