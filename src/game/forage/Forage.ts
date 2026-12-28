/**
 * FINDING FOOD AND WATER, for my own ant on my own phone: what there is round her, which of it her mouth is at, a quiet ring
 * on that, and the mouthful she asks the host for.
 *
 * What is there is found bit by bit as she goes, the nearest first and a few things a frame, for a drop has to be set down on
 * whatever is really under it. Where it lies is worked out once and kept. Fast or high up nothing is looked for. How much is
 * left the host says (`WorldLink.stock`).
 *
 * ONE BUTTON. At a source it eats or drinks there, for as long as it is held: her own bar first, her crop after it. With
 * no source at hand it takes from her crop what she is shorter of. One press never goes over from the one to the other:
 * what she carries is never used up unless she asks for it.
 */
import * as THREE from 'three';
import { local, world, type WorldPoint } from '../../engine/world/coords';
import { toLocal, toWorld } from '../../engine/world/origin';
import type { View } from '../../engine/view/View';
import type { AntView, JawWork } from '../ants/AntView';
import type { AntBody } from '../ants/body';
import { cockpit } from '../controls/cockpit';
import { AimRing, TINT } from '../guide/AimRing';
import type { GroundDetail } from '../ground/GroundDetail';
import type { SurfaceWorld } from '../ground/surface';
import { SolidList } from '../ground/solidBox';
import { cropRoom, inCrop, wants } from '../life/crop';
import { sourceName } from '../life/names';
import type { NestSite } from '../nest/catalog';
import type { HomeNest } from '../nest/HomeNest';
import type { Lying } from '../nest/rooms';
import type { WorldLink } from '../net/link';
import type { Habitat } from '../../engine/world/habitat';
import { DROPS, WET_SAND } from '../settings';
import { dot, set, v3, type Vec3 } from '../vec';
import { DEW_APART, dewAt } from './dew';
import { DropsView, type Shown } from './DropsView';
import { BITE_SECONDS, FOODS, poolOf, SPRING } from './foods';
import { FEEDING, gapTo, levelOf, meet, offersOf, touchOf, type Offer } from './offers';

export interface ForageOptions {
  readonly link: WorldLink;
  readonly detail: GroundDetail;
  readonly home: HomeNest;
  readonly surface: SurfaceWorld;
  readonly habitatAt: (at: WorldPoint) => Habitat;
}

/** One frame of hers. */
export interface ForageFrame {
  readonly body: AntBody;
  readonly view: AntView;
  /** How long she is now, cm. */
  readonly length: number;
  readonly dt: number;
  /** The button is down. */
  readonly held: boolean;
  /** She wants it out of her second stomach, whatever is before her. */
  readonly own?: boolean;
  /** What is in there has a control of its own: `held` is only for what is before her. */
  readonly here?: boolean;
  /** She can't eat just now, whatever is there. */
  readonly idle: boolean;
}

/** So full counts as full, 0..1. */
const FULL = 0.995;

/** What a press would do now. */
interface Chance {
  readonly verb: 'eat' | 'drink';
  readonly from: string;
  /** Why it would come to nothing, in words, or ''. */
  readonly but: string;
  /** She has had enough herself: it goes into her reserve. */
  readonly store?: boolean;
}

/** She moves this far, cm, before what is round her is looked up anew, and at the least it is this often, s: plants are forgotten and come again. */
const MOVED = 12, AGAIN = 3;
/** Faster than this over the ground, cm/s, she sees none of it. */
const PASSING = 45;
/** This many plants a frame are looked over that weren't yet, and this many things are kept in mind before all is forgotten. */
const AT_ONCE = 4, KEPT = 800;
/** Seconds between two looks at what has been brought into the store. */
const HANDED_IN = 0.4;
/** A nest farther off than this, cm, has nothing to do with what was found round her. */
const APART = 500;
/** Dew is felt for from this high over the ground, cm. */
const ABOVE = 2.5;
/** Seconds her head is down for a mouthful, and how wide her jaws open, body lengths. */
const NOD = 0.38, GAPE = 0.06;
const DOWN: Vec3 = Object.freeze({ x: 0, y: -1, z: 0 });

export class Forage {
  /** All of it that is drawn. */
  readonly group = new THREE.Group();
  private readonly drops = new DropsView();
  private readonly ring = new AimRing(TINT.food);
  private plants: readonly Offer[] = [];
  /** All that was looked over, by name: what there is, or null. Never twice, or a drop would be set down on itself. */
  private readonly known = new Map<string, Offer | null>();
  private dew: readonly Offer[] = [];
  /** Some dew round her may still have to be set down. */
  private searching = false;
  private store: readonly Offer[] = [];
  /** What else lies in the store: its seeds, and whatever was brought in, by her or by anybody else. All of it is the one store. */
  private grain: readonly Offer[] = [];
  private brought: readonly Offer[] = [];
  private broughtAge = 0;
  private storeOf: readonly Lying[] | null = null;
  private storeAt: WorldPoint | null = null;
  private readonly here = { wx: NaN, wz: NaN };
  private age = 0;
  /** What the drops' solids were made of: a change of that makes them anew. */
  private made = '';
  private shown: Shown[] = [];
  private near: Offer | null = null;
  private since = Infinity;
  private readonly head = new THREE.Matrix4();
  private readonly mouth = v3();
  /** Which way it points. */
  private readonly ahead = v3();
  private readonly touch = v3();
  private readonly way = v3();
  /** What this press began with. While it lasts she keeps to that. */
  private pressed: string | null = null;
  /** She wasn't full when it began: then it ends when she is, and another one goes into her reserve. */
  private forHer = false;
  /** What she has been told already since she came: that she could go on, and that it is being put by. */
  private readonly told = new Set<string>();
  private wait = 0;
  private nod = 0;
  private readonly aim = new THREE.Vector3();
  private readonly jaws: { reach: THREE.Vector3; gape: number; yaw: number; roll: number } = { reach: this.aim, gape: 0, yaw: 0, roll: 0 };

  constructor(private readonly options: ForageOptions) {
    this.group.name = 'food and water';
    this.group.add(this.drops.mesh, this.ring.mesh);
  }

  /** What her jaws are busy with, or null. */
  get work(): JawWork | null {
    if (this.nod <= 0) return null;
    const { lx, lz } = toLocal(world(this.touch.x, this.touch.z));
    this.aim.set(lx, this.touch.y, lz);
    return this.jaws;
  }

  /** Of animals that were brought down: where there is something to eat of them (`harvest/`). Written by the world. */
  carcass: readonly Offer[] = [];

  /** What her mouth is at, or null. */
  get at(): Offer | null {
    return this.near;
  }

  /** Once a frame, when she has moved and is where she is drawn. Returns what there is to say, or ''. */
  update({ body, view, length, dt, held, own = false, here = false, idle }: ForageFrame): string {
    this.lookRound(body, dt);
    this.wait -= dt;
    this.nod -= dt;
    this.jaws.gape = GAPE * length;
    const has = view.mouth(this.head), { elements: e } = this.head, at = toWorld(local(e[12], e[14]));
    if (has) {
      set(this.mouth, at.wx, e[13], at.wz);
      set(this.ahead, e[8], e[9], e[10]);
    }
    this.pick(idle || !has || body.mode === 'air', Math.max(DROPS.least, DROPS.reach * length), dt);
    const chance = idle ? null : this.chance(here);
    cockpit.eat = chance?.verb ?? null;
    cockpit.eatDim = chance !== null && chance.but !== '';
    cockpit.eatOwn = chance !== null && chance.from === this.options.link.me;
    cockpit.eatStore = chance?.store === true;
    const reserve = idle ? null : this.reserve();
    cockpit.reserve = reserve?.verb ?? null;
    if (own) return this.press(!idle, reserve ?? this.nothing());
    return this.press(held && !idle, chance);
  }

  // ---- What there is --------------------------------------------------------------

  /** Everything that has been found round her so far, empty or not. */
  *offers(): Generator<Offer> {
    yield* this.dew;
    yield* this.plants;
    yield* this.store;
  }

  /** She has looked at that place, and there is nothing there. */
  isBare(name: string): boolean {
    return this.known.get(name) === null;
  }

  private lookRound(body: AntBody, dt: number): void {
    const { detail, home, link } = this.options, { at, height, speed } = body;
    this.age += dt;
    if (home.honey !== this.storeOf) this.stockUp(home.honey, home.water, home.grain, home.pool, home.site, at);
    this.seeBrought(dt);
    if (home.deep || height - detail.heightAt(at) > DROPS.high) {
      this.plants = this.dew = [];
      this.here.wx = NaN;
    } else if (speed < PASSING) {
      if (!(Math.hypot(at.wx - this.here.wx, at.wz - this.here.wz) < MOVED) || this.age > AGAIN) this.seePlants(at);
      else if (this.searching) this.setDown(at);
    }
    const now = link.worldMs();
    this.shown = [];
    for (const list of [this.dew, this.plants, this.store]) for (const offer of list) {
      if (offer.drop && link.stock.has(offer.name, now)) this.shown.push({ offer, scale: Math.max(DROPS.smallest, Math.cbrt(link.stock.left(offer.name, now) / FOODS[offer.food].holds)) });
    }
    this.harden();
  }

  /** What the plants round her offer, a few that are new to her at a time. */
  private seePlants(at: WorldPoint): void {
    const { detail, surface, habitatAt } = this.options, { known } = this;
    if (known.size > KEPT) this.forget();
    const round = detail.growing(at, DROPS.plants, FEEDING).map((plant) => ({ plant, name: sourceName(plant.source.family, plant.cell.cx, plant.cell.cz, plant.site) }));
    const fresh = round.filter(({ name }) => !known.has(name)), some = fresh.slice(0, AT_ONCE);
    for (const { name } of some) known.set(name, null);
    for (const offer of offersOf(some.map(({ plant }) => plant), surface, habitatAt)) known.set(offer.name, offer);
    this.plants = round.flatMap(({ name }) => known.get(name) ?? []);
    // With some still to come it is done again in the next frame.
    this.here.wx = fresh.length > some.length ? NaN : at.wx;
    this.here.wz = at.wz;
    this.age = 0;
    this.searching = true;
  }

  /** One more drop of dew, the nearest that hasn't been found yet: down onto whatever lies there. */
  private setDown(at: WorldPoint): void {
    const { detail, surface } = this.options, { known } = this, n = Math.ceil(DROPS.dew / DEW_APART), cx = Math.floor(at.wx / DEW_APART), cz = Math.floor(at.wz / DEW_APART), found: Offer[] = [];
    let best = '', least: number = DROPS.dew, drop: ReturnType<typeof dewAt> = null;
    for (let z = cz - n; z <= cz + n; z += 1) {
      for (let x = cx - n; x <= cx + n; x += 1) {
        const name = sourceName('dew', x, z), there = known.get(name), d = there === undefined ? dewAt(x, z) : null;
        if (there === undefined && d === null) known.set(name, null);
        const far = d === null ? Infinity : Math.hypot(d.at.wx - at.wx, d.at.wz - at.wz);
        if (far < least) {
          least = far;
          best = name;
          drop = d;
        }
        if (there !== undefined && there !== null && Math.hypot(there.at.x - at.wx, there.at.z - at.wz) < DROPS.dew) found.push(there);
      }
    }
    this.dew = found;
    this.searching = drop !== null;
    if (drop === null) return;
    const { wx, wz } = drop.at, ground = detail.heightAt(drop.at), round = drop.wide / 2, out = v3(0, 1, 0);
    // By the sea salt gets to it, and it is no drink.
    const on = ground < WET_SAND.top + WET_SAND.fade ? null : meet(surface, v3(wx, ground + ABOVE, wz), DOWN, ABOVE * 2, out);
    known.set(best, on === null ? null : { name: best, food: 'dew', at: v3(wx, on.y + round * DROPS.flat * 0.62, wz), out: v3(0, 1, 0), round, flat: false, falls: 0, drop: true, inside: false });
  }

  /** The ground may be another now, and with it everything on it. */
  private forget(): void {
    this.known.clear();
    this.plants = this.dew = [];
    this.here.wx = NaN;
    this.made = '';
    this.options.detail.setDrops(null);
  }

  /** The drops in the store of the nest that is dug. They are one source, however many there are. And in the tutorial anthill those of its spring. */
  private stockUp(honey: readonly Lying[], water: readonly Lying[], grain: readonly Lying[], pool: HomeNest['pool'], { name, at: middle }: NestSite, { wx, wz }: WorldPoint): void {
    const near = (p: { readonly wx: number; readonly wz: number } | null): boolean => p === null || Math.hypot(p.wx - wx, p.wz - wz) < APART;
    // On her way from one nest to the next the ground under her stays as it is, and the dew where it lies.
    if (near(this.storeAt) || near(middle)) this.forget();
    this.storeOf = honey;
    this.storeAt = middle;
    this.grain = grain.map((l) => ({ name, food: 'store', at: v3(l.at.wx, l.height + l.long * 0.2, l.at.wz), out: l.up, round: l.long * 0.4, flat: false, falls: 0, drop: false, inside: true }));
    this.store = [...honey, ...water].map((l) => {
      const round = l.long / 2, over = round * DROPS.flat * 0.7, wet = water.includes(l);
      return { name: wet ? SPRING : name, food: wet ? 'spring' : 'store', at: v3(l.at.wx + l.up.x * over, l.height + l.up.y * over, l.at.wz + l.up.z * over), out: l.up, round, flat: false, falls: 0, drop: true, inside: true };
    });
    // It lies level in its basin, a little higher in the middle than at its edge, and goes down as it is drunk.
    if (pool !== null) this.store = [...this.store, { name: poolOf(name), food: 'pool', at: v3(pool.at.x, pool.at.y - DROPS.pool.under, pool.at.z), out: v3(0, 1, 0), round: pool.round, flat: false, falls: 0, squat: DROPS.pool.squat, sinks: DROPS.pool.sinks, drop: true, inside: true }];
  }

  /** The pieces and seeds that were handed in and lie there. Until 2026-12-27 she could eat only at the drops, and stood hungry before what she had just brought. */
  private seeBrought(dt: number): void {
    const { home, detail, link } = this.options;
    if (!home.inside) {
      this.brought = [];
      this.broughtAge = 0;
      return;
    }
    if ((this.broughtAge -= dt) > 0) return;
    this.broughtAge = HANDED_IN;
    const { name } = home.site, all: Offer[] = [];
    for (const thing of link.things.values()) {
      const lies = thing.in === name ? detail.lying.lying.get(thing.name) : undefined;
      if (lies === undefined) continue;
      const { load: { size }, at } = lies;
      all.push({ name, food: 'store', at: v3(at.wx, at.height, at.wz), out: v3(0, 1, 0), round: size * 0.7, flat: false, falls: 0, drop: false, inside: true });
    }
    this.brought = all;
  }

  /** So small as she is, she bumps into a drop and can stand on top of it (`slips` in `ground/surface.ts`). Made anew when one comes, goes or has got smaller. */
  private harden(): void {
    let now = '';
    for (const { offer: { name, at }, scale } of this.shown) now += `${name}${at.x.toFixed(1)}${scale.toFixed(1)} `;
    if (now === this.made) return;
    this.made = now;
    const list = new SolidList();
    for (const { offer, scale } of this.shown) {
      const { at, out, round, squat = DROPS.flat } = offer;
      const r = round * scale, side = Math.abs(out.y) > 0.9 ? v3(1, 0, 0) : v3(0, 1, 0), k = side.x * out.x + side.y * out.y + side.z * out.z, x = side.x - out.x * k, y = side.y - out.y * k, z = side.z - out.z * k, l = Math.hypot(x, y, z);
      list.add({ shape: 'ellipsoid', kind: 'drop', x: at.x, y: levelOf(offer, scale), z: at.z, rx: r, ry: r * squat, rz: r, up: out, side: v3(x / l, y / l, z / l) });
    }
    this.options.detail.setDrops(list);
  }

  // ---- What she is at --------------------------------------------------------------

  private pick(idle: boolean, reach: number, dt: number): void {
    const { link, home } = this.options, { mouth } = this;
    let best: Offer | null = null, least = Infinity, bestHas = false;
    if (!idle) {
      for (const list of [home.deep ? this.store : this.plants, home.deep ? [] : this.shown.map((s) => s.offer), home.inside ? this.store : [], home.inside ? this.grain : [], this.brought, this.carcass]) for (const o of list) {
        const gap = gapTo(o, mouth);
        if (gap > reach) continue;
        // What she has before her comes before what is beside her or behind, and one with something in it before an empty one.
        const has = link.stock.has(o.name, link.worldMs()), { x, y, z } = touchOf(o, mouth, this.touch), way = set(this.way, x - mouth.x, y - mouth.y, z - mouth.z), far = Math.hypot(way.x, way.y, way.z), aside = far < 1e-3 ? 0 : 1 - dot(way, this.ahead) / far, score = Math.max(0, gap) + aside * reach * 0.5;
        if ((bestHas && !has) || (bestHas === has && score >= least)) continue;
        best = o;
        least = score;
        bestHas = has;
      }
    }
    this.since = best === null ? this.since + dt : 0;
    if (best !== null || idle || this.since > DROPS.linger) this.near = best;
    if (this.near !== null) touchOf(this.near, mouth, this.touch);
  }

  /** What there would be out of her second stomach, or null. */
  private reserve(): Chance | null {
    const { life, me } = this.options.link, kind = life.health <= 0 ? null : wants(life);
    return kind === null ? null : { verb: kind === 'water' ? 'drink' : 'eat', from: me, but: '' };
  }

  /** She asked for it all the same. */
  private nothing(): Chance {
    const { life, me } = this.options.link;
    return { verb: 'eat', from: me, but: inCrop(life) > 0 ? 'You don’t need anything from your reserve' : 'Your reserve is empty' };
  }

  /** What a press would do now, or null: there is nothing to be had. `here`: nothing of her own counts. */
  private chance(here: boolean): Chance | null {
    const { near, options: { link } } = this, { life } = link, own = here ? null : this.reserve();
    if (life.health <= 0) return null;
    if (near === null) return own;
    const { fills } = FOODS[near.food], verb = fills === 'water' ? 'drink' : 'eat', full = life[fills] >= FULL, room = !full || cropRoom(life) > 0.5;
    if (room && link.stock.has(near.name, link.worldMs())) return { verb, from: near.name, but: '', store: full };
    return own ?? { verb, from: near.name, but: room ? 'Nothing left here. It comes back in a while' : 'You’re full, and so is your reserve' };
  }

  /** `held`: the button is down. Returns what there is to say about it, or ''. */
  private press(held: boolean, chance: Chance | null): string {
    if (!held) {
      this.pressed = null;
      return '';
    }
    const first = this.pressed === null;
    if (first) {
      this.pressed = chance?.from ?? '';
      this.forHer = chance !== null && chance.store !== true;
    }
    if (chance === null || chance.from !== this.pressed || (this.wait > 0 && !first)) return '';
    if (chance.but !== '') return first ? chance.but : '';
    if (chance.store === true && this.forHer) return this.once(chance.verb, chance.verb === 'eat' ? 'You’re full. Eat again to save some for later' : 'You’re full. Drink again to save some for later');
    if (this.wait > 0) return '';
    this.wait = BITE_SECONDS;
    const along = chance.from === this.near?.name ? this.near.along : undefined;
    this.options.link.ask({ ask: chance.verb, from: chance.from, ...(along === undefined ? {} : { along }) });
    if (chance.from === this.near?.name) this.nod = NOD;
    return chance.store === true && first ? 'Saving it in your reserve' : '';
  }

  private once(what: string, words: string): string {
    if (this.told.has(what)) return '';
    this.told.add(what);
    return words;
  }

  // ---- The picture ------------------------------------------------------------------

  /** Before the picture is taken. `under`: nothing outside the nest is in it. */
  look(view: View, camera: THREE.Camera, length: number, under: boolean): void {
    const { home } = this.options;
    this.drops.draw(this.shown.filter((s) => (s.offer.inside ? home.inside : !under)), view);
    const { near, ring, touch } = this;
    // Not while the buttons are for something else.
    if (near === null || !cockpit.aims.food) return ring.look(null, 0, camera);
    // Round the whole of a drop. On something bigger, and on an animal, it only shows the spot.
    const whole = !near.flat && near.round < length && near.along === undefined;
    ring.look(whole ? near.at : touch, whole ? near.round * 1.18 + length * 0.05 : length * 0.22, camera);
  }

  dispose(): void {
    this.options.detail.setDrops(null);
    this.drops.dispose();
    this.ring.dispose();
    this.group.removeFromParent();
  }
}
