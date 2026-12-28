/**
 * LOOKING FOR THE NEAREST: seeds among what lies on the ground, dew by the places it is thrown on, and ground she hasn't been on.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { DEW_APART, dewAt } from '../forage/dew';
import { firstOf, loadOf } from '../ground/load';
import { nameOf, spanOf } from '../ground/thingName';
import type { ThingStore } from '../ground/thingStore';
import { AT_LOOK, BALL, CRUMBS, LOOK, STRIDE } from '../ground/things';
import { sourceName } from '../life/names';
import { liesRight } from '../quest/rounds';
import type { Only } from '../quest/view';
import { GUIDE } from '../settings';
import type { Standing } from './aims';

/** Something that was found. */
export interface Spot {
  /** Its own name, by which it is known again. */
  readonly name: string;
  readonly what: string;
  readonly at: WorldPoint;
  readonly height: number;
  readonly round: number;
  /** The nest it lies in, by name, or null: outside. */
  readonly inside: string | null;
  /** What stands in a nest and is climbed: where that begins. */
  readonly foot?: Standing;
  /** A place to go to, and not a thing to be had. */
  readonly go?: boolean;
}

/** So many squares round hers are looked through for a seed (16 cm each), and so many places of dew each way (60 cm). */
const SEED_RINGS = 7, DEW_RINGS = 8;

/** What she went for last stays the one until another is nearer by this much, or it would change with every step. */
const LOYAL = 0.8;
export const seemsFar = (name: string, far: number, last: string | null): number => (name === last ? far * LOYAL : far);

type Lying = Pick<ThingStore, 'has' | 'square' | 'lying'>;

/** The nearest seed she can lift. `most`: that much, mg. `stored`: it is some nest's already, or not to be had. Squares that aren't laid out yet are left alone. */
export function nearestSeed(store: Lying, { at, height }: Standing, most: number, stored: (name: string) => boolean, last: string | null = null): Spot | null {
  let best: Spot | null = null, least = Infinity;
  const take = (name: string, where: WorldPoint, high: number, round: number): boolean => {
    const far = seemsFar(name, Math.hypot(where.wx - at.wx, high - height, where.wz - at.wz), last);
    if (far >= least) return false;
    least = far;
    best = { name, what: 'Seed', at: where, height: high, round, inside: null };
    return true;
  };
  for (const { load, at: place } of store.lying.values()) if (load.look === LOOK.seed && load.mg <= most && !stored(load.name)) take(load.name, world(place.wx, place.wz), place.height, load.size);
  const span = spanOf(CRUMBS), cx = Math.floor(at.wx / span), cz = Math.floor(at.wz / span);
  for (let ring = 0; ring <= SEED_RINGS && (ring - 1) * span < least; ring += 1) {
    for (let iz = cz - ring; iz <= cz + ring; iz += 1) {
      for (let ix = cx - ring; ix <= cx + ring; ix += Math.abs(iz - cz) === ring || ring === 0 ? 1 : 2 * ring) {
        if (!store.has(CRUMBS, ix, iz)) continue;
        const sq = store.square(CRUMBS, ix, iz), d = sq.data;
        for (let i = 0, o = 0; i < sq.count; i += 1, o += STRIDE) {
          if (d[o + AT_LOOK] !== LOOK.seed || sq.form[i] !== BALL) continue;
          const wx = sq.x + d[o + 9], high = sq.level + d[o + 10], wz = sq.z + d[o + 11];
          if (Math.hypot(wx - at.wx, high - height, wz - at.wz) * LOYAL >= least) continue;
          const first = firstOf(sq, i), name = nameOf(CRUMBS, ix, iz, first);
          if (stored(name)) continue;
          const load = loadOf(sq, first, name);
          if (load !== null && load.mg <= most) take(name, world(wx, wz), high, load.size);
        }
      }
    }
  }
  return best;
}

/** The nearest of the loose seeds of a nest. `under`: what lies higher than that, cm, is on the ground over it. */
export function nearestLaid(store: Pick<Lying, 'lying'>, { at, height }: Standing, most: number, under: number, stored: (name: string) => boolean, inside: string, last: string | null): Spot | null {
  let best: Spot | null = null, least = Infinity;
  for (const { load, at: place } of store.lying.values()) {
    if (load.look !== LOOK.seed || load.mg > most || place.height > under || stored(load.name)) continue;
    const far = seemsFar(load.name, Math.hypot(place.wx - at.wx, place.height - height, place.wz - at.wz), last);
    if (far >= least) continue;
    least = far;
    best = { name: load.name, what: 'Seed', at: world(place.wx, place.wz), height: place.height, round: load.size, inside };
  }
  return best;
}

/** The nearest dew by where it is thrown, for as far as she hasn't looked yet. `has`: there is some there, for all she knows. */
export function nearestDew({ at }: Standing, has: (name: string, at: WorldPoint) => boolean, heightAt: (at: WorldPoint) => number, last: string | null = null): Spot | null {
  let best: Spot | null = null, least = Infinity;
  const cx = Math.floor(at.wx / DEW_APART), cz = Math.floor(at.wz / DEW_APART);
  for (let z = cz - DEW_RINGS; z <= cz + DEW_RINGS; z += 1) {
    for (let x = cx - DEW_RINGS; x <= cx + DEW_RINGS; x += 1) {
      const drop = dewAt(x, z);
      if (drop === null) continue;
      const name = sourceName('dew', x, z), far = seemsFar(name, Math.hypot(drop.at.wx - at.wx, drop.at.wz - at.wz), last);
      if (far >= least || !has(name, drop.at)) continue;
      least = far;
      best = { name, what: 'Dew', at: drop.at, height: NaN, round: drop.wide / 2, inside: null };
    }
  }
  return best === null ? null : { ...(best as Spot), height: heightAt((best as Spot).at) };
}

/** How many places of the net each way, and how big the ring round one is, cm. A place seems farther by so much of its way from her nest: that leads her round it, and not away from it. */
const NET_RINGS = 3, NEW_ROUND = 2, HOMEWARD = 0.25;

/**
 * Somewhere she hasn't looked round yet: the nearest place of a net about her nest that would count. When she comes near it that has counted already, and
 * the next one is shown, so she is led round and never has to stand on one of them. `goes`: she can walk there.
 */
export function nearestNew({ at }: Standing, only: Only, goes: (at: WorldPoint) => boolean, last: string | null = null): Pick<Spot, 'name' | 'what' | 'at' | 'round' | 'inside' | 'go'> | null {
  const { home, apart, been } = only, span = apart * GUIDE.net, cx = Math.round((at.wx - home.wx) / span), cz = Math.round((at.wz - home.wz) / span), all: { readonly name: string; readonly at: WorldPoint; readonly far: number }[] = [];
  for (let z = cz - NET_RINGS; z <= cz + NET_RINGS; z += 1) {
    for (let x = cx - NET_RINGS; x <= cx + NET_RINGS; x += 1) {
      const place = world(home.wx + x * span, home.wz + z * span), name = `new:${x}.${z}`;
      if (liesRight(only, place, home, been)) all.push({ name, at: place, far: seemsFar(name, Math.hypot(place.wx - at.wx, place.wz - at.wz), last) + HOMEWARD * Math.hypot(place.wx - home.wx, place.wz - home.wz) });
    }
  }
  const best = all.sort((a, b) => a.far - b.far).find((p) => goes(p.at));
  return best === undefined ? null : { name: best.name, what: 'New ground', at: best.at, round: NEW_ROUND, inside: null, go: true };
}
