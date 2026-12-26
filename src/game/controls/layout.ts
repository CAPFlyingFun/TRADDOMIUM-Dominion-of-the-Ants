/**
 * WHERE THE PLAYER HAS PUT THE CONTROLS, how big, and in what shape. Kept on this
 * phone. What a design is made of is in `design.ts`; this puts it on the page.
 *
 * As in Galaxy Defenders: Motherlands: a control nobody has moved is left where
 * the page puts it. The buttons are the exception: they always have a place, the
 * design's or the game's own, and it is another one in the air than on the ground
 * (`turn`).
 *
 * Each control is handed in once by whoever made it (`track`) and is put in its
 * place here. The stick puts itself in its place (`own`), because it has to know
 * where it rests. `LayoutEditor.ts` is the screen that moves them.
 */
import { anchored, BUTTON, cleanName, complete, cornerOf, DEFAULT, designText, LARGEST, measured, pointOf, readDesign, SMALLEST, withNewcomers, type Design, type Mode, type Placement, type Point } from './design';
import { measureGlass } from './glass';
import type { Shape, Spot } from './room';

export interface Movable {
  readonly id: string;
  readonly label: string;
  readonly element: HTMLElement;
  /** Its size before anyone changes it. Left out: 1. */
  readonly size?: number;
  /** Points of it that hang out under its box, at size 1. They are kept clear of the others too. */
  readonly hangs?: number;
  /** It moves itself: only its place is kept here. */
  readonly own?: boolean;
  /** A button: it has a shape, and a place of its own in each layout. In the air it is this one. */
  readonly air?: { readonly id: string; readonly label: string };
  /** There only in the air, or only on the ground. */
  readonly airOnly?: boolean;
  readonly groundOnly?: boolean;
}

const KEY = 'dominion.hud';
/** Until v3.0.17: one layout, by shares of the screen. */
const OLD_KEY = 'dominion.layout';
const OLD_BUTTONS: Readonly<Record<string, Partial<Record<Mode, string>>>> = { rise: { ground: 'fly', air: 'up' }, jump: { ground: 'hop', air: 'down' }, land: { air: 'land' } };
/** Nothing's middle may be nearer the edge than this, points, on any screen: it can always be caught again. */
const EDGE = 24;

const NOTHING_MOVED: Design = { name: '', both: {}, ground: {}, air: {} };

const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));

/** What v3.0.17 and before kept, as a design. Buttons that changed their job in the air were in one place for both. */
export function fromShares(raw: unknown): Design | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const glass = measureGlass();
  const parts: Record<'both' | Mode, Record<string, Placement>> = { both: {}, ground: {}, air: {} };
  let any = false;
  for (const [id, share] of Object.entries(raw as Record<string, Partial<Record<'x' | 'y' | 'size', unknown>> | null>)) {
    const { x, y, size } = share ?? {};
    if (typeof x !== 'number' || typeof y !== 'number' || typeof size !== 'number' || !Number.isFinite(x + y + size)) continue;
    const at = { x: clamp(x, 0, 1) * glass.wide, y: clamp(y, 0, 1) * glass.high };
    const place = { ...measured(at, cornerOf(at, glass), glass), size };
    const jobs = Object.hasOwn(OLD_BUTTONS, id) ? OLD_BUTTONS[id] : null;
    if (jobs === null) parts.both[id] = place;
    else for (const [mode, job] of Object.entries(jobs)) parts[mode as Mode][job] = place;
    any = true;
  }
  return any ? readDesign({ dominionHud: 1, ...parts }) : null;
}

function load(): Design {
  const kept = (key: string): unknown => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null');
    } catch {
      return null;
    }
  };
  const hers = readDesign(kept(KEY)) ?? fromShares(kept(OLD_KEY));
  return hers === null ? NOTHING_MOVED : withNewcomers(hers, measureGlass());
}

const PINNED = ['position', 'left', 'top', 'right', 'bottom', 'margin', 'transform'] as const;

/** So far in from a side, as CSS: it holds when the phone is turned or its edges change. */
function along(side: string, v: number, low: string, high: string): string {
  const at = side === 'middle' ? `50% + ${v.toFixed(2)}px` : side === 'left' || side === 'top' ? `var(${low}) + ${v.toFixed(2)}px` : `100% - var(${high}) - ${v.toFixed(2)}px`;
  return `clamp(calc(var(${low}) + ${EDGE}px), calc(${at}), calc(100% - var(${high}) - ${EDGE}px))`;
}

export class LayoutBox {
  private design = load();
  private airborne: Mode = 'ground';
  private readonly tracked = new Map<string, Movable>();
  private readonly listeners = new Set<() => void>();

  /** Every control there is, in the order they were handed in. */
  get items(): readonly Movable[] {
    return [...this.tracked.values()];
  }

  /** Which of the two button layouts is on the page. */
  get mode(): Mode {
    return this.airborne;
  }

  /** Put the buttons where they are in this mode. */
  turn(mode: Mode): void {
    if (mode === this.airborne) return;
    this.airborne = mode;
    for (const item of this.tracked.values()) if (isButton(item)) this.wear(item);
  }

  /** What a control is called in this mode, and what its place is kept under. */
  called(item: Movable, mode = this.airborne): { readonly id: string; readonly label: string } {
    return mode === 'air' && item.air !== undefined ? item.air : item;
  }

  /** Where this one was put, or undefined if nobody has moved it. A button always has a place. */
  get(id: string, mode = this.airborne): Placement | undefined {
    const item = this.tracked.get(id);
    if (item === undefined || !isButton(item)) return this.design.both[id] ?? DEFAULT.both[id];
    const part: Mode = item.airOnly === true ? 'air' : item.groundOnly === true ? 'ground' : mode, { id: key } = this.called(item, part);
    return this.design[part][key] ?? DEFAULT[part][key];
  }

  /** The same, in points of this screen. */
  point(id: string, mode = this.airborne): Point | undefined {
    const place = this.get(id, mode);
    return place && pointOf(place, measureGlass());
  }

  /** The buttons of a mode as they lie on the glass, on the page or not. */
  spots(mode: Mode): (Spot & { readonly label: string })[] {
    return this.items.filter((i) => isButton(i) && (mode === 'air' ? i.groundOnly : i.airOnly) !== true).map((item) => {
      const { size, shape = 'circle' } = this.get(item.id, mode) as Placement, { w, h } = BUTTON[shape];
      return { ...(this.point(item.id, mode) as Point), w: w * size, h: h * size, shape, label: this.called(item, mode).label };
    });
  }

  /** Hand in a control. Call what comes back when it is gone. */
  track(item: Movable): () => void {
    this.tracked.set(item.id, item);
    this.wear(item);
    return () => {
      if (this.tracked.get(item.id) === item) this.tracked.delete(item.id);
    };
  }

  /** Put one somewhere, in points of this screen. Written down only by `keep`: a drag makes many places. */
  put(id: string, at: Point, size: number, shape = this.get(id)?.shape): void {
    const item = this.tracked.get(id), button = item !== undefined && isButton(item);
    const glass = measureGlass();
    const place: Placement = { ...measured(at, cornerOf(at, glass), glass), size: clamp(size, SMALLEST, LARGEST), ...(button && shape !== undefined ? { shape } : {}) };
    const part = button ? this.airborne : 'both', key = button ? this.called(item).id : id;
    this.design = { ...this.design, [part]: { ...this.design[part], [key]: place } };
    if (item !== undefined) this.wear(item);
    this.refresh();
  }

  /** The whole of it as it is now, under a name. */
  now(name = this.design.name): Design {
    return { ...complete(this.design), name: cleanName(name) };
  }

  /** The same as text, to copy or to put in a file. */
  text(name?: string): string {
    return designText(this.now(name), measureGlass());
  }

  /** Wear another design, and keep it. */
  use(design: Design): void {
    this.design = withNewcomers(design, measureGlass());
    this.write();
    this.dress();
  }

  keep(): void {
    // Buttons that stand together hold on to the same corner, so that they do on any screen.
    if (Object.keys(this.design[this.airborne]).length > 0) this.design = { ...this.design, [this.airborne]: anchored(complete(this.design)[this.airborne], measureGlass()) };
    this.write();
  }

  /** Everything back where the game puts it. */
  reset(): void {
    this.design = NOTHING_MOVED;
    try {
      localStorage.removeItem(KEY);
      localStorage.removeItem(OLD_KEY);
    } catch {
      // Nothing was kept.
    }
    this.dress();
  }

  private write(): void {
    try {
      // Only what was moved: the rest follows the game's own places if those ever change.
      localStorage.setItem(KEY, JSON.stringify({ dominionHud: 1, ...this.design }));
      localStorage.removeItem(OLD_KEY);
    } catch {
      // It holds until the game is closed.
    }
  }

  private dress(): void {
    for (const item of this.tracked.values()) this.wear(item);
    this.refresh();
  }

  private wear(item: Movable): void {
    if (item.own === true) return;
    const place = this.get(item.id), { style, dataset } = item.element;
    if (isButton(item)) {
      const shape: Shape = place?.shape ?? 'circle';
      dataset.shape = shape;
      style.width = `${BUTTON[shape].w}px`;
      style.height = `${BUTTON[shape].h}px`;
    }
    if (place === undefined) {
      for (const k of PINNED) style[k] = '';
      return;
    }
    const [side, level] = place.from.split(' ');
    style.position = 'fixed';
    style.left = along(side, place.x, '--safe-l', '--safe-r');
    style.top = along(level, place.y, '--safe-t', '--safe-b');
    style.right = style.bottom = 'auto';
    style.margin = '0';
    style.transform = `translate(-50%, -50%) scale(${place.size})`;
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

/** One of the buttons, with a shape and a place in each layout. */
export const isButton = (item: Movable): boolean => item.air !== undefined || item.airOnly === true || item.groundOnly === true;
