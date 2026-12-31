/**
 * THE ISLAND ON A SMALL MAP, north up, with a dot for each place. Dots lie closer together than thumbs are wide, so a tap
 * is taken by whichever is nearest. The same choice is always there as a list beside it.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { UNITS_PER_METRE } from '../../engine/world/dem';
import { OUTLINE } from '../world/outline';

export interface MapDot {
  readonly id: string;
  readonly at: WorldPoint;
  /** How it is drawn (`map-…` in `style.css`). */
  readonly look: string;
  /** Left out: a tap can pick it. */
  readonly still?: boolean;
}

/** The map is laid out in metres. */
const COAST = OUTLINE.map((ring) => ring.map(([x, z]) => [x / UNITS_PER_METRE, z / UNITS_PER_METRE] as const));
const SVG = 'http://www.w3.org/2000/svg';
/** Metres of sea round the land, and how far from a dot a tap still means it, points. */
const MARGIN = 1200, REACH = 40;

const xs = COAST.flat().map(([x]) => x), zs = COAST.flat().map(([, z]) => z);
const LEFT = Math.min(...xs) - MARGIN, TOP = Math.min(...zs) - MARGIN, WIDE = Math.max(...xs) + MARGIN - LEFT, HIGH = Math.max(...zs) + MARGIN - TOP;

/** The coast as one line, and what of the map to show, for whoever only wants its shape. */
export const OUTLINE_PATH = COAST.map((ring) => `M${ring.map((p) => p.join(' ')).join('L')}Z`).join('');
export const OUTLINE_VIEW = `${LEFT} ${TOP} ${WIDE} ${HIGH}`;

export class IslandMap {
  readonly element = document.createElement('div');
  private readonly svg = document.createElementNS(SVG, 'svg');
  private readonly dots = document.createElementNS(SVG, 'g');
  private shown: readonly MapDot[] = [];

  constructor(onPick: (id: string) => void) {
    this.element.className = 'map';
    this.svg.setAttribute('viewBox', OUTLINE_VIEW);
    this.svg.setAttribute('aria-hidden', 'true');
    const land = document.createElementNS(SVG, 'path');
    land.setAttribute('class', 'map-land');
    land.setAttribute('d', OUTLINE_PATH);
    this.svg.append(land, this.dots);
    this.element.append(this.svg);
    this.element.addEventListener('click', (e) => {
      const id = this.nearest(e.clientX, e.clientY);
      if (id !== null) onPick(id);
    });
  }

  show(dots: readonly MapDot[], chosen: string | null): void {
    this.shown = dots;
    // The chosen one lies on top.
    this.dots.replaceChildren(...[...dots].sort((a, b) => Number(a.id === chosen) - Number(b.id === chosen)).map((dot) => {
      const mark = document.createElementNS(SVG, 'circle');
      mark.setAttribute('cx', String(dot.at.wx / UNITS_PER_METRE));
      mark.setAttribute('cy', String(dot.at.wz / UNITS_PER_METRE));
      mark.setAttribute('class', `map-dot map-${dot.look}${dot.id === chosen ? ' is-chosen' : ''}`);
      return mark;
    }));
  }

  private nearest(x: number, y: number): string | null {
    const box = this.svg.getBoundingClientRect(), scale = Math.min(box.width / WIDE, box.height / HIGH);
    const midX = box.left + box.width / 2, midY = box.top + box.height / 2;
    let best: string | null = null, least = REACH;
    for (const { id, at, still } of this.shown) {
      if (still === true) continue;
      const far = Math.hypot(midX + (at.wx / UNITS_PER_METRE - LEFT - WIDE / 2) * scale - x, midY + (at.wz / UNITS_PER_METRE - TOP - HIGH / 2) * scale - y);
      if (far < least) {
        least = far;
        best = id;
      }
    }
    return best;
  }
}
