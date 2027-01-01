/**
 * WHAT THE GROUND LOOKS LIKE UP CLOSE.
 *
 * The island's height survey has a point every 14 metres, so between points the
 * ground is smooth. This adds everything smaller: bumps, crumbs, pebbles, twigs,
 * fallen leaves, stems. The same place always has the same things, on every
 * phone, because they are worked out from the position and never from chance.
 */
import * as THREE from 'three';
import type { WorldPoint } from '../../engine/world/coords';
import { airDensity } from '../ants/aero';
import type { AntBody } from '../ants/body';
import type { Fall } from '../carry/fall';
import { toLocal } from '../../engine/world/origin';
import type { Habitat } from '../../engine/world/habitat';
import { WORLD_SEED } from '../../engine/world/objects/seed';
import { LOOSE_SHARE, type Level } from '../graphics';
import { GroundMesh, MESH_SIZES } from './GroundMesh';
import type { GroundLook } from './look';
import type { PictureUniforms } from './Pictures';
import type { Load, Place } from './load';
import { comesDownAt, reachesOver } from '../nest/besideMouth';
import type { Nest } from '../nest/Nest';
import { cleared, moundAt } from '../nest/site';
import { MovedThings, type How } from './moved';
import { MovedView, type Mover, type Shine } from './MovedView';
import { NearShadow } from './NearShadow';
import type { NearShadowSize } from './nearShadowSizes';
import { DEFAULT_SETTINGS, SHEETS } from '../settings';
import type { Vec3 } from '../vec';
import { GroundPaint, type GroundStyle, type PaintWay, type ShoreSea } from './paint';
import type { GroundPiece } from './paintFast';
import { GroundShape, HABITAT_STEP } from './shape';
import { CombinedSurface, type IsLaidOut, type Solid, type SolidSource, type SurfaceKind } from './surface';
import { plantShapes } from './plantShapes';
import { PlantSolids, type Growing } from './plantSolids';
import { PropDress } from './PropDress';
import { SeeThrough } from './SeeThrough';
import type { InSight, Shade } from '../../engine/view/InSight';
import type { View } from '../../engine/view/View';
import type { SolidList } from './solidBox';
import { SolidIndex } from './SolidIndex';
import { ThingsView } from './ThingsView';
import { ThingStore } from './thingStore';
import { firstOf } from './load';
import { spanOf, type ThingAddress } from './thingName';
import { BITS, CRUMBS, GONE, GRAINS, STRIDE, ThingMaker } from './things';

export interface GroundDetailOptions {
  /** The survey's own height. */
  readonly baseHeight: (at: WorldPoint) => number;
  readonly habitatAt: (at: WorldPoint) => Habitat;
  /** The big sheet's paint: tell it where to step aside. */
  readonly look: GroundLook;
  /** The island's pictures (`Pictures.ts`). Left out, everything is painted without. */
  readonly pictures?: PictureUniforms;
  /** The sea's swell, for the film behind the water's edge. Left out, there is none. */
  readonly sea?: ShoreSea;
  /** The scene's sun. Left out, it is looked for beside this group. */
  readonly sun?: THREE.DirectionalLight;
}

/** Above this, cm, the fine ground isn't drawn at all. */
const TOO_HIGH = 520;
/** cm: what stands so near to her is ready to be climbed before she is there. As far as the fastest runs in three seconds. */
const READY = 50;
/** Farther from a thing than this, cm, she isn't on it. */
const TOUCHES = 0.4;
const clock = (): number => performance.now();
/** For a ray that asks only about what stands on the ground. */
/** For whoever asks about what lies on the ground and not about the ground. */
export const NO_GROUND = { heightAt: (): number => -1e9 };
/** Farther than this in one frame, cm, and faster than this, cm/s, and she didn't go there: she was put there. */
const JUMP = 6, FASTEST = 1500;
/** Lower than this over the ground, cm, she stands on it, or as good as. */
const ON_FOOT = 0.5;
/** So near to the nest, cm, the ground it is dug in has to be the one that is there. */
const COMES_HOME = 60_000;
/** Nothing that is kept laid round her lies farther off than this, cm: a nest beyond it can become another without any of that knowing. */
const LAID = 500;
/** Habitat grid points known each way round her. */
const KNOWN = 30;

export class GroundDetail implements SolidSource {
  readonly group = new THREE.Group();
  private readonly shape: GroundShape;
  readonly paint: GroundPaint;
  private readonly props: PropDress;
  private foliage: Level = 'high';
  private readonly meshOf: (foliage: Level) => GroundMesh;
  private mesh: GroundMesh;
  private readonly store: ThingStore;
  private readonly things: ThingsView;
  private readonly moved: MovedThings;
  private readonly movedView: MovedView;
  private readonly plants: PlantSolids;
  private readonly solids: SolidIndex;
  /** What hides her from the camera goes see-through. */
  readonly see: SeeThrough;
  private thinned = false;
  /** Nothing goes see-through just now: the chip is still building what that is drawn with. */
  keepWhole = false;
  /** How far round her the fine ground is drawn, cm. */
  fine = 0;
  private hidden = false;
  /** She is so deep in a nest that none of this need follow her: it is caught up with on her way out, before she can see it. */
  resting = false;
  private rested = false;
  /** The nest that is dug: of all of them, the one she can come to. The mounds are part of the ground, every one of them. */
  nest: Nest | null = null;
  /** The tunnel of a worm near her, if one has just dug itself in. */
  burrow: Nest | null = null;
  /** How dense the air is at the shore, kg/m³, as this world has it: a leaf falls through it. Written by whoever carries (`carry/Loads.ts`). */
  air = DEFAULT_SETTINGS.airDensity;
  private readonly was = { wx: 0, wz: 0, known: false };
  private shadow: NearShadow | null = null;
  private shadowSize: NearShadowSize | null = null;
  private sun: THREE.DirectionalLight | null;
  private readonly toSun = new THREE.Vector3(0, 1, 0);
  private readonly here = new THREE.Vector3();
  private readonly heading = { x: 0, z: 0 };
  private speed = 0;
  private pace = 0;
  /** How high she is over the ground, cm. */
  private above = 0;
  private worn: GroundStyle | null = null;
  private frame = 0;
  private readonly unknown: number[] = [];
  private nodeX = NaN;
  private nodeZ = NaN;

  constructor(private readonly options: GroundDetailOptions) {
    this.group.name = 'ground-detail';
    this.shape = new GroundShape(options.habitatAt);
    this.paint = new GroundPaint(this.shape, options.pictures, options.sea ?? null);
    this.see = new SeeThrough(new CombinedSurface(NO_GROUND, this.still), () => this.solids.built);
    this.props = new PropDress(this.paint, this.see.uniforms);
    options.look.paint = this.paint;
    const heightAt = (wx: number, wz: number): number => options.baseHeight({ wx, wz } as WorldPoint) + this.shape.rise(wx, wz) + moundAt(wx, wz);
    this.meshOf = (foliage) => new GroundMesh(MESH_SIZES[foliage], this.paint, heightAt, options.baseHeight, moundAt);
    this.mesh = this.meshOf(this.foliage);
    this.plants = new PlantSolids({
      seed: WORLD_SEED, habitatAt: options.habitatAt, baseHeight: options.baseHeight, groundAt: heightAt, cleared, shapes: plantShapes(),
    });
    this.store = new ThingStore(new ThingMaker(this.shape, heightAt, (wx, wz) => this.plants.under(wx, wz)), this.inTheWay);
    this.solids = new SolidIndex(this.store, this.plants);
    this.things = new ThingsView(this.store, this.paint, this.see.uniforms);
    this.moved = new MovedThings(this.store, (x0, y0, z0, x1, y1, z1, out) => this.solids.standing(x0, y0, z0, x1, y1, z1, out), heightAt, () => {
      this.solids.clear();
      this.things.touch();
    }, () => this.floors, () => [this.nest, this.burrow].filter((n) => n !== null), (at) => airDensity(this.air, at), (load, from) => (this.nest === null ? null : comesDownAt(this.nest, load, from, heightAt)));
    this.movedView = new MovedView(this.store, this.paint, this.see.uniforms);
    this.group.add(this.mesh.group, this.things.group, this.movedView.group, this.movedView.rim);
    this.sun = options.sun ?? null;
  }

  /** Paint the ground this way. True when that changed: then whatever else wears the paint has to be told. */
  paintWay(way: PaintWay): boolean {
    if (!this.paint.use(way)) return false;
    this.mesh.wear();
    return true;
  }

  /** Before the picture is taken: paint what is missing of the ground round her. Nobody sees it from high up or from down in a nest. */
  paintAhead(gl: THREE.WebGLRenderer, eye: THREE.Vector3): void {
    if (this.above >= SHEETS.wide || this.rested) this.paint.sheets.rest();
    else this.paint.ahead(gl, eye);
    const { style } = this.paint;
    if (style !== this.worn) this.mesh.wear();
    this.worn = style;
  }

  /** The fine ground in this in place of its paint, or in its paint again. */
  wearInstead(material: THREE.Material | null): void {
    this.mesh.wearInstead(material);
  }

  /** Everything it may wear, for having its shaders built before they are needed (`GroundMesh.tryOn`). */
  *tryOn(): Generator<void> {
    for (const style of this.paint.styles) {
      for (const cuts of ['none', 'mouths'] as const) {
        this.mesh.tryOn({ cuts, style });
        yield;
      }
    }
    this.mesh.tryOn(null);
  }

  /** Paint the fine ground without one of its pieces (`GROUND_PIECES`), or whole again. To see what that takes. */
  leaveOut(piece: GroundPiece | null): void {
    this.paint.leaveOut(piece);
    this.mesh.repaint();
  }

  /**
   * The same ground where she is now, in the triangles another choice of foliage has, to see what their number takes. What
   * comes back puts it in the other's place, and that gives back how to undo it. `dispose` it when all is done.
   */
  otherTriangles(at: WorldPoint, height: number, foliage: Level): { readonly wear: () => () => void; readonly dispose: () => void } {
    const other = this.meshOf(foliage), above = Math.max(0, height - this.heightAt(at));
    // From nothing it is made all at once, and a second time for the squares that rested.
    for (let i = 0; i < 2; i += 1) other.update(at, above, 0);
    const swap = (to: GroundMesh): (() => void) => {
      const was = this.mesh;
      was.group.removeFromParent();
      this.group.add(to.group);
      to.group.visible = was.group.visible;
      this.mesh = to;
      return () => { swap(was); };
    };
    return { wear: () => swap(other), dispose: () => other.dispose() };
  }

  /** How much of it there is: how fine the ground's bumps are, and how far off the loose grains are seen. What can be climbed stays as it is. True when the ground's mesh is another now. */
  setFoliage(foliage: Level): boolean {
    this.things.setAmount(LOOSE_SHARE[foliage]);
    if (foliage === this.foliage) return false;
    this.foliage = foliage;
    this.mesh.dispose();
    this.mesh = this.meshOf(foliage);
    this.group.add(this.mesh.group);
    return true;
  }

  /** The shadow map round her, or none. */
  setShadow(size: NearShadowSize | null): void {
    if (size === this.shadowSize) return;
    this.shadowSize = size;
    this.shadow?.dispose();
    this.shadow = size === null ? null : new NearShadow(size);
    if (this.shadow !== null) this.group.add(this.shadow.light, this.shadow.light.target);
  }

  /** The walkable ground: survey plus small bumps, and the mound over a nest. What feet and drawing both use. */
  heightAt(at: WorldPoint): number {
    return this.options.baseHeight(at) + this.shape.rise(at.wx, at.wz) + moundAt(at.wx, at.wz);
  }

  kindAt(at: WorldPoint): SurfaceKind {
    return moundAt(at.wx, at.wz) > 1 ? 'soil' : this.shape.kindAt(at.wx, at.wz);
  }

  /** Another nest is dug, or none. What lies on the ground is laid anew if any of it can be in the one or the other. */
  setNest(nest: Nest | null): void {
    const { was } = this, near = (n: Nest | null): boolean => n !== null && Math.hypot(n.at.wx - was.wx, n.at.wz - was.wz) < LAID;
    const about = !was.known || near(this.nest) || near(nest);
    this.nest = nest;
    if (nest !== null) nest.base = this.options.baseHeight(nest.at);
    if (about) this.layAnew();
  }

  /** A worm has dug itself a tunnel (`fight/`), or it has fallen in again. */
  setBurrow(burrow: Nest | null): void {
    const { at, plan } = burrow ?? this.burrow ?? { at: null, plan: null };
    this.burrow = burrow;
    this.solids.clear();
    // What was let go of down there has a floor under it now, or none any more.
    if (at !== null && plan !== null) this.moved.floorChanged(at, Math.max(...plan.tunnels.flatMap((t) => t.points.map((p) => Math.hypot(p.x, p.z)))));
  }

  /** The floor under a point, in the nest or in a tunnel. */
  private readonly floors: Pick<Nest, 'floorUnder'> = {
    floorUnder: (wx, from, wz, ground) => this.nest?.floorUnder(wx, from, wz, ground) ?? this.burrow?.floorUnder(wx, from, wz, ground) ?? null,
  };

  /** Takes away the small things that lie so near a place, cm, as if somebody had carried them off. Returns how to put them back. */
  clearRound({ wx, wz }: WorldPoint, radius: number): () => void {
    const gone: ThingAddress[] = [], { store } = this;
    for (const size of [GRAINS, CRUMBS, BITS]) {
      const span = spanOf(size);
      for (let iz = Math.floor((wz - radius) / span); iz <= Math.floor((wz + radius) / span); iz += 1) {
        for (let ix = Math.floor((wx - radius) / span); ix <= Math.floor((wx + radius) / span); ix += 1) {
          if (!store.has(size, ix, iz)) continue;
          const sq = store.square(size, ix, iz), { data: d } = sq;
          for (let i = 0; i < sq.count; i += 1) if (sq.form[i] !== GONE && Math.hypot(sq.x + d[i * STRIDE + 9] - wx, sq.z + d[i * STRIDE + 11] - wz) < radius) gone.push({ size, ix, iz, i: firstOf(sq, i) });
        }
      }
    }
    const put = (away: boolean): void => {
      for (const a of gone) store.setGone(a, away);
      this.solids.clear();
      this.things.touch();
    };
    if (gone.length > 0) put(true);
    return () => {
      if (gone.length > 0) put(false);
    };
  }

  /** Whoever stands or lies in the nest, to be walked round and over. */
  setResidents(solids: SolidList | null): void {
    this.solids.residents = solids;
    this.solids.clear();
  }

  /** The drops there are to drink and eat from. */
  setDrops(solids: SolidList | null): void {
    this.solids.drops = solids;
    this.solids.clear();
  }

  /** The sheets of the funnel webs near her, to be walked on (`webs/sheet.ts`). */
  setSheets(solids: Pick<SolidList, 'touching'> | null): void {
    this.solids.sheets = solids;
    this.solids.clear();
  }

  /** The plants of these families round a point (`forage/offers.ts`). */
  growing(at: WorldPoint, reach: number, families: ReadonlySet<string>): Growing[] {
    return this.plants.growing(at, reach, families);
  }

  /** Down in a nest nothing of this is to be seen, and it isn't drawn: all but what somebody laid down, which may be in there with her. */
  hide(on: boolean): void {
    this.hidden = on;
    this.mesh.group.visible = this.things.group.visible = this.fine > 0 && !on;
  }

  /** Has a finer piece of the survey come for the nest's own ground? While she was far off nobody looked. */
  private nestMoved(at: WorldPoint): boolean {
    const { nest } = this;
    return nest !== null && Math.hypot(at.wx - nest.at.wx, at.wz - nest.at.wz) < COMES_HOME && this.options.baseHeight(nest.at) !== nest.base;
  }

  /** The ground is another: everything on it stands somewhere else. */
  private layAnew(): void {
    this.store.clear();
    this.plants.clear();
    this.solids.clear();
    this.things.reset();
    this.moved.groundChanged();
  }

  /** What nature laid that isn't there because of the nest: nothing big lies on the mound, and nothing at all in its mouths, nor over their rim with any part of it. */
  private readonly inTheWay = (size: number, wx: number, wz: number, reach: number): boolean => {
    const { burrow } = this;
    if (burrow !== null && Math.hypot(wx - burrow.at.wx, wz - burrow.at.wz) < burrow.plan.mouths[0].radius + burrow.lip + reach) return true;
    if (moundAt(wx, wz) <= 0) return false;
    if (size === BITS) return true;
    // Anything smaller is only laid close to her, and that nest is dug by then.
    const { nest } = this;
    return nest !== null && (nest.plan.mouths.some(({ at, radius }) => Math.hypot(wx - nest.at.wx - at.x, wz - nest.at.wz - at.z) < radius + (size === CRUMBS ? 3 : 1.2)) || reachesOver(nest, wx, wz, this.heightAt({ wx, wz } as WorldPoint), reach));
  };

  /** What there is to climb near a point. The list is reused: read it now, don't keep it. */
  solidsNear(at: WorldPoint, height: number, reach: number): readonly Solid[] {
    return this.solids.solidsNear(at, height, reach);
  }

  /** What lies and grows here, without the insects that walk about on it. */
  readonly still: SolidSource = { solidsNear: (at, height, reach) => this.solids.stillNear(at, height, reach) };

  /** The plant, stone or stick she has her feet on, or null: on the ground, or on something smaller. */
  underfoot(at: WorldPoint, height: number): ReturnType<PlantSolids['underfoot']> {
    const over = Math.min(TOUCHES, height - this.heightAt(at));
    return over <= 0.02 ? null : this.plants.underfoot(at, height, over);
  }

  /** Is everything round a place ready for whoever comes to walk there? With `makes` a piece of it is made at every call (`SolidIndex.isLaidOut`). */
  readonly isLaidOut: IsLaidOut = (at, height, within, makes) => this.solids.isLaidOut(at, height, within, makes);

  /** The insects near her. */
  setMoving(solids: SolidList | null): void {
    this.solids.moving = solids;
  }

  /** Once a frame, around the ant being watched. `length` is her body's, cm. */
  update(at: WorldPoint, height: number, dt: number, length: number): void {
    const above = Math.max(0, height - this.heightAt(at));
    const first = !this.was.known;
    this.above = above;
    if (dt > 0 && !first) {
      // Set down somewhere else, waking up at home for one, she isn't fast: she goes nowhere.
      const far = Math.hypot(at.wx - this.was.wx, at.wz - this.was.wz), jumped = far > JUMP + FASTEST * dt;
      const vx = jumped ? 0 : (at.wx - this.was.wx) / dt, vz = jumped ? 0 : (at.wz - this.was.wz) / dt;
      const moved = Math.hypot(vx, vz);
      // Quick to notice speed, slow to forget it, so squares don't flicker on and off. On her feet she needs the finest at
      // once: the coarser ones lie up to a leg's height over what she stands on, and she looks sunk into them (Joshua, 2026-12-25).
      this.speed = jumped ? 0 : Math.max(moved, this.speed * Math.exp(-dt * (above < ON_FOOT ? 12 : 3)));
      // The painting has to know at once that she has landed.
      this.pace = jumped ? 0 : Math.max(moved, this.pace * Math.exp(-dt * 12));
      // Where she was put nothing is painted yet, and until it is it must not be looked at.
      if (jumped) this.paint.sheets.rest();
      this.heading.x = vx;
      this.heading.z = vz;
    }
    this.was.wx = at.wx;
    this.was.wz = at.wz;
    this.was.known = true;
    this.frame += 1;

    this.props.dress(this.group.parent);
    this.learnHabitat(at);
    this.followSun(at, height, above);

    const near = above < TOO_HIGH;
    this.mesh.group.visible = near && !this.hidden;
    this.things.group.visible = near && !this.hidden;
    if (near) {
      const rests = this.hidden && this.resting && this.mesh.settled && this.things.settled;
      if (this.rested && !rests) this.mesh.wake(at);
      this.rested = rests;
      const moved = rests ? this.mesh.renewed() : this.mesh.update(at, above, this.speed);
      if (moved || this.nestMoved(at)) {
        // A finer piece of the survey arrived: everything stands somewhere else now.
        if (this.nest !== null) this.nest.base = this.options.baseHeight(this.nest.at);
        this.layAnew();
      }
      if (!rests) this.things.update(at, height, above, this.speed, length, clock);
      if (first) this.things.finish();
    }
    this.moved.look(at);
    // After the things, which move the picture of what they darken.
    this.paint.moveTo(at, height);
    this.paint.length = length;
    this.paint.sheets.update(above, this.pace, dt);
    this.paint.stand(Math.max(0, 1 - above / 0.8), this.shadow === null ? length : 0);
    this.fine = near ? this.mesh.radius : 0;
    this.paint.cut = this.fine;
    if (near) this.workAhead(at, height);
  }

  /** Everything that lies on the ground, for whoever looks for something to take hold of. */
  get lying(): ThingStore {
    return this.store;
  }

  /** The thing of this name has been picked up, or let go of at a place, or is back where nature put it. */
  pickUp(name: string): void {
    this.moved.lift(name);
  }

  /** Returns where it lies, or null when that is out of sight. `how`: it was put there, came to rest there, or was let go of there and went so fast. */
  letGo(load: Load, n: number, from: Place, near: WorldPoint, how: How = 'put'): Place | null {
    return this.moved.drop(load, n, from, near, how);
  }

  /** It falls from here, to be watched (`carry/fall.ts`). Null: that is too far off. */
  fall(load: Load, from: Place, goes: Vec3, near: WorldPoint): Fall | null {
    return this.moved.fall(load, from, goes, near);
  }

  goHome(name: string): void {
    this.moved.goHome(name);
  }

  /** After everybody has moved: draw what is in jaws or on its way down, and what was laid somewhere. */
  showMoved(at: WorldPoint, height: number, movers: readonly Mover[]): void {
    this.movedView.update(at, height, movers, this.moved.version);
  }

  /** After that: the light round one thing, or round none (`aim/Highlight.ts`). */
  lightUp(one: Mover | null, shine: Shine): void {
    this.movedView.light(one, shine);
  }

  /** Goes up when something lies elsewhere. */
  get movedVersion(): number {
    return this.moved.version;
  }

  /** And round those she tracks. */
  trace(all: readonly Mover[], shine: Shine): void {
    this.movedView.trace(all, shine);
  }

  /** What goes by this name and how it lies just now, wherever that is, or null: somebody has it, or there is no such thing. */
  lies(name: string): Mover | null {
    const { lying: moved } = this, laid = moved.lying.get(name);
    if (laid !== undefined) return { load: laid.load, place: laid.at };
    const load = moved.load(name);
    return load === null ? null : { load, place: load.home };
  }

  /** After the camera is in its place: fade what is between it and her. `seen` is false when she looks out of her own eyes. */
  clearTheView(camera: THREE.PerspectiveCamera, body: AntBody, length: number, seen: boolean, dt: number): void {
    this.see.update(camera, body, length, seen, dt);
    this.wearThinned(this.see.on && !this.keepWhole);
  }

  /** The suns that draw shadow maps, and what goes into which. */
  shades(): Shade[] {
    const shades: Shade[] = [];
    if (this.sun !== null) shades.push({ casts: 'island', light: this.sun });
    if (this.shadow !== null) shades.push({ casts: 'near', light: this.shadow.light });
    return shades;
  }

  /** For whoever counts what is drawn: the ground close by, what lies on it, how much of that there is, how often it was listed anew, and whether something is see-through. */
  get parts(): { readonly ground: THREE.Object3D; readonly things: THREE.Object3D; readonly moved: THREE.Object3D; readonly thingCount: number; readonly thingLists: number; readonly seeThrough: boolean } {
    return { ground: this.mesh.group, things: this.things.group, moved: this.movedView.group, thingCount: this.things.count, thingLists: this.things.written, seeThrough: this.thinned };
  }

  /** Before the picture is taken: only what is in it. */
  look(view: View, sight: InSight): void {
    if (this.mesh.group.visible) this.mesh.look(view);
    if (this.things.group.visible) sight.cut(this.things.group, this.things.written, view, this.shades());
    sight.cut(this.movedView.group, this.movedView.written, view, this.shades());
  }

  /** The materials that can thin, on or off. Also for having them built before they are needed. */
  wearThinned(on: boolean): void {
    if (on === this.thinned) return;
    this.thinned = on;
    this.props.thin(on);
    this.things.thin(on);
    this.movedView.thin(on);
  }

  /** Have what she is about to climb worked out before she reaches it. */
  /** Somebody of hers goes about somewhere else, and what lies and grows round that place is kept as well: her own ant, while the player is an animal (`control/both.ts`). Null: nobody does. */
  also: WorldPoint | null = null;

  private workAhead(at: WorldPoint, height: number): void {
    if (this.plants.prepare(at) || this.plants.unfolds(at, READY)) return;
    // The spots a quarter of a second on, straight ahead and a little to each side.
    const { x, z } = this.heading;
    const fast = Math.hypot(x, z);
    if (fast > 0.5 && fast < 60) {
      const step = 1.5 + 2 * (this.frame % 3);
      const side = ((this.frame >> 1) % 3) - 1;
      const ux = x / fast, uz = z / fast;
      this.solids.ready(at.wx + ux * step - uz * side * 1.8, height, at.wz + uz * step + ux * side * 1.8);
    }
    if (this.frame % 90 === 0) {
      this.store.forget(at.wx, at.wz, this.also);
      this.plants.forget(at.wx, at.wz, this.also);
    }
  }

  private followSun(at: WorldPoint, height: number, above: number): void {
    if (this.sun === null) {
      this.group.parent?.traverse((o) => {
        if (this.sun === null && (o as THREE.DirectionalLight).isDirectionalLight && o !== this.shadow?.light) this.sun = o as THREE.DirectionalLight;
      });
    }
    if (this.sun !== null) this.toSun.copy(this.sun.position).sub(this.sun.target.position).normalize();
    const p = toLocal(at);
    this.shadow?.update(this.sun, this.toSun, this.here.set(p.lx, height, p.lz), above);
  }

  /** Keep the habitat known for the paint a long way out, a few points a frame. */
  private learnHabitat(at: WorldPoint): void {
    const x = Math.round(at.wx / HABITAT_STEP), z = Math.round(at.wz / HABITAT_STEP);
    if (x !== this.nodeX || z !== this.nodeZ) {
      const first = Number.isNaN(this.nodeX);
      this.nodeX = x;
      this.nodeZ = z;
      this.unknown.length = 0;
      for (let dz = -KNOWN; dz <= KNOWN; dz += 1) {
        for (let dx = -KNOWN; dx <= KNOWN; dx += 1) if (!this.shape.knows(x + dx, z + dz)) this.unknown.push(x + dx, z + dz);
      }
      if (first) while (this.unknown.length > 0) this.learnOne();
    }
    for (let i = 0; i < 40 && this.unknown.length > 0; i += 1) this.learnOne();
  }

  private learnOne(): void {
    const z = this.unknown.pop() as number, x = this.unknown.pop() as number;
    this.shape.node(x, z);
  }

  dispose(): void {
    this.mesh.dispose();
    this.things.dispose();
    this.movedView.dispose();
    this.props.dispose();
    this.paint.dispose();
    this.shadow?.dispose();
    this.options.look.paint = null;
    this.group.removeFromParent();
  }
}
