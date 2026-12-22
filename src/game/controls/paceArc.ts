/**
 * THE FIVE PACES ON A CURVE ROUND THE STICK, as the top pace is in Galaxy
 * Defenders: Motherlands: a part of the stick, so it goes where the stick goes and
 * is as big as the stick is. Tap one and it is the pace the stick builds up to.
 * The one chosen is gold. The one she is really going at has a light edge.
 *
 * Only the picture is made here. `Controls.ts` hears the taps.
 */
import { PACES, type PaceId } from '../ants/paces';
import { PACE_ARC, STICK_RADIUS } from './thumbs';

const SVG = 'http://www.w3.org/2000/svg';
/** Degrees between two sections, and how much of the curve each word needs against the others. */
const GAP = 1.6;
const SHARE: Readonly<Record<PaceId, number>> = Object.freeze({ creep: 5.2, forage: 6.1, scout: 5.4, march: 5.7, rush: 4.4 });
/** Half the picture's width, in the stick's own px: the curve and a little to spare. */
export const ARC_HALF = 170;

const at = (radius: number, degrees: number): string => {
  const a = (degrees * Math.PI) / 180;
  return `${(radius * Math.cos(a)).toFixed(2)} ${(-radius * Math.sin(a)).toFixed(2)}`;
};

export interface PaceArc {
  readonly element: SVGSVGElement;
  readonly sections: ReadonlyMap<PaceId, SVGGElement>;
}

export function makePaceArc(): PaceArc {
  const element = document.createElementNS(SVG, 'svg');
  element.setAttribute('class', 'pace-arc');
  element.setAttribute('viewBox', `${-ARC_HALF} ${-ARC_HALF} ${2 * ARC_HALF} ${2 * ARC_HALF}`);
  element.setAttribute('role', 'radiogroup');
  element.setAttribute('aria-label', 'Speed');
  const inner = PACE_ARC.inner * STICK_RADIUS, outer = PACE_ARC.outer * STICK_RADIUS, middle = (inner + outer) / 2;
  const all = PACES.reduce((sum, p) => sum + SHARE[p.id], 0);
  const room = PACE_ARC.from - PACE_ARC.to - GAP * (PACES.length - 1);
  const sections = new Map<PaceId, SVGGElement>();
  let from = PACE_ARC.from;
  for (const { id, name } of PACES) {
    const to = from - (room * SHARE[id]) / all;
    const g = document.createElementNS(SVG, 'g');
    g.setAttribute('class', 'pace');
    g.dataset.button = `pace-${id}`;
    g.setAttribute('role', 'radio');
    g.setAttribute('aria-label', name);
    g.innerHTML = `
      <path class="pace-shape" d="M${at(outer, from)} A${outer} ${outer} 0 0 1 ${at(outer, to)} L${at(inner, to)} A${inner} ${inner} 0 0 0 ${at(inner, from)} Z"/>
      <path id="pace-line-${id}" d="M${at(middle, from)} A${middle} ${middle} 0 0 1 ${at(middle, to)}" fill="none"/>
      <text class="pace-name" dy="0.35em"><textPath href="#pace-line-${id}" startOffset="50%" text-anchor="middle">${name.toUpperCase()}</textPath></text>`;
    sections.set(id, g);
    element.append(g);
    from = to - GAP;
  }
  return { element, sections };
}
