/**
 * THE COLOURS SHE CAN WEAR: how much of her own skin's red, green and blue each lets through. Her skin's own picture stays, so
 * eyes, joints and stripes are still there. All of them are colours real fire ants come in.
 *
 * Whatever she wears, fresh out of her cocoon she is pale, as a young ant is, and darkens to her own colour as she grows (`pale` in `data/growth.json`). Pure.
 */
export type LookId = 'natural' | 'copper' | 'mahogany' | 'dark';

export interface Look {
  readonly id: LookId;
  readonly name: string;
  /** What the little round thing on the screen is painted with. */
  readonly swatch: string;
  readonly tint: readonly [number, number, number];
}

export const LOOKS: readonly Look[] = Object.freeze([
  { id: 'natural', name: 'Fire red', swatch: '#b0361b', tint: [1, 1, 1] },
  { id: 'copper', name: 'Copper', swatch: '#c8703a', tint: [1.2, 1.7, 1.75] },
  { id: 'mahogany', name: 'Mahogany', swatch: '#6f2a1c', tint: [0.4, 0.34, 0.4] },
  { id: 'dark', name: 'Dark brown', swatch: '#3b2018', tint: [0.17, 0.2, 0.25] },
] satisfies readonly Look[]);

export const isLook = (v: unknown): v is LookId => LOOKS.some((l) => l.id === v);
export const lookOf = (id: LookId): Look => LOOKS.find((l) => l.id === id) ?? LOOKS[0];

/** What a hatchling's pale skin lets through of the same picture, whatever colour she will be. */
const PALE: Look['tint'] = [1.75, 3.6, 3.4];
/** And of hers, while she is still so pale, 1 as just hatched .. 0 not at all. */
export const tintOf = (id: LookId, pale: number): Look['tint'] => lookOf(id).tint.map((own, i) => own + (PALE[i] - own) * pale) as [number, number, number];
