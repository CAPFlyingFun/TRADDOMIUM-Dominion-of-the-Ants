/**
 * WHERE THE PLAYER HAS PUT THE CONTROLS, and how big. Kept on this phone.
 *
 * As in Galaxy Defenders: Motherlands: a control nobody has moved is left where
 * the page puts it. One that has been moved has a place, its middle as a share of
 * the screen so it holds on any phone, and a size, 1 being its own.
 *
 * Each control is handed in once by whoever made it (`track`) and is put in its
 * place here. The stick puts itself in its place (`own`), because it has to know
 * where it rests. `LayoutEditor.ts` is the screen that moves them.
 */
export interface Placement {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export interface Movable {
  readonly id: string;
  readonly label: string;
  readonly element: HTMLElement;
  /** Its size before anyone changes it. Left out: 1. */
  readonly size?: number;
  /** It moves itself: only its place is kept here. */
  readonly own?: boolean;
}

export const SMALLEST = 0.5;
export const LARGEST = 2;
const KEY = 'dominion.layout';
/** Nothing's middle may be nearer the edge than this, points, on any screen: it can always be caught again. */
const EDGE = 24;

const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));

/** Anything at all turned into places that are safe to use. Pure. */
export function readLayout(raw: unknown): Record<string, Placement> {
  const out: Record<string, Placement> = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [id, p] of Object.entries(raw as Record<string, Partial<Placement> | null>)) {
    if (typeof p !== 'object' || p === null) continue;
    const { x, y, size } = p;
    if (![x, y, size].every((v) => typeof v === 'number' && Number.isFinite(v))) continue;
    out[id] = { x: clamp(x as number, 0, 1), y: clamp(y as number, 0, 1), size: clamp(size as number, SMALLEST, LARGEST) };
  }
  return out;
}

function load(): Record<string, Placement> {
  try {
    return readLayout(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return {};
  }
}

const PINNED = ['position', 'left', 'top', 'right', 'bottom', 'margin', 'transform'] as const;

function wear({ element }: Movable, place: Placement | undefined): void {
  const { style } = element;
  if (place === undefined) {
    for (const k of PINNED) style[k] = '';
    return;
  }
  style.position = 'fixed';
  style.left = `clamp(calc(var(--safe-l) + ${EDGE}px), ${(place.x * 100).toFixed(3)}%, calc(100% - var(--safe-r) - ${EDGE}px))`;
  style.top = `clamp(calc(var(--safe-t) + ${EDGE}px), ${(place.y * 100).toFixed(3)}%, calc(100% - var(--safe-b) - ${EDGE}px))`;
  style.right = style.bottom = 'auto';
  style.margin = '0';
  style.transform = `translate(-50%, -50%) scale(${place.size})`;
}

export class LayoutBox {
  private places = load();
  private readonly tracked = new Map<string, Movable>();
  private readonly listeners = new Set<() => void>();

  /** Every control there is, in the order they were handed in. */
  get items(): readonly Movable[] {
    return [...this.tracked.values()];
  }

  /** Where this one was put, or undefined if nobody has moved it. */
  get(id: string): Placement | undefined {
    return this.places[id];
  }

  /** Hand in a control. Call what comes back when it is gone. */
  track(item: Movable): () => void {
    this.tracked.set(item.id, item);
    if (item.own !== true) wear(item, this.places[item.id]);
    return () => {
      if (this.tracked.get(item.id) === item) this.tracked.delete(item.id);
    };
  }

  /** Put one somewhere. Written down only by `keep`: a drag makes many places. */
  put(id: string, place: Placement): void {
    this.places = { ...this.places, ...readLayout({ [id]: place }) };
    this.dress(id);
  }

  keep(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.places));
    } catch {
      // It holds until the game is closed.
    }
  }

  /** Everything back where the game puts it. */
  reset(): void {
    this.places = {};
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing was kept.
    }
    for (const id of this.tracked.keys()) this.dress(id);
  }

  private dress(id: string): void {
    const item = this.tracked.get(id);
    if (item !== undefined && item.own !== true) wear(item, this.places[id]);
    this.refresh();
  }

  /** Everyone who draws a control: look again at where it goes and whether it shows. */
  refresh(): void {
    for (const cb of [...this.listeners]) cb();
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }
}
