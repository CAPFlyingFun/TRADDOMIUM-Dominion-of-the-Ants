/**
 * WHAT IS SAID ABOUT WHAT SHE LOOKS AT: its name, and, as she likes it, what it weighs and how far off it is. What is too heavy for her alone says how many ants it takes
 * (Joshua, 2026-12-29: “It mentions weights of objects, but never shows anywhere the max you can carry”), and on her plate stands how much she can lift.
 *
 * Pure.
 */
import type { MySettings } from '../mine';
import type { Target } from './contract';

/** `8.4 mg`, `34 mg`, `1.2 g`. */
export function weightWords(mg: number): string {
  if (mg >= 999.5) return `${(mg / 1000).toFixed(mg < 9950 ? 1 : 0)} g`;
  return `${mg < 9.95 ? mg.toFixed(1) : mg.toFixed(0)} mg`;
}

/** How much she can lift by herself: `Carry 10 mg`. Rounded down, for so much she really can. */
export const limitWords = (mg: number): string => `Carry ${weightWords(mg < 10 ? Math.floor(mg * 10) / 10 : Math.floor(mg))}`;

/** What she has on her, and how much her inventory has room for, mg. */
export interface Bears {
  readonly jaws: number;
  readonly bag: number;
  readonly pack: number;
}
/** The same with something in her jaws, `Carry 12 / 40 mg`, or else in her inventory, `Items 30 / 80 mg`. Of the two what is in her jaws comes first: that is what a tap changes. */
export function bearsWords(mg: number, { jaws, bag, pack }: Bears = { jaws: 0, bag: 0, pack: 0 }): string {
  const of = (has: number, most: number): string => `${has < 9.95 ? String(Number(has.toFixed(1))) : Math.ceil(has - 1e-6)} / ${limitWords(most).slice('Carry '.length)}`;
  return jaws > 0 ? `Carry ${of(jaws, mg)}` : bag > 0 ? `Items ${of(bag, pack)}` : limitWords(mg);
}

/** `3.2 cm`, `14 cm`, `1.4 m`. In steps, so that it doesn't flicker with every breath she takes. */
export function farWords(cm: number): string {
  const c = Math.max(0, cm);
  return c >= 99.5 ? `${(c / 100).toFixed(1)} m` : c >= 9.75 ? `${c.toFixed(0)} cm` : `${(Math.round(c * 2) / 2).toFixed(1)} cm`;
}

export type Tags = Pick<MySettings, 'tagName' | 'tagWeight' | 'tagFar'> & Partial<Pick<MySettings, 'carryLimit'>>;

const joined = (...words: readonly string[]): string => words.filter((w) => w !== '').join(' · ');

/** What it weighs, and how many ants that takes if it is too much for her alone: `66 mg · needs 3`. `heavy`: it is, and she wants to be told. */
function weighed({ mg, needs = 1 }: Pick<Target, 'mg' | 'needs'>, { tagWeight, carryLimit = false }: Tags): { readonly words: string; readonly heavy: boolean } {
  const heavy = carryLimit && needs > 1;
  return { words: joined(tagWeight && mg !== undefined ? weightWords(mg) : '', heavy ? `needs ${needs}` : ''), heavy };
}

/** Of a thing, food or water, in one line. `cm`: how far it is from her. */
export function tagWords(about: Pick<Target, 'title' | 'mg' | 'needs'>, cm: number, tags: Tags): string {
  return joined(tags.tagName ? about.title : '', weighed(about, tags).words, tags.tagFar ? farWords(cm) : '');
}

/** The part of that which says that it is too heavy for her, and has a colour of its own, or ''. */
export function heavyWords(about: Pick<Target, 'mg' | 'needs'>, tags: Tags): string {
  const { words, heavy } = weighed(about, tags);
  return heavy ? words : '';
}
