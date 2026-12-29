/** Where a beetle finds sap, something rotten and a stem to sit under (`wildlife/pantry.ts`). */
import { describe, expect, it } from 'vitest';
import type { PlantSource } from '../../src/engine/world/ecology/resources';
import { CELL_SPAN, cellAt } from '../../src/engine/world/objects/cells';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { Pantry } from '../../src/game/wildlife/pantry';

const HOME = world(2_345_678, 1_234_567), at = (x: number, z: number): WorldPoint => world(HOME.wx + x, HOME.wz + z);
const plant = (family: string, x: number, z: number, size = 100, girth = 0.1): PlantSource => ({ family, at: at(x, z), size, girth, id: null, variant: 0 });

/** What grows there, square by square, and how often it was asked. */
function pantry(plants: readonly PlantSource[], { litter = () => 0, laid = () => true }: { readonly litter?: (p: WorldPoint) => number; readonly laid?: () => boolean } = {}): { readonly finds: Pantry['finds']; asked: number } {
  const out = { asked: 0 } as { finds: Pantry['finds']; asked: number };
  out.finds = new Pantry({
    litterAt: litter,
    plantsOf: (cx, cz, families) => {
      out.asked += 1;
      return laid() ? plants.filter((p) => families.includes(p.family as never) && cellAt(p.at).cx === cx && cellAt(p.at).cz === cz) : null;
    },
  }).finds;
  return out;
}

describe('the nearest place', () => {
  it('for sap is a tree or a shrub, by its bark and not by its middle, and a fern will do to sit under', () => {
    const { finds } = pantry([plant('shrub', 20, 0), plant('tree', 0, 25, 160, 0.1), plant('fern', 5, 0), plant('grass', 1, 0)]);
    // The tree's middle is farther off, but it is 8 cm to its bark.
    expect(finds('sap', HOME, 45)).toEqual({ at: at(0, 25), round: 8 });
    expect(finds('cover', HOME, 45)).toEqual({ at: at(5, 0), round: 0 });
    expect(finds('sap', HOME, 10)).toBeNull();
  });

  it('is found across the border of a square, and a square is asked once', () => {
    const { cx, cz } = cellAt(HOME), edge = world((cx + 1) * CELL_SPAN - 1, HOME.wz), all = pantry([{ ...plant('shrub', 0, 0), at: world((cx + 1) * CELL_SPAN + 4, HOME.wz) }]);
    expect(cellAt(edge)).toEqual({ cx, cz });
    expect(all.finds('sap', edge, 20)?.at.wx).toBe((cx + 1) * CELL_SPAN + 4);
    const { asked } = all;
    all.finds('cover', edge, 20);
    expect(all.asked).toBe(asked);
  });

  it('is asked for again where nothing has been laid out yet', () => {
    let isLaid = false;
    const { finds } = pantry([plant('shrub', 5, 0)], { laid: () => isLaid });
    expect(finds('sap', HOME, 20)).toBeNull();
    isLaid = true;
    expect(finds('sap', HOME, 20)).not.toBeNull();
  });

  it('for something rotten is where it is, if leaves lie there, or a little way off', () => {
    expect(pantry([], { litter: () => 0.9 }).finds('litter', HOME, 40)).toEqual({ at: HOME, round: 0 });
    const there = pantry([], { litter: ({ wx }) => (wx > HOME.wx + 10 ? 0.6 : 0) }).finds('litter', HOME, 40);
    expect((there?.at.wx ?? 0) - HOME.wx).toBeGreaterThan(10);
    expect(pantry([]).finds('litter', HOME, 40)).toBeNull();
  });
});
