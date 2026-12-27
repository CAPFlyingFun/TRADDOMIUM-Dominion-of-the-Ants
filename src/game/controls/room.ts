/**
 * ROOM FOR A CONTROL: the nearest place to where it is wanted that is on the
 * screen and on top of nothing else. That is for what the game places (`places.ts`).
 * What she places herself goes wherever she likes, on the grid or off it (`onGrid`).
 *
 * Hexagons fit into one another's corners, so what counts is the shape itself and
 * not the box round it. `nested` is what makes them click together as a honeycomb.
 *
 * Pure.
 */
/** Point up, or with a flat side up. A control with no shape is a box. */
export const SHAPES = ['circle', 'hexagon', 'hexagon-flat'] as const;
export type Shape = (typeof SHAPES)[number];

/** A control on the glass: its middle and its size, points. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly shape?: Shape;
}

/** The part of the glass a control may be on, points. */
export interface Room {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Points two controls keep between them, and how much of that may be lost to rounding. */
export const APART = 4;
const SLACK = 0.25;
const RING = 4;
/** A hexagon this near to a place in a honeycomb, points, goes there. */
const MAGNET = 9;

/** Which ways the sides of each shape face. The opposite sides go without saying. */
const S = Math.sqrt(3) / 2;
const BOX_FACES = [[1, 0], [0, 1]] as const;
const FACES = { circle: [], hexagon: [[1, 0], [0.5, S], [0.5, -S]], 'hexagon-flat': [[0, 1], [S, 0.5], [S, -0.5]] } as const satisfies Record<Shape, readonly (readonly [number, number])[]>;
const facesOf = ({ shape }: Spot): readonly (readonly [number, number])[] => (shape === undefined ? BOX_FACES : FACES[shape]);

/** How far a control reaches from its middle, this way. Every shape is the same on both sides. */
function reach({ w, h, shape }: Spot, nx: number, ny: number): number {
  const x = Math.abs(nx), y = Math.abs(ny);
  switch (shape) {
    case 'circle': return w / 2;
    case 'hexagon': return Math.max((y * h) / 2, (x * w) / 2 + (y * h) / 4);
    case 'hexagon-flat': return Math.max((x * w) / 2, (x * w) / 4 + (y * h) / 2);
    default: return (x * w + y * h) / 2;
  }
}

/** Is one on top of the other, or nearer than `apart`? They aren't if there is a straight gap between them, some way round. */
export function onTop(a: Spot, b: Spot, apart = APART): boolean {
  const dx = b.x - a.x, dy = b.y - a.y, far = Math.hypot(dx, dy);
  const gap = (nx: number, ny: number): boolean => Math.abs(dx * nx + dy * ny) - reach(a, nx, ny) - reach(b, nx, ny) >= apart - SLACK;
  if (gap(1, 0) || gap(0, 1)) return false;
  if (a.shape === undefined && b.shape === undefined) return true;
  if (far > 0 && gap(dx / far, dy / far)) return false;
  return ![...facesOf(a), ...facesOf(b)].some(([nx, ny]) => gap(nx, ny));
}

/** The same spot with all of it in the room. One that is too big for it is put in the middle. */
export function inside(at: Spot, room: Room): Spot {
  const along = (v: number, size: number, low: number, high: number): number => (size > high - low ? (low + high) / 2 : Math.min(high - size / 2, Math.max(low + size / 2, v)));
  return { ...at, x: along(at.x, at.w, room.left, room.right), y: along(at.y, at.h, room.top, room.bottom) };
}

/** The nearest free place, or null when there is none it fits in. */
export function freeSpot(want: Spot, others: readonly Spot[], room: Room): Spot | null {
  const free = (s: Spot): boolean => !others.some((o) => onTop(s, o));
  if (want.w > room.right - room.left || want.h > room.bottom - room.top) return null;
  const first = inside(want, room);
  if (free(first)) return first;
  const reach = Math.hypot(room.right - room.left, room.bottom - room.top);
  for (let r = RING; r < reach; r += RING) {
    const steps = Math.max(12, Math.round((2 * Math.PI * r) / 8));
    let best: Spot | null = null, off = Infinity;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * 2 * Math.PI;
      const s = inside({ ...want, x: first.x + Math.cos(a) * r, y: first.y + Math.sin(a) * r }, room);
      const d = Math.hypot(s.x - first.x, s.y - first.y);
      if (d < off && free(s)) {
        best = s;
        off = d;
      }
    }
    if (best !== null) return best;
  }
  return null;
}

/** Points between two lines of the grid. They are counted from the middle of the glass, so that both sides are alike. */
export const GRID = 10;

/**
 * The nearest place on the grid: with the edge on a line that is nearest to the side of the glass it stands at, or in the middle third with its own middle. So a
 * row of pieces of different sizes keeps one edge. The side of the glass itself counts as a line.
 */
export function onGrid(at: Spot, room: Room, step = GRID): Spot {
  const along = (v: number, size: number, low: number, high: number): number => {
    const middle = (low + high) / 2, third = (high - low) / 3, holds = v < low + third ? -size / 2 : v > high - third ? size / 2 : 0;
    const line = middle + Math.round((v + holds - middle) / step) * step - holds, side = holds === 0 ? line : (holds < 0 ? low : high) - holds;
    return Math.abs(side - v) < Math.abs(line - v) ? side : line;
  };
  return { ...at, x: along(at.x, at.w, room.left, room.right), y: along(at.y, at.h, room.top, room.bottom) };
}

/** The free place beside another hexagon of its kind that this one is nearly at, or null. */
export function nested(want: Spot, others: readonly Spot[], room: Room): Spot | null {
  let best: Spot | null = null, off = MAGNET;
  for (const o of others) {
    if (o.shape === undefined || o.shape !== want.shape) continue;
    for (const [nx, ny] of facesOf(o)) {
      const far = reach(want, nx, ny) + reach(o, nx, ny) + APART;
      for (const way of [far, -far]) {
        const s = { ...want, x: o.x + nx * way, y: o.y + ny * way };
        const d = Math.hypot(s.x - want.x, s.y - want.y);
        const fits = inside(s, room);
        if (d >= off || fits.x !== s.x || fits.y !== s.y || others.some((p) => onTop(s, p))) continue;
        best = s;
        off = d;
      }
    }
  }
  return best;
}

/** All of them `by` times as big, in the pattern they had, and still by the side of the screen they stood by. */
export function grown(spots: readonly Spot[], by: number, side: number, level: number): Spot[] {
  const wide = spots.reduce((s, o) => s + Math.min(o.w, o.h), 0) / spots.length;
  // They keep the same gap between them, whatever their size.
  const spread = (wide * by + APART) / (wide + APART);
  const along = (middle: (s: Spot) => number, size: (s: Spot) => number, to: number): ((s: Spot) => number) => {
    if (to === 0) {
      const mean = spots.reduce((s, o) => s + middle(o), 0) / spots.length;
      return (s) => mean + (middle(s) - mean) * spread;
    }
    // The one nearest that side keeps its distance from it.
    const edge = spots.reduce((a, b) => (to * middle(b) + size(b) / 2 > to * middle(a) + size(a) / 2 ? b : a));
    const stays = middle(edge) + (to * size(edge) * (1 - by)) / 2;
    return (s) => stays + (middle(s) - middle(edge)) * spread;
  };
  const x = along((s) => s.x, (s) => s.w, side), y = along((s) => s.y, (s) => s.h, level);
  return spots.map((s) => ({ ...s, x: x(s), y: y(s), w: s.w * by, h: s.h * by }));
}
