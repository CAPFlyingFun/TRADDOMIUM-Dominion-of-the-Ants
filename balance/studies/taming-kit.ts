/**
 * THE TAMING THAT IS PROPOSED, in one place: `taming.ts` proves it and `proposed.ts` writes it into the master file. HYPOTHETICAL: the game has no taming.
 *
 * Pure.
 */
export type Way = 'Knockout' | 'Trust' | 'Colony acceptance' | 'Challenge';

/** Three sizes instead of 19 rows: trust it takes at level 1, more for each level, and seconds from one meal to the next. A meal of what it likes is worth 100. */
export const SIZES = { small: { trust: 800, perLevel: 6, every: 30 }, middle: { trust: 900, perLevel: 8, every: 40 }, large: { trust: 1000, perLevel: 10, every: 50 } } as const;
export const SIZE_OF: Readonly<Record<string, keyof typeof SIZES>> = {
  aphid: 'small', fly: 'small', ladybug: 'small', termite: 'small', butterfly: 'small', ant: 'small', roach: 'middle', bee: 'middle', wasp: 'middle', hopper: 'middle', dragonfly: 'middle', snail: 'middle',
  beetle: 'large', millipede: 'large', spider: 'large', centipede: 'large', scorpion: 'large', mantis: 'large',
};
/** What one meal, gift or hunt is worth, and how often it goes well. The chances are guesses: nobody has played it. */
export const WAYS: Readonly<Record<Way, { readonly worth: number; readonly goesWell: number }>> = { Knockout: { worth: 100, goesWell: 0.97 }, Trust: { worth: 100, goesWell: 0.85 }, 'Colony acceptance': { worth: 100, goesWell: 0.85 }, Challenge: { worth: 150, goesWell: 0.7 } };
/** Nobody presses to the second. */
export const LATE = 5;
/** Asleep it fades as fast for all, a share a second: 500 s from full. And what a clean knockout leaves of her health, all of which counts. */
export const FADES_ASLEEP = 0.002, CLEAN = 0.9, HEALTH_LEFT = 0.92;
