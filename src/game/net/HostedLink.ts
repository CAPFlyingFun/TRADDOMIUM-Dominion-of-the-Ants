/**
 * THE PHONE'S SIDE of a hosted world: says hello, reports where its ant is,
 * draws everyone else, and gets itself back in when the connection drops.
 *
 * Solo and online both use it. What differs is the wire it is given.
 *
 * Has no timer and no socket of its own: `beat` must be called now and then even
 * when no frames are drawn (while the island loads, or in a hidden tab), and
 * `update` calls it every frame.
 */
import type { Item } from '../bag/bag';
import { backoffDelay } from '../../engine/net/WebSocketTransport';
import type { Transport } from '../../engine/net/Transport';
import { world, type WorldPoint } from '../../engine/world/coords';
import type { AbilityId } from '../abilities/table';
import type { AntPose } from '../ants/body';
import { Talk } from '../chat/Talk';
import { Stock } from '../forage/Stock';
import { Happenings, type Ask } from '../life/happenings';
import { newLife, type Life } from '../life/life';
import { birthSpot } from '../nest/site';
import { newProfile, type Profile } from '../quest/profile';
import type { Command, Obeyed } from '../orders/contract';
import { DEFAULT_SETTINGS, SettingsBox, type WorldSettings } from '../settings';
import { Drowsy } from '../knock/Drowsy';
import { Hers } from '../tame/Hers';
import { WebBook } from '../webs/state';
import { Wilds } from '../wild/Wilds';
import { BEASTS_SEEN, readBeasts } from './beasts';
import { BeastLine } from './BeastLine';
import { WebLine } from './WebLine';
import { packWord, readWord } from './webWords';
import { ClockLine } from './ClockLine';
import type { Identity, LinkState, LinkStatus, RemoteAnt, WorldLink } from './link';
import { GuardLine } from './GuardLine';
import { MateLine } from './MateLine';
import { Others, type Feet } from './Others';
import { OUT_OF_SIGHT, STEPS_PER_CM, copyWirePose, fromWire, newWirePose, readPose, sameWirePose, toWire, type WirePose } from './pose';
import {
  CLAIM_MS, CLOCK, CLOCK_BYTES, CORRECTION, CORRECTION_BYTES, GUARDS_SEEN, MATES_SEEN, PING_MS, PROTOCOL, VIEW, readBars, readHostMessage, readGuards, readMates, readView, viewOf,
  writeClaim, writePing, type HostMessage, type Person, type PhoneMessage, type Regions, type RoomState, type SorryReason, type Trial, type Welcome,
} from './protocol';
import { readSpotOut, sameThing, type ThingState, type WireGoes, type WireHold, type WireSpot } from './things';

/** One try at connecting may take this long. */
const TRY_MS = 8000;
/** The host answers every ping, so this much silence means the connection is dead, whatever the socket says. */
const DEAD_MS = 7000;
/** After the phone wakes up, the connection gets this long to prove it still works. */
const PROVE_MS = 2500;
/** Asleep longer than this and the host has given up on us, or is about to. */
const LONG_SLEEP_MS = 15_000;
/** The first way in: how long to keep trying before telling the player. */
const GIVE_UP_MS = 15_000;
const HELLO_AGAIN_MS = 2000;
/** What she asked for while nobody knew whether the connection still held waits so long for one that does. After that it would only surprise her. */
const WAITS_MS = 5000;
/** And no more than so many of them. */
const MOST_WAITING = 8;
/**
 * What she does by hand, and can be a moment late without being wrong. All else a phone says by itself or again, or it is over by then (a bite), or nobody
 * wants it any more after a moment (a journey).
 * Joshua, 2026-12-31: "Your reserve stomach is empty" sometimes never came.
 */
const BY_HAND: ReadonlySet<Ask['ask']> = new Set<Ask['ask']>(['knock', 'feeds', 'names', 'frees', 'train', 'spend', 'respec', 'equip', 'take', 'rides', 'holds', 'slips', 'bag', 'share', 'shares', 'asks', 'answers', 'recalls']);
const canWait = (ask: Ask): boolean => BY_HAND.has(ask?.ask) && !(ask.ask === 'knock' && ask.does === 'lies');
/** Where she stopped is said again this often after she stops, in case the last word was lost. */
const ECHOES = 2;
const ECHO_MS = 500;

const NO_ANSWER = 'Couldn’t reach the game’s server. Check your connection and try again.';

export interface HostedLinkOptions {
  readonly identity: Identity;
  /** What the room gets if this phone turns out to be creating it. */
  readonly settings: WorldSettings;
  readonly solo: boolean;
  /** A new, unopened wire to the host for every try. */
  readonly dial: () => Transport;
  /** Milliseconds, steady, from anywhere. */
  readonly now: () => number;
  /** 0 ≤ r < 1. Spreads out retries, so phones a server dropped together don't all come back at once. */
  readonly random: () => number;
  /** Playing solo, the host lives in this phone and runs when a frame does. */
  readonly runHost?: (nowMs: number) => void;
  /** Called once when the link is finished with, for whatever reason. */
  readonly onOver?: () => void;
}

type Phase = 'opening' | 'greeting' | 'in' | 'waiting' | 'over';

export class HostedLink implements WorldLink {
  readonly settings: SettingsBox;
  readonly ready: Promise<void>;
  private phase: Phase = 'waiting';
  private wire: Transport | null = null;
  private readonly bornAt: number;
  private phaseAt = 0;
  private retryAt = 0;
  private tries = 0;
  /** We have been let in at least once. */
  private entered = false;
  private ending: LinkState = 'left';
  private words = '';
  private letIn: () => void = () => {};
  private turnAway: (reason: Error) => void = () => {};

  private begin: WorldPoint = birthSpot(0, DEFAULT_SETTINGS.nestDesign);
  stood: WorldLink['stood'] = null;
  me = '';
  regions: Regions = {};
  readonly things = new Map<string, ThingState>();
  /** While they are being told after a welcome: those we knew of that haven't been named yet. */
  private unsaid = new Set<string>();
  life: Life;
  readonly happenings = new Happenings();
  readonly stock = new Stock();
  readonly wild = new Wilds();
  /** Those that are drowsy or asleep (`knock/`). */
  readonly drowsy = new Drowsy(this.wild);
  /** The wild ones that begin to trust her, and all that are hers (`tame/`). */
  readonly hers: Hers;
  readonly webs = new WebBook();
  /** What is stored in the nest she lives in, by its name (`bag/`). */
  readonly stores = new Map<string, readonly Item[]>();
  remains: WorldLink['remains'] = null;
  profile: Profile = newProfile();
  /** Her nestmates (`colony/`). */
  readonly mates: MateLine;
  /** Those who go with her while she is young (`guard/`). */
  readonly guards: GuardLine;
  /** The animals, and who thinks for them (`wild/Herd.ts`). */
  readonly beasts: BeastLine;
  readonly nets: WebLine;
  private readonly hearsLeft = new Set<Parameters<WorldLink['onLeft']>[0]>();
  /** What is said in the room (`chat/`). */
  readonly chat: Talk;
  private readonly wakings = new Set<Parameters<WorldLink['onWake']>[0]>();
  /** Where the host has put her last, as the game knows. */
  private put: WorldPoint | null = null;
  private readonly refusals = new Set<(words: string) => void>();
  private readonly hearsObeyed = new Set<(obeyed: Obeyed) => void>();
  private readonly cants = new Set<(id: AbilityId, words: string) => void>();
  /** She rests, and the host has been told so. */
  private resting = false;
  private readonly heardOfThings = new Set<(thing: ThingState, fresh: boolean) => void>();
  private room: RoomState | null = null;
  private readonly seats = new Map<number, string>();
  private readonly crowd = new Others();
  private readonly corrections = new Set<(pose: AntPose) => void>();
  private refused = 0;
  private askedWhoAt = -Infinity;

  /** What was last reported, and when the next report is due. */
  private readonly told = newWirePose();
  private hasTold = false;
  private echoes = 0;
  private readonly mine = newWirePose();
  private dueAt = 0;
  private correction = 0;

  private beatAt: number;
  private heardAt = 0;
  private pingedAt = -Infinity;
  /** When we last asked for a sign of life. */
  private askedAt = -Infinity;
  /** What she asked for and nobody has been told yet (`ask`), and when that was. */
  private readonly held: { readonly ask: Ask; readonly at: number }[] = [];
  private readonly hostClock = new ClockLine();
  private roundTrip: number | null = null;
  /** The world's age minus our clock: as used, and as last measured. */
  private age = 0;
  private ageWanted = 0;
  private ageAt = 0;
  private bestTrip = Infinity;
  private readonly scratch: WirePose = newWirePose();

  constructor(private readonly options: HostedLinkOptions) {
    this.settings = new SettingsBox(options.settings);
    this.life = newLife('a0', options.identity.kind);
    const line = { alone: options.solo, now: (): number => options.now() - this.bornAt, send: (message: PhoneMessage | Uint8Array): void => { if (this.phase === 'in') this.send(message); } };
    this.mates = new MateLine(line);
    this.guards = new GuardLine(line);
    this.beasts = new BeastLine(line, () => this.hostNow(options.now()), (within, from) => this.isNear(within, from), (id) => this.hers.isWalked(id));
    this.nets = new WebLine((word) => line.send({ kind: 'snare', word: packWord(word) }));
    this.hers = new Hers(line);
    this.chat = new Talk({ now: options.now, isIn: () => this.phase === 'in', send: line.send });
    this.ready = new Promise((resolve, reject) => {
      this.letIn = resolve;
      this.turnAway = reject;
    });
    // Somebody may be watching `status` instead. That's no reason to crash.
    this.ready.catch(() => {});
    this.bornAt = options.now();
    this.beatAt = this.bornAt;
    this.dial(this.bornAt);
  }

  get spawn(): WorldPoint {
    return this.begin;
  }

  get status(): LinkStatus {
    let state: LinkState;
    if (this.phase === 'over') state = this.ending;
    else if (this.options.solo) state = 'solo';
    else if (this.phase === 'in') state = 'online';
    else state = this.entered ? 'reconnecting' : 'connecting';
    return {
      state, players: this.room?.people.length ?? 1, roundTripMs: this.options.solo ? null : this.roundTrip, refused: this.refused,
      words: this.words, mayChangeSettings: this.me !== '' && this.room?.creator === this.me,
    };
  }

  // ---------------------------------------------------------------------------
  // What the game calls
  // ---------------------------------------------------------------------------

  worldMs(): number {
    const now = this.options.now();
    const passed = Math.max(0, now - this.ageAt);
    this.ageAt = now;
    const off = this.ageWanted - this.age;
    // Leans toward the right time instead of jumping, so the clock never runs backwards.
    this.age += Math.abs(off) > 3000 ? off : Math.min(passed * 0.1, Math.max(-passed * 0.1, off));
    return this.entered ? Math.max(0, now + this.age) : 0;
  }

  update(pose: AntPose | null, growth: number): void {
    const now = this.options.now();
    this.options.runHost?.(now);
    this.beat(now);
    // A few milliseconds early is on time: frames don't land exactly on the beat.
    if (this.phase !== 'in' || now < this.dueAt - 4) return;
    if (pose === null || !toWire(pose, growth, this.mine)) return;
    if (this.hasTold && sameWirePose(this.mine, this.told)) {
      if (this.echoes >= ECHOES || now - this.dueAt < ECHO_MS) return;
      this.echoes += 1;
    } else this.echoes = 0;
    this.dueAt = Math.max(now, this.dueAt) + CLAIM_MS;
    copyWirePose(this.told, this.mine);
    this.hasTold = true;
    this.send(writeClaim(this.correction, now - this.bornAt, this.mine));
  }

  get people(): readonly Person[] {
    return this.room?.people ?? NOBODY;
  }

  standsOn(feet: Feet | null): void {
    this.crowd.feet = feet;
    this.mates.standsOn(feet);
    this.guards.standsOn(feet);
  }

  others(): readonly RemoteAnt[] {
    return this.crowd.draw(this.hostNow(this.options.now()));
  }

  matesAbout(): readonly RemoteAnt[] {
    return this.mates.others(this.hostNow(this.options.now()));
  }

  guardsAbout(): readonly RemoteAnt[] {
    return this.guards.others(this.hostNow(this.options.now()));
  }

  /** Is another player so near my ant, or to that place, cm? */
  private isNear(within: number, from?: WorldPoint): boolean {
    const wx = from?.wx ?? this.told.x / STEPS_PER_CM, wz = from?.wz ?? this.told.z / STEPS_PER_CM;
    return this.others().some(({ pose: { at } }) => Math.hypot(at.wx - wx, at.wz - wz) < within);
  }

  onLeft(cb: Parameters<WorldLink['onLeft']>[0]): () => void {
    this.hearsLeft.add(cb);
    return () => {
      this.hearsLeft.delete(cb);
    };
  }

  onCorrection(cb: (pose: AntPose) => void): () => void {
    this.corrections.add(cb);
    return () => {
      this.corrections.delete(cb);
    };
  }

  onThing(cb: (thing: ThingState, fresh: boolean) => void): () => void {
    this.heardOfThings.add(cb);
    return () => {
      this.heardOfThings.delete(cb);
    };
  }

  grab(name: string, hold: WireHold): void {
    if (this.phase === 'in') this.send({ kind: 'grab', name, hold });
    // Nobody to ask: it stays as it is.
    else this.sayThing(this.things.get(name) ?? { name, n: 0 }, true);
  }

  drop(at?: WireSpot, goes?: WireGoes): void {
    if (this.phase === 'in') this.send(at === undefined ? { kind: 'drop' } : { kind: 'drop', at, ...(goes === undefined ? {} : { goes }) });
  }

  /**
   * After the page has stood still for a while (a phone in a pocket) nobody knows yet whether the connection is still one. What went down an old one came to
   * nothing, or the answer to it did. So what she does by hand waits until the host has been heard, or until there is a new one, and then goes once.
   */
  ask(ask: Ask): void {
    if (this.options.solo || !canWait(ask)) {
      if (this.phase === 'in') this.send({ kind: 'ask', ask });
      return;
    }
    const now = this.options.now();
    if (this.phase === 'in' && now - this.beatAt > PING_MS) this.beat(now);
    if (this.isSure) this.send({ kind: 'ask', ask });
    else if (this.entered && this.phase !== 'over' && this.held.length < MOST_WAITING) this.held.push({ ask, at: now });
  }

  /** There is a connection, and nothing says that it may be a dead one. */
  private get isSure(): boolean {
    return this.phase === 'in' && this.askedAt <= this.heardAt;
  }

  /** What has waited goes now, in the order she did it. */
  private sendHeld(now: number): void {
    if (this.held.length === 0 || !this.isSure) return;
    for (const { ask, at } of this.held.splice(0)) if (now - at <= WAITS_MS) this.send({ kind: 'ask', ask });
  }

  rest(on: boolean): void {
    if (on === this.resting) return;
    this.resting = on;
    if (this.phase === 'in') this.send({ kind: 'rest', on });
  }

  tryOut(what: Trial): void {
    if (this.phase === 'in') this.send({ kind: 'try', what });
  }

  onWake(cb: Parameters<WorldLink['onWake']>[0]): () => void {
    this.wakings.add(cb);
    return () => {
      this.wakings.delete(cb);
    };
  }

  onNo(cb: (words: string) => void): () => void {
    this.refusals.add(cb);
    return () => {
      this.refusals.delete(cb);
    };
  }

  order(command: Command): void {
    if (this.phase === 'in') this.send({ kind: 'order', command });
  }

  onObeyed(cb: (obeyed: Obeyed) => void): () => void {
    this.hearsObeyed.add(cb);
    return () => {
      this.hearsObeyed.delete(cb);
    };
  }

  onCant(cb: (id: AbilityId, words: string) => void): () => void {
    this.cants.add(cb);
    return () => {
      this.cants.delete(cb);
    };
  }

  private sendHome(): void {
    for (const name of this.unsaid) this.sayThing({ name, n: 0 }, false);
    this.unsaid.clear();
  }

  private sayThing(thing: ThingState, fresh: boolean): void {
    if (thing.by === undefined && thing.at === undefined && thing.off !== true) this.things.delete(thing.name);
    else this.things.set(thing.name, thing);
    for (const cb of [...this.heardOfThings]) cb(thing, fresh);
  }

  requestSettings(next: Partial<WorldSettings>): void {
    if (this.phase === 'in') this.send({ kind: 'settings', settings: next });
    // Nobody to ask: say the settings again, so a slider goes back to what's true.
    else this.settings.replace(this.settings.now);
  }

  close(): void {
    if (this.phase === 'over') return;
    if (this.phase === 'in') this.send({ kind: 'bye' });
    this.end('left', '');
  }

  // ---------------------------------------------------------------------------
  // Keeping the connection
  // ---------------------------------------------------------------------------

  /** Call at least twice a second for as long as the link is open. */
  beat(now = this.options.now()): void {
    const slept = now - this.beatAt;
    this.beatAt = now;
    switch (this.phase) {
      case 'over':
        return;
      case 'waiting':
        if (now >= this.retryAt) this.dial(now);
        return;
      case 'opening':
        if (now - this.phaseAt > TRY_MS) this.dropped(now);
        return;
      case 'greeting':
        if (now - this.phaseAt > TRY_MS) this.dropped(now);
        else if (now - this.pingedAt > HELLO_AGAIN_MS) this.greet(now);
        return;
      case 'in':
        if (slept > LONG_SLEEP_MS && !this.options.solo) this.redial(now);
        // The page was asleep, so of course nothing was heard. Ask, and give it a moment.
        else if (slept > PING_MS) this.challenge(now);
        else if (this.askedAt > this.heardAt ? now - this.askedAt > PROVE_MS : now - this.heardAt > DEAD_MS) this.redial(now);
        else if (now - this.pingedAt >= PING_MS) this.ping(now);
    }
  }

  private challenge(now: number): void {
    this.askedAt = now;
    this.ping(now);
  }

  /** This connection is no good. Get another at once. */
  private redial(now: number): void {
    this.dropped(now);
    this.retryAt = now;
  }

  /** The page came back, or the network did: don't sit out the rest of a long wait. */
  wake(): void {
    const now = this.options.now();
    if (this.phase === 'waiting') {
      this.tries = 0;
      this.retryAt = now;
    }
    this.beat(now);
    // The phone's clock can stop while it sleeps, so a nap isn't always noticed.
    if (this.phase === 'in' && this.askedAt < now) this.challenge(now);
  }

  private dial(now: number): void {
    this.phase = 'opening';
    this.phaseAt = now;
    let wire: Transport;
    try {
      wire = this.options.dial();
    } catch {
      this.dropped(now);
      return;
    }
    this.wire = wire;
    wire.onMessage((raw) => {
      if (wire === this.wire) this.receive(raw);
    });
    wire.onClose(() => {
      if (wire === this.wire) this.dropped(this.options.now());
    });
    wire.connect().then(
      () => {
        if (wire === this.wire && this.phase === 'opening') this.greet(this.options.now());
      },
      () => {
        if (wire === this.wire) this.dropped(this.options.now());
      },
    );
  }

  private greet(now: number): void {
    if (this.phase === 'opening') this.phaseAt = now;
    this.phase = 'greeting';
    this.pingedAt = now;
    const { identity, settings } = this.options;
    this.send({
      kind: 'hello', protocol: PROTOCOL, player: identity.playerId, name: identity.name, ant: identity.kind, ...(identity.speciesId === undefined ? {} : { speciesId: identity.speciesId }),
      settings, again: this.entered, ...(identity.nest === undefined ? {} : { nest: identity.nest }),
    });
  }

  private ping(now: number): void {
    this.pingedAt = now;
    this.send(writePing(now - this.bornAt));
  }

  private send(message: PhoneMessage | Uint8Array): void {
    if (this.wire?.state === 'open') this.wire.send(message);
  }

  private hangUp(): void {
    const wire = this.wire;
    this.wire = null;
    wire?.disconnect();
  }

  private dropped(now: number): void {
    if (this.phase === 'over') return;
    this.hangUp();
    if (!this.entered && now - this.bornAt > GIVE_UP_MS) {
      this.end('failed', NO_ANSWER);
      return;
    }
    this.phase = 'waiting';
    this.tries += 1;
    this.retryAt = now + backoffDelay(this.tries, this.options.random);
  }

  private end(state: LinkState, words: string): void {
    this.phase = 'over';
    this.ending = state;
    this.words = words;
    this.hangUp();
    this.crowd.setPeople([]);
    this.turnAway(new Error(words));
    this.options.onOver?.();
  }

  // ---------------------------------------------------------------------------
  // What the host says
  // ---------------------------------------------------------------------------

  private receive(raw: unknown): void {
    if (this.phase !== 'in' && this.phase !== 'greeting') return;
    const now = this.options.now();
    this.heardAt = now;
    if (raw instanceof Uint8Array) {
      if (this.phase === 'in' && raw.byteLength > 0) this.onBytes(raw, now);
    } else {
      const message = readHostMessage(raw);
      if (message !== null) this.onMessage(message, now);
    }
    this.sendHeld(now);
  }

  private onMessage(message: HostMessage, now: number): void {
    switch (message.kind) {
      case 'welcome':
        this.onWelcome(message, now);
        return;
      case 'room':
        this.onRoom(message.room);
        return;
      case 'regions':
        this.regions = message.regions;
        return;
      case 'thing':
        this.unsaid.delete(message.thing.name);
        this.sayThing(message.thing, true);
        return;
      case 'things': {
        // What we knew before and isn't said again has gone home meanwhile.
        if (message.first) this.unsaid = new Set(this.things.keys());
        for (const t of message.things) {
          const known = this.things.get(t.name);
          this.unsaid.delete(t.name);
          // It costs something to work out where a thing lies.
          if (known === undefined || !sameThing(known, t)) this.sayThing(t, false);
        }
        if (message.last) this.sendHome();
        return;
      }
      case 'life':
        this.life = message.life;
        return;
      case 'wake':
        // The same one twice: ours crossed with the host's on the way.
        if (message.correction === this.correction) return;
        // What is said from now on is about where she is now.
        this.correction = message.correction;
        this.hasTold = false;
        this.dueAt = now;
        this.isPut(world(message.at.wx, message.at.wz), message.by === 'travel', message.stood);
        return;
      case 'profile':
        this.profile = message.profile;
        return;
      case 'no':
        for (const cb of [...this.refusals]) cb(message.words);
        return;
      case 'cant':
        for (const cb of [...this.cants]) cb(message.id, message.words);
        return;
      case 'happened':
        this.happenings.tell(message.happened);
        return;
      case 'sources':
        for (const s of message.sources) this.stock.put(s);
        return;
      case 'source':
        this.stock.put(message.source);
        return;
      case 'wild':
        for (const s of message.seats) this.wild.put(s);
        return;
      case 'drowsy':
        for (const d of message.drowsy) this.drowsy.put(d);
        for (const name of message.gone ?? []) this.drowsy.over(name);
        return;
      case 'trusts':
        this.hers.trusts(message.trusts);
        return;
      case 'hers':
        this.hers.hears(message.hers, message.gone);
        return;
      case 'lent':
        this.hers.lends(message.lent, message.gone);
        return;
      case 'asked':
        this.hers.asks(message.asked);
        return;
      case 'stored':
        this.stores.set(message.nest, message.bag);
        return;
      case 'web':
        this.webs.put(message.web);
        return;
      case 'mates':
      case 'called':
      case 'answer':
        this.mates.hear(message);
        return;
      case 'obeyed':
        for (const cb of [...this.hearsObeyed]) cb(message.obeyed);
        return;
      case 'guards':
        this.guards.hear(message.guards);
        return;
      case 'own':
        this.beasts.owned(message.own);
        return;
      case 'rides':
        this.beasts.rides(message.who, message.now);
        return;
      case 'stands':
        this.beasts.stands(message.who, message.now, this.worldMs());
        return;
      case 'hangs':
        this.beasts.hangs(message.who, message.on);
        return;
      case 'flung':
        this.beasts.flung(message);
        return;
      case 'bit':
        this.beasts.bit(message);
        return;
      case 'snare': {
        // Of one web there is more to say at once than any phone may.
        const word = readWord(message.word, 16);
        if (word !== null) this.nets.hear(word);
        return;
      }
      case 'left':
        for (const cb of [...this.hearsLeft]) cb(message);
        return;
      case 'said':
        this.chat.hear(message.lines, message.before === true);
        return;
      case 'unsaid':
        this.chat.refused(message.words, message.text);
        return;
      case 'sorry':
        this.end(ENDINGS[message.why] ?? 'failed', message.words !== '' ? message.words : NO_ANSWER);
    }
  }

  private isPut(at: WorldPoint, travelled: boolean, stood?: WireSpot): void {
    this.put = at;
    for (const cb of [...this.wakings]) cb(at, travelled, stood === undefined ? null : readSpotOut(stood));
  }

  private onWelcome(m: Welcome, now: number): void {
    if (this.phase === 'in') return;
    // Half the time since our hello is the best guess at how old this is.
    const trip = Math.max(0, now - this.pingedAt);
    this.phase = 'in';
    this.tries = 0;
    this.correction = 0;
    this.hasTold = false;
    this.dueAt = now;
    this.hostClock.reset();
    this.hostClock.hear(m.hostMs, now);
    this.bestTrip = Infinity;
    this.onAge(m.worldMs, trip, now);
    this.me = m.you;
    // She woke, or came to the end of a journey, while nobody could tell us.
    const woke = this.entered && this.life.health <= 0 && m.life.health > 0;
    const travelled = this.entered && m.travelled === true && (this.put?.wx !== m.at.wx || this.put.wz !== m.at.wz);
    this.life = m.life;
    this.profile = m.profile;
    this.stock.clear();
    this.wild.clear();
    this.hers.clear();
    this.drowsy.clear();
    this.webs.clear();
    this.onRoom(m.room);
    if (m.moved === 0) {
      this.unsaid = new Set(this.things.keys());
      this.sendHome();
    }
    this.crowd.restart(this.hostNow(now));
    this.mates.welcomed(this.hostNow(now));
    this.guards.welcomed(this.hostNow(now));
    this.beasts.welcomed(m.alone !== true);
    this.nets.welcomed(m.alone !== true);
    this.chat.welcomed();
    this.ping(now);
    // The host takes everyone who comes in to be up and about.
    if (this.resting) this.send({ kind: 'rest', on: true });
    if (woke || travelled) this.isPut(world(m.at.wx, m.at.wz), !woke, travelled ? m.stood : undefined);
    if (this.entered) return;
    this.entered = true;
    this.age = this.ageWanted;
    this.ageAt = now;
    this.begin = world(m.at.wx, m.at.wz);
    this.stood = m.stood === undefined ? null : readSpotOut(m.stood);
    this.remains = m.remains ?? null;
    this.letIn();
  }

  private onRoom(room: RoomState): void {
    this.room = room;
    this.regions = room.regions ?? this.regions;
    this.seats.clear();
    for (const p of room.people) this.seats.set(p.seat, p.id);
    this.crowd.setPeople(room.people.filter((p) => p.id !== this.me));
    this.settings.replace(room.settings);
  }

  private onBytes(bytes: Uint8Array, now: number): void {
    const view = viewOf(bytes);
    switch (bytes[0]) {
      case VIEW: {
        if (bytes.byteLength < 5) return;
        this.hostClock.hear(view.getUint32(1, true), now);
        const hostNow = this.hostNow(now);
        readView(view, this.scratch, (seat, stamp, pose) => {
          const id = this.seats.get(seat);
          if (id === undefined) this.askWho(now);
          else if (pose.mode === OUT_OF_SIGHT) this.crowd.lose(id);
          else this.crowd.hear(id, stamp, pose, hostNow);
        });
        return;
      }
      case MATES_SEEN: {
        const said = readMates(bytes);
        if (said === null) return;
        this.mates.seen(said.nest, said.ms, said.mates, this.hostNow(now));
        return;
      }
      case GUARDS_SEEN: {
        const said = readGuards(bytes);
        if (said?.owner != null) this.guards.seen(said.owner, said.ms, said.guards, this.hostNow(now));
        return;
      }
      case BEASTS_SEEN: {
        const said = readBeasts(bytes);
        if (said !== null) this.beasts.seen(said.ms, said.all);
        return;
      }
      case CLOCK: {
        if (bytes.byteLength !== CLOCK_BYTES) return;
        const trip = Math.max(0, now - this.bornAt - view.getUint32(1, true));
        this.roundTrip = this.roundTrip === null ? trip : this.roundTrip + (trip - this.roundTrip) * 0.3;
        this.hostClock.hear(view.getUint32(5, true), now);
        this.onAge(view.getFloat64(9, true), trip, now);
        this.life = { ...this.life, ...readBars(view) };
        // A change of people or settings passed us by.
        if (this.room !== null && view.getUint16(17, true) !== this.room.version) this.askWho(now);
        return;
      }
      case CORRECTION: {
        if (bytes.byteLength !== CORRECTION_BYTES) return;
        // The same one twice: ours crossed with the host's on the way.
        if (bytes[1] === this.correction) return;
        this.correction = bytes[1];
        this.refused += 1;
        this.hasTold = false;
        this.dueAt = now;
        const truth = fromWire(readPose(view, 2, this.scratch));
        for (const cb of [...this.corrections]) cb(truth);
      }
    }
  }

  /** A quick trip says the time best. Slower ones only count once the best is getting old. */
  private onAge(worldMs: number, trip: number, now: number): void {
    this.bestTrip = Math.min(this.bestTrip * 1.1 + 1, 60_000);
    if (trip > this.bestTrip) return;
    this.bestTrip = trip;
    this.ageWanted = worldMs + trip / 2 - now;
  }

  private askWho(now: number): void {
    if (now - this.askedWhoAt < 1000) return;
    this.askedWhoAt = now;
    this.send({ kind: 'who' });
  }

  private hostNow(now: number): number {
    return this.hostClock.toTheirs(now);
  }
}

const NOBODY: readonly Person[] = Object.freeze([]);
const ENDINGS: Readonly<Record<SorryReason, LinkState>> = Object.freeze({
  full: 'full', version: 'failed', gone: 'failed', rubbish: 'failed', replaced: 'left',
});
