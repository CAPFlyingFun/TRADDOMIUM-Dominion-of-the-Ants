/**
 * WHERE THE PLAYER HAS PUT THE CONTROLS, how big, and in what shape. Kept on this
 * phone. What a design is made of is in `design.ts`; this puts it on the page.
 *
 * Whatever nobody has moved stands where `places.ts` puts it on this screen, and goes out of the way of the camera by itself when the phone is
 * turned round (`measure`). What she has put somewhere stays there. The buttons have another place in the air than on the ground (`turn`).
 *
 * Each control is handed in once by whoever made it (`track`) and is put in its
 * place here. The stick puts itself in its place (`own`), because it has to know
 * where it rests. `LayoutEditor.ts` is the screen that moves them.
 */
import { SHOWN } from '../hotbar/contract';
import { anchored, BUTTON, cleanLook, cleanName, cornerOf, designText, LARGEST, measured, mirrored, pointOf, isLow, readDesign, readWorn, renewed, SMALLEST, VERSION, whole, type Buttons, type Design, type Look, type Mode, type Placement, type Places, type Point } from './design';
import { measureGlass, measureMissing, type Glass } from './glass';
import { boxOf, middleOf, placesFor, type Kit, type Usual, type UsualPlaces } from './places';
import type { Shape, Spot } from './room';

export interface Movable {
  readonly id: string;
  readonly label: string;
  readonly element: HTMLElement;
  /** Its size before anyone changes it. Left out: 1. */
  readonly size?: number;
  /** Points that hang out under its box just now, at size 1. */
  readonly hangs?: () => number;
  /** What is in it can be bigger than its box, which stays as it is so that it keeps its place. */
  readonly spills?: true;
  /** It moves itself: only its place is kept here. */
  readonly own?: boolean;
  /** A button: it has a shape, and a place of its own in each layout. In the air it is this one. */
  readonly air?: { readonly id: string; readonly label: string };
  /** There only in the air, or only on the ground. */
  readonly airOnly?: boolean;
  readonly groundOnly?: boolean;
  /** There only with these buttons. Left out: with both. */
  readonly only?: Buttons;
}

/** What it has to know to put everything in its place: which buttons there are, how many slots show, whether her wings carry her, and what screen she says this is. */
export interface Fit extends Kit {
  readonly screen: string;
}

const KEY = 'dominion.hud';
/** Until v3.0.17: one layout, by shares of the screen. */
const OLD_KEY = 'dominion.layout';
const OLD_BUTTONS: Readonly<Record<string, Partial<Record<Mode, string>>>> = { rise: { ground: 'fly', air: 'up' }, jump: { ground: 'hop', air: 'down' }, land: { air: 'land' } };
/** Nothing's middle may be nearer the edge of the glass than this, points, on any screen: it can always be caught again. */
const EDGE = 8;

/** What the chat's button is kept under. */
const CHAT = 'chat';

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
  return readWorn(kept(KEY)) ?? fromShares(kept(OLD_KEY)) ?? NOTHING_MOVED;
}

const PINNED = ['position', 'left', 'top', 'right', 'bottom', 'margin', 'transform'] as const;

export class LayoutBox {
  private design = load();
  private airborne: Mode = 'ground';
  private fitted: Fit = { buttons: 'hotbar', slots: SHOWN.touch, wings: false, screen: 'auto' };
  /** Where everything goes that hasn't been moved, and what that was worked out for. */
  private usual: UsualPlaces = { both: {}, ground: {}, air: {} };
  private settledFor = '';
  private glass: Glass = whole({ wide: 0, high: 0 });
  private readonly tracked = new Map<string, Movable>();
  private readonly listeners = new Set<() => void>();

  constructor() {
    this.settle();
  }

  /** Every control there is with the buttons she has, in the order they were handed in. */
  get items(): readonly Movable[] {
    return [...this.tracked.values()].filter(({ only }) => only === undefined || only === this.fitted.buttons);
  }

  /** Which of the two button layouts is on the page. */
  get mode(): Mode {
    return this.airborne;
  }

  /** For the left hand. */
  get left(): boolean {
    return this.design.left === true;
  }

  /** How she is stands at the bottom, in one block with the hotbar (`isLow`). */
  get low(): boolean {
    return isLow(this.design, this.fitted.buttons);
  }

  get fit(): Fit {
    return this.fitted;
  }

  /** Other buttons, another screen: everything goes where it belongs then. Once a frame is not too often. */
  suit(fit: Fit): void {
    const { buttons, slots, wings, grown = false, screen } = this.fitted;
    if (fit.buttons === buttons && fit.slots === slots && fit.wings === wings && (fit.grown ?? false) === grown && fit.screen === screen) return;
    this.fitted = { ...fit };
    this.settle();
    this.dress();
  }

  /** The phone was turned, or the page has got larger or smaller. */
  measure(): void {
    if (this.settle(false)) this.dress();
  }

  /** Where everything goes that she hasn't moved. Not while she moves something: the rest would run from under her finger. */
  private settle(anyway = true): boolean {
    const glass = measureGlass(), { fitted } = this, missing = measureMissing(glass, fitted.screen), now = JSON.stringify([glass, missing, fitted]);
    if (!anyway && now === this.settledFor) return false;
    this.settledFor = now;
    this.glass = whole(glass);
    const design = renewed(this.design, glass);
    // A design from before says where things are by a phone held sideways. Upright is only how it was picked up.
    if (this.design.measure === 1 && glass.wide > glass.high) {
      this.design = design;
      this.write();
    }
    this.usual = placesFor(design, glass, missing, fitted);
    // How far the camera reaches in from the left, for what the style sheet puts in its place.
    document.documentElement.style.setProperty('--cam-l', `${missing.hole !== null && missing.hole.left < glass.wide / 2 ? missing.hole.right : 0}px`);
    return true;
  }

  /** Put the buttons where they are in this mode. */
  turn(mode: Mode): void {
    if (mode === this.airborne) return;
    this.airborne = mode;
    for (const item of this.items) if (isButton(item)) this.wear(item);
  }

  /** What a control is called in this mode, and what its place is kept under. */
  called(item: Movable, mode = this.airborne): { readonly id: string; readonly label: string } {
    return mode === 'air' && item.air !== undefined ? item.air : item;
  }

  /** Which part of a design it is in, and under which name. */
  private keyOf(item: Movable, mode: Mode): readonly ['both' | Mode, string] {
    if (!isButton(item)) return ['both', item.id];
    const part: Mode = item.airOnly === true ? 'air' : item.groundOnly === true ? 'ground' : mode;
    return [part, this.called(item, part).id];
  }

  /** Where this one was put, or where it stands without that. Undefined: where the page has it. */
  get(id: string, mode = this.airborne): Placement | undefined {
    const item = this.tracked.get(id), [part, key] = item === undefined ? ['both', id] as const : this.keyOf(item, mode), usual = (this.usual[part] as Readonly<Record<string, Usual>>)[key];
    return this.design[part][key] ?? (usual?.edge === undefined ? usual : middleOf(usual));
  }

  /** The same, in points of this screen. */
  point(id: string, mode = this.airborne): Point | undefined {
    const place = this.get(id, mode);
    return place && pointOf(place, this.glass);
  }

  /** The buttons of a mode as they lie on the glass, on the page or not. */
  spots(mode: Mode): (Spot & { readonly label: string })[] {
    return this.items.filter((i) => isButton(i) && (mode === 'air' ? i.groundOnly : i.airOnly) !== true).map((item) => {
      const { size, shape = 'circle' } = this.get(item.id, mode) as Placement, box = boxOf(item.id), { w, h } = box ?? BUTTON[shape];
      return { ...(this.point(item.id, mode) as Point), w: w * size, h: h * size, ...(box === undefined ? { shape } : {}), label: this.called(item, mode).label };
    });
  }

  look(id: string): Look {
    return this.design.looks?.[id] ?? {};
  }

  /** How it looks from now on. Written down only by `keep`: a slider makes many looks. */
  change(id: string, look: Look): void {
    const turned = (look.upright === true) !== (this.look(id).upright === true), looks = { ...this.design.looks, [id]: cleanLook(look) };
    this.design = { ...this.design, looks };
    if (turned) {
      // One over the other they need another place than side by side.
      const { [id]: _, ...both } = this.design.both;
      this.design = { ...this.design, both };
      this.settle();
    }
    this.dress();
  }

  /** Everything the thumbs have on the other side of the screen. */
  turnHand(): void {
    this.design = mirrored(this.design);
    this.settle();
    this.write();
    this.dress();
  }

  /** Hand in a control. Call what comes back when it is gone. */
  track(item: Movable): () => void {
    this.tracked.set(item.id, item);
    this.wear(item);
    return () => {
      if (this.tracked.get(item.id) === item) this.tracked.delete(item.id);
    };
  }

  /** From the first piece on that she moves nothing makes way for anything any more (`Design.free`). Whatever had made way until then stays where it is. */
  private free(): void {
    const { design, glass, usual: was } = this;
    if (design.free === true) return;
    this.design = { ...design, free: true };
    this.settle();
    const stays = (part: 'both' | Mode): Places => Object.fromEntries((Object.entries(was[part]) as [string, Usual][]).flatMap(([id, p]) => {
      const { edge: _, ...now } = { ...p, ...middleOf(p) }, to = (this.usual[part] as Readonly<Record<string, Usual>>)[id], a = pointOf(now, glass), b = to === undefined ? null : pointOf(middleOf(to), glass);
      return b !== null && Math.hypot(a.x - b.x, a.y - b.y) < 0.1 && Math.abs(now.size - to.size) < 1e-3 ? [] : [[id, now]];
    }));
    const { both, ground, air } = this.design;
    this.design = { ...this.design, both: { ...stays('both'), ...both }, ground: { ...stays('ground'), ...ground }, air: { ...stays('air'), ...air } };
  }

  /**
   * The chat's button takes a free place wherever nobody has put it (`places.ts`). As soon as she moves anything with that button before her eyes, it is to stay where she sees it, or it would stand
   * elsewhere the next time she plays.
   */
  private holdsChat(moved: string): void {
    const { design, tracked, usual: { both: { chat } } } = this;
    if (moved === CHAT || chat === undefined || design.both[CHAT] !== undefined || !tracked.has(CHAT)) return;
    this.design = { ...design, both: { ...design.both, [CHAT]: chat } };
  }

  /** Put one somewhere, in points of this screen. Written down only by `keep`: a drag makes many places. */
  put(id: string, at: Point, size: number, shape = this.get(id)?.shape): void {
    this.free();
    this.holdsChat(id);
    const item = this.tracked.get(id), { glass } = this;
    const place: Placement = { ...measured(at, cornerOf(at, glass), glass), size: clamp(size, SMALLEST, LARGEST), ...(item !== undefined && hasShape(item) && shape !== undefined ? { shape } : {}) };
    const [part, key] = item === undefined ? ['both', id] as const : this.keyOf(item, this.airborne);
    this.design = { ...this.design, [part]: { ...this.design[part], [key]: place } };
    if (item !== undefined) this.wear(item);
    this.refresh();
  }

  /** The whole of it as it is now, under a name. */
  now(name = this.design.name): Design {
    return { ...this.design, name: cleanName(name) };
  }

  /** The same as text, to copy or to put in a file. */
  text(name?: string): string {
    return designText(this.now(name), measureGlass());
  }

  /** Wear another design, and keep it. */
  use(design: Design): void {
    this.design = design;
    this.settle();
    this.write();
    this.dress();
  }

  keep(): void {
    // Buttons that stand together hold on to the same corner, so that they do on any screen.
    if (Object.keys(this.design[this.airborne]).length > 0) this.design = { ...this.design, [this.airborne]: anchored(this.design[this.airborne], this.glass) };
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
    this.settle();
    this.dress();
  }

  private write(): void {
    try {
      // Only what was moved: the rest follows the game's own places if those ever change.
      localStorage.setItem(KEY, JSON.stringify({ dominionHud: this.design.measure ?? VERSION, ...this.design }));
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
    const { style, dataset } = item.element, { opacity } = this.look(item.id);
    // What dims a button for a while (`controls.css`) goes by this too.
    style.setProperty('--see', opacity === undefined ? '' : String(opacity));
    if (item.own === true) return;
    const place = this.get(item.id);
    if (!isButton(item) && place !== undefined) dataset.side = place.from.startsWith('left') ? 'left' : 'right';
    if (hasShape(item)) {
      const shape: Shape = place?.shape ?? 'circle';
      dataset.shape = shape;
      style.width = `${BUTTON[shape].w}px`;
      style.height = `${BUTTON[shape].h}px`;
    }
    if (place === undefined) {
      for (const k of PINNED) style[k] = '';
      return;
    }
    const usual = this.design.both[item.id] === undefined ? this.usual.both[item.id] : undefined;
    style.position = 'fixed';
    style.margin = '0';
    if (!isButton(item) && usual?.edge !== undefined) {
      // Held by its edges: it can grow away from them.
      const { from, x, y } = usual, isLeft = from.startsWith('left');
      style.left = isLeft ? `${x.toFixed(2)}px` : 'auto';
      style.right = isLeft ? 'auto' : `${x.toFixed(2)}px`;
      style.top = `${y.toFixed(2)}px`;
      style.bottom = 'auto';
      style.transform = 'none';
      return;
    }
    const { x, y } = pointOf(place, this.glass);
    style.left = `${clamp(x, EDGE, this.glass.wide - EDGE).toFixed(2)}px`;
    style.top = `${clamp(y, EDGE, this.glass.high - EDGE).toFixed(2)}px`;
    style.right = style.bottom = 'auto';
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

/** One of the buttons, with a place in each layout. */
export const isButton = (item: Movable): boolean => item.air !== undefined || item.airOnly === true || item.groundOnly === true;
/** One of those that can be a circle or a hexagon. */
export const hasShape = (item: Movable): boolean => isButton(item) && boxOf(item.id) === undefined;
