/**
 * HER BARS AS THEY ARE KEPT, and what may be done with the slots of one (`contract.ts`): one for each creature she has arranged something for, with what its big buttons are set to.
 * What isn't in it is as `sets.ts` has it, so that this can still get better for everybody who left it alone.
 *
 * What is read may be rubbish or from another version. Nothing gets through but names the game knows.
 *
 * Pure.
 */
import { ABILITIES, isAbilityId, isPressed } from '../abilities/table';
import { isLook, type Heap } from '../bag/bag';
import { DEED_IDS, PAGE_IDS, SLOTS, type DeedId, type ItemUse, type PageId, type Slots, type SlotUse } from './contract';
import { fromPages, isUntouched, readOldBar } from './old';
import { ANT, firstSlots, setOf } from './sets';

export const isDeed = (value: unknown): value is DeedId => (DEED_IDS as readonly unknown[]).includes(value);
export const isPage = (value: unknown): value is PageId => (PAGE_IDS as readonly unknown[]).includes(value);

const ITEM = /^item:(\d{1,2}):([a-z-]{0,40})$/;
export const itemUse = ({ look, of }: Pick<Heap, 'look' | 'of'>): ItemUse => `item:${look}:${of}`;
/** What kind of thing it is, or null: it is none. */
export function itemOf(use: unknown): { readonly look: number; readonly of: string } | null {
  const [, look, of] = (typeof use === 'string' ? ITEM.exec(use) : null) ?? [];
  return look !== undefined && isLook(Number(look)) ? { look: Number(look), of } : null;
}
export const isItem = (value: unknown): value is ItemUse => itemOf(value) !== null;
const isUse = (value: unknown): value is SlotUse => isDeed(value) || isPage(value) || isItem(value) || (isAbilityId(value) && ABILITIES[value].ready && isPressed(value));

/** Ten of them. Nothing lies there twice: the first place counts. */
export const slotsOf = (from: readonly unknown[]): Slots => Object.freeze(Array.from({ length: SLOTS }, (_, i) => (isUse(from[i]) && from.indexOf(from[i]) === i ? from[i] : null)));

/** With something in a slot. Where it was before is empty then. */
export const withUse = (slots: Slots, slot: number, use: SlotUse | null): Slots => slotsOf(slots.map((was, i) => (i === slot ? use : was === use ? null : was)));

export function swapped(slots: Slots, a: number, b: number): Slots {
  const out = [...slots];
  [out[a], out[b]] = [slots[b], slots[a]];
  return slotsOf(out);
}

export interface Own {
  readonly slots?: Slots;
  readonly picks?: Readonly<Record<string, string>>;
}
export type Bars = Readonly<Record<string, Own>>;
/** So many creatures at the most, and names no longer than this. */
const MOST = 40, NAME = /^[a-z][a-z0-9-]{0,40}$/;

const from = (raw: unknown, key: string): unknown => (typeof raw === 'object' && raw !== null && Object.hasOwn(raw, key) ? (raw as Record<string, unknown>)[key] : undefined);

export function readBars(raw: unknown): Bars {
  const all = from(raw, 'creatures'), out: Record<string, Own> = {};
  for (const [creature, own] of Object.entries(typeof all === 'object' && all !== null ? all : {}).slice(0, MOST)) {
    if (!NAME.test(creature)) continue;
    const [slots, picks] = ['slots', 'picks'].map((key) => from(own, key)), named = Object.entries(typeof picks === 'object' && picks !== null ? picks : {}).filter((p): p is [string, string] => typeof p[1] === 'string' && NAME.test(p[0]) && NAME.test(p[1])).slice(0, 20);
    out[creature] = { ...(Array.isArray(slots) ? { slots: slotsOf(slots) } : {}), ...(named.length === 0 ? {} : { picks: Object.fromEntries(named) }) };
  }
  return Object.freeze(out);
}
/** As it is written down. */
export const kept = (creatures: Bars): { readonly since: number; readonly creatures: Bars } => ({ since: 4, creatures });

/** What she had arranged up to v3.0.110, as what she has now. Nothing, if she never moved anything: then she has what everybody begins with. */
export function broughtBars(raw: unknown): Bars {
  const old = readOldBar(raw);
  if (old === null || isUntouched(old)) return {};
  const { may } = setOf({ creature: ANT });
  return { [ANT]: { slots: slotsOf(fromPages(old, (use) => may.includes(use))) } };
}

/** What lies in the slots of this one. */
export const slotsFor = (bars: Bars, creature: string): Slots => bars[creature]?.slots ?? firstSlots(setOf({ creature }));
