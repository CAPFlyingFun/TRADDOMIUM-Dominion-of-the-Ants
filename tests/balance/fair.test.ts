/** Points between players, fought out: the game's own rule (`src/game/fight/fair.ts`) in the very battles of the study (`balance/studies/fair-check.ts`). If this comes out otherwise, the rule or a number behind it was changed, and the study wants to be run again. */
import { describe, expect, it } from 'vitest';
import study from '../../balance/results/fair-check.json';
import { many } from '../../balance/sim/many';
import type { AntCaste, StageKey } from '../../balance/sim/master';
import { evenly, GOOD, livePlayer, liveRaise, NONE, spread, times, type Raise } from '../../balance/studies/progress-lib';
import { trainedAgainst } from '../../src/game/fight/fair';
import type { Points } from '../../src/game/life/points';
import { trained } from '../../src/game/life/stats';

const TODAY = 'today: all counts', RULE = 'the game’s rule: health and bite by half';
const of = (rule: string, points: Points): Raise => (rule === TODAY ? liveRaise(points) : { health: trainedAgainst({ points }, 'health'), bite: trainedAgainst({ points }, 'bite'), stamina: trained({ points }, 'stamina') });
const good = (level: number): Points => spread(level - 1, { ...GOOD.live });

/** One of that level who has spent all on fighting against so many beginners: how often she wins, %. */
const wins = (caste: AntCaste, rule: string, level: number, group: number): number => many(`fair/griefer/${caste}/${rule}/${level}/${group}`, [livePlayer(caste, of(rule, good(level)), level)], times(group, livePlayer(caste, NONE, 1)), {}).sides[0].wins;

describe('half of what points add, between two players', () => {
  it('lets two beginners stop one of level 150, who would otherwise beat them both', () => {
    for (const caste of ['worker', 'soldier'] as const) {
      const then = (rule: string): number | undefined => study.tables.griefers.find((g) => g.caste === caste && g.rule === rule && g.level === 150 && g.beginners === 2)?.sheWins;
      expect([wins(caste, TODAY, 150, 2), wins(caste, RULE, 150, 2)], caste).toEqual([then(TODAY), then(RULE)]);
      expect(then(TODAY), caste).toBeGreaterThan(40);
      expect(then(RULE), caste).toBeLessThan(1);
    }
  }, 60_000);

  it('still lets her beat one beginner every time: what she has earned is worth something', () => {
    for (const caste of ['worker', 'soldier'] as const) for (const level of [50, 150]) expect(wins(caste, RULE, level, 1), `${caste} ${level}`).toBeGreaterThan(99);
    // Ten levels are no wall. By today's points the lower one wins one in twenty, by the rule more than three.
    const lower = (rule: string): number => many(`fair/duel/${rule}/10`, [livePlayer('worker', NONE, 1)], [livePlayer('worker', of(rule, evenly(9)), 10)], {}).sides[0].wins;
    expect(lower(RULE)).toBeGreaterThan(lower(TODAY) * 3);
  }, 60_000);

  it('leaves alone what isn’t points: caste, how grown she is, and a level nobody has spent', () => {
    const fight = (a: readonly [AntCaste, StageKey, number], b: readonly [AntCaste, StageKey, number], rule: string): number => many('fair/alone', [livePlayer(a[0], of(rule, {}), a[2], a[1])], [livePlayer(b[0], of(rule, {}), b[2], b[1])], {}, 200).sides[0].wins;
    for (const [a, b] of [[['soldier', 'adult', 1], ['worker', 'adult', 1]], [['worker', 'adult', 1], ['worker', 'juvenile', 1]], [['worker', 'adult', 150], ['worker', 'adult', 1]]] as const) expect(fight(a, b, RULE), `${a.join(' ')} v ${b.join(' ')}`).toBe(fight(a, b, TODAY));
  }, 60_000);
});
