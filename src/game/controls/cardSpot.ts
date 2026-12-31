/**
 * WHERE THE CARD OF A CREATURE STANDS (`CreatureCard.ts`): beside the picture and never in it. Not where the crosshair and she herself are, not over anything a thumb presses, nor under the camera, and
 * as long as there is room beside it not over what only says something either. It is wanted right under her portrait, where nothing else is, whichever hand has the stick.
 *
 * She can put every piece of the screen where she likes, so it goes by where they really are. Where there is no room for all of it there, it gives something up or goes elsewhere, whichever is less (`GIVES`): it
 * gets narrower, the line about its kind is left out, it lies where only the padlock of the stick would show, and at the very last it covers what only says something.
 *
 * Pure.
 */
import { APART, onTop, type Spot } from './room';

export interface CardRoom {
  readonly wide: number;
  readonly high: number;
  /** What she presses, whether it shows just now or not, and the stick. */
  readonly presses: readonly Spot[];
  /** The padlock over the stick: it shows only while that is held. */
  readonly lock: readonly Spot[];
  /** What only says something. */
  readonly says: readonly Spot[];
  /** Where the camera looks out. */
  readonly hole: readonly Spot[];
}

export interface CardPlace {
  readonly left: number;
  readonly top: number;
  readonly wide: number;
  /** Without the line about its kind. */
  readonly short: boolean;
}

/** Points: how wide it may be, the widest first, how far from the edge of the glass it stays, how far down it is wanted and how high up it may go, and so much on either side of the middle is hers and the crosshair's, on a small glass this share of it. */
const WIDTHS = [262, 242, 224, 206] as const, EDGE = 10, TOP = 57, HIGHEST = 5, MIDDLE = 84, SHARE = 0.1;
/** On a small glass with much to press there may be no place at all beside that: then it comes so near to the crosshair, before it covers anything. */
const NEARER = 54;
/** What it gives up, each worth so many points of the way from where it is wanted: a point of its width, the line about its kind, the padlock, and what only says something. */
const GIVES = { wide: 0.5, short: 60, lock: 140, says: 900 } as const;
/** All it can come to, the cheapest first. */
const WAYS = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((k) => WIDTHS.map((w) => {
  const short = (k & 1) > 0, lock = (k & 2) > 0, says = (k & 4) > 0;
  return { w, short, lock, says, costs: (WIDTHS[0] - w) * GIVES.wide + (short ? GIVES.short : 0) + (lock ? GIVES.lock : 0) + (says ? GIVES.says : 0) };
})).sort((a, b) => a.costs - b.costs);

interface Edges {
  readonly l: number;
  readonly t: number;
  readonly r: number;
  readonly b: number;
}
/** What is round or has six corners counts as the box round it: the card has straight sides. */
const edgesOf = ({ x, y, w, h }: Spot): Edges => ({ l: x - w / 2 - APART, t: y - h / 2 - APART, r: x + w / 2 + APART, b: y + h / 2 + APART });

/** The free place nearest to where it is wanted, or null. Wherever that is, the card lies against the edge of something there: only such places are tried, for it is looked for in the middle of a frame. */
function free(w: number, h: number, others: readonly Edges[], wide: number, high: number): { readonly left: number; readonly top: number; readonly off: number } | null {
  const lefts = [EDGE, ...others.flatMap(({ l, r }) => [r, l - w])].filter((x) => x >= EDGE && x + w <= wide - EDGE), tops = [TOP, ...others.flatMap(({ t, b }) => [b, t - h])].filter((y) => y >= HIGHEST && y + h <= high - HIGHEST);
  let best: { left: number; top: number; off: number } | null = null;
  for (const left of lefts) for (const top of tops) {
    const off = Math.hypot(left - EDGE, top - TOP);
    if (off < (best?.off ?? Infinity) && !others.some(({ l, t, r, b }) => left < r && left + w > l && top < b && top + h > t)) best = { left, top, off };
  }
  return best;
}

/** `tall`: how high it is when it is so wide, points. */
export function cardSpot(tall: (wide: number, short: boolean) => number, { wide, high, presses, lock, says, hole }: CardRoom): CardPlace {
  const overStick = lock.map(edgesOf), quiet = says.map(edgesOf);
  let best: CardPlace | null = null, least = Infinity;
  for (const middle of [Math.min(MIDDLE, wide * SHARE), NEARER]) {
    if (best !== null) break;
    const always = [{ x: wide / 2, y: high / 2, w: 2 * middle, h: 2 * high }, ...presses, ...hole].map(edgesOf);
    for (const { w, short, lock: overLock, says: overSays, costs } of WAYS) {
      // From here on everything costs more than what there is already. Under her portrait and all of it: that is the first, and nearly always the only one that is measured.
      if (costs >= least) break;
      const at = free(w, tall(w, short), [...always, ...(overLock ? [] : overStick), ...(overSays ? [] : quiet)], wide, high);
      if (at === null || costs + at.off >= least) continue;
      least = costs + at.off;
      best = { left: at.left, top: at.top, wide: w, short };
    }
  }
  // There may be no place for it that is free. Then it is where it is wanted: one tap, and it is gone.
  return best ?? { left: EDGE, top: TOP, wide: WIDTHS[WIDTHS.length - 1], short: true };
}

/** Is it over nothing at all? Something may come up where it stands: what a blow leaves with her hangs under her portrait. */
export const isClear = (card: Spot, { presses, says, hole }: CardRoom): boolean => ![...presses, ...says, ...hole].some((o) => onTop(card, o, 0));
