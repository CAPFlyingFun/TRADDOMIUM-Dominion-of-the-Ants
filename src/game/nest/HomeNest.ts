/**
 * THE NEST SHE IS AT: digs it, draws it, and says when nothing outside it can be seen.
 *
 * ONE AT A TIME. There are many nests (`catalog.ts`), and the one that is dug, furnished and lit is the nearest to her. They are
 * 20 m and more apart, so on her way from one to the next it changes halfway, far from both, and the next is dug bit by bit
 * before she is there. Whoever is put somewhere at once finds the right one there (`settle`).
 *
 * THE TUTORIAL ANTHILL is in no list, so nobody comes near it by walking. She is in it when the host says so (`closed`), and as
 * long as she is, it is the one that is dug, whatever nest is nearer on the ground over it.
 *
 * THERE IS ALWAYS ONE, so nobody has to ask whether there is. Far from every nest it is the one she was at last: it stays where
 * it is, out of sight, and nothing of it reaches her.
 */
import * as THREE from 'three';
import { local, world, type WorldPoint } from '../../engine/world/coords';
import { toWorld } from '../../engine/world/origin';
import type { AntPose } from '../ants/body';
import { bodyLength } from '../ants/kinds';
import type { GroundDetail } from '../ground/GroundDetail';
import type { SolidList } from '../ground/solidBox';
import type { Solid, SolidSource, SurfaceWorld } from '../ground/surface';
import { CAVE, type WorldSettings } from '../settings';
import { isSchool } from '../school/contract';
import { SchoolView } from '../school/SchoolView';
import type { Vec3 } from '../vec';
import { nestNear, type NestSite } from './catalog';
import { dig, type Dug } from './dig';
import { Lookout } from './lookout';
import type { Nest } from './Nest';
import { lightLamps, lightNest } from './nestLight';
import { NestCoats, NestView } from './NestView';
import { seesOut, spotsOf } from './outlook';
import { Residents } from './Residents';
import type { Lying } from './rooms';
import { designOf, HOME } from './site';

/** The island goes on being drawn this long after it was last seen, s: she may only have looked round. */
const LINGER = 0.4;
/** cm over her feet. */
const OVER = 0.15;
/** cm. A nest farther off than this is out of sight, and isn't dug. */
const SIGHT = 4_500;
/** cm. So much nearer the next nest has to be before it takes the place of the last: she may stand on the line. */
const SURE = 150;
/** cm. So near to it nothing waits any longer: whatever is left of it is dug at once. */
const CLOSE = 800;
/** What digging may take of a frame, and the least and the most milliseconds of it. */
const DIGGING = Object.freeze({ share: 0.08, least: 1, most: 3 });
/** The next nest is dug from the time she will be nearer to it in so many seconds, going on as she does. That is what a phone takes for it, and some more. */
const AHEAD = 6;
/** How quickly it is noticed where she goes, s, and the most she can have gone by herself, cm/s and cm. Farther, and she was put there. */
const NOTICED = 0.4, FASTEST = 1_500, JUMP = 6;

export interface HomeNestOptions {
  readonly detail: GroundDetail;
  readonly scene: THREE.Object3D;
  /** The survey's own height. */
  readonly baseHeight: (at: WorldPoint) => number;
  readonly settings: WorldSettings;
  /** Where she is put into the world. Left out, that is the first home. */
  readonly at?: WorldPoint;
  /** The nest without a way out that she is in, if she is. */
  readonly closed?: NestSite | null;
}

/** One that is being dug. */
interface Coming {
  readonly site: NestSite;
  readonly design: number;
  readonly work: Generator<undefined, Dug>;
  dug: Dug | null;
}

const apart = (a: WorldPoint, b: WorldPoint): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);

export class HomeNest {
  site!: NestSite;
  nest!: Nest;
  view!: NestView;
  private readonly coats: NestCoats;
  private readonly residents = new Residents();
  /** The bare floors and walls, for whoever is set down on them. */
  private bare!: SurfaceWorld;
  private spots: readonly Vec3[] = [];
  private coming: Coming | null = null;
  private settings: WorldSettings;
  private readonly lookout = new Lookout();
  private unseen = 0;
  private built = NaN;
  private readonly her = new THREE.Vector3();
  /** Where she was in the last frame, and how she goes, cm/s. */
  private readonly was = { wx: NaN, wz: NaN };
  private readonly going = { x: 0, z: 0 };
  private readonly lean = { x: 0, z: 0 };
  /** Is anything outside to be seen from where the eye is? */
  outside = true;
  /** Is the eye so far in that there is time to get all of it ready again on the way out? */
  deep = false;
  /** Is the eye in the nest? */
  inside = false;
  /** The nest without a way out that she is in, or null. Set before she is put there or put out (`settle`). */
  closed: NestSite | null;
  /** What there is to learn on in the tutorial anthill alone. */
  school: SchoolView | null = null;
  /** What stands about in there, for the camera to keep out of. */
  readonly standing: SolidSource = { solidsNear: (at, height, reach) => this.near(at, height, reach) };
  private inTheWay: SolidList | null = null;
  private readonly nearby: Solid[] = [];
  private lamps: Parameters<typeof lightLamps>[1] = [];
  /** The camera. Written by the world. */
  eye: THREE.Camera = new THREE.Camera();

  constructor(private readonly options: HomeNestOptions) {
    this.settings = options.settings;
    this.coats = new NestCoats(options.detail.paint);
    options.scene.add(this.residents.group, this.residents.her);
    this.closed = options.closed ?? null;
    this.finish(this.closed ?? (nestNear(options.at ?? HOME, Infinity) as NestSite));
  }

  /** Is the nest she is at to be dug to another design in this world? */
  isOutdated(settings: WorldSettings): boolean {
    return designOf(this.site, settings.nestDesign) !== this.nest.design;
  }

  /** Dig the one she is at to the design these settings say. */
  build(settings: WorldSettings): void {
    this.settings = settings;
    this.finish(this.site);
  }

  /** She is about to be put down here, all at once: born, awake again, or at the end of a journey. The nest here is ready when this returns. Out in the open the last one stays, but never the closed one. */
  settle(at: WorldPoint): void {
    const site = this.closed ?? nestNear(at, SIGHT) ?? (isSchool(this.site.name) ? (nestNear(at, Infinity) as NestSite) : this.site);
    if (site !== this.site || this.moved) this.finish(site);
  }

  /** A finer piece of the survey came, and the ground it is dug in is another. */
  private get moved(): boolean {
    return this.options.baseHeight(this.site.at) !== this.built;
  }

  private begin(site: NestSite): Coming {
    const { settings, options: { baseHeight, detail } } = this, design = designOf(site, settings.nestDesign);
    return { site, design, work: dig(site, design, { baseHeight, heightAt: (at) => detail.heightAt(at) }, bodyLength('queen', settings)), dug: null };
  }

  /** What is being dug of this one, if that is still how it is to be. */
  private begun(site: NestSite): Coming {
    const { coming, settings } = this;
    if (coming !== null && coming.site === site && coming.design === designOf(site, settings.nestDesign)) return coming;
    return this.begin(site);
  }

  /** Until it is done, or until then, ms. */
  private dig(coming: Coming, until = Infinity): Dug | null {
    while (coming.dug === null) {
      const { done, value } = coming.work.next();
      if (done === true) coming.dug = value;
      else if (performance.now() >= until) break;
    }
    // The survey under it changed meanwhile.
    if (coming.dug === null || coming.dug.nest.base === this.options.baseHeight(coming.site.at)) return coming.dug;
    this.coming = null;
    return null;
  }

  private finish(site: NestSite): void {
    this.put(this.dig(this.begun(site)) ?? (this.dig(this.begin(site)) as Dug));
  }

  /** The nearest one is the one there is. */
  private follow(at: WorldPoint, dt: number): void {
    const ahead = this.ahead(at, dt), next = this.closed ?? nestNear(ahead, SIGHT);
    if (next === null || (next === this.site && !this.moved)) return;
    const far = apart(next.at, at);
    this.coming = this.begun(next);
    // Putting it there takes a few milliseconds too, and gets a frame of its own.
    const waits = this.coming.dug === null && far >= CLOSE;
    const dug = this.dig(this.coming, far < CLOSE ? Infinity : performance.now() + Math.min(DIGGING.most, Math.max(DIGGING.least, dt * 1000 * DIGGING.share)));
    if (dug !== null && !waits && (next === this.site || far < apart(this.site.at, at) - SURE)) this.put(dug);
  }

  /** Where she will be in a while. */
  private ahead(at: WorldPoint, dt: number): WorldPoint {
    const { was, going } = this, x = at.wx - was.wx, z = at.wz - was.wz;
    was.wx = at.wx;
    was.wz = at.wz;
    if (!(Math.hypot(x, z) < JUMP + FASTEST * dt)) going.x = going.z = 0;
    else if (dt > 0) {
      const k = 1 - Math.exp(-dt / NOTICED);
      going.x += (x / dt - going.x) * k;
      going.z += (z / dt - going.z) * k;
    }
    return world(at.wx + going.x * AHEAD, at.wz + going.z * AHEAD);
  }

  /** In the place of the last. */
  private put({ site, nest, bare, skin, rooms, school }: Dug): void {
    const { detail, scene, baseHeight } = this.options, base = (wx: number, wz: number): number => baseHeight({ wx, wz } as WorldPoint);
    this.coming = null;
    this.site = site;
    this.nest = nest;
    this.bare = bare;
    detail.setNest(nest);
    this.built = nest.base;
    (this.view as NestView | undefined)?.dispose();
    this.view = new NestView(nest, skin, detail.paint, this.coats, base);
    this.spots = spotsOf(nest.plan.mouths);
    const step = nest.plan.mound.radius, { wx, wz } = nest.at;
    this.lean.x = (base(wx + step, wz) - base(wx - step, wz)) / (2 * step);
    this.lean.z = (base(wx, wz + step) - base(wx, wz - step)) / (2 * step);
    this.residents.moveInto(rooms, { wx, height: nest.base, wz });
    this.school?.dispose();
    this.school = school === null ? null : new SchoolView(school, nest, this.coats);
    this.lamps = school?.lamps ?? [];
    this.water = school?.water ?? [];
    this.inTheWay = school?.solids ?? null;
    if (this.school !== null) this.view.group.add(this.school.group);
    detail.setResidents(rooms.solids);
    scene.add(this.view.group);
    this.unseen = 0;
  }

  private near({ wx, wz }: WorldPoint, height: number, reach: number): readonly Solid[] {
    this.nearby.length = 0;
    this.inTheWay?.touching(wx - reach, height - reach, wz - reach, wx + reach, height + reach, wz + reach, this.nearby);
    return this.nearby;
  }

  /** All that is drawn of it. */
  get parts(): readonly THREE.Object3D[] {
    return [this.view.group, this.residents.group, this.residents.her];
  }

  /** The drops of honeydew in its store. Another list whenever another nest was dug, or this one anew. */
  get honey(): readonly Lying[] {
    return this.residents.honey;
  }

  /** The pool of water there: its middle and how far round that goes, cm. Null: this nest has none. */
  get pool(): { readonly at: Vec3; readonly round: number } | null {
    const { pool } = this.residents;
    if (pool === null) return null;
    if (this.poolOf !== pool) {
      this.poolOf = pool;
      this.pool_ = { at: { x: pool.at.wx, y: pool.height, z: pool.at.wz }, round: pool.long / 2 };
    }
    return this.pool_;
  }
  private poolOf: Lying | null = null;
  private pool_: { readonly at: Vec3; readonly round: number } | null = null;

  /** The heaps of seeds there. */
  get grain(): readonly Lying[] {
    return this.residents.grain;
  }

  /** And of the water that comes out of its wall, if any does. */
  water: readonly Lying[] = [];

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
    this.settings = settings;
    this.follow(toWorld(local(feet.x, feet.z)), dt);
    const { nest, options: { detail } } = this;
    this.her.copy(feet);
    const at = toWorld(local(eye.x, eye.z)), e = this.from(at, eye.y);
    this.inside = this.holds(at, eye.y);
    if (!this.inside || seesOut(nest.hollow, this.spots, e.x, e.y, e.z)) this.unseen = 0;
    else this.unseen += dt;
    this.outside = this.unseen < LINGER;
    this.deep = this.inside && nest.plan.mouths.every((m) => Math.hypot(m.at.x - e.x, m.at.y - e.y, m.at.z - e.z) > CAVE.wakes);
    this.view.update(this.her, this.inside, detail.fine);
    this.residents.update(settings, dt, this.bare, this.inside, eye);
    if (this.inside) this.school?.update(dt, this.eye);
    lightNest(nest, this.lean, this.her);
    lightLamps(nest, this.lamps);
  }

  /** What she is told as she comes up to a mouth: whether any of these players is close outside it. */
  warn(her: Pick<AntPose, 'at' | 'height' | 'up'>, players: readonly AntPose[]): string {
    const { plan } = this.nest;
    if (!this.hasIn(her)) return this.lookout.update(plan, null, []);
    return this.lookout.update(plan, this.from(her.at, her.height), players.filter((p) => !this.hasIn(p)).map((p) => this.from(p.at, p.height)));
  }

  dispose(): void {
    lightNest(null, this.lean, this.her);
    lightLamps(null, []);
    this.school?.dispose();
    this.view.dispose();
    this.coats.dispose();
    this.residents.dispose();
    this.options.detail.setResidents(null);
    this.options.detail.nest = null;
  }
}
