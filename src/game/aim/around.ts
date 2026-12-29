/**
 * WHAT LIES ABOUT CLOSE TO HER that she could pick up: seeds, pebbles, twigs, straws, scraps of leaf, bark and shell, and pieces of meat. Soil and sand are left out: she can take a crumb of them when she is
 * at it, but there are hundreds, and none is worth being pointed out.
 *
 * Only what is laid out already is looked through, and nothing is worked out here but where it is. What it weighs is asked for the few that come into question (`load`).
 *
 * Pure.
 */
import { firstOf, isPortable, loadOf, type Load, type Place } from '../ground/load';
import { nameOf, spanOf } from '../ground/thingName';
import type { ThingStore } from '../ground/thingStore';
import { AT_EXTRA, AT_LOOK, BALL, BITS, CRUMBS, LOOK, STICK, STRIDE } from '../ground/things';
import type { Vec3 } from '../vec';

export interface Loose {
  readonly name: string;
  /** What sort of thing it is (`LOOK`). */
  readonly look: number;
  /** Where it is, or, of a long one, some part of it: x = wx, y = height, z = wz, cm. */
  readonly at: Vec3;
  /** How far round that it goes, cm. */
  readonly round: number;
  /** The thing itself and how it lies, or null: it can't be lifted after all. */
  readonly load: () => { readonly load: Load; readonly place: Place } | null;
}

/** Soil and sand: there is more of it everywhere. */
export const isPlenty = (look: number): boolean => look === LOOK.crumb || look === LOOK.grain;
/** Where along a stick it is asked after, and how much of its length a flat scrap counts as going round its middle. */
const ALONG = [0.25, 0.75] as const, FLAT = 0.3;

const isSomething = (look: number): boolean => !isPlenty(look);

/** All of it within `far` cm of a point, in no order. A twig comes several times, by the same name. `wants`: which sorts of it are asked for (`LOOK`). */
export function* looseAround(store: Pick<ThingStore, 'has' | 'square' | 'lying'>, { x, y, z }: Vec3, far: number, wants: (look: number) => boolean = isSomething): Generator<Loose> {
  for (const { load, at } of store.lying.values()) {
    if (!wants(load.look) || Math.hypot(at.wx - x, at.height - y, at.wz - z) - load.size > far) continue;
    yield { name: load.name, look: load.look, at: { x: at.wx, y: at.height, z: at.wz }, round: load.form === STICK ? load.size * FLAT : load.size, load: () => ({ load, place: at }) };
  }
  for (const size of [CRUMBS, BITS]) {
    const span = spanOf(size);
    for (let iz = Math.floor((z - far) / span); iz <= Math.floor((z + far) / span); iz += 1) {
      for (let ix = Math.floor((x - far) / span); ix <= Math.floor((x + far) / span); ix += 1) {
        if (!store.has(size, ix, iz)) continue;
        const sq = store.square(size, ix, iz), d = sq.data, x0 = x - sq.x, y0 = y - sq.level, z0 = z - sq.z;
        for (let i = 0, o = 0; i < sq.count; i += 1, o += STRIDE) {
          const form = sq.form[i], look = d[o + AT_LOOK];
          if (!wants(look) || !isPortable(form, look)) continue;
          const long = form === STICK, round = long || form === BALL ? Math.hypot(d[o], d[o + 1], d[o + 2]) : d[o + AT_EXTRA] * FLAT;
          for (const t of long ? ALONG : [0]) {
            const px = d[o + 9] + (long ? d[o + 3] * t : 0), py = d[o + 10] + (long ? d[o + 4] * t : 0), pz = d[o + 11] + (long ? d[o + 5] * t : 0);
            if (Math.hypot(px - x0, py - y0, pz - z0) - round > far) continue;
            const first = firstOf(sq, i), name = nameOf(size, ix, iz, first);
            yield {
              name, look, at: { x: sq.x + px, y: sq.level + py, z: sq.z + pz }, round,
              load: () => {
                const load = loadOf(sq, first, name);
                return load === null ? null : { load, place: load.home };
              },
            };
          }
        }
      }
    }
  }
}
