/**
 * EDIT CONTROLS: move and resize everything on the screen, as in Galaxy
 * Defenders: Motherlands. Settings → Edit controls.
 *
 * TWO TABS. The buttons have one layout for on the ground and another for in the
 * air, and the tab says which is on the screen. The rest has one place for both;
 * while one of those is held, the other layout's buttons show faintly, because it
 * can't stand there either.
 *
 * Drag a control to move it. Tap one to pick it, then the slider makes it bigger
 * or smaller and, for a button, the three shapes change it. With nothing picked,
 * both are for all the buttons of the tab at once. Designs saves, loads and shares
 * the whole of it (`Shelf.ts`), and Reset puts everything back where the game puts
 * it. Every change is kept on this phone at once (`layout.ts`).
 *
 * A sheet lies over the whole screen and takes every touch, so nothing under it
 * reacts. Over each control is an outline, and the outline is what is dragged.
 *
 * NOTHING ENDS UP ON TOP OF ANYTHING ELSE, or under the notch, or off the screen.
 * While it is dragged a control goes where the finger goes, and its outline is red
 * where it can't stay. Let go there, it slides to the nearest place that is free.
 * One that is made bigger makes itself room the same way, and stops growing when
 * there is none. A hexagon near another of its kind clicks into place beside it.
 */
import { BUTTON, LARGEST, SMALLEST, type Mode } from './design';
import { measureGlass } from './glass';
import { FACES, ICONS } from './icons';
import { isButton, type LayoutBox, type Movable } from './layout';
import { freeSpot, grown, inside, nested, onTop, SHAPES, type Room, type Shape, type Spot } from './room';
import { Shelf } from './Shelf';

/** A press that moves less than this, points, is a tap. */
const SLOP = 6;
/** An outline is never smaller than this, points, however small what is under it. */
const LEAST = 32;
/** Where the bar can stand. It begins in the middle, where no control is. */
const PLACES = ['', 'is-high', 'is-low'] as const;
const SHAPE_NAMES: Readonly<Record<Shape, string>> = { circle: 'Circle', hexagon: 'Hexagon, point up', 'hexagon-flat': 'Hexagon, flat side up' };

export class LayoutEditor {
  readonly element = document.createElement('div');
  private readonly bar = document.createElement('div');
  private readonly name: HTMLElement;
  private readonly slider: HTMLInputElement;
  private readonly percent: HTMLElement;
  private readonly outlines = new Map<string, HTMLElement>();
  private readonly ghosts: HTMLElement[] = [];
  private shelf: Shelf | null = null;
  private readonly offLayout: () => void;
  private picked: Movable | null = null;
  private place = 0;

  constructor(private readonly layout: LayoutBox, private readonly onDone: () => void) {
    const { element, bar } = this;
    element.className = 'arrange';
    bar.className = 'arrange-bar';
    bar.innerHTML = `
      <div role="tablist"><button type="button" role="tab" class="arrange-mode" data-mode="ground">On the ground</button><button type="button" role="tab" class="arrange-mode" data-mode="air">In the air</button><button type="button" class="arrange-side" aria-label="Move this bar out of the way">⇅</button></div>
      <div><strong></strong>${SHAPES.map((s) => `<button type="button" class="arrange-shape" data-pick="${s}" aria-label="${SHAPE_NAMES[s]}">${ICONS[s]}</button>`).join('')}</div>
      <div><output></output><input type="range" min="${SMALLEST * 100}" max="${LARGEST * 100}" step="5" aria-label="Size"><button type="button" class="arrange-reset">Reset</button><button type="button" class="arrange-designs">Designs</button><button type="button" class="arrange-done">Done</button></div>`;
    const find = <E extends HTMLElement>(what: string): E => bar.querySelector(what) as E;
    this.name = find('strong');
    this.slider = find('input');
    this.percent = find('output');
    element.append(bar);
    this.slider.addEventListener('input', () => this.resize(Number(this.slider.value) / 100));
    this.slider.addEventListener('change', () => {
      layout.keep();
      this.pick(this.picked);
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
    this.turn(this.layout.mode);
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
    return isButton(item) ? this.layout.get(item.id)?.shape ?? 'circle' : undefined;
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

  /** What hangs out under its box, points. */
  private hung(item: Movable, size: number): number {
    return (item.hangs ?? 0) * size;
  }

  private room(): Room {
    const g = measureGlass();
    return { left: g.left, top: g.top, right: g.wide - g.right, bottom: g.high - g.bottom };
  }

  /** What it may not stand on. One that has a single place for both layouts keeps clear of the other's buttons too. */
  private others(...items: Movable[]): Spot[] {
    const seen = this.layout.items.filter((o) => !items.includes(o) && !o.element.hidden).map((o) => this.spotOf(o)).filter((s) => s.w > 0);
    return items.every(isButton) ? seen : [...seen, ...this.layout.spots(this.otherMode)];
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

  /** The slider and the shapes say how it really is. */
  private say(): void {
    const { picked, buttons } = this;
    const size = Math.round((picked === null ? Math.max(...buttons.map((b) => this.sizeOf(b))) : this.sizeOf(picked)) * 100);
    this.slider.value = String(size);
    this.percent.textContent = `${size}%`;
    const worn = new Set((picked === null ? buttons : [picked]).map((b) => this.shapeOf(b)));
    for (const b of this.bar.querySelectorAll<HTMLButtonElement>('.arrange-shape')) {
      b.disabled = picked !== null && !isButton(picked);
      b.setAttribute('aria-pressed', String(worn.size === 1 && worn.has(b.dataset.pick as Shape)));
    }
  }

  private resize(size: number): void {
    const { picked } = this;
    if (picked === null) this.resizeAll(size);
    else {
      const now = this.spotOf(picked), by = size / this.sizeOf(picked);
      const at = freeSpot({ ...now, w: now.w * by, h: now.h * by }, this.others(picked), this.room());
      if (at !== null) this.put(picked, at, size);
    }
    // Nowhere it would fit as big as that: the words say what it really is.
    this.percent.textContent = `${Math.round((picked === null ? Math.max(...this.buttons.map((b) => this.sizeOf(b))) : this.sizeOf(picked)) * 100)}%`;
  }

  /** The whole of the pattern bigger or smaller, by the corner it stands in. All of it or nothing. */
  private resizeAll(size: number): void {
    const { buttons } = this, sizes = buttons.map((b) => this.sizeOf(b));
    const by = Math.max(size / Math.max(...sizes), SMALLEST / Math.min(...sizes));
    const now = buttons.map((b) => this.spotOf(b)), others = this.others(...buttons), room = this.room();
    const mean = (of: (s: Spot) => number): number => now.reduce((sum, s) => sum + of(s), 0) / now.length;
    const toward = (v: number, low: number, high: number): number => (v < low + (high - low) / 3 ? -1 : v > high - (high - low) / 3 ? 1 : 0);
    const spots = grown(now, by, toward(mean((s) => s.x), room.left, room.right), toward(mean((s) => s.y), room.top, room.bottom));
    const fits = spots.every((s, i) => {
      const at = inside(s, room);
      return Math.abs(at.x - s.x) < 0.5 && Math.abs(at.y - s.y) < 0.5 && ![...others, ...spots.slice(i + 1)].some((o) => onTop(s, o));
    });
    if (fits) buttons.forEach((b, i) => this.put(b, spots[i], sizes[i] * by));
  }

  /** Another shape, for the one that is picked or for all of them. One that no longer fits where it was makes itself room. */
  private reshape(shape: Shape): void {
    const { picked, layout } = this;
    for (const item of picked === null ? this.buttons : [picked]) {
      const size = this.sizeOf(item), { w, h } = BUTTON[shape];
      const at = freeSpot({ ...this.spotOf(item), w: w * size, h: h * size, shape }, this.others(item), this.room());
      if (at !== null) this.put(item, at, size, shape);
    }
    layout.keep();
    this.say();
  }

  /** Show the other layout's buttons, or put them away. */
  private haunt(on: boolean): void {
    for (const ghost of this.ghosts.splice(0)) ghost.remove();
    if (!on) return;
    const seen = this.layout.spots(this.layout.mode);
    for (const spot of this.layout.spots(this.otherMode)) {
      const { x, y, w, h, shape, label } = spot;
      const ghost = document.createElement('div');
      ghost.className = 'arrange-ghost';
      ghost.dataset.shape = shape;
      ghost.innerHTML = `${FACES}<span></span>`;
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
    if (isButton(item)) outline.innerHTML = FACES;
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
      const others = this.others(item), room = this.room();
      const at = inside({ ...from.at, x: from.at.x + dx, y: from.at.y + dy }, room);
      const to = nested(at, others, room) ?? at;
      this.put(item, to, this.sizeOf(item));
      outline.classList.toggle('is-blocked', others.some((o) => onTop(to, o)));
    });
    const end = (e: PointerEvent): void => {
      if (from === null || e.pointerId !== from.id) return;
      if (from.moving) {
        this.put(item, freeSpot(this.spotOf(item), this.others(item), this.room()) ?? from.at, this.sizeOf(item));
        this.layout.keep();
      }
      outline.classList.remove('is-blocked');
      from = null;
    };
    outline.addEventListener('pointerup', end);
    outline.addEventListener('pointercancel', end);
  }

  /** Lay every outline over its control. */
  private readonly trace = (): void => {
    for (const item of this.layout.items) {
      const outline = this.outlines.get(item.id);
      if (outline === undefined) continue;
      outline.hidden = item.element.hidden;
      const shape = this.shapeOf(item);
      if (shape !== undefined) outline.dataset.shape = shape;
      const at = this.spotOf(item), w = Math.max(LEAST, at.w), h = Math.max(LEAST, at.h);
      outline.style.width = `${w}px`;
      outline.style.height = `${h}px`;
      outline.style.transform = `translate(${at.x - w / 2}px, ${at.y - h / 2}px)`;
    }
  };
}
