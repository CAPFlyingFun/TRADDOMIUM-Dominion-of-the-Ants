/**
 * WHAT SHE COULD TAKE HOLD OF NOW: the likeliest thing in reach of her jaws.
 *
 * It must be in front of her, not under her, and light enough. Between several
 * the nearest wins, but a big thing counts as nearer than a grain, or in a field
 * of sand the twig she walked up to would never be the one.
 *
 * Pure.
 */
import type { AntBody } from '../ants/body';
import { firstOf, inward, isPortable, loadOf, nearestOn, outward, type Load, type Place } from '../ground/load';
import { nameOf, spanOf } from '../ground/thingName';
import type { ThingStore } from '../ground/thingStore';
import { AT_LOOK, BALL, BITS, GRAINS, STICK, STRIDE } from '../ground/things';
import { CARRY } from '../settings';
import { cross, dot, set, v3, type Vec3 } from '../vec';

export interface Found {
  readonly load: Load;
  readonly place: Place;
  /** Where her jaws would close, in the thing's own frame, and how thick it is there, cm. */
  readonly grip: Vec3;
  readonly thick: number;
  /** Too much for her alone. What is too much even with help is only found when there is nothing else. */
  readonly heavy: boolean;
}

/** How far a thing of each size can stick out of its square, cm. */
const OVER = [0.15, 1.7, 5] as const;
/** This many of the likeliest are looked at closely. */
const CLOSELY = 8;
/** Body lengths: nearer to the spot she stands on than this, she stands on it; and the least it must be ahead of her middle. */
const UNDER = 0.1, AHEAD = 0.12;

const side = v3(), a = v3(), b = v3(), c = v3();

interface Rough {
  readonly name: string;
  readonly score: number;
  readonly make: () => { load: Load; place: Place } | null;
}

/** `mouth`: x = wx, y = height, z = wz, cm. `most`: what she can lift, mg. `held`: what others are carrying, and she could help with. `together`: what she could lift with everybody's help, mg. */
export function findReach(store: ThingStore, body: AntBody, mouth: Vec3, length: number, most: number, held: Iterable<Pick<Found, 'load' | 'place'>> = [], together = most): Found | null {
  const reach = CARRY.reach * length, rough: Rough[] = [];
  for (let size = GRAINS; size <= BITS; size += 1) {
    const span = spanOf(size), over = OVER[size] + reach;
    for (let iz = Math.floor((mouth.z - over) / span); iz <= Math.floor((mouth.z + over) / span); iz += 1) {
      for (let ix = Math.floor((mouth.x - over) / span); ix <= Math.floor((mouth.x + over) / span); ix += 1) {
        const sq = store.square(size, ix, iz), d = sq.data, x = mouth.x - sq.x, y = mouth.y - sq.level, z = mouth.z - sq.z;
        for (let i = 0, o = 0; i < sq.count; i += 1, o += STRIDE) {
          const form = sq.form[i];
          if (!isPortable(form, d[o + AT_LOOK])) continue;
          let dx = x - d[o + 9], dy = y - d[o + 10], dz = z - d[o + 11], big: number;
          if (form === STICK) {
            const ux = d[o + 3], uy = d[o + 4], uz = d[o + 5], t = Math.min(1, Math.max(0, (dx * ux + dy * uy + dz * uz) / (ux * ux + uy * uy + uz * uz)));
            dx -= ux * t;
            dy -= uy * t;
            dz -= uz * t;
            big = Math.hypot(d[o], d[o + 1], d[o + 2]);
          } else big = form === BALL ? Math.hypot(d[o], d[o + 1], d[o + 2]) : 0.6 * Math.hypot(d[o + 6], d[o + 7], d[o + 8]);
          const gap = Math.hypot(dx, dy, dz) - big;
          if (gap > reach) continue;
          const first = firstOf(sq, i), name = nameOf(size, ix, iz, first);
          rough.push({
            name, score: gap - CARRY.bigger * Math.min(length, form === STICK ? length : big),
            make: () => {
              const load = loadOf(sq, first, name);
              return load === null ? null : { load, place: load.home };
            },
          });
        }
      }
    }
  }
  const loose = (load: Load, place: Place): void => {
    const gap = Math.hypot(place.wx - mouth.x, place.height - mouth.y, place.wz - mouth.z) - load.size;
    if (gap <= reach) rough.push({ name: load.name, score: gap - CARRY.bigger * Math.min(length, load.size), make: () => ({ load, place }) });
  };
  for (const l of store.lying.values()) loose(l.load, l.at);
  for (const h of held) loose(h.load, h.place);
  rough.sort((p, q) => p.score - q.score);

  let best: Found | null = null, bestScore = Infinity;
  const looked = new Set<string>();
  for (const r of rough) {
    if (looked.size >= CLOSELY) break;
    if (looked.has(r.name)) continue;
    looked.add(r.name);
    const made = r.make();
    if (made === null) continue;
    const { load, place } = made, grip = v3();
    inward(place, set(a, mouth.x - place.wx, mouth.y - place.height, mouth.z - place.wz), b);
    const thick = nearestOn(load, b, grip), gap = Math.hypot(grip.x - b.x, grip.y - b.y, grip.z - b.z);
    if (gap > reach) continue;
    // From her middle to where she would take it.
    outward(place, grip, c);
    set(c, c.x + place.wx - body.at.wx, c.y + place.height - body.height, c.z + place.wz - body.at.wz);
    const ahead = dot(c, body.forward), aside = Math.abs(dot(c, cross(side, body.up, body.forward)));
    if (ahead < AHEAD * length || aside > ahead * CARRY.side) continue;
    inward(place, set(a, body.at.wx - place.wx, body.height - place.height, body.at.wz - place.wz), b);
    nearestOn(load, b, c);
    if (Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z) < UNDER * length) continue;
    const heavy = load.mg > most, score = gap - CARRY.bigger * Math.min(length, load.size) + (load.mg > together ? 1e3 : 0);
    if (score >= bestScore) continue;
    bestScore = score;
    best = { load, place, grip, thick, heavy };
  }
  return best;
}
