/**
 * A HOST AND SOME PHONES in simulated time, over wires as bad as a test likes.
 *
 * Everything real except the clock and the wire: the host, the phone's link, the
 * ant's own movement code, 60 frames a second. Messages are turned into text or
 * bytes and back on the way, so what is counted is what a socket would carry.
 */
import { MARCH, RUSH } from '../../src/game/ants/paces';
import { LoopbackTransport, loopbackLink } from '../../src/engine/net/LoopbackTransport';
import { networkConditions, type NetworkConditions } from '../../src/engine/net/NetworkConditions';
import { seededRandom } from '../../src/engine/net/seededRandom';
import type { Transport } from '../../src/engine/net/Transport';
import type { WorldPoint } from '../../src/engine/world/coords';
import { newBody, poseOf, type AntBody, type AntIntent, type AntPose } from '../../src/game/ants/body';
import type { AntKindId } from '../../src/game/ants/kinds';
import type { SpeciesId } from '../../src/game/ants/species';
import { stepAnt } from '../../src/game/ants/motion';
import { CombinedSurface } from '../../src/game/ground/surface';
import { Host, type HostOptions } from '../../src/game/net/Host';
import { HostedLink } from '../../src/game/net/HostedLink';
import { STEP_MS, readFrame } from '../../src/game/net/protocol';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { START } from '../../src/game/world/start';

export const FRAME_MS = 1000 / 60;
/** The settings of a world where whoever is new begins at her nest, and not in the tutorial anthill: most tests are about something else. */
export const OUTSIDE: WorldSettings = Object.freeze({ ...DEFAULT_SETTINGS, requireTutorial: 0 });

/** Gently rolling ground, about two metres up. */
export const groundHeight = (at: WorldPoint): number => 200 + Math.sin((at.wx - START.wx) * 0.05) * 1.5 + Math.cos((at.wz - START.wz) * 0.04) * 1.5;
export const surface = new CombinedSurface({ heightAt: groundHeight }, null);

export interface Drive {
  /** Which way to go: ahead is (sin, cos) in (wx, wz). */
  heading: number;
  /** 0..1 of the stick, and whether sprint is held. */
  push: number;
  sprint: boolean;
  jump?: boolean;
  /** Pressed: up into the air, or down again. And once she is up there: −1 down .. 1 up. */
  fly?: boolean;
  lift?: number;
}

/** Lets everything waiting on a promise happen. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
}

/** A wire's far end, seen through text and bytes the way a socket would carry them. */
class Framed implements Transport {
  bytesOut = 0;
  messagesOut = 0;
  constructor(private readonly inner: LoopbackTransport) {}
  get state(): Transport['state'] {
    return this.inner.state;
  }
  connect(): Promise<void> {
    return this.inner.connect();
  }
  disconnect(): void {
    this.inner.disconnect();
  }
  send(msg: unknown): void {
    const frame = msg instanceof Uint8Array ? msg.slice() : JSON.stringify(msg);
    this.bytesOut += typeof frame === 'string' ? new TextEncoder().encode(frame).length : frame.byteLength;
    this.messagesOut += 1;
    this.inner.send(frame);
  }
  onMessage(cb: (msg: unknown) => void): () => void {
    return this.inner.onMessage((frame) => cb(readFrame(frame, Infinity)));
  }
  onClose(cb: () => void): () => void {
    return this.inner.onClose(cb);
  }
}

interface Wire {
  readonly phone: LoopbackTransport;
  readonly far: LoopbackTransport;
  readonly up: Framed;
  readonly down: Framed;
}

export interface PhoneOptions {
  readonly player?: string;
  readonly name?: string;
  readonly kind?: AntKindId;
  readonly speciesId?: SpeciesId;
  readonly settings?: Partial<WorldSettings>;
  readonly net?: Partial<NetworkConditions>;
  /** What her phone's own clock says when the room's says that, ms. Left out: the same. */
  readonly clock?: (t: number) => number;
}

export class Phone {
  readonly link: HostedLink;
  readonly drive: Drive = { heading: 0, push: 0, sprint: false };
  body: AntBody | null = null;
  readonly kind: AntKindId;
  /** Where her ant really was at each frame, for comparing with what others saw. */
  readonly trail: { t: number; pose: AntPose }[] = [];
  readonly wires: Wire[] = [];
  readonly net: NetworkConditions;
  /** No signal: nothing gets through and nothing can connect. */
  cutOff = false;
  /** In a pocket: no frames and no timers. */
  asleep = false;
  corrections = 0;
  over = false;
  /** The player moves an animal, and she herself takes no step. */
  isOn = false;

  constructor(private readonly room: Room, readonly player: string, options: PhoneOptions, seed: number) {
    this.kind = options.kind ?? 'worker';
    this.net = networkConditions(options.net ?? {});
    this.link = new HostedLink({
      identity: { playerId: player, name: options.name ?? player, kind: this.kind, speciesId: options.speciesId },
      settings: { ...OUTSIDE, ...options.settings },
      solo: false, now: () => options.clock?.(room.t) ?? room.t, random: seededRandom(seed), dial: () => this.dial(seed + 77), onOver: () => {
        this.over = true;
      },
    });
    this.link.onWake((at) => {
      if (this.body === null) return;
      Object.assign(this.body, { at, height: groundHeight(at), mode: 'surface', speed: 0 });
    });
    this.link.onCorrection((truth) => {
      this.corrections += 1;
      if (this.body === null) return;
      this.body.at = truth.at;
      this.body.height = truth.height;
      Object.assign(this.body.up, truth.up);
      Object.assign(this.body.forward, truth.forward);
      this.body.mode = truth.mode;
    });
    this.link.ready.then(() => {
      this.body = newBody(this.kind, this.link.spawn, groundHeight(this.link.spawn));
      this.body.growth = this.link.life.growth;
      this.body.speciesId = this.link.life.speciesId;
    }, () => {});
  }

  private dial(seed: number): Transport {
    if (this.cutOff) throw new Error('no signal');
    const [phone, far] = LoopbackTransport.pair(loopbackLink(() => this.room.t, this.net, seededRandom(seed + this.wires.length)));
    const up = new Framed(phone);
    const down = new Framed(far);
    this.wires.push({ phone, far, up, down });
    void far.connect();
    const { host } = this.room;
    const link = host.connect({ send: (m) => down.state === 'open' && down.send(m), close: () => down.disconnect() }, this.room.t);
    down.onMessage((raw) => host === this.room.host && host.receive(link, raw, this.room.t));
    down.onClose(() => host.disconnect(link, this.room.t));
    return up;
  }

  /** Deliver what is due. Returns nothing while there's no signal: it all waits. */
  pump(): void {
    if (this.cutOff) return;
    for (const w of this.wires) {
      if (!this.asleep) w.phone.pump(this.room.t);
      w.far.pump(this.room.t);
    }
  }

  /** The connection breaks and both ends notice. */
  breakWire(): void {
    this.wires[this.wires.length - 1].phone.disconnect();
  }

  frame(dt: number): void {
    if (this.asleep || this.over) return;
    const { body, drive } = this;
    if (body === null) {
      this.link.beat();
      return;
    }
    body.growth = Math.max(body.growth, this.link.life.growth);
    if (this.link.life.health <= 0) {
      this.link.update(null, body.growth);
      return;
    }
    const look = { x: Math.sin(drive.heading), y: 0, z: Math.cos(drive.heading) };
    const intent: AntIntent = {
      moveX: 0, moveY: drive.push, look, right: { x: -look.z, y: 0, z: look.x }, pace: drive.sprint ? RUSH : MARCH, fly: drive.fly === true, lift: drive.lift ?? 0, jump: drive.jump === true,
    };
    if (!this.isOn) stepAnt(body, intent, surface, this.link.settings.now, dt);
    const pose = poseOf(body);
    this.trail.push({ t: this.room.t, pose });
    this.link.update(pose, body.growth);
  }

  /** What this phone would draw for another player's ant, or undefined if it wouldn't. */
  sees(other: Phone): AntPose | undefined {
    const ant = this.link.others().find((a) => a.name === other.name);
    return ant?.pose;
  }

  get name(): string {
    return this.player;
  }

  bytes(way: 'up' | 'down'): number {
    return this.wires.reduce((n, w) => n + w[way].bytesOut, 0);
  }

  messages(way: 'up' | 'down'): number {
    return this.wires.reduce((n, w) => n + w[way].messagesOut, 0);
  }
}

export class Room {
  t = 1000;
  host: Host;
  readonly phones: Phone[] = [];
  /** Real milliseconds the host has spent, and how many steps that was. */
  hostMs = 0;
  steps = 0;
  private nextStep = 0;
  private nextFrame = 0;

  /** Grown ants, unless a test is about growing: how far and how fast is what most of them are about. And out in the world: a phone's settings ask nobody to begin in the tutorial anthill. */
  constructor(options: HostOptions = {}) {
    this.host = new Host(this.t, { bornAs: 1, ...options });
  }

  phone(player: string, options: PhoneOptions = {}): Phone {
    const phone = new Phone(this, player, options, 1000 + this.phones.length * 31);
    this.phones.push(phone);
    return phone;
  }

  /** The server restarts: every socket breaks, and only what was saved is left. */
  restart(saved: unknown): void {
    this.host = new Host(this.t, { saved: JSON.parse(JSON.stringify(saved)) as unknown });
    for (const p of this.phones) for (const w of p.wires) w.far.disconnect();
  }

  /** Run for `ms` of simulated time, a millisecond at a time. */
  async run(ms: number, eachFrame: () => void = () => {}): Promise<void> {
    const until = this.t + ms;
    while (this.t < until) {
      this.t += 1;
      for (const p of this.phones) p.pump();
      if (this.t >= this.nextStep) {
        this.nextStep = this.t + STEP_MS;
        const began = performance.now();
        this.host.step(this.t);
        this.hostMs += performance.now() - began;
        this.steps += 1;
      }
      if (this.t >= this.nextFrame) {
        this.nextFrame = Math.max(this.t, this.nextFrame) + FRAME_MS;
        for (const p of this.phones) p.frame(FRAME_MS / 1000);
        eachFrame();
      }
      await settle();
    }
  }
}

/** Centimetres between two poses. */
export const apart = (a: AntPose, b: AntPose): number =>
  Math.hypot(a.at.wx - b.at.wx, a.height - b.height, a.at.wz - b.at.wz);

/** How far a seen pose is from the path really walked, and how long ago she was there. */
export function offTrail(seen: AntPose, trail: readonly { t: number; pose: AntPose }[], nowMs: number): { cm: number; ago: number } {
  let cm = Infinity;
  let ago = 0;
  for (let i = Math.max(1, trail.length - 240); i < trail.length; i += 1) {
    const a = trail[i - 1];
    const b = trail[i];
    const dx = b.pose.at.wx - a.pose.at.wx, dy = b.pose.height - a.pose.height, dz = b.pose.at.wz - a.pose.at.wz;
    const len2 = dx * dx + dy * dy + dz * dz;
    const f = len2 < 1e-12 ? 0 : Math.min(1, Math.max(0,
      ((seen.at.wx - a.pose.at.wx) * dx + (seen.height - a.pose.height) * dy + (seen.at.wz - a.pose.at.wz) * dz) / len2));
    const d = Math.hypot(seen.at.wx - a.pose.at.wx - dx * f, seen.height - a.pose.height - dy * f, seen.at.wz - a.pose.at.wz - dz * f);
    if (d <= cm) {
      cm = d;
      ago = nowMs - (a.t + (b.t - a.t) * f);
    }
  }
  return { cm, ago };
}
