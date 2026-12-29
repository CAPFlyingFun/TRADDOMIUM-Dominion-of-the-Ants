/**
 * WHOM GUARDIANS MAY GO FOR, and whom they keep off her (Joshua, 2026-12-26: "intended primarily to protect younger players, not provide a free offensive army"; and 2026-12-28: nobody may start a fight and hide
 * behind them). It is the host's to say, from who has hurt whom:
 *
 *   A SIDE is a player and the guardians who go with her. An animal is a side of its own.
 *   A FIGHT between two sides begins with the first blow after a long peace, and it is over when neither has struck the other for `forgets` seconds, ten minutes.
 *
 *   WHOEVER BEGAN IT has nobody's help in it, as long as it lasts. However late the other answers, her guardians neither go for him nor stand in his way. Only one who is struck herself may strike back.
 *   WHOEVER WAS ATTACKED they defend, her and one another. THE RIGHT TO GO FOR HIM is good for `licenceEnds` seconds after each of his blows, and ends when he has stopped.
 *   TO STAND IN HIS WAY is no attack, it hurts nobody. That they do for longer, `wary` seconds: it would be over otherwise with the very thing it is for, that he doesn't get to her.
 *   Does SHE go on with it when he has stopped, it is her own business from then on. What he only answers gives them no new right to either, or she could bite and step back behind them again and again: not before she
 *   has let him be for as long, and he comes back all the same.
 *
 *   So nobody's guardians ever go for a player who has done nothing, and a group of young ones is no army: each has only her own three, and those only while she herself is attacked.
 *   Against an animal they help her whoever began it.
 *
 * PLAYERS CAN'T HURT EACH OTHER YET. When they can, the host says so to `struck`, and nothing else has to change.
 *
 * Pure. The server runs this file.
 */
import { sortOf } from '../life/names';
import { GUARD_NUMBERS, guardPartsOf } from './contract';

const { licenceEnds: LICENCE_S, wary: WARY_S, forgets: FORGETS_S } = GUARD_NUMBERS.quarrel;

interface Fight {
  /** Whoever struck first, and the other. */
  readonly sides: readonly [string, string];
  /** The other goes on with it, though whoever began it had stopped. */
  goesOn: boolean;
  /** Whoever was struck in it, by whom, and when that was last, ms. */
  readonly blows: Map<string, Map<string, number>>;
  /** Whoever has attacked in it, and not only answered, and when that was last, ms. */
  readonly came: Map<string, number>;
  /** When each of them last struck, ms. */
  readonly struck: Map<string, number>;
  at: number;
}

/** Whose side somebody is on, by name: a player's own id, hers whom a guardian goes with, or an animal's name. */
export const sideOf = (who: string): string => guardPartsOf(who)?.owner ?? who;
const isPlayer = (side: string): boolean => sortOf(side) === 'player';
const NOBODY: readonly string[] = Object.freeze([]);

export class Quarrels {
  private readonly all = new Map<string, Fight>();

  /** A blow, at this time, ms. */
  struck(by: string, whom: string, nowMs: number): void {
    const a = sideOf(by), b = sideOf(whom);
    if (a === b) return;
    this.tidy(nowMs);
    const key = a < b ? `${a} ${b}` : `${b} ${a}`, isLong = (at = -Infinity): boolean => nowMs - at > LICENCE_S * 1000;
    let f = this.all.get(key);
    if (f === undefined) this.all.set(key, f = { sides: [a, b], goesOn: false, blows: new Map(), came: new Map(), struck: new Map(), at: nowMs });
    else if (a === f.sides[0]) {
      // Whoever began it comes back, and she has let him be. What a guardian of hers does is not her doing.
      if (isLong(f.struck.get(b))) f.goesOn = false;
    } else if (by === a && [...f.struck].every(([who, at]) => sideOf(who) === a || isLong(at))) f.goesOn = true;
    f.at = nowMs;
    f.struck.set(by, nowMs);
    if (a === f.sides[0] && !f.goesOn) f.came.set(by, nowMs);
    const blows = f.blows.get(whom) ?? new Map<string, number>();
    blows.set(by, nowMs);
    f.blows.set(whom, blows);
  }

  /** Whom this guardian may go for just now, by name, whoever struck last first. */
  foesOf(guard: string, nowMs: number): readonly string[] {
    return this.those(guard, nowMs, ({ sides: [began], goesOn, blows }, foes, isLate) => {
      const mine = sideOf(guard), hers = began === mine || goesOn;
      // Everybody of the other side who has struck any of hers, or, when it is her own business, only whoever has struck this one.
      for (const [whom, by] of blows) if (whom === guard || (!hers && sideOf(whom) === mine)) for (const [who, when] of by) if (!isLate(when, LICENCE_S)) foes.add(who);
    });
  }

  /** Whom she may stand in the way of: he has attacked her side a while ago. */
  wardsOff(guard: string, nowMs: number): readonly string[] {
    return this.those(guard, nowMs, ({ sides: [began], came }, foes, isLate) => {
      if (began !== sideOf(guard)) for (const [who, when] of came) if (!isLate(when, WARY_S)) foes.add(who);
    });
  }

  /** In every fight her side is in, the last one first: of another player's side whoever `find` puts there, and an animal as long as it goes on. */
  private those(guard: string, nowMs: number, find: (f: Fight, foes: Set<string>, isLate: (at: number, most: number) => boolean) => void): readonly string[] {
    this.tidy(nowMs);
    if (this.all.size === 0) return NOBODY;
    const mine = sideOf(guard), foes = new Set<string>(), isLate = (at: number, most: number): boolean => nowMs - at > most * 1000;
    for (const f of [...this.all.values()].sort((a, b) => b.at - a.at)) {
      if (!f.sides.includes(mine)) continue;
      const other = f.sides[0] === mine ? f.sides[1] : f.sides[0];
      if (isPlayer(other)) find(f, foes, isLate);
      else if (!isLate(f.at, WARY_S)) foes.add(other);
    }
    return [...foes];
  }

  /** Is there a fight this side is in? */
  isIn(side: string, nowMs: number): boolean {
    this.tidy(nowMs);
    return [...this.all.values()].some((f) => f.sides.includes(side));
  }

  /** Somebody is gone, or has begun a new life: with her it is over. */
  forget(side: string): void {
    for (const [key, f] of this.all) if (f.sides.includes(side)) this.all.delete(key);
  }

  private tidy(nowMs: number): void {
    for (const [key, f] of this.all) if (nowMs - f.at > FORGETS_S * 1000) this.all.delete(key);
  }
}
