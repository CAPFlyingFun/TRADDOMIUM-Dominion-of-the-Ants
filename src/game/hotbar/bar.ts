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
  pages: Object.freeze({ combat: slots(['bite', 'grip', 'call', 'sense', 'sting']), survival: slots(['reserve', 'rest', 'travel', 'sense']), colony: slots(['call', 'travel']) }),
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

/** What there was to begin with up to v3.0.81, before there was Antenna Sense, and what is written with a bar since then (`kept`). */
const BEFORE: Bar['pages'] = Object.freeze({ combat: slots(['bite', 'grip', 'call']), survival: slots(['reserve', 'rest', 'travel']), colony: slots(['call', 'travel']) }), SINCE = 2;

/** As it is written down. */
export const kept = (bar: Bar): Bar & { readonly since: number } => ({ ...bar, since: SINCE });

/**
 * As it was written down. WHAT SHE HAS ARRANGED STAYS AS IT IS. But a bar is on the phone as soon as a page of it was turned, and one from before in which everything still lies where it lay to begin with
 * is nobody's arrangement: it is the one that bars begin with now, open on the same page. Whoever takes the sense out of that one has arranged it, and it stays out.
 */
export function fromKept(raw: unknown): Bar {
  const bar = readBar(raw), { since } = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const isAsBefore = bar.main === FIRST_BAR.main && PAGE_IDS.every((id) => bar.pages[id].every((use, i) => use === BEFORE[id][i]));
  if (typeof since !== 'number' && isAsBefore) return Object.freeze({ ...FIRST_BAR, page: bar.page });
  // Up to v3.0.99 there was no sting. It goes into the first slot of the fight page that is empty, once, and moves nothing: whoever takes it out again has it out for good.
  const { combat } = bar.pages, free = combat.indexOf(null);
  return (typeof since === 'number' && since >= 2) || free < 0 || combat.includes('sting') ? bar : Object.freeze({ ...bar, pages: Object.freeze({ ...bar.pages, combat: withUse(combat, free, 'sting') }) });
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

