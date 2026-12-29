/**
 * HOW THE LEVELS ARE SPREAD.
 *
 * BY LOT. Everybody is born with one number from 0 to 1, its rank among all there are (`being.ts`), and that rank is turned into a level. The way from the first level to the last lies in bands, one line each in `levels` in
 * `data/creatures.json`: up to which level it goes from where the one before it ends, and how many of a hundred animals are in it. Within a band every level is alike. That a rank stays what it is means that the strongest worm of a region
 * is the strongest with any setting.
 *
 * BY HOW HARD THE REGION IS (`world/regions.ts`). Joshua's and ChatGPT's bands, approved 2026-12-28, are those of a middling region: of a hundred 60 up to level 50, 20 up to 90, 8 up to 110, 7 up to 130 and 5 up to 150. In an easy region
 * more of them are low, in a hard one more are high, so the same rank is never lower in a harder one. It goes by the middle of the square of land an animal is from and not by where it has got to, so a level is a level for good, and right at
 * the border between two regions the one square goes by the one and the next by the other. How far it is to a nest has no say in it (up to v3.0.82 nobody by a nest was strong).
 *
 * THE WORLD'S SETTING (`wildSpread`): 1 is all that. 2 is every level alike, everywhere, and 3 the middling bands in a mirror, everywhere: there it is the low ones that are rare.
 *
 * WITH ANOTHER LOWEST OR HIGHEST LEVEL the bands are cut off there, and what is left of them counts by its chance per level: of a band that is cut in half there are half as many against the others as before.
 *
 * PLAIN ARITHMETIC, for every phone has to come to the same level: nothing in here but + − × ÷ and rounding, which are the same to the last digit everywhere.
 *
 * Pure. The server runs this file.
 */
import type { WorldPoint } from '../../engine/world/coords';
import creatures from '../data/creatures.json';
import { nestAround } from '../nest/catalog';
import type { LevelSettings } from './contract';

/** From where the one before it ends up to this level, and how many of all there are are in it, against the others. */
export interface Band {
  readonly to: number;
  readonly share: number;
}

const HARDNESS = ['easy', 'middling', 'hard'] as const, TABLE = creatures.levels, TOP = TABLE[TABLE.length - 1].upTo;
const [easy, middling, hard] = HARDNESS.map((how): readonly Band[] => Object.freeze(TABLE.map((line) => Object.freeze({ to: line.upTo, share: line[how] }))));
/** The other way round: as many of the highest as there were of the lowest. */
const mirrored = (bands: readonly Band[]): readonly Band[] => Object.freeze(bands.map(({ share }, i) => Object.freeze({ to: i === 0 ? TOP : TOP - bands[i - 1].to, share })).reverse());

/** Every way there is to spread them: in a region that is easy, middling or hard, all alike, and the middling one in a mirror. */
export const SPREADS = Object.freeze({ easy, middling, hard, alike: Object.freeze([Object.freeze({ to: TOP, share: 1 })]) as readonly Band[], mirror: mirrored(middling) });

const within = (v: number, least: number, most: number): number => Math.min(most, Math.max(least, v));

/** The bands somebody's level goes by, in a world that is set like this and a region that is so hard (`Region.difficulty`, 1 to 3). */
export function spreadOf({ wildSpread }: Pick<LevelSettings, 'wildSpread'>, difficulty: number): readonly Band[] {
  const how = within(Math.round(wildSpread), 1, 3);
  return how === 2 ? SPREADS.alike : how === 3 ? SPREADS.mirror : SPREADS[HARDNESS[within(Math.round(difficulty), 1, HARDNESS.length) - 1]];
}

/** The lowest and the highest level this world has, whichever way round they are set. */
export const rangeOf = ({ wildLowest, wildHighest }: Pick<LevelSettings, 'wildLowest' | 'wildHighest'>): { readonly lowest: number; readonly highest: number } =>
  ({ lowest: Math.round(Math.min(wildLowest, wildHighest)), highest: Math.round(Math.max(wildLowest, wildHighest)) });

/** Which level this rank is, 0..1, where the levels go from the lowest to the highest and are spread like this. */
export function levelAt(rank: number, lowest: number, highest: number, bands: readonly Band[]): number {
  // What is left of each band between the lowest and the highest: from where on, how many levels, and how much that weighs.
  const left = bands.map(({ to, share }, i) => {
    const from = i === 0 ? 1 : bands[i - 1].to + 1, first = Math.max(from, lowest), many = Math.max(0, Math.min(to, highest) - first + 1);
    return { first, many, weighs: (share * many) / (to - from + 1) };
  });
  let along = within(rank, 0, 1) * left.reduce((sum, { weighs }) => sum + weighs, 0), level = lowest;
  for (const { first, many, weighs } of left) {
    if (!(weighs > 0)) continue;
    // Past the end of this one it is its last level, unless there is another after it.
    level = first + Math.min(many - 1, Math.floor((along / weighs) * many));
    if (along < weighs) break;
    along -= weighs;
  }
  return level;
}

/** m: nests that are farther off than this nobody asks about. */
const ASKED = 160;

/** How far it is from there to the middle of the nearest nest, m, or Infinity: farther than anybody asks. No level goes by it. Whoever is not to live near a nest does (`hunters/mind/lairs.ts`). */
export function metresFromNest({ wx, wz }: WorldPoint): number {
  const nest = nestAround(wx, wz, ASKED * 100);
  if (nest === null) return Infinity;
  // Not `Math.hypot`: that may differ in its last digit from one phone to the next, and who lives where must not.
  const x = nest.at.wx - wx, z = nest.at.wz - wz;
  return Math.sqrt(x * x + z * z) / 100;
}
