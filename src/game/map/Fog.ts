/**
 * WHAT SHE HASN'T SEEN, laid over a map. One dot for each square that `Known` answers for, on a small canvas that is made anew
 * only when she has discovered something or looks somewhere else, and drawn as large as it has to be: the browser blends
 * between the dots, and that is what makes its edge soft (v0's cached mask).
 *
 * Over the island it is dense: seven hundredths of a relief are plenty to read a coast by (v0, 2026-08-31). Over the ground
 * round her it is thin: there it says where she hasn't been, and not that there is something to hide.
 */
import { ISLAND_SPAN, world } from '../../engine/world/coords';
import { OUTLINE } from '../world/outline';
import { offMap, onMap, type Known, type MapView } from './contract';

/** The colour of what isn't known, everywhere on the maps. */
export const UNKNOWN = [30, 21, 13] as const;
/** The most dots along the longer side of a mask. Farther out one stands for several squares. */
const MOST = 300;
/** A mask reaches this many times as far as the view, so that a small move needs no other. */
const WIDER = 1.5;

/** The coast shows from so far out, cm to a point: nearer it would be seen how roughly it is drawn. Whole at the second. */
const COAST = Object.freeze([900, 2_400] as const);

type Asks = 'island' | 'ground';
const HALF = ISLAND_SPAN / 2;

interface Mask {
  canvas: HTMLCanvasElement | null;
  known: Known | null;
  version: number;
  /** cm to a dot, its north-west corner, and its size in dots. */
  cell: number;
  wx: number;
  wz: number;
  wide: number;
  high: number;
}

const none = (): Mask => ({ canvas: null, known: null, version: NaN, cell: NaN, wx: 0, wz: 0, wide: 0, high: 0 });

/** The part of a mask that lies in a view, with two dots more all round so that no edge of it shows, in whole dots. */
export function partOf({ wx, wz, wide, high, cell }: Pick<Mask, 'wx' | 'wz' | 'wide' | 'high' | 'cell'>, view: MapView): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null {
  const nw = offMap(view, 0, 0), se = offMap(view, view.wide, view.high);
  const x = Math.max(0, Math.floor((nw.wx - wx) / cell) - 2), y = Math.max(0, Math.floor((nw.wz - wz) / cell) - 2);
  const w = Math.min(wide, Math.ceil((se.wx - wx) / cell) + 2) - x, h = Math.min(high, Math.ceil((se.wz - wz) / cell) + 2) - y;
  return w <= 0 || h <= 0 ? null : { x, y, w, h };
}

export class Fog {
  private readonly island = none();
  private readonly ground = none();

  /** Over a view with north up. `veil`: how much of the ground that isn't known is hidden, 0..1. */
  lay(ink: CanvasRenderingContext2D, view: MapView, known: Known, veil: number): void {
    if (veil > 0) {
      this.look(this.ground, 'ground', view, known);
      this.draw(ink, view, this.ground, veil);
    }
    this.look(this.island, 'island', view, known);
    this.draw(ink, view, this.island, 1);
  }

  /** The line of the coast, known or not. */
  coast(ink: CanvasRenderingContext2D, view: MapView): void {
    const share = Math.min(1, (view.scale - COAST[0]) / (COAST[1] - COAST[0]));
    if (share <= 0) return;
    ink.beginPath();
    for (const ring of OUTLINE) {
      ring.forEach(([wx, wz], i) => {
        const { x, y } = onMap(view, wx, wz);
        if (i === 0) ink.moveTo(x, y);
        else ink.lineTo(x, y);
      });
      ink.closePath();
    }
    ink.lineJoin = 'round';
    ink.lineWidth = 1.2;
    ink.strokeStyle = `rgba(246, 226, 190, ${(0.42 * share).toFixed(3)})`;
    ink.stroke();
    ink.fillStyle = `rgba(246, 210, 160, ${(0.07 * share).toFixed(3)})`;
    ink.fill();
  }

  /** A mask that holds this view, a new one only if the last doesn't or she has discovered something since. */
  private look(mask: Mask, asks: Asks, view: MapView, known: Known): void {
    const wide = view.wide * view.scale, high = view.high * view.scale, square = known.cells[asks], cell = square * Math.max(1, Math.ceil((Math.max(wide, high) * WIDER) / (square * MOST)));
    const { wx, wz } = view.at, holds = mask.cell === cell && wx - wide / 2 >= mask.wx + cell && wz - high / 2 >= mask.wz + cell && wx + wide / 2 <= mask.wx + (mask.wide - 1) * cell && wz + high / 2 <= mask.wz + (mask.high - 1) * cell;
    if (holds && mask.known === known && mask.version === known.versions[asks]) return;
    const across = Math.ceil((wide * WIDER) / cell) + 4, down = Math.ceil((high * WIDER) / cell) + 4;
    // On the squares themselves, or it would shimmer as she goes. They are counted from the island's north-west corner.
    const on = (v: number): number => Math.round((v + HALF) / cell) * cell - HALF;
    Object.assign(mask, { cell, wide: across, high: down, wx: on(wx - (across / 2) * cell), wz: on(wz - (down / 2) * cell) });
    this.fill(mask, asks, known);
  }

  private fill(mask: Mask, asks: Asks, known: Known): void {
    mask.known = known;
    mask.version = known.versions[asks];
    const canvas = (mask.canvas ??= document.createElement('canvas')), ink = canvas.getContext('2d');
    if (ink === null) return;
    canvas.width = mask.wide;
    canvas.height = mask.high;
    const dots = ink.createImageData(mask.wide, mask.high), { data } = dots;
    for (let y = 0, o = 0; y < mask.high; y += 1) {
      for (let x = 0; x < mask.wide; x += 1, o += 4) {
        data[o] = UNKNOWN[0];
        data[o + 1] = UNKNOWN[1];
        data[o + 2] = UNKNOWN[2];
        data[o + 3] = known[asks](world(mask.wx + (x + 0.5) * mask.cell, mask.wz + (y + 0.5) * mask.cell)) ? 0 : 255;
      }
    }
    ink.putImageData(dots, 0, 0);
  }

  private draw(ink: CanvasRenderingContext2D, view: MapView, mask: Mask, share: number): void {
    const { canvas, cell } = mask, part = canvas === null ? null : partOf(mask, view);
    if (canvas === null || part === null) return;
    const size = cell / view.scale;
    ink.globalAlpha = share;
    ink.imageSmoothingEnabled = true;
    ink.drawImage(canvas, part.x, part.y, part.w, part.h, (mask.wx + part.x * cell - view.at.wx) / view.scale + view.wide / 2, (mask.wz + part.y * cell - view.at.wz) / view.scale + view.high / 2, part.w * size, part.h * size);
    ink.globalAlpha = 1;
  }
}
