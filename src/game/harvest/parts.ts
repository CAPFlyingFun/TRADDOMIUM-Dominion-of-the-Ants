/**
 * WHERE OF A DEAD ANIMAL SOMETHING IS MISSING. How much food is left in it is one number (`forage/Stock.ts`). Beside that the host keeps how it is
 * spread along the body, in `PARTS` equal parts from head to end, and together they are always that number. Whoever eats or
 * cuts takes from the part her jaws are at and a little from those beside it, so it gets thin there and then comes apart. All
 * phones see it get smaller in the same places.
 *
 * What is drawn, stood on and bitten goes by the shares (`keepAt`): a part that half is left of has half of its flesh, and is
 * thinner. One with nothing in it is gone, and the body is in two pieces there.
 *
 * Pure. The server runs this file.
 */
export const PARTS = 16;

/** With less than this share left there is nothing to be seen of a part, and one that is there is never thinner than so much of what it was. */
const GONE = 0.02, THINNEST = 0.3;

/** How much is taken from each part, against the one her jaws are at: from that on to either side. What one of them hasn't got the others give, in so many rounds. */
const ROUND = [1, 0.55, 0.25] as const, PASSES = 6;

const tidy = (v: number): number => Math.round(v * 100) / 100;

/** All of it alike: a whole animal, or one nobody knows better of. */
export const evenParts = (left: number): number[] => Array.from({ length: PARTS }, () => left / PARTS);

export const partAt = (along: number): number => Math.min(PARTS - 1, Math.max(0, Math.floor(along * PARTS)));

/** So much is taken where her jaws are, 0 the head .. 1 the end, less of it to either side, and what there isn't enough of there comes from the next parts beside that. */
export function takeParts(parts: readonly number[], amount: number, along: number): number[] {
  const out = [...parts], at = partAt(along);
  let left = amount;
  const take = (i: number, much: number): void => {
    const goes = Math.min(out[i] ?? 0, much, left);
    if (goes <= 0) return;
    out[i] -= goes;
    left -= goes;
  };
  for (let pass = 0; pass < PASSES && left > 1e-6; pass += 1) {
    const round = ROUND.flatMap((share, off) => (off === 0 ? [at] : [at - off, at + off]).filter((i) => (out[i] ?? 0) > 0).map((i) => ({ i, share }))), all = round.reduce((s, r) => s + r.share, 0), wants = left;
    if (all === 0) break;
    for (const { i, share } of round) take(i, (wants * share) / all);
  }
  for (let off = 0; off < PARTS && left > 1e-6; off += 1) for (const i of off === 0 ? [at] : [at - off, at + off]) take(i, left);
  return out.map(tidy);
}

/** From a save or off the wire: only what makes sense, and never another amount than `left`. */
export function readParts(raw: unknown, left: number): number[] | null {
  if (!Array.isArray(raw) || raw.length !== PARTS || !raw.every((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)) return null;
  const sum = raw.reduce((s, v) => s + v, 0);
  return sum > 0 ? raw.map((v) => (v * left) / sum) : evenParts(left);
}

/** What is left of each part, 0..1. `most`: what there was in all of it. */
export const sharesOf = (parts: readonly number[], most: number): number[] => parts.map((v) => Math.min(1, (v * PARTS) / most));

export const isGone = (share: number): boolean => share < GONE;

/** How thick it still is there, of what it was: 0 where it is gone. `along`: 0..1. */
export function keepAt(shares: readonly number[], along: number): number {
  const at = partAt(along), own = shares[at];
  if (isGone(own)) return 0;
  // From the middle of one part to the middle of the next, but not over a gap: there it ends as thick as it is.
  const s = along * PARTS - 0.5, a = Math.floor(s), t = s - a, share = (i: number): number => (shares[i] === undefined || isGone(shares[i]) ? own : shares[i]);
  return Math.max(THINNEST, Math.sqrt(share(a) + (share(a + 1) - share(a)) * t));
}
