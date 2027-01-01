/**
 * WHO THINKS FOR WHICH ANIMAL in a room, and where each of them is: the host's book of it (docs/ARCHITECTURE.md, "Wild animals in a room"). The host doesn't know the ground, so it can walk nobody. For every animal that is awake exactly one
 * phone does, and says where it is (`net/beasts.ts`). All others see it as that phone has it.
 *
 *   FIRST COME       whoever speaks of an animal first that nobody walks has it from then on. Whoever speaks of one that somebody else walks is told how it really is with it, and lets go
 *   SHE FIGHTS IT    a worm goes by the fight of whoever bites it first (`Walked.wants`), whoever thought for it until then
 *   IT GOES ON       when that phone says it lets go, is gone, or has said nothing of it for a while (`SILENT`). Then it is free, those near hear so, and again the first has it. It goes on from where it was
 *   WHOEVER IS NEAR  that phone knows the ground only near its own ant. So when another player is much nearer to an animal than the one who walks it, it is handed on to her, but not while it is after somebody else
 *   IS IT BELIEVED   it has to be alive and to live there, and nobody walks one farther off than she can see. One that was suddenly somewhere else strikes nobody for a moment (`mayStrike`)
 *
 * One that is somebody's own is walked by her phone and by no other, as long as she is near it. What she has left behind waits there, and is for whoever is near to walk (`own/Waiting.ts`).
 *
 * Pure. The server runs this file.
 */
import type { Walked } from '../net/beasts';
import { STEPS_PER_CM } from '../net/pose';
import { isOwnName } from '../tame/contract';
import type { Vec3 } from '../vec';

/** ms without a word until somebody else may have it. Its phone speaks of it once a second at the least. And ms until nobody remembers where it was. */
export const SILENT = 3_000, FORGOTTEN = 60_000;
/** cm: nobody walks one that is farther from her than this. */
export const WALKED_WITHIN = 1_000;
/** cm/s, and cm besides: no animal gets on faster than this. ms: one that did strikes nobody for so long. */
const FASTEST = 90, SPARE = 12, STUNNED = 1_000;
/** Handed on: she who walks it is at least so far from it, cm, and another no farther than so much of that. It is hers to take for so long, ms, and it isn't handed on again so soon. */
const FAR = 90, NEARER = 0.4, OFFERED = 1_500, KEEPS = 4_000;

/** Somebody who could walk one: a player with a phone. */
export interface Near {
  readonly id: string;
  /** cm */
  readonly x: number;
  readonly z: number;
  /** Somewhere else she is as well, cm: where the animal is that she goes about as. Left out, or null: nowhere. */
  readonly also?: { readonly x: number; readonly z: number } | null;
}
/** cm from there to her, or to the animal she goes about as, whichever is nearer. */
const fromHer = ({ x, z, also }: Near, px: number, pz: number): number => Math.min(Math.hypot(px - x, pz - z), also == null ? Infinity : Math.hypot(px - also.x, pz - also.z));

export interface One {
  now: Walked;
  /** Whose phone thinks for it, by her id, or null: nobody's. */
  by: string | null;
  /** When it was spoken of last, and when what was said was so, ms of the host. */
  heardAt: number;
  stamp: number;
  /** Goes up with everything new that is said of it. */
  version: number;
  /** Until then nobody but this one may have it. */
  offered: { readonly to: string; readonly until: number } | null;
  since: number;
  stunned: number;
}

const placeOf = ({ x, height, z }: Walked): Vec3 => ({ x: x / STEPS_PER_CM, y: height / STEPS_PER_CM, z: z / STEPS_PER_CM });
const same = (a: Walked, b: Walked): boolean => a.x === b.x && a.z === b.z && a.height === b.height && a.turn === b.turn && a.speed === b.speed && a.act === b.act && a.after === b.after && a.holds === b.holds && a.free === b.free && a.inWeb === b.inWeb && a.under === b.under && a.limp === b.limp && a.wants === b.wants && a.weary === b.weary && a.spins === b.spins && a.carries?.name === b.carries?.name && a.line?.join() === b.line?.join() && b.since >= a.since;

export class Herd {
  private readonly all = new Map<string, One>();
  private versions = 0;

  get size(): number {
    return this.all.size;
  }

  values(): IterableIterator<One> {
    return this.all.values();
  }

  find(name: string): One | undefined {
    return this.all.get(name);
  }

  /** Whose phone thinks for it, or null: nobody's just now. */
  walkerOf(name: string): string | null {
    return this.all.get(name)?.by ?? null;
  }

  /** Where it is, cm: x = wx, y = height, z = wz. Null: nobody has said. */
  placeOf(name: string): Vec3 | null {
    const one = this.all.get(name);
    return one === undefined ? null : placeOf(one.now);
  }

  mayStrike(name: string, nowMs: number): boolean {
    const one = this.all.get(name);
    return one !== undefined && nowMs >= one.stunned;
  }

  /**
   * What a phone says of those it walks. `mayBe`: can this one be there at all? Asked once, when somebody begins with it.
   * `owns`: it is hers, or she leads it, and then hers is the word that counts, whoever has walked it while she was away.
   * `news`: what the others have to hear. `not`: those that aren't hers to walk, as they really are.
   */
  report(her: Near, said: readonly Walked[], stamp: number, nowMs: number, mayBe: (w: Walked) => boolean, owns: (name: string) => boolean = () => false): { readonly news: readonly One[]; readonly not: readonly One[] } {
    const news: One[] = [], not: One[] = [];
    for (const w of said) {
      const was = this.all.get(w.name), isHers = was?.by === her.id, isAway = fromHer(her, w.x / STEPS_PER_CM, w.z / STEPS_PER_CM) > WALKED_WITHIN;
      if (w.free || isAway) {
        if (was !== undefined && isHers) {
          this.frees(was, isAway ? was.now : w);
          news.push(was);
        }
        continue;
      }
      if (was !== undefined && !isHers && !(w.wants && !was.now.wants) && !(was.by !== null && owns(w.name)) && (was.by !== null || (was.offered !== null && was.offered.to !== her.id && nowMs < was.offered.until))) {
        not.push(was);
        continue;
      }
      if (!isHers && !mayBe(w)) continue;
      const one: One = was ?? { now: w, by: her.id, heardAt: nowMs, stamp, version: 0, offered: null, since: nowMs, stunned: 0 };
      if (was === undefined) this.all.set(w.name, one);
      else {
        const far = Math.hypot(w.x - was.now.x, w.height - was.now.height, w.z - was.now.z) / STEPS_PER_CM;
        if (far > SPARE + (FASTEST * Math.max(0, nowMs - was.heardAt)) / 1000) one.stunned = nowMs + STUNNED;
      }
      const isNew = was === undefined || !isHers || !same(was.now, w);
      if (!isHers) one.since = nowMs;
      one.by = her.id;
      one.offered = null;
      one.now = w;
      one.heardAt = nowMs;
      one.stamp = Math.max(one.stamp + (was === undefined ? 0 : 1), stamp);
      if (isNew) one.version = this.versions += 1;
      // Those who see it stand there want to know now and then that somebody still thinks for it.
      news.push(one);
    }
    return { news, not };
  }

  private frees(one: One, now: Walked): void {
    one.by = null;
    one.now = { ...now, free: true, holds: false, after: null, speed: 0, wants: false, spins: undefined, carries: undefined, line: undefined };
    one.version = this.versions += 1;
  }

  /** Another phone is to walk it from now on (`own/Lender.ts`): it is free until that one speaks of it. Null: nobody has walked it. */
  hands(name: string): One | null {
    const one = this.all.get(name);
    if (one === undefined) return null;
    this.frees(one, one.now);
    return one;
  }

  /** One that nobody walks is there, and lies or stands so. */
  lies(now: Walked): One {
    const one: One = { now, by: null, heardAt: 0, stamp: 0, version: (this.versions += 1), offered: null, since: 0, stunned: 0 };
    this.all.set(now.name, one);
    return one;
  }

  /** She is gone, and thinks for nobody any more. Those that are free now. */
  leaves(id: string): readonly One[] {
    const free = [...this.all.values()].filter(({ by }) => by === id);
    for (const one of free) this.frees(one, one.now);
    return free;
  }

  /** It is dead, or somebody's own, or let go of for good. */
  over(name: string): void {
    this.all.delete(name);
  }

  /** Now and then: those nobody has said anything of for too long are free, and those another player is much nearer to are handed on. All of them, for whoever is near to hear. `waits`: this one is there though nobody has said anything of it for long. */
  step(nowMs: number, players: readonly Near[], waits: (name: string) => boolean = () => false): readonly One[] {
    const free: One[] = [];
    for (const [name, one] of this.all) {
      const { by, heardAt, since, now } = one, silent = nowMs - heardAt;
      if (silent > FORGOTTEN && !waits(name)) this.all.delete(name);
      if (by === null) continue;
      if (silent > SILENT) {
        this.frees(one, now);
        free.push(one);
        continue;
      }
      if (players.length < 2 || nowMs - since < KEEPS || isOwnName(name)) continue;
      const { x, z } = placeOf(now), from = (p: Near): number => fromHer(p, x, z), walker = players.find(({ id }) => id === by), far = walker === undefined ? Infinity : from(walker);
      if (far < FAR) continue;
      let next: Near | null = null, least = far * NEARER;
      for (const p of players) if (p.id !== by && from(p) < least) {
        least = from(p);
        next = p;
      }
      // Whoever is just being hunted keeps it on the phone it is hunted by: it would forget her.
      if (next === null || (now.after !== null && now.after !== next.id)) continue;
      this.frees(one, now);
      one.offered = { to: next.id, until: nowMs + OFFERED };
      free.push(one);
    }
    return free;
  }
}
