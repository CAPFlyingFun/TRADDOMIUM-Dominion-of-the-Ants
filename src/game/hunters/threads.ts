/**
 * THREADS UNDER HER FEET, for whoever hangs in a web: what `ground/` is for all others (`Floor` in `feet.ts`). A foot takes hold of the whole thread that is nearest to where it belongs, and rather of one she hangs from than of one that goes past
 * beside her belly. What is torn is no thread from that moment on, and on the sticky spiral she sets no foot (`webs/ways.ts`).
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { SurfaceHit } from '../ground/surface';
import { copy, set, v3, type Vec3 } from '../vec';
import type { Web } from '../webs/contract';
import { waysOf } from '../webs/ways';

/** The web she is in, and which of its threads are torn (`webs/snare.ts`). */
export interface Webbed {
  readonly web: Web;
  readonly isTorn: (thread: number) => boolean;
}

/** cm: no foot looks for a thread farther off than this. */
const REACH = 1.7;
/** One on the side of her belly counts as so much farther off than it is. */
const BESIDE = 2;
/** cm: nearer than this she is on it, and which way it is off can't be said. */
const ON = 0.002;

const p = v3(), at_ = v3();

/** The nearest one to that place, for somebody whose back is away from what she hangs on, `up`. None: `out.distance` is Infinity. */
export function threadBy({ web, isTorn }: Webbed, up: Vec3, at: WorldPoint, height: number, out: SurfaceHit): SurfaceHit {
  const ways = waysOf(web), { x: ox, y: oy, z: oz } = web.at;
  set(p, at.wx - ox, height - oy, at.wz - oz);
  let least = Infinity;
  out.distance = Infinity;
  out.kind = 'soil';
  copy(out.normal, up);
  for (const on of ways.around(p, REACH)) {
    if (on.off >= least || !ways.bears(on.thread) || isTorn(on.thread)) continue;
    const { x, y, z } = ways.at(on, at_), dx = p.x - x, dy = p.y - y, dz = p.z - z, below = -(dx * up.x + dy * up.y + dz * up.z), counts = on.off + Math.max(0, below) * BESIDE;
    if (counts >= least) continue;
    least = counts;
    out.distance = on.off;
    if (on.off > ON) set(out.normal, dx / on.off, dy / on.off, dz / on.off);
    else copy(out.normal, up);
  }
  return out;
}
