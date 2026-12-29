/** Young ones and those who go with them, on the real island in simulated time: one host, a phone for each player, each walking her own ant and her own guardians. */
import { LoopbackTransport } from '../../src/engine/net/LoopbackTransport';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { newBody, poseOf, STILL, type AntBody } from '../../src/game/ants/body';
import { bodyLength, type AntKindId } from '../../src/game/ants/kinds';
import type { SpeciesId } from '../../src/game/ants/species';
import { stepAnt } from '../../src/game/ants/motion';
import { allowedSpeed, MARCH, RUSH } from '../../src/game/ants/paces';
import { reachOf } from '../../src/game/abilities/table';
import { clamber } from '../../src/game/colony/clamber';
import { Colony, type ColonyOptions } from '../../src/game/colony/Colony';
import type { Hunt } from '../../src/game/fight/contract';
import { barsOf, heldOff, type Bar } from '../../src/game/fight/inTheWay';
import { jawsOf } from '../../src/game/fight/prey';
import type { Threat } from '../../src/game/fight/threat';
import type { Load } from '../../src/game/ground/load';
import type { Harvest } from '../../src/game/harvest/contract';
import { shareAt } from '../../src/game/life/growth';
import { pieceLoad } from '../../src/game/harvest/piece';
import { Guards } from '../../src/game/guard/Guards';
import type { RemoteAnt } from '../../src/game/net/link';
import { Host, type RoomSave } from '../../src/game/net/Host';
import { HostedLink } from '../../src/game/net/HostedLink';
import { toWire, type WirePose } from '../../src/game/net/pose';
import { readFrame } from '../../src/game/net/protocol';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { normalize, set, v3 } from '../../src/game/vec';
import { testIsland } from './groundIsland';
import { gapOf, heightAt, holds, laid, lying, nest, offHome, path, site, surface } from './colonyRig';

export { gapOf, heightAt, holds, laid, nest, offHome, site, surface, v3 };
const island = testIsland();
/** No ants at home and no tutorial, unless a test is about them. */
export const QUIET: WorldSettings = { ...DEFAULT_SETTINGS, colonyWorkers: 0, colonyMajors: 0, requireTutorial: 0, guardGathers: 0 };
export const DT = 0.05;
/** On the floor of a room of the nest, a little off its middle. */
export const floor = (name: string): { at: WorldPoint; height: number } => {
  const r = nest.plan.rooms.find((o) => o.name === name)!, at = offHome(r.at.x + 1.2, r.at.z);
  return { at, height: nest.floorUnder(at.wx, nest.base + r.at.y, at.wz, heightAt(at))! };
};

export interface PlayerOptions {
  readonly kind?: AntKindId;
  readonly speciesId?: SpeciesId;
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
  /** Animals that are after somebody, which there are none of yet. */
  threats: readonly Threat[] = [];
  /** Whom she can't walk through, as `World` has it: whoever wards her off, and whom they do it for. */
  bars = (): readonly Bar[] => barsOf(this.link.guards.wards(this.link.worldMs(), this.link), this.link.settings.now);
  /** ms her phone took for all of hers so far, the bytes it sent and was sent, and the frames that was in. */
  spent = 0;
  sent = 0;
  got = 0;
  frames = 0;
  private wire: LoopbackTransport | null = null;

  constructor(readonly world: Some, readonly id: string, { kind = 'worker', speciesId, at = offHome(70, 40), height, settings = QUIET }: PlayerOptions) {
    this.link = new HostedLink({
      identity: { playerId: id, name: id, kind, ...(speciesId === undefined ? {} : { speciesId }) }, settings, solo: world.alone, now: () => world.t, random: () => 0.5, dial: () => {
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
    this.guards = new Guards({ link: this.link, colony: this.colony, hunt: () => this.hunt, sets: (name) => this.sets?.(name), threats: () => this.threats });
  }

  private loadOf(id: string): Load | null {
    for (const t of this.link.things.values()) if (t.by?.some((h) => h.id === id) === true) return t.piece === undefined ? lying.load(t.name) : pieceLoad(t.name, t.piece);
    return null;
  }

  /** The eye is behind her and above, as the game has it to begin with, and a young one's a little farther off. */
  get eye(): { readonly at: WorldPoint; readonly height: number } {
    const { her } = this, l = bodyLength(her, this.link.settings.now) * 4 * shareAt(her.growth, 'away');
    return { at: world(her.at.wx - her.forward.x * l * 0.92, her.at.wz - her.forward.z * l * 0.92), height: her.height + l * 0.45 };
  }

  frame(dt = DT): void {
    const { her, link, goes } = this, settings = link.settings.now, from = { at: her.at, height: her.height };
    her.growth = link.life.growth;
    her.speciesId = link.life.speciesId;
    if (this.down) stepAnt(her, { ...STILL, moveY: 1, look: v3(0, -1, 0), right: v3(her.up.z, 0, -her.up.x), pace: this.pace }, surface, settings, dt);
    else if (goes === null) stepAnt(her, STILL, surface, settings, dt);
    else {
      const l = Math.hypot(goes.x, goes.z), look = v3(goes.x / l, 0, goes.z / l);
      if (this.over) {
        const at = v3(her.at.wx, her.height, her.at.wz), speed = allowedSpeed(her, this.pace, false, settings);
        clamber(surface, look, speed * dt, bodyLength(her, settings), dt, at, her.up, her.forward);
        Object.assign(her, { at: world(at.x, at.z), height: at.y, speed, mode: 'surface' });
        normalize(her.up);
        normalize(her.forward);
      } else stepAnt(her, { ...STILL, moveY: 1, look, right: v3(-look.z, 0, look.x), pace: this.pace }, surface, settings, dt);
    }
    if (link.me !== '') heldOff(her, from, bodyLength(her, settings), this.bars(), surface);
    link.update(poseOf(her), her.growth);
    if (link.me === '') return;
    const began = performance.now();
    this.colony.update({ her, length: bodyLength(her, settings), dt, eye: this.eye, outside: true, shown: [], trouble: null });
    this.guards.update({ her, dt, eye: this.eye, fights: this.bites, gone: link.life.health <= 0, young: her.growth < 0.75, gathers: settings.guardGathers === 1 });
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

/** An animal that is after her, walked by her own phone, as one that attacks will be one day (`fight/threat.ts`). There are none yet, and a grown ant stands in for it. */
export class Beast {
  readonly body: AntBody;
  readonly threat: Threat;
  /** Which way it goes, radians over the ground, or null: it stands. And at what pace. */
  turn: number | null = null;
  pace = RUSH;

  /** `solid` false: it goes through them, as everybody did before. */
  constructor(private readonly p: Player, name: string, at: WorldPoint, kind: AntKindId = 'worker', private readonly solid = true) {
    const body = (this.body = newBody(kind, at, heightAt(at))), length = bodyLength(kind, DEFAULT_SETTINGS);
    this.threat = { name, get at() { return body.at; }, get height() { return body.height; }, going: v3(), wants: v3(), length, reach: reachOf('bite', length), after: p.link.me, danger: jawsOf(body), late: 0 };
  }

  /** Whom it can't walk through: those who ward it off, and her. */
  get bars(): readonly Bar[] {
    const { p } = this, wards = this.solid ? p.guards.doings.filter((d) => d.doing === 'wards') : [];
    return wards.length === 0 ? [] : [...wards.map((d) => d.body), p.her].map((b) => ({ at: b.at, height: b.height, length: bodyLength(b, DEFAULT_SETTINGS), to: b === p.her ? null : p.her }));
  }

  /** From its skin to hers, cm. */
  get gap(): number {
    const { p, body, threat } = this;
    return Math.hypot(body.at.wx - p.her.at.wx, body.at.wz - p.her.at.wz) - (threat.length + bodyLength(p.her, DEFAULT_SETTINGS)) / 2;
  }

  toHer(): void {
    this.turn = Math.atan2(this.p.her.at.wz - this.body.at.wz, this.p.her.at.wx - this.body.at.wx);
  }

  step(dt = DT): void {
    const { body, threat, turn } = this, from = { at: body.at, height: body.height }, look = v3(Math.cos(turn ?? 0), 0, Math.sin(turn ?? 0));
    stepAnt(body, turn === null ? STILL : { ...STILL, moveY: 1, look, right: v3(-look.z, 0, look.x), pace: this.pace }, surface, DEFAULT_SETTINGS, dt);
    set(threat.wants, body.forward.x * body.speed, body.forward.y * body.speed, body.forward.z * body.speed);
    heldOff(body, from, threat.length, this.bars, surface);
    set(threat.going, (body.at.wx - from.at.wx) / dt, (body.height - from.height) / dt, (body.at.wz - from.at.wz) / dt);
  }
}

export class Some {
  t = 1000;
  host: Host;
  readonly players: Player[] = [];
  /** s: how long a frame is. */
  dt = DT;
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
    const { dt } = this;
    for (let i = 0; i < Math.round(seconds / dt); i += 1) {
      this.t += dt * 1000;
      const began = performance.now();
      this.host.step(this.t);
      this.spent += performance.now() - began;
      for (const p of this.players) p.frame(dt);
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
