/**
 * WHAT THE TORPOR AND TAMING STUDIES SHARE: running a battle a thousand times and asking what `many` doesn't tell (hits and breath of those knocked out only), and the fighters
 * they put against each other. ALL OF IT IS HYPOTHETICAL: the game has no torpor, no sting and no taming.
 *
 * Pure.
 */
import { battle, RULES, type Fighter, type Result, type Rules } from '../sim/battle';
import { BATTLES } from '../sim/many';
import { WORKBOOK, type AbilityKey, type CasteKey, type PointKey, type Rank, type SpeciesKey, type StageKey, type Times } from '../sim/master';
import { rngOf, seedOf } from '../sim/rng';
import { bookAttack, workbookSheet, type Attack, type Sheet } from '../sim/sheet';

export const round = (v: number, n = 1): number => Number(v.toFixed(n));
export const mean = (all: readonly number[]): number | null => (all.length === 0 ? null : all.reduce((sum, v) => sum + v, 0) / all.length);
const rounded = (v: number | null, n = 1): number | null => (v === null ? null : round(v, n));

/** The same chance as in `many`: it follows from the name, so the same study comes to the same numbers. */
export function trials(name: string, a: readonly Fighter[], b: readonly Fighter[], rules: Partial<Rules> = {}, battles = BATTLES): Result[] {
  const from = seedOf(name);
  return Array.from({ length: battles }, (_, i) => battle(a, b, rngOf(from + Math.imul(i, 2654435761)), rules));
}

export interface Knock {
  /** % of battles: she was knocked out, she died though nobody wanted it, those who were after her were beaten first, and nothing of it within the time. */
  readonly knockedOut: number;
  readonly died: number;
  readonly beaten: number;
  readonly neither: number;
  /** Of those knocked out: after how many s, with what % of her health left, after how many hits, and for how much of their own stamina (% of one's whole, all of them together). */
  readonly seconds: number | null;
  readonly healthLeft: number | null;
  readonly hits: number | null;
  readonly staminaSpent: number | null;
  /** Over all battles: the most torpor she came to, % of what it takes. */
  readonly torporMost: number;
  /** % of health those who knocked her out had left. */
  readonly ownHealth: number | null;
}

/** They (side 0) are out to knock out whoever is on side 1. */
export function knock(name: string, a: readonly Fighter[], b: readonly Fighter[], rules: Partial<Rules> = {}, battles = BATTLES): Knock {
  const all = trials(name, a, b, rules, battles), n = all.length, out = all.filter((r) => r.sides[1].firstAsleep !== null), cost = a[0].sheet.attacks.reduce((sum, x) => sum + x.costs, 0) / a[0].sheet.attacks.length / a[0].sheet.stamina;
  const died = all.filter((r) => r.sides[1].firstAsleep === null && r.sides[1].dead > 0), beaten = all.filter((r) => r.sides[1].firstAsleep === null && r.sides[1].dead === 0 && r.sides[0].standing === 0);
  const of = (what: (r: Result) => number): number | null => mean(out.map(what));
  return {
    knockedOut: round((100 * out.length) / n), died: round((100 * died.length) / n), beaten: round((100 * beaten.length) / n), neither: round((100 * (n - out.length - died.length - beaten.length)) / n),
    seconds: rounded(of((r) => r.sides[1].firstAsleep as number)), healthLeft: rounded(of((r) => 100 * (r.sides[1].healthAsleep as number)), 0), hits: rounded(of((r) => r.sides[0].hits)), staminaSpent: rounded(of((r) => 100 * cost * r.sides[0].attacks), 0),
    torporMost: round(100 * (mean(all.map((r) => r.sides[1].torporMost)) as number)), ownHealth: rounded(of((r) => 100 * r.sides[0].health), 0),
  };
}

export interface Who {
  readonly species?: SpeciesKey;
  readonly caste?: CasteKey;
  readonly stage?: StageKey;
  readonly rank?: Rank;
  readonly level?: number;
  readonly uses?: readonly AbilityKey[];
  readonly times?: Times;
}
const POINTS = Object.keys(WORKBOOK.points) as PointKey[];
/** One of the workbook's, with the points of her level spread evenly over all seven: what an ordinary one of that level is like. A guess, the workbook doesn't say how wild ones spend them. */
export function who({ species = 'ant.fire.red', caste = species.startsWith('ant.') ? 'worker' : 'standard', stage = 'adult', rank = 'player', level = 1, uses, times }: Who = {}): Sheet {
  const each = Math.floor((level - 1) / POINTS.length), over = (level - 1) % POINTS.length;
  return workbookSheet({ species, caste, stage, rank, level, uses, times, points: Object.fromEntries(POINTS.map((p, i) => [p, each + (i < over ? 1 : 0)])) });
}

/** She stands there and lets it happen. */
export const still = (s: Sheet): Sheet => ({ ...s, attacks: [], nature: 'fights' });
/** Whoever fights her keeps out of the way of this share of what she does. It stands for skill: the simulator's fighters stand still and bite. */
export const dodged = (s: Sheet, share: number): Sheet => (share === 0 ? s : { ...s, attacks: s.attacks.map((x) => ({ ...x, cooldown: x.cooldown / (1 - share) })) });

/** An ability of the workbook for her, with something about it changed. `hit`: how many times her attack. */
export interface Change {
  readonly id?: string;
  readonly hit?: number;
  readonly cooldown?: number;
  readonly torpor?: Partial<Attack['torpor']>;
  readonly effects?: Attack['effects'];
}
export function having(s: Sheet, from: AbilityKey, { id = from, hit, cooldown, torpor, effects }: Change, others: readonly Attack[] = []): Sheet {
  const bite = s.attacks.find((x) => x.id === 'bite'), attack = bite?.hit ?? 0, x = bookAttack(from, attack, s.length, s.stamina);
  return { ...s, attacks: [{ ...x, id, hit: hit === undefined ? x.hit : hit * attack, cooldown: cooldown ?? x.cooldown, effects: effects ?? x.effects, torpor: { ...x.torpor, ...torpor } }, ...others] };
}

/** Out to knock out: she stops when the other lies senseless. */
export const only = (sheet: Sheet): Fighter => ({ sheet, spares: true });
/** Torpor a second from one attacker, before anything fades. */
export const rate = (x: Attack, hits = RULES.hits): number => (hits * (x.torpor.atOnce + x.torpor.slowly)) / (x.cooldown + 0.125);
export const crowd = (n: number, one: Fighter): Fighter[] => Array.from({ length: n }, () => one);

/**
 * TORPOR ALONE OVER TIME, without anybody being hurt: `n` attackers who go on for `until` s, and what she has of it every second, points. The same rules as in `battle`;
 * `torpor.ts` holds the two against each other.
 */
export function drowse(name: string, x: Attack, n: number, spec: NonNullable<Sheet['torpor']>, taken: number, over: Partial<Rules>, until: number, seconds: number, runs = 200): { readonly at: readonly number[]; readonly asleepAfter: number | null; readonly share: number; readonly wakesAfter: number | null } {
  const rules = { ...RULES, ...over }, sum = new Array<number>(seconds + 1).fill(0), slept: number[] = [], woke: number[] = [], from = seedOf(name), DT = 0.1;
  for (let run = 0; run < runs; run++) {
    const rng = rngOf(from + Math.imul(run, 2654435761)), next = Array.from({ length: n }, () => rng() * 0.25);
    let have = 0, asleepAt = -1, wokeAt = -1, on: { until: number; by: number }[] = [];
    for (let step = 1; step <= seconds * 10; step++) {
      const t = step * DT;
      on = on.filter((d) => d.until > t);
      const fades = rules.fadesUnder || on.length === 0 ? spec.most * (asleepAt >= 0 && wokeAt < 0 ? spec.fadesAsleep : spec.fadesAwake) * DT : 0;
      have = Math.min(spec.most, Math.max(0, have + (on.length * x.torpor.slowly * taken * DT) / Math.max(x.torpor.seconds, DT) - fades));
      if (asleepAt >= 0 && wokeAt < 0 && have <= 0) wokeAt = t;
      for (let i = 0; i < n; i++) {
        if (t > until || asleepAt >= 0 || next[i] > t) continue;
        next[i] = t + x.cooldown + rng() * 0.25;
        if (rng() >= rules.hits) continue;
        have += x.torpor.atOnce * taken;
        if (x.torpor.slowly <= 0) continue;
        const mine = rules.stacksPer === 'victim' ? on : on.filter((d) => d.by === i);
        if (mine.length < x.torpor.stacks) on.push({ until: t + x.torpor.seconds, by: i });
        else mine.reduce((p, q) => (q.until < p.until ? q : p)).until = t + x.torpor.seconds;
      }
      if (asleepAt < 0 && have >= spec.most - 1e-9) { asleepAt = t; have = spec.most; }
      if (step % 10 === 0) sum[step / 10] += have;
    }
    if (asleepAt >= 0) { slept.push(asleepAt); if (wokeAt >= 0) woke.push(wokeAt - asleepAt); }
  }
  return { at: sum.map((v) => v / runs), asleepAfter: rounded(mean(slept)), share: slept.length / runs, wakesAfter: rounded(mean(woke), 0) };
}

// ---- What is proposed: one place for it, `torpor.ts` and `taming.ts` prove it ----

/** The knockout bite: 150 torpor instead of 60, a third of it at once. Everything else about it as in the workbook (15 % of a bite, every 3 s, 6 % of her stamina, 2 stacks per victim). */
export const KNOCKOUT: Change = { hit: 0.15, torpor: { atOnce: 50, slowly: 100, seconds: 5, stacks: 2 } };
/** A sting that makes drowsy instead of hurting: no venom, a tenth of a bite. For ants with a stinger, slower and surer than the bite. */
export const CALM_STING: Change = { id: 'calm_sting', hit: 0.1, effects: [], torpor: { atOnce: 0, slowly: 180, seconds: 6, stacks: 2 } };
/** Torpor doesn't fade while more is coming on, and from 30 % on a wild one takes half as long again between two attacks. */
export const PROPOSED: Partial<Rules> = { fadesUnder: false, drowsySlows: 1.5 };
/** Between players: 10 s at most, 20 s of peace after it, and she wakes when it has cost her a tenth of her health. Being drowsy doesn't slow a player. */
export const PROPOSED_PVP: Partial<Rules> = { fadesUnder: false, asleep: 'wakes', asleepMost: 10, immune: 20, wakesBy: 0.1 };
/** A young one's jaws give a young one's dose: as many times as her attack. */
export const doseOf = (stage: StageKey): number => (WORKBOOK.growth[stage].times as Times).attack ?? 1;

export const HYPOTHETICAL = ['all fights but those with an earthworm', 'torpor, sleep, sting, venom, fireball, shock', 'armor and weight', 'dodging (a victim’s attacks come that much more seldom)', 'being drowsy slows attacks'];
