/**
 * ROOM FOR A CONTROL: the nearest place to where it is wanted that is on the
 * screen and on top of nothing else.
 *
 * Pure.
 */
/** A control on the glass: its middle and its size, points. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The part of the glass a control may be on, points. */
export interface Room {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Points two controls keep between them. */
export const APART = 4;
const RING = 4;

export const onTop = (a: Spot, b: Spot, apart = APART): boolean => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + apart - 1e-6 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + apart - 1e-6;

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
