/**
 * WHO KEEPS THE NESTMATES: the host's part of a colony (`contract.ts`). Who there is in a nest, how it is with each of them, what
 * she is at and where she was last. There is one dozen to a nest, whoever asks and however often (or whoever else lives there:
 * `folkOf`).
 *
 * WHO WALKS THEM. A phone that has a nest dug near its ant offers to (`offer`). The first who does walks them; the others wait, and
 * when that phone goes elsewhere, leaves or falls silent the next one takes over where they stand. With nobody near, nobody
 * walks and no time goes by for them: whoever comes next puts them where their day has brought them by then (`mind.ts`).
 *
 * NOBODY STARVES IN A COLONY: they feed one another from mouth to mouth, so their bars never go below `least`.
 *
 * HOW MUCH THEY TAKE has an end. From a drop or a plant no more than leaves half of it, which is for the host to see to
 * (`leavesOf`), and no more than `takes.seeds` seeds lie in the store that they brought: then the oldest goes, and falls again
 * where it grew. So there is always enough left round the nest for a hatchling to find.
 *
 * Pure. The server runs this file.
 */
import { world } from '../../engine/world/coords';
import { sprintSpeedOf, type AntKindId } from '../ants/kinds';
import { REPOSES } from '../ants/repose';
import type { Kept, Keeper } from '../life/Keeper';
import { FOODS, foodOf } from '../forage/foods';
import { grownLife, keptLife, type Life } from '../life/life';
import { sortOf } from '../life/names';
import { siteOf } from '../nest/catalog';
import { copyWirePose, newWirePose, STEPS_PER_CM, type WirePose } from '../net/pose';
import type { HostMessage } from '../net/protocol';
import type { Told } from '../orders/contract';
import type { WorldSettings } from '../settings';
import { addressOf } from '../ground/thingName';
import { folkOf, mateName, matePartsOf, type Activity, type MateReport, type MateState } from './contract';
import { COLONY_NUMBERS } from './mind';
import { readMate } from './readMate';

const { needs, takes } = COLONY_NUMBERS;
/** So many nests are remembered. Then the one that was walked longest ago has a colony that knows nothing of anybody. */
export const MOST_HOUSES = 12;
/** How it is with them is told to whoever walks them this often, ms, whether anything has happened or not. */
const TELL_MS = 8_000;
/** Of how many at once: a message has to stay short. */
const AT_ONCE = 4;
/** Slack on how far they may have gone since the last word of them, s, and on their speed. Nobody checks that in a world of one's own. */
const SAVED_S = 1.5, SLACK = 1.25;

/** One of them. */
export interface Mate extends Kept {
  readonly ant: AntKindId;
  readonly nest: string;
  readonly n: number;
  doing: Activity;
  readonly pose: WirePose;
  /** Where her feet last touched something. */
  readonly footing: WirePose;
  /** Somebody has said where she is. */
  placed: boolean;
  holding: string | null;
  laid: string | null;
  /** What a player has told her to do. It isn't written down: when the world is opened again she goes about her own day. */
  told: Told | null;
}

/** What is written down of a nest. */
export interface HouseSave {
  readonly nest: string;
  /** How old the world was when they were last walked, ms. */
  readonly at: number;
  /** The seeds in the store that they brought, the oldest first. */
  readonly brought: readonly string[];
  readonly mates: readonly MateState[];
}

interface House<W> {
  readonly nest: string;
  readonly mates: readonly Mate[];
  walker: W | null;
  /** Those who could, in the order they came. */
  readonly could: W[];
  /** World ms: when they were last walked, or -1: never. And when it was last told how it is with them. */
  at: number;
  toldAt: number;
  brought: string[];
}

export interface HouseholdOut<W> {
  send(walker: W, message: HostMessage): void;
  /** Has her phone been heard of lately? */
  hears(walker: W): boolean;
  /** Nobody is left to walk her, and what she had in her jaws lies where she is. */
  letsGo(mate: Mate): void;
}

function newMate(nest: string, n: number, life?: Life): Mate {
  const id = mateName(nest, n), ant = folkOf(nest).kinds[n - 1];
  return { id, ant, nest, n, life: life ?? grownLife(id, ant, null, nest), resting: false, wakeAt: null, ateAt: -Infinity, doing: 'rests', pose: newWirePose(), footing: newWirePose(), placed: false, holding: null, laid: null, told: null };
}

/** What a nestmate leaves of a source, points: half of what it holds when it is full. */
export function leavesOf(source: string): number {
  const food = foodOf(source);
  return food === null ? 0 : FOODS[food].lastsMinutes === undefined ? FOODS[food].holds * takes.leaves : 0;
}

/** Somebody whom a phone walks for the host. */
type Walked = Pick<Mate, 'ant' | 'pose' | 'footing'> & { placed: boolean; doing: Activity };

/** What a phone says of her, `passed` seconds after its last word. False: nobody gets so far in that time. `checks`: null in a world of one's own. */
export function believe(m: Walked, { doing, pose }: Pick<MateReport, 'doing' | 'pose'>, passed: number, checks: WorldSettings | null): boolean {
  if (checks !== null && m.placed && Math.hypot(pose.x - m.pose.x, pose.height - m.pose.height, pose.z - m.pose.z) / STEPS_PER_CM > sprintSpeedOf(m.ant, checks) * SLACK * (passed + SAVED_S)) return false;
  copyWirePose(m.pose, pose);
  m.pose.growth = 255;
  copyWirePose(m.footing, m.pose);
  m.placed = true;
  m.doing = doing;
  return true;
}

export class Household<W extends object> {
  private readonly houses = new Map<string, House<W>>();

  constructor(private readonly out: HouseholdOut<W>) {}

  /** The one of this name, or undefined: nobody has been to her nest yet. */
  mate(id: string): Mate | undefined {
    const parts = matePartsOf(id);
    return parts === null ? undefined : this.houses.get(parts.nest)?.mates[parts.n - 1];
  }

  /** Who walks the ants of this nest, or null. */
  walkerOf(nest: string): W | null {
    return this.houses.get(nest)?.walker ?? null;
  }

  /** The nest whose ants this one walks, or null. */
  walksFor(walker: W): string | null {
    for (const h of this.houses.values()) if (h.walker === walker) return h.nest;
    return null;
  }

  /** Those who are walked just now. */
  *walked(): Generator<Mate> {
    for (const h of this.houses.values()) if (h.walker !== null) yield* h.mates;
  }

  /** Every nest that somebody walks for. */
  *tended(): Generator<{ readonly nest: string; readonly walker: W; readonly mates: readonly Mate[] }> {
    for (const { nest, walker, mates } of this.houses.values()) if (walker !== null) yield { nest, walker, mates };
  }

  /** This phone has that nest dug near it, or (null) none any more. */
  offer(walker: W, nest: string | null, worldMs: number): void {
    for (const h of this.houses.values()) if (h.nest !== nest) this.withdraw(h, walker, worldMs);
    if (nest === null || siteOf(nest) === null) return;
    const h = this.house(nest);
    if (!h.could.includes(walker)) h.could.push(walker);
    // Asked again by the one who does it already: her phone has begun afresh.
    if (h.walker === walker) this.begin(h, walker, worldMs);
    else if (h.walker === null) this.appoint(h, worldMs);
  }

  /** She is gone. */
  leave(walker: W, worldMs: number): void {
    this.offer(walker, null, worldMs);
  }

  private house(nest: string): House<W> {
    let h = this.houses.get(nest);
    if (h === undefined) this.houses.set(nest, h = { nest, mates: folkOf(nest).kinds.map((_, i) => newMate(nest, i + 1)), walker: null, could: [], at: -1, toldAt: -Infinity, brought: [] });
    if (this.houses.size > MOST_HOUSES) {
      const old = [...this.houses.values()].filter((o) => o !== h && o.walker === null).sort((a, b) => a.at - b.at)[0] as House<W> | undefined;
      if (old !== undefined) this.houses.delete(old.nest);
    }
    return h;
  }

  private withdraw(h: House<W>, walker: W, worldMs: number): void {
    const i = h.could.indexOf(walker);
    if (i < 0) return;
    h.could.splice(i, 1);
    if (h.walker !== walker) return;
    h.walker = null;
    h.at = worldMs;
    this.appoint(h, worldMs);
  }

  /** The next who could, if there is one that has been heard of. */
  private appoint(h: House<W>, worldMs: number): void {
    const next = h.could.find((w) => this.out.hears(w));
    if (next === undefined) {
      for (const m of h.mates) if (m.holding !== null) this.out.letsGo(m);
      return;
    }
    h.walker = next;
    this.begin(h, next, worldMs);
  }

  private begin(h: House<W>, walker: W, worldMs: number): void {
    this.send(h, walker, h.mates.map((m) => ({ ...toldState(m), ...(m.placed ? { at: { ...m.pose } } : {}) })), h.at < 0 ? -1 : Math.max(0, worldMs - h.at));
    h.at = worldMs;
    h.toldAt = worldMs;
  }

  /** `begins`: this is all of them, and with the last of it she begins. */
  private send({ nest }: House<W>, walker: W, mates: readonly MateState[], begins?: number): void {
    for (let i = 0; i < mates.length; i += AT_ONCE) this.out.send(walker, { kind: 'mates', nest, ...(begins !== undefined && i + AT_ONCE >= mates.length ? { begins } : {}), mates: mates.slice(i, i + AT_ONCE) });
  }

  /** What her phone says of them. Returns those it was believed about, for telling others. */
  report(walker: W, nest: string, reports: readonly MateReport[], worldMs: number, checks: WorldSettings | null): readonly Mate[] {
    const h = this.houses.get(nest);
    if (h?.walker !== walker) return [];
    const passed = Math.max(0, worldMs - h.at) / 1000;
    h.at = worldMs;
    return reports.flatMap((r) => {
      const m = h.mates[r.n - 1] as Mate | undefined;
      return m !== undefined && believe(m, r, passed, checks) ? [m] : [];
    });
  }

  /** So much of their lives goes by. */
  pass(seconds: number, worldMs: number, keeper: Keeper): void {
    for (const h of this.houses.values()) {
      if (h.walker !== null && !this.out.hears(h.walker) && h.could.some((w) => this.out.hears(w))) this.handOver(h, worldMs);
      if (h.walker === null && h.could.length > 0) this.appoint(h, worldMs);
      if (h.walker === null) continue;
      for (const m of h.mates) {
        keeper.pass(m, seconds, REPOSES[m.pose.repose] ?? 'up');
        m.life.food = Math.max(needs.least, m.life.food);
        m.life.water = Math.max(needs.least, m.life.water);
      }
      if (worldMs - h.toldAt >= TELL_MS) this.tell(h.mates, worldMs);
    }
  }

  /** Whoever walked them hasn't been heard of for a while. If she comes back she waits like anybody else. */
  private handOver(h: House<W>, worldMs: number): void {
    const was = h.walker as W;
    h.could.splice(h.could.indexOf(was), 1);
    h.could.push(was);
    h.walker = null;
    this.appoint(h, worldMs);
    this.out.send(was, { kind: 'mates', nest: h.nest, over: true, mates: [] });
  }

  /** How it is with some of them, all of one nest. */
  tell(mates: readonly Mate[], worldMs?: number): void {
    const h = mates.length === 0 ? undefined : this.houses.get(mates[0].nest);
    if (h === undefined || h.walker === null) return;
    if (worldMs !== undefined) h.toldAt = worldMs;
    this.send(h, h.walker, mates.map(toldState));
  }

  /** One of them, or somebody who goes with a player, has brought this home. Returns what there is no more room for, by name. */
  brings(nest: string, thing: string): readonly string[] {
    const h = this.houses.get(nest);
    if (h === undefined) return [];
    h.brought.push(thing);
    return h.brought.splice(0, Math.max(0, h.brought.length - takes.seeds));
  }

  // ---- Keeping ---------------------------------------------------------------------

  save(worldMs: number): HouseSave[] {
    return [...this.houses.values()].filter((h) => h.at >= 0).map((h) => ({
      nest: h.nest, at: h.walker === null ? h.at : worldMs, brought: [...h.brought], mates: h.mates.map((m) => ({ ...stateOf(m), life: keptLife(m.life), ...(m.placed ? { at: { ...m.footing } } : {}) })),
    }));
  }

  /** Out of a save. What makes no sense is somebody well and grown. */
  restore(raw: unknown): void {
    for (const one of (Array.isArray(raw) ? (raw as unknown[]) : []).slice(0, MOST_HOUSES)) {
      const { nest, at, brought, mates } = (one ?? {}) as Partial<Record<keyof HouseSave, unknown>>;
      if (sortOf(nest) !== 'nest' || siteOf(nest as string) === null || typeof at !== 'number' || !(at >= 0)) continue;
      const states = (Array.isArray(mates) ? (mates as unknown[]) : []).map(readMate), h = this.house(nest as string);
      h.at = at;
      h.brought = (Array.isArray(brought) ? (brought as unknown[]) : []).filter((t): t is string => addressOf(t) !== null).slice(0, takes.seeds);
      for (const s of states) {
        const m = s === null ? undefined : h.mates[s.n - 1];
        if (s === null || m === undefined) continue;
        m.life = s.life.name === m.id && s.life.caste === m.ant ? s.life : m.life;
        m.doing = s.doing;
        if (s.at === undefined) continue;
        copyWirePose(m.pose, s.at);
        copyWirePose(m.footing, s.at);
        m.placed = true;
      }
    }
  }

  /** Where a nest is, for whoever has to know who is near. */
  static placeOf(nest: string): { readonly wx: number; readonly wz: number } {
    return siteOf(nest)?.at ?? world(0, 0);
  }
}

const stateOf = ({ n, life, doing }: Mate): MateState => ({ n, life, doing });
const toldState = (m: Mate): MateState => ({ ...stateOf(m), ...(m.told === null ? {} : { told: m.told }) });
