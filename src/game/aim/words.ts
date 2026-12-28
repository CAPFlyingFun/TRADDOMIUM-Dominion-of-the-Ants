/**
 * WHAT IS SAID ABOUT WHAT SHE LOOKS AT: its name, and, as she likes it, what it weighs and how far off it is.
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

/** `3.2 cm`, `14 cm`, `1.4 m`. In steps, so that it doesn't flicker with every breath she takes. */
export function farWords(cm: number): string {
  const c = Math.max(0, cm);
  return c >= 99.5 ? `${(c / 100).toFixed(1)} m` : c >= 9.75 ? `${c.toFixed(0)} cm` : `${(Math.round(c * 2) / 2).toFixed(1)} cm`;
}

export type Tags = Pick<MySettings, 'tagName' | 'tagWeight' | 'tagFar'>;

/** Of a thing, food or water, in one line. `cm`: how far it is from her. */
export function tagWords({ title, mg }: Pick<Target, 'title' | 'mg'>, cm: number, { tagName, tagWeight, tagFar }: Tags): string {
  return [tagName ? title : '', tagWeight && mg !== undefined ? weightWords(mg) : '', tagFar ? farWords(cm) : ''].filter((w) => w !== '').join(' · ');
}
