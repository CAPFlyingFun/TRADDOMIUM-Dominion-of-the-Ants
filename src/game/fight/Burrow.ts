/**
 * THE TUNNEL OF ONE WORM, from the plan (`tunnel.ts`) to a hollow one can walk into. Its walls are worked out a little in every
 * frame: the first stretch while the worm throws itself about, and each of the others a little before it gets there. It is dug right before the worm's head (`dig`), no farther than that, for feet, camera, light and
 * the picture alike: her ground, the floor for what is let go of in there and the walls all ask the one hollow, and that ends
 * where the worm has come to. What it has dug stays (`BURROW.falls`), so that ants can go in after it.
 *
 * One at a time.
 */
import * as THREE from 'three';
import { local, world, type WorldPoint } from '../../engine/world/coords';
import { toWorld } from '../../engine/world/origin';
import type { Rail } from '../controls/AntCamera';
import type { GroundDetail } from '../ground/GroundDetail';
import { Nest } from '../nest/Nest';
import { lightTunnel } from '../nest/nestLight';
import { NestCoats, NestView } from '../nest/NestView';
import { skinning, type Skin } from '../nest/skin';
import { BURROW } from '../settings';
import { normalize, set, tangent, v3, type Vec3 } from '../vec';
import { Bore, stretchesOf } from './bore';
import { BEYOND, type BurrowPlan } from './tunnel';

/** What working out its walls may take of a frame, ms. */
const WORKING = 2.5;
/** Small things are cleared so far round the hole, past its rim, cm. */
const CLEARED = 0.3;
/** From one place on its floor to the next, cm. */
const PIECE = 0.5;
/** Whoever is told the way through it is told every so manieth of those. */
const STRIDE = 3;
const NO_WAY: readonly Vec3[] = Object.freeze([]);
/** Its walls come later, stretch by stretch. */
const NO_SKIN: Skin = { position: new Float32Array(0), normal: new Float32Array(0), open: new Float32Array(0), lumps: [] };
/** A step this small is not worth moving a corner for, cm. */
const LEAST = 0.02;

export class Burrow {
  /** The one that is there, or being worked out. */
  nest: Nest | null = null;
  /** There is a hole to go in by. */
  open = false;
  /** Along its floor from the hole to its end, x = wx, y = height, z = wz, and how far along its middle each of those is, cm. All of it, dug or not. */
  floor: readonly Vec3[] = [];
  floorAt: readonly number[] = [];
  /** How far along its middle it is dug, from the hole on, cm; and how far it can be. */
  dug = 0;
  long = 0;
  /** What was dug and what was worked out in the last frame, ms. */
  took = 0;
  /** Its walls, stretch by stretch, and how far those go that are worked out, cm from where its line begins, out in the air. */
  private readonly bores: Bore[] = [];
  private worked = 0;
  private work: Generator<undefined, void> | null = null;
  private view: NestView | null = null;
  private putBack: (() => void) | null = null;
  private step = 0;
  private readonly lean = { x: 0, z: 0 };
  private readonly her = new THREE.Vector3();
  private coats: NestCoats | null = null;

  constructor(private readonly options: { readonly detail: GroundDetail; readonly scene: THREE.Object3D; readonly baseHeight: (at: WorldPoint) => number }) {}

  /** Half as wide as it is, cm. */
  get wide(): number {
    return this.nest?.plan.mouths[0].radius ?? 0;
  }

  /** So many stretches of its line are dug, the one out in the air counted. */
  get pieces(): number {
    const points = this.nest?.plan.tunnels[0].points ?? [];
    let n = 1;
    for (let far = 0; n + 1 < points.length; n += 1) {
      far += Math.hypot(points[n + 1].x - points[n].x, points[n + 1].y - points[n].y, points[n + 1].z - points[n].z);
      if (far > this.dug + LEAST) break;
    }
    return n;
  }

  /** For the performance reports, while something goes on at it. */
  get cost(): { readonly digging: { readonly ms: number; readonly dug: number; readonly of: number } } | null {
    return this.took === 0 ? null : { digging: { ms: Math.round(this.took * 1000) / 1000, dug: Math.round(this.dug * 10) / 10, of: Math.round(this.long * 10) / 10 } };
  }

  /** Begin on another. The last one is gone. */
  begin({ at, plan }: BurrowPlan): void {
    this.close();
    const { detail, baseHeight } = this.options, nest = new Nest(at, 0, 0, 0, plan), spot = { wx: 0, wz: 0 }, height = (x: number, z: number): number => {
      spot.wx = at.wx + x;
      spot.wz = at.wz + z;
      return detail.heightAt(spot as WorldPoint);
    };
    nest.base = baseHeight(at);
    this.nest = nest;
    const base = (x: number, z: number): number => baseHeight(world(at.wx + x, at.wz + z)), far = 20;
    this.lean.x = (base(far, 0) - base(-far, 0)) / (2 * far);
    this.lean.z = (base(0, far) - base(0, -far)) / (2 * far);
    this.step = this.wide * BURROW.dots;
    this.work = this.working(nest, height);
  }

  /** The walls of its first stretch are worked out, and it can be dug. */
  get ready(): boolean {
    return this.bores.length > 0;
  }

  /** How far it can be dug by now, cm from the hole: up to where its walls are worked out, less what its round end takes. */
  get room(): number {
    return this.worked >= this.long + BEYOND ? this.long : Math.max(0, this.worked - BEYOND - this.wide - 4 * this.step);
  }

  /** Once a frame: work on, but never much farther than the worm has come. `to`: until so much of it is done, cm, however long that takes. */
  prepare(to: number | null = null): void {
    const began = performance.now();
    this.took = 0;
    while (this.work !== null && (to === null ? performance.now() - began < WORKING && (!this.ready || this.room < Math.min(this.long, this.dug + BURROW.sees)) : !this.ready || this.room < Math.min(this.long, to))) if (this.work.next().done === true) this.work = null;
    if (this.work !== null || to !== null) this.took = performance.now() - began;
  }

  /** From one end to the other, a little to a step. */
  private *working(nest: Nest, height: (x: number, z: number) => number): Generator<undefined, void> {
    // A hollow of its own for the walls: this one is dug bit by bit.
    const { hollow, plan: { tunnels: [{ points, radii }] } } = new Nest(nest.at, 0, 0, 0, nest.plan), { floor, floorAt } = yield* floorOf(nest, height);
    this.floor = floor;
    this.floorAt = floorAt;
    this.long = floorAt[floorAt.length - 1] ?? 0;
    for (const { to, only } of stretchesOf(points, radii, BURROW.stretch)) {
      const bore = yield* Bore.making(yield* skinning(hollow, (x, z) => height(x, z) - nest.base, this.step, only), points, radii);
      this.bores.push(bore);
      this.worked = to;
      this.show(bore);
      yield;
    }
  }

  /** Its walls are there, as much of them as is dug. */
  private show(bore: Bore): void {
    const { view, dug, long } = this;
    if (view === null) return;
    view.grow(bore.skin);
    view.show(this.bores.indexOf(bore), bore.cut(dug >= long ? Infinity : BEYOND + dug, this.step));
  }

  /** It is dug as far as this now, cm from the hole on, if it wasn't already. The first of it is a small hole that gets wider. */
  dig(far: number): void {
    const { nest, bores, options: { detail, scene, baseHeight } } = this, to = Math.min(this.room, far);
    if (nest === null || !this.ready || (this.open && to < this.dug + LEAST && !(to === this.long && this.dug < to))) return;
    const began = performance.now();
    this.dug = Math.max(this.dug, to);
    if (!this.open) {
      this.open = true;
      this.coats ??= new NestCoats(detail.paint);
      this.putBack = detail.clearRound(nest.at, this.wide + nest.lip + CLEARED);
      nest.hollow.openTo(BEYOND);
      detail.setBurrow(nest);
      this.view = new NestView(nest, NO_SKIN, detail.paint, this.coats, (wx, wz) => baseHeight(world(wx, wz)));
      scene.add(this.view.group);
      for (const bore of bores) this.show(bore);
    }
    const end = this.dug >= this.long ? Infinity : BEYOND + this.dug;
    nest.hollow.openTo(end);
    bores.forEach((bore, i) => this.view?.show(i, bore.cut(end, this.step)));
    if (this.view !== null) this.view.wide = Math.min(1, 0.25 + this.dug / (1.5 * this.wide));
    this.took += performance.now() - began;
  }

  close(): void {
    const { detail } = this.options;
    if (this.open) {
      this.view?.dispose();
      detail.setBurrow(null);
      this.putBack?.();
      lightTunnel(null, this.lean);
    }
    this.view = this.putBack = this.nest = this.work = null;
    this.bores.length = 0;
    this.open = false;
    this.floor = [];
    this.floorAt = [];
    this.dug = this.long = this.worked = 0;
  }

  /** Is this point in it, under the ground? */
  holds(at: WorldPoint, height: number): boolean {
    const { nest, open } = this;
    return open && nest !== null && nest.under(at.wx, at.wz) && nest.holds(at.wx, height, at.wz, this.options.detail.heightAt(at));
  }

  /** Is this ant in it? By her feet, or a little over them if those are just in the wall. */
  hasIn({ at, height, up }: { readonly at: WorldPoint; readonly height: number; readonly up: Vec3 }): boolean {
    return this.holds(at, height) || this.holds(world(at.wx + up.x * 0.15, at.wz + up.z * 0.15), height + up.y * 0.15);
  }

  /** For the camera of somebody who is in it: its middle where she is, from out in the air to its end. Null: she isn't in it. */
  rail(body: { readonly at: WorldPoint; readonly height: number; readonly up: Vec3 }): Rail | null {
    const { nest } = this;
    if (nest === null || !this.hasIn(body)) return null;
    const { at: { wx, wz }, base, wide } = { at: nest.at, base: nest.base, wide: this.wide }, [{ points }] = nest.plan.tunnels, x = body.at.wx + body.up.x * 0.1 - wx, y = body.height + body.up.y * 0.1 - base, z = body.at.wz + body.up.z * 0.1 - wz;
    let least = Infinity, here = 0, share = 0;
    for (let i = 0; i + 1 < points.length; i += 1) {
      const a = points[i], b = points[i + 1], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / (dx * dx + dy * dy + dz * dz)));
      const far = (x - a.x - dx * t) ** 2 + (y - a.y - dy * t) ** 2 + (z - a.z - dz * t) ** 2;
      if (far >= least) continue;
      least = far;
      here = i;
      share = t;
    }
    const at = (on: number, out: Vec3): Vec3 => {
      let i = here, t = share, left = on;
      for (;;) {
        const a = points[i], b = points[i + 1], long = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), to = t + left / long;
        if ((to > 1 && i + 2 < points.length) || (to < 0 && i > 0)) {
          left -= to > 1 ? (1 - t) * long : -t * long;
          t = to > 1 ? 0 : 1;
          i += to > 1 ? 1 : -1;
          continue;
        }
        const k = Math.min(1, Math.max(0, to));
        return set(out, wx + a.x + (b.x - a.x) * k, base + a.y + (b.y - a.y) * k, wz + a.z + (b.z - a.z) * k);
      }
    };
    // Evened out over a stretch as long as it is wide, or it would go round a bend in jerks.
    const before = at(-wide, v3()), after = at(wide, v3()), along = normalize(v3(after.x - before.x, after.y - before.y, after.z - before.z)), up = normalize(tangent(v3(), { x: 0, y: 1, z: 0 }, along));
    return { along, up, wide, at };
  }

  /** From its hole down to that place, a step at a time, for whoever walks there. None: that isn't in it. */
  wayDown({ x, y, z }: Vec3): readonly Vec3[] {
    return this.holds(world(x, z), y) ? this.steps(x, y, z) : NO_WAY;
  }

  /** From there up to its hole and a little way off. None: she isn't in it. */
  wayOut(body: { readonly at: WorldPoint; readonly height: number; readonly up: Vec3 }): readonly Vec3[] {
    if (!this.hasIn(body)) return NO_WAY;
    const way = [...this.steps(body.at.wx, body.height, body.at.wz)].reverse(), { floor, wide } = this, a = floor[0], b = floor[Math.min(floor.length - 1, 6)], l = Math.hypot(a.x - b.x, a.z - b.z) || 1, off = 3 * wide + 1;
    const at = world(a.x + ((a.x - b.x) / l) * off, a.z + ((a.z - b.z) / l) * off);
    return [...way, v3(at.wx, this.options.detail.heightAt(at), at.wz)];
  }

  /** Along its floor from the hole to where that is nearest to a point. */
  private steps(x: number, y: number, z: number): readonly Vec3[] {
    const { floor } = this;
    let to = 0, least = Infinity;
    floor.forEach((p, i) => {
      const far = Math.hypot(p.x - x, p.y - y, p.z - z);
      if (far >= least) return;
      least = far;
      to = i;
    });
    return floor.filter((_, i) => i <= to && (i % STRIDE === 0 || i === to));
  }

  /** How far it is from its hole, cm. */
  off(at: WorldPoint): number {
    return this.nest === null ? Infinity : Math.hypot(this.nest.at.wx - at.wx, this.nest.at.wz - at.wz);
  }

  /** Once a frame, when the origin and the camera are in their places. `feet`: hers in the scene. */
  update(feet: THREE.Vector3, eye: THREE.Vector3): void {
    if (!this.open || this.nest === null) return;
    this.view?.update(this.her.copy(feet), this.holds(toWorld(local(eye.x, eye.z)), eye.y), this.options.detail.fine);
    lightTunnel(this.nest, this.lean);
  }

  /** All that is drawn of it. */
  get group(): THREE.Object3D | null {
    return this.view?.group ?? null;
  }

  dispose(): void {
    this.close();
    this.coats?.dispose();
  }
}

/** Down from its middle to its floor, all along it. */
function* floorOf(nest: Nest, height: (x: number, z: number) => number): Generator<undefined, { readonly floor: Vec3[]; readonly floorAt: number[] }> {
  const { at, base, plan: { tunnels: [{ points }] } } = nest, floor: Vec3[] = [], floorAt: number[] = [];
  let far = 0;
  // Its first point is out in the air.
  for (let i = 2; i < points.length; i += 1) {
    yield;
    const a = points[i - 1], b = points[i], long = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), pieces = Math.max(1, Math.round(long / PIECE));
    for (let k = i === 2 ? 0 : 1; k <= pieces; k += 1) {
      const t = k / pieces, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t, ground = height(x, z);
      floor.push(v3(at.wx + x, nest.floorUnder(at.wx + x, base + y, at.wz + z, ground) ?? Math.min(ground, base + y), at.wz + z));
      floorAt.push(far + long * t);
    }
    far += long;
  }
  return { floor, floorAt };
}
