/**
 * THE TUNNEL OF ONE WORM, from the plan (`tunnel.ts`) to a hole one can walk into. It is dug a little in every frame while the
 * worm throws itself about, and there for everybody to see from the moment it goes in: then the ground has a hole, what
 * lay there is gone, and she, the camera and the light find their way in as into a nest.
 *
 * One at a time. It falls in again when nobody is in it or near it.
 */
import * as THREE from 'three';
import { local, world, type WorldPoint } from '../../engine/world/coords';
import { toWorld } from '../../engine/world/origin';
import type { GroundDetail } from '../ground/GroundDetail';
import { LIP, Nest } from '../nest/Nest';
import { lightTunnel } from '../nest/nestLight';
import { NestCoats, NestView } from '../nest/NestView';
import { skinning, type Skin } from '../nest/skin';
import { v3, type Vec3 } from '../vec';
import { WIDE, type BurrowPlan } from './tunnel';

/** What digging may take of a frame, ms. */
const DIGGING = 2.5;
/** Small things are cleared so far round the hole, past its rim, cm. */
const CLEARED = 0.5;
/** From one place on its floor to the next, cm. */
const PIECE = 0.7;

export class Burrow {
  /** The one that is there, or being dug. */
  nest: Nest | null = null;
  /** It can be gone into. */
  open = false;
  /** Along its floor from the hole to the hollow at its end, x = wx, y = height, z = wz. */
  floor: readonly Vec3[] = [];
  private skin: Skin | null = null;
  private work: Generator<undefined, Skin> | null = null;
  private view: NestView | null = null;
  private putBack: (() => void) | null = null;
  private readonly lean = { x: 0, z: 0 };
  private readonly her = new THREE.Vector3();
  private coats: NestCoats | null = null;

  constructor(private readonly options: { readonly detail: GroundDetail; readonly scene: THREE.Object3D; readonly baseHeight: (at: WorldPoint) => number }) {}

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
    const base = (x: number, z: number): number => baseHeight(world(at.wx + x, at.wz + z)), step = 20;
    this.lean.x = (base(step, 0) - base(-step, 0)) / (2 * step);
    this.lean.z = (base(0, step) - base(0, -step)) / (2 * step);
    this.work = skinning(nest.hollow, (x, z) => height(x, z) - nest.base);
    this.floor = floorOf(nest, height);
  }

  /** It is dug, and only has to be opened. */
  get ready(): boolean {
    return this.skin !== null;
  }

  /** Dig on. `enough`: until that says so. */
  dig(began = performance.now()): void {
    if (this.work === null) return;
    do {
      const { done, value } = this.work.next();
      if (done !== true) continue;
      this.skin = value;
      this.work = null;
      return;
    } while (performance.now() - began < DIGGING);
  }

  /** Now there is a hole. */
  enter(): void {
    const { nest, skin, options: { detail, scene, baseHeight } } = this;
    if (this.open || nest === null || skin === null) return;
    this.open = true;
    this.coats ??= new NestCoats(detail.paint);
    this.putBack = detail.clearRound(nest.at, WIDE + LIP + CLEARED);
    detail.setBurrow(nest);
    this.view = new NestView(nest, skin, detail.paint, this.coats, (wx, wz) => baseHeight(world(wx, wz)));
    scene.add(this.view.group);
  }

  close(): void {
    const { detail } = this.options;
    if (this.open) {
      this.view?.dispose();
      detail.setBurrow(null);
      this.putBack?.();
      lightTunnel(null, this.lean);
    }
    this.view = this.putBack = this.nest = this.skin = this.work = null;
    this.open = false;
    this.floor = [];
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
function floorOf(nest: Nest, height: (x: number, z: number) => number): Vec3[] {
  const { at, base, plan: { tunnels: [{ points }] } } = nest, out: Vec3[] = [];
  // Its first point is out in the air.
  for (let i = 2; i < points.length; i += 1) {
    const a = points[i - 1], b = points[i], pieces = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / PIECE));
    for (let k = i === 2 ? 0 : 1; k <= pieces; k += 1) {
      const t = k / pieces, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t, ground = height(x, z) + 0;
      out.push(v3(at.wx + x, nest.floorUnder(at.wx + x, base + y, at.wz + z, ground) ?? Math.min(ground, base + y), at.wz + z));
    }
  }
  return out;
}
