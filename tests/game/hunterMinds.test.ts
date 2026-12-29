/** All the animals that fight back near her together: who lives where, who gets a mind and how often it is stepped, what that costs, and their wounds as a fight asks for them. */
import { describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { CELL_SPAN, cellAt } from '../../src/engine/world/objects/cells';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { HUNTERS } from '../../src/game/hunters/acts';
import type { HunterKey } from '../../src/game/hunters/contract';
import type { HunterSeat } from '../../src/game/hunters/mind/contract';
import { lairsIn, seatsBy, type Lair } from '../../src/game/hunters/mind/lairs';
import { Minds } from '../../src/game/hunters/mind/Minds';
import { MINDS } from '../../src/game/hunters/mind/numbers';
import { PLACES_ON, zoneOf } from '../../src/game/hunters/places';
import { insectParts } from '../../src/game/life/names';
import { nestAround } from '../../src/game/nest/catalog';
import { DEFAULT_SETTINGS, FIGHT, HARVEST } from '../../src/game/settings';
import { metresFromNest } from '../../src/game/wild/levels';
import { CREATURES } from '../../src/game/wild/species';
import { PLACES, testIsland } from './groundIsland';
import { at, BEETLE, BOTH, counted, handMade, realGround, seatOf, somebody, SPIDER, type Counted, type Told } from './hunterMindRig';
import { REGIONS, regionAt } from '../../src/game/world/regions';

const DT = 1 / 60;

/** Those that live at these places, and she among them. */
function crowd(homes: readonly (readonly [HunterKey, number, number])[], ground: Counted = counted(handMade())) {
  const seats = homes.map(([species, x, z], n): HunterSeat => seatOf(species, at(x, z), n)), asked: number[] = [], health = new Map<string, number>();
  const minds = new Minds({ ground, seats: (p, within) => { asked.push(within); return seats.filter((s) => (health.get(s.name) ?? 1) > 0 && Math.hypot(s.at.wx - p.wx, s.at.wz - p.wz) < within); } }), her: Told = somebody('me', at(0, 0));
  const plays = (seconds: number, each?: () => void): void => {
    for (let i = Math.round(seconds / DT); i > 0; i -= 1) {
      each?.();
      ground.asked = 0;
      minds.update({ at: her.at, all: [her], light: 1, temper: 100, dt: DT, left: (name) => health.get(name) ?? 1 });
    }
  };
  return { minds, her, plays, seats, asked, health, ground };
}

describe('all of them near her', () => {
  it('get a mind each, keep it while they are near, and are forgotten when she is far away', () => {
    const { minds, her, plays, seats, asked } = crowd([[SPIDER, 40, 0], [BEETLE, 300, 60], [SPIDER, 900, 0]]);
    plays(1);
    expect(minds.moved.map((m) => m.name)).toEqual([seats[0].name, seats[1].name]);
    const first = minds.find(seats[0].name);
    expect(minds.find(seats[2].name)).toBeNull();
    // It isn't asked in every frame who lives there.
    expect(asked.length).toBe(1);
    her.at = at(500, 0);
    plays(0.1);
    expect(minds.moved.map((m) => m.name)).toEqual(seats.map((s) => s.name));
    expect(minds.find(seats[0].name)).toBe(first);
    her.at = at(1400, 0);
    plays(0.1);
    expect(minds.moved.map((m) => m.name)).toEqual([seats[2].name]);
    // Back again it is there once more, at its own place.
    her.at = at(0, 0);
    plays(0.1);
    expect(minds.find(seats[0].name)).not.toBe(first);
    expect(minds.moved).toHaveLength(2);
  });

  it('stand on the ground from their first frame on', () => {
    const { minds, plays } = crowd([[SPIDER, 40, 0], [BEETLE, 300, 60], [SPIDER, 420, -100]], counted(handMade([], () => 77)));
    plays(DT);
    expect(minds.moved).toHaveLength(3);
    for (const { height } of minds.moved) expect(height).toBeCloseTo(77, 6);
    for (const { forward: { x, z } } of minds.moved) expect(Math.hypot(x, z)).toBeCloseTo(1, 6);
  });

  it('think in every frame when they are near, and only now and then when they are far, but no less far in a second', () => {
    const { minds, plays } = crowd([[SPIDER, 30, 0], [SPIDER, 300, 0]]), [near, far] = [0, 0].map(() => new Set<string>()), were = (): void => {
      const [a, b] = minds.moved;
      if (a === undefined) return;
      near.add(`${a.since}`);
      far.add(`${b.since}`);
    };
    plays(4, were);
    expect(near.size).toBeGreaterThan(200);
    expect(far.size).toBeLessThan(near.size / 6);
    // Time goes by for it as for the other.
    const [a, b] = minds.moved;
    expect(Math.abs((minds.find(a.name)?.breath ?? 0) - (minds.find(b.name)?.breath ?? 1))).toBeLessThan(1e-9);
  });

  it('say whom somebody has to be kept from and what they have done, in the same lists every time', () => {
    const { minds, her, plays } = crowd([[SPIDER, 4, 0], [SPIDER, 200, 0]]), { moved, threats, blows } = minds, all: string[] = [];
    plays(12, () => { for (const b of minds.blows) all.push(`${b.attack} ${b.on}`); });
    expect(minds.moved).toBe(moved);
    expect(minds.threats).toBe(threats);
    expect(minds.blows).toBe(blows);
    expect(all.length).toBeGreaterThan(0);
    expect(new Set(all)).toEqual(new Set(['bite me']));
    plays(5, () => { for (const t of threats) expect(t.after).toBe('me'); });
    // Down in a nest there is nobody to keep from it, though she is on the list.
    her.height = -4;
    plays(0.6);
    expect(threats).toHaveLength(0);
  });

  it('ask nothing dear about any place farther from her than the game has laid out round her, and few questions together', () => {
    // The first question about a place nobody has asked about takes a hundred times as long as any later one: this is what made a frame take 10 ms.
    const inner = realGround(), { wx, wz } = PLACES.forest, her = somebody('me', world(wx, wz));
    let farthest = 0, asked = 0, most = 0, all = 0, frames = 0;
    const ground: Counted = { ...counted(inner), nearest: (p, height, out) => { asked += 1; farthest = Math.max(farthest, Math.hypot(p.wx - her.at.wx, p.wz - her.at.wz)); return inner.nearest(p, height, out); } };
    const homes: HunterSeat[] = Array.from({ length: 40 }, (_, n) => seatOf(n % 2 === 0 ? SPIDER : BEETLE, world(wx + 45 * (n % 8) - 60, wz + 50 * Math.floor(n / 8) - 100), n)), minds = new Minds({ ground, seats: () => homes });
    her.height = inner.groundAt(her.at);
    for (let i = 0; i < 20 / DT; i += 1) {
      her.at = world(wx + 6 * i * DT, wz);
      her.height = inner.groundAt(her.at);
      asked = 0;
      minds.update({ at: her.at, all: [her], light: 1, temper: 100, dt: DT, left: () => 1 });
      expect(minds.questions).toBe(asked);
      all += asked;
      most = Math.max(most, asked);
      frames += 1;
    }
    expect(minds.moved.length).toBe(40);
    expect(all).toBeGreaterThan(500);
    // 65 cm, and as far ahead as one of them feels or leaps.
    expect(farthest).toBeLessThan(75);
    expect(all / frames).toBeLessThan(8);
    expect(most).toBeLessThan(40);
  });

  it('one that has died lies there until it is let go of, and then its seat is empty until the host says that somebody sits there again', () => {
    const { minds, plays, seats: [{ name }], health } = crowd([[SPIDER, 30, 0]]);
    plays(1);
    minds.find(name)?.dies();
    plays(5);
    expect(minds.moved[0].act).toBe('lies');
    health.set(name, 0);
    minds.leave(name);
    plays(6);
    expect(minds.moved).toHaveLength(0);
    health.set(name, 1);
    plays(6);
    expect(minds.moved[0].act).not.toBe('lies');
  });
});

/** A place of its body that belongs to that part. */
const placeOf = (species: HunterKey, zone: string): number => Array.from({ length: PLACES_ON[species] - 2 }, (_, i) => i + 1).find((p) => zoneOf(species, p) === zone) as number;

describe('the wounds of one of them', () => {
  it('count for more or less by where the bite was, and its mind hears whose it was', () => {
    for (const species of BOTH) {
      const { minds, her, plays, seats: [{ name, stats }] } = crowd([[species, 20, 0]]);
      her.at = at(17, 0);
      plays(0.1);
      const prey = minds.prey(name);
      if (prey === null) throw new Error('nobody there');
      expect(prey).toMatchObject({ size: 1, most: Math.round(stats.health), health: Math.round(stats.health), mood: 'fights', unhurt: Infinity });
      for (const [zone, counts] of Object.entries(HUNTERS[species].zones)) {
        const { health } = prey;
        prey.bite(10, placeOf(species, zone), 'me');
        expect(health - prey.health, `${species} ${zone}`).toBeCloseTo(10 * counts, 9);
        expect(prey.unhurt).toBe(0);
        prey.unbite(10, placeOf(species, zone));
        expect(prey.health).toBeCloseTo(health, 9);
      }
      plays(2);
      expect(minds.find(name)?.after, species).toBe('me');
      expect(minds.prey('i:jumping-spider:99.99.0')).toBeNull();
    }
  });

  it('are the end of it when nothing is left, and it is dead for a while before it is something to eat', () => {
    for (const species of BOTH) {
      const { minds, plays, seats: [{ name }] } = crowd([[species, 20, 0]]);
      plays(0.1);
      const prey = minds.prey(name);
      if (prey === null) throw new Error('nobody there');
      prey.bite(1e6, placeOf(species, 'back'), 'me');
      expect(prey).toMatchObject({ health: 0, mood: 'dead' });
      expect(prey.since).toBeLessThanOrEqual(0);
      // No bite counts any more, nor does taking one back.
      prey.unbite(1e6, 1);
      expect(prey.health).toBe(0);
      let act = '';
      for (let i = 0; i < 600 && prey.since < HARVEST.rests; i += 1) {
        plays(DT);
        act = minds.moved[0].act;
      }
      expect(act, species).toBe('lies');
    }
  });

  it('mend by themselves as the host has it, and what the host says counts again once nobody is at it', () => {
    const { minds, plays, seats: [{ name }], health } = crowd([[BEETLE, 30, 0]]);
    plays(0.1);
    const prey = minds.prey(name);
    if (prey === null) throw new Error('nobody there');
    prey.bite(400, placeOf(BEETLE, 'back'), 'somebody');
    const hurt = prey.health;
    // The host hasn't heard of it yet, and that changes nothing.
    plays(20);
    expect((prey.health - hurt) / prey.most).toBeCloseTo(20 / (CREATURES[BEETLE].mends * 60), 4);
    health.set(name, 0.8);
    plays(26);
    expect(prey.health / prey.most).toBeCloseTo(0.8, 9);
    // Another phone, or the host itself, has brought it down.
    health.set(name, 0);
    plays(0.1);
    expect(prey.mood).toBe('dead');
  });

  it('say how wildly it throws itself about, never so that anybody is thrown but by a blow of its own', () => {
    const { minds, her, plays, seats: [{ name }] } = crowd([[BEETLE, 3, 0]]), wild = new Map<string, number>();
    plays(0.1);
    her.hangsOn = name;
    const prey = minds.prey(name);
    let thrown = 0;
    plays(12, () => {
      wild.set(minds.moved[0]?.act ?? '', prey?.wild ?? 0);
      thrown += minds.blows.filter((b) => b.attack === 'shake').length;
      expect(prey?.mood).toBe(minds.moved[0].act === 'shakes' ? 'thrashes' : 'fights');
    });
    expect(thrown).toBeGreaterThan(0);
    expect(wild.get('shakes')).toBeGreaterThan(0.3);
    for (const w of wild.values()) expect(w).toBeLessThan(FIGHT.throws);
    expect(wild.get('stands')).toBe(0);
  });
});

describe('where they live', () => {
  const { habitatAt, baseHeight } = testIsland(), land = { habitatAt, groundAt: baseHeight };
  const round = (p: WorldPoint, squares: number, species: HunterKey, many = 1): Lair[] => {
    const { cx, cz } = cellAt(p), out: Lair[] = [];
    for (let x = -squares; x <= squares; x += 1) for (let z = -squares; z <= squares; z += 1) out.push(...lairsIn({ cx: cx + x, cz: cz + z }, species, WORLD_SEED, land, many));
    return out;
  };

  it('is the same every time it is asked, and each has the name of its seat', () => {
    for (const species of BOTH) {
      const all = round(PLACES.forest, 4, species);
      expect(all.length).toBeGreaterThan(20);
      expect(round(PLACES.forest, 4, species)).toEqual(all);
      expect(new Set(all.map((l) => l.name)).size).toBe(all.length);
      for (const { name, at: home } of all) {
        const { cx, cz } = cellAt(home);
        expect(insectParts(name)).toMatchObject({ species, cx, cz });
      }
      // With twice as many everybody who was there is there still.
      const twice = round(PLACES.forest, 4, species, 2), names = new Set(twice.map((l) => `${l.name} ${l.at.wx} ${l.at.wz}`));
      expect(twice.length).toBeGreaterThan(all.length * 1.7);
      for (const l of all) expect(names.has(`${l.name} ${l.at.wx} ${l.at.wz}`)).toBe(true);
    }
    // One species says nothing about the other.
    expect(round(PLACES.forest, 2, SPIDER).map((l) => l.at)).not.toEqual(round(PLACES.forest, 2, BEETLE).map((l) => l.at));
  });

  it('is never on the mound of a nest, nor in the water, nor on a steep slope', () => {
    let many = 0, nests = 0;
    for (const p of Object.values(PLACES)) {
      const nest = nestAround(p.wx, p.wz, 40_000);
      if (nest !== null) nests += 1;
      for (const species of BOTH) for (const middle of nest === null ? [p] : [p, nest.at]) for (const { at: home } of round(middle, 5, species, 3)) {
        many += 1;
        const { slopeDegrees, kind } = habitatAt(home);
        expect(metresFromNest(home)).toBeGreaterThanOrEqual(0.5);
        expect(baseHeight(home)).toBeGreaterThan(0);
        expect(slopeDegrees).toBeLessThanOrEqual(MINDS[species].lives.steepest);
        expect(kind).not.toBe('sea');
      }
    }
    expect(nests).toBeGreaterThan(0);
    expect(many).toBeGreaterThan(1000);
  });

  it('has as many of them as the table says for that land, and the beetle keeps to the woods', () => {
    const per = (p: WorldPoint, species: HunterKey): { readonly found: number; readonly meant: number } => {
      const { cx, cz } = cellAt(p);
      let found = 0, meant = 0;
      for (let x = -9; x <= 9; x += 1) for (let z = -9; z <= 9; z += 1) {
        const middle = world((cx + x + 0.5) * CELL_SPAN, (cz + z + 0.5) * CELL_SPAN);
        if (metresFromNest(middle) < 40) continue;
        found += lairsIn({ cx: cx + x, cz: cz + z }, species, WORLD_SEED, land).length;
        const { perHectare, times, regions, byDifficulty } = MINDS[species].lives, { id, difficulty } = regionAt(middle);
        meant += (perHectare[habitatAt(middle).kind] ?? 0) * times * (regions[id] ?? 1) * byDifficulty[difficulty - 1] * (CELL_SPAN / 10_000) ** 2;
      }
      return { found, meant };
    };
    for (const [p, species] of [[PLACES.grass, SPIDER], [PLACES.forest, BEETLE], [PLACES.forest, SPIDER]] as const) {
      const { found, meant } = per(p, species);
      expect(meant).toBeGreaterThan(60);
      expect(found / meant).toBeGreaterThan(0.7);
      expect(found / meant).toBeLessThan(1.2);
    }
    expect(per(PLACES.beach, BEETLE).found).toBeLessThan(per(PLACES.forest, BEETLE).found / 5);
  });

  it('has half as many spiders in an easy region and twice as many in a hard one, and the beetle where the workbook says', () => {
    // The same land each time, so that only the region counts: how many there are against what that land alone would have.
    const share = (id: string, species: HunterKey): number => {
      const { at: { wx, wz } } = REGIONS.find((r) => r.id === id)!;
      let found = 0, land1 = 0;
      for (let x = -16; x <= 16; x += 1) for (let z = -16; z <= 16; z += 1) {
        const cell = cellAt(world(wx + x * 3 * CELL_SPAN, wz + z * 3 * CELL_SPAN)), middle = world((cell.cx + 0.5) * CELL_SPAN, (cell.cz + 0.5) * CELL_SPAN), { kind, slopeDegrees } = habitatAt(middle);
        if (regionAt(middle).id !== id || kind === 'sea' || slopeDegrees > 20) continue;
        found += lairsIn(cell, species, WORLD_SEED, land).length;
        land1 += (MINDS[species].lives.perHectare[kind] ?? 0) * MINDS[species].lives.times * (CELL_SPAN / 10_000) ** 2;
      }
      expect(land1, id).toBeGreaterThan(4);
      return found / land1;
    };
    const spiders = ['kealia', 'wailua-forest', 'wainiha'].map((id) => share(id, SPIDER));
    [0.5, 1, 2].forEach((times, i) => expect(Math.abs(spiders[i] / times - 1), `${times}`).toBeLessThan(0.35));
    expect(share('kokee', BEETLE)).toBeGreaterThan(2.2);
    for (const id of ['mana', 'kekaha', 'polihale', 'poipu', 'mahaulepu']) expect(share(id, BEETLE), id).toBe(0);
  });

  it('is told with who sits there, and nobody whose seat is empty', () => {
    const empty = new Set<string>(), seats = seatsBy({ seed: WORLD_SEED, ...land, sitters: { generationOf: () => 0, isIn: (name) => !empty.has(name) }, settings: () => DEFAULT_SETTINGS, many: () => 4 }), all = seats(PLACES.grass, 900);
    expect(all.length).toBeGreaterThan(3);
    for (const { name, species, size, at: home, stats: { health, stamina, bite } } of all) {
      expect(Math.hypot(home.wx - PLACES.grass.wx, home.wz - PLACES.grass.wz)).toBeLessThanOrEqual(900);
      expect(insectParts(name)?.species).toBe(species);
      expect(size).toBeGreaterThan(0.5);
      expect(health).toBeGreaterThan(300);
      expect(stamina).toBeGreaterThan(50);
      expect(bite).toBeGreaterThan(10);
    }
    empty.add(all[0].name);
    expect(seats(PLACES.grass, 900).map((s) => s.name)).toEqual(all.slice(1).map((s) => s.name));
  });
});
