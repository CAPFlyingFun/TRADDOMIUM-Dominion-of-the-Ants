/**
 * THE HOME NEST IN THE GAME: puts it in its place, draws it, and says when nothing
 * outside it can be seen.
 */
import * as THREE from 'three';
import type { WorldPoint } from '../../engine/world/coords';
import { toWorld } from '../../engine/world/origin';
import { local } from '../../engine/world/coords';
import type { GroundDetail } from '../ground/GroundDetail';
import type { Vec3 } from '../vec';
import { Nest } from './Nest';
import { lightNest } from './nestLight';
import { Lookout } from './lookout';
import { NestView } from './NestView';
import { seesOut, spotsOf } from './outlook';
import { siteOf, type NestSite, FIRST_HOME } from './catalog';
import { designOf } from './site';
import type { AntPose } from '../ants/body';
import { bodyLength } from '../ants/kinds';
import { CombinedSurface, type SurfaceWorld } from '../ground/surface';
import { CAVE, type WorldSettings } from '../settings';
import { Residents } from './Residents';
import { furnish, type Lying } from './rooms';

/** The island goes on being drawn this long after it was last seen, s: she may only have looked round. */
const LINGER = 0.4;
/** cm over her feet. */
const OVER = 0.15;

export interface HomeNestOptions {
  readonly detail: GroundDetail;
  readonly scene: THREE.Object3D;
  /** The survey's own height. */
  readonly baseHeight: (at: WorldPoint) => number;
  readonly settings: WorldSettings;
}

export class HomeNest {
  nest!: Nest;
  view!: NestView;
  private residents!: Residents;
  /** The bare floors and walls, for whoever is set down on them. */
  private readonly bare: SurfaceWorld;
  private spots: readonly Vec3[] = [];
  private settings!: WorldSettings;
  private readonly lookout = new Lookout();
  private unseen = 0;
  private built = NaN;
  private readonly her = new THREE.Vector3();
  private readonly lean = { x: 0, z: 0 };
  /** Is anything outside to be seen from where the eye is? */
  outside = true;
  /** Is the eye so far in that there is time to get all of it ready again on the way out? */
  deep = false;
  /** Is the eye in the nest? */
  inside = false;

  constructor(private readonly options: HomeNestOptions) {
    this.bare = new CombinedSurface(options.detail, null);
    this.build(options.settings);
  }

  /** Dig it to this design. */
  build(settings: WorldSettings): void {
    const { detail } = this.options;
    this.settings = settings;
    const site = siteOf(FIRST_HOME) as NestSite;
    this.nest = new Nest(site.at, designOf(site, settings.nestDesign), site.seed, site.faces);
    detail.setNest(this.nest);
    this.dress();
    this.spots = spotsOf(this.nest.plan.mouths);
    this.unseen = 0;
  }

  private dress(): void {
    const { detail, scene, baseHeight } = this.options, { nest } = this, base = (wx: number, wz: number): number => baseHeight({ wx, wz } as WorldPoint);
    (this.view as NestView | undefined)?.dispose();
    this.view = new NestView(nest, detail.paint, (wx, wz) => detail.heightAt({ wx, wz } as WorldPoint), base);
    this.built = nest.base;
    const step = nest.plan.mound.radius, { wx, wz } = nest.at;
    this.lean.x = (base(wx + step, wz) - base(wx - step, wz)) / (2 * step);
    this.lean.z = (base(wx, wz + step) - base(wx, wz - step)) / (2 * step);
    scene.add(this.view.group);
    (this.residents as Residents | undefined)?.dispose();
    const rooms = furnish(nest, this.bare, bodyLength('queen', this.settings));
    this.residents = new Residents(rooms, { wx, height: nest.base, wz });
    detail.setResidents(rooms.solids);
    scene.add(this.residents.group, this.residents.her);
  }

  /** All that is drawn of it. */
  get parts(): readonly THREE.Object3D[] {
    return [this.view.group, this.residents.group, this.residents.her];
  }

  /** The drops of honeydew in its store. Another list whenever the nest was dug or laid anew. */
  get honey(): readonly Lying[] {
    return this.residents.honey;
  }

  /** Where the queen stands, and which way she looks. */
  get queen(): AntPose {
    return this.residents.pose;
  }

  get triangles(): number {
    return this.view.triangles;
  }

  /** How high she is over the middle of the nest's ground, and where from it. */
  from(at: WorldPoint, height: number): Vec3 {
    const { nest } = this;
    return { x: at.wx - nest.at.wx, y: height - nest.base, z: at.wz - nest.at.wz };
  }

  /** Is a point in the hollow, under the ground? */
  holds(at: WorldPoint, height: number): boolean {
    return this.nest.under(at.wx, at.wz) && this.nest.holds(at.wx, height, at.wz, this.options.detail.heightAt(at));
  }

  /** Is this ant in the nest? By her feet, or if those are just in the wall by a point over them, whichever way is up for her: on a ceiling that is down. */
  hasIn({ at, height, up }: Pick<AntPose, 'at' | 'height' | 'up'>): boolean {
    return this.holds(at, height) || this.holds({ wx: at.wx + up.x * OVER, wz: at.wz + up.z * OVER } as WorldPoint, height + up.y * OVER);
  }

  /** Once a frame, when the camera and the ground are in their places. `feet`: hers in the scene. */
  update(feet: THREE.Vector3, eye: THREE.Vector3, settings: WorldSettings, dt: number): void {
    const { nest, options: { detail } } = this;
    // A finer piece of the survey came, and the ground is another.
    if (nest.base !== this.built) this.dress();
    this.her.copy(feet);
    const at = toWorld(local(eye.x, eye.z)), e = this.from(at, eye.y);
    this.inside = this.holds(at, eye.y);
    if (!this.inside || seesOut(nest.hollow, this.spots, e.x, e.y, e.z)) this.unseen = 0;
    else this.unseen += dt;
    this.outside = this.unseen < LINGER;
    this.deep = this.inside && nest.plan.mouths.every((m) => Math.hypot(m.at.x - e.x, m.at.y - e.y, m.at.z - e.z) > CAVE.wakes);
    this.view.update(this.her, this.inside, detail.fine);
    this.residents.update(settings, dt, this.bare, this.inside, eye);
    lightNest(nest, this.lean, this.her);
  }

  /** What she is told as she comes up to a mouth: whether any of these players is close outside it. */
  warn(her: Pick<AntPose, 'at' | 'height' | 'up'>, players: readonly AntPose[]): string {
    const { plan } = this.nest;
    if (!this.hasIn(her)) return this.lookout.update(plan, null, []);
    return this.lookout.update(plan, this.from(her.at, her.height), players.filter((p) => !this.hasIn(p)).map((p) => this.from(p.at, p.height)));
  }

  dispose(): void {
    lightNest(null, this.lean, this.her);
    this.view.dispose();
    this.residents.dispose();
    this.options.detail.setResidents(null);
    this.options.detail.nest = null;
  }
}
