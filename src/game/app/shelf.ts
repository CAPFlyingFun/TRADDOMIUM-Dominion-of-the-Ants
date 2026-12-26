/**
 * WHAT ONE CHARACTER KEEPS ON THIS PHONE beside her world: what she has discovered, her waypoints, which quests she tracks,
 * what the tutorial has taught her. Another character has a shelf of her own, and one that is let go of takes hers along.
 *
 * What is written is plain JSON. What is read may be rubbish or from an older version: whoever reads it checks it.
 */
const KEY = 'dominion.her.';

export interface Shelf {
  /** What was written under this name, or null. */
  read(what: string): unknown;
  write(what: string, value: unknown): void;
}

const under = (start: string): Shelf => ({
  read(what) {
    try {
      return JSON.parse(localStorage.getItem(start + what) ?? 'null') as unknown;
    } catch {
      // Storage can be off or holding rubbish.
      return null;
    }
  },
  write(what, value) {
    try {
      localStorage.setItem(start + what, JSON.stringify(value));
    } catch {
      // It holds until the game is closed.
    }
  },
});

/** `her`: her player id in a world of her own, and `<player id>@<room>` in a room. */
export const shelfOf = (her: string): Shelf => under(`${KEY}${her}.`);

/** The one of the phone itself, as it was when there was only one ant on it (up to v3.0.50). */
export const phoneShelf: Shelf = under('dominion.');

/** She is let go of. */
export function clearShelf(her: string): void {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(`${KEY}${her}.`)) localStorage.removeItem(key);
  } catch {
    // See above.
  }
}

/** One that holds only as long as the game is open: for tests, and where nobody gave one. */
export function looseShelf(): Shelf {
  const kept = new Map<string, string>();
  return { read: (what) => JSON.parse(kept.get(what) ?? 'null') as unknown, write: (what, value) => void kept.set(what, JSON.stringify(value)) };
}
