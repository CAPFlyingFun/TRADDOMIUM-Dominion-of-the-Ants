/**
 * THE HOST: the one place that knows where everybody really is, and the only
 * one that decides what is allowed.
 *
 * THE SAME CODE RUNS SOLO AND ONLINE. Playing alone, it runs inside the phone
 * (`link.ts`); in a room, it runs on the server (`worker/src/Room.ts`). It has no
 * clock, no timer and no socket: whoever runs it hands it messages and the time,
 * and calls `step` about every `STEP_MS`.
 *
 * HOW FAR IS TOO FAR. Each ant earns travel at her own top speed, from the
 * room's settings, for every millisecond of the HOST's time, plus a little
 * slack. She may save up a second and a half of it, so a phone that hiccups and
 * then sends everything at once isn't punished. A claim costs the distance it
 * covers. If she can't afford it, the claim is refused, her phone is told where
 * she really is, and nobody else ever hears about it.
 *
 * THE HOST DOESN'T KNOW THE GROUND. It can't tell a wall from thin air, so it
 * trusts a phone that says "my feet are on something". What it does know is
 * speed, time in the air, and the size of the island.
 *
 * WHO HAS WHAT is decided here too, first come first served (`things.ts`). It
 * knows no pebble by sight, only which square it belongs to and where it was
 * last let go of, and that is enough to say whether she can have reached it.
 *
 * TIME IN THE AIR IS HERS, NOT THE CLOCK'S. A phone that stops for a second in the
 * middle of a hop has an ant that stopped too, so a long silence counts as next to
 * no time aloft. And playing alone nobody can be cheated: there her word is good.
 *
 * Pure.
 */
import { PLAYER_PALETTE, colorFor } from '../../engine/actor/playerColor';
import { playerId } from '../../engine/actor/PlayerId';
import { ISLAND_SPAN, world, type WorldPoint } from '../../engine/world/coords';
import { terminalSpeed } from '../ants/aero';
import { ANT_KINDS, hopHeightOf, topSpeedOf, type AntKindId } from '../ants/kinds';
import { birthSpot } from '../nest/site';
import { readSettings, type WorldSettings } from '../settings';
import { Territories, type Visitor } from '../world/territories';
import { addressOf, spanOf, squareMiddle } from '../ground/thingName';
import { LAY } from '../ground/things';
import { ClockLine } from './ClockLine';
import { AIR, OUT_OF_SIGHT, SPEED_STEPS, STEPS_PER_CM, WATER, copyWirePose, newWirePose, readPose, sameWirePose, type WirePose } from './pose';
import {
  CLAIM, CLAIM_BYTES, CLAIM_MS, PING, PING_BYTES, PROTOCOL, ViewWriter, readPhoneMessage, viewOf, writeClock, writeCorrection,
  type Hello, type HostMessage, type Person, type RoomState, type SorryReason,
} from './protocol';
import { MOST_HANDS, MOST_MOVED, readThing, THINGS_AT_ONCE, type ThingState, type WireHold, type WireSpot } from './things';

// ---- Moving ----------------------------------------------------------------
/** Slack on top speed, for rounding and for a phone's clock running a touch fast. */
export const SPEED_SLACK = 1.25;
/** Travel an ant can save up, in milliseconds at top speed. */
export const SAVED_MS = 1500;
/** After a dropped connection she is owed the time she was away, up to this. */
export const AWAY_CREDIT_MS = 120_000;
/** The fastest anything may fall, cm/s. Only downward, and only in the air. */
export const FALL_SPEED = 1000;
/** An ant without wings may be in the air for as long as this world's hop lasts, and this much more, before she has to be falling... */
export const HANG_SLACK_MS = 400;
/** However long a frame takes, she lives no more than this of it, ms (`World.update`). */
const FRAME_MOST_MS = 50;
/** Claims further apart than this, ms, come from a phone that is struggling: one frame each. */
const STRUGGLING_MS = CLAIM_MS * 1.2;
/** But a tenth of a silence counts at least, or saying little would be a way to hover. */
const SILENCE_SHARE = 0.1;
/** ...at least this fast, cm/s, or this share of how fast this world's air lets her fall, if that is less. */
export const LEAST_FALL = 20;
const LEAST_SHARE = 0.4;
/** ...and may rise no higher above where she left than this world's hop goes, times this, plus what she could have scrambled up a slope meanwhile. */
const HOP_SLACK = 1.25;
/** Lowered speeds bite this much later, so phones have heard about it first. */
const SETTINGS_GRACE_MS = 3000;
/** Heights that exist: a little under the sea to well over the highest peak, cm. */
const LOWEST = -20_000;
const HIGHEST = 400_000;
/** No sea surface is higher than this, cm, waves and all. */
const SURF = 1_000;

// ---- Coming and going -------------------------------------------------------
/** A phone that has said nothing for this long is gone. It pings every 2 s. */
export const SILENT_MS = 20_000;
/** Someone whose connection dropped keeps her place, and her ant stays visible, this long. */
export const HOLD_MS = 30_000;
/** Starting the game again within this long puts you back where you were. */
export const RETURN_MS = 5 * 60_000;
/** A phone still in the game but out of touch is remembered this long. */
export const REMEMBER_MS = 24 * 3_600_000;
const REMEMBER_MOST = 200;
/** A connection has this long to say who it is. */
const HELLO_MS = 10_000;

// ---- What each phone is shown -------------------------------------------------
/** Closer than this, cm: every step. */
export const NEAR = 2_000;
/** Closer than this: five times a second. Beyond: once a second. */
export const MIDDLE = 10_000;
const MIDDLE_GAP_MS = 200;
const FAR_GAP_MS = 1000;
/** 300 m. An ant is under a pixel long after four; past this she isn't sent at all. */
export const SEEN_WITHIN = 30_000;
/** She has to go this much further to vanish than to appear, so nobody flickers at the edge. */
const EDGE = 1.1;
/** A finished movement is repeated this often after it ends, in case the last word was lost. */
const REPEATS = 2;
const REPEAT_GAP_MS = 500;

// ---- Carrying -------------------------------------------------------------------
/** cm past a thing's place that she may be when she takes hold of it, and from herself when she lets go: a twig's length, and how far she may fly while word of it travels. */
const ARMS = 60;

// ---- Rubbish ------------------------------------------------------------------
/** Messages a phone may send each second; honest ones send about 16. */
const PER_SECOND = 40;
/** And how many may arrive in one lump after a hiccup. */
const LUMP = 90;
/** Dropped messages beyond good ones before the connection is closed. */
const PATIENCE = 400;

/** One phone's end of the wire, as the host sees it. Neither may throw. */
export interface HostPort {
  send(message: HostMessage | Uint8Array): void;
  close(): void;
}

export interface HostOptions {
  /** What `save` returned earlier. Anything unreadable just means a new room. */
  readonly saved?: unknown;
  /**
   * One phone's own world, with the host inside that phone. She is where she says she is, she comes back to where she
   * was however long that is ago, and while she is away the world stands still.
   */
  readonly alone?: boolean;
}

/** Everything about a room worth keeping while nobody is in it. */
export interface RoomSave {
  readonly format: 1;
  /** When it was written. */
  readonly at?: number;
  readonly bornAt: number;
  readonly creator: string;
  readonly settings: WorldSettings;
  readonly joined: number;
  /** What isn't in its own place, and which laying of the ground their names go by (`ground/things.ts`). Left out by rooms from before there was carrying. */
  readonly things?: readonly ThingState[];
  readonly lay?: number;
  readonly people: readonly {
    readonly player: string;
    readonly id: string;
    readonly name: string;
    readonly ant: AntKindId;
    readonly seenAt: number;
    readonly pose: WirePose | null;
  }[];
}

export interface HostStats {
  accepted: number;
  refused: number;
  /** Messages that made no sense, were too big, or came too fast. */
  dropped: number;
}

/** One phone's connection. Opaque to whoever runs the host. */
export interface Connection {
  readonly port: HostPort;
  /** @internal */ member: Member | null;
  /** @internal */ open: boolean;
  /** @internal */ readonly since: number;
  /** @internal */ heardAt: number;
  /** @internal */ tokens: number;
  /** @internal */ tokensAt: number;
  /** @internal */ strikes: number;
  /** @internal By seat: the version of that ant this phone has, 0 for none. */
  readonly shown: Uint32Array;
  /** @internal */ readonly shownAt: Float64Array;
  /** @internal */ readonly repeats: Uint8Array;
}

/** Somebody who has joined this room at some point. Without a seat she is only remembered. */
interface Member {
  readonly player: string;
  readonly id: string;
  name: string;
  ant: AntKindId;
  color: string;
  /** -1 when she isn't in the room. */
  seat: number;
  link: Connection | null;
  /** When she was last known to be here. */
  seenAt: number;
  /** Where she really is. */
  readonly pose: WirePose;
  /** Where her feet last touched something. */
  readonly footing: WirePose;
  /** She has a place in the world, though perhaps not a height yet. */
  hasPlace: boolean;
  /** Others can be shown her: her phone has said where she stands. */
  placed: boolean;
  /** What she stood on when she left, if she is back in the same place: her phone puts her there again. */
  stood: WireSpot | null;
  /** Her next claim's height is news, not travel. */
  freeHeight: boolean;
  /** Centimetres she may still travel, and still fall. */
  budget: number;
  fall: number;
  budgetAt: number;
  /** Host time up to which her phone and the host agree where she is. */
  agreedAt: number;
  /** Until then she may hold more than she could save, for the time she was cut off. */
  creditUntil: number;
  /** Counts refusals. A claim made before her phone heard about the last one is ignored. */
  correction: number;
  correctedAt: number;
  /** She was refused, and her phone hasn't shown yet that it knows. */
  corrected: boolean;
  readonly clock: ClockLine;
  /** Host time her pose was true. */
  stamp: number;
  /** How long she has been aloft by her own time, ms. Null: she isn't. */
  airMs: number | null;
  airFrom: number;
  /** Changes with every new pose; 0 is never used. */
  version: number;
  /** The name of what she has in her jaws. */
  holding: string | null;
}

const MOST_SEATS = 64;
const HALF_ISLAND = (ISLAND_SPAN / 2) * STEPS_PER_CM;

export class Host {
  readonly stats: HostStats = { accepted: 0, refused: 0, dropped: 0 };
  private readonly startedAt: number;
  private bornAt: number;
  private creator = '';
  private settings: WorldSettings;
  /** The settings before the last change, still allowed until `easeUntil`. */
  private before: WorldSettings;
  private easeUntil = 0;
  private joined = 0;
  private roomVersion = 1;
  private poseVersion = 0;
  private steppedAt: number;
  private readonly members = new Map<string, Member>();
  private readonly seats: (Member | null)[] = new Array<Member | null>(MOST_SEATS).fill(null);
  private readonly links = new Set<Connection>();
  private readonly writer = new ViewWriter(MOST_SEATS);
  private readonly claim = newWirePose();
  private readonly visitors: Visitor[] = [];
  /** By name, everything that isn't in its own place, in the order it was last changed. */
  private readonly moved = new Map<string, ThingState>();
  private changes = 0;
  /** Which parts of the island are awake. */
  readonly territories = new Territories();
  /** Goes up when something changed that must not be lost: who is in the room, who made it, its settings. */
  mustSave = 0;

  private readonly alone: boolean;
  /** Somebody has come in since this host was made. */
  private greeted = false;

  constructor(nowMs: number, options: HostOptions = {}) {
    this.startedAt = nowMs;
    this.steppedAt = nowMs;
    this.bornAt = nowMs;
    this.settings = readSettings({});
    this.before = this.settings;
    this.alone = options.alone === true;
    this.restore(options.saved, nowMs);
  }

  /** People in the room, counting those whose connection dropped a moment ago. */
  get players(): number {
    let n = 0;
    for (const m of this.seats) if (m !== null) n += 1;
    return n;
  }

  get rules(): WorldSettings {
    return this.settings;
  }

  /** The world's age in milliseconds. Drives day and night everywhere. */
  worldMs(nowMs: number): number {
    return Math.max(0, nowMs - this.bornAt);
  }

  // ---------------------------------------------------------------------------
  // Connections
  // ---------------------------------------------------------------------------

  connect(port: HostPort, nowMs: number): Connection {
    const link: Connection = {
      port, member: null, open: true, since: nowMs, heardAt: nowMs, tokens: LUMP, tokensAt: nowMs, strikes: 0,
      shown: new Uint32Array(MOST_SEATS), shownAt: new Float64Array(MOST_SEATS), repeats: new Uint8Array(MOST_SEATS),
    };
    this.links.add(link);
    return link;
  }

  /** The wire is gone. Her ant stands where she was for a while, in case the phone comes back. */
  disconnect(link: Connection, nowMs: number): void {
    if (!link.open) return;
    link.open = false;
    this.links.delete(link);
    const member = link.member;
    link.member = null;
    if (member !== null && member.link === link) {
      member.link = null;
      member.seenAt = nowMs;
    }
  }

  private hangUp(link: Connection, nowMs: number, why?: SorryReason, words = ''): void {
    if (!link.open) return;
    if (why !== undefined) link.port.send({ kind: 'sorry', why, words });
    this.disconnect(link, nowMs);
    link.port.close();
  }

  /** One message, already off the wire (`readFrame`). Anything may be in it. */
  receive(link: Connection, raw: unknown, nowMs: number): void {
    if (!link.open) return;
    link.tokens = Math.min(LUMP, link.tokens + (Math.max(0, nowMs - link.tokensAt) * PER_SECOND) / 1000);
    link.tokensAt = nowMs;
    if (link.tokens < 1 || !this.handle(link, raw, nowMs)) {
      this.stats.dropped += 1;
      link.strikes += 1;
      if (link.strikes > PATIENCE) this.hangUp(link, nowMs, 'rubbish', 'The game’s server couldn’t understand this phone. Refresh the page and try again.');
      return;
    }
    link.tokens -= 1;
    link.strikes = Math.max(0, link.strikes - 1);
    link.heardAt = nowMs;
  }

  /** False when it was rubbish. */
  private handle(link: Connection, raw: unknown, nowMs: number): boolean {
    if (raw instanceof Uint8Array) {
      if (raw.byteLength === CLAIM_BYTES && raw[0] === CLAIM) {
        if (link.member !== null) this.onClaim(link, link.member, viewOf(raw), nowMs);
        return true;
      }
      if (raw.byteLength === PING_BYTES && raw[0] === PING) {
        const pingMs = viewOf(raw).getUint32(1, true);
        const m = link.member;
        if (m === null) return true;
        // In touch, and nothing new to say about where she is. Dated by when it was sent, not when it got here.
        if (!m.corrected && m.clock.known) m.agreedAt = Math.max(m.agreedAt, Math.min(nowMs, m.clock.toOurs(pingMs)));
        link.port.send(writeClock(pingMs, nowMs - this.startedAt, this.worldMs(nowMs), this.roomVersion));
        return true;
      }
      return false;
    }
    const message = readPhoneMessage(raw);
    if (message === null) return false;
    if (message.kind === 'hello') this.onHello(link, message, nowMs);
    else if (link.member === null) return false;
    else if (message.kind === 'settings') this.onSettings(link, link.member, message.settings, nowMs);
    else if (message.kind === 'who') link.port.send({ kind: 'room', room: this.room() });
    else if (message.kind === 'grab') this.onGrab(link, link.member, message.name, message.hold);
    else if (message.kind === 'drop') this.letGo(link.member, message.at);
    else this.onBye(link, link.member, nowMs);
    return true;
  }

  // ---------------------------------------------------------------------------
  // Coming and going
  // ---------------------------------------------------------------------------

  private onHello(link: Connection, hello: Hello, nowMs: number): void {
    if (link.member !== null) {
      // The same hello twice means our answer got lost. Another player's name on it is nonsense.
      if (link.member.player === hello.player) this.welcome(link, link.member, nowMs);
      return;
    }
    if (hello.protocol !== PROTOCOL) {
      this.hangUp(link, nowMs, 'version', 'This phone has a different version of the game than the room. Refresh the page to update.');
      return;
    }
    this.tidy(nowMs);
    let member = this.members.get(hello.player);
    if (hello.again && member === undefined) {
      this.hangUp(link, nowMs, 'gone', 'This room has closed. You can open it again from the menu.');
      return;
    }
    if ((member === undefined || member.seat < 0) && this.players >= Math.min(MOST_SEATS, this.creator === '' || this.alone ? MOST_SEATS : this.settings.maxPlayers)) {
      this.hangUp(link, nowMs, 'full', `That room is full (${this.players} of ${this.settings.maxPlayers}). Try again in a little while, or use another room code.`);
      return;
    }
    if (this.creator === '') this.bornAt = nowMs;
    // A world of her own goes by the settings she comes with: they are kept apart from it (`app/savedWorld.ts`).
    if (this.creator === '' || (this.alone && !this.greeted)) {
      this.creator = hello.player;
      this.settings = readSettings(hello.settings);
      this.before = this.settings;
    }
    this.greeted = true;
    if (member === undefined) {
      this.joined += 1;
      member = this.newMember(hello.player, `a${this.joined}`, hello.name, hello.ant, nowMs);
      this.members.set(member.player, member);
      this.mustSave += 1;
    }
    const old = member.link;
    if (old !== null) this.hangUp(old, nowMs, 'replaced', 'You joined this room again from somewhere else.');
    if (member.seat < 0) this.takeSeat(member, hello.again, nowMs);
    member.name = hello.name;
    member.ant = hello.ant;
    const away = hello.again ? Math.min(AWAY_CREDIT_MS, Math.max(SAVED_MS, nowMs - member.agreedAt)) : SAVED_MS;
    member.budget = this.earned(member, away, nowMs);
    member.fall = (FALL_SPEED * away) / 1000;
    member.budgetAt = nowMs;
    member.creditUntil = nowMs + SAVED_MS;
    member.correction = 0;
    member.corrected = false;
    member.clock.reset();
    member.airMs = null;
    // A game that starts afresh puts her on the ground, whatever she was doing before.
    if (!hello.again) member.freeHeight = true;
    member.link = link;
    member.seenAt = nowMs;
    link.member = member;
    this.roomChanged(link);
    this.welcome(link, member, nowMs);
  }

  private welcome(link: Connection, member: Member, nowMs: number): void {
    link.port.send({
      kind: 'welcome', you: member.id, worldMs: this.worldMs(nowMs), hostMs: nowMs - this.startedAt,
      at: { wx: member.pose.x / STEPS_PER_CM, wz: member.pose.z / STEPS_PER_CM }, room: this.room(), moved: this.moved.size,
      ...(member.stood === null ? {} : { stood: member.stood }),
    });
    const things = [...this.moved.values()];
    for (let i = 0; i < things.length; i += THINGS_AT_ONCE) {
      link.port.send({ kind: 'things', first: i === 0, last: i + THINGS_AT_ONCE >= things.length, things: things.slice(i, i + THINGS_AT_ONCE) });
    }
  }

  private newMember(player: string, id: string, name: string, ant: AntKindId, nowMs: number): Member {
    return {
      player, id, name, ant, color: '', seat: -1, link: null, seenAt: nowMs,
      pose: newWirePose(), footing: newWirePose(), hasPlace: false, placed: false, stood: null, freeHeight: true,
      budget: 0, fall: 0, budgetAt: nowMs, agreedAt: nowMs, creditUntil: 0,
      correction: 0, correctedAt: 0, corrected: false, clock: new ClockLine(), stamp: 0, airMs: null, airFrom: 0, version: 0, holding: null,
    };
  }

  /** Back where she was if that isn't long ago, if her game never stopped, or if it is her own world; else a fresh starting spot. */
  private takeSeat(member: Member, again: boolean, nowMs: number): void {
    const { pose } = member;
    member.stood = null;
    if (member.hasPlace && (again || this.alone || nowMs - member.seenAt <= RETURN_MS)) {
      if (member.placed && pose.mode !== AIR && pose.mode !== WATER) member.stood = [pose.x, pose.height, pose.z, pose.turn];
    } else {
      const spot = this.freeSpot();
      pose.x = Math.round(spot.wx * STEPS_PER_CM);
      pose.z = Math.round(spot.wz * STEPS_PER_CM);
      member.hasPlace = true;
      member.placed = false;
    }
    if (!again) member.placed = false;
    pose.speed = 0;
    const seat = this.seats.indexOf(null);
    this.seats[seat] = member;
    member.seat = seat;
    member.color = this.freeColor(member);
    this.poseVersion += 1;
    member.version = this.poseVersion;
    // Whatever phones were shown under this number was somebody else.
    for (const link of this.links) link.shown[seat] = 0;
  }

  /** The first place to be born at that nobody is standing on. */
  private freeSpot(): WorldPoint {
    for (let i = 0; ; i += 1) {
      const spot = birthSpot(i, this.settings.nestDesign);
      const taken = this.seats.some((m) => m !== null
        && Math.hypot(m.pose.x / STEPS_PER_CM - spot.wx, m.pose.z / STEPS_PER_CM - spot.wz) < 1.4);
      if (!taken || i > 4 * MOST_SEATS) return spot;
    }
  }

  /** Her usual colour if nobody here has it, else one that is free, else her usual one anyway. */
  private freeColor(member: Member): string {
    const usual = colorFor(playerId(member.player));
    const worn = new Set(this.seats.filter((m) => m !== null && m !== member).map((m) => (m as Member).color));
    return worn.has(usual) ? PLAYER_PALETTE.find((c) => !worn.has(c)) ?? usual : usual;
  }

  private leaveSeat(member: Member): void {
    if (member.seat < 0) return;
    this.letGo(member, undefined, true);
    this.seats[member.seat] = null;
    member.seat = -1;
    this.roomChanged(null);
  }

  private onBye(link: Connection, member: Member, nowMs: number): void {
    this.hangUp(link, nowMs);
    this.leaveSeat(member);
  }

  /** Give up on phones that went quiet, places held too long, and people gone for a day. */
  private tidy(nowMs: number): void {
    for (const link of [...this.links]) {
      const quiet = link.member === null ? nowMs - link.since > HELLO_MS : nowMs - link.heardAt > SILENT_MS;
      if (quiet) this.hangUp(link, nowMs);
    }
    for (const member of this.members.values()) {
      if (member.link !== null) continue;
      const gone = nowMs - member.seenAt;
      if (member.seat >= 0 && gone > HOLD_MS) this.leaveSeat(member);
      // In a world of her own nobody is ever forgotten: she may come back next year.
      if (member.seat < 0 && gone > REMEMBER_MS && !this.alone) this.members.delete(member.player);
    }
    if (this.members.size > REMEMBER_MOST) {
      const away = [...this.members.values()].filter((m) => m.seat < 0).sort((a, b) => a.seenAt - b.seenAt);
      for (const m of away.slice(0, this.members.size - REMEMBER_MOST)) this.members.delete(m.player);
    }
  }

  // ---------------------------------------------------------------------------
  // The room
  // ---------------------------------------------------------------------------

  private room(): RoomState {
    const people: Person[] = [];
    let creator = '';
    for (const m of this.members.values()) if (m.player === this.creator) creator = m.id;
    for (const m of this.seats) if (m !== null) people.push({ id: m.id, seat: m.seat, name: m.name, ant: m.ant, color: m.color });
    return { version: this.roomVersion, creator, settings: this.settings, people };
  }

  /** Tell everyone, except the one who is about to hear it another way. */
  private roomChanged(except: Connection | null): void {
    this.roomVersion = (this.roomVersion + 1) % 65536;
    const room = this.room();
    for (const link of this.links) if (link !== except && link.member !== null) link.port.send({ kind: 'room', room });
  }

  private onSettings(link: Connection, member: Member, raw: unknown, nowMs: number): void {
    if (member.player !== this.creator) {
      // Not hers to change. Say what the settings really are, so her panel shows the truth again.
      link.port.send({ kind: 'room', room: this.room() });
      return;
    }
    if (nowMs >= this.easeUntil) this.before = this.settings;
    const { nestDesign } = this.settings, next = readSettings(raw, this.settings);
    // A room's nest stays as it was dug: somebody may be in it.
    this.settings = this.alone ? next : { ...next, nestDesign };
    this.easeUntil = nowMs + SETTINGS_GRACE_MS;
    this.mustSave += 1;
    this.roomChanged(null);
  }

  // ---------------------------------------------------------------------------
  // Carrying
  // ---------------------------------------------------------------------------

  /** This is so from now on, and everybody hears of it. */
  private change(thing: Omit<ThingState, 'n'>): void {
    this.changes += 1;
    const now: ThingState = { ...thing, n: this.changes };
    this.moved.delete(now.name);
    if (now.by !== undefined || now.at !== undefined) this.moved.set(now.name, now);
    this.tell(now);
  }

  private tell(thing: ThingState): void {
    for (const link of this.links) if (link.member !== null) link.port.send({ kind: 'thing', thing });
  }

  private onGrab(link: Connection, m: Member, name: string, hold: WireHold): void {
    const now = this.moved.get(name), others = now?.by ?? [];
    if (m.holding !== null || others.length >= MOST_HANDS || !this.canReach(m, name, now)) {
      // Not hers. Say how it really is with it, so her phone puts it back.
      link.port.send({ kind: 'thing', thing: now ?? { name, n: this.changes } });
      return;
    }
    m.holding = name;
    this.change({ name, by: [...others, { id: m.id, ant: m.ant, hold }], ...(now?.at === undefined ? {} : { at: now.at }) });
    this.makeRoom();
  }

  private canReach(m: Member, name: string, now: ThingState | undefined): boolean {
    const home = addressOf(name);
    if (home === null) return false;
    if (this.alone) return true;
    const x = m.pose.x / STEPS_PER_CM, z = m.pose.z / STEPS_PER_CM;
    if (now?.by !== undefined) {
      // Somebody has it already: it is wherever she is.
      const first = this.byId(now.by[0].id);
      return first !== undefined && Math.hypot(first.pose.x - m.pose.x, first.pose.z - m.pose.z) / STEPS_PER_CM < ARMS;
    }
    if (now?.at !== undefined) return Math.hypot(now.at[0] / STEPS_PER_CM - x, now.at[2] / STEPS_PER_CM - z) < ARMS;
    const { wx, wz } = squareMiddle(home), half = spanOf(home.size) / 2;
    return Math.hypot(Math.max(0, Math.abs(wx - x) - half), Math.max(0, Math.abs(wz - z) - half)) < ARMS;
  }

  private byId(id: string): Member | undefined {
    for (const m of this.members.values()) if (m.id === id) return m;
    return undefined;
  }

  /**
   * She has nothing in her jaws any more. Whoever else has hold of it keeps it, and the next of them steers. Without `at` it
   * never left the ground, and lies where it lay. `gone`: she left without a word, and it lies where her feet last were.
   */
  private letGo(m: Member, at?: WireSpot, gone = false): void {
    if (m.holding === null) return;
    const name = m.holding, { pose, footing } = m, was = this.moved.get(name), by = (was?.by ?? []).filter((h) => h.id !== m.id);
    m.holding = null;
    let spot = was?.at;
    if (gone || at !== undefined) {
      const far = at === undefined ? Infinity : Math.hypot(at[0] - pose.x, at[1] - pose.height, at[2] - pose.z) / STEPS_PER_CM;
      spot = at !== undefined && (this.alone || far < ARMS) ? at : [footing.x, footing.height, footing.z, footing.turn];
    }
    this.change({ name, ...(by.length > 0 ? { by } : {}), ...(spot === undefined ? {} : { at: spot }) });
  }

  /** No more is remembered than a room can hold. */
  private makeRoom(): void {
    for (const t of this.moved.values()) {
      if (this.moved.size <= MOST_MOVED) return;
      if (t.by === undefined) this.change({ name: t.name });
    }
  }

  // ---------------------------------------------------------------------------
  // Moving
  // ---------------------------------------------------------------------------

  /** Centimetres a second this ant may cover right now. */
  private topSpeed(member: Member, nowMs: number): number {
    const top = topSpeedOf(member.ant, this.settings);
    return nowMs < this.easeUntil ? Math.max(top, topSpeedOf(member.ant, this.before)) : top;
  }

  private earned(member: Member, ms: number, nowMs: number): number {
    return (this.topSpeed(member, nowMs) * SPEED_SLACK * ms) / 1000;
  }

  private onClaim(link: Connection, m: Member, view: DataView, nowMs: number): void {
    const phoneMs = view.getUint32(2, true);
    m.clock.hear(phoneMs, nowMs);
    if (view.getUint8(1) !== m.correction) {
      // Sent before she heard about the last refusal. If that goes on, it got lost.
      if (nowMs - m.correctedAt > 1000) {
        m.correctedAt = nowMs;
        link.port.send(writeCorrection(m.correction, m.pose));
      }
      return;
    }
    m.corrected = false;
    const next = readPose(view, 6, this.claim);

    const passed = Math.max(0, nowMs - m.budgetAt);
    m.budgetAt = nowMs;
    const credit = nowMs < m.creditUntil;
    m.budget += this.earned(m, passed, nowMs);
    m.fall += (FALL_SPEED * passed) / 1000;
    if (!credit) {
      m.budget = Math.min(m.budget, this.earned(m, SAVED_MS, nowMs));
      m.fall = Math.min(m.fall, (FALL_SPEED * SAVED_MS) / 1000);
    }

    const airborne = next.mode === AIR || m.pose.mode === AIR;
    const across = Math.hypot(next.x - m.pose.x, next.z - m.pose.z) / STEPS_PER_CM;
    const rise = m.freeHeight ? 0 : (next.height - m.pose.height) / STEPS_PER_CM;
    const dropped = airborne && rise < 0 ? -rise : 0;
    // Under the sea she bobs up faster than she can swim. Only down there, so it is no way to climb.
    const bobbing = rise > 0 && next.mode === WATER && next.height <= SURF * STEPS_PER_CM;
    const cost = dropped > 0 || bobbing ? across : Math.hypot(across, rise);

    const real = next.mode <= 2 && Math.abs(next.x) <= HALF_ISLAND && Math.abs(next.z) <= HALF_ISLAND
      && next.height >= LOWEST * STEPS_PER_CM && next.height <= HIGHEST * STEPS_PER_CM;
    if (!real || (!this.alone && (cost > m.budget || dropped + (bobbing ? rise : 0) > m.fall))) {
      if (m.freeHeight && real) m.pose.height = next.height;
      this.refuse(link, m, nowMs);
      return;
    }
    if (!this.alone && !this.mayBeAloft(m, next, passed, nowMs)) {
      copyWirePose(m.pose, m.footing);
      this.refuse(link, m, nowMs);
      return;
    }

    m.budget -= cost;
    m.fall -= dropped + (bobbing ? rise : 0);
    m.freeHeight = false;
    this.stats.accepted += 1;
    // How fast the legs go is only for show, but nobody should be shown nonsense.
    const fastest = Math.max(this.topSpeed(m, nowMs) * SPEED_SLACK, airborne ? FALL_SPEED : 0) * SPEED_STEPS;
    next.speed = Math.min(next.speed, Math.round(fastest));
    m.stamp = Math.max(m.stamp + 1, Math.min(nowMs, m.clock.toOurs(phoneMs)));
    m.agreedAt = Math.max(m.agreedAt, Math.min(nowMs, m.stamp));
    if (m.placed && sameWirePose(next, m.pose)) return;
    m.placed = true;
    copyWirePose(m.pose, next);
    if (next.mode !== AIR) copyWirePose(m.footing, next);
    this.poseVersion += 1;
    m.version = this.poseVersion;
  }

  /** The longest and highest this ant may honestly be aloft without wings: ms, and cm above where she left. */
  private hopLimits(m: Member, nowMs: number): { ms: number; rise: number; least: number } {
    let ms = 0, rise = 0, least = LEAST_FALL;
    for (const s of nowMs < this.easeUntil ? [this.settings, this.before] : [this.settings]) {
      ms = Math.max(ms, (s.hopUp + s.hopDown) * 1000 + HANG_SLACK_MS);
      rise = Math.max(rise, hopHeightOf(m.ant, s) * HOP_SLACK + topSpeedOf(m.ant, s) * SPEED_SLACK * s.hopUp + 0.2);
      least = Math.min(least, terminalSpeed(m.ant, s) * 100 * LEAST_SHARE);
    }
    return { ms, rise, least };
  }

  /** Wings, or a hop no longer and no higher than this world allows, or really falling. */
  private mayBeAloft(m: Member, next: WirePose, passed: number, nowMs: number): boolean {
    if (next.mode !== AIR || ANT_KINDS[m.ant].flies) {
      m.airMs = null;
      return true;
    }
    if (m.airMs === null) {
      m.airMs = 0;
      m.airFrom = next.height;
      if (!m.placed) copyWirePose(m.footing, next);
      return true;
    }
    m.airMs += passed <= STRUGGLING_MS ? passed : Math.max(FRAME_MOST_MS, passed * SILENCE_SHARE);
    const { ms, rise, least } = this.hopLimits(m, nowMs);
    if ((next.height - m.airFrom) / STEPS_PER_CM > rise) return false;
    const hanging = m.airMs - ms;
    return hanging <= 0 || (m.airFrom - next.height) / STEPS_PER_CM >= (hanging / 1000) * least;
  }

  private refuse(link: Connection, m: Member, nowMs: number): void {
    this.stats.refused += 1;
    m.correction = (m.correction + 1) % 256;
    m.correctedAt = nowMs;
    m.corrected = true;
    m.airMs = null;
    m.pose.speed = 0;
    if (m.placed) {
      this.poseVersion += 1;
      m.version = this.poseVersion;
      m.stamp = Math.max(m.stamp + 1, nowMs);
    }
    link.port.send(writeCorrection(m.correction, m.pose));
  }

  // ---------------------------------------------------------------------------
  // Time
  // ---------------------------------------------------------------------------

  /** Call about every `STEP_MS`. */
  step(nowMs: number): void {
    // If the host itself was stopped (a phone put in a pocket, playing solo),
    // nobody could have been heard. That isn't their silence.
    if (nowMs - this.steppedAt > 2000) for (const link of this.links) link.heardAt = Math.max(link.heardAt, nowMs - 2000);
    this.steppedAt = nowMs;
    this.tidy(nowMs);

    // TERRITORIES WAKE AND SLEEP HERE: after everyone's place is settled and
    // before anybody is told anything. World ants will move here too.
    this.visitors.length = 0;
    for (const m of this.seats) {
      if (m !== null && m.placed) this.visitors.push({ id: m.id, at: world(m.pose.x / STEPS_PER_CM, m.pose.z / STEPS_PER_CM) });
    }
    this.territories.step(this.visitors, this.worldMs(nowMs));

    for (const link of this.links) if (link.member !== null) this.show(link, link.member, nowMs);
  }

  /** Send one phone whatever has changed around its ant. */
  private show(link: Connection, me: Member, nowMs: number): void {
    const { shown, shownAt, repeats } = link;
    this.writer.begin(nowMs - this.startedAt);
    for (let seat = 0; seat < MOST_SEATS; seat += 1) {
      const her = this.seats[seat];
      if (her === null || her === me || !her.placed) continue;
      const far = Math.hypot(her.pose.x - me.pose.x, her.pose.z - me.pose.z, her.pose.height - me.pose.height) / STEPS_PER_CM;
      const known = shown[seat] !== 0;
      if (far > (known ? SEEN_WITHIN * EDGE : SEEN_WITHIN)) {
        if (known) this.writer.ant(seat, nowMs - her.stamp, her.pose, OUT_OF_SIGHT);
        shown[seat] = 0;
        continue;
      }
      const waited = nowMs - shownAt[seat];
      if (shown[seat] !== her.version) {
        // A few milliseconds early is on time: steps don't land exactly.
        if (known && far > NEAR && waited < (far > MIDDLE ? FAR_GAP_MS : MIDDLE_GAP_MS) - 5) continue;
        shown[seat] = her.version;
        repeats[seat] = 0;
      } else if (repeats[seat] < REPEATS && waited >= REPEAT_GAP_MS) repeats[seat] += 1;
      else continue;
      shownAt[seat] = nowMs;
      this.writer.ant(seat, nowMs - her.stamp, her.pose);
    }
    const view = this.writer.finish();
    if (view !== null) link.port.send(view);
  }

  // ---------------------------------------------------------------------------
  // Keeping
  // ---------------------------------------------------------------------------

  /** Times in a save are on the caller's clock, so only a caller with a wall clock should keep one. */
  save(nowMs: number): RoomSave | null {
    if (this.creator === '') return null;
    // In a world of her own the others are test helpers, who come anew each time.
    const people = [...this.members.values()].filter((m) => !this.alone || m.player === this.creator).map((m) => ({
      player: m.player, id: m.id, name: m.name, ant: m.ant,
      seenAt: m.link === null ? m.seenAt : nowMs, pose: m.hasPlace ? { ...m.pose } : null,
    }));
    // Nobody holds anything after a restart: it lies where she stood.
    const things = [...this.moved.values()].map((t): ThingState => {
      const f = t.by === undefined ? undefined : this.byId(t.by[0].id)?.footing;
      return f === undefined ? t : { name: t.name, n: t.n, at: [f.x, f.height, f.z, f.turn] };
    });
    return { format: 1, at: nowMs, lay: LAY, bornAt: this.bornAt, creator: this.creator, settings: this.settings, joined: this.joined, things, people };
  }

  private restore(raw: unknown, nowMs: number): void {
    const saved = raw as RoomSave | null | undefined;
    if (typeof saved !== 'object' || saved === null || saved.format !== 1 || !Array.isArray(saved.people)) return;
    this.creator = saved.creator;
    this.settings = readSettings(saved.settings);
    this.before = this.settings;
    // Her own world stood still while she was away. A room went on.
    this.bornAt = Math.min(nowMs, this.alone && saved.at !== undefined ? nowMs - Math.max(0, saved.at - saved.bornAt) : saved.bornAt);
    this.joined = saved.joined;
    // Laid out anew since, a name would mean another pebble.
    for (const raw of (saved.lay ?? 1) === LAY ? saved.things ?? [] : []) {
      const t = readThing(raw);
      if (t?.at === undefined) continue;
      this.moved.set(t.name, t);
      this.changes = Math.max(this.changes, t.n);
    }
    for (const p of saved.people) {
      const member = this.newMember(p.player, p.id, p.name, p.ant, p.seenAt);
      if (p.pose !== null) {
        copyWirePose(member.pose, p.pose);
        copyWirePose(member.footing, p.pose);
        member.hasPlace = true;
        member.placed = true;
        member.freeHeight = false;
      }
      this.members.set(p.player, member);
    }
  }
}
