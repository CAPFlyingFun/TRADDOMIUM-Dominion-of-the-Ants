/**
 * WHERE ONE SITS IN HER WEB WHILE NOBODY SHAKES IT.
 *
 *   HER DEN    the tent of thick silk, if her web has one: under its roof, facing out of it. She is there at the time of day when she isn't about, and there she gets away to. Without a tent it is the heart of the web
 *   HER POST   somewhat out from there under her web, toward the middle, where there are threads for all her feet. She waits there when she is about
 *
 * Pure. The server runs this file.
 */
import { normalize, set, v3, type Vec3 } from '../../vec';
import { sortOf, type Web } from '../../webs/contract';
import { waysOf, type On, type Ways } from '../../webs/ways';

export interface Post {
  readonly on: On;
  /** The way she faces there. */
  readonly way: Vec3;
}

/** cm: what keeps its shape so near to the heart is the tent. And so far out a place for her is looked for. */
const TENT = 5, NEAR = 5;

/** About where a spider's feet are, lengths of her body: aside and ahead, by pairs. And so far from there, of the same, a thread is one for that foot. */
const FEET = [[0.6, 1.3], [0.9, 0.8], [0.75, 0.15], [1.1, -0.6]] as const, GRASPS = 0.4;
/** So many places are looked at, the nearest first, and so many ways to face in each. More would take too long for one frame. */
const PLACES = 12, WAYS = 8;

/** Where she has the best hold round that spot, hanging belly up: on which thread, and facing which way. Null: there is none. */
function holdBy(ways: Ways, spot: Vec3, way: Vec3, long: number, suits: (thread: number) => boolean): Post | null {
  const near = ways.around(spot, NEAR).filter(({ thread }) => suits(thread)).sort((a, b) => a.off - b.off || a.thread - b.thread).slice(0, PLACES), p = v3(), q = v3(), from = Math.atan2(way.x, way.z), grasp = GRASPS * long;
  let best: Post | null = null, most = -1;
  for (const { thread, t } of near) {
    ways.at({ thread, t }, p);
    // Where there is something to hold on to, about as high as she is: from there, x, y, z.
    const round: number[] = [];
    for (const on of ways.around(p, (1.5 + GRASPS) * long)) {
      if (!ways.bears(on.thread)) continue;
      const { x, y, z } = ways.at(on, q);
      if (Math.abs(y - p.y) < grasp) round.push(x - p.x, y - p.y, z - p.z);
    }
    for (let k = 0; k < WAYS && most < 2 * FEET.length; k += 1) {
      // First the way she would face anyhow, and then farther and farther from it.
      const a = from + (Math.ceil(k / 2) * (k % 2 === 0 ? 1 : -1) * 2 * Math.PI) / WAYS, s = Math.sin(a), c = Math.cos(a);
      let has = 0;
      for (const [aside, ahead] of FEET) for (let side = -1; side <= 1; side += 2) {
        const x = (s * ahead + c * aside * side) * long, z = (c * ahead - s * aside * side) * long;
        for (let i = 0; i < round.length; i += 3) if ((round[i] - x) ** 2 + round[i + 1] ** 2 + (round[i + 2] - z) ** 2 < grasp * grasp) {
          has += 1;
          break;
        }
      }
      if (has <= most) continue;
      most = has;
      best = { on: { thread, t }, way: v3(s, 0, c) };
    }
  }
  return best;
}

/** The middle of her tent, cm from the middle of the web, and how high its roof is over that. Null: it has none. */
function tentOf(web: Web): { readonly at: Vec3; readonly high: number } | null {
  const { knots, stays, heart } = web, at = v3();
  let many = 0, top = -Infinity;
  for (let k = 0; k < stays.length; k += 1) {
    if (stays[k] <= 0 || Math.hypot(knots[k * 3] - knots[heart * 3], knots[k * 3 + 1] - knots[heart * 3 + 1], knots[k * 3 + 2] - knots[heart * 3 + 2]) > TENT) continue;
    set(at, at.x + knots[k * 3], at.y + knots[k * 3 + 1], at.z + knots[k * 3 + 2]);
    top = Math.max(top, knots[k * 3 + 1]);
    many += 1;
  }
  if (many === 0 || web.pattern === 'funnel') return null;
  set(at, at.x / many, at.y / many, at.z / many);
  return { at, high: top - at.y };
}

/** Both of them, or null: there is no thread for her to sit on. `lower`: how far out her post is, 0 at the heart .. 1 in the middle of the web. `long`: how long she is, cm. */
export function seatsIn(web: Web, lower: number, long = 1): { readonly den: Post; readonly post: Post } | null {
  const ways = waysOf(web), heart = ways.knot(web.heart, v3()), tent = tentOf(web), isTent = (thread: number): boolean => web.stays[web.from[thread]] > 0 && web.stays[web.to[thread]] > 0;
  const at = ways.placeAt(web.heart) ?? ways.nearest(heart, NEAR, (thread) => ways.bears(thread));
  if (at === null) return null;
  const level = (way: Vec3): Vec3 => normalize(set(way, way.x, 0, way.z), v3(1, 0, 0)), out = web.pattern === 'wheel' ? v3(0, -1, 0) : level(v3(-heart.x, 0, -heart.z));
  const roof = tent === null ? null : ways.nearest(v3(tent.at.x, tent.at.y + tent.high, tent.at.z), NEAR, (thread) => ways.bears(thread) && isTent(thread));
  const spot = v3(heart.x * (1 - lower), heart.y * (1 - lower), heart.z * (1 - lower)), below = lower <= 0 ? null : holdBy(ways, spot, out, long, (thread) => ways.bears(thread) && !isTent(thread) && sortOf(web, thread) !== 'foot');
  return {
    den: roof === null || tent === null ? { on: at, way: out } : { on: roof, way: level(v3(heart.x - tent.at.x, 0, heart.z - tent.at.z)) },
    post: below ?? { on: at, way: out },
  };
}
