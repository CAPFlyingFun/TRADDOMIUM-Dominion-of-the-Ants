/** A colony on the real island, walked by a phone in a world of its own, in simulated time: the host, the link, the nest and the ground are the game's. */
import { LoopbackTransport } from '../../src/engine/net/LoopbackTransport';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { newBody, type AntBody } from '../../src/game/ants/body';
import { bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import type { Gauge } from '../../src/game/carry/team';
import { Colony, type ColonyFrame, type ColonyOptions, type Tunnel } from '../../src/game/colony/Colony';
import type { Hunt } from '../../src/game/fight/contract';
import { GroundShape } from '../../src/game/ground/shape';
import type { Load } from '../../src/game/ground/load';
import { CombinedSurface, newHit, type Solid, type SolidSource } from '../../src/game/ground/surface';
import { ThingStore } from '../../src/game/ground/thingStore';
import { ThingMaker } from '../../src/game/ground/things';
import type { Harvest } from '../../src/game/harvest/contract';
import { pieceLoad } from '../../src/game/harvest/piece';
import { cleared, moundAt, planOf } from '../../src/game/nest/site';
import { siteOf } from '../../src/game/nest/catalog';
import { Nest } from '../../src/game/nest/Nest';
import { NestWays } from '../../src/game/nest/ways';
import { Host } from '../../src/game/net/Host';
import { HostedLink } from '../../src/game/net/HostedLink';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3 } from '../../src/game/vec';
import { testIsland } from './groundIsland';
import { OUTSIDE } from './netRig';

const NEST = 'n:0';
export const site = siteOf(NEST)!;
const island = testIsland(), shape = new GroundShape(island.habitatAt), plan = planOf(site, DEFAULT_SETTINGS.nestDesign);
export const nest = new Nest(site.at, 1, site.seed, site.faces, plan);
nest.base = island.baseHeight(site.at);
const heightOf = (wx: number, wz: number): number => island.baseHeight(world(wx, wz)) + shape.rise(wx, wz) + moundAt(wx, wz);
export const heightAt = (at: WorldPoint): number => heightOf(at.wx, at.wz);
export const lying = new ThingStore(new ThingMaker(shape, heightOf), (_size, wx, wz) => cleared(wx, wz));
/** Leaves, sticks and stones that a test has laid about, over and above what lies there. */
export const laid: Solid[] = [];
const stones: SolidSource = { solidsNear: ({ wx, wz }, y, r) => {
  const out: Parameters<ThingStore['gather']>[6] = [...laid];
  lying.gather(wx - r, y - r, wz - r, wx + r, y + r, wz + r, out);
  return out;
} };
export const surface = new CombinedSurface({ heightAt, nest }, stones);
const ways = new NestWays(plan, nest.hollow);
export const holds = (at: WorldPoint, height: number): boolean => nest.under(at.wx, at.wz) && nest.holds(at.wx, height, at.wz, heightAt(at));
export const path = { surface, things: new CombinedSurface({ heightAt: () => -1e9 }, stones), nest, ways, heightAt };
export const offHome = (dx: number, dz: number): WorldPoint => world(site.at.wx + dx, site.at.wz + dz);
const hit = newHit();
/** How far somebody's feet are from what they stand on, cm. */
export const gapOf = ({ at, height }: Pick<AntBody, 'at' | 'height'>): number => Math.abs(surface.nearest(at, height, hit).distance);

export class Life {
  t = 1000;
  readonly host: Host;
  readonly link: HostedLink;
  readonly colony: Colony;
  readonly her: AntBody;
  /** What the picture is taken from, and what is asked of the colony. */
  frame: Partial<ColonyFrame> = {};
  hunt: Hunt | null = null;
  harvest: Harvest | null = null;
  tunnel: Tunnel | null = null;
  /** Pieces of meat in somebody's jaws, which the host here knows nothing of. */
  readonly pieces = new Map<string, Load>();

  constructor(saved?: unknown, kind: AntKindId = 'worker', at = offHome(70, 40)) {
    this.host = new Host(this.t, { alone: true, saved });
    this.link = new HostedLink({
      identity: { playerId: 'her-phone', name: 'Her', kind }, settings: OUTSIDE, solo: true, now: () => this.t, random: () => 0.5, dial: () => {
        const [phone, far] = LoopbackTransport.pair();
        void far.connect();
        const end = this.host.connect({ send: (m) => far.state === 'open' && far.send(m), close: () => far.disconnect() }, this.t);
        far.onMessage((raw) => this.host.receive(end, raw, this.t));
        return phone;
      },
    });
    this.her = newBody(kind, at, heightAt(at));
    this.her.growth = 0;
    const gauge = (k: AntKindId): Gauge => {
      const length = bodyLength(k, DEFAULT_SETTINGS);
      return { length, height: length * 0.2, neck: length * 0.3, jaw: length * 0.13 };
    };
    this.colony = new Colony({
      link: this.link, detail: { heightAt, lying, growing: () => [] }, home: { site, nest, holds } as unknown as ColonyOptions['home'], forage: { offers: () => [][Symbol.iterator]() as never, isBare: () => false },
      loads: { loadOf: (id) => this.pieces.get(id) ?? this.loadOf(id), dropSpot: () => undefined }, surface, habitatAt: island.habitatAt, path: () => path, gauge, hunt: () => this.hunt, harvest: () => this.harvest, tunnel: () => this.tunnel,
      // Finding ways may take as long as it likes here, or the test would go by how fast the machine is.
      clock: () => 0,
    });
  }

  private loadOf(id: string): Load | null {
    for (const t of this.link.things.values()) if (t.by?.some((h) => h.id === id) === true) return t.piece === undefined ? lying.load(t.name) : pieceLoad(t.name, t.piece);
    return null;
  }

  /** So many seconds, twenty frames in each. */
  async run(seconds: number, each: () => void = () => undefined): Promise<void> {
    for (let i = 0; i < seconds * 20; i += 1) {
      this.t += 50;
      this.host.step(this.t);
      this.link.update({ at: this.her.at, height: this.her.height, up: this.her.up, forward: this.her.forward, mode: 'surface', speed: 0 }, 0);
      const { her } = this;
      if (this.link.status.state === 'solo' && this.link.me !== '') this.colony.update({ her, length: bodyLength(her, DEFAULT_SETTINGS), dt: 0.05, eye: { at: her.at, height: her.height + 1.5 }, outside: true, shown: [], trouble: null, ...this.frame });
      for (let k = 0; k < 4; k += 1) await Promise.resolve();
      each();
    }
  }

  async begin(): Promise<this> {
    await this.run(1);
    return this;
  }
}

export const from = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export { v3 };
