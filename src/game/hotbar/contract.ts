/**
 * THE HOTBAR, AS EVERYBODY AGREES ON IT (Joshua and ChatGPT, 2026-12-26): slots under her thumbs, on pages of their own, that hold what she can do.
 *
 * Three things are kept apart. What is UNLOCKED follows from what she is, how grown and what she has learned (`abilities/table.ts`). What is EQUIPPED she chose from
 * that; it is part of her life, the host keeps it, and it changes only where she is safe. What lies in a SLOT is only a short way to something: it can be
 * moved about whenever she isn't in a fight, belongs to her and is kept on this phone.
 *
 * A slot keeps nothing about what is in it: it presses it and shows what `cockpit.abilities` says. The big button for the main attack is a slot like any other.
 *
 * Pure.
 */
import type { AbilityId } from '../abilities/table';

export const PAGE_IDS = ['combat', 'survival', 'colony'] as const;
export type PageId = (typeof PAGE_IDS)[number];

/** What a slot can hold besides an ability: what had a button of its own before. `reserve`: eat or drink out of her second stomach. */
export const DEED_IDS = ['reserve', 'rest', 'travel', 'bag'] as const;
export type DeedId = (typeof DEED_IDS)[number];
export type SlotUse = AbilityId | DeedId;

/** So many a page has, and so many show: under a thumb, and with a keyboard. */
export const SLOTS = 10;
export const SHOWN = Object.freeze({ touch: 5, keys: 10 });

export interface Bar {
  readonly page: PageId;
  /** `SLOTS` long, each. Null: empty. */
  readonly pages: Readonly<Record<PageId, readonly (SlotUse | null)[]>>;
  /** What the big button does. */
  readonly main: AbilityId;
}

/** Why a slot can't be changed just now. */
export type NoChange = 'fight' | 'locked' | 'unequipped';

/** One character's bar, kept for her. */
export interface HotbarBox {
  readonly now: Bar;
  turn(page: PageId): void;
  /** Put something in, take it out (null), or put two in each other's place. What comes back says why not, or null. */
  put(page: PageId, slot: number, use: SlotUse | null): NoChange | null;
  swap(page: PageId, a: number, b: number): NoChange | null;
  setMain(id: AbilityId): NoChange | null;
  /** What may be put in a slot: equipped and in the game, and the deeds. */
  readonly choices: readonly SlotUse[];
  reset(): void;
  onChange(cb: () => void): () => void;
}
