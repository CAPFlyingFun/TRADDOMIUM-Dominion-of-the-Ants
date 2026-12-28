/** The file with everything that is proposed: that it is what the studies tried, and that nothing of it is in the game yet. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import proposed from '../../balance/master/proposed.json';
import check from '../../balance/results/check.json';
import { FIRE_ANTS, inGame } from '../../balance/sim/master';
import { PROPOSED } from '../../balance/studies/combat-tuning';
import { SPECIES } from '../../src/game/ants/species';
import stats from '../../src/game/data/stats.json';

describe('what is proposed', () => {
  it('starts from the game’s own ants, and each species has the modifiers that were tried', () => {
    for (const caste of ['worker', 'soldier', 'flyer'] as const) expect(Object.values(proposed.castes.table[caste]).map((s) => s.health)).toEqual(stats.kinds[caste].health);
    for (const s of FIRE_ANTS) expect(proposed.species[inGame(s)].modifiers).toMatchObject(PROPOSED[s]);
  });

  it('is in the names of the game’s registry, where every modifier still is 1', () => {
    for (const s of FIRE_ANTS) {
      const { modifiers } = SPECIES[inGame(s)];
      expect(Object.keys(proposed.species[inGame(s)].modifiers).sort()).toEqual(Object.keys(modifiers).sort());
      expect(Object.values(modifiers).every((v) => v === 1)).toBe(true);
    }
  });

  it('came out nearly the same in a second simulator', () => {
    for (const { fight, apart } of check.tables.same) expect(apart, fight).toBeLessThan(4);
  });

  it('is a report of its own, with nothing from the server in it', () => {
    expect(readFileSync('balance/REPORT.md', 'utf8')).toContain('Nothing in the game has changed');
    for (const file of ['balance/master/workbook.json', 'balance/master/proposed.json']) expect(readFileSync(file, 'utf8')).not.toMatch(/magna|password/i);
  });
});
