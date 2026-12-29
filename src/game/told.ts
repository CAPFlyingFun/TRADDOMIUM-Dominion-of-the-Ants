/**
 * NUMBERS WITH A LINE BESIDE THEM. In some of the data every number says for itself what it does, for whoever tunes it: `[26, "cm. So far off she sees .."]` (`data/habits.json`, `data/hunters.json`). The game wants them without.
 *
 * Pure.
 */

/** The same without what is said of it: `[26, "cm. So far .."]` is 26, and `says` is left out. */
export const plain = (raw: unknown): unknown => {
  if (Array.isArray(raw)) return raw.length === 2 && typeof raw[1] === 'string' ? plain(raw[0]) : Object.freeze(raw.map(plain));
  if (typeof raw !== 'object' || raw === null) return raw;
  return Object.freeze(Object.fromEntries(Object.entries(raw).filter(([key]) => key !== 'says').map(([key, value]) => [key, plain(value)])));
};
