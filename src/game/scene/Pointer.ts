/**
 * THE CROSSHAIR, OUT IN THE WORLD: what there is round her to point at (`orders/Sight.ts` picks one of it), who of hers is near enough to hear her, and the ring round what she
 * points at, which stays on the target for as long as the wheel is open. What it finds it writes into `cockpit.signals`, and what is picked on the wheel it sends.
 */
import * as THREE from 'three';
import { local, world } from '../../engine/world/coords';
import { toLocal, toWorld } from '../../engine/world/origin';
import type { AntBody } from '../ants/body';
import { bodyLength } from '../ants/kinds';
import type { Colony } from '../colony/Colony';
import { isMate } from '../colony/contract';
import { COLONY_NUMBERS } from '../colony/mind';
import { cockpit } from '../controls/cockpit';
import type { Fight } from '../fight/Fight';
import { isPrey } from '../fight/prey';
import type { Forage } from '../forage/Forage';
import type { Offer } from '../forage/offers';
import type { GroundDetail } from '../ground/GroundDetail';
import type { SurfaceWorld } from '../ground/surface';
import type { Guards } from '../guard/Guards';
import { AimRing } from '../guide/AimRing';
import { FOOD_NAMES } from '../guide/Guide';
import { nearestSeed } from '../guide/look';
import { isPiece } from '../harvest/contract';
import type { Insects } from '../insects/Insects';
import { WILD } from '../insects/wild';
import { insectName } from '../life/names';
import type { WorldLink } from '../net/link';
import { STEPS_PER_CM } from '../net/pose';
import { ORDERS } from '../orders/contract';
import { Sight, type Sighted } from '../orders/Sight';
import type { Aimed, Near } from '../orders/Signals';
import { v3, type Vec3 } from '../vec';

export interface PointerOptions {
  readonly link: WorldLink;
  readonly scene: THREE.Scene;
  readonly colony: Colony;
  readonly guards: Guards;
  readonly detail: Pick<GroundDetail, 'lying'>;
  readonly forage: Pick<Forage, 'offers'>;
  readonly surface: SurfaceWorld;
  readonly insects: Insects | null;
  readonly fight: () => Fight | null;
  /** What lies dead, as something to bite pieces off. */
  readonly dead: () => readonly Offer[];
}

export interface PointerFrame {
  readonly her: AntBody;
  readonly dt: number;
  readonly camera: THREE.PerspectiveCamera;
  readonly firstPerson: boolean;
  /** She can give signals just now. */
  readonly isOn: boolean;
  /** She is down in a nest or in a tunnel. */
  readonly under: boolean;
}

/** Seconds from one look to the next, and between two countings of who is there. */
const LOOKS = 0.12, COUNTS = 0.3;
/** What lies nearer to where the line ends than this, cm, is what she points at. A thing farther from home than this share of how far they go for meat isn't brought home. */
const LIES = 1.4, FROM_HOME = 0.6;
/** How big the ring is, as a share of how far off it is: a spot on the ground, and the least and the most for anything else. */
const MARK = { spot: 0.028, least: 0.036, most: 0.16 };
/** Its colours: what she could point at, and what she has locked on to. */
const SHOWS = 0xffd9a0, LOCKED = 0xf6ae45;

const eye = v3(), dir = new THREE.Vector3(), NOBODY: readonly Near[] = [];

export class Pointer {
  private readonly ring = new AimRing(SHOWS);
  private readonly sight: Sight;
  private her!: AntBody;
  private wait = 0;
  private counts = 0;

  constructor(private readonly options: PointerOptions) {
    options.scene.add(this.ring.mesh);
    this.sight = new Sight({ surface: () => options.surface, all: () => this.all(), lying: (at) => this.lying(at) });
  }

  /** Once a frame, when everybody has moved. */
  update({ her, dt, camera, firstPerson, isOn, under }: PointerFrame): void {
    const { signals } = cockpit, { link } = this.options;
    this.her = her;
    signals.isOn = isOn;
    signals.me = link.me;
    if (!isOn) {
      if (signals.isOpen || signals.live !== null || signals.near.length > 0) signals.still();
      return;
    }
    for (const command of signals.take()) link.order(command);
    this.counts -= dt;
    if (this.counts <= 0 || (signals.isOpen && this.counts > 0.1)) {
      this.counts = signals.isOpen ? 0.1 : COUNTS;
      signals.near = [...this.options.guards.allies(her), ...this.options.colony.allies(her), ...this.strangersMates(her)];
      signals.noGather = this.whyNoGather(under);
      signals.noMine = (this.options.fight()?.hunt ?? null) === null ? 'You aren’t fighting anything' : '';
    }
    if (signals.isOpen) {
      // It moves, and the mark with it. Gone, there is nothing to be told about it any more.
      const { target } = signals, now = target === null ? null : this.where(target);
      if (now !== target) signals.target = now;
      return;
    }
    if ((this.wait -= dt) > 0) {
      const { live } = signals;
      if (live !== null && live.sort !== 'spot') signals.live = this.where(live);
      return;
    }
    this.wait = LOOKS;
    const { cross } = ORDERS, { x, y, z } = camera.position, from = toWorld(local(x, z)), at = v3(her.at.wx, her.height, her.at.wz);
    Object.assign(eye, { x: from.wx, y, z: from.wz });
    dir.set(0, 1 - 2 * (firstPerson ? cross.eyes : cross.behind), 0.5).unproject(camera).sub(camera.position).normalize();
    signals.live = this.sight.look({ ...eye }, { x: dir.x, y: dir.y, z: dir.z }, at, firstPerson ? 0.2 : Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) * 0.75);
  }

  /** Before the picture is taken. */
  look(camera: THREE.Camera, crosshair: boolean): void {
    const { signals } = cockpit, { ring } = this, { aim, isOpen, isOn } = signals;
    // With the wheel closed only what is alive is marked: seeds and drops have marks of their own when she is near enough to have them.
    const shows = isOn && aim !== null && (isOpen || (crosshair && (aim.sort === 'insect' || aim.sort === 'ant' || aim.sort === 'player')));
    if (!shows) return ring.look(null, 0, camera);
    // As big as it is, but never too small to be seen from there, nor so big that it is all over the picture.
    const { lx, lz } = toLocal(world(aim.at.x, aim.at.z)), far = Math.hypot(lx - camera.position.x, aim.at.y - camera.position.y, lz - camera.position.z);
    ring.mesh.material.color.set(isOpen ? LOCKED : SHOWS);
    ring.look(aim.at, Math.min(far * MARK.most, Math.max(far * (aim.sort === 'spot' ? MARK.spot : MARK.least), aim.sort === 'spot' ? 0 : aim.round * 1.35)), camera, isOpen ? 0.95 : 0.5);
  }

  // ---- What there is ------------------------------------------------------------------

  private *all(): Generator<Sighted> {
    const { link, insects, guards, colony, forage, dead } = this.options, settings = link.settings.now, { her } = this, { aim: REACH } = ORDERS;
    for (const c of insects?.about ?? []) {
      if (Math.hypot(c.at.wx - her.at.wx, c.at.wz - her.at.wz) > REACH.insect + 20) continue;
      const parts = /^([a-z-]+):(-?\d+),(-?\d+):(\d+)$/.exec(c.id);
      if (parts === null) continue;
      const { name: title } = WILD[c.species as keyof typeof WILD], name = insectName(parts[1], Number(parts[2]), Number(parts[3]), Number(parts[4]));
      const about = { sort: 'insect' as const, name, title, foe: this.whyNoFight(c.species, name, title), food: 'It’s alive' };
      if (c.species !== 'earthworm') {
        const long = c.lengthMm / 10;
        yield { ...about, at: v3(c.at.wx, c.height + long * 0.2, c.at.wz), round: long * 0.5 };
        continue;
      }
      const worm = insects?.worms.jointsOf(c.id) ?? null;
      if (worm === null || worm.shown < 0.5 || insects?.worms.led.get(c.id)?.limp === true) continue;
      for (let i = 1; i < worm.x.length - 1; i += 2) yield { ...about, at: v3(worm.x[i], worm.y[i], worm.z[i]), round: worm.r[i] };
    }
    const ant = (sort: 'ant' | 'player') => ({ id: name, name: title, kind, growth, pose: { at, height, up } }: ReturnType<WorldLink['others']>[number]): Sighted => {
      const long = bodyLength({ kind, growth }, settings);
      return { sort, name, title, at: v3(at.wx + up.x * long * 0.3, height + up.y * long * 0.3, at.wz + up.z * long * 0.3), round: long * 0.5, foe: '', food: '' };
    };
    for (const o of link.others()) yield ant('player')(o);
    for (const o of [...guards.ants(), ...link.guardsAbout(), ...colony.ants(), ...link.matesAbout()]) if (Math.hypot(o.pose.at.wx - her.at.wx, o.pose.at.wz - her.at.wz) < REACH.ant + 10) yield ant('ant')(o);
    for (const list of [forage.offers(), dead()]) for (const { name, food, at, round, inside } of list) {
      if (Math.hypot(at.x - her.at.wx, at.z - her.at.wz) > REACH.food) continue;
      yield { sort: 'food', name, title: FOOD_NAMES[food], at, round, foe: '', food: inside ? 'That’s in the store already' : food === 'dew' || food === 'honeydew' || food === 'meat' ? '' : `${FOOD_NAMES[food]} can’t be brought home` };
    }
    // Pieces that somebody has dropped.
    for (const t of link.things.values()) {
      if (!isPiece(t.name) || t.by !== undefined || t.at === undefined) continue;
      const at = v3(t.at[0] / STEPS_PER_CM, t.at[1] / STEPS_PER_CM, t.at[2] / STEPS_PER_CM);
      if (Math.hypot(at.x - her.at.wx, at.z - her.at.wz) < REACH.thing) yield { sort: 'thing', name: t.name, title: 'Piece of meat', at, round: 0.3, foe: '', food: t.in === undefined ? '' : 'That’s in the store already' };
    }
  }

  /** A seed that lies there. */
  private lying(to: Vec3): Sighted | null {
    const { link, detail } = this.options, spot = nearestSeed(detail.lying, { at: world(to.x, to.z), height: to.y }, Infinity, (name) => link.things.get(name)?.by !== undefined);
    if (spot === null || Math.hypot(spot.at.wx - to.x, spot.height - to.y, spot.at.wz - to.z) > LIES || Math.hypot(spot.at.wx - this.her.at.wx, spot.at.wz - this.her.at.wz) > ORDERS.aim.thing) return null;
    return { sort: 'thing', name: spot.name, title: 'Seed', at: v3(spot.at.wx, spot.height, spot.at.wz), round: Math.max(0.12, spot.round), foe: '', food: link.things.get(spot.name)?.in === undefined ? '' : 'That’s in the store already' };
  }

  /** The same one, where it is by now, or null: it is gone. What stands or lies still is where it was. */
  private where(aim: Aimed): Aimed | null {
    if (aim.sort !== 'insect' && aim.sort !== 'ant' && aim.sort !== 'player') return aim;
    let best: Sighted | null = null, least = Infinity;
    for (const one of this.all()) {
      if (one.name !== aim.name || one.sort !== aim.sort) continue;
      const far = Math.hypot(one.at.x - aim.at.x, one.at.y - aim.at.y, one.at.z - aim.at.z);
      if (far >= least) continue;
      least = far;
      best = one;
    }
    return best;
  }

  private whyNoFight(species: string, name: string, title: string): string {
    if (!isPrey(species)) return `${title}s can’t be hunted yet`;
    const busy = this.options.fight()?.foeName ?? '';
    return busy !== '' && busy !== name ? 'One at a time: they’re at another one' : '';
  }

  private whyNoGather(under: boolean): string {
    const { site } = this.options.colony, { her } = this;
    if (under) return 'Go outside first. There’s nothing to gather in here';
    return Math.hypot(her.at.wx - site.at.wx, her.at.wz - site.at.wz) > COLONY_NUMBERS.ranges.meatWithin * FROM_HOME ? 'Too far from the nest to bring anything home' : '';
  }

  /** The ants of the nest that another phone walks: who hears her there the host knows. */
  private strangersMates({ at: { wx, wz }, height }: AntBody): readonly Near[] {
    const all = this.options.link.matesAbout();
    if (all.length === 0) return NOBODY;
    return all.filter(({ id }) => isMate(id)).map(({ id, name, kind, pose }) => ({ name: id, called: name, kind, group: 'colony' as const, told: null, far: Math.hypot(pose.at.wx - wx, pose.height - height, pose.at.wz - wz) }));
  }

  dispose(): void {
    this.ring.dispose();
  }
}
