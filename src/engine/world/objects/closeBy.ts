/**
 * WHAT STANDS CLOSE BY IS THERE FOR EVERYBODY. How much of the world a phone
 * draws is its own business (`budget.ts`), but what an ant can climb, bump into
 * or hide behind has to be the same on all of them, whatever they are set to.
 * So within `CLOSE_BY` of the eye a plant or a stone is drawn by this rule and
 * no other, and what there is to climb goes by it too.
 *
 * Trees, rocks and bushes: every one. Of the rest, as many as the most a phone
 * draws, `high`: in a meadow that is not every blade.
 *
 * Pure: no three, no DOM. `src/world/` is core.
 */
import { CELL_SPAN } from './cells';
import { OBJECT_BUDGETS } from './budget';
import { FAMILY_SPECS, familyReach, keepFraction, type ObjectFamily } from './families';

/** World units: four metres, which is five hundred lengths of the largest ant. No family is thinned by distance inside it. */
export const CLOSE_BY = 400;
/** How far the things of the world reach at `high`, world units. */
const RADIUS = 10_000;

/**
 * The rank under which a thing of this family is there close by, in a cell that
 * has `count` of them. The cap counts everything in sight, which is judged from
 * how thick it stands here.
 */
export function shareCloseBy(family: ObjectFamily, count: number): number {
  if (FAMILY_SPECS[family].major) return 1;
  const cap = OBJECT_BUDGETS.high.caps[family], reach = familyReach(family, RADIUS), perArea = count / (CELL_SPAN * CELL_SPAN);
  const seen = (limit: number): number => {
    let sum = 0;
    const steps = 32;
    for (let k = 0; k < steps; k += 1) {
      const d = ((k + 0.5) / steps) * reach;
      sum += 2 * Math.PI * d * (reach / steps) * Math.min(limit, keepFraction(family, d, reach));
    }
    return sum * perArea;
  };
  if (seen(1) <= cap) return 1;
  let lo = 0, hi = 1;
  for (let k = 0; k < 14; k += 1) {
    const mid = (lo + hi) / 2;
    if (seen(mid) > cap) hi = mid;
    else lo = mid;
  }
  return lo;
}
