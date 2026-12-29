/**
 * WHAT SHE COULD TAKE HOLD OF NOW: the likeliest thing in reach of her jaws.
 *
 * It must be in front of her, not under her, and light enough; what takes others to lift it comes after what she can lift by herself, unless it is that very thing the crosshair is on. Between several
 * the nearest wins, but a big thing counts as nearer than a grain, or in a field
 * of sand the twig she walked up to would never be the one. And of several as near as
 * each other it is the one nearest to the crosshair. What that is right on comes before all of those, what the quest she is at
 * asks for before that, and the one that is marked for her before everything:
 * what has the light round it is what she gets, and she stretches a little for it, for she may have
 * gone on a step since. A crumb of soil she is only given where there is nothing better close by.
 *
 * Pure.
 */
import { isPlenty } from '../aim/around';
import { offLine, type Line } from '../aim/contract';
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

/** What comes before the rest: things that look like this (`LOOK`), and the one of this name. */
export interface Rather {
  readonly look: number | null;
  readonly name: string | null;
  /** What comes after the rest: this one has been handed in already. */
  readonly last?: (name: string) => boolean;
  /** The line through the crosshair, or null, and the name of what that is on. */
  readonly line?: Line | null;
  readonly on?: string | null;
  /** Soil and sand are left out: there is something better close by, and that is lit. */
  readonly better?: boolean;
}

/** So much nearer, cm, they count as; and what comes last so much farther, and what is too heavy for her alone. And a cm off the line through the crosshair is as bad as so much of one farther from her jaws. */
const WANTED = 50, MARKED = 100, AIMED = 5, LAST = 40, HEAVIER = 0.4, ASIDE = 1.2;

const side = v3(), a = v3(), b = v3(), c = v3(), spot = v3();

const NOTHING: Rather = Object.freeze({ look: null, name: null });

interface Rough {
  readonly name: string;
  readonly score: number;
  readonly make: () => { load: Load; place: Place } | null;
}

/** `mouth`: x = wx, y = height, z = wz, cm. `most`: what she can lift, mg. `held`: what others are carrying, and she could help with. `together`: what she could lift with everybody's help, mg. */
export function findReach(store: ThingStore, body: AntBody, mouth: Vec3, length: number, most: number, held: Iterable<Pick<Found, 'load' | 'place'>> = [], together = most, rather: Rather = NOTHING): Found | null {
  // Small as she is she would run past a seed again and again before she had it: for what is wanted she stretches, and for what is marked.
  const near = CARRY.reach * length, far = near * (rather.look === null && rather.name === null ? 1 : CARRY.stretch), rough: Rough[] = [], last = (name: string): boolean => rather.last?.(name) === true;
  const reachFor = (look: number, name: string): number => (name === rather.name || (look === rather.look && !last(name)) ? far : near), leftOut = (look: number, name: string): boolean => rather.better === true && isPlenty(look) && name !== rather.name;
  const offAim = (x: number, y: number, z: number): number => (rather.line == null ? 0 : ASIDE * offLine(rather.line, set(spot, x, y, z)).off);
  const first = (name: string, look: number): number => (name === rather.name ? MARKED : 0) + (name === rather.on ? AIMED : 0) + (last(name) ? -LAST : look === rather.look ? WANTED : 0);
  for (let size = GRAINS; size <= BITS; size += 1) {
    const span = spanOf(size), over = OVER[size] + far;
    for (let iz = Math.floor((mouth.z - over) / span); iz <= Math.floor((mouth.z + over) / span); iz += 1) {
      for (let ix = Math.floor((mouth.x - over) / span); ix <= Math.floor((mouth.x + over) / span); ix += 1) {
        const sq = store.square(size, ix, iz), d = sq.data, x = mouth.x - sq.x, y = mouth.y - sq.level, z = mouth.z - sq.z;
        for (let i = 0, o = 0; i < sq.count; i += 1, o += STRIDE) {
          const form = sq.form[i];
          const look = d[o + AT_LOOK];
          if (!isPortable(form, look) || (rather.name === null && leftOut(look, ''))) continue;
          let dx = x - d[o + 9], dy = y - d[o + 10], dz = z - d[o + 11], big: number;
          if (form === STICK) {
            const ux = d[o + 3], uy = d[o + 4], uz = d[o + 5], t = Math.min(1, Math.max(0, (dx * ux + dy * uy + dz * uz) / (ux * ux + uy * uy + uz * uz)));
            dx -= ux * t;
            dy -= uy * t;
            dz -= uz * t;
            big = Math.hypot(d[o], d[o + 1], d[o + 2]);
          } else big = form === BALL ? Math.hypot(d[o], d[o + 1], d[o + 2]) : 0.6 * Math.hypot(d[o + 6], d[o + 7], d[o + 8]);
          const gap = Math.hypot(dx, dy, dz) - big;
          // Which one it is, is asked only of those it matters for.
          if (gap > (rather.name === null && look !== rather.look ? near : far)) continue;
          const start = firstOf(sq, i), name = nameOf(size, ix, iz, start);
          if (gap > reachFor(look, name) || leftOut(look, name)) continue;
          rough.push({
            name, score: gap - CARRY.bigger * Math.min(length, form === STICK ? length : big) + offAim(mouth.x - dx, mouth.y - dy, mouth.z - dz) - first(name, look),
            make: () => {
              const load = loadOf(sq, start, name);
              return load === null ? null : { load, place: load.home };
            },
          });
        }
      }
    }
  }
  const loose = (load: Load, place: Place): void => {
    const gap = Math.hypot(place.wx - mouth.x, place.height - mouth.y, place.wz - mouth.z) - load.size;
    if (gap <= reachFor(load.look, load.name)) rough.push({ name: load.name, score: gap - CARRY.bigger * Math.min(length, load.size) + offAim(place.wx, place.height, place.wz) - first(load.name, load.look), make: () => ({ load, place }) });
  };
  for (const l of store.lying.values()) if (!leftOut(l.load.look, l.load.name)) loose(l.load, l.at);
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
    if (gap > reachFor(load.look, load.name)) continue;
    // From her middle to where she would take it.
    outward(place, grip, c);
    set(c, c.x + place.wx - body.at.wx, c.y + place.height - body.height, c.z + place.wz - body.at.wz);
    const ahead = dot(c, body.forward), aside = Math.abs(dot(c, cross(side, body.up, body.forward)));
    if (ahead < AHEAD * length || aside > ahead * CARRY.side) continue;
    inward(place, set(a, body.at.wx - place.wx, body.height - place.height, body.at.wz - place.wz), b);
    nearestOn(load, b, c);
    if (Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z) < UNDER * length) continue;
    outward(place, grip, c);
    const heavy = load.mg > most, score = gap - CARRY.bigger * Math.min(length, load.size) + offAim(place.wx + c.x, place.height + c.y, place.wz + c.z) - (!heavy || load.name === rather.on || load.name === rather.name ? first(load.name, load.look) : -HEAVIER) + (load.mg > together ? 1e3 : 0);
    if (score >= bestScore) continue;
    bestScore = score;
    best = { load, place, grip, thick, heavy };
  }
  return best;
}
