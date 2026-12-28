/**
 * WHAT THE CROSSHAIR IS ON: of all there is to point at, what lies nearest to the line from the eye through it, near enough to HER, and with nothing in between. If there is
 * nothing, the place on the ground where that line ends.
 *
 * It is looked for a few times a second, and what was found is followed in every frame (`where`), so that whatever is marked stays marked while it moves.
 *
 * Pure, but for the parts of the world it is handed.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { ORDERS, type AimSort } from './contract';
import type { Aimed } from './Signals';
import { v3, type Vec3 } from '../vec';

/** Something that can be pointed at. */
export type Sighted = Aimed;

export interface SightOptions {
  readonly surface: () => SurfaceWorld;
  /** All there is within `reach` of her, but for what lies where the line meets the ground, which `lying` says. */
  readonly all: () => Iterable<Sighted>;
  readonly lying: (at: Vec3) => Sighted | null;
}

const { aim: REACH } = ORDERS;
/** So far off the line, as a share of how far away it is, something still counts, and how much more or less than the rest each sort does. */
const OFF = 0.06, LIKES: Readonly<Record<AimSort, number>> = { insect: -0.02, player: -0.012, ant: 0, food: 0.012, thing: 0.02, spot: 1 };
/** A step along the line, cm: no shorter than this and so much more for each cm it is away already, and no longer than solids are asked for. */
const STEP = { least: 0.12, more: 0.012, most: 2.4 }, STEPS = 110;
/** What stands so far before something doesn't hide it, cm: it lies on the ground, and the line comes in flat. */
const BEFORE = 0.8;

const hit = newHit(), at = { wx: 0, wz: 0 } as { wx: number; wz: number };

/** How far along the line there is something in the way, cm, or null: nothing within `far`. */
export function meets(surface: SurfaceWorld, eye: Vec3, dir: Vec3, far: number): number | null {
  for (let t = 0, i = 0; t < far && i < STEPS; i += 1) {
    at.wx = eye.x + dir.x * t;
    at.wz = eye.z + dir.z * t;
    const { distance } = surface.nearest(at as WorldPoint, eye.y + dir.y * t, hit);
    if (distance < 0.04) return t;
    t += Math.max(STEP.least + STEP.more * t, Math.min(STEP.most, distance * 0.92));
  }
  return null;
}

export class Sight {
  constructor(private readonly options: SightOptions) {}

  /** `eye`, `dir`: where the picture is taken from, and through the crosshair, unit. `her`: where she is. `near`: what is nearer to the eye than this is beside her or behind her, cm. */
  look(eye: Vec3, dir: Vec3, her: Vec3, near: number): Aimed | null {
    const surface = this.options.surface(), good: { readonly one: Sighted; readonly off: number }[] = [];
    for (const one of this.options.all()) {
      const x = one.at.x - eye.x, y = one.at.y - eye.y, z = one.at.z - eye.z, t = x * dir.x + y * dir.y + z * dir.z;
      if (t < near || Math.hypot(one.at.x - her.x, one.at.y - her.y, one.at.z - her.z) > REACH[one.sort]) continue;
      const off = Math.max(0, Math.hypot(x - dir.x * t, y - dir.y * t, z - dir.z * t) - one.round) / t;
      if (off < OFF) good.push({ one, off: off + LIKES[one.sort] + t * 2e-4 });
    }
    good.sort((a, b) => a.off - b.off);
    // A worm is many places long: when the best of them is hidden another may not be.
    const tried = new Map<string, number>();
    for (const { one } of good) {
      const times = tried.get(one.name) ?? 0;
      if (times >= 2 || (times === 0 && tried.size >= 3)) continue;
      tried.set(one.name, times + 1);
      if (this.isClear(surface, eye, one)) return one;
    }
    const far = meets(surface, eye, dir, REACH.spot * 1.6);
    if (far === null) return null;
    const spot = v3(eye.x + dir.x * far, eye.y + dir.y * far, eye.z + dir.z * far);
    if (Math.hypot(spot.x - her.x, spot.y - her.y, spot.z - her.z) > REACH.spot) return null;
    return this.options.lying(spot) ?? { sort: 'spot', name: '', title: 'This spot', at: spot, round: 0.12, foe: '', food: '' };
  }

  private isClear(surface: SurfaceWorld, eye: Vec3, { at: to, round }: Sighted): boolean {
    // To the top of it: its middle may be half in the grass.
    const x = to.x - eye.x, y = to.y + round * 0.5 - eye.y, z = to.z - eye.z, far = Math.hypot(x, y, z) || 1, hits = meets(surface, eye, v3(x / far, y / far, z / far), far - round - BEFORE);
    return hits === null;
  }
}
