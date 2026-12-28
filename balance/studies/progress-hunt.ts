/**
 * A YOUNG ONE RUNS FOR THE NEST, and somebody is after her. What `battle.ts` can't play out: there whoever runs has got away once she is far enough from everybody, here she has once she is home.
 *
 * On a line. She sets off when the first bite lands (`warned`: when she sees them coming), at the pace of her stage, and never bites back. Those who hunt her go for nobody else. Her guardians may only go for them once
 * the first blow has fallen (`src/game/guard/rules.ts`), run after them and bite whichever is nearest; at a quarter of their health they keep out of it. NOBODY IS IN ANYBODY'S WAY: in the game a guardian steps
 * between her and an enemy, but nobody has said yet that this stops anyone. `holds`: a proposal, what is left of a hunter's pace while a guardian has reached her.
 *
 * Bites, breath and chance are as in `battle.ts`, for sheets without armor and weight. Pure.
 */
import { breathAt } from '../../src/game/ants/stamina';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { GUESS, type Zone } from '../sim/master';
import { rngOf, seedOf, type Rng } from '../sim/rng';
import type { Sheet } from '../sim/sheet';

export interface Chase {
  readonly her: Sheet;
  readonly hunters: readonly Sheet[];
  readonly guards: readonly Sheet[];
  /** cm to the nest. */
  readonly nest: number;
  readonly warned?: boolean;
  readonly holds?: number;
}
export interface Chased { readonly home: boolean; readonly seconds: number; readonly health: number; readonly huntersDown: number }

const DT = 0.1, NEUTRAL = DEFAULT_SETTINGS.staminaNeutral / 100, SECOND_WIND = 0.25, QUITS = 0.25;
interface Runner { readonly s: Sheet; x: number; hp: number; breath: number; spent: boolean; next: number; held: boolean }

function points(by: Sheet, at: Sheet, rng: Rng): number {
  const quicker = (by.speed - at.speed) / Math.max(by.speed, at.speed);
  if (rng() >= Math.min(1, GUESS.hits.base + GUESS.hits.speed * quicker)) return 0;
  const zones = (Object.keys(at.zones) as Zone[]), all = zones.reduce((sum, z) => sum + (GUESS.parts[z] as number), 0);
  let r = rng() * all, zone: Zone = zones[0];
  for (const z of zones) { zone = z; r -= GUESS.parts[z] as number; if (r < 0) break; }
  return by.attacks[0].hit * (at.zones[zone] ?? 1);
}

export function chase({ her: young, hunters, guards, nest, warned = false, holds = 1 }: Chase, rng: Rng): Chased {
  const one = (s: Sheet, x: number): Runner => ({ s, x, hp: s.health, breath: s.stamina, spent: false, next: rng() * GUESS.reaction.most, held: false }), gap = GUESS.start.gap + (rng() - 0.5) * GUESS.start.chance;
  const her = one(young, 0), them = hunters.map((s, i) => one(s, -gap - i * s.length * 0.4)), ours = guards.map((s) => one(s, (rng() - 0.5) * 8));
  let struck = false, t = 0;
  const go = (o: Runner, to: number, share = 1): void => {
    const top = o.s.speed * (o.spent ? NEUTRAL * 0.75 : 1) * share, step = Math.min(top * DT, Math.abs(to - o.x)), effort = step / (o.s.speed * DT), breath = breathAt(Math.min(1, effort), NEUTRAL);
    o.x += Math.sign(to - o.x) * step;
    o.breath = Math.min(o.s.stamina, Math.max(0, o.breath + (breath > 0 ? breath * o.s.recovers : breath * o.s.runs) * DT));
    if (o.breath <= 0) o.spent = true;
    else if (o.breath >= SECOND_WIND * o.s.stamina) o.spent = false;
  };
  const apart = (a: Runner, b: Runner): number => Math.abs(a.x - b.x) - (a.s.length + b.s.length) / 2;
  const bites = (o: Runner, at: Runner): number => {
    const [bite] = o.s.attacks;
    if (bite === undefined || o.next > t || apart(o, at) > bite.reach || o.breath < bite.needs || o.spent) return 0;
    o.next = t + bite.cooldown + rng() * GUESS.reaction.most;
    o.breath = Math.max(0, o.breath - bite.costs);
    return points(o.s, at.s, rng);
  };
  for (;;) {
    t += DT;
    if (struck || warned) go(her, nest);
    if (her.x >= nest) return { home: true, seconds: t, health: her.hp / her.s.health, huntersDown: them.filter((o) => o.hp <= 0).length };
    const alive = them.filter((o) => o.hp > 0), hurts = new Map<Runner, number>();
    if (alive.length === 0 || t > 120) return { home: true, seconds: t, health: her.hp / her.s.health, huntersDown: them.length - alive.length };
    for (const o of alive) {
      go(o, her.x - Math.sign(her.x - o.x || 1) * (o.s.length + her.s.length) / 2, o.held ? holds : 1);
      o.held = false;
      const hit = bites(o, her);
      if (hit > 0) { her.hp -= hit; struck = true; }
    }
    if (struck) for (const g of ours) {
      if (g.hp <= QUITS * g.s.health) continue;
      const foe = alive.reduce((a, b) => (Math.abs(b.x - g.x) < Math.abs(a.x - g.x) ? b : a));
      go(g, foe.x);
      if (apart(g, foe) <= Math.max(GUESS.reach.least, g.s.length)) foe.held = true;
      hurts.set(foe, (hurts.get(foe) ?? 0) + bites(g, foe));
    }
    for (const [o, much] of hurts) o.hp -= much;
    if (her.hp <= 0) return { home: false, seconds: t, health: 0, huntersDown: them.filter((o) => o.hp <= 0).length };
  }
}

export interface Chases { readonly home: number; readonly seconds: number; readonly secondsFallen: number | null; readonly healthHome: number | null; readonly huntersDown: number }
export function chases(name: string, c: Chase, battles: number): Chases {
  const from = seedOf(name), all = Array.from({ length: battles }, (_, i) => chase(c, rngOf(from + Math.imul(i, 2654435761)))), mean = (of: (r: Chased) => number, some: readonly Chased[]): number | null => (some.length === 0 ? null : Number((some.reduce((sum, r) => sum + of(r), 0) / some.length).toFixed(2)));
  const home = all.filter((r) => r.home), fallen = all.filter((r) => !r.home);
  return { home: Number(((100 * home.length) / battles).toFixed(1)), seconds: mean((r) => r.seconds, all) as number, secondsFallen: mean((r) => r.seconds, fallen), healthHome: mean((r) => r.health, home), huntersDown: mean((r) => r.huntersDown, all) as number };
}
