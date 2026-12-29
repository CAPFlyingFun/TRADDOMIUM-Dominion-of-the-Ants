/**
 * The creature population, held to the properties a deterministic world
 * rests on — the same list the objects' populator answers to:
 *
 *   same seed + same cell → the same creatures, deep-equal, in any order
 *   a different seed → different creatures
 *   a habitat decides: no worms on sand or at sea, worms in a wetland,
 *     aphids only on a host plant with an id, flies never in the sea
 *   an aphid colony is a clump, measured, not a scatter
 *   the count is the table's density times the cell's 0.0256 ha
 *   nothing here knows the rung
 *   an id is a seat: another generation is somebody else in it, and
 *     moves nobody else
 */
import { describe, expect, it } from 'vitest';
import { APHID, CREATURE_IDS, CREATURE_SPECIES, CreatureSim, EARTHWORM, HOUSEFLY, unitsOfMm, type CreatureSpecies, type CreatureState, type CreatureWorld } from '../../src/engine/creatures';
import {
  CELL_HECTARES, HOST_SCATTER_LENGTHS, drawLengthMm, expectedCount, hostCandidates, lengthMmAt, populateCreatures, siteCount,
} from '../../src/engine/creatures/population';
import { distance, world, type WorldPoint } from '../../src/engine/world/coords';
import type { PlantSource } from '../../src/engine/world/ecology/resources';
import type { Habitat, HabitatKind } from '../../src/engine/world/habitat';
import { CELL_SPAN, cellOrigin, type ObjectCellId } from '../../src/engine/world/objects/cells';

function habitat(kind: HabitatKind, elevation = 500): Habitat {
  return {
    kind, forest: 0, grass: 0, shrub: 0, bare: 0, wet: 0, lake: 0, coast: 0, exposure: 0,
    elevation, slopeDegrees: 0, coastDistance: 10_000, channel: false, rainfallMmYear: null,
  };
}

const gentle = (at: WorldPoint): number => 500 + Math.sin(at.wx / 700) * 20 + Math.cos(at.wz / 900) * 15;

/** Six shrubs with ids and a scatter of id-less grass, per cell, on a lattice. */
function plantsWithShrubs(cx: number, cz: number): PlantSource[] {
  const o = cellOrigin({ cx, cz });
  const out: PlantSource[] = [];
  for (let i = 0; i < 6; i += 1) {
    const at = world(o.wx + 200 + (i % 3) * 500, o.wz + 300 + Math.floor(i / 3) * 700);
    out.push({ family: 'shrub', at, size: 40 + i * 5, id: `shrub:${cx},${cz}:${i}`, variant: 0 });
  }
  for (let i = 0; i < 20; i += 1) {
    out.push({ family: 'grass', at: world(o.wx + 50 + i * 70, o.wz + 800), size: 20, id: null, variant: 0 });
  }
  return out;
}

function options(kind: HabitatKind | ((at: WorldPoint) => HabitatKind), seed = 7, plants: (cx: number, cz: number) => readonly PlantSource[] | null = plantsWithShrubs, ground = gentle) {
  return {
    seed,
    habitatAt: (at: WorldPoint) => habitat(typeof kind === 'function' ? kind(at) : kind, ground(at)),
    plantsOf: plants,
    groundAt: ground,
  };
}

const CELL: ObjectCellId = { cx: 12, cz: -4 };

describe('determinism', () => {
  it('generates the same cell twice, deep-equal, after other cells and round-tripped through JSON', () => {
    for (const id of CREATURE_IDS) {
      const species = CREATURE_SPECIES[id];
      const first = populateCreatures(CELL, species, options('shrubland'));
      populateCreatures({ cx: 13, cz: -4 }, species, options('shrubland'));
      populateCreatures({ cx: 11, cz: -5 }, species, options('wetland'));
      const again = populateCreatures(CELL, species, options('shrubland'));
      expect(again).toEqual(first);
      expect(JSON.parse(JSON.stringify(first))).toEqual(first);
      expect(first.length, id).toBeGreaterThan(0);
    }
  });

  it('a different seed is a different island', () => {
    const a = populateCreatures(CELL, EARTHWORM, options('wetland', 1));
    const b = populateCreatures(CELL, EARTHWORM, options('wetland', 2));
    expect(a.map((c) => c.at)).not.toEqual(b.map((c) => c.at));
  });

  it('refuses a cell address that is not two integers', () => {
    expect(() => populateCreatures({ cx: 1.5, cz: 0 }, EARTHWORM, options('wetland'))).toThrow(/two integers/);
    expect(() => populateCreatures({ cx: NaN, cz: 0 }, EARTHWORM, options('wetland'))).toThrow(/two integers/);
  });
});

describe('how many', () => {
  it('is the table density times the cell area, realised as floor or floor-plus-one, and the mean converges on it', () => {
    expect(CELL_HECTARES).toBeCloseTo(0.0256, 12);
    const expected = expectedCount(EARTHWORM, [habitat('wetland'), habitat('wetland'), habitat('wetland'), habitat('wetland'), habitat('wetland')]);
    expect(expected).toBeCloseTo(400 * 0.0256, 9);
    let total = 0;
    const cells = 200;
    for (let i = 0; i < cells; i += 1) {
      const n = populateCreatures({ cx: i, cz: 3 }, EARTHWORM, options('wetland')).length;
      expect([Math.floor(expected), Math.ceil(expected)]).toContain(n);
      total += n;
    }
    expect(total / cells).toBeGreaterThan(expected - 0.5);
    expect(total / cells).toBeLessThan(expected + 0.5);
  });

  it('blends the five samples: a cell whose west two-fifths is wetland and the rest beach holds two-fifths of the worms', () => {
    let total = 0;
    for (let i = 0; i < 100; i += 1) {
      // The line runs through the centre: the NW and SW quarter-points are wetland, the centre (not strictly west) and the east two are beach.
      total += populateCreatures({ cx: i, cz: 9 }, EARTHWORM, options((at) => (at.wx < (i + 0.5) * CELL_SPAN ? 'wetland' : 'beach'))).length;
    }
    const twoFifths = 400 * 0.0256 * 0.4;
    expect(total / 100).toBeGreaterThan(twoFifths - 0.6);
    expect(total / 100).toBeLessThan(twoFifths + 0.6);
  });

  it('a clump makes few sites; a spread makes many; never none', () => {
    expect(siteCount(38, 0.9)).toBe(4);
    expect(siteCount(10, 0.3)).toBe(7);
    expect(siteCount(1, 1)).toBe(1);
    expect(siteCount(0, 0)).toBe(1);
  });
});

describe('habitat placement', () => {
  it('no worms on sand or at sea; worms in a wetland; nothing at all at sea', () => {
    expect(populateCreatures(CELL, EARTHWORM, options('beach'))).toEqual([]);
    for (const id of CREATURE_IDS) expect(populateCreatures(CELL, CREATURE_SPECIES[id], options('sea', 7, plantsWithShrubs, () => -50))).toEqual([]);
    const worms = populateCreatures(CELL, EARTHWORM, options('wetland'));
    expect(worms.length).toBeGreaterThanOrEqual(10);
    for (const w of worms) {
      expect(w.behaviour).toBe('burrow');
      expect(w.height).toBeCloseTo(gentle(w.at) - unitsOfMm(EARTHWORM.burrow!.underMm), 9);
      expect(w.hostId).toBeNull();
    }
  });

  it('a creature born over the sea is not born: the waterline through a cell thins a fly cell and leaves ids stable', () => {
    let wet = 0;
    let dryTotal = 0;
    for (let i = 0; i < 40; i += 1) {
      const cell = { cx: i, cz: 5 };
      const line = (i + 0.75) * CELL_SPAN;
      const ground = (at: WorldPoint): number => (at.wx < line ? 300 : -200);
      const kind = (at: WorldPoint): HabitatKind => (at.wx < line ? 'beach' : 'sea');
      const flies = populateCreatures(cell, HOUSEFLY, options(kind, 7, plantsWithShrubs, ground));
      const dry = populateCreatures(cell, HOUSEFLY, options('beach', 7, plantsWithShrubs, () => 300));
      wet += flies.length;
      dryTotal += dry.length;
      for (const f of flies) {
        expect(f.at.wx).toBeLessThan(line);
        expect(f.height).toBe(300);
        expect(f.behaviour).toBe('idle');
      }
    }
    expect(wet).toBeGreaterThan(0);
    expect(wet).toBeLessThan(dryTotal);
    // A cell wholly at sea holds nothing; one whose centre is sea but whose west quarter is sand is the wrack line, and holds some.
    const wrack = { cx: 3, cz: 8 };
    const shore = (3 + 0.3) * CELL_SPAN;
    let onShore = 0;
    for (let i = 0; i < 30; i += 1) {
      const c = { cx: wrack.cx + i, cz: wrack.cz };
      const edge = shore + i * CELL_SPAN;
      onShore += populateCreatures(c, HOUSEFLY, options((at) => (at.wx < edge ? 'beach' : 'sea'), 7, plantsWithShrubs, (at) => (at.wx < edge ? 300 : -200))).length;
    }
    expect(onShore).toBeGreaterThan(0);
  });

  it('aphids sit only on a host plant with an id, within two body lengths of its foot and up its stem', () => {
    const aphids = populateCreatures(CELL, APHID, options('shrubland'));
    expect(aphids.length).toBeGreaterThan(20);
    const plants = plantsWithShrubs(CELL.cx, CELL.cz);
    const hosts = hostCandidates(plants, APHID);
    expect(hosts.every((p) => p.family === 'shrub' && p.id !== null)).toBe(true);
    const body = unitsOfMm(APHID.lengthMm);
    for (const a of aphids) {
      expect(a.hostId).not.toBeNull();
      const host = hosts.find((p) => p.id === a.hostId);
      expect(host, a.hostId ?? '').toBeDefined();
      expect(distance(a.at, host!.at)).toBeLessThanOrEqual(HOST_SCATTER_LENGTHS * body + 1e-9);
      const ground = gentle(a.at);
      expect(a.height).toBeGreaterThan(ground);
      expect(a.height).toBeLessThanOrEqual(ground + host!.size);
      expect(a.behaviour).toBe('idle');
    }
  });

  it('no host plants → no aphids; plants not generated yet → none either; a cosmetic blade is not a host', () => {
    expect(populateCreatures(CELL, APHID, options('shrubland', 7, () => []))).toEqual([]);
    expect(populateCreatures(CELL, APHID, options('shrubland', 7, () => null))).toEqual([]);
    const grassOnly = (cx: number, cz: number): PlantSource[] => plantsWithShrubs(cx, cz).filter((p) => p.family === 'grass');
    expect(populateCreatures(CELL, APHID, options('grassland', 7, grassOnly))).toEqual([]);
  });

  it('a melon aphid is a dicot feeder: a cell of ferns or seed-head grass WITH ids holds none, and the same cell with a shrub holds a colony', () => {
    // aphid.md D4: Hawaiʻi's grass aphids and its fern aphid are other genera. A plant with an id is a host only if its family is.
    const of = (family: string) => (cx: number, cz: number): PlantSource[] => {
      const o = cellOrigin({ cx, cz });
      const out: PlantSource[] = [];
      for (let i = 0; i < 6; i += 1) {
        out.push({ family, at: world(o.wx + 200 + (i % 3) * 500, o.wz + 300 + Math.floor(i / 3) * 700), size: 30, id: `${family}:${cx},${cz}:${i}`, variant: 2 });
      }
      return out;
    };
    for (const family of ['fern', 'grass']) {
      expect(hostCandidates(of(family)(CELL.cx, CELL.cz), APHID), family).toEqual([]);
      expect(populateCreatures(CELL, APHID, options('grassland', 7, of(family))), family).toEqual([]);
    }
    for (const family of ['shrub', 'broadleaf', 'flower', 'tree']) {
      expect(hostCandidates(of(family)(CELL.cx, CELL.cz), APHID), family).toHaveLength(6);
      expect(populateCreatures(CELL, APHID, options('grassland', 7, of(family))).length, family).toBeGreaterThan(0);
    }
  });

  it('an aphid colony is a clump: mean nearest-neighbour distance far below a uniform scatter of the same count', () => {
    const aphids = populateCreatures(CELL, APHID, options('shrubland'));
    const n = aphids.length;
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      let best = Infinity;
      for (let j = 0; j < n; j += 1) {
        if (i === j) continue;
        best = Math.min(best, distance(aphids[i].at, aphids[j].at));
      }
      sum += best;
    }
    const meanNN = sum / n;
    // Clark & Evans: a uniform Poisson scatter of n over area A has mean NN distance 0.5 * sqrt(A / n).
    const uniform = 0.5 * Math.sqrt((CELL_SPAN * CELL_SPAN) / n);
    expect(meanNN).toBeLessThan(uniform / 20);
  });

  it('worms are spread, not clumped: their mean nearest-neighbour distance is the same order as a uniform scatter', () => {
    const worms = populateCreatures(CELL, EARTHWORM, options('wetland'));
    const n = worms.length;
    let sum = 0;
    for (let i = 0; i < n; i += 1) {
      let best = Infinity;
      for (let j = 0; j < n; j += 1) if (i !== j) best = Math.min(best, distance(worms[i].at, worms[j].at));
      sum += best;
    }
    const uniform = 0.5 * Math.sqrt((CELL_SPAN * CELL_SPAN) / n);
    expect(sum / n).toBeGreaterThan(uniform / 4);
  });
});

describe('how big each one is', () => {
  it('draws a length per creature, the same lengths for the same cell in any order, and never outside the cited range', () => {
    for (const id of CREATURE_IDS) {
      const species = CREATURE_SPECIES[id];
      const first = populateCreatures(CELL, species, options('shrubland'));
      populateCreatures({ cx: 40, cz: 40 }, species, options('wetland'));
      const again = populateCreatures(CELL, species, options('shrubland'));
      expect(again.map((c) => c.lengthMm), id).toEqual(first.map((c) => c.lengthMm));
      const lengths = new Set(first.map((c) => c.lengthMm));
      // Not one number handed to the whole cell: they are individuals.
      expect(lengths.size, id).toBeGreaterThan(1);
      for (const c of first) {
        expect(c.lengthMm, `${id} ${c.id}`).toBeGreaterThanOrEqual(species.lengthRangeMm[0]);
        expect(c.lengthMm, `${id} ${c.id}`).toBeLessThanOrEqual(species.lengthRangeMm[1]);
      }
    }
    // A different seed is a different set of animals, sizes included.
    const a = populateCreatures(CELL, EARTHWORM, options('wetland', 1)).map((c) => c.lengthMm);
    const b = populateCreatures(CELL, EARTHWORM, options('wetland', 2)).map((c) => c.lengthMm);
    expect(a).not.toEqual(b);
  });

  it("the draw's mean is the cited length, not the range's midpoint, and the skew shows in the median", () => {
    // The exponent is chosen so E[length] = lengthMm exactly
    // (`drawLengthMm`): a uniform draw over the worm's 120-250 mm would
    // average 185, and the island's worms would quietly be a third
    // longer and a third faster than the animal the table cites.
    for (const id of CREATURE_IDS) {
      const species = CREATURE_SPECIES[id];
      let sum = 0;
      const n = 20_000;
      for (let i = 0; i < n; i += 1) sum += drawLengthMm(species, (i + 0.5) / n);
      expect(sum / n, id).toBeCloseTo(species.lengthMm, 3);
    }
    // And over the real hashed population, not merely over the formula.
    const lengths: number[] = [];
    for (let cx = 0; cx < 120; cx += 1) {
      for (let cz = 0; cz < 3; cz += 1) {
        for (const c of populateCreatures({ cx, cz }, EARTHWORM, options('wetland'))) lengths.push(c.lengthMm);
      }
    }
    expect(lengths.length).toBeGreaterThan(2000);
    const mean = lengths.reduce((t, v) => t + v, 0) / lengths.length;
    expect(mean).toBeGreaterThan(EARTHWORM.lengthMm - 3);
    expect(mean).toBeLessThan(EARTHWORM.lengthMm + 3);
    // Right-skewed: many ordinary worms, a few giants, so the median sits below the mean.
    lengths.sort((x, y) => x - y);
    expect(lengths[Math.floor(lengths.length / 2)]).toBeLessThan(mean);
    expect(lengths[lengths.length - 1]).toBeGreaterThan(EARTHWORM.lengthMm * 1.4);
  });

  it('a range that is not a range answers with a length anyway, never a NaN body', () => {
    const noRange: CreatureSpecies = { ...EARTHWORM, lengthRangeMm: [200, 100] };
    expect(drawLengthMm(noRange, 0.5)).toBe(EARTHWORM.lengthMm);
    const flat: CreatureSpecies = { ...EARTHWORM, lengthRangeMm: [150, 150] };
    expect(drawLengthMm(flat, 0.5)).toBe(150);
    for (const u of [NaN, -1, 2, Infinity]) {
      const drawn = drawLengthMm(EARTHWORM, u);
      expect(Number.isFinite(drawn), `${u}`).toBe(true);
      expect(drawn).toBeGreaterThanOrEqual(EARTHWORM.lengthRangeMm[0]);
      expect(drawn).toBeLessThanOrEqual(EARTHWORM.lengthRangeMm[1]);
    }
  });
});

describe('what a creature is born with', () => {
  it('ids are species:cx,cz:n, unique, and positions are inside the cell', () => {
    for (const id of CREATURE_IDS) {
      const list = populateCreatures(CELL, CREATURE_SPECIES[id], options('shrubland'));
      const ids = new Set(list.map((c) => c.id));
      expect(ids.size).toBe(list.length);
      const o = cellOrigin(CELL);
      for (const c of list) {
        expect(c.id).toMatch(new RegExp(`^${id}:12,-4:\\d+$`));
        expect(c.cellKey).toBe('12,-4');
        expect(c.species).toBe(id);
        expect(c.at.wx).toBeGreaterThanOrEqual(o.wx);
        expect(c.at.wx).toBeLessThanOrEqual(o.wx + CELL_SPAN);
        expect(c.at.wz).toBeGreaterThanOrEqual(o.wz);
        expect(c.at.wz).toBeLessThanOrEqual(o.wz + CELL_SPAN);
        expect(c.tier).toBe('far');
        expect(c.alarm).toBe(0);
        expect(Number.isFinite(c.heading)).toBe(true);
        expect(Math.abs(c.heading)).toBeLessThanOrEqual(Math.PI);
      }
    }
  });

  it('phases spread the think clocks; needs start below their thresholds', () => {
    const aphids = populateCreatures(CELL, APHID, options('shrubland'));
    const clocks = new Set(aphids.map((a) => a.sinceThink.toFixed(6)));
    expect(clocks.size).toBeGreaterThan(aphids.length / 2);
    for (const a of aphids) {
      expect(a.sinceThink).toBeCloseTo(a.phase * APHID.thinkS, 12);
      expect(a.hunger).toBeLessThan(APHID.needs.feedAt);
      expect(a.fatigue).toBeLessThan(APHID.needs.restAt);
    }
  });

  it('the population knows nothing of the rung: a species with different caps places the same creatures', () => {
    const richer: CreatureSpecies = {
      ...EARTHWORM,
      population: { ...EARTHWORM.population, caps: { 'ultra-low': 1, low: 1, medium: 1, high: 1, 'ultra-high': 1 } },
    };
    expect(populateCreatures(CELL, richer, options('wetland'))).toEqual(populateCreatures(CELL, EARTHWORM, options('wetland')));
  });
});

describe('who, when somebody has died', () => {
  const kindFor = (id: string): HabitatKind => (id === 'earthworm' ? 'wetland' : 'shrubland');
  const nextIn = (...ids: string[]) => (id: string): number => (ids.includes(id) ? 1 : 0);

  it('the first ones are to the last digit who was always there, asked for or not', () => {
    // Measured before there were generations (v3.0.75), and every worm that anybody has ever met goes by them.
    const [a, b] = populateCreatures(CELL, EARTHWORM, options('wetland'));
    expect([a.at.wx, a.at.wz, a.lengthMm, a.heading, a.phase]).toEqual([20481.6301040947, -5283.998342090245, 120.85446559393121, 0.7502930405110285, 0.20009416388347745]);
    expect([b.at.wx, b.at.wz, b.lengthMm]).toEqual([19885.49202118321, -5745.372280650763, 140.1236230961815]);
    for (const id of CREATURE_IDS) {
      const species = CREATURE_SPECIES[id], plain = options(kindFor(id));
      expect(populateCreatures(CELL, species, { ...plain, generationOf: () => 0 })).toEqual(populateCreatures(CELL, species, plain));
    }
  });

  it('the next in a seat is somebody else in the same cell, always the same one, and nobody else so much as moves', () => {
    for (const id of CREATURE_IDS) {
      const species = CREATURE_SPECIES[id], plain = options(kindFor(id)), first = populateCreatures(CELL, species, plain), taken = first[1].id;
      const later = populateCreatures(CELL, species, { ...plain, generationOf: nextIn(taken) });
      expect(later.map((c) => c.id)).toEqual(first.map((c) => c.id));
      later.forEach((c, i) => { if (c.id !== taken) expect(c).toEqual(first[i]); });
      expect(later[1]).toMatchObject({ id: taken, generation: 1 });
      expect([later[1].at, later[1].lengthMm]).not.toEqual([first[1].at, first[1].lengthMm]);
      expect(populateCreatures(CELL, species, { ...plain, generationOf: nextIn(taken) })).toEqual(later);
      // Asked for by itself it is the same one as in the whole cell.
      expect(populateCreatures(CELL, species, { ...plain, generationOf: nextIn(taken), only: taken })).toEqual([later[1]]);
      expect(populateCreatures(CELL, species, { ...plain, only: `${id}:99,99:0` })).toEqual([]);
    }
  });

  it('how long one is can be told from its address alone, whoever sits there', () => {
    for (const id of CREATURE_IDS) for (const generation of [0, 1, 7]) {
      const species = CREATURE_SPECIES[id];
      for (const c of populateCreatures(CELL, species, { ...options(kindFor(id)), generationOf: () => generation })) {
        expect(lengthMmAt(species, 7, CELL, Number(c.id.split(':')[2]), generation), c.id).toBe(c.lengthMm);
      }
    }
  });

  it('no seat is ever lost to the sea: somebody new who would come up in it comes up where the first one did', () => {
    // The tide line runs through the middle of the square.
    const line = cellOrigin(CELL).wx + CELL_SPAN / 2, many: CreatureSpecies = { ...EARTHWORM, population: { ...EARTHWORM.population, clump: 0.1, perHectare: { ...EARTHWORM.population.perHectare, wetland: 4000 } } };
    const shore = options((at) => (at.wx < line ? 'wetland' : 'sea'), 7, plantsWithShrubs, (at) => (at.wx < line ? 300 : -200)), first = populateCreatures(CELL, many, shore), seats = new Set(first.map((c) => c.id));
    expect(first.length).toBeGreaterThan(20);
    let there = 0;
    for (let generation = 1; generation <= 6; generation += 1) {
      // Only where somebody sat can anybody have died.
      const later = populateCreatures(CELL, many, { ...shore, generationOf: (id) => (seats.has(id) ? generation : 0) });
      expect(later.map((c) => c.id)).toEqual(first.map((c) => c.id));
      later.forEach((c, i) => {
        expect(c.at.wx).toBeLessThan(line);
        if (c.at.wx === first[i].at.wx && c.at.wz === first[i].at.wz) there += 1;
        // Somebody else it is all the same.
        expect([c.generation, c.lengthMm]).toEqual([generation, lengthMmAt(many, 7, CELL, Number(c.id.split(':')[2]), generation)]);
        expect(c.lengthMm).not.toBe(first[i].lengthMm);
      });
    }
    // About every second one, and the others have a spot of their own.
    expect(there / (6 * first.length)).toBeGreaterThan(0.3);
    expect(there / (6 * first.length)).toBeLessThan(0.7);
  });

  it('a simulation makes that one anew where it is told to, leaves the rest be, and finds the same one again after it has been away', () => {
    const generations = new Map<string, number>(), { habitatAt, plantsOf } = options('wetland');
    const ground: CreatureWorld = {
      policy: { predation: 'off' }, groundAt: () => 500, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), habitatAt, plantsOf, inBounds: () => true, inwardTarget: (at) => at, resourcesOf: () => null, water: null,
      weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: false }), disturbances: () => [],
    };
    const sim = new CreatureSim({ world: ground, species: [EARTHWORM], seed: 7, rung: 'medium', generationOf: (of) => generations.get(of) ?? 0 });
    const here = world((CELL.cx + 0.5) * CELL_SPAN, (CELL.cz + 0.5) * CELL_SPAN), away = world(here.wx + 60 * CELL_SPAN, here.wz), id = 'earthworm:12,-4:1', beside = 'earthworm:12,-4:0';
    const run = (at: WorldPoint): void => { for (let i = 0; i < 90; i += 1) sim.update(at, 1 / 30); };
    run(here);
    const was = sim.creature(id)!, other = sim.creature(beside)!;
    expect([was.generation, other.generation]).toEqual([0, 0]);
    // Whoever is asked has changed its mind, and says so.
    generations.set(id, 1);
    run(here);
    expect(sim.creature(id)).toBe(was);
    sim.renew();
    run(here);
    const now = sim.creature(id)!;
    expect(now).not.toBe(was);
    expect([now.generation, now.lengthMm]).toEqual([1, lengthMmAt(EARTHWORM, 7, CELL, 1, 1)]);
    expect(sim.creatures().filter((c) => c.id === id)).toEqual([now]);
    expect(sim.creature(beside)).toBe(other);
    // Told again, with nobody else anywhere, nothing happens.
    sim.renew();
    expect(sim.creature(id)).toBe(now);
    // The square is forgotten and made again.
    run(away);
    expect(sim.creature(id)).toBeNull();
    run(here);
    expect(sim.creature(id)).not.toBe(now);
    expect(sim.creature(id)).toMatchObject({ generation: 1, lengthMm: now.lengthMm });
  });
});

describe('who begins anew when somebody comes near', () => {
  const { habitatAt, plantsOf } = options('wetland'), here = world((CELL.cx + 0.5) * CELL_SPAN, (CELL.cz + 0.5) * CELL_SPAN);
  const land: CreatureWorld = {
    policy: { predation: 'off' }, groundAt: () => 500, normalAt: () => ({ nx: 0, ny: 1, nz: 0 }), habitatAt, plantsOf, inBounds: () => true, inwardTarget: (at) => at, resourcesOf: () => null, water: null,
    weather: () => ({ rainMmHr: 0, windX: 0, windZ: 0, night: false }), disturbances: () => [],
  };
  /** Two of a kind at a time, so that a few steps are enough for somebody to be left behind. */
  const few = (species: CreatureSpecies): CreatureSpecies => ({ ...species, population: { ...species.population, clump: 0.1, perHectare: { ...species.population.perHectare, wetland: 1500 }, caps: { 'ultra-low': 2, low: 2, medium: 2, high: 2, 'ultra-high': 2 } } });
  const run = (sim: CreatureSim, at: WorldPoint, seconds: number): void => { for (let i = 0; i < seconds * 30; i += 1) sim.update(at, 1 / 30); };

  it('is at what somebody else says it was at, on the spot where it is, and is asked again only when it has been left', () => {
    const asked: { id: string; sleptS: number }[] = [];
    const sim = new CreatureSim({ world: land, species: [few(HOUSEFLY)], seed: 7, rung: 'medium', begins: ({ id }, sleptS) => {
      asked.push({ id, sleptS });
      return { behaviour: 'rest', untilS: 40, hunger: 0.3, fatigue: 0.7 };
    } });
    sim.update(here, 1 / 30);
    const [fly] = sim.creatures(), spot = { ...fly.at };
    expect(sim.creatures()).toHaveLength(2);
    expect(asked.map(({ id }) => id).sort()).toEqual(sim.creatures().map((c) => c.id).sort());
    expect(asked.every(({ sleptS }) => sleptS === Infinity)).toBe(true);
    expect(fly).toMatchObject({ behaviour: 'rest', behaviourUntilS: 40, height: 500, target: null });
    run(sim, here, 20);
    expect(asked).toHaveLength(2);
    expect(fly).toMatchObject({ behaviour: 'rest', at: spot });
    // Others are nearer over there, and those two are left behind for a while.
    run(sim, world(here.wx + 500, here.wz + 500), 10);
    expect(sim.creatures().map((c) => c.id)).not.toContain(fly.id);
    run(sim, here, 1);
    const again = asked.filter(({ id }) => id === fly.id);
    expect(again).toHaveLength(2);
    expect(again[1].sleptS).toBeGreaterThan(8);
    expect(again[1].sleptS).toBeLessThan(12);
  });

  it('sits down where it was left up in the air, and goes on as it was when nobody knows', () => {
    let knows = false;
    const flies = new CreatureSim({ world: land, species: [few(HOUSEFLY)], seed: 7, rung: 'medium', begins: () => (knows ? { behaviour: 'idle', untilS: 5, hunger: 0, fatigue: 0 } : null) });
    // Until one of them is up.
    let up: CreatureState | undefined;
    for (let i = 0; i < 3000 && up === undefined; i += 1) {
      flies.update(here, 1 / 30);
      up = flies.creatures().find((c) => c.behaviour === 'fly' && c.height > 505);
    }
    const { id, height, at } = up!, far = world(here.wx + 700, here.wz + 700);
    flies.update(far, 1 / 30);
    flies.update(world(up!.at.wx, up!.at.wz), 0);
    expect(flies.creatures().find((c) => c.id === id)).toMatchObject({ behaviour: 'fly', height, at });
    flies.update(far, 1 / 30);
    knows = true;
    flies.update(world(up!.at.wx, up!.at.wz), 0);
    expect(flies.creatures().find((c) => c.id === id)).toMatchObject({ behaviour: 'idle', height: 500, at });
    // Nobody is told to do what it can't.
    const wrong = new CreatureSim({ world: land, species: [few(EARTHWORM)], seed: 7, rung: 'medium', begins: () => ({ behaviour: 'fly', untilS: 1, hunger: 0, fatigue: 0 }) });
    expect(() => wrong.update(here, 1 / 30)).toThrow(/fly/);
  });
});
