/**
 * QUESTION 6: parts of the body. The game has one health bar. The same duels with parts that count for more or less (the workbook's Hit Zones), with parts that get hurt for good, with both, and
 * with neither; and whether it pays to aim, and what it does to whoever is behind.
 *
 * WHO IS AHEAD is asked three ways: who landed a bite first, who had more of her health at half of the time, and who began with a tenth less.
 */
import type { Fighter, Rules } from '../sim/battle';
import type { AntCaste, Zone } from '../sim/master';
import { average, bout, cut, each, fair, madeWith, sheetOf } from './combat-kit';
import { write, type Row } from './write';

const MODES: Readonly<Record<string, Partial<Rules>>> = { 'no parts': { multipliers: false, injuries: false }, 'multipliers only': { multipliers: true, injuries: false }, 'injuries only': { multipliers: false, injuries: true }, both: { multipliers: true, injuries: true } };
const AIMS: readonly (Zone | undefined)[] = [undefined, 'head', 'limbs', 'abdomen'];
const PAIRS: readonly (readonly [AntCaste, AntCaste])[] = [['worker', 'worker'], ['soldier', 'soldier'], ['flyer', 'flyer'], ['worker', 'soldier'], ['worker', 'flyer']];
const SETS = ['live', 'workbook neutral'] as const;
const says = (aims: Zone | undefined): string => aims ?? 'nowhere';

/** One pair in one mode, each battle looked at. */
function look(name: string, a: Fighter, b: Fighter, rules: Partial<Rules>): Row {
  const times: number[] = [];
  let wins = 0, draws = 0, first = 0, firstWon = 0, ahead = 0, aheadWon = 0, crippled = 0, hurt = 0, decided = 0;
  each(name, [a], [b], rules, (r, again) => {
    times.push(r.seconds);
    if (r.won === null) { draws += 1; return; }
    decided += 1;
    if (r.won === 0) wins += 1;
    const winner = r.sides[r.won];
    if (winner.crippled > 0) crippled += 1;
    if (winner.hurt + winner.crippled > 0) hurt += 1;
    const half = again({ most: r.seconds / 2 }).sides, lead = half[0].health - half[1].health;
    if (Math.abs(lead) > 1e-9) { ahead += 1; if (lead > 0 === (r.won === 0)) aheadWon += 1; }
    // The same battle, stopped a little later each time, until one of them has landed more than the other.
    for (let most = 0.3; most < 6; most += 0.1) {
      const [p, q] = again({ most }).sides;
      if (p.hits !== q.hits) { first += 1; if (p.hits > q.hits === (r.won === 0)) firstWon += 1; break; }
    }
  });
  times.sort((x, y) => x - y);
  const n = times.length, of = (v: number, all: number): number | null => (all === 0 ? null : cut((100 * v) / all));
  return {
    winsPercent: cut((100 * (wins + draws / 2)) / n), secondsMedian: cut(times[n / 2]), whoHitFirstWinsPercent: of(firstWon, first), whoIsAheadAtHalfTimeWinsPercent: of(aheadWon, ahead), comebacksPercent: of(ahead - aheadWon, ahead),
    winnerHurtPercent: of(hurt, decided), winnerCrippledPercent: of(crippled, decided),
  };
}

export function parts(): void {
  const modes: Row[] = [], headStart: Row[] = [], aims: Row[] = [], ranking: Row[] = [];
  for (const set of SETS) for (const [mode, rules] of Object.entries(MODES)) {
    for (const [a, b] of PAIRS) {
      const [p, q] = [a, b].map((caste) => ({ sheet: sheetOf(set, { caste }) }));
      modes.push({ ruleSet: set, mode, a, b, ...look(`parts ${set} ${mode} ${a} v ${b}`, p, q, rules) });
      if (a === b) {
        const r = bout(`head start ${set} ${mode} ${a}`, [p], [{ ...q, health: 0.9 }], rules);
        headStart.push({ ruleSet: set, mode, caste: a, wholeWinsPercent: cut(fair(r)), theOneWithATenthLessWinsPercent: cut(100 - fair(r)), secondsMedian: r.seconds });
      }
    }
    // Aiming against aiming: everybody against everybody.
    for (const caste of ['worker', 'soldier'] as const) {
      const sheet = sheetOf(set, { caste }), wins = new Map<string, number[]>(AIMS.map((x) => [says(x), []]));
      AIMS.forEach((x, i) => {
        for (const y of AIMS.slice(i + 1)) {
          const r = bout(`aims ${set} ${mode} ${caste} ${says(x)} v ${says(y)}`, [{ sheet, aims: x }], [{ sheet, aims: y }], rules);
          aims.push({ ruleSet: set, mode, caste, aims: says(x), foeAims: says(y), winsPercent: cut(fair(r)), secondsMedian: r.seconds });
          wins.get(says(x))?.push(fair(r));
          wins.get(says(y))?.push(100 - fair(r));
        }
      });
      ranking.push({ ruleSet: set, mode, caste, ...Object.fromEntries([...wins].map(([x, all]) => [`aims ${x}`, cut(average(all))])) });
    }
  }
  write('combat-parts', {
    study: 'Parts of the body', says: 'Win % gives half of the draws to each. An aimed attack hits what it is aimed at 6 times of 10. A part is hurt at half of what it holds and crippled at all of it (`master/assumptions.json`); nothing mends within a battle.',
    hypothetical: ['all of it: the game has one health bar'], battlesPerMatchup: 1000,
  }, { modes, 'head-start': headStart, aims, 'aims-ranking': ranking }, { madeWith: madeWith() });
}
