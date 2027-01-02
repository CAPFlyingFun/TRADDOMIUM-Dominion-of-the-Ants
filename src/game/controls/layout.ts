/**
 * WHERE THE PLAYER HAS PUT THE CONTROLS, how big, and in what shape. Kept on this
 * phone. What a design is made of is in `design.ts`; this puts it on the page.
 *
 * Whatever nobody has moved stands where `places.ts` puts it on this screen, and goes out of the way of the camera by itself when the phone is
 * turned round (`measure`). What she has put somewhere stays there. The buttons have another place in the air than on the ground (`turn`).
 *
 * THERE IS A DESIGN FOR EACH CREATURE the player moves (Joshua and ChatGPT, 2026-12-31). Her ant has one, whatever species and caste, on her feet and on her wings. An animal wears hers until
 * something is moved while the player is that animal. What she had up to v3.0.110 is brought along (`bring.ts`) and stays where it was kept, so that an older version of the game still finds it.
 *
 * Each control is handed in once by whoever made it (`track`) and is put in its
 * place here. The stick puts itself in its place (`own`), because it has to know
 * where it rests. `LayoutEditor.ts` is the screen that moves them.
 */
import { ANT } from '../hotbar/sets';
import { bare, brought, isFromBefore, ungripped, type Before } from './bring';
import { anchored, BUTTON, cleanLook, cleanName, cornerOf, designText, LARGEST, measured, mirrored, pointOf, readDesign, SMALLEST, whole, written, type Design, type Look, type Mode, type Placement, type Point } from './design';
import { measureGlass, measureMissing, type Glass } from './glass';
import { boxOf, freed, middleOf, placesFor, showsLow, type Kit, type Usual, type UsualPlaces } from './places';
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
}

/** What it has to know to put everything in its place: whether her wings carry her, what she plays with, whom she moves, and what screen she says this is. */
export interface Fit extends Kit {
  readonly screen: string;
  readonly creature: string;
}

/** All of the designs. What they were kept under until v3.0.119, with a button for Grip in them, and what there was until v3.0.110, one for everything: only read, so that an older version of the game still finds its own. */
const KEY = 'dominion.layouts.2', LATELY = 'dominion.layouts', BEFORE = 'dominion.hud';
/** Until v3.0.17: one layout, by shares of the screen. */
const OLD_KEY = 'dominion.layout';
const OLD_BUTTONS: Readonly<Record<string, Partial<Record<Mode, string>>>> = { rise: { ground: 'fly', air: 'up' }, jump: { ground: 'hop', air: 'down' }, land: { air: 'land' } };
/** Nothing's middle may be nearer the edge of the glass than this, points, on any screen: it can always be caught again. */
const EDGE = 8;

/** What the chat's button is kept under. */
const CHAT = 'chat';

const nothingMoved = (): Design => ({ name: '', both: {}, ground: {}, air: {} });
/** So many creatures at the most, by names like these. */
const MOST = 40, NAME = /^[a-z][a-z0-9-]{0,40}$/;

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

const stored = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};

/** All that is kept there. Null: nothing. */
function load(key: string): Record<string, Design> | null {
  const raw = stored(key);
  if (typeof raw !== 'object' || raw === null) return null;
  return Object.fromEntries(Object.entries(raw).slice(0, MOST).filter(([name]) => NAME.test(name)).flatMap(([name, own]) => {
    const design = readDesign(own);
    return design === null ? [] : [[name, design]];
  }));
}

const PINNED = ['position', 'left', 'top', 'right', 'bottom', 'margin', 'transform'] as const;

export class LayoutBox {
  private readonly designs: Record<string, Design>;
  /** The one from up to v3.0.110, until the glass is known on which it is brought along. */
  private old: Design | null;
  private design: Design;
  /** What is there was kept by v3.0.119 or before, and is still to be written down without its button for Grip. */
  private lately: boolean;
  /** Whom that is for. */
  private wearer: string = ANT;
  private airborne: Mode = 'ground';
  private fitted: Fit = { wings: false, screen: 'auto', creature: ANT };
  /** Somebody has said what she is. Until then nothing is written down. */
  private suited = false;
  /** What she had moved was brought along just now, and there is a new Standard she hasn't seen. */
  brings = false;
  /** Where everything goes that hasn't been moved, and what that was worked out for. */
  private usual: UsualPlaces = { both: {}, ground: {}, air: {} };
  private settledFor = '';
  private glass: Glass = whole({ wide: 0, high: 0 });
  private readonly tracked = new Map<string, Movable>();
  private readonly listeners = new Set<() => void>();

  /** `before`: what she had on the big button up to v3.0.110, and whether she had one for each thing. */
  constructor(private readonly before: () => Before = () => ({})) {
    const now = load(KEY), kept = now ?? load(LATELY);
    this.lately = now === null && kept !== null;
    // An animal never had that button.
    this.designs = Object.fromEntries(Object.entries(kept ?? {}).map(([name, own]) => [name, name === ANT ? own : bare(own)]));
    this.old = kept !== null ? null : readDesign(stored(BEFORE)) ?? fromShares(stored(OLD_KEY));
    this.design = this.own();
    this.settle();
  }

  /** What whoever the player moves has on: its own, or else her ant's. */
  private own(): Design {
    const { designs, wearer, fitted } = this, hers = designs[ANT] ?? nothingMoved();
    // One that flies has its buttons where all of those have them. Where she has put an ant's says nothing about that.
    return designs[wearer] ?? (fitted.flier === true && fitted.creature === wearer ? { ...hers, ground: {}, air: {} } : hers);
  }

  /** Every control there is, in the order they were handed in. */
  get items(): readonly Movable[] {
    return [...this.tracked.values()];
  }

  /** Which of the two button layouts is on the page. */
  get mode(): Mode {
    return this.airborne;
  }

  /** For the left hand. */
  get left(): boolean {
    return this.design.left === true;
  }

  /** How she is stands at the bottom, in one block with the hotbar (`isLow` in `design.ts`), and there is room for it. */
  get low(): boolean {
    return showsLow(this.design, this.glass.wide);
  }

  get fit(): Fit {
    return this.fitted;
  }

  /** Somebody else, or another screen: everything goes where it belongs then. Once a frame is not too often. */
  suit(fit: Fit): void {
    const { wings, grown = false, keys = false, flier = false, screen, creature } = this.fitted;
    if (this.suited && fit.wings === wings && (fit.keys ?? false) === keys && (fit.grown ?? false) === grown && (fit.flier ?? false) === flier && fit.screen === screen && fit.creature === creature) return;
    this.fitted = { ...fit };
    this.suited = true;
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
    if (fitted.creature !== this.wearer) {
      this.wearer = fitted.creature;
      this.design = this.own();
    }
    // A design from before is brought along on the glass it is worn on. Under the cover, before the phone is on its side, that isn't known yet.
    if (this.old !== null && glass.wide >= glass.high) {
      const design = brought(this.old, glass, missing, fitted, this.before());
      if (this.wearer === ANT || this.designs[this.wearer] === undefined) this.design = design;
      if (this.suited) {
        this.old = null;
        this.designs[ANT] = design;
        this.brings = design.free === true;
        this.save();
      }
    }
    if (this.lately && this.suited && glass.wide >= glass.high) {
      const hers = this.designs[ANT], isWorn = hers !== undefined && this.design === hers;
      this.lately = false;
      if (hers !== undefined) this.designs[ANT] = ungripped(hers, glass, missing, { ...fitted, flier: false });
      if (isWorn) this.design = this.designs[ANT];
      this.save();
    }
    this.usual = placesFor(this.design, glass, missing, fitted);
    // How far the camera reaches in from the left, for what the style sheet puts in its place.
    document.documentElement.style.setProperty('--cam-l', `${missing.hole !== null && missing.hole.left < glass.wide / 2 ? missing.hole.right : 0}px`);
    return true;
  }

  /** Put the buttons where they are in this mode. */
  turn(mode: Mode): void {
    if (mode === this.airborne) return;
    this.airborne = mode;
    // One moved on the ground and not in the air is up there where it is down here.
    this.settle();
    for (const item of this.items) if (isButton(item)) this.wear(item);
  }

  /** What a control is called in this mode, and what its place is kept under. */
  called(item: Movable, mode = this.airborne): { readonly id: string; readonly label: string } {
    const { id, label } = mode === 'air' && item.air !== undefined ? item.air : item;
    return { id, label: this.names(item.id, mode) ?? label };
  }

  /** What a button is called for whoever the player moves, if that is something else. Null: it isn't. */
  names: (id: string, mode: Mode) => string | null = () => null;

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
    const was = this.look(id), turned = (look.upright === true) !== (was.upright === true) || (look.double === true) !== (was.double === true), looks = { ...this.design.looks, [id]: cleanLook(look) };
    this.design = { ...this.design, looks };
    if (turned) {
      // One row needs another place than two.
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
    if (this.design.free === true) return;
    const glass = measureGlass();
    this.design = freed(this.design, glass, measureMissing(glass, this.fitted.screen), this.fitted);
    this.settle();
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

  /** What came with her wings has found itself a free place as well (`places.ts`), and stays in it once she moves something with that before her eyes, though it be right on top of it. */
  private holdsWings(moved: string): void {
    const { airborne: mode, fitted, usual } = this, id = mode === 'air' ? 'land' : 'fly', at = usual[mode][id];
    if (fitted.wings && id !== moved && this.design[mode][id] === undefined && at !== undefined) this.design = { ...this.design, [mode]: { ...this.design[mode], [id]: at } };
  }

  /** Put one somewhere, in points of this screen. Written down only by `keep`: a drag makes many places. */
  put(id: string, at: Point, size: number, shape = this.get(id)?.shape): void {
    this.free();
    this.holdsChat(id);
    this.holdsWings(id);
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
    const glass = measureGlass();
    this.design = isFromBefore(design) ? brought(design, glass, measureMissing(glass, this.fitted.screen), this.fitted, this.before()) : design;
    this.settle();
    this.write();
    this.dress();
  }

  keep(): void {
    // Buttons that stand together hold on to the same corner, so that they do on any screen.
    if (Object.keys(this.design[this.airborne]).length > 0) this.design = { ...this.design, [this.airborne]: anchored(this.design[this.airborne], this.glass) };
    this.write();
  }

  /** Everything back where the game puts it, or, of an animal, as her ant has it. */
  reset(): void {
    delete this.designs[this.wearer];
    this.design = this.own();
    this.save();
    this.settle();
    this.dress();
  }

  private write(): void {
    this.designs[this.wearer] = this.design;
    this.save();
  }

  private save(): void {
    try {
      // Only what was moved: the rest follows the game's own places if those ever change.
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(this.designs).map(([name, own]) => [name, written(bare(own))]))));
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
