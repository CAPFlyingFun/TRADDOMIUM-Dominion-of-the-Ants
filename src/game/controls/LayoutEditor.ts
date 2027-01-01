/**
 * EDIT CONTROLS: move and resize everything on the screen, as in Galaxy
 * Defenders: Motherlands. Settings → Edit controls.
 *
 * WHAT IS CHANGED IS THE DESIGN THAT IS ON THE SCREEN: of whoever the player moves.
 *
 * TWO TABS. The buttons have one layout for on the ground and another for in the
 * air, and the tab says which is on the screen. The rest has one place for both;
 * while one of those is held, the other layout's buttons show faintly, so that it
 * can be kept clear of them too.
 *
 * Drag a control to move it. Tap one to pick it, then the sliders make it bigger
 * or smaller and more or less to be seen, and, for a button, the three shapes change it. The hotbar
 * can stand upright or in two rows and do without its words instead, and from there one gets to what lies in its slots (`Arranger.ts`). With nothing picked,
 * all of it is for all the buttons of the tab at once. Left-handed puts what the thumbs have on the other side. Designs saves, loads and shares
 * the whole of it (`Shelf.ts`), and Reset puts everything back where the game puts
 * it. Every change is kept on this phone at once (`layout.ts`).
 *
 * A sheet lies over the whole screen and takes every touch, so nothing under it
 * reacts. Over each control is an outline, and the outline is what is dragged.
 *
 * THE WHOLE OF THE GLASS IS HERS, to its edges and over the camera too: that is drawn as a faint outline, so that she sees what she covers with it
 * (Joshua, 2026-12-26). Anything can stand anywhere, on top of something else too (2026-12-27: "remove all the collisions between boxes"), only not off
 * the screen. The smaller of two that lie on each other is the one a finger gets.
 *
 * GRID, a button in the bar: what is dragged goes from line to line, and a hexagon near another of its kind clicks into place beside it. Off, it goes
 * wherever the finger does.
 *
 * WHAT SHE SEES IS WHAT SHE GETS. Every piece shows what it says or does just now, and one with nothing to say is an empty outline with its name in it.
 * Examples, the other button, puts something in all of them. The outline goes round all that is seen of a piece, but what is moved is its box, which stays
 * the same whatever is in it (`Movable.spills`).
 */
import { BUTTON, FAINTEST, LARGEST, SMALLEST, type Look, type Mode } from './design';
import { measureGlass, measureMissing } from './glass';
import { FACES, ICONS } from './icons';
import { hasShape, isButton, type LayoutBox, type Movable } from './layout';
import { GRID, grown, inside, nested, onGrid, onTop, SHAPES, type Room, type Shape, type Spot } from './room';
import { Shelf } from './Shelf';

/** A press that moves less than this, points, is a tap. */
const SLOP = 6;
/** An outline is never smaller than this, points, however small what is under it. */
const LEAST = 32;
/** Where the bar can stand. It begins in the middle, where no control is. */
const PLACES = ['', 'is-high', 'is-low'] as const;
const SHAPE_NAMES: Readonly<Record<Shape, string>> = { circle: 'Circle', hexagon: 'Hexagon, point up', 'hexagon-flat': 'Hexagon, flat side up' };

/** Which of the two buttons are on, kept on this phone. */
const KEY = 'dominion.arrange';
interface Ways {
  readonly grid: boolean;
  readonly examples: boolean;
}
function readWays(): Ways {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Ways> | null;
    return { grid: raw?.grid !== false, examples: raw?.examples === true };
  } catch {
    return { grid: true, examples: false };
  }
}

type Turned = 'double' | 'upright' | 'bare';

export class LayoutEditor {
  readonly element = document.createElement('div');
  private readonly bar = document.createElement('div');
  private readonly name: HTMLElement;
  private readonly slider: HTMLInputElement;
  private readonly percent: HTMLElement;
  private readonly fade: HTMLInputElement;
  private readonly faded: HTMLElement;
  private readonly camera = document.createElement('div');
  private readonly outlines = new Map<string, HTMLElement>();
  private readonly ghosts: HTMLElement[] = [];
  private shelf: Shelf | null = null;
  private readonly offLayout: () => void;
  private picked: Movable | null = null;
  private place = 0;
  private ways = readWays();

  /** `onExamples`: whether there is to be something in every piece. `onSlots`: she wants to change what lies in the hotbar. Left out: that can only be done in the game. */
  constructor(private readonly layout: LayoutBox, private readonly onDone: () => void, private readonly onExamples: (on: boolean) => void = () => undefined, private readonly onSlots: (() => void) | null = null) {
    const { element, bar } = this;
    element.className = 'arrange';
    bar.className = 'arrange-bar';
    bar.innerHTML = `
      <div role="tablist"><button type="button" role="tab" class="arrange-mode" data-mode="ground">On the ground</button><button type="button" role="tab" class="arrange-mode" data-mode="air">In the air</button><button type="button" class="arrange-way" data-way="grid">Grid</button><button type="button" class="arrange-way" data-way="examples">Examples</button><button type="button" class="arrange-side" aria-label="Move this bar out of the way">⇅</button></div>
      <div><strong></strong>${SHAPES.map((s) => `<button type="button" class="arrange-shape" data-pick="${s}" aria-label="${SHAPE_NAMES[s]}">${ICONS[s]}</button>`).join('')}<button type="button" class="arrange-look" data-look="double">Two rows</button><button type="button" class="arrange-look" data-look="upright">Upright</button><button type="button" class="arrange-look" data-look="bare">No words</button><button type="button" class="arrange-slots">Slots</button></div>
      <div class="arrange-slides"><label>Size<input class="arrange-size" type="range" min="${SMALLEST * 100}" max="${LARGEST * 100}" step="5" aria-label="Size"><output></output></label><label>Opacity<input class="arrange-fade" type="range" min="${FAINTEST * 100}" max="100" step="5" aria-label="Opacity"><output></output></label></div>
      <div><button type="button" class="arrange-hand">Left-handed</button><button type="button" class="arrange-reset">Reset</button><button type="button" class="arrange-designs">Designs</button><button type="button" class="arrange-done">Done</button></div>`;
    const find = <E extends HTMLElement>(what: string): E => bar.querySelector(what) as E;
    this.name = find('strong');
    this.slider = find('.arrange-size');
    this.percent = find('.arrange-size + output');
    this.fade = find('.arrange-fade');
    this.faded = find('.arrange-fade + output');
    this.camera.className = 'arrange-camera';
    element.append(this.camera, bar);
    this.slider.addEventListener('input', () => this.resize(Number(this.slider.value) / 100));
    this.slider.addEventListener('change', () => {
      layout.keep();
      this.pick(this.picked);
    });
    this.fade.addEventListener('input', () => this.see(Number(this.fade.value) / 100));
    this.fade.addEventListener('change', () => layout.keep());
    for (const b of bar.querySelectorAll<HTMLElement>('.arrange-look')) b.addEventListener('click', () => this.turnLook(b.dataset.look as Turned));
    find('.arrange-slots').addEventListener('click', () => this.onSlots?.());
    for (const b of bar.querySelectorAll<HTMLElement>('.arrange-way')) b.addEventListener('click', () => this.turnWay(b.dataset.way as keyof Ways));
    find('.arrange-hand').addEventListener('click', () => {
      layout.turnHand();
      this.pick(null);
    });
    for (const b of bar.querySelectorAll<HTMLElement>('.arrange-shape')) b.addEventListener('click', () => this.reshape(b.dataset.pick as Shape));
    for (const b of bar.querySelectorAll<HTMLElement>('.arrange-mode')) b.addEventListener('click', () => this.turn(b.dataset.mode as Mode));
    find('.arrange-reset').addEventListener('click', () => {
      layout.reset();
      this.pick(null);
    });
    find('.arrange-designs').addEventListener('click', () => this.browse());
    find('.arrange-side').addEventListener('click', () => {
      this.place = (this.place + 1) % PLACES.length;
      bar.className = `arrange-bar ${PLACES[this.place]}`;
    });
    find('.arrange-done').addEventListener('click', () => this.onDone());
    // The screen itself, between the controls: nothing is picked.
    element.addEventListener('pointerdown', (e) => {
      if (e.target === element) this.pick(null);
    });
    window.addEventListener('resize', this.trace);
    this.offLayout = layout.onChange(this.trace);
  }

  /** Once it is on the page and every control is showing. */
  open(): void {
    for (const item of this.layout.items) this.outline(item);
    this.onExamples(this.ways.examples);
    this.sayWays();
    this.turn(this.layout.mode);
  }

  private turnWay(what: keyof Ways): void {
    this.ways = { ...this.ways, [what]: !this.ways[what] };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.ways));
    } catch {
      // It holds until the game is closed.
    }
    if (what === 'examples') this.onExamples(this.ways.examples);
    this.sayWays();
    this.layout.refresh();
  }

  private sayWays(): void {
    for (const b of this.bar.querySelectorAll<HTMLElement>('.arrange-way')) b.setAttribute('aria-pressed', String(this.ways[b.dataset.way as keyof Ways]));
    this.element.classList.toggle('has-grid', this.ways.grid);
  }

  /** One step back. False when there was nothing open here to close. */
  back(): boolean {
    if (this.shelf === null) return false;
    this.shelf.dispose();
    this.shelf = null;
    this.bar.hidden = false;
    this.turn(this.layout.mode);
    return true;
  }

  dispose(): void {
    window.removeEventListener('resize', this.trace);
    this.offLayout();
    this.shelf?.dispose();
    this.element.remove();
  }

  private browse(): void {
    if (this.shelf !== null) return;
    this.pick(null);
    this.bar.hidden = true;
    this.shelf = new Shelf(this.layout, () => this.back());
    this.element.append(this.shelf.element);
  }

  /** The other layout, on the screen and to be changed. */
  private turn(mode: Mode): void {
    this.layout.turn(mode);
    this.layout.refresh();
    for (const b of this.bar.querySelectorAll<HTMLElement>('.arrange-mode')) b.setAttribute('aria-selected', String(b.dataset.mode === mode));
    this.pick(null);
  }

  private sizeOf(item: Movable): number {
    return this.layout.get(item.id)?.size ?? item.size ?? 1;
  }

  private shapeOf(item: Movable): Shape | undefined {
    return hasShape(item) ? this.layout.get(item.id)?.shape ?? 'circle' : undefined;
  }

  /** The buttons of this tab. */
  private get buttons(): Movable[] {
    return this.layout.items.filter((i) => isButton(i) && !i.element.hidden);
  }

  /** Where a control is now, read off the page: that is where it really is, even if it was asked to go farther. */
  private spotOf(item: Movable): Spot {
    const box = item.element.getBoundingClientRect(), high = box.height + this.hung(item, this.sizeOf(item));
    return { x: box.left + box.width / 2, y: box.top + high / 2, w: box.width, h: high, shape: this.shapeOf(item) };
  }

  /** All that is seen of it: its box, or more where something in it is bigger. */
  private seen(item: Movable): Spot {
    const spot = this.spotOf(item);
    if (item.spills !== true) return spot;
    let left = spot.x - spot.w / 2, top = spot.y - spot.h / 2, right = left + spot.w, bottom = top + spot.h;
    for (const child of item.element.children) {
      const box = child.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      left = Math.min(left, box.left);
      top = Math.min(top, box.top);
      right = Math.max(right, box.right);
      bottom = Math.max(bottom, box.bottom);
    }
    return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top };
  }

  /** It has nothing to say or to do just now: only its outline shows where it would be. */
  private isEmpty({ element, spills }: Movable): boolean {
    return element.classList.contains('is-absent') || (spills === true && ![...element.children].some((c) => !(c as HTMLElement).hidden && c.textContent !== ''));
  }

  /** What hangs out under its box, points. */
  private hung(item: Movable, size: number): number {
    return (item.hangs?.() ?? 0) * size;
  }

  private room(): Room {
    const { wide, high } = measureGlass();
    return { left: 0, top: 0, right: wide, bottom: high };
  }

  /** The buttons of the other layout. There is none for who can't fly. */
  private elsewhere(): ReturnType<LayoutBox['spots']> {
    return !this.layout.fit.wings ? [] : this.layout.spots(this.otherMode);
  }

  private get otherMode(): Mode {
    return this.layout.mode === 'air' ? 'ground' : 'air';
  }

  private put(item: Movable, at: Spot, size: number, shape = this.shapeOf(item)): void {
    this.layout.put(item.id, { x: at.x, y: at.y - this.hung(item, size) / 2 }, size, shape);
  }

  private pick(item: Movable | null): void {
    this.picked = item;
    this.name.textContent = item === null ? 'All buttons, or tap one' : this.layout.called(item).label;
    this.say();
    for (const [id, outline] of this.outlines) outline.classList.toggle('is-picked', id === item?.id);
    this.haunt(item !== null && !isButton(item));
  }

  /** The sliders, the shapes and the rest say how it really is. */
  private say(): void {
    const { picked, buttons, bar, layout } = this, asked = picked === null ? buttons : [picked];
    const size = Math.round((picked === null ? Math.max(...buttons.map((b) => this.sizeOf(b))) : this.sizeOf(picked)) * 100);
    this.slider.value = String(size);
    this.percent.textContent = `${size}%`;
    const seen = Math.round(Math.max(...asked.map((b) => layout.look(b.id).opacity ?? 1)) * 100);
    this.fade.value = String(seen);
    this.faded.textContent = `${seen}%`;
    const isBar = picked?.id === 'hotbar', worn = new Set(asked.filter(hasShape).map((b) => this.shapeOf(b)));
    for (const b of bar.querySelectorAll<HTMLButtonElement>('.arrange-shape')) {
      b.hidden = isBar;
      b.disabled = picked !== null && !hasShape(picked);
      b.setAttribute('aria-pressed', String(worn.size === 1 && worn.has(b.dataset.pick as Shape)));
    }
    for (const b of bar.querySelectorAll<HTMLButtonElement>('.arrange-look')) {
      b.hidden = !isBar;
      b.setAttribute('aria-pressed', String(layout.look('hotbar')[b.dataset.look as Turned] === true));
    }
    (bar.querySelector('.arrange-slots') as HTMLElement).hidden = !isBar || this.onSlots === null;
    bar.querySelector('.arrange-hand')?.setAttribute('aria-pressed', String(layout.left));
  }

  /** How well what is picked, or all of the buttons, is to be seen. */
  private see(opacity: number): void {
    for (const { id } of this.picked === null ? this.buttons : [this.picked]) this.layout.change(id, { ...this.layout.look(id), opacity });
    this.faded.textContent = `${Math.round(opacity * 100)}%`;
  }

  private turnLook(what: Turned): void {
    const { layout } = this, { [what]: was, ...others } = layout.look('hotbar'), rest: Look = others;
    // Two rows or two columns, not both.
    layout.change('hotbar', was === true ? rest : what === 'bare' ? { ...rest, bare: true } : { ...(rest.bare === true ? { bare: true } : {}), ...(rest.opacity === undefined ? {} : { opacity: rest.opacity }), [what]: true });
    layout.keep();
    this.say();
  }

  private resize(size: number): void {
    const { picked } = this;
    if (picked === null) this.resizeAll(size);
    else {
      const now = this.spotOf(picked), by = size / this.sizeOf(picked);
      this.put(picked, inside({ ...now, w: now.w * by, h: now.h * by }, this.room()), size);
    }
    this.percent.textContent = `${Math.round((picked === null ? Math.max(...this.buttons.map((b) => this.sizeOf(b))) : this.sizeOf(picked)) * 100)}%`;
  }

  /** The whole of the pattern bigger or smaller, by the corner it stands in. All of it or nothing: it stops where one of them would be off the glass. */
  private resizeAll(size: number): void {
    const { buttons } = this, sizes = buttons.map((b) => this.sizeOf(b));
    const by = Math.max(size / Math.max(...sizes), SMALLEST / Math.min(...sizes));
    const now = buttons.map((b) => this.spotOf(b)), room = this.room();
    const mean = (of: (s: Spot) => number): number => now.reduce((sum, s) => sum + of(s), 0) / now.length;
    const toward = (v: number, low: number, high: number): number => (v < low + (high - low) / 3 ? -1 : v > high - (high - low) / 3 ? 1 : 0);
    const spots = grown(now, by, toward(mean((s) => s.x), room.left, room.right), toward(mean((s) => s.y), room.top, room.bottom));
    const fits = spots.every((s) => {
      const at = inside(s, room);
      return Math.abs(at.x - s.x) < 0.5 && Math.abs(at.y - s.y) < 0.5;
    });
    if (fits) buttons.forEach((b, i) => this.put(b, spots[i], sizes[i] * by));
  }

  /** Another shape, for the one that is picked or for all of them. */
  private reshape(shape: Shape): void {
    const { picked, layout } = this;
    for (const item of (picked === null ? this.buttons : [picked]).filter(hasShape)) {
      const size = this.sizeOf(item), { w, h } = BUTTON[shape];
      this.put(item, inside({ ...this.spotOf(item), w: w * size, h: h * size, shape }, this.room()), size, shape);
    }
    layout.keep();
    this.say();
  }

  /** Where a control goes when the finger has it here. */
  private settled(item: Movable, at: Spot): Spot {
    const room = this.room(), on = inside(at, room);
    if (!this.ways.grid) return on;
    const others = hasShape(item) ? this.buttons.filter((o) => o !== item).map((o) => this.spotOf(o)) : [];
    return nested(on, others, room) ?? inside(onGrid(on, room), room);
  }

  /** Show the other layout's buttons, or put them away. */
  private haunt(on: boolean): void {
    for (const ghost of this.ghosts.splice(0)) ghost.remove();
    if (!on) return;
    const seen = this.layout.spots(this.layout.mode);
    for (const spot of this.elsewhere()) {
      const { x, y, w, h, shape, label } = spot;
      const ghost = document.createElement('div');
      ghost.className = 'arrange-ghost';
      if (shape !== undefined) ghost.dataset.shape = shape;
      ghost.innerHTML = `${shape === undefined ? '' : FACES}<span></span>`;
      // Under a button of this layout, two words would be on top of each other.
      if (!seen.some((s) => onTop(s, spot))) (ghost.querySelector('span') as HTMLElement).textContent = label;
      Object.assign(ghost.style, { width: `${w}px`, height: `${h}px`, transform: `translate(${x - w / 2}px, ${y - h / 2}px)` });
      this.element.prepend(ghost);
      this.ghosts.push(ghost);
    }
  }

  private outline(item: Movable): void {
    const outline = document.createElement('div');
    outline.className = 'arrange-item';
    outline.dataset.item = item.id;
    outline.append(Object.assign(document.createElement('span'), { className: 'arrange-name' }));
    if (hasShape(item)) outline.insertAdjacentHTML('afterbegin', FACES);
    this.element.insertBefore(outline, this.bar);
    this.outlines.set(item.id, outline);
    let from: { id: number; x: number; y: number; at: Spot; moving: boolean } | null = null;
    outline.addEventListener('pointerdown', (e) => {
      if (from !== null) return;
      outline.setPointerCapture?.(e.pointerId);
      from = { id: e.pointerId, x: e.clientX, y: e.clientY, at: this.spotOf(item), moving: false };
      this.pick(item);
    });
    outline.addEventListener('pointermove', (e) => {
      if (from === null || e.pointerId !== from.id) return;
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      if (!from.moving && Math.hypot(dx, dy) < SLOP) return;
      from.moving = true;
      this.element.classList.add('is-dragging');
      this.put(item, this.settled(item, { ...from.at, x: from.at.x + dx, y: from.at.y + dy }), this.sizeOf(item));
    });
    const end = (e: PointerEvent): void => {
      if (from === null || e.pointerId !== from.id) return;
      if (from.moving) this.layout.keep();
      this.element.classList.remove('is-dragging');
      from = null;
    };
    outline.addEventListener('pointerup', end);
    outline.addEventListener('pointercancel', end);
  }

  /** Lay every outline over its control. */
  private readonly trace = (): void => {
    const { hole } = measureMissing(measureGlass(), this.layout.fit.screen), { style } = this.camera;
    this.camera.hidden = hole === null;
    if (hole !== null) Object.assign(style, { left: `${hole.left}px`, top: `${hole.top}px`, width: `${hole.right - hole.left}px`, height: `${hole.bottom - hole.top}px` });
    // Without wings that carry her there is no layout for the air.
    const { wings } = this.layout.fit, tab = this.bar.querySelector<HTMLElement>('[data-mode="air"]');
    if (tab !== null) tab.hidden = !wings;
    const { wide, high } = measureGlass(), sizes: [HTMLElement, number][] = [];
    // One of the lines goes through the middle of the glass.
    this.element.style.setProperty('--grid', `${GRID}px`);
    this.element.style.setProperty('--grid-x', `${(wide / 2) % (GRID * 5)}px`);
    this.element.style.setProperty('--grid-y', `${(high / 2) % (GRID * 5)}px`);
    for (const item of this.layout.items) {
      const outline = this.outlines.get(item.id);
      if (outline === undefined) continue;
      outline.hidden = item.element.hidden;
      const shape = this.shapeOf(item);
      if (shape !== undefined) outline.dataset.shape = shape;
      const at = this.seen(item), w = Math.max(LEAST, at.w), h = Math.max(LEAST, at.h);
      outline.style.width = `${w}px`;
      outline.style.height = `${h}px`;
      outline.style.transform = `translate(${at.x - w / 2}px, ${at.y - h / 2}px)`;
      (outline.querySelector('.arrange-name') as HTMLElement).textContent = this.isEmpty(item) ? this.layout.called(item).label : '';
      sizes.push([outline, w * h]);
    }
    // Of two that lie on each other the smaller one is on top, or nobody could get hold of it.
    sizes.sort((a, b) => b[1] - a[1]).forEach(([outline], i) => {
      outline.style.zIndex = String(i + 1);
    });
  };
}
