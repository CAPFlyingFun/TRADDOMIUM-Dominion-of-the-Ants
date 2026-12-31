/**
 * WHAT HANGS IN A WEB FOR LATER: the spider has wrapped it and hung it up near where she sits. What that is while nobody is there says the clockwork (`wildlife/clock.ts`, `keeps`), and where each of them hangs follows from the web's own
 * seed, so it is the same on every phone.
 *
 * Pure.
 */
import { stableHash } from '../../engine/world/random';
import { v3, type Vec3 } from '../vec';
import type { Body } from './bodies';
import { knotAt, sortOf, threadsIn, type Sort, type Web } from './contract';

/** What a bundle goes by that has no name of its own: one after the other in each web. */
export const BUNDLED = 'x:';
/** What is in a bundle: an animal by its name, or a word (`ant`). */
export const whatOf = (who: string): string => (who.startsWith(BUNDLED) ? who.slice(who.indexOf('.') + 1) : who);

/** One of them: what it is, an animal by its name or a word (`ant`), and how big. */
export interface Put {
  readonly what: string;
  readonly body: Body;
}

/** It hangs on what carries, no nearer to where she sits than this and no farther, cm, and so far under the thread. */
const CARRIES: ReadonlySet<Sort> = new Set<Sort>(['frame', 'spoke', 'hub', 'tangle', 'sheet']), NEAR = [1.6, 5.5] as const, UNDER = 0.22;
/** Two of them are no nearer to one another than this, cm, if there is another place. */
const APART = 1.3, TRIES = 6;
const LOT = 0x5_a133;

/** So many places, one after the other. Fewer, where hardly anything of the web is left. */
export function placesIn(web: Web, isTorn: (thread: number) => boolean, many: number): readonly Vec3[] {
  const heart = knotAt(web, web.heart), all: Vec3[] = [];
  for (let i = 0; many > 0 && i < threadsIn(web); i += 1) {
    if (isTorn(i) || !CARRIES.has(sortOf(web, i))) continue;
    const a = knotAt(web, web.from[i]), b = knotAt(web, web.to[i]), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = (a.z + b.z) / 2, far = Math.hypot(x - heart.x, y - heart.y, z - heart.z);
    if (far > NEAR[0] && far < NEAR[1]) all.push(v3(x, y - UNDER, z));
  }
  const out: Vec3[] = [];
  for (let n = 0; n < many && all.length > 0; n += 1) {
    let best = all[0], widest = -1;
    for (let k = 0; k < TRIES; k += 1) {
      const at = all[Math.floor(stableHash(web.seed, n * TRIES + k, LOT) * all.length)], apart = Math.min(APART, ...out.map((o) => Math.hypot(o.x - at.x, o.y - at.y, o.z - at.z)));
      if (apart <= widest) continue;
      best = at;
      widest = apart;
    }
    out.push(best);
  }
  return out;
}
