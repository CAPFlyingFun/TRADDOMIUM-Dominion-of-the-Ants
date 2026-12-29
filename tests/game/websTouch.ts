/** What a body touches of a web, thread by thread and slowly, for tests of what comes of it. */
import { v3, type Vec3 } from '../../src/game/vec';
import { knotAt, sortOf, threadsIn, type Sort, type Web } from '../../src/game/webs/contract';
import type { Touch } from '../../src/game/webs/snare';

/** All threads no farther than `round` from there, the nearest first. */
export function touchesOf(web: Web, at: Vec3, round: number, isTorn: (thread: number) => boolean = () => false): Touch[] {
  const out: Touch[] = [];
  for (let i = 0; i < threadsIn(web); i += 1) {
    if (isTorn(i)) continue;
    const a = knotAt(web, web.from[i]), b = knotAt(web, web.to[i]), d = v3(b.x - a.x, b.y - a.y, b.z - a.z), l2 = d.x * d.x + d.y * d.y + d.z * d.z || 1;
    const along = Math.min(1, Math.max(0, ((at.x - a.x) * d.x + (at.y - a.y) * d.y + (at.z - a.z) * d.z) / l2)), spot = v3(a.x + d.x * along, a.y + d.y * along, a.z + d.z * along), near = Math.hypot(spot.x - at.x, spot.y - at.y, spot.z - at.z);
    if (near <= round) out.push({ thread: i, along, sticky: web.glue[2 * i + 1] > web.glue[2 * i] && along >= web.glue[2 * i] && along <= web.glue[2 * i + 1], at: spot, near });
  }
  return out.sort((a, b) => a.near - b.near);
}

export const allOf = (web: Web, sort: Sort): number[] => Array.from({ length: threadsIn(web) }, (_, i) => i).filter((i) => sortOf(web, i) === sort);
/** Right at so far along a thread. */
export function onThread(web: Web, thread: number, along: number): Vec3 {
  const a = knotAt(web, web.from[thread]), b = knotAt(web, web.to[thread]);
  return v3(a.x + (b.x - a.x) * along, a.y + (b.y - a.y) * along, a.z + (b.z - a.z) * along);
}
/** That very thread, touched there. */
export const touch = (web: Web, thread: number, along = 0.98, near = 0.1): Touch => ({ thread, along, sticky: web.glue[2 * thread + 1] > web.glue[2 * thread] && along >= web.glue[2 * thread] && along <= web.glue[2 * thread + 1], at: onThread(web, thread, along), near });
