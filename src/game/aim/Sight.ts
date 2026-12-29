/**
 * WHAT THE CROSSHAIR IS ON, and what is near her. By the line from the eye through the crosshair, and by nothing else.
 *
 * ON IT (`look`): of all there is to point at, what lies nearest to the line, near enough to HER, and with nothing in between. If there is nothing, the place on the ground where the line ends.
 *
 * NEAR HER (`nearest`): one thing out of all that is close to her and in the picture. Whatever is nearest to the crosshair comes first, and of two in one line the one nearer to her. The one that was it before
 * stays it until another is clearly better, or it would change with every step.
 *
 * WHAT IT COSTS is the feeling along a line, step by step, for anything in the way (`meets`). So first everything is put in order by where it is, which costs next to nothing, and only the best few are felt for.
 *
 * It is looked for a few times a second, and what was found is followed in every frame (`scene/Pointer.ts`), so that whatever is marked stays marked while it moves.
 *
 * Pure, but for the parts of the world it is handed.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { ORDERS } from '../orders/contract';
import { v3, type Vec3 } from '../vec';
import { offLine, type Line, type Target } from './contract';

export interface SightOptions {
  readonly surface: () => SurfaceWorld;
  /** All there is within `reach` of her, but for what lies where the line meets the ground, which `lying` says. */
  readonly all: () => Iterable<Target>;
  readonly lying: (at: Vec3) => Target | null;
}

/** Something near her. */
export interface Close {
  readonly name: string;
  readonly at: Vec3;
  readonly round: number;
  /** How much less it matters than food, water and seeds, in the same measure as `NEAR.apart`. */
  readonly less: number;
  /** All of it, once it comes into question. Null: it is no use to her after all. `names`: with the crosshair right on it, where there is something to be said of it all the same. */
  readonly make: () => Target | null;
  readonly names?: () => Target | null;
}

const { aim: REACH } = ORDERS;
/** So far off the line, as a share of how far away it is, something still counts, and how much more or less than the rest each sort does. Small things lie close together: there the crosshair has to be right on one. */
const OFF = 0.06, RIGHT_ON = 0.028, LIKES: Readonly<Record<Target['sort'], number>> = { insect: -0.02, player: -0.012, ant: 0, food: 0.012, thing: 0.02, spot: 1, web: 1 };
/** A step along the line, cm: no shorter than this and so much more for each cm it is away already, and no longer than solids are asked for. */
const STEP = { least: 0.12, more: 0.012, most: 2.4 }, STEPS = 110;
/** What stands so far before something doesn't hide it, cm: it lies on the ground, and the line comes in flat. Before something small and near it is less, or the pebble it lies behind wouldn't count. */
const BEFORE = 0.8, RIGHT_BEFORE = 0.3;
/**
 * Near her. `aside`: farther off the line than this it is out of the picture, as a share of how far away it is. `apart`: a cm farther from her counts like so much farther off the line. `stays`: so much better another
 * has to be than the one that was it, and `leaves`: so much farther than the rest that one may be. `asks`: of so many it is asked whether she could use them, and `tries`: so many are felt for.
 */
const NEAR = { aside: 0.95, apart: 0.035, stays: 0.06, leaves: 1.15, asks: 8, tries: 3 };

const hit = newHit(), at = { wx: 0, wz: 0 } as { wx: number; wz: number };

/** How far along the line there is something in the way, cm, or null: nothing within `far`. */
export function meets(surface: Pick<SurfaceWorld, 'nearest'>, eye: Vec3, dir: Vec3, far: number): number | null {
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

  /** `line`: from where the picture is taken, through the crosshair. `her`: where she is. `beside`: what is nearer to the eye than this is beside her or behind her, cm. `close`: what lies about near her. */
  look(line: Line, her: Vec3, beside: number, close: readonly Close[] = NONE): Target | null {
    const { from: eye, way: dir } = line, surface = this.options.surface(), good: { readonly one: Pick<Target, 'name' | 'at' | 'round'>; readonly make: () => Target | null; readonly off: number; readonly small: boolean }[] = [];
    for (const one of this.options.all()) {
      const { off: aside, along: t } = offLine(line, one.at);
      if (t < beside || Math.hypot(one.at.x - her.x, one.at.y - her.y, one.at.z - her.z) > REACH[one.sort]) continue;
      const off = Math.max(0, aside - one.round) / t;
      if (off < OFF) good.push({ one, make: () => one, off: off + LIKES[one.sort] + t * 2e-4, small: false });
    }
    for (const one of close) {
      const { off: aside, along: t } = offLine(line, one.at), off = Math.max(0, aside - one.round) / t;
      if (t > 0.2 && off < RIGHT_ON) good.push({ one, make: one.names ?? one.make, off: off + LIKES.thing + t * 2e-4, small: true });
    }
    good.sort((a, b) => a.off - b.off);
    // A worm is many places long: when the best of them is hidden another may not be.
    const tried = new Map<string, number>();
    for (const { one, make, small } of good) {
      const times = tried.get(one.name) ?? 0;
      if (times >= 2 || (times === 0 && tried.size >= 3)) continue;
      const target = make();
      if (target === null) continue;
      tried.set(one.name, times + 1);
      if (this.isClear(surface, eye, one, small)) return target;
    }
    const far = meets(surface, eye, dir, REACH.spot * 1.6);
    if (far === null) return null;
    const spot = v3(eye.x + dir.x * far, eye.y + dir.y * far, eye.z + dir.z * far);
    if (Math.hypot(spot.x - her.x, spot.y - her.y, spot.z - her.z) > REACH.spot) return null;
    return this.options.lying(spot) ?? { sort: 'spot', name: '', title: 'This spot', at: spot, round: 0.12, foe: '', food: '' };
  }

  /** The one of these, all of them near her, that is worth being shown, or null. `far`: no farther from her than this, cm. `was`: the one it was last, by name. */
  nearest(line: Line, her: Vec3, close: readonly Close[], far: number, was: string | null): Target | null {
    const good: { readonly one: Close; readonly score: number }[] = [];
    for (const one of close) {
      const away = Math.max(0, Math.hypot(one.at.x - her.x, one.at.y - her.y, one.at.z - her.z) - one.round), same = one.name === was;
      if (away > far * (same ? NEAR.leaves : 1)) continue;
      const { off, along } = offLine(line, one.at), aside = Math.max(0, off - one.round) / along;
      if (along < 0.2 || aside > NEAR.aside) continue;
      good.push({ one, score: aside + away * NEAR.apart + one.less - (same ? NEAR.stays : 0) });
    }
    good.sort((a, b) => a.score - b.score);
    const surface = this.options.surface(), done = new Set<string>();
    let felt = 0;
    for (const { one } of good) {
      if (done.has(one.name)) continue;
      if (done.size >= NEAR.asks || felt >= NEAR.tries) break;
      done.add(one.name);
      const target = one.make();
      if (target === null) continue;
      felt += 1;
      if (this.isClear(surface, line.from, one, true)) return target;
    }
    return null;
  }

  private isClear(surface: SurfaceWorld, eye: Vec3, { at: to, round }: Pick<Target, 'at' | 'round'>, small: boolean): boolean {
    // To the top of it: its middle may be half in the grass.
    const x = to.x - eye.x, y = to.y + round * (small ? 1 : 0.5) - eye.y, z = to.z - eye.z, far = Math.hypot(x, y, z) || 1, hits = meets(surface, eye, v3(x / far, y / far, z / far), far - round - (small ? RIGHT_BEFORE : BEFORE));
    return hits === null;
  }
}

const NONE: readonly Close[] = Object.freeze([]);
