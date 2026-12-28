/**
 * PLAYERS PUT TO SLEEP BY PLAYERS. ALL OF IT HYPOTHETICAL. Always with the knockout bite as proposed: with the workbook's nobody ever falls asleep in a fight between players.
 *
 *   pvp    one player against 1, 2, 3 and 5, and five against five, by rule: how much of the fight she is senseless, how often, and whether she dies so
 *   fair   what each rule does to a fight one against one: % won by somebody with the knockout bite against somebody without
 *
 * Run: npx vite-node balance/studies/torpor-pvp.ts
 */
import type { Fighter, Rules } from '../sim/battle';
import { BATTLES } from '../sim/many';
import type { Sheet } from '../sim/sheet';
import { CALM_STING, crowd, having, HYPOTHETICAL, knock, KNOCKOUT, mean, only, PROPOSED, PROPOSED_PVP, round, still, trials, who } from './torpor-kit';
import { write, type Row } from './write';

// ---- 4. Player against player -----------------------------------------------------------
const pvp: Row[] = [], fair: Row[] = [];
const red = who(), knocker = having(red, 'ko_bite', KNOCKOUT), player = red, brawler = having(red, 'ko_bite', KNOCKOUT, red.attacks);
const BASE: Partial<Rules> = { ...PROPOSED_PVP, wakesBy: 1 };
const GUARDS: readonly (readonly [string, Partial<Rules>])[] = [
  ['10 s asleep, 20 s immune (workbook)', {}], ['immune 0 s', { immune: 0 }], ['immune 10 s', { immune: 10 }], ['immune 40 s', { immune: 40 }], ['5 s asleep', { asleepMost: 5 }], ['each time half as long, 20 s immune', { again: 0.5 }], ['each time half as long, not immune', { again: 0.5, immune: 0 }],
  ['crowd: the third does half, the fourth a quarter', { crowdFrom: 2, crowdTimes: 0.5 }], ['stacks per attacker', { stacksPer: 'attacker' }], ['any wound wakes her', { wakesBy: 0.001 }], ['a tenth of her health wakes her (proposed)', { wakesBy: 0.1 }], ['a quarter of her health wakes her', { wakesBy: 0.25 }],
  ['no protection at all', { asleepMost: 9999, immune: 0 }],
];
const fight = (rule: string, how: string, a: readonly Fighter[], b: readonly Fighter[], rules: Partial<Rules>): void => {
  const all = trials(`torpor/pvp/${rule}/${how}/${a.length}/${b.length}`, a, b, { ...BASE, ...rules }), seconds = all.reduce((sum, r) => sum + r.seconds, 0), of = (what: (r: (typeof all)[number]) => number): number => mean(all.map(what)) as number, n = b.length;
  pvp.push({
    rule, how, sides: `${a.length} v ${n}`, seconds: round(seconds / all.length), senselessShare: round((100 * all.reduce((sum, r) => sum + r.sides[1].secondsAsleep, 0)) / seconds / n), knockedOutTimes: round(of((r) => r.sides[1].timesAsleep) / n, 2),
    aMinute: round((60 * all.reduce((sum, r) => sum + r.sides[1].timesAsleep, 0)) / seconds / n, 2), dies: round((100 * of((r) => r.sides[1].dead)) / n), diesSenseless: round((100 * of((r) => r.sides[1].diedAsleep)) / n), won: round((100 * all.filter((r) => r.won === 0).length) / all.length),
  });
};
// How long it takes n of them to knock out somebody who stands there: whoever wants to bite her while she sleeps comes then.
const ready = new Map([1, 2, 3, 5].map((n) => [n, knock(`torpor/ready/${n}`, crowd(n, only(knocker)), [{ sheet: still(player) }], PROPOSED, 200).seconds as number]));
for (const [rule, rules] of GUARDS) {
  for (const n of [1, 2, 3, 5]) {
    fight(rule, 'all use everything', crowd(n, { sheet: brawler }), [{ sheet: player }], rules);
    fight(rule, 'they only knock her out, for two minutes', crowd(n, only(knocker)), [{ sheet: still(player) }], { most: 120, ...rules });
    fight(rule, 'first to sleep, then as many bite her', [...crowd(n, only(knocker)), ...crowd(n, { sheet: player, late: ready.get(n) })], [{ sheet: still(player) }], { most: 120, ...rules });
  }
  fight(rule, 'all use everything', crowd(5, { sheet: brawler }), crowd(5, { sheet: player }), rules);
  fight(rule, 'two of five only knock out', [...crowd(2, { sheet: knocker }), ...crowd(3, { sheet: player })], crowd(5, { sheet: player }), rules);
}
for (const [rule, rules] of [...GUARDS, ['drowsy players attack 1.5 times as slowly', { drowsySlows: 1.5 }], ['drowsy players attack half as often', { drowsySlows: 2 }]] as const) {
  const wins = (name: string, me: Sheet): number => round((100 * trials(`torpor/fair/${name}`, [{ sheet: me }], [{ sheet: player }], { ...BASE, ...rules }).filter((r) => r.won === 0).length) / BATTLES);
  fair.push({ rule, usesBoth: wins('both', brawler), onlyKnocksOut: wins('only', knocker) });
}

write('torpor-pvp', {
  study: 'balance/studies/torpor-pvp.ts', says: 'Players put to sleep by players, by rule. Shares are %.',
  hypothetical: HYPOTHETICAL, battlesPerMatchup: BATTLES, rules: { proposed: PROPOSED, proposedPvp: PROPOSED_PVP, knockoutBite: KNOCKOUT, calmSting: CALM_STING },
}, { pvp, fair });
