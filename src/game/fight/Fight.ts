/**
 * A FIGHT: her jaws against something bigger than she is. For now that is an earthworm, in a world of her own.
 *
 * BITE, HELD, IS HOLDING ON. Her jaws close on the nearest place within reach, and as long as the button is down she hangs there
 * and bites again and again, while the worm whips about with her on it. Let go, and she is thrown off. Whoever only stands in
 * its way is thrown too. Every bite tires her, and when she is out of breath she has to let go.
 *
 * WHAT THE WORM DOES is `prey.ts`: it throws itself about, and then goes head first into a tunnel (`tunnel.ts`, `Burrow.ts`)
 * that was dug meanwhile. Its scent leads her in after it. At the end of the tunnel it lies in a hollow and gets its
 * strength back; left alone there, it digs on and is gone. Brought down it stays where it is, and there is something to eat.
 *
 * SHE CAN CALL FOR HELP (Joshua, 2026-12-26: a hatchling is no match for a worm). Grown nestmates come running (`dev/Helpers.ts`),
 * hang on to it beside her and bite too, and follow it down its tunnel. For now that is a button; later it is an ant call.
 *
 * She fights one at a time. What comes of it the host hears (`ask: 'fell'`): what she learns and what there is to eat is kept there.
 */
import * as THREE from 'three';
import { local, world, type WorldPoint } from '../../engine/world/coords';
import { toLocal, toWorld } from '../../engine/world/origin';
import { sizeRatio } from '../../engine/creatures/species';
import type { AntBody } from '../ants/body';
import type { AntView, JawWork } from '../ants/AntView';
import type { AntKindId } from '../ants/kinds';
import { isFlying } from '../ants/motion';
import { spend } from '../ants/stamina';
import { cockpit } from '../controls/cockpit';
import type { Offer } from '../forage/offers';
import type { GroundDetail } from '../ground/GroundDetail';
import type { Aim } from '../guide/aims';
import type { Insects } from '../insects/Insects';
import type { Led } from '../insects/worm/WormView';
import { WILD } from '../insects/wild';
import { insectName } from '../life/names';
import type { HomeNest } from '../nest/HomeNest';
import type { WorldLink } from '../net/link';
import { TrailPath } from '../trail/path';
import { FIGHT } from '../settings';
import { copy, cross, dot, normalize, set, v3, type Vec3 } from '../vec';
import { Burrow } from './Burrow';
import { biteOf, BITES, HELP, isPrey, Prey, PREY, TEMPO } from './prey';
import { planBurrow, WIDE } from './tunnel';

export interface FightOptions {
  readonly insects: Insects;
  readonly detail: GroundDetail;
  readonly home: HomeNest;
  readonly link: WorldLink;
  readonly scene: THREE.Object3D;
  readonly baseHeight: (at: WorldPoint) => number;
  /** She has brought it down. */
  readonly onWon: (name: string, xp: number) => void;
}

export interface FightFrame {
  readonly body: AntBody;
  readonly view: AntView;
  /** Her body's length, cm. */
  readonly length: number;
  readonly dt: number;
  /** The button is down. */
  readonly held: boolean;
  /** She can do nothing just now. */
  readonly idle: boolean;
}

/** What the screen shows of the one she fights. */
export interface FoeNow {
  readonly name: string;
  readonly health: number;
  readonly most: number;
  /** She can call for help: nobody is on the way yet. */
  readonly calls: boolean;
}

/** What nestmates who help are told: `n` is which of them. */
export interface Hunt {
  /** Where she is put down, out of sight behind the player or in the tunnel behind her, or null: anywhere. */
  muster(n: number): Vec3 | null;
  /** She holds on to it, and bites, and goes where it goes. False: she isn't there yet. */
  cling(body: AntBody, n: number, length: number, dt: number): boolean;
  /** Where she has to go next to get at it. */
  toward(body: AntBody, n: number): Vec3 | null;
}

interface Foe {
  readonly id: string;
  /** As the host knows it. */
  readonly name: string;
  readonly prey: Prey;
  readonly at: { wx: number; wz: number };
  height: number;
  heading: number;
  /** Where its head goes: over the ground to the hole and down to the end of the tunnel. Null: it finds no way in. */
  way: readonly Vec3[] | null;
  /** The number of the first place of that which is in the tunnel, how far its head has come, and that in cm from one place to the next. */
  readonly dive: number;
  step: number;
  /** Its head has gone in. */
  inside: boolean;
  /** Seconds since it was over. */
  over: number;
}

/** Where on it she holds on: a joint, and the way out of it to her and the way she faces, by the joint's own three ways. */
interface Hold {
  readonly id: string;
  readonly joint: number;
  readonly out: Vec3;
  readonly face: Vec3;
  /** Seconds. */
  age: number;
}

const NOBODY: readonly AntKindId[] = Object.freeze([]);
const X = v3(), Y = v3(), Z = v3(), spot = v3();
const UP: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 });
/** The button stays so long once she has moved off what it was for, s. */
const LINGERS = 0.4;
/** She is drawn onto it in this time, s, and the picture comes after her in this one. */
const CLINGS = 0.06, STEADY = 0.4, BACK = 0.14;
/** A bite: seconds her jaws are open before they close. */
const OPENS = 0.24;
/** Two who help hold on to it no nearer together than so many joints. How near they have to be to take hold, body lengths. In a tunnel they look so far ahead, cm, and are put down so far behind her. */
const APART = 4, TAKES = 0.7, AHEAD = 2.2, BEHIND = 9;
/** Something to eat is offered at every so many joints of it. */
const EVERY = 3;

export class Fight {
  readonly burrow: Burrow;
  /** What her jaws are at, for `AntView.work`, or null. */
  work: JawWork | null = null;
  /** Of one that lies dead: where there is something to eat of it. */
  carcass: readonly Offer[] = [];
  private foe: Foe | null = null;
  private hold: Hold | null = null;
  /** Those who help: what each has hold of, and seconds until she bites again. */
  private readonly mates = new Map<number, Hold & { wait: number }>();
  private called = false;
  /** Seconds since there was anything to help with. */
  private idle = 0;
  /** Where the player is, for whoever comes to help. */
  private her: AntBody | null = null;
  private wait = 0;
  private since = Infinity;
  private snap = Infinity;
  private thrown = 0;
  private shown: FoeNow | null = null;
  /** Seconds since she had anything to do with it. */
  private quiet = Infinity;
  /** Seconds since the last bite, hers or that of somebody who helps her. */
  fought = Infinity;
  private readonly head = new THREE.Matrix4();
  private readonly mouth = v3();
  private readonly bitten = new THREE.Vector3();
  private readonly jaws = { reach: this.bitten as THREE.Vector3 | null, gape: 0, yaw: 0, roll: 0 };
  /** Where the picture is taken as if she were, while she is whipped about. */
  private readonly calm = v3();
  private shaken = false;
  /** The way in, along its floor, and out again. */
  private paths: { readonly into: TrailPath; readonly out: TrailPath } | null = null;
  private last: readonly Aim[] = [];

  constructor(private readonly options: FightOptions) {
    this.burrow = new Burrow(options);
  }

  /** The one she fights, while she is at it. */
  get now(): FoeNow | null {
    return this.shown;
  }

  /** She is at it, or after it: nothing else is worth showing her. */
  get busy(): boolean {
    const { foe } = this;
    return foe !== null && foe.prey.mood !== 'dead' && foe.prey.unhurt < FIGHT.busy;
  }

  // ---- Her --------------------------------------------------------------------------

  /** She holds on: she goes where it goes, and nowhere by herself. False: she is on her own feet. */
  carry(body: AntBody, dt: number): boolean {
    return this.hold !== null && this.cling(body, this.hold, dt);
  }

  /** Whoever holds on goes where it goes. */
  private cling(body: AntBody, hold: Hold, dt: number): boolean {
    const worm = this.options.insects.worms.jointsOf(hold.id);
    if (worm === null) return false;
    hold.age += dt;
    const i = hold.joint, k = Math.min(1, dt / CLINGS);
    frameAt(worm, i);
    set(spot, 0, 0, 0);
    into(spot, hold.out);
    // Under it she would be in the ground.
    if (spot.y < 0.1) spot.y = 0.1;
    normalize(spot);
    copy(body.up, spot);
    const r = worm.r[i] + 0.01, x = worm.x[i] + spot.x * r, y = worm.y[i] + spot.y * r, z = worm.z[i] + spot.z * r;
    body.at = world(body.at.wx + (x - body.at.wx) * k, body.at.wz + (z - body.at.wz) * k);
    body.height += (y - body.height) * k;
    set(spot, 0, 0, 0);
    into(spot, hold.face);
    const d = dot(spot, body.up);
    set(body.forward, spot.x - body.up.x * d, spot.y - body.up.y * d, spot.z - body.up.z * d);
    if (Math.hypot(body.forward.x, body.forward.y, body.forward.z) < 1e-3) cross(body.forward, body.up, X);
    normalize(body.forward);
    body.mode = 'surface';
    body.speed = 0;
    body.repose = 'up';
    return true;
  }

  /** Whom the camera follows: herself, or, while she is whipped about, somebody who takes it more calmly. */
  steady(body: AntBody, dt: number): AntBody {
    const { calm, hold } = this;
    if (hold === null && !this.shaken) return body;
    if (!this.shaken || Math.hypot(calm.x - body.at.wx, calm.y - body.height, calm.z - body.at.wz) > 12) set(calm, body.at.wx, body.height, body.at.wz);
    this.shaken = true;
    const k = 1 - Math.exp(-dt / (hold === null ? BACK : STEADY));
    set(calm, calm.x + (body.at.wx - calm.x) * k, calm.y + (body.height - calm.y) * k, calm.z + (body.at.wz - calm.z) * k);
    if (hold === null && Math.hypot(calm.x - body.at.wx, calm.y - body.height, calm.z - body.at.wz) < 0.01) {
      this.shaken = false;
      return body;
    }
    // Up is the sky for it, as for somebody in the air.
    return { ...body, at: world(calm.x, calm.z), height: calm.y, up: hold === null ? body.up : UP, mode: hold === null ? body.mode : 'air' };
  }

  /** Once a frame, before the insects move. Returns what there is to say, or ''. */
  update({ body, view, length, dt, held, idle }: FightFrame): string {
    const { insects } = this.options, { worms } = insects;
    this.her = body;
    this.wait -= dt;
    this.snap += dt;
    this.thrown -= dt;
    this.quiet += dt;
    this.fought += dt;
    if (view.mouth(this.head)) {
      const { elements: e } = this.head, at = toWorld(local(e[12], e[14]));
      set(this.mouth, at.wx, e[13], at.wz);
    }
    const can = !idle && !isFlying(body), reach = Math.max(BITES.least, BITES.reach * length), at = world(this.mouth.x, this.mouth.z);
    let touch = can ? worms.touch(at, this.mouth.y, reach, this.hold?.id ?? null) ?? worms.touch(body.at, body.height, reach) : null;
    // What is dead is no foe any more: it is food.
    if (touch !== null && touch.id === this.foe?.id && this.foe.prey.mood === 'dead') touch = null;
    this.since = touch === null && this.hold === null ? this.since + dt : 0;
    cockpit.bite = can && this.since < LINGERS;
    let says = '';
    if (!held || !can || (this.hold !== null && this.foe?.prey.mood === 'dead')) this.letGo(body);
    else if (body.spent) {
      if (this.hold !== null || (touch !== null && this.wait <= 0)) says = 'Out of breath. Rest for a moment';
      this.wait = BITES.every;
      this.letGo(body);
    } else if ((touch !== null || this.hold !== null) && this.wait <= 0) {
      if (this.hold === null && touch !== null) this.grip(touch.id, touch.joint, body);
      says = this.bite(body);
    }
    this.gnaw(length);
    this.step(dt, body);
    if (this.hold === null) this.toss(body, dt);
    this.tell();
    return says;
  }

  /** Her jaws are in it: from here on she goes where that goes. */
  private grip(id: string, joint: number, body: AntBody): void {
    this.hold = this.holdAt(id, joint, body) ?? this.hold;
  }

  private holdAt(id: string, joint: number, body: AntBody): Hold | null {
    const worm = this.options.insects.worms.jointsOf(id);
    if (worm === null) return null;
    frameAt(worm, joint);
    const out = set(spot, body.at.wx - worm.x[joint], body.height - worm.y[joint], body.at.wz - worm.z[joint]), along = dot(out, Z);
    set(out, out.x - Z.x * along, out.y - Z.y * along, out.z - Z.z * along);
    if (Math.hypot(out.x, out.y, out.z) < 1e-3) copy(out, Y);
    // On its back rather than at its side, where the ground would be in her way.
    out.y = Math.max(out.y, 0.25 * worm.r[joint]);
    normalize(out);
    return { id, joint, out: apart(out), face: apart(body.forward), age: 0 };
  }

  private letGo(body: AntBody): void {
    const { hold, foe } = this;
    if (hold === null) return;
    this.hold = null;
    if (foe === null || foe.id !== hold.id || foe.prey.wild < FIGHT.throws) return;
    this.fling(body, body.up);
  }

  private fling(body: AntBody, way: Vec3): void {
    const far = Math.hypot(way.x, way.z) || 1;
    body.mode = 'air';
    set(body.velocity, (way.x / far) * FIGHT.flung[0], FIGHT.flung[1], (way.z / far) * FIGHT.flung[0]);
    this.thrown = 0.8;
  }

  /** Whoever stands in the way of one that throws itself about is thrown. */
  private toss(body: AntBody, dt: number): void {
    const { foe } = this;
    if (foe === null || body.mode !== 'surface' || this.thrown > 0 || dt <= 0 || foe.prey.mood !== 'thrashes' || foe.prey.wild < FIGHT.throws) return;
    const touch = this.options.insects.worms.touch(body.at, body.height, 0.12, foe.id), worm = touch === null ? null : this.options.insects.worms.jointsOf(foe.id);
    if (touch === null || worm === null) return;
    this.fling(body, v3(body.at.wx - worm.x[touch.joint], 0, body.at.wz - worm.z[touch.joint]));
  }

  private bite(body: AntBody): string {
    const { hold } = this;
    if (hold === null) return '';
    if (this.foe?.id !== hold.id && !this.meet(hold.id)) return '';
    const foe = this.foe as Foe;
    this.wait = BITES.every;
    this.snap = 0;
    this.quiet = 0;
    spend(body, BITES.tires);
    cockpit.bites += 1;
    this.wound(foe, biteOf(body));
    return '';
  }

  /** Her bite, or that of somebody who helps her. Whoever does the last one, she has brought it down. */
  private wound(foe: Foe, points: number): void {
    const { prey } = foe;
    if (prey.health <= 0) return;
    this.fought = 0;
    prey.bite(points);
    if (prey.health > 0) return;
    this.hold = null;
    this.mates.clear();
    this.options.link.ask({ ask: 'fell', prey: foe.name, size: Number(foe.prey.size.toFixed(3)) });
    this.options.onWon(foe.prey.spec.name, foe.prey.xp);
  }

  // ---- Nestmates ----------------------------------------------------------------------

  private get alive(): boolean {
    return this.foe !== null && this.foe.prey.mood !== 'dead' && this.foe.prey.mood !== 'away';
  }

  /** She calls, and they come running. */
  call(): void {
    if (this.alive) this.called = true;
  }

  /** Who is there to help her now, or on the way: they stay a little when it is over. */
  get help(): readonly AntKindId[] {
    return this.called && this.idle < HELP.stays ? HELP.kinds : NOBODY;
  }

  /** What they are told while there is something to bite. */
  get hunt(): Hunt | null {
    return this.called && this.alive ? this.orders : null;
  }

  private readonly orders: Hunt = {
    muster: (n) => {
      const { burrow, her, paths } = this;
      if (her === null || paths === null || !burrow.hasIn(her)) return null;
      const s = paths.into.spotAt(Math.max(0.5, paths.into.nearest(her, 0, true, Infinity).along - BEHIND - 1.5 * n));
      return s === null ? null : v3(s.at.x, s.at.y, s.at.z);
    },
    cling: (body, n, length, dt) => {
      const { foe, mates, options: { insects: { worms } } } = this;
      if (foe === null) return false;
      let mate = mates.get(n);
      if (mate === undefined || mate.id !== foe.id) {
        const touch = worms.touch(body.at, body.height, TAKES * length, foe.id);
        if (touch === null || [...mates].some(([o, m]) => o !== n && Math.abs(m.joint - touch.joint) < APART)) return false;
        const hold = this.holdAt(foe.id, touch.joint, body);
        if (hold === null) return false;
        mate = { ...hold, wait: HELP.every * 0.5 };
        mates.set(n, mate);
      }
      if (!this.cling(body, mate, dt)) return false;
      mate.wait -= dt;
      if (mate.wait <= 0) {
        mate.wait = HELP.every;
        this.wound(foe, biteOf(body) * HELP.share);
      }
      return true;
    },
    toward: (body, n) => {
      const { foe, burrow, paths, options: { insects: { worms }, detail } } = this, worm = foe === null ? null : worms.jointsOf(foe.id);
      if (foe === null || worm === null) return null;
      const i = Math.max(1, Math.min(worm.x.length - 2, Math.round(((n + 0.8) / (HELP.kinds.length + 0.6)) * (worm.x.length - 1)))), there = v3(worm.x[i], worm.y[i], worm.z[i]), { nest } = burrow;
      // What of it is still outside she can get at from there.
      if (nest === null || paths === null || !burrow.open || !burrow.holds(world(there.x, there.z), there.y)) return there;
      if (!burrow.hasIn(body) && burrow.off(body.at) > WIDE) return v3(nest.at.wx, detail.heightAt(nest.at), nest.at.wz);
      if (Math.hypot(there.x - body.at.wx, there.y - body.height, there.z - body.at.wz) < 2 * AHEAD) return there;
      const s = paths.into.spotAt(paths.into.nearest(body, 0, true, Infinity).along + AHEAD);
      return s === null ? there : v3(s.at.x, s.at.y, s.at.z);
    },
  };

  /** Her jaws open and close on it. */
  private gnaw(length: number): void {
    const { hold } = this, worm = hold === null ? null : this.options.insects.worms.jointsOf(hold.id);
    if (hold === null || worm === null) {
      this.work = null;
      return;
    }
    const i = hold.joint, here = toLocal(world(worm.x[i], worm.z[i]));
    frameAt(worm, i);
    set(spot, 0, 0, 0);
    into(spot, hold.out);
    this.bitten.set(here.lx + spot.x * worm.r[i] * 0.9, worm.y[i] + spot.y * worm.r[i] * 0.9, here.lz + spot.z * worm.r[i] * 0.9);
    const t = this.snap / BITES.every, open = this.wait < OPENS ? 1 - this.wait / OPENS : Math.max(0, 1 - t * 5);
    this.jaws.gape = length * (0.03 + 0.11 * open);
    this.work = this.jaws;
  }

  // ---- It ---------------------------------------------------------------------------

  /** Bitten for the first time. False: there is nothing to fight. */
  private meet(id: string): boolean {
    const { insects } = this.options, c = insects.find(id), parts = /^([a-z-]+):(-?\d+),(-?\d+):(\d+)$/.exec(id);
    if (c === null || parts === null || !isPrey(c.species)) return false;
    this.leave();
    this.mates.clear();
    const [, species, cx, cz, n] = parts, size = sizeRatio(c, WILD[c.species]), prey = new Prey(PREY[c.species], size, c.phase);
    this.foe = {
      id, name: insectName(species, Number(cx), Number(cz), Number(n)), prey, at: { wx: c.at.wx, wz: c.at.wz }, height: c.height, heading: c.heading, way: null, dive: 0, step: 0, inside: false, over: 0,
    };
    this.plan(this.foe);
    return true;
  }

  /** Where it will go into the ground. */
  private plan(foe: Foe): void {
    const { insects, detail, home, baseHeight } = this.options, long = insects.worms.jointsOf(foe.id)?.length ?? 15, { nest } = home;
    const made = planBurrow({ at: foe.at as WorldPoint, heading: foe.heading }, long + FIGHT.farther, Math.round(foe.at.wx * 7 + foe.at.wz * 13), {
      baseHeight, heightAt: (at) => detail.heightAt(at), roomAt: (at) => insects.roomAt(at, WIDE), taken: (at) => nest.under(at.wx, at.wz, FIGHT.apart),
    });
    if (made === null) {
      this.burrow.close();
      return;
    }
    this.burrow.begin(made);
    const { floor } = this.burrow, over: Vec3[] = [], far = Math.hypot(made.at.wx - foe.at.wx, made.at.wz - foe.at.wz), steps = Math.max(1, Math.round(far / 0.7));
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps, at = world(foe.at.wx + (made.at.wx - foe.at.wx) * t, foe.at.wz + (made.at.wz - foe.at.wz) * t);
      over.push(v3(at.wx, detail.heightAt(at), at.wz));
    }
    Object.assign(foe, { way: [...over, ...floor], dive: over.length });
    this.paths = { into: TrailPath.along(floor), out: TrailPath.along([...floor].reverse()) };
  }

  private step(dt: number, body: AntBody): void {
    const { foe, burrow, options: { insects, link } } = this;
    burrow.dig();
    this.idle = this.alive ? 0 : this.idle + dt;
    if (this.called && this.idle > HELP.stays) this.called = false;
    if (foe === null) {
      if (burrow.nest !== null && this.quiet > FIGHT.falls && !burrow.hasIn(body) && burrow.off(body.at) > FIGHT.clear) burrow.close();
      return;
    }
    const { prey, way } = foe, there = way !== null && foe.step >= way.length - 1;
    prey.step(dt, { open: way === null || burrow.ready, there: there || way === null });
    if (prey.mood === 'flees' && way !== null) this.crawl(foe, way, prey.spec.flees * TEMPO * (1 - 0.5 * prey.wild) * dt);
    const eaten = prey.mood === 'dead' && prey.since > 3 && !link.stock.has(foe.name, link.worldMs()), done = prey.mood === 'away' || (prey.mood === 'rests' && way === null) || (prey.mood === 'dead' && (prey.since > prey.spec.lies * 60 || eaten));
    if (done || insects.find(foe.id) === null) {
      insects.away(foe.id, prey.spec.away * 60);
      this.foe = null;
      this.quiet = 0;
      this.offer(null);
      return;
    }
    const led: Led = { at: world(foe.at.wx, foe.at.wz), height: foe.height, heading: foe.heading, wild: prey.wild, tempo: TEMPO, limp: prey.mood === 'dead', tunnel: foe.inside, here: true };
    insects.lead(foe.id, led);
    this.offer(prey.mood === 'dead' ? foe : null);
  }

  /** So far along its way. */
  private crawl(foe: Foe, way: readonly Vec3[], far: number): void {
    let left = far;
    while (left > 0 && foe.step < way.length - 1) {
      const to = way[foe.step + 1], dx = to.x - foe.at.wx, dy = to.y - foe.height, dz = to.z - foe.at.wz, long = Math.hypot(dx, dy, dz), t = long <= left ? 1 : left / long;
      foe.at.wx += dx * t;
      foe.height += dy * t;
      foe.at.wz += dz * t;
      if (Math.hypot(dx, dz) > 1e-6) foe.heading = Math.atan2(dx, dz);
      left -= long;
      if (t < 1) break;
      foe.step += 1;
    }
    if (foe.step >= foe.dive - 2) this.burrow.enter();
    if (foe.step >= foe.dive) foe.inside = true;
  }

  /** Something to eat, all along one that lies dead. */
  private offer(foe: Foe | null): void {
    const worm = foe === null ? null : this.options.insects.worms.jointsOf(foe.id);
    if (foe === null || worm === null) {
      if (this.carcass.length > 0) this.carcass = [];
      return;
    }
    // It lies still: once is enough, when it has come to lie.
    if (this.carcass.length > 0 && foe.prey.since > 2) return;
    const out: Offer[] = [];
    for (let i = 1; i < worm.x.length - 1; i += EVERY) out.push({ name: foe.name, food: 'meat', at: v3(worm.x[i], worm.y[i], worm.z[i]), out: UP, round: worm.r[i], flat: false, falls: 0, drop: false, inside: false });
    this.carcass = out;
  }

  /** It is let go of: another one is bitten, or she is far away. */
  private leave(): void {
    const { foe, options: { insects } } = this;
    if (foe === null) return;
    if (foe.inside || foe.prey.mood === 'dead') insects.away(foe.id, foe.prey.spec.away * 60);
    else insects.lead(foe.id, null);
    this.foe = null;
    this.offer(null);
  }

  // ---- What she is told ----------------------------------------------------------------

  private tell(): void {
    const { foe, shown } = this;
    if (foe === null || foe.prey.mood === 'away' || foe.prey.since > FIGHT.shows * (foe.prey.mood === 'dead' ? 0.3 : 100)) {
      this.shown = null;
      return;
    }
    const { spec: { name }, most } = foe.prey, health = Math.ceil(foe.prey.health), calls = this.alive && !this.called;
    if (shown === null || shown.health !== health || shown.most !== most || shown.calls !== calls) this.shown = { name, health, most, calls };
  }

  /** Where it has gone, or how to get out again: for the compass, the marks and the trail. The same list until something in it changes. */
  aims(body: AntBody): readonly Aim[] {
    const { foe, burrow, paths } = this, { nest } = burrow, within = burrow.hasIn(body), alive = foe !== null && foe.prey.mood !== 'dead';
    let aim: Aim | null = null;
    if (nest !== null && burrow.open && paths !== null) {
      const [m] = nest.plan.mouths, mouth = { at: nest.at, height: nest.base + m.at.y, round: m.radius, shape: 'mouth' as const, foot: null };
      if (!within && foe !== null && foe.inside && burrow.off(body.at) < FIGHT.told) aim = { quest: 'prey', sort: 'prey', what: alive ? 'Worm tunnel' : 'Earthworm', ...mouth };
      else if (within && !alive) aim = { quest: 'prey', sort: 'prey', what: 'Way out', ...mouth };
      else if (within && foe !== null) {
        const near = this.nearestOf(foe, body);
        if (near !== null) aim = { quest: 'prey', sort: 'prey', what: foe.prey.spec.name, at: near.at, height: near.height, round: 0.4, shape: 'take', foot: null };
      }
    }
    const [was] = this.last;
    if (aim === null) {
      if (this.last.length > 0) this.last = [];
    } else if (was === undefined || was.what !== aim.what || Math.hypot(was.at.wx - aim.at.wx, was.at.wz - aim.at.wz) > 0.05) this.last = [aim];
    return this.last;
  }

  private nearestOf(foe: Foe, { at, height }: AntBody): { readonly at: WorldPoint; readonly height: number } | null {
    const { worms } = this.options.insects, touch = worms.touch(at, height, 200, foe.id), worm = worms.jointsOf(foe.id);
    return touch === null || worm === null ? null : { at: world(worm.x[touch.joint], worm.z[touch.joint]), height: worm.y[touch.joint] };
  }

  /** A trail for one of its aims that is known already: where it went, or the way back, and how far along that what is sought is. Null: over the ground like any other. */
  readonly trailOf = (aim: Aim): { readonly path: TrailPath; readonly to: number } | null => {
    if (aim.quest !== 'prey' || this.paths === null || !this.burrow.open) return null;
    if (aim.what === 'Way out') return { path: this.paths.out, to: this.paths.out.end };
    return aim.shape === 'mouth' ? null : { path: this.paths.into, to: this.paths.into.nearest(aim, 0, true, Infinity).along };
  };

  dispose(): void {
    this.leave();
    cockpit.bite = false;
    this.burrow.dispose();
  }
}

/** The joint's own three ways: across it, up out of it, and along it. */
function frameAt({ x, y, z }: { readonly x: Float64Array; readonly y: Float64Array; readonly z: Float64Array }, i: number): void {
  normalize(set(Z, x[i + 1] - x[i - 1], y[i + 1] - y[i - 1], z[i + 1] - z[i - 1]));
  set(X, Z.z, 0, -Z.x);
  if (Math.hypot(X.x, X.z) < 1e-3) set(X, 1, 0, 0);
  normalize(X);
  cross(Y, Z, X);
}
/** A way in the world, as so much of each of those, and back. */
const apart = (way: Vec3): Vec3 => v3(dot(way, X), dot(way, Y), dot(way, Z));
const into = (out: Vec3, way: Vec3): Vec3 => set(out, X.x * way.x + Y.x * way.y + Z.x * way.z, X.y * way.x + Y.y * way.y + Z.y * way.z, X.z * way.x + Y.z * way.y + Z.z * way.z);
