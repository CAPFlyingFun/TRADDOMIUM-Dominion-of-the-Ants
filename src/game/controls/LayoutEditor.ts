/**
 * EDIT CONTROLS: move and resize everything on the screen, as in Galaxy
 * Defenders: Motherlands. Settings → Edit controls.
 *
 * Drag a control to move it. Tap one to pick it, then the slider makes it bigger
 * or smaller. Reset puts everything back where the game puts it. Every change is
 * kept on this phone at once (`layout.ts`).
 *
 * A sheet lies over the whole screen and takes every touch, so nothing under it
 * reacts. Over each control is an outline, and the outline is what is dragged.
 *
 * NOTHING ENDS UP ON TOP OF ANYTHING ELSE, or under the notch, or off the screen.
 * While it is dragged a control goes where the finger goes, and its outline is red
 * where it can't stay. Let go there, it slides to the nearest place that is free.
 * One that is made bigger makes itself room the same way, and stops growing when
 * there is none.
 */
import { measureGlass } from './glass';
import { LARGEST, SMALLEST, type LayoutBox, type Movable, type Placement } from './layout';
import { freeSpot, inside, onTop, type Room, type Spot } from './room';

/** A press that moves less than this, points, is a tap. */
const SLOP = 6;
/** An outline is never smaller than this, points, however small what is under it. */
const LEAST = 32;
/** Where the bar can stand. It begins in the middle, where no control is. */
const PLACES = ['', 'is-high', 'is-low'] as const;

export class LayoutEditor {
  readonly element = document.createElement('div');
  private readonly bar = document.createElement('div');
  private readonly name: HTMLElement;
  private readonly slider: HTMLInputElement;
  private readonly percent: HTMLElement;
  private readonly outlines = new Map<string, HTMLElement>();
  private picked: Movable | null = null;
  private place = 0;

  constructor(private readonly layout: LayoutBox, private readonly onDone: () => void) {
    const { element, bar } = this;
    element.className = 'arrange';
    bar.className = 'arrange-bar';
    bar.innerHTML = `
      <div><strong></strong><button type="button" class="arrange-side" aria-label="Move this bar out of the way">⇅</button><button type="button" class="arrange-done">Done</button></div>
      <div><output></output><input type="range" min="${SMALLEST * 100}" max="${LARGEST * 100}" step="5" aria-label="Size"><button type="button" class="arrange-reset">Reset</button></div>`;
    const find = <E extends HTMLElement>(what: string): E => bar.querySelector(what) as E;
    this.name = find('strong');
    this.slider = find('input');
    this.percent = find('output');
    element.append(bar);
    this.slider.addEventListener('input', () => this.resize(Number(this.slider.value) / 100));
    this.slider.addEventListener('change', () => {
      layout.keep();
      if (this.picked !== null) this.pick(this.picked);
    });
    find('.arrange-reset').addEventListener('click', () => {
      layout.reset();
      this.pick(null);
      this.trace();
    });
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
  }

  /** Once it is on the page and every control is showing. */
  open(): void {
    for (const item of this.layout.items) this.outline(item);
    this.pick(null);
    this.trace();
  }

  dispose(): void {
    window.removeEventListener('resize', this.trace);
    this.element.remove();
  }

  private sizeOf(item: Movable): number {
    return this.layout.get(item.id)?.size ?? item.size ?? 1;
  }

  /** Where a control is now, read off the page: that is where it really is, even if it was asked to go farther. */
  private spotOf(item: Movable): Spot {
    const box = item.element.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, w: box.width, h: box.height };
  }

  private room(): Room {
    const g = measureGlass();
    return { left: g.left, top: g.top, right: g.wide - g.right, bottom: g.high - g.bottom };
  }

  private others(item: Movable): Spot[] {
    return this.layout.items.filter((o) => o !== item).map((o) => this.spotOf(o)).filter((s) => s.w > 0);
  }

  private put(item: Movable, at: Spot, size: number): void {
    this.layout.put(item.id, { x: at.x / window.innerWidth, y: at.y / window.innerHeight, size } satisfies Placement);
    this.trace();
  }

  private pick(item: Movable | null): void {
    this.picked = item;
    this.name.textContent = item === null ? 'Drag to move, tap to resize' : item.label;
    this.slider.disabled = item === null;
    const size = Math.round((item === null ? 1 : this.sizeOf(item)) * 100);
    this.slider.value = String(size);
    this.percent.textContent = item === null ? 'Size' : `${size}%`;
    for (const [id, outline] of this.outlines) outline.classList.toggle('is-picked', id === item?.id);
  }

  private resize(size: number): void {
    const item = this.picked;
    if (item === null) return;
    const now = this.spotOf(item), grown = size / this.sizeOf(item);
    const at = freeSpot({ ...now, w: now.w * grown, h: now.h * grown }, this.others(item), this.room());
    if (at !== null) this.put(item, at, size);
    // Nowhere it would fit as big as that: the slider says what it really is.
    this.percent.textContent = `${Math.round(this.sizeOf(item) * 100)}%`;
  }

  private outline(item: Movable): void {
    const outline = document.createElement('div');
    outline.className = 'arrange-item';
    outline.dataset.item = item.id;
    const name = document.createElement('span');
    name.textContent = item.label;
    outline.append(name);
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
      const to = inside({ ...from.at, x: from.at.x + dx, y: from.at.y + dy }, this.room());
      this.put(item, to, this.sizeOf(item));
      outline.classList.toggle('is-blocked', this.others(item).some((o) => onTop(to, o)));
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
      const box = item.element.getBoundingClientRect();
      const w = Math.max(LEAST, box.width), h = Math.max(LEAST, box.height);
      outline.style.width = `${w}px`;
      outline.style.height = `${h}px`;
      outline.style.transform = `translate(${box.left + (box.width - w) / 2}px, ${box.top + (box.height - h) / 2}px)`;
    }
  };
}
