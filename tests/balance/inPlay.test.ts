/** What the report found, asked of the game itself: its own four species, its own points, and the very battles of then. If this comes out otherwise, something counts twice or not at all, or a number was changed that nobody has fought out yet (`balance/studies/in-play.ts`). */
import { describe, expect, it } from 'vitest';
import tuning from '../../balance/results/combat-tuning.json';
import pvp from '../../balance/results/progress-pvp.json';
import { ANT_CASTES, FIRE_ANTS, inGame, SHORT, type FireAnt } from '../../balance/sim/master';
import { liveSheet } from '../../balance/sim/sheet';
import { average, bout, cut, fair, rulesOf, TWELVE } from '../../balance/studies/combat-kit';
import { played, ranked, sixths, WAYS } from '../../balance/studies/in-play';
import { flightSpeedOf, sprintSpeedOf } from '../../src/game/ants/kinds';
import { biteOf } from '../../src/game/fight/prey';
import { mostOf } from '../../src/game/life/stats';
import { DEFAULT_SETTINGS } from '../../src/game/settings';

describe('the four species as they are played', () => {
  it('fight with what the game’s own functions say of them, and nothing is put on top of it a second time', () => {
    for (const { species, caste } of TWELVE) for (const points of [{}, { health: 9, bite: 6, stamina: 3 }]) {
      const s = played(species, caste, { points }), her = { kind: caste, growth: 1, speciesId: inGame(species), points };
      expect([s.health, s.attacks[0].hit, s.speed, s.flight, s.stamina], `${species} ${caste}`).toEqual([mostOf(her, 'health'), biteOf(her), sprintSpeedOf(her, DEFAULT_SETTINGS), caste === 'flyer' ? flightSpeedOf(her, DEFAULT_SETTINGS) : 0, mostOf(her, 'stamina')]);
    }
    expect(() => liveSheet({ species: 'ant.fire.red', caste: 'worker', played: true, modified: true })).toThrow();
  });

  it('are a match for one another: against the others of her caste each wins 47 to 53 of a hundred, taken over the three castes, as the report says', () => {
    const wins = new Map<FireAnt, number[]>(FIRE_ANTS.map((s) => [s, []]));
    for (const caste of ANT_CASTES) {
      const four = TWELVE.filter((c) => c.caste === caste);
      four.forEach((a, i) => four.slice(i + 1).forEach((b) => {
        const won = fair(bout(`tuned live, after: ${a.name} v ${b.name}`, [{ sheet: played(a.species, caste) }], [{ sheet: played(b.species, caste) }], rulesOf('live')));
        const then = tuning.tables['species-pairs'].find((t) => t.ruleSet === 'live, after' && t.caste === caste && t.wins === SHORT[a.species]) as Record<string, unknown> | undefined;
        expect(cut(won), `${a.name} v ${b.name}`).toBe(then?.[`v ${SHORT[b.species]}`]);
        // No pair is decided before it has begun.
        expect(Math.abs(won - 50), `${a.name} v ${b.name}`).toBeLessThanOrEqual(12);
        wins.get(a.species)?.push(won);
        wins.get(b.species)?.push(100 - won);
      }));
    }
    const means = FIRE_ANTS.map((s) => cut(average(wins.get(s) as number[])));
    expect(means).toEqual([48.7, 52.6, 47.6, 51.1]);
  }, 60_000);
});

describe('points as the game counts them', () => {
  it('make three in health to two in bite the best way to spend, as the report says, and all in one stat a poor one', () => {
    const tried = WAYS.filter((way) => ['3:2:1', '2:3:1', '2:2:2', '6:0:0', '0:6:0', '0:0:6'].includes(sixths(way))), all = ranked('worker', 50, tried), then = pvp.tables.bestWays.find((t) => t.scale === 'live' && t.caste === 'worker' && t.level === 50);
    expect(all.slice(0, 3).map((r) => r.way)).toEqual([then?.first, then?.second, then?.third]);
    expect([all[0].way, Math.abs(all[0].mean - (then?.firstWins ?? 0)) < 0.5]).toEqual(['3:2:1', true]);
    for (const { way, mean } of all.slice(3)) expect(all[0].mean - mean, way).toBeGreaterThan(20);
    // And whatever species she is of, it is no other.
    expect(ranked('worker', 50, tried, 'ant.fire.black')[0].way).toBe('3:2:1');
  }, 60_000);
});
