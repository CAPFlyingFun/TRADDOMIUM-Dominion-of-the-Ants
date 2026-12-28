/** Young ones and those who go with them, on the real island in simulated time: one host, a phone for each player, each walking her own ant and her own guardians. */
import { LoopbackTransport } from '../../src/engine/net/LoopbackTransport';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { newBody, poseOf, STILL, type AntBody } from '../../src/game/ants/body';
import { bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import { stepAnt } from '../../src/game/ants/motion';
import { allowedSpeed, MARCH } from '../../src/game/ants/paces';
import { clamber } from '../../src/game/colony/clamber';
import { Colony, type ColonyOptions } from '../../src/game/colony/Colony';
import type { Hunt } from '../../src/game/fight/contract';
import type { Load } from '../../src/game/ground/load';
import type { Harvest } from '../../src/game/harvest/contract';
import { pieceLoad } from '../../src/game/harvest/piece';
import { Guards } from '../../src/game/guard/Guards';
import type { RemoteAnt } from '../../src/game/net/link';
import { Host, type RoomSave } from '../../src/game/net/Host';
import { HostedLink } from '../../src/game/net/HostedLink';
import { toWire, type WirePose } from '../../src/game/net/pose';
import { readFrame } from '../../src/game/net/protocol';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { normalize, v3 } from '../../src/game/vec';
import { testIsland } from './groundIsland';
import { gapOf, heightAt, holds, laid, lying, nest, offHome, path, site, surface } from './colonyRig';

export { gapOf, heightAt, holds, laid, nest, offHome, site, surface, v3 };
const island = testIsland();
/** No ants at home and no tutorial, unless a test is about them. */
export const QUIET: WorldSettings = { ...DEFAULT_SETTINGS, colonyWorkers: 0, colonyMajors: 0, requireTutorial: 0, guardGathers: 0 };
export const DT = 0.05;

export interface PlayerOptions {
  readonly kind?: AntKindId;
  readonly at?: WorldPoint;
  readonly height?: number;
  readonly settings?: WorldSettings;
}

export class Player {
  readonly link: HostedLink;
  readonly colony: Colony;
  readonly guards: Guards;
  readonly her: AntBody;
  hunt: Hunt | null = null;
  /** They are to go for this one, though nobody has bitten it. */
  sets: ((name: string) => void) | null = null;
  harvest: Harvest | null = null;
  /** Which way she goes, over the ground, at what pace, or null: she stands. */
  goes: { readonly x: number; readonly z: number } | null = null;
  pace = MARCH;
  /** She is led over what lies in her way, and doesn't get caught on it. */
  over = false;
  /** She goes straight down what she is on. */
  down = false;
  /** She bites. */
  bites = false;
  /** ms her phone took for all of hers so far, the bytes it sent and was sent, and the frames that was in. */
  spent = 0;
  sent = 0;
  got = 0;
  frames = 0;
  private wire: LoopbackTransport | null = null;

  constructor(readonly world: Some, readonly id: string, { kind = 'worker', at = offHome(70, 40), height, settings = QUIET }: PlayerOptions) {
    this.link = new HostedLink({
      identity: { playerId: id, name: id, kind }, settings, solo: world.alone, now: () => world.t, random: () => 0.5, dial: () => {
        const [phone, far] = LoopbackTransport.pair();
        void far.connect();
        const size = (m: unknown): number => (m instanceof Uint8Array ? m.byteLength : JSON.stringify(m).length);
        const end = world.host.connect({ send: (m) => {
          this.got += size(m);
          if (far.state === 'open') far.send(m instanceof Uint8Array ? m.slice() : readFrame(JSON.stringify(m)));
        }, close: () => far.disconnect() }, world.t);
        far.onMessage((raw) => {
          this.sent += size(raw);
          world.host.receive(end, raw instanceof Uint8Array ? raw.slice() : readFrame(JSON.stringify(raw)), world.t);
        });
        far.onClose(() => world.host.disconnect(end, world.t));
        this.wire = phone;
        return phone;
      },
    });
    this.her = newBody(kind, at, height ?? heightAt(at));
    this.link.onWake((to) => {
      const under = nest.under(to.wx, to.wz) && Math.hypot(to.wx - site.at.wx, to.wz - site.at.wz) < 30;
      Object.assign(this.her, { at: to, height: (under ? nest.floorUnder(to.wx, nest.base + nest.plan.rooms.find((r) => r.name === 'nursery')!.at.y, to.wz, heightAt(to)) : null) ?? heightAt(to), mode: 'surface', speed: 0 });
    });
    this.colony = new Colony({
      link: this.link, detail: { heightAt, lying, growing: () => [] }, home: { site, nest, holds } as unknown as ColonyOptions['home'], forage: { offers: () => [][Symbol.iterator]() as never, isBare: () => false },
      loads: { loadOf: (id) => this.loadOf(id), dropSpot: () => undefined }, surface, habitatAt: island.habitatAt, path: () => path, hunt: () => this.hunt, harvest: () => this.harvest,
      gauge: (k) => {
        const length = bodyLength(k, DEFAULT_SETTINGS);
        return { length, height: length * 0.2, neck: length * 0.3, jaw: length * 0.13 };
      }, besides: () => this.guards.walkers, sets: (name) => this.sets?.(name), clock: () => 0,
    });
    this.guards = new Guards({ link: this.link, colony: this.colony, hunt: () => this.hunt, sets: (name) => this.sets?.(name) });
  }

  private loadOf(id: string): Load | null {
    for (const t of this.link.things.values()) if (t.by?.some((h) => h.id === id) === true) return t.piece === undefined ? lying.load(t.name) : pieceLoad(t.name, t.piece);
    return null;
  }

  /** The eye is behind her and above, as the game has it to begin with. */
  get eye(): { readonly at: WorldPoint; readonly height: number } {
    const { her } = this, l = bodyLength(her, this.link.settings.now) * 4;
    return { at: world(her.at.wx - her.forward.x * l * 0.92, her.at.wz - her.forward.z * l * 0.92), height: her.height + l * 0.45 };
  }

  frame(): void {
    const { her, link, goes } = this, settings = link.settings.now;
    her.growth = link.life.growth;
    if (this.down) stepAnt(her, { ...STILL, moveY: 1, look: v3(0, -1, 0), right: v3(her.up.z, 0, -her.up.x), pace: this.pace }, surface, settings, DT);
    else if (goes === null) stepAnt(her, STILL, surface, settings, DT);
    else {
      const l = Math.hypot(goes.x, goes.z), look = v3(goes.x / l, 0, goes.z / l);
      if (this.over) {
        const at = v3(her.at.wx, her.height, her.at.wz), speed = allowedSpeed(her, this.pace, false, settings);
        clamber(surface, look, speed * DT, bodyLength(her, settings), DT, at, her.up, her.forward);
        Object.assign(her, { at: world(at.x, at.z), height: at.y, speed, mode: 'surface' });
        normalize(her.up);
        normalize(her.forward);
      } else stepAnt(her, { ...STILL, moveY: 1, look, right: v3(-look.z, 0, look.x), pace: this.pace }, surface, settings, DT);
    }
    link.update(poseOf(her), her.growth);
    if (link.me === '') return;
    const began = performance.now();
    this.colony.update({ her, length: bodyLength(her, settings), dt: DT, eye: this.eye, outside: true, shown: [], trouble: null });
    this.guards.update({ her, dt: DT, eye: this.eye, fights: this.bites, gone: link.life.health <= 0, young: her.growth < 0.75, gathers: settings.guardGathers === 1 });
    this.spent += performance.now() - began;
    this.frames += 1;
  }

  /** Toward there, over the ground. */
  toward({ wx, wz }: WorldPoint): void {
    this.goes = { x: wx - this.her.at.wx, z: wz - this.her.at.wz };
  }

  cutOff(): void {
    this.wire?.disconnect();
  }

  /** How far each of hers is from her, cm. */
  get far(): number[] {
    return this.guards.doings.map(({ body: b }) => Math.hypot(b.at.wx - this.her.at.wx, b.height - this.her.height, b.at.wz - this.her.at.wz));
  }
}

export class Some {
  t = 1000;
  host: Host;
  readonly players: Player[] = [];
  /** ms the host took. */
  spent = 0;

  /** `growth`: how grown whoever comes new is. */
  constructor(readonly alone: boolean, growth = 0.3, saved?: unknown) {
    this.host = new Host(this.t, { alone, bornAs: growth, saved });
  }

  async join(id: string, options: PlayerOptions = {}): Promise<Player> {
    const p = new Player(this, id, options);
    this.players.push(p);
    await this.run(0.1);
    // Where a test wants her, and not where lives begin.
    const { at = offHome(70, 40), height } = options;
    Object.assign(p.her, { at, height: height ?? heightAt(at), mode: 'surface', speed: 0 });
    if (this.alone) return p;
    // In a room nobody may leap. The host is told that she always stood there.
    const m = (this.host as unknown as { readonly members: Map<string, { readonly pose: WirePose; freeHeight: boolean }> }).members.get(id)!;
    toWire(poseOf(p.her), p.her.growth, m.pose);
    m.freeHeight = true;
    return p;
  }

  leave(p: Player): void {
    p.link.close();
    this.players.splice(this.players.indexOf(p), 1);
  }

  async run(seconds: number, each: () => void = () => undefined): Promise<void> {
    for (let i = 0; i < Math.round(seconds / DT); i += 1) {
      this.t += DT * 1000;
      const began = performance.now();
      this.host.step(this.t);
      this.spent += performance.now() - began;
      for (const p of this.players) p.frame();
      for (let k = 0; k < 4; k += 1) await Promise.resolve();
      each();
    }
  }

  /** As it would be written down, and read again. */
  get saved(): RoomSave {
    return JSON.parse(JSON.stringify(this.host.save(this.t))) as RoomSave;
  }
}

export const apart = (a: Pick<AntBody, 'at' | 'height'> | RemoteAnt['pose'], b: Pick<AntBody, 'at' | 'height'> | RemoteAnt['pose']): number => Math.hypot(a.at.wx - b.at.wx, a.height - b.height, a.at.wz - b.at.wz);
