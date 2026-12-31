/**
 * WEBS IN A ROOM, ON THE HOST: what is so just now in each web somebody is near, and who may say so (`net/webWords.ts`, docs/ARCHITECTURE.md, "Webs in a room").
 *
 *   WHO HANGS THERE    says the phone that walks her: a player's own, her guardians', a nest's, or, of a fly or an aphid, whichever thinks for that (`wild/Herd.ts`)
 *   WHAT IS PUT BY     says whoever thinks for its spider. Where nobody does it is as it was said first
 *   BITES AND PULLS    anybody near may say, for anybody can bite somebody free. They add up
 *   SILK               only whoever thinks for the spider throws
 *
 * Nothing of this is saved: what is torn is (`state.ts`), and whoever hangs there says so again when the server was away. A web nobody has been near for a while is as the clockwork has it.
 *
 * Pure. The server runs this file.
 */
import { NO_WORD, saysNothing, type WebWord } from '../net/webWords';
import type { Vec3 } from '../vec';
import type { HeldThere } from './snare';
import { whatOf } from './larder';

/** ms: so long it is remembered what hung there when nobody is near. As long as a phone remembers it by itself (`Snares.ts`). */
const REMEMBERED = 600_000;
/** So many webs. And no thread is through by being added up here: that says whoever has torn it. */
const MOST = 200, NEARLY = 0.999;

export interface Net {
  readonly web: string;
  mid: Vec3;
  /** Who hangs there, and which player's phone says so. */
  readonly held: Map<string, { readonly by: string; readonly how: HeldThere }>;
  keeps: readonly HeldThere[] | null;
  readonly wear: Map<number, number>;
  /** When anybody was near it last, ms. */
  at: number;
}

export interface Teller {
  /** Her id as a player. */
  readonly id: string;
  /** Does her phone walk this one? */
  readonly walks: (who: string) => boolean;
  /** Whose phone thinks for the spider of that web, or null: nobody's. */
  readonly spider: string | null;
}

export class SharedWebs {
  private readonly all = new Map<string, Net>();

  values(): IterableIterator<Net> {
    return this.all.values();
  }

  has(web: string): boolean {
    return this.all.has(web);
  }

  /** Where she hangs in one of them, by what her own phone has said, cm. Null: in none. */
  hangsAt(who: string): Vec3 | null {
    for (const { held } of this.all.values()) {
      const how = held.get(who)?.how;
      if (how !== undefined && how.hangs) return how.at;
    }
    return null;
  }

  /** From now on there is something to say of that one. */
  opens({ web, mid }: Pick<WebWord, 'web' | 'mid'>, nowMs: number): Net {
    const { all } = this, net: Net = { web, mid, held: new Map(), keeps: null, wear: new Map(), at: nowMs };
    all.set(web, net);
    if (all.size > MOST) all.delete(all.keys().next().value as string);
    return net;
  }

  /** A phone has said something of a web. What of it the others have to hear, or null: nothing. */
  hears(word: WebWord, { id, walks, spider }: Teller, nowMs: number): WebWord | null {
    const net = this.all.get(word.web) ?? this.opens(word, nowMs);
    net.at = nowMs;
    const held = word.held.filter(({ who }) => walks(who)), free = word.free.filter((who) => net.held.get(who)?.by === id), keeps = word.keeps !== undefined && (spider === id || (spider === null && net.keeps === null)) ? word.keeps : undefined;
    for (const how of held) net.held.set(how.who, { by: id, how });
    for (const who of free) net.held.delete(who);
    if (keeps !== undefined) net.keeps = keeps;
    for (const [thread, by] of word.wear) net.wear.set(thread, Math.min(NEARLY, (net.wear.get(thread) ?? 0) + by));
    const out: WebWord = { web: word.web, mid: word.mid, held, free, ...(keeps === undefined ? {} : { keeps }), wear: word.wear, silk: word.silk, shakes: word.shakes, winds: spider === id ? word.winds : [], whole: false };
    return saysNothing(out) ? null : out;
  }

  /** All there is to say of it. */
  whole({ web, mid, held, keeps, wear }: Net): WebWord {
    return { ...NO_WORD, web, mid, held: [...held.values()].map(({ how }) => how), ...(keeps === null ? {} : { keeps }), wear: [...wear], whole: true };
  }

  /** Those threads are torn: how far they were through is nothing to anybody any more. */
  torn(web: string, threads: readonly number[]): void {
    const wear = this.all.get(web)?.wear;
    if (wear !== undefined) for (const thread of threads) wear.delete(thread);
  }

  /** Somebody has bitten that loose, and has it. */
  stolen(web: string, what: string): void {
    const net = this.all.get(web), i = net?.keeps?.findIndex(({ who }) => whatOf(who) === what) ?? -1;
    if (net !== undefined && net.keeps !== null && i >= 0) net.keeps = net.keeps.filter((_, k) => k !== i);
  }

  /** Her phone is gone, and whoever it walked. Or, `alone`, only she is somewhere else, home or on a journey. What the others near those webs have to hear. */
  leaves(id: string, alone = false): readonly WebWord[] {
    return [...this.all.values()].flatMap((net) => {
      const free = [...net.held].filter(([who, { by }]) => (alone ? who === id : by === id)).map(([who]) => who);
      for (const who of free) net.held.delete(who);
      return free.length === 0 ? [] : [{ ...NO_WORD, web: net.web, mid: net.mid, free }];
    });
  }

  /** Another spider lives there, or none: it is another web. */
  over(web: string): void {
    this.all.delete(web);
  }

  /** Now and then. `isNear`: is anybody near that one? */
  step(nowMs: number, isNear: (net: Net) => boolean): void {
    for (const net of this.all.values()) {
      if (isNear(net)) net.at = nowMs;
      else if (nowMs - net.at > REMEMBERED) this.all.delete(net.web);
    }
  }
}

/** Where a web is over the ground, cm. */
export const farFrom = ({ mid }: Pick<Net, 'mid'>, x: number, z: number): number => Math.hypot(mid.x - x, mid.z - z);
