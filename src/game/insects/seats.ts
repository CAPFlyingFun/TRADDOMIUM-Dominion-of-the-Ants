/**
 * HOW AN INSECT SITS. The engine puts it on the one point under its middle, upright. The ground is lumps as high as a fly is
 * wide, so that way three of its feet were in the soil and three in the air. Here the ground is asked under all six, and the
 * fly leans as they lie and stands on the highest: a flat floor laid through six points. It is asked once, when it sits down.
 * ON A PLANT the engine goes by a round stem and the middle of a leaf, and what is drawn has flat sides: an aphid hung as much as two of its own lengths
 * beside it (Joshua, 2026-12-27). There it is set on whatever really is nearest.
 * WHERE IT EATS it sits on that (`wildlife/larder.ts`): on a flower, a green leaf or a bark as those are drawn, on a dead leaf or the back of something dead as that is told, and on anything else by its six feet.
 * Pure.
 */
import { unitsOfMm } from '../../engine/creatures/species';
import type { CreatureState } from '../../engine/creatures/state';
import { world, type WorldPoint } from '../../engine/world/coords';
import { newHit, type SurfaceHit } from '../ground/surface';
import type { Place } from '../wildlife/larder';
import { SITTING } from './wild';

/** Where the fly's feet are, read off the model, from its middle: to its right, and ahead. In its own lengths. */
const FEET = [[-0.41, 0.62], [0.41, 0.62], [-0.56, 0.2], [0.56, 0.2], [-0.44, -0.41], [0.44, -0.41]] as const;
/** The steepest it leans, and how much of the highest lump under a foot it stands on. */
const STEEPEST = 0.8, ON_TOP = 0.7;
/** It settles in so many seconds. */
const SETTLES = 0.12;

/** cm: no farther than this is a plant from an insect that sits on it, and so near it is on it. */
const HOLDS = 1.2, TOUCHES = 0.004;

/** Where one sits on a plant. */
interface Perch {
  readonly from: { readonly wx: number; readonly height: number; readonly wz: number };
  readonly at: WorldPoint;
  readonly height: number;
  readonly up: CreatureState['up'];
}

interface Seat {
  wx: number;
  wz: number;
  heading: number;
  /** cm over the point under its middle. */
  rise: number;
  up: CreatureState['up'];
  settled: number;
}

export class Seats {
  private readonly seats = new Map<string, Seat>();
  private readonly perches = new Map<string, Perch>();
  private readonly hit = newHit();

  /** `topAt`: how high whatever lies on top is there. `nearest`: what is nearest, near her; false: too far off to be looked at. `placeOf`: where one has come to eat, or null: nowhere. */
  constructor(private readonly topAt: (at: WorldPoint) => number, private readonly nearest: (at: WorldPoint, height: number, out: SurfaceHit) => boolean = () => false, private readonly placeOf: (c: CreatureState) => Place | null = () => null) {}

  /** The same insect as it sits, or just as it is while it is in the air, on a plant or far off. */
  sit(c: CreatureState, dt: number): CreatureState {
    if (c.hostId !== null && c.tier !== 'far') {
      const place = this.placeOf(c);
      if (place === null) return this.cling(c);
      if (place.on !== null) return !SITTING.has(c.behaviour) ? c : place.what === 'nectar' || place.what === 'sap' ? this.cling({ ...c, up: place.on.up }) : { ...c, up: place.on.up };
    }
    if (c.tier === 'far' || !SITTING.has(c.behaviour) || c.up.y < 0.99 || Math.abs(this.topAt(c.at) - c.height) > unitsOfMm(c.lengthMm) * 0.2) {
      this.seats.delete(c.id);
      return c;
    }
    let seat = this.seats.get(c.id);
    if (seat === undefined || Math.hypot(seat.wx - c.at.wx, seat.wz - c.at.wz) > 0.02 || Math.abs(seat.heading - c.heading) > 0.1) {
      seat = { ...this.seatAt(c), settled: seat?.settled ?? 0 };
      this.seats.set(c.id, seat);
    }
    seat.settled = Math.min(1, seat.settled + dt / SETTLES);
    return { ...c, height: c.height + seat.rise * seat.settled, up: seat.up };
  }

  /** The same one on the leaf or stem it is on, as that is drawn. */
  private cling(c: CreatureState): CreatureState {
    const { hit } = this;
    let perch = this.perches.get(c.id);
    if (perch === undefined || Math.hypot(perch.from.wx - c.at.wx, perch.from.height - c.height, perch.from.wz - c.at.wz) > 0.01) {
      let { at, height } = c, up = c.up;
      if (!this.nearest(at, height, hit) || Math.abs(hit.distance) > HOLDS) return c;
      for (let i = 0; i < 4 && Math.abs(hit.distance) > TOUCHES; i += 1) {
        const { normal: n, distance: d } = hit;
        at = world(at.wx - n.x * d, at.wz - n.z * d);
        height -= n.y * d;
        this.nearest(at, height, hit);
      }
      up = { ...hit.normal };
      perch = { from: { wx: c.at.wx, height: c.height, wz: c.at.wz }, at, height, up };
      this.perches.set(c.id, perch);
    }
    return { ...c, at: perch.at, height: perch.height, up: perch.up };
  }

  /** Let go of those that are no longer there. */
  forget(all: readonly CreatureState[]): void {
    if (this.perches.size > all.length) {
      const here = new Set(all.map((c) => c.id));
      for (const id of this.perches.keys()) if (!here.has(id)) this.perches.delete(id);
    }
    if (this.seats.size <= all.length) return;
    const here = new Set(all.map((c) => c.id));
    for (const id of this.seats.keys()) if (!here.has(id)) this.seats.delete(id);
  }

  private seatAt(c: CreatureState): Omit<Seat, 'settled'> {
    const long = unitsOfMm(c.lengthMm), s = Math.sin(c.heading), k = Math.cos(c.heading), n = FEET.length;
    const feet = FEET.map(([x, z]) => {
      const dx = (x * k + z * s) * long, dz = (-x * s + z * k) * long, top = this.topAt(world(c.at.wx + dx, c.at.wz + dz));
      return { dx, dz, h: (Number.isFinite(top) ? top : c.height) - c.height };
    });
    // The flat floor that comes nearest to all six: h = a + p dx + q dz.
    const mean = (f: (foot: (typeof feet)[number]) => number): number => feet.reduce((sum, foot) => sum + f(foot), 0) / n;
    const mx = mean((f) => f.dx), mz = mean((f) => f.dz), mh = mean((f) => f.h);
    const xx = mean((f) => (f.dx - mx) ** 2), xz = mean((f) => (f.dx - mx) * (f.dz - mz)), zz = mean((f) => (f.dz - mz) ** 2), xh = mean((f) => (f.dx - mx) * (f.h - mh)), zh = mean((f) => (f.dz - mz) * (f.h - mh));
    const det = xx * zz - xz * xz;
    let p = (xh * zz - zh * xz) / det, q = (zh * xx - xh * xz) / det;
    const steep = Math.hypot(p, q);
    if (steep > STEEPEST) {
      p *= STEEPEST / steep;
      q *= STEEPEST / steep;
    }
    const a = mh - p * mx - q * mz, over = Math.max(...feet.map((f) => f.h - (a + p * f.dx + q * f.dz))), l = Math.hypot(p, 1, q);
    return { wx: c.at.wx, wz: c.at.wz, heading: c.heading, rise: a + ON_TOP * Math.max(0, over), up: { x: -p / l, y: 1 / l, z: -q / l } };
  }
}
