/**
 * THE HOTBAR AS IT WAS WRITTEN DOWN UP TO v3.0.110: three pages of ten slots, and what the one big button did. Nobody writes it any more. It is only read, once, and stays where it lies, so that an older version of the game still finds it.
 *
 * WHOEVER HAS ARRANGED HERS KEEPS IT (`fromPages`): what had been on its pages lies in the one bar there is now, in the order of the pages, each thing once. What has a button of its own by now isn't in it.
 *
 * Pure.
 */
import { ABILITIES, isAbilityId, isPressed, type AbilityId } from '../abilities/table';
import { SLOTS } from './contract';

const PAGES = ['combat', 'survival', 'colony'] as const, DEEDS = ['reserve', 'rest', 'travel', 'bag'] as const;
type Page = (typeof PAGES)[number];
type OldUse = AbilityId | (typeof DEEDS)[number];
type Slots = readonly (OldUse | null)[];

export interface OldBar {
  readonly pages: Readonly<Record<Page, Slots>>;
  /** What the big button did. */
  readonly main: AbilityId;
}

/** Grip lay there as well, and was pressed (v3.0.119 was the last). It is known here, or a bar without it would be taken for one with it. */
const isDone = (value: unknown): value is AbilityId => isAbilityId(value) && ABILITIES[value].ready && (isPressed(value) || value === 'grip');
const isUse = (value: unknown): value is OldUse => (DEEDS as readonly unknown[]).includes(value) || isDone(value);
const slots = (from: readonly unknown[]): Slots => Object.freeze(Array.from({ length: SLOTS }, (_, i) => (isUse(from[i]) && from.indexOf(from[i]) === i ? from[i] : null)));

/** What there was to begin with: up to v3.0.81, up to v3.0.99 with the sense, and since then with the sting. Each is nobody's arrangement. */
const FIRST: Readonly<Record<Page, Slots>> = Object.freeze({ combat: slots(['bite', 'grip', 'call', 'sense', 'sting']), survival: slots(['reserve', 'rest', 'travel', 'sense']), colony: slots(['call', 'travel']) });
const BEGAN: readonly Readonly<Record<Page, Slots>>[] = [
  FIRST, { ...FIRST, combat: slots(['bite', 'grip', 'call', 'sense']) },
  { combat: slots(['bite', 'grip', 'call']), survival: slots(['reserve', 'rest', 'travel']), colony: FIRST.colony }, { combat: slots(['bite', 'grip', 'call', 'sting']), survival: slots(['reserve', 'rest', 'travel']), colony: FIRST.colony },
];

/** Anything at all turned into such a bar, or null: there was none. What isn't in it, or isn't known, is as it was to begin with. */
export function readOldBar(raw: unknown): OldBar | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { pages: told, main } = raw as Record<string, unknown>, pages = typeof told === 'object' && told !== null ? (told as Record<string, unknown>) : {};
  const page = (id: Page): Slots => {
    const own = Object.hasOwn(pages, id) ? pages[id] : null;
    return Array.isArray(own) ? slots(own) : FIRST[id];
  };
  return { pages: { combat: page('combat'), survival: page('survival'), colony: page('colony') }, main: isDone(main) ? main : 'bite' };
}

/** She had never moved anything in it. A bar was written down as soon as a page of it was turned. */
export const isUntouched = ({ pages, main }: OldBar): boolean => main === 'bite' && BEGAN.some((began) => PAGES.every((id) => pages[id].every((use, i) => use === began[id][i])));

/** The one bar made of all three: what `may` lie in it, in the order of the pages, and what was on the big button first of all. */
export function fromPages({ pages, main }: OldBar, may: (use: OldUse) => boolean): readonly OldUse[] {
  return [...new Set([main, ...PAGES.flatMap((id) => pages[id])])].filter((use): use is OldUse => use !== null && may(use)).slice(0, SLOTS);
}
