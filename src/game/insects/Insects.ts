/**
 * THE WILD INSECTS ROUND HER: aphids on their plants, earthworms in the soil and flies. The engine thinks and moves for them
 * (`CreatureSim`) and draws them (`FaunaView`), with the same lighter shapes farther off as every ant's, but for the worm, which
 * the game draws itself (`worm/`); how many there are and how they are set is in `wild.ts`. This joins them to the island: what they stand on, what they feed on, the weather,
 * her, and what she bumps into.
 *
 * SHE IS SO SMALL THAT THEY ARE A PART OF THE LANDSCAPE. A worm is up to a hundred times as long as she is, and she can walk along it,
 * and up onto a fly that sits. So those near her are solids, made anew in every frame from where they are drawn
 * (`GroundDetail.setMoving`).
 *
 * Two simulations, because a fly sits on whatever lies on top (a pebble, a dead leaf) and the others go by the ground itself.
 */
import * as THREE from 'three';
import type { Assets } from '../../engine/assets/assets';
import { CreatureSim } from '../../engine/creatures/CreatureSim';
import { unitsOfMm } from '../../engine/creatures/species';
import { newCreature, type CreatureState } from '../../engine/creatures/state';
import type { CreatureWeather, CreatureWorld, Disturbance } from '../../engine/creatures/world';
import { addDetail, castShade } from '../../engine/fauna/detail';
import { FaunaView } from '../../engine/fauna/FaunaView';
import type { WorldPoint } from '../../engine/world/coords';
import type { PlantSource } from '../../engine/world/ecology/resources';
import type { Habitat } from '../../engine/world/habitat';
import type { Normal } from '../../engine/world/heightfield';
import { litLikeGround } from '../ants/antModel';
import { SolidList } from '../ground/solidBox';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { INSECT_DETAIL } from '../settings';
import { Seats } from './seats';
import { awayFromNest, disturbanceOf, onNest, SITTING, WILD, WILD_IDS, type Ground, type Passer } from './wild';
import { Underway } from './worm/underway';
import { WormView, type Led } from './worm/WormView';

export interface InsectsOptions {
  readonly seed: number;
  readonly rung: string;
  /** Copies of the game's own models (`engine/fauna/insects.ts`). */
  readonly loadModel: Assets['loadModel'];
  readonly groundAt: (at: WorldPoint) => number;
  readonly normalAt: (at: WorldPoint) => Normal;
  readonly habitatAt: (at: WorldPoint) => Habitat;
  readonly plantsOf: (cx: number, cz: number) => readonly PlantSource[] | null;
  readonly weather: () => CreatureWeather;
  /** The ground with everything that lies and grows on it, but none of the insects. */
  readonly still: SurfaceWorld;
  /** Only that, without the ground. */
  readonly lying: SurfaceWorld;
  readonly nest: () => Ground;
  /** How many dots tall one so long comes out so far from the eye, cm. */
  readonly dotsAt: (length: number, distance: number) => number;
  /** What she bumps into besides what stands still, or null: nothing. */
  readonly bump: (solids: SolidList | null) => void;
}

export interface InsectsFrame {
  /** Her, and everybody else there is. */
  readonly passers: readonly Passer[];
  readonly eye: WorldPoint;
  readonly eyeHeight: number;
  readonly dt: number;
}

/** A fly looks for something to sit on this far over the ground, cm, and is this near when it sits. */
const OVER = 3, SITS = 0.02;
/**
 * What a fly sits on is looked for only this near to her, cm. The plants and pebbles there are laid out already; for one
 * anywhere in a square she comes near to they had to be laid out first, and the game stood still for it. Farther off it
 * sits on the ground, and at that distance nobody can tell.
 */
const LOOKED_AT = 300;
/** Insects this near to her, cm, are solid, and these throw a shadow. */
const NEAR = 6, SHADES = 10;
/** How thick they are against how long, and where their middle is over their feet. */
const FLY = { wide: 0.17, high: 0.17, up: 0.24 }, APHID = { wide: 0.23, high: 0.19, up: 0.35 };

export class Insects {
  readonly group: THREE.Group;
  private readonly walkers: CreatureSim;
  private readonly fliers: CreatureSim;
  private readonly view: FaunaView;
  private readonly all: CreatureState[] = [];
  private passers: readonly Disturbance[] = [];
  /** Where flies sat last, and how high that is: they mostly sit still. */
  private readonly tops = new Map<string, number>();
  private readonly hit = newHit();
  /** Where she is. */
  private her: WorldPoint = { wx: Infinity, wz: Infinity } as WorldPoint;
  private bumping = false;
  /** The worms, which the game draws itself. */
  readonly worms: WormView;
  /** Those that were brought down or got away, by id, and when there may be one again, ms. */
  private readonly gone = new Map<string, number>();
  /** How flies and aphids sit on what is under them. */
  private readonly seats: Seats;
  /** What the view is shown: the same, sitting properly. */
  private readonly shown: CreatureState[] = [];
  /** There is nothing there that a worm so thick, cm, can't crawl over. */
  readonly roomAt: (at: WorldPoint, radius: number) => boolean;
  /** What throws a shadow just now. */
  private readonly shading = new Set<THREE.Mesh>();

  constructor(private readonly options: InsectsOptions) {
    const { seed, rung, loadModel, groundAt, normalAt, habitatAt, weather, nest, dotsAt } = options;
    // A cell's plants are asked for at every thought, and they stand still.
    const plants = new Map<string, readonly PlantSource[]>();
    const bare = (at: WorldPoint): number => (onNest(nest(), at) ? NaN : groundAt(at));
    const ground: CreatureWorld = {
      policy: { predation: 'off' }, groundAt: bare, normalAt, habitatAt,
      inBounds: (at, margin) => !onNest(nest(), at, margin),
      inwardTarget: (at, distance) => awayFromNest(nest(), at, distance),
      plantsOf: (cx, cz) => {
        const key = `${cx},${cz}`, known = plants.get(key) ?? options.plantsOf(cx, cz);
        if (known !== null) plants.set(key, known);
        if (plants.size > 40) plants.delete(plants.keys().next().value as string);
        return known;
      },
      resourcesOf: () => null, water: null, weather, disturbances: () => this.passers,
    };
    const under = new Underway(options.lying, groundAt);
    this.roomAt = under.roomAt;
    this.walkers = new CreatureSim({ world: { ...ground, roomAt: under.roomAt }, species: [WILD.aphid, WILD.earthworm], seed, rung });
    this.fliers = new CreatureSim({ world: { ...ground, groundAt: (at) => this.topAt(at, bare(at)) }, species: [WILD.housefly], seed, rung });
    this.view = new FaunaView({
      species: [WILD.aphid, WILD.housefly], rung, groundAt,
      loadModel: async (path, standIn) => {
        const model = await loadModel(path, standIn);
        await addDetail(model, INSECT_DETAIL);
        return litLikeGround(model);
      },
      detail: { rule: INSECT_DETAIL, dotsAt }, shared: true,
    });
    this.view.setUncapped(true);
    this.group = this.view.group;
    this.group.name = 'wild insects';
    this.worms = new WormView(groundAt, dotsAt, under.liftAt);
    this.group.add(this.worms.group);
    this.seats = new Seats((at) => this.topAt(at, groundAt(at)), (at, height, out) => {
      if (Math.hypot(at.wx - this.her.wx, at.wz - this.her.wz) > LOOKED_AT) return false;
      options.still.nearest(at, height, out);
      return true;
    });
  }

  /** The models are here. */
  ready(): Promise<void> {
    return this.view.ready();
  }

  /** All that are about, near and far. Read it now, don't keep it. */
  get about(): readonly CreatureState[] {
    return this.all;
  }

  /** Once a frame while there is anything of them to be seen. The first of `passers` is her. */
  update({ passers, eye, eyeHeight, dt }: InsectsFrame): void {
    const her = passers[0];
    this.her = her.at;
    this.group.visible = true;
    this.passers = passers.map(disturbanceOf);
    this.walkers.update(her.at, dt);
    this.fliers.update(her.at, dt);
    this.all.length = 0;
    for (const list of [this.walkers.creatures(), this.fliers.creatures()]) for (const c of list) if (!this.isGone(c.id)) this.all.push(c);
    this.shown.length = 0;
    for (const c of this.all) if (c.species !== 'earthworm') this.shown.push(this.seats.sit(c, dt));
    this.seats.forget(this.all);
    this.view.update(this.shown, eye, dt, eyeHeight);
    this.worms.update(this.all, eye, eyeHeight, dt);
    this.shadeNear(her);
    this.harden(her);
  }

  // ---- In a fight (`fight/Fight.ts`) -------------------------------------------------

  /** One that is about, or null. */
  find(id: string): CreatureState | null {
    return this.all.find((c) => c.id === id) ?? null;
  }

  /** From now on a fight says where this worm is and what it does, or, with null, it lives on from where it was left. */
  lead(id: string, led: Led | null): void {
    if (led === null) {
      this.worms.led.delete(id);
      return;
    }
    this.worms.led.set(id, led);
    const c = this.find(id);
    if (c === null) return;
    c.at = led.at;
    c.height = led.height;
    c.heading = led.heading;
    c.target = null;
    c.alarm = 0;
  }

  /** There is none of this name for so many seconds. It goes down where it lies. */
  away(id: string, seconds: number): void {
    this.worms.led.delete(id);
    this.gone.set(id, performance.now() + seconds * 1000);
  }

  private isGone(id: string): boolean {
    const until = this.gone.get(id);
    if (until === undefined) return false;
    if (performance.now() < until) return true;
    this.gone.delete(id);
    return false;
  }

  /** Nobody sees them just now, and for them no time goes by. */
  rest(): void {
    this.group.visible = false;
    if (this.bumping) this.options.bump(null);
    this.bumping = false;
  }

  /** One of each right before the eye, for the chip to build what they are drawn with. The next `update` takes them away again. */
  tryOn(eye: WorldPoint, eyeHeight: number): void {
    this.group.visible = true;
    this.worms.tryOn(eye, eyeHeight);
    this.view.update(WILD_IDS.filter((id) => id !== 'earthworm').map((species) => ({ ...newCreature({ id: `try:${species}`, species, cellKey: '', at: eye, height: eyeHeight, heading: 0, phase: 0 }), tier: 'full' })), eye, 0, eyeHeight);
  }

  /** The top of whatever lies there. */
  private topAt(at: WorldPoint, ground: number): number {
    if (!Number.isFinite(ground) || Math.hypot(at.wx - this.her.wx, at.wz - this.her.wz) > LOOKED_AT) return ground;
    const { tops, hit, options: { still } } = this, key = `${at.wx.toFixed(2)},${at.wz.toFixed(2)}`, known = tops.get(key);
    if (known !== undefined) return known;
    let height = ground + OVER;
    for (let i = 0; i < 24 && height > ground; i += 1) {
      const { distance } = still.nearest(at, height, hit);
      if (distance < SITS) break;
      height -= distance * 0.95;
    }
    const top = Math.max(ground, height);
    if (tops.size > 200) tops.clear();
    tops.set(key, top);
    return top;
  }

  /** Those near her throw a shadow, so that they are seen to stand on the ground. */
  private shadeNear({ at, height, length }: Passer): void {
    const { shading } = this;
    for (const mesh of shading) mesh.castShadow = false;
    shading.clear();
    for (const c of this.shown) {
      if (c.tier === 'far' || Math.hypot(c.at.wx - at.wx, c.height - height, c.at.wz - at.wz) > SHADES + length) continue;
      for (const { mesh } of this.view.skinsOf(c.id)) {
        castShade(mesh);
        shading.add(mesh);
      }
    }
  }

  // ---- What she bumps into -----------------------------------------------------------

  /** What of them is near her can be stood on and walked round. Once a frame, and before she comes back to where she stood. */
  harden({ at, height, length }: Pick<Passer, 'at' | 'height' | 'length'>): void {
    const near = NEAR + length;
    let list: SolidList | null = new SolidList();
    if (this.worms.harden(at, height, near, list) === 0) list = null;
    for (const c of this.shown) {
      if (c.tier === 'far') continue;
      const long = unitsOfMm(c.lengthMm);
      if (Math.hypot(c.at.wx - at.wx, c.height - height, c.at.wz - at.wz) > near) continue;
      if (c.species === 'housefly' && !SITTING.has(c.behaviour)) continue;
      const { wide, high, up } = c.species === 'housefly' ? FLY : APHID, u = c.up, s = Math.sin(c.heading), k = Math.cos(c.heading);
      list ??= new SolidList();
      const flat = -(s * u.x + k * u.z) / Math.max(0.2, u.y), l = Math.hypot(s, flat, k), fx = s / l, fy = flat / l, fz = k / l;
      list.add({
        shape: 'ellipsoid', kind: 'plant', x: c.at.wx + u.x * up * long, y: c.height + u.y * up * long, z: c.at.wz + u.z * up * long,
        rx: wide * long, ry: high * long, rz: long * 0.46, up: u, side: { x: u.y * fz - u.z * fy, y: u.z * fx - u.x * fz, z: u.x * fy - u.y * fx },
      });
    }
    if (list !== null || this.bumping) this.options.bump(list);
    this.bumping = list !== null;
  }

  dispose(): void {
    this.rest();
    this.group.removeFromParent();
    // Each insect's bones are a small picture on the chip, which only its own skeleton knows of.
    this.group.traverse((o) => (o as THREE.SkinnedMesh).skeleton?.dispose());
    this.worms.dispose();
    this.view.dispose();
  }
}
