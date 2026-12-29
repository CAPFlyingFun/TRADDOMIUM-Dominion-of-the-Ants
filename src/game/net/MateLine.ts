/**
 * NESTMATES, FROM THE PHONE'S SIDE of the wire (`colony/`): the offer to walk them, how the host says it is with those this
 * phone walks, what they do and where they are, all of them over the one link their player has. And, of those another phone
 * walks, where they are to be drawn.
 *
 * Twelve links of their own would each hear all there is to hear, and work it out twelve times.
 *
 * Pure.
 */
import { matePartsOf, mateName, QUIET, folkOf, type Call, type CallNow, type MateReport, type MateState } from '../colony/contract';
import type { Ask } from '../life/happenings';
import { grownLife, type Life } from '../life/life';
import type { Vec3 } from '../vec';
import type { RemoteAnt } from './link';
import { Others, type Feet } from './Others';
import { copyWirePose, newWirePose, sameWirePose, type WirePose } from './pose';
import { MATES, writeMates, type HostMessage, type PhoneMessage } from './protocol';
import type { Told } from '../orders/contract';
import type { WireGoes, WireHold, WireSpot } from './things';

/** Where they are is told this often, ms, when others may be looking, and in a world of one's own, where it is only written down. */
const TOLD_MS = 100, ALONE_MS = 1_000;
/** Their colour on the screen, where names are shown. */
export const MATE_COLOUR = '#d9b08c';

/** The nest whose ants this phone walks. */
export interface Walks {
  readonly nest: string;
  /** How long ago anybody last did, seconds of the world's age, or null: nobody ever has. */
  readonly since: number | null;
  /** How it was with them then. */
  readonly mates: readonly MateState[];
}

export interface MateLineOptions {
  readonly send: (message: PhoneMessage | Uint8Array) => void;
  readonly alone: boolean;
  /** This phone's own clock, ms, as in everything else it says. */
  readonly now: () => number;
}

export class MateLine {
  /** Another object each time the host says that this phone walks them, or null. */
  walks: Walks | null = null;
  /** What has come of the last call. */
  callNow: CallNow = QUIET;
  private offered: string | null = null;
  private readonly lives = new Map<string, Life>();
  /** All of them as they were told, by number, until this phone begins. */
  private readonly heard = new Map<number, MateState>();
  private readonly told = new Map<number, { readonly pose: WirePose; doing: string }>();
  private toldAt = -Infinity;
  private readonly ears = new Set<(call: Call) => void>();
  private readonly crowd = new Others();
  private crowdOf: string | null = null;

  private readonly orders = new Map<string, Told>();

  constructor(private readonly options: MateLineOptions) {}

  // ---- Walking them ------------------------------------------------------------------

  /** This nest is dug here, and this phone could walk its ants. Null: none is. */
  offer(nest: string | null): void {
    if (nest === this.offered) return;
    this.offered = nest;
    // Those who came to her stay behind in their nest, and there is nobody left to say that it is over.
    if (this.walks !== null) this.callNow = QUIET;
    this.walks = null;
    this.heard.clear();
    this.options.send({ kind: 'walks', nest });
  }

  /** Let in, for the first time or again: the host has to be told anew. */
  welcomed(hostNow: number): void {
    this.walks = null;
    this.heard.clear();
    this.crowd.restart(hostNow);
    if (this.offered !== null) this.options.send({ kind: 'walks', nest: this.offered });
  }

  /** How it is with one of those this phone walks, as the host last had it. */
  lifeOf(who: string): Life {
    const known = this.lives.get(who), parts = matePartsOf(who);
    if (known !== undefined) return known;
    return grownLife(who, parts?.kind ?? 'worker', null, parts?.nest ?? null);
  }

  /** The same, or null: the host has told this phone nothing of her. For whoever says how it is with her, and mustn't make it up. */
  knownOf(who: string): Life | null {
    return this.lives.get(who) ?? null;
  }

  /** What a player has told one of those this phone walks, or null. */
  toldOf(who: string): Told | null {
    return this.orders.get(who) ?? null;
  }

  /** She has done it. */
  done(who: string, no: number, strays = false): void {
    this.options.send({ kind: 'done', who, no, ...(strays ? { strays: true as const } : {}) });
  }

  /** Where they are and what they are at. Called every frame; only what has changed is sent, and only now and then. */
  tell(reports: readonly MateReport[]): void {
    const { walks, options: { alone, send } } = this, now = this.options.now();
    if (walks === null || now - this.toldAt < (alone ? ALONE_MS : TOLD_MS)) return;
    const news = reports.filter(({ n, doing, pose }) => {
      const last = this.told.get(n);
      return last === undefined || last.doing !== doing || !sameWirePose(last.pose, pose);
    });
    if (news.length === 0) return;
    this.toldAt = now;
    for (const { n, doing, pose } of news) {
      const last = this.told.get(n) ?? { pose: newWirePose(), doing };
      copyWirePose(last.pose, pose);
      last.doing = doing;
      this.told.set(n, last);
    }
    send(writeMates(MATES, walks.nest, now, news));
  }

  /** Where she is, for the host, before something that goes by it. */
  tellNow(reports: readonly MateReport[]): void {
    if (this.walks !== null && reports.length > 0) this.options.send(writeMates(MATES, this.walks.nest, this.options.now(), reports));
  }

  grab(who: string, name: string, hold: WireHold): void {
    this.options.send({ kind: 'for', who, does: { kind: 'grab', name, hold } });
  }

  drop(who: string, at?: WireSpot, goes?: WireGoes): void {
    this.options.send({ kind: 'for', who, does: at === undefined ? { kind: 'drop' } : { kind: 'drop', at, ...(goes === undefined ? {} : { goes }) } });
  }

  ask(who: string, ask: Ask): void {
    this.options.send({ kind: 'for', who, does: { kind: 'ask', ask } });
  }

  // ---- Calls -------------------------------------------------------------------------

  /** My ant calls for help. What comes of it shows in `callNow`. */
  call(at: Vec3, about: string): void {
    this.options.send({ kind: 'call', at, about });
  }

  /** Somebody has called those this phone walks. */
  onCalled(cb: (call: Call) => void): () => void {
    this.ears.add(cb);
    return () => {
      this.ears.delete(cb);
    };
  }

  /** What has come of it. */
  answer(to: string, now: CallNow): void {
    this.options.send({ kind: 'answer', to, now });
  }

  // ---- What the host says ------------------------------------------------------------

  hear(message: Extract<HostMessage, { kind: 'mates' | 'called' | 'answer' }>): void {
    if (message.kind === 'called') {
      for (const cb of [...this.ears]) cb(message.call);
      return;
    }
    if (message.kind === 'answer') {
      this.callNow = message.now;
      return;
    }
    const { nest, begins, over, mates } = message;
    if (over === true) {
      if (this.walks?.nest === nest) this.walks = null;
      return;
    }
    for (const m of mates) {
      const who = mateName(nest, m.n);
      this.lives.set(who, m.life);
      if (m.told === undefined) this.orders.delete(who);
      else this.orders.set(who, m.told);
    }
    // It was asked about a nest that isn't dug here any more.
    if (nest !== this.offered) return;
    if (this.walks === null) for (const m of mates) this.heard.set(m.n, m);
    if (begins === undefined) return;
    this.told.clear();
    this.toldAt = -Infinity;
    this.crowd.setPeople([]);
    this.crowdOf = null;
    this.walks = { nest, since: begins < 0 ? null : begins / 1000, mates: [...this.heard.values()] };
    this.heard.clear();
  }

  // ---- Those another phone walks -----------------------------------------------------

  seen(nest: string, stampMs: number, mates: readonly MateReport[], hostNow: number): void {
    if (this.walks?.nest === nest) return;
    if (this.crowdOf !== nest) {
      this.crowdOf = nest;
      this.crowd.setPeople(folkOf(nest).kinds.map((ant, i) => ({ id: mateName(nest, i + 1), name: 'Nestmate', ant, color: MATE_COLOUR })));
    }
    for (const { n, pose } of mates) this.crowd.hear(mateName(nest, n), stampMs, pose, hostNow);
  }

  /** What they stand on here. */
  standsOn(feet: Feet | null): void {
    this.crowd.feet = feet;
  }

  /** Where they are to be drawn. The same list every time. */
  others(hostNow: number): readonly RemoteAnt[] {
    return this.crowdOf === null ? NOBODY : this.crowd.draw(hostNow);
  }
}

const NOBODY: readonly RemoteAnt[] = Object.freeze([]);
