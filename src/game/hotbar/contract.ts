/**
 * THE HOTBAR, AS EVERYBODY AGREES ON IT: ten slots under her thumbs that hold whatever she wants there (Joshua and ChatGPT, 2026-12-31: “one customizable 10-slot hotbar”, and no pages to turn). What she needs all the time has a button of
 * its own beside it (`sets.ts`).
 *
 * Three things are kept apart. What is UNLOCKED follows from what she is, how grown and what she has learned (`abilities/table.ts`). What is EQUIPPED she chose from
 * that; it is part of her life, the host keeps it, and it changes only where she is safe. What lies in a SLOT is only a short way to something: it can be
 * moved about whenever she isn't in a fight, belongs to her and is kept on this phone.
 *
 * FOUR SORTS OF THINGS can lie there, each by its name: an ability; a deed, something she does besides; a page of the menu; and a kind of thing in her inventory. A slot keeps nothing about what is in it: it presses it and shows how it is with it just now.
 *
 * EACH CREATURE HAS A BAR OF ITS OWN.
 *
 * Pure.
 */
import type { AbilityId } from '../abilities/table';

/** What she does besides her abilities. `reserve`: eat or drink out of her second stomach. */
export const DEED_IDS = ['reserve', 'rest', 'travel', 'bag'] as const;
export type DeedId = (typeof DEED_IDS)[number];

/** Short ways to a page of the menu, to the chat of a room and to moving the controls. */
export const PAGE_IDS = ['map', 'journal', 'stats', 'abilities', 'chat', 'settings', 'edit'] as const;
export type PageId = (typeof PAGE_IDS)[number];

/** One kind of thing in her inventory, as they lie there on heaps: what it is made of (`LOOK`), and of meat which animal it is of. `item:10:earthworm`. */
export type ItemUse = `item:${number}:${string}`;
export type SlotUse = AbilityId | DeedId | PageId | ItemUse;

/** So many there are, and so many show, under a thumb and with a keyboard. */
export const SLOTS = 10;
export type Slots = readonly (SlotUse | null)[];

export interface Bar {
  /** Whose it is, what the player goes about as: her own ant, or the kind of animal she moves. */
  readonly creature: string;
  /** `SLOTS` long. Null: empty. */
  readonly slots: Slots;
  /** Which of several things a big button does, by the button's name. Left out: the first of them. */
  readonly picks: Readonly<Record<string, string>>;
}

/** Why a slot can't be changed just now. */
export type NoChange = 'fight' | 'locked' | 'unequipped' | 'strange';

/** One character's bars, kept for her. */
export interface HotbarBox {
  /** The one that shows. */
  readonly now: Bar;
  /** Somebody else is moved now. */
  turnTo(creature: string): void;
  /** Put something in, take it out (null), or put two in each other's place. It lies in one slot only. What comes back says why not, or null. */
  put(slot: number, use: SlotUse | null): NoChange | null;
  swap(a: number, b: number): NoChange | null;
  /** What this button does from now on. Counts in a fight too. */
  pick(button: string, choice: string): void;
  /** All that may lie in a slot: equipped and in the game, the deeds, the pages, and what is in her inventory. And what of it lies in none. */
  readonly choices: readonly SlotUse[];
  readonly spare: readonly SlotUse[];
  reset(): NoChange | null;
  onChange(cb: () => void): () => void;
}
