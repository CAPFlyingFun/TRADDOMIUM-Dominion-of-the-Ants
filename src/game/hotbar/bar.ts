/**
 * WHAT LIES IN THE SLOTS TO BEGIN WITH, and what may lie in them (`contract.ts`). Only what the game can do: an empty slot is an empty slot.
 *
 * Pure.
 */
import { ABILITIES, isAbilityId, isPressed, type AbilityId } from '../abilities/table';
import { DEED_IDS, PAGE_IDS, SLOTS, type Bar, type DeedId, type PageId, type SlotUse } from './contract';

type Slots = readonly (SlotUse | null)[];

export const isPage = (value: unknown): value is PageId => (PAGE_IDS as readonly unknown[]).includes(value);
export const isDeed = (value: unknown): value is DeedId => (DEED_IDS as readonly unknown[]).includes(value);
const isDone = (value: unknown): value is AbilityId => isAbilityId(value) && ABILITIES[value].ready && isPressed(value);
const isUse = (value: unknown): value is SlotUse => isDeed(value) || isDone(value);

/** A whole page of it. Nothing lies on one page twice: the first place counts. */
const slots = (from: readonly unknown[]): Slots => Object.freeze(Array.from({ length: SLOTS }, (_, i) => (isUse(from[i]) && from.indexOf(from[i]) === i ? from[i] : null)));

export const FIRST_BAR: Bar = Object.freeze({
  page: 'combat',
  pages: Object.freeze({ combat: slots(['bite', 'grip', 'call']), survival: slots(['reserve', 'rest', 'travel']), colony: slots(['call', 'travel']) }),
  main: 'bite',
} satisfies Bar);

/** Anything at all turned into a bar that is safe to use. What isn't in it, or isn't known, is as it was to begin with. */
export function readBar(raw: unknown): Bar {
  const from = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}, pages = typeof from.pages === 'object' && from.pages !== null ? (from.pages as Record<string, unknown>) : {};
  const page = (id: PageId): Slots => {
    const told = Object.hasOwn(pages, id) ? pages[id] : null;
    return Array.isArray(told) ? slots(told) : FIRST_BAR.pages[id];
  };
  const { main } = from;
  return Object.freeze({
    page: isPage(from.page) ? from.page : FIRST_BAR.page,
    pages: Object.freeze({ combat: page('combat'), survival: page('survival'), colony: page('colony') }),
    main: isDone(main) ? main : FIRST_BAR.main,
  });
}

/** One page with something in a slot. It lies on a page only once: where it was before is empty then. */
export const withUse = (page: Slots, slot: number, use: SlotUse | null): Slots => slots(page.map((was, i) => (i === slot ? use : was === use ? null : was)));

export function swapped(page: Slots, a: number, b: number): Slots {
  const out = [...page];
  [out[a], out[b]] = [page[b], page[a]];
  return slots(out);
}

/** The page after this one, and after the last the first. */
export const pageAfter = (page: PageId): PageId => PAGE_IDS[(PAGE_IDS.indexOf(page) + 1) % PAGE_IDS.length];

