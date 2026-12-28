/**
 * A SECOND OPINION. `npx vite-node balance/studies/check.ts`
 *
 * A tiny simulator that has nothing in common with `sim/battle.ts`: written from the rules in words, by somebody who only wanted to know whether the study is right. Two ants stand
 * before each other and bite. No running, no line, no wings, no worm. Where it can say something at all it has to come to the same as the study, within a few points.
 *
 *   same    the study's main results, once more
 *   chance  what makes a duel less of a foregone conclusion: missing, blows that differ a little, and now and then one that counts double
 *
 * HYPOTHETICAL: every fight between two ants.
 */
import { rngOf } from '../sim/rng';
import { write, type Row } from './write';

interface Ant { readonly health: number; readonly bite: number; readonly heals: number; readonly breath: number; readonly speed: number; readonly stamina: number }
interface Chance { readonly lands: number; readonly spread: number; readonly lucky: number; readonly luckyTimes: number }

const WORKER: Ant = { health: 550, bite: 12, heals: 1.55, breath: 0.7, speed: 16, stamina: 100 }, SOLDIER: Ant = { health: 725, bite: 19.2, heals: 2, breath: 0.8, speed: 12.8, stamina: 100 };
const FLYER: Ant = { health: 500, bite: 8.4, heals: 1.5, breath: 0.9, speed: 11.2, stamina: 100 }, STEP = 0.05, LONGEST = 300, BATTLES = 10_000, AS_GUESSED: Chance = { lands: 0.85, spread: 0, lucky: 0, luckyTimes: 1 };
const but = (a: Ant, t: Partial<Record<'health' | 'bite' | 'speed' | 'stamina', number>>): Ant => ({ ...a, health: a.health * (t.health ?? 1), bite: a.bite * (t.bite ?? 1), speed: a.speed * (t.speed ?? 1), stamina: a.stamina * (t.stamina ?? 1) });

function duel(two: readonly [Ant, Ant], c: Chance, seed: number): { readonly won: -1 | 0 | 1; readonly seconds: number } {
  const roll = rngOf(seed), hp = two.map((a) => a.health), breath = two.map((a) => a.stamina), next = [roll() * 0.25, roll() * 0.25], spent = [false, false];
  for (let t = 0; t < LONGEST; t += STEP) {
    const hurt = [0, 0];
    for (const i of [0, 1]) {
      const me = two[i], foe = two[1 - i];
      hp[i] = Math.min(me.health, hp[i] + me.heals * STEP);
      breath[i] = Math.min(me.stamina, breath[i] + me.breath * STEP);
      if (breath[i] >= me.stamina * 0.25) spent[i] = false;
      if (next[i] > t || spent[i] || breath[i] < me.stamina * 0.08) continue;
      next[i] = t + 0.6 + roll() * 0.25;
      breath[i] -= 2.2;
      const lands = c.lands >= 1 ? 1 : c.lands + (0.15 * (me.speed - foe.speed)) / Math.max(me.speed, foe.speed);
      if (roll() < lands) hurt[1 - i] += me.bite * (1 + c.spread * (2 * roll() - 1)) * (roll() < c.lucky ? c.luckyTimes : 1);
    }
    hp[0] -= hurt[0];
    hp[1] -= hurt[1];
    if (hp[0] <= 0 || hp[1] <= 0) return { won: hp[0] <= 0 && hp[1] <= 0 ? 0 : hp[1] <= 0 ? 1 : -1, seconds: t };
  }
  return { won: 0, seconds: LONGEST };
}
function many(a: Ant, b: Ant, c = AS_GUESSED): { readonly wins: number; readonly seconds: number } {
  let wins = 0, seconds = 0;
  for (let i = 0; i < BATTLES; i++) {
    const r = duel([a, b], c, 7919 * i + 13);
    wins += (r.won + 1) / 2;
    seconds += r.seconds;
  }
  return { wins: Number(((100 * wins) / BATTLES).toFixed(1)), seconds: Number((seconds / BATTLES).toFixed(1)) };
}

const RED = but(WORKER, { bite: 1.05, health: 0.95 }), SOUTHERN = but(WORKER, { speed: 1.1, health: 0.95, bite: 1.025 }), TROPICAL = but(WORKER, { health: 1.025, speed: 0.95 }), BLACK = but(WORKER, { health: 1.1, bite: 0.95, speed: 0.9, stamina: 1.05 });
const FOUR = { Red: RED, Southern: SOUTHERN, Tropical: TROPICAL, Black: BLACK }, NAMES = Object.keys(FOUR) as (keyof typeof FOUR)[];

/** The third number: what the study says (`combat-tuning`, `combat-worth`, `combat-duels`). */
const same: Row[] = ([
  ['Worker v Worker', WORKER, WORKER, 50], ['Soldier v Worker', SOLDIER, WORKER, 100], ['Worker v Flyer', WORKER, FLYER, 100], ['5 % more health v none', but(WORKER, { health: 1.05 }), WORKER, 73.3], ['5 % more bite v none', but(WORKER, { bite: 1.05 }), WORKER, 76.7],
  ['workbook’s Red v Southern', but(WORKER, { bite: 1.05 }), but(WORKER, { health: 0.9, bite: 0.95, speed: 1.1, stamina: 1.1 }), 94.3], ['workbook’s Red v Tropical', but(WORKER, { bite: 1.05 }), but(WORKER, { health: 1.1, bite: 1.1, speed: 0.95 }), 6.6],
  ['proposed: Red v Southern', RED, SOUTHERN, 46.5], ['proposed: Red v Tropical', RED, TROPICAL, 49.3], ['proposed: Red v Black', RED, BLACK, 39.5], ['proposed: Southern v Tropical', SOUTHERN, TROPICAL, 53], ['proposed: Southern v Black', SOUTHERN, BLACK, 39.8], ['proposed: Tropical v Black', TROPICAL, BLACK, 38],
] as const).map(([fight, a, b, study]) => { const r = many(a, b); return { fight, winsHere: r.wins, winsInTheStudy: study, apart: Number(Math.abs(r.wins - study).toFixed(1)), secondsHere: r.seconds }; });

const KINDS: Readonly<Record<string, Chance>> = {
  'every bite lands, as in the game today': { lands: 1, spread: 0, lucky: 0, luckyTimes: 1 }, 'each bite up to 20 % more or less': { lands: 1, spread: 0.2, lucky: 0, luckyTimes: 1 }, 'each bite up to 50 % more or less': { lands: 1, spread: 0.5, lucky: 0, luckyTimes: 1 },
  '15 % miss, as guessed in the study': AS_GUESSED, 'one in eight counts double': { lands: 1, spread: 0, lucky: 0.125, luckyTimes: 2 }, '15 % miss and one in eight counts double': { lands: 0.85, spread: 0, lucky: 0.125, luckyTimes: 2 },
};
const chance: Row[] = Object.entries(KINDS).map(([kind, c]) => {
  let worst = 50, pair = '';
  for (const [i, a] of NAMES.entries()) for (const b of NAMES.slice(i + 1)) {
    const { wins } = many(FOUR[a], FOUR[b], c), most = Math.max(wins, 100 - wins);
    if (most > worst) [worst, pair] = [most, wins > 50 ? `${a} over ${b}` : `${b} over ${a}`];
  }
  return { kind, fivePercentMoreBiteWins: many(but(WORKER, { bite: 1.05 }), WORKER, c).wins, fivePercentMoreHealthWins: many(but(WORKER, { health: 1.05 }), WORKER, c).wins, mostOneSidedPairOfTheProposedFour: Number(worst.toFixed(1)), thatPair: pair, seconds: many(WORKER, WORKER, c).seconds };
});
for (const r of [...same, ...chance]) console.log(JSON.stringify(r));
write('check', { study: 'A second opinion', says: 'The main results from another, much simpler simulator, and what kind of chance makes a duel less one-sided. Half of the draws to each.', hypothetical: ['any fight between two ants'], battlesPerMatchup: BATTLES }, { same, chance });
