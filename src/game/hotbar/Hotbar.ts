/**
 * HER HOTBAR (`contract.ts`): what lies in which slot, kept on this phone with whatever else is hers (`app/shelf.ts`), so that another character has another one.
 *
 * It asks what she is, what she has equipped and when she last fought whenever it matters, and keeps none of that.
 *
 * Pure.
 */
import { isEquipped, isUnlocked, usableBy, type Equipped } from '../abilities/loadout';
import { isPressed, type AbilityId } from '../abilities/table';
import { looseShelf, type Shelf } from '../app/shelf';
import { FIGHT, type WorldSettings } from '../settings';
import { fromKept, isDeed, kept, readBar, swapped, withUse } from './bar';
import { DEED_IDS, SLOTS, type Bar, type HotbarBox, type NoChange, type PageId, type SlotUse } from './contract';

export interface HotbarOptions {
  /** What she keeps on this phone. */
  readonly shelf?: Shelf;
  /** What she is, how grown, and what she has put away, just now. */
  readonly who: () => Equipped;
  readonly world: () => Pick<WorldSettings, 'fantasyAbilities'>;
  /** Seconds since she was last in a fight. */
  readonly fought: () => number;
}

const KEPT = 'hotbar';
const isSlot = (n: number): boolean => Number.isInteger(n) && n >= 0 && n < SLOTS;

export class Hotbar implements HotbarBox {
  private value: Bar;
  private readonly shelf: Shelf;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly options: HotbarOptions) {
    this.shelf = options.shelf ?? looseShelf();
    this.value = fromKept(this.shelf.read(KEPT));
  }

  get now(): Bar {
    return this.value;
  }

  /** Turning a page is no change to it, and goes in the middle of a fight. */
  turn(page: PageId): void {
    if (page !== this.value.page) this.keep({ ...this.value, page });
  }

  put(page: PageId, slot: number, use: SlotUse | null): NoChange | null {
    const no = this.keeps(use);
    if (no === null && isSlot(slot)) this.fill(page, withUse(this.value.pages[page], slot, use));
    return no;
  }

  swap(page: PageId, a: number, b: number): NoChange | null {
    const no = this.keeps(null);
    if (no === null && isSlot(a) && isSlot(b) && a !== b) this.fill(page, swapped(this.value.pages[page], a, b));
    return no;
  }

  setMain(id: AbilityId): NoChange | null {
    const no = this.keeps(id);
    if (no === null) this.keep({ ...this.value, main: id });
    return no;
  }

  get choices(): readonly SlotUse[] {
    const { who, world } = this.options;
    return [...usableBy(who(), world()).filter(isPressed), ...DEED_IDS];
  }

  /** As every bar begins. Not in a fight either. */
  reset(): void {
    if (this.keeps(null) === null) this.keep({ ...readBar(null), page: this.value.page });
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  /** Why nothing, or why not this, can be moved just now. */
  private keeps(use: SlotUse | null): NoChange | null {
    const { who, world, fought } = this.options;
    if (fought() < FIGHT.peace) return 'fight';
    if (use === null || isDeed(use)) return null;
    const her = who();
    return !isUnlocked(her, use, world()) || !isPressed(use) ? 'locked' : isEquipped(her, use) ? null : 'unequipped';
  }

  private fill(page: PageId, slots: Bar['pages'][PageId]): void {
    this.keep({ ...this.value, pages: { ...this.value.pages, [page]: slots } });
  }

  private keep(next: Bar): void {
    this.value = readBar(next);
    this.shelf.write(KEPT, kept(this.value));
    for (const cb of [...this.listeners]) cb();
  }
}
