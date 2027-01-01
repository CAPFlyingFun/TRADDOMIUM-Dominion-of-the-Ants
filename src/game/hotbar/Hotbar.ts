/**
 * HER HOTBAR (`contract.ts`): what lies in which slot, for each creature she moves, kept on this phone with whatever else is hers (`app/shelf.ts`), so that another character has another one.
 *
 * It asks what she is, what she has equipped and when she last fought whenever it matters, and keeps none of that.
 *
 * Pure.
 */
import { isEquipped, isUnlocked, type Equipped } from '../abilities/loadout';
import { isAbilityId } from '../abilities/table';
import { looseShelf, type Shelf } from '../app/shelf';
import { FIGHT, type WorldSettings } from '../settings';
import { broughtBars, isItem, kept, readBars, slotsFor, swapped, withUse, type Bars, type Own } from './bar';
import { SLOTS, type Bar, type HotbarBox, type ItemUse, type NoChange, type Slots, type SlotUse } from './contract';
import { readOldBar } from './old';
import { ANT, firstSlots, setOf, type ActionSet } from './sets';

export interface HotbarOptions {
  /** What she keeps on this phone. */
  readonly shelf?: Shelf;
  /** What she is, how grown, and what she has put away, just now. */
  readonly who: () => Equipped;
  readonly world: () => Pick<WorldSettings, 'fantasyAbilities'>;
  /** Seconds since she was last in a fight. */
  readonly fought: () => number;
  /** What kinds of things are in her inventory. Left out: she has none. */
  readonly items?: () => readonly ItemUse[];
}

/** What it is kept under, and what it was kept under up to v3.0.110. That one is only read, and left as it was. */
const KEPT = 'bars', BEFORE = 'hotbar';
/** What was on the one big button up to then, or undefined: she never had one. */
export const mainBefore = (shelf: Shelf | undefined): string | undefined => readOldBar(shelf?.read(BEFORE))?.main;
const isSlot = (n: number): boolean => Number.isInteger(n) && n >= 0 && n < SLOTS;

export class Hotbar implements HotbarBox {
  private bars: Bars;
  private creature = ANT;
  private value: Bar;
  private readonly shelf: Shelf;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly options: HotbarOptions) {
    this.shelf = options.shelf ?? looseShelf();
    const own = this.shelf.read(KEPT);
    this.bars = own === null ? broughtBars(this.shelf.read(BEFORE)) : readBars(own);
    if (own === null && Object.keys(this.bars).length > 0) this.shelf.write(KEPT, kept(this.bars));
    this.value = this.show();
  }

  get now(): Bar {
    return this.value;
  }

  turnTo(creature: string): void {
    if (creature === this.creature) return;
    this.creature = creature;
    this.value = this.show();
    this.tell();
  }

  put(slot: number, use: SlotUse | null): NoChange | null {
    const no = this.keeps(use);
    if (no === null && isSlot(slot)) this.fill(withUse(this.value.slots, slot, use));
    return no;
  }

  swap(a: number, b: number): NoChange | null {
    const no = this.keeps(null);
    if (no === null && isSlot(a) && isSlot(b) && a !== b) this.fill(swapped(this.value.slots, a, b));
    return no;
  }

  pick(button: string, choice: string): void {
    const { picks } = this.value;
    if (picks[button] !== choice) this.keep({ picks: { ...picks, [button]: choice } });
  }

  get choices(): readonly SlotUse[] {
    const { options: { who, world, items }, set } = this, her = who();
    return [...set.may.filter((use) => !isAbilityId(use) || (isUnlocked(her, use, world()) && isEquipped(her, use))), ...(set.items ? items?.() ?? [] : [])];
  }

  get spare(): readonly SlotUse[] {
    const { slots } = this.value;
    return this.choices.filter((use) => !slots.includes(use));
  }

  /** As it begins. Not in a fight either. */
  reset(): NoChange | null {
    const no = this.keeps(null);
    if (no === null) this.fill(firstSlots(this.set));
    return no;
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private get set(): ActionSet {
    return setOf({ creature: this.creature });
  }

  /** Why nothing, or why not this, can be moved just now. */
  private keeps(use: SlotUse | null): NoChange | null {
    const { options: { who, world, fought }, set } = this;
    if (fought() < FIGHT.peace) return 'fight';
    if (use === null) return null;
    if (isItem(use)) return set.items ? null : 'strange';
    const her = who();
    if (isAbilityId(use) && !isUnlocked(her, use, world())) return 'locked';
    if (!set.may.includes(use)) return 'strange';
    return isAbilityId(use) && !isEquipped(her, use) ? 'unequipped' : null;
  }

  private show(): Bar {
    const { bars, creature } = this;
    return Object.freeze({ creature, slots: slotsFor(bars, creature), picks: bars[creature]?.picks ?? {} });
  }

  private fill(slots: Slots): void {
    this.keep({ slots });
  }

  private keep(what: Own): void {
    const { creature } = this;
    this.bars = { ...this.bars, [creature]: { ...this.bars[creature], ...what } };
    this.shelf.write(KEPT, kept(this.bars));
    this.value = this.show();
    this.tell();
  }

  private tell(): void {
    for (const cb of [...this.listeners]) cb();
  }
}
