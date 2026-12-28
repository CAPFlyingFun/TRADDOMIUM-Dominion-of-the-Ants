/** Who brings more home, a Worker or a Soldier (`balance/studies/work-kit.ts`): that the shift is walked with the game's own numbers, and what the way that was chosen comes to. */
import { describe, expect, it } from 'vitest';
import { clears, hauls, inGameNow, PLAIN, shift, TRIED } from '../../balance/studies/work-kit';
import { ANT_KINDS } from '../../src/game/ants/kinds';
import { mostFor, speedWith } from '../../src/game/carry/weight';
import { pieceFor } from '../../src/game/harvest/piece';
import { STAGES } from '../../src/game/life/growth';
import { CARRY, DEFAULT_SETTINGS } from '../../src/game/settings';

const FAR = [40, 200, 1000];
const minutes = 120;
const against = (name: string, far: number): number => shift('worker', 'adult', far, minutes, TRIED[name].worker).aMinute / shift('soldier', 'adult', far, minutes, TRIED[name].soldier).aMinute;
const CHOSEN = 'A. Worker: half the load, a quarter more food';

describe('a shift between a dead worm and the store', () => {
  it('is walked with what the game says she can lift and how fast she goes with it', () => {
    const s = shift('worker', 'adult', 100, minutes), march = DEFAULT_SETTINGS.marchSpeed;
    // Three quarters of the most she can lift in her jaws take three quarters of what a full load would.
    expect(s.loaded).toBeCloseTo(march * (1 - (1 - CARRY.slowest) * 0.75), 1);
    expect(hauls('worker', mostFor('worker', DEFAULT_SETTINGS))).toBeCloseTo(march * CARRY.slowest, 6);
    expect(hauls('worker', mostFor('worker', DEFAULT_SETTINGS) + 1)).toBeNull();
  });

  it('is what the game has now: the way that was chosen, and the game’s own rules come to the same', () => {
    for (const kind of ['worker', 'soldier'] as const) {
      expect(TRIED[CHOSEN][kind]).toEqual(inGameNow(kind));
      const { piece, takes } = pieceFor(kind, 'earthworm', 1e9, DEFAULT_SETTINGS)!, s = shift(kind, 'adult', 100, minutes, inGameNow(kind)), march = (DEFAULT_SETTINGS.marchSpeed / DEFAULT_SETTINGS.sprintSpeed) * DEFAULT_SETTINGS[ANT_KINDS[kind].run];
      expect(s.loaded, kind).toBeCloseTo(march * speedWith(piece.mg, kind, DEFAULT_SETTINGS), 6);
      expect(piece.worth / takes, kind).toBeCloseTo(ANT_KINDS[kind].harvests, 6);
    }
  });

  it('as it was, a Soldier brings more home than a Worker, near and far', () => {
    for (const far of FAR) expect(against('as it was', far), `${far} cm`).toBeLessThan(0.9);
  });

  it('with half the load on her legs and a quarter more food in what she cuts, the Worker is ahead near and far, at every age, and gets less tired by it', () => {
    for (const far of FAR) expect(against(CHOSEN, far), `${far} cm`).toBeGreaterThan(1.05);
    for (const { id } of STAGES) expect(shift('worker', id, 200, minutes, TRIED[CHOSEN].worker).aMinute, id).toBeGreaterThan(shift('soldier', id, 200, minutes).aMinute * 1.05);
    expect(shift('worker', 'adult', 200, minutes, TRIED[CHOSEN].worker).breath).toBeLessThan(shift('worker', 'adult', 200, minutes).breath * 0.8);
  });

  it('leaves the Soldier what she has: the heavy things that a Worker can’t lift, and as many of them', () => {
    expect(TRIED[CHOSEN].soldier).toEqual(PLAIN);
    expect(ANT_KINDS.soldier.carry / ANT_KINDS.worker.carry).toBe(1.5);
    expect([hauls('worker', 50, TRIED[CHOSEN].worker), (hauls('soldier', 50) ?? 0) > 4]).toEqual([null, true]);
  });

  it('quicker jaws alone do nothing for her but next to the store', () => {
    const quick = TRIED['Worker: hands twice as quick'].worker;
    expect(shift('worker', 'adult', 1000, minutes, quick).aMinute / shift('worker', 'adult', 1000, minutes).aMinute).toBeLessThan(1.03);
  });

  it('a dead animal is gone no later for being cut better', () => {
    const team = ['worker', 'worker', 'soldier'] as const;
    expect(clears(team, TRIED[CHOSEN], 900, 200)).toBeLessThanOrEqual(clears(team, TRIED['as it was'], 900, 200));
  });
});
