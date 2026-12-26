/**
 * WHOM GUARDIANS MAY GO FOR (Joshua, 2026-12-26: "intended primarily to protect younger players, not provide a free offensive army").
 * It is the host's to say, from who has hurt whom:
 *
 *   A SIDE is a player and the guardians who go with her. An animal is a side of its own.
 *   A QUARREL between two sides begins with the first blow after a while of peace, and whoever struck it BEGAN it. It is forgotten
 *   when nobody has struck for `forgets` seconds.
 *
 *   They defend her, and one another, against whoever struck their side first.
 *   What she has begun with another player is her own business. Only whoever is struck herself may strike back.
 *   So nobody's guardians ever go for a player who has done nothing, and a group of young ones is no army: each has only her own
 *   three, and those only when she herself is attacked.
 *   Against an animal they help her whoever began it.
 *
 * PLAYERS CAN'T HURT EACH OTHER YET. When they can, the host says so to `struck`, and nothing else has to change.
 *
 * Pure. The server runs this file.
 */
import { sortOf } from '../life/names';
import { GUARD_NUMBERS, guardPartsOf } from './contract';

interface Quarrel {
  readonly sides: readonly [string, string];
  /** The side that struck first. */
  readonly began: string;
  /** Whoever was struck in it, and by whom. */
  readonly blows: Map<string, Set<string>>;
  at: number;
}

/** Whose side somebody is on, by name: a player's own id, hers whom a guardian goes with, or an animal's name. */
export const sideOf = (who: string): string => guardPartsOf(who)?.owner ?? who;
const isPlayer = (side: string): boolean => sortOf(side) === 'player';

export class Quarrels {
  private readonly all = new Map<string, Quarrel>();

  /** A blow, at this time, ms. */
  struck(by: string, whom: string, nowMs: number): void {
    const a = sideOf(by), b = sideOf(whom);
    if (a === b) return;
    this.tidy(nowMs);
    const key = a < b ? `${a} ${b}` : `${b} ${a}`;
    let q = this.all.get(key);
    if (q === undefined) this.all.set(key, q = { sides: [a, b], began: a, blows: new Map(), at: nowMs });
    q.at = nowMs;
    const blows = q.blows.get(whom) ?? new Set<string>();
    blows.add(by);
    q.blows.set(whom, blows);
  }

  /** Whom this guardian may go for just now, by name, whoever struck last first. */
  foesOf(guard: string, nowMs: number): readonly string[] {
    this.tidy(nowMs);
    const mine = sideOf(guard), foes = new Set<string>();
    for (const { sides, began, blows } of [...this.all.values()].sort((a, b) => b.at - a.at)) {
      if (!sides.includes(mine)) continue;
      const other = sides[0] === mine ? sides[1] : sides[0], hers = began === mine && isPlayer(other);
      // Everybody of the other side who has struck any of hers, or, when she began it, only whoever has struck this one.
      for (const [whom, by] of blows) if (sideOf(whom) === mine && (!hers || whom === guard)) for (const who of by) foes.add(who);
      if (!isPlayer(other)) foes.add(other);
    }
    return [...foes];
  }

  /** Is there a quarrel this side is in? */
  isIn(side: string, nowMs: number): boolean {
    this.tidy(nowMs);
    return [...this.all.values()].some((q) => q.sides.includes(side));
  }

  /** Somebody is gone, or has begun a new life: with her it is over. */
  forget(side: string): void {
    for (const [key, q] of this.all) if (q.sides.includes(side)) this.all.delete(key);
  }

  private tidy(nowMs: number): void {
    for (const [key, q] of this.all) if (nowMs - q.at > GUARD_NUMBERS.forgets * 1000) this.all.delete(key);
  }
}
