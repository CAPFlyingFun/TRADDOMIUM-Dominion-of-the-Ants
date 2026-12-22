import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { territoriesAround, territoryAt, territoryKey, territoryName } from '../../src/game/world/grid';
import { START } from '../../src/game/world/start';

describe('the grid', () => {
  it('starts the game in BJ22-b5', () => {
    expect(territoryName(territoryAt(START))).toBe('BJ22-b5');
  });

  it('names the corners A1 and BL64', () => {
    const edge = 2_799_999;
    expect(territoryName(territoryAt(world(-edge, -edge)))).toMatch(/^A1-/);
    expect(territoryName(territoryAt(world(edge, edge)))).toMatch(/^BL64-/);
  });

  it('gives nine different territories around a spot, and fewer in a corner', () => {
    const around = territoriesAround(territoryAt(START), 1);
    expect(new Set(around.map(territoryKey)).size).toBe(9);
    expect(territoriesAround(territoryAt(world(-2_799_999, -2_799_999)), 1)).toHaveLength(4);
  });
});
