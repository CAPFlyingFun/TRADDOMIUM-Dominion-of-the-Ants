/** Carrying with nestmates and guardians, on the real island in simulated time: one host, a phone for each player with its own ground, its own `Loads` and all of hers that it walks. Only the pictures are left out: where a mouth is is worked out from her measures. */
import * as THREE from 'three';
import { LoopbackTransport } from '../../src/engine/net/LoopbackTransport';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import type { AntView } from '../../src/game/ants/AntView';
import { newBody, poseOf, STILL, type AntBody, type AntPose } from '../../src/game/ants/body';
import { bodyLength, type AntKindId, type Living } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { MARCH } from '../../src/game/ants/paces';
import { square } from '../../src/game/ants/turn';
import { Loads } from '../../src/game/carry/Loads';
import type { Gauge } from '../../src/game/carry/team';
import { mostFor } from '../../src/game/carry/weight';
import { Colony, type ColonyOptions } from '../../src/game/colony/Colony';
import { cockpit } from '../../src/game/controls/cockpit';
import type { Hunt } from '../../src/game/fight/contract';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { loadOf, type Load, type Place } from '../../src/game/ground/load';
import { GroundLook } from '../../src/game/ground/look';
import { CombinedSurface, newHit } from '../../src/game/ground/surface';
import { nameOf, spanOf } from '../../src/game/ground/thingName';
import { BITS, CRUMBS } from '../../src/game/ground/things';
import { Guards } from '../../src/game/guard/Guards';
import { siteOf } from '../../src/game/nest/catalog';
import { Nest } from '../../src/game/nest/Nest';
import { planOf } from '../../src/game/nest/site';
import { NestWays } from '../../src/game/nest/ways';
import { Host, type RoomSave } from '../../src/game/net/Host';
import { HostedLink } from '../../src/game/net/HostedLink';
import type { RemoteAnt } from '../../src/game/net/link';
import { toWire, type WirePose } from '../../src/game/net/pose';
import { readFrame } from '../../src/game/net/protocol';
import type { Command } from '../../src/game/orders/contract';
import { wordsOf } from '../../src/game/orders/rules';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { copy, cross, v3, type Vec3 } from '../../src/game/vec';
import { testIsland } from './groundIsland';

const island = testIsland();
export const site = siteOf('n:0')!;
export const offHome = (dx: number, dz: number): WorldPoint => world(site.at.wx + dx, site.at.wz + dz);
/** No tutorial, no guardians that go gathering, and as many ants at home as a test wants. */
export const HELPED: WorldSettings = { ...DEFAULT_SETTINGS, requireTutorial: 0, guardGathers: 0, colonyWorkers: 6, colonyMajors: 0, guardWorkers: 0, guardMajors: 0 };
export const DT = 1 / 30;

/** About as the models have it, for how long she is. */
export function gaugeOf(ant: AntKindId | Living): Gauge {
  const length = bodyLength(ant, DEFAULT_SETTINGS);
  return { length, height: length * 0.21, neck: length * 0.25, jaw: length * 0.22 };
}

export interface PhoneOptions {
  readonly kind?: AntKindId;
  readonly at?: WorldPoint;
  readonly settings?: WorldSettings;
}

/** One who is to be drawn, for `Loads`. */
class Look {
  pose: AntPose | null = null;
  constructor(private readonly ant: () => Living) {}
  get kind(): AntKindId { return this.ant().kind; }
  get growth(): number { return this.ant().growth; }
  gauge = (): Gauge => gaugeOf(this.ant());
  mouth = (out: THREE.Matrix4): boolean => {
    if (this.pose === null) return false;
    const { up, forward, at, height } = this.pose, g = this.gauge(), x = cross(v3(), up, forward), l = toLocal(at), ahead = g.neck + g.jaw;
    out.makeBasis(new THREE.Vector3(x.x, x.y, x.z), new THREE.Vector3(up.x, up.y, up.z), new THREE.Vector3(forward.x, forward.y, forward.z));
    out.setPosition(l.lx + forward.x * ahead + up.x * g.height, height + forward.y * ahead + up.y * g.height, l.lz + forward.z * ahead + up.z * g.height);
    return true;
  };
}

export class Phone {
  readonly detail = new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() });
  readonly nest: Nest;
  readonly surface = new CombinedSurface(this.detail, this.detail);
  readonly link: HostedLink;
  readonly loads: Loads;
  readonly colony: Colony;
  readonly guards: Guards;
  readonly her: AntBody;
  hunt: Hunt | null = null;
  /** Which way she goes, over the ground, or null: she stands. */
  goes: { readonly x: number; readonly z: number } | null = null;
  /** What her screen said, and what came of what she told others. */
  readonly words: string[] = [];
  readonly heard: string[] = [];
  private readonly looks = new Map<string, Look>();
  private readonly own: Look;

  constructor(readonly world: Room, readonly id: string, { kind = 'soldier', at = offHome(60, 20), settings = HELPED }: PhoneOptions) {
    this.nest = new Nest(site.at, settings.nestDesign, site.seed, site.faces, planOf(site, settings.nestDesign));
    this.detail.setNest(this.nest);
    this.link = new HostedLink({
      identity: { playerId: id, name: id, kind }, settings, solo: world.alone, now: () => world.t, random: () => 0.5, dial: () => {
        const [phone, far] = LoopbackTransport.pair();
        void far.connect();
        // Everything goes over it as text and bytes, as it would for real.
        const copyOf = (m: unknown): never => (m instanceof Uint8Array ? m.slice() : readFrame(JSON.stringify(m))) as never;
        const end = world.host.connect({ send: (m) => far.state === 'open' && far.send(copyOf(m)), close: () => far.disconnect() }, world.t);
        far.onMessage((raw) => world.host.receive(end, copyOf(raw), world.t));
        far.onClose(() => world.host.disconnect(end, world.t));
        return phone;
      },
    });
    const { detail, nest, surface, link } = this;
    this.link.onObeyed((o) => this.heard.push(wordsOf(o)));
    this.her = newBody(kind, at, detail.heightAt(at));
    this.own = new Look(() => this.her);
    this.loads = new Loads(detail, link, { body: this.her, view: this.own as unknown as AntView }, (who) => (who === link.me ? this.own : this.looks.get(who) ?? null) as unknown as AntView | null, gaugeOf);
    this.loads.canAsk = true;
    const holds = (p: WorldPoint, height: number): boolean => nest.under(p.wx, p.wz) && nest.holds(p.wx, height, p.wz, detail.heightAt(p)), heightAt = (p: WorldPoint): number => detail.heightAt(p);
    const path = { surface, things: new CombinedSurface({ heightAt: () => -1e9 }, detail), nest, ways: new NestWays(nest.plan, nest.hollow), heightAt };
    this.colony = new Colony({
      link, detail, home: { site, nest, holds } as unknown as ColonyOptions['home'], forage: { offers: () => [][Symbol.iterator]() as never, isBare: () => false },
      loads: this.loads, surface, habitatAt: island.habitatAt, path: () => path, gauge: gaugeOf, hunt: () => this.hunt, harvest: () => null, besides: () => this.guards.walkers, clock: () => 0,
    });
    this.guards = new Guards({ link, colony: this.colony, hunt: () => this.hunt, threats: () => [] });
  }

  /** Everybody else on this phone. */
  get others(): RemoteAnt[] {
    const { link, colony, guards } = this;
    return [...link.others(), ...link.matesAbout(), ...colony.ants(), ...link.guardsAbout(), ...guards.ants()];
  }

  /** Stands her on whatever is under a height, looking some way round. She was carried there by a test, and the host is to think nothing of it. */
  stand(at: WorldPoint, turn = 0, from = this.detail.heightAt(at) + 1.5): void {
    const { her, surface } = this;
    her.at = at;
    her.height = surface.groundAt(at, from);
    copy(her.up, surface.nearest(at, her.height, newHit()).normal);
    square(Object.assign(her.forward, { x: Math.sin(turn), y: 0, z: Math.cos(turn) }), her.up, v3(0, 0, 1));
    her.mode = 'surface';
    const m = (this.world.host as unknown as { members: Map<string, { pose: WirePose; footing: WirePose }> }).members.get(this.id)!;
    for (const pose of [m.pose, m.footing]) toWire(poseOf(her), her.growth, pose);
  }

  /** With her jaws at a thing, from that side; `near`: so much of how far it goes out from its middle. */
  before({ home, size }: Load, turn = 0, at: Place = home, near = 1): void {
    const g = gaugeOf(this.her), back = g.neck + g.jaw + size * near;
    this.stand(world(at.wx - Math.sin(turn) * back, at.wz - Math.cos(turn) * back), turn, at.height + 1);
  }

  /** She takes hold of this thing, with the crosshair on it, from whatever side she can. */
  async grab(load: Load): Promise<void> {
    const { sees } = cockpit, { loads } = this, isAt = (): boolean => (loads as unknown as { found: { load: Load } | null }).found?.load.name === load.name;
    for (let i = 0; i < 48 && loads.loadOf(this.link.me) === null; i += 1) {
      const at = this.placeOf(load.name) ?? load.home;
      sees.on = sees.near = { sort: 'thing', name: load.name, title: '', at: v3(at.wx, at.height, at.wz), round: load.size, foe: '', food: '' };
      this.before(load, (Math.floor(i / 4) * Math.PI) / 6, at, [0.8, 0.6, 0.4, 0.2][i % 4]);
      await this.world.run(0.15);
      if (isAt() && loads.press(this.link.settings.now) === '') await this.world.run(0.4);
    }
    sees.on = sees.near = null;
  }

  async tells(command: Partial<Command>): Promise<string> {
    this.heard.length = 0;
    this.link.order({ who: 'all', far: 'normal', ...command });
    await this.world.run(0.2);
    return this.heard.at(-1) ?? '';
  }
  /** The order to carry something. */
  carry(load: Load, more: Partial<Command> = {}): Promise<string> {
    const { wx, height, wz } = this.placeOf(load.name) ?? load.home;
    return this.tells({ order: 'carry', aim: { sort: 'thing', name: load.name, title: 'Leaf scrap', at: v3(wx, height, wz) }, mg: load.mg, ...more });
  }

  /** Where a thing is on this phone. */
  placeOf(name: string): Place | null {
    return (this.loads as unknown as { whereIs(name: string): Place | null }).whereIs(name) ?? this.detail.lying.load(name)?.home ?? null;
  }
  /** Who has hold of it, by the host's word. */
  by(name: string): readonly string[] {
    return this.link.things.get(name)?.by?.map(({ id }) => id) ?? [];
  }

  frame(): void {
    const { link, loads, her, detail, surface } = this, settings = link.settings.now;
    her.growth = link.life.growth;
    her.speciesId = link.life.speciesId;
    if (!loads.taken) {
      const { goes } = this, l = goes === null ? 1 : Math.hypot(goes.x, goes.z), look = goes === null ? v3(0, 0, 1) : v3(goes.x / l, 0, goes.z / l);
      stepAnt(her, goes === null ? STILL : { ...STILL, moveY: 1, look, right: v3(-look.z, 0, look.x), pace: MARCH, turn: loads.turn, slowed: loads.speed(settings) }, surface, settings, DT);
    }
    if (link.me !== '') {
      this.colony.update({ her, length: bodyLength(her, settings), dt: DT, eye: { at: her.at, height: her.height + 3 }, outside: true, shown: [], trouble: null });
      this.guards.update({ her, dt: DT, eye: { at: her.at, height: her.height + 3 }, fights: false, gone: link.life.health <= 0, young: her.growth < 0.75, gathers: false });
    }
    const { others } = this;
    loads.helpers = [...others].filter(({ id }) => id.startsWith('c:') || id.startsWith('g:')).map((o) => mostFor(o.kind, settings));
    loads.step(DT, settings, others, surface);
    link.update(poseOf(her), her.growth);
    detail.update(her.at, her.height, DT, bodyLength(her, settings));
    this.own.pose = poseOf(her);
    for (const ant of others) {
      let look = this.looks.get(ant.id);
      if (look === undefined) this.looks.set(ant.id, (look = new Look(() => this.others.find(({ id }) => id === ant.id) ?? ant)));
      look.pose = loads.poseOf(ant);
    }
    loads.update(DT, settings, true);
    const said = loads.news();
    if (said !== '') this.words.push(said);
  }

  /** Things that lie outside round the nest, the nearest to a point first. */
  things(wants: (load: Load) => boolean, { wx, wz }: WorldPoint = offHome(55, 15), far = 40): Load[] {
    const { detail: { lying } } = this, out: { far: number; load: Load }[] = [];
    for (const size of [CRUMBS, BITS]) {
      const span = spanOf(size);
      for (let iz = Math.floor((wz - far) / span); iz <= Math.floor((wz + far) / span); iz += 1) for (let ix = Math.floor((wx - far) / span); ix <= Math.floor((wx + far) / span); ix += 1) {
        const sq = lying.square(size, ix, iz);
        for (let i = 0; i < sq.count; i += 1) {
          const load = loadOf(sq, i, nameOf(size, ix, iz, i));
          if (load !== null && wants(load)) out.push({ far: Math.hypot(load.home.wx - wx, load.home.wz - wz), load });
        }
      }
    }
    return out.sort((a, b) => a.far - b.far).filter((o) => o.far <= far).map((o) => o.load);
  }
}

export class Room {
  t = 1000;
  host: Host;
  readonly phones: Phone[] = [];

  /** `growth`: how grown whoever comes new is. */
  constructor(readonly alone: boolean, growth = 0, saved?: unknown) {
    setOrigin(site.at);
    this.host = new Host(this.t, { alone, bornAs: growth, saved });
  }

  async join(id: string, options: PhoneOptions = {}): Promise<Phone> {
    const p = new Phone(this, id, options);
    this.phones.push(p);
    await this.run(0.3);
    p.stand(options.at ?? offHome(60, 20));
    await this.run(0.3);
    return p;
  }

  async run(seconds: number, each: () => void = () => undefined): Promise<void> {
    for (let i = 0; i < Math.max(1, Math.round(seconds / DT)); i += 1) {
      this.t += DT * 1000;
      for (const p of this.phones) p.frame();
      this.host.step(this.t);
      for (let k = 0; k < 4; k += 1) await Promise.resolve();
      each();
    }
  }

  /** Until that is so, but no longer than so many seconds. Returns how long it took, or Infinity. */
  async until(is: () => boolean, most: number, each: () => void = () => undefined): Promise<number> {
    for (let s = 0; s < most; s += 0.1) {
      if (is()) return s;
      await this.run(0.1, each);
    }
    return is() ? most : Infinity;
  }

  get saved(): RoomSave {
    return JSON.parse(JSON.stringify(this.host.save(this.t))) as RoomSave;
  }
}

/** How far the lowest of a thing is over what it lies on, cm: below 0 it is in it. */
export function gapOf(phone: Phone, load: Load, at: Place): number {
  const hit = newHit(), side = cross(v3(), at.up, at.forward), p = load.points;
  let least = Infinity;
  for (let i = 0; i < p.length; i += 3) {
    const [x, y, z] = [p[i], p[i + 1], p[i + 2]], q: Vec3 = v3(side.x * x + at.up.x * y + at.forward.x * z, side.y * x + at.up.y * y + at.forward.y * z, side.z * x + at.up.z * y + at.forward.z * z);
    least = Math.min(least, phone.surface.nearest(world(at.wx + q.x, at.wz + q.z), at.height + q.y, hit).distance);
  }
  return least;
}
