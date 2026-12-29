/** All the animals that fight back near her together: who lives where, who gets a mind and how often it is stepped, what that costs, and their wounds as a fight asks for them. */
import { describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { CELL_SPAN, cellAt } from '../../src/engine/world/objects/cells';
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { HUNTERS } from '../../src/game/hunters/acts';
import type { HunterKey } from '../../src/game/hunters/contract';
import type { HunterSeat } from '../../src/game/hunters/mind/contract';
import { lairsIn, seatsBy, type Lair } from '../../src/game/hunters/mind/lairs';
import { Minds, type MindsOptions } from '../../src/game/hunters/mind/Minds';
import { SPIDER as SPIDER_NUMBERS } from '../../src/game/hunters/mind/numbers';
import { PLACES_ON, zoneOf } from '../../src/game/hunters/places';
import { insectParts } from '../../src/game/life/names';
import { DEFAULT_SETTINGS, FIGHT, HARVEST, type WorldSettings } from '../../src/game/settings';
import { CREATURES } from '../../src/game/wild/species';
import { perHectareAt } from '../../src/game/wildlife/density';
import { habitsFor } from '../../src/game/wildlife/habits';
import { kindFor } from '../../src/game/wildlife/kinds';
import { HECTARES, Wildlife } from '../../src/game/wildlife/Wildlife';
import { PLACES, testIsland } from './groundIsland';
import { ALL, at, BEETLE, counted, handMade, HUNGRY, lightFor, realGround, seatOf, somebody, SPIDER, type Counted, type Told } from './hunterMindRig';

const DT = 1 / 60;

/** Those that live at these places, and she among them. */
function crowd(homes: readonly (readonly [HunterKey, number, number])[], ground: Counted = counted(handMade()), room?: MindsOptions['room']) {
  const seats = homes.map(([species, x, z], n): HunterSeat => seatOf(species, at(x, z), n)), asked: number[] = [], health = new Map<string, number>();
  const minds = new Minds({ ground, room, seats: (p, within) => { asked.push(within); return seats.filter((s) => (health.get(s.name) ?? 1) > 0 && Math.hypot(s.at.wx - p.wx, s.at.wz - p.wz) < within); } }), her: Told = somebody('me', at(0, 0));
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
    // Back again it is there once more.
    her.at = at(0, 0);
    plays(0.1);
    expect(minds.find(seats[0].name)).not.toBe(first);
    expect(minds.moved).toHaveLength(2);
  });

  it('go on from where they were when she comes back soon, and are at their own place again when she was away for long', () => {
    for (const [away, isThere] of [[60, true], [700, false]] as const) {
      const { minds, her, plays, seats: [{ name, at: home }] } = crowd([[SPIDER, 60, 0]]), where = (): WorldPoint => minds.moved.find((m) => m.name === name)!.at, off = (p: WorldPoint): number => Math.hypot(p.wx - where().wx, p.wz - where().wz);
      plays(DT);
      // Until it has gone off some way.
      for (let i = 0; i < 60 && off(home) < 8; i += 1) plays(1);
      const was = where(), { hunger } = minds.find(name)!;
      expect(off(home)).toBeGreaterThan(8);
      her.at = at(5000, 0);
      plays(away);
      expect(minds.moved).toHaveLength(0);
      her.at = at(0, 0);
      plays(DT);
      expect(off(was) < 1, `${away} s`).toBe(isThere);
      expect(off(home) < 1, `${away} s`).toBe(!isThere);
      // As hungry as she was, and a little more for the time that has gone by. Or as whoever gave us the seat says.
      if (isThere) expect(minds.find(name)?.hunger).toBeCloseTo(hunger + away / 60 / SPIDER_NUMBERS.habits.hunger.lasts, 4);
      else expect(minds.find(name)?.hunger).toBeCloseTo(HUNGRY, 3);
    }
  });

  it('are no more than there is room for: the nearest, one that thinks already before one that is as near, and never is one forgotten that is after somebody', () => {
    let most = 2;
    const told: number[][] = [], { minds, her, plays, seats } = crowd([[SPIDER, 40, 0], [SPIDER, 90, 0], [SPIDER, 200, 0], [BEETLE, 300, 60]], undefined, (species, far) => {
      if (species === SPIDER) told.push([...far]);
      return Math.min(far.length, most);
    });
    const there = (): string[] => minds.moved.map((m) => m.name).sort(), names = (...n: number[]): string[] => n.map((i) => seats[i].name).sort();
    plays(0.1);
    expect(there()).toEqual(names(0, 1, 3));
    expect(told).toEqual([[40, 90, 200]]);
    // Halfway between the second and the third the second keeps its place, and farther on the third has come nearer than either.
    her.at = at(146, 0);
    plays(0.1);
    expect(there()).toEqual(names(0, 1, 3).filter((n) => n !== seats[0].name).concat(seats[2].name).sort());
    her.at = at(240, 0);
    plays(0.1);
    expect(there()).toEqual(names(1, 2, 3));
    // One goes for her, and then there is no room left for anybody. It is asked in every frame: the others are gone at once, and that one only when it has calmed down.
    let after = 0, wasCalm = true;
    her.going.x = 8;
    plays(30, () => {
      const third = minds.find(seats[2].name);
      if (third === null) return;
      wasCalm = third.isCalm;
      her.at = world(third.moved.at.wx + 12, third.moved.at.wz);
      if (!wasCalm) most = 0;
      if (most > 0) return;
      after += 1;
      minds.leave('nobody');
      if (after > 2) expect(there()).toEqual(names(2));
    });
    expect(after).toBeGreaterThan(60);
    expect(wasCalm).toBe(true);
    expect(minds.moved).toHaveLength(0);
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

describe('they are there for each other', () => {
  /** Two of a kind, one right before the other's home or right at its side, which neither suffers. Nobody else is there. */
  function pair(species: HunterKey, temper: number): { readonly minds: Minds; readonly plays: (seconds: number, each?: () => boolean) => void; readonly one: string; readonly two: string } {
    const one = seatOf(species, at(0, 0), 1), two = seatOf(species, at(species === BEETLE ? 1.3 : 3, 0), 2), minds = new Minds({ ground: handMade(), seats: () => [one, two] });
    return {
      minds, one: one.name, two: two.name,
      plays: (seconds, each) => {
        for (let i = Math.round(seconds / DT); i > 0; i -= 1) {
          minds.update({ at: at(0, 0), all: [], light: lightFor(species), temper, dt: DT, left: () => 1 });
          if (each?.() === true) return;
        }
      },
    };
  }

  it('notice each other, and strike each other, and it hurts', () => {
    for (const species of ALL) {
      const { minds, plays, one, two } = pair(species, 100);
      let hit = '', had = 0, answers = false;
      plays(90, () => {
        for (const { by, on } of minds.blows) if (by === one) hit = on;
        if (hit === '') had = minds.prey(two)?.health ?? 0;
        return hit !== '';
      });
      expect(hit, species).toBe(two);
      expect(minds.prey(two)?.health, species).toBeLessThan(had);
      // It answers whoever has struck it.
      plays(20, () => (answers ||= minds.find(two)?.after === one));
      expect(answers, species).toBe(true);
    }
  });

  it('but a spider lets a beetle be, which is nothing to eat for her, and the beetle whoever doesn’t stand before its jaws', () => {
    const seats = [seatOf(SPIDER, at(0, 0), 1), seatOf(BEETLE, at(9, 0), 2)], minds = new Minds({ ground: handMade(), seats: () => seats });
    for (let i = 0; i < 60 / DT; i += 1) {
      minds.update({ at: at(0, 0), all: [], light: 1, temper: 100, dt: DT, left: () => 1 });
      expect(minds.find(seats[0].name)?.after).toBeNull();
    }
  });

  it('and one that has been brought down by another is told of once, and nobody goes for it any more', () => {
    const { minds, plays, one, two } = pair(BEETLE, 0), told: string[] = [];
    let after = 0;
    plays(1);
    minds.prey(two)?.bite(minds.prey(two)!.most * 0.9, 3, 'a1');
    plays(120, () => {
      if (told.length > 0 && minds.blows.some(({ on }) => on === two)) after += 1;
      for (const { name, by } of minds.fallen) told.push(`${name === two} ${by === one}`);
      return false;
    });
    expect(told).toEqual(['true true']);
    expect(after).toBe(0);
    expect(minds.moved.find((m) => m.name === two)?.act).toBe('lies');
    expect(minds.find(one)?.after).toBeNull();
  });

  it('and small ones are in nobody’s way and nobody’s company: with a dozen worms about her, which she doesn’t eat, a spider does what she does without', () => {
    const plays = (small: readonly Told[]): string => {
      const minds = new Minds({ ground: handMade(), seats: () => [seatOf(SPIDER, at(0, 0), 5)] }), her = somebody('a1', at(9, 0));
      for (let i = 0; i < 25 / DT; i += 1) minds.update({ at: her.at, all: [her, ...small], light: 1, temper: 100, dt: DT, left: () => 1 });
      return JSON.stringify([minds.moved[0].at, minds.moved[0].act]);
    };
    const worms = Array.from({ length: 12 }, (_, i) => somebody(`i:earthworm:1.1.${i}`, at(Math.cos(i) * (1 + (i % 4)), Math.sin(i) * (1 + (i % 4))), { what: 'earthworm', counts: 0, length: 9 }));
    expect(plays(worms)).toBe(plays([]));
  });
});

/** A place of its body that belongs to that part. */
const placeOf = (species: HunterKey, zone: string): number => Array.from({ length: PLACES_ON[species] - 2 }, (_, i) => i + 1).find((p) => zoneOf(species, p) === zone) as number;

describe('the wounds of one of them', () => {
  it('count for more or less by where the bite was, and its mind hears whose it was', () => {
    for (const species of ALL) {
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
      // It is after her, or it is one of those that get away.
      const mind = minds.find(name);
      expect(mind?.after === 'me' || (habitsFor(species)!.defends.runs > 0 && mind?.tells.doing === 'flees'), `${species} ${mind?.tells.doing}`).toBe(true);
      expect(minds.prey('i:jumping-spider:99.99.0')).toBeNull();
    }
  });

  it('are the end of it when nothing is left, and it is dead for a while before it is something to eat', () => {
    for (const species of ALL) {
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
  const living = (settings: WorldSettings = DEFAULT_SETTINGS): Wildlife => new Wildlife({ seed: WORLD_SEED, habitatAt, settings: () => settings });
  const round = (p: WorldPoint, squares: number, species: HunterKey, wildlife = living()): Lair[] => {
    const { cx, cz } = cellAt(p), out: Lair[] = [];
    for (let x = -squares; x <= squares; x += 1) for (let z = -squares; z <= squares; z += 1) out.push(...lairsIn({ cx: cx + x, cz: cz + z }, species, WORLD_SEED, wildlife, land));
    return out;
  };

  it('is the same every time it is asked, and each has the name of its seat', () => {
    for (const species of ALL) {
      const all = round(PLACES.forest, 6, species);
      expect(all.length).toBeGreaterThan(20);
      expect(round(PLACES.forest, 6, species)).toEqual(all);
      expect(new Set(all.map((l) => l.name)).size).toBe(all.length);
      for (const { name, at: home } of all) {
        const { cx, cz } = cellAt(home);
        expect(insectParts(name)).toMatchObject({ species, cx, cz });
      }
      // With twice as many everybody who was there is there still.
      const twice = round(PLACES.forest, 6, species, living({ ...DEFAULT_SETTINGS, wildMany: 2 })), names = new Set(twice.map((l) => `${l.name} ${l.at.wx} ${l.at.wz}`));
      expect(twice.length).toBeGreaterThan(all.length * 1.7);
      for (const l of all) expect(names.has(`${l.name} ${l.at.wx} ${l.at.wz}`)).toBe(true);
    }
    // One species says nothing about the other.
    expect(round(PLACES.forest, 2, SPIDER).map((l) => l.at)).not.toEqual(round(PLACES.forest, 2, BEETLE).map((l) => l.at));
  });

  it('has as many of them as the workbook says for that land, and the beetle keeps to the woods', () => {
    const found = (p: WorldPoint, species: HunterKey): number => round(p, 9, species).length;
    for (const [p, species, kind] of [[PLACES.grass, SPIDER, 'grassland'], [PLACES.forest, BEETLE, 'forest'], [PLACES.forest, SPIDER, 'forest']] as const) {
      // By the land in the middle of each square, for the few that live on the border of another it doesn't matter here.
      const { cx, cz } = cellAt(p);
      let meant = 0, same = 0;
      for (let x = -9; x <= 9; x += 1) for (let z = -9; z <= 9; z += 1) {
        const middle = world((cx + x + 0.5) * CELL_SPAN, (cz + z + 0.5) * CELL_SPAN), there = habitatAt(middle).kind;
        meant += perHectareAt(kindFor(species), middle, there) * HECTARES;
        if (there === kind) same += 1;
      }
      expect(same, kind).toBeGreaterThan(100);
      expect(found(p, species) / meant).toBeGreaterThan(0.7);
      expect(found(p, species) / meant).toBeLessThan(1.25);
    }
    expect(found(PLACES.beach, BEETLE)).toBeLessThan(found(PLACES.forest, BEETLE) / 5);
  });

  it('is told with who sits there, and nobody whose seat is empty', () => {
    const empty = new Set<string>(), settings = { ...DEFAULT_SETTINGS, wildMany: 4 };
    const seats = seatsBy({ seed: WORLD_SEED, ...land, wildlife: living(settings), sitters: { generationOf: () => 0, isIn: (name) => !empty.has(name) }, settings: () => settings }), all = seats(PLACES.grass, 900);
    expect(all.length).toBeGreaterThan(3);
    for (const { name, species, size, at: home, stats: { health, stamina, bite } } of all) {
      expect(Math.hypot(home.wx - PLACES.grass.wx, home.wz - PLACES.grass.wz)).toBeLessThanOrEqual(900);
      expect(insectParts(name)?.species).toBe(species);
      // The smallest wolf spider is a third as long as the mean one, and the smallest mimic has the least health.
      expect(size).toBeGreaterThan(0.33);
      expect(health).toBeGreaterThan(250);
      expect(stamina).toBeGreaterThan(50);
      expect(bite).toBeGreaterThan(10);
    }
    empty.add(all[0].name);
    expect(seats(PLACES.grass, 900).map((s) => s.name)).toEqual(all.slice(1).map((s) => s.name));
  });

  it('whoever lives in a web is asked for by that, however far off her home is, and is nowhere without one', () => {
    const settings = DEFAULT_SETTINGS, options = { seed: WORLD_SEED, ...land, wildlife: living(settings), sitters: { generationOf: () => 0, isIn: () => true }, settings: () => settings }, isWidow = ({ species }: HunterSeat): boolean => habitsFor(species)?.hunts === 'web';
    const byHomes = seatsBy(options), widows = byHomes(PLACES.forest, 3000).filter(isWidow), awake: string[] = [], seats = seatsBy({ ...options, webs: () => awake });
    expect(widows.length).toBeGreaterThan(2);
    expect(seats(PLACES.forest, 3000).filter(isWidow)).toEqual([]);
    const far = widows.reduce((a, b) => (Math.hypot(b.at.wx - PLACES.forest.wx, b.at.wz - PLACES.forest.wz) > Math.hypot(a.at.wx - PLACES.forest.wx, a.at.wz - PLACES.forest.wz) ? b : a));
    awake.push(far.name, 'i:black-widow:1.1.77', 'n:0');
    expect(seats(PLACES.forest, 300).filter(isWidow)).toEqual([far]);
    // Nothing else changes for anybody.
    const others = (all: readonly HunterSeat[]): readonly HunterSeat[] => all.filter((s) => !isWidow(s));
    expect(others(seats(PLACES.forest, 1200))).toEqual(others(byHomes(PLACES.forest, 1200)));
  });

  it('changes with the settings of the world, at once', () => {
    let settings: WorldSettings = DEFAULT_SETTINGS;
    const seats = seatsBy({ seed: WORLD_SEED, ...land, wildlife: new Wildlife({ seed: WORLD_SEED, habitatAt, settings: () => settings }), sitters: { generationOf: () => 0, isIn: () => true }, settings: () => settings });
    const many = (species: HunterKey): number => seats(PLACES.forest, 4000).filter((s) => s.species === species).length, spiders = many(SPIDER), beetles = many(BEETLE);
    expect(spiders).toBeGreaterThan(10);
    // Fewer of those that hunt leaves the beetle alone: it only defends itself.
    settings = { ...settings, wildPredators: 0 };
    expect([many(SPIDER), many(BEETLE)]).toEqual([0, beetles]);
    settings = { ...settings, wildPredators: 1 };
    expect([many(SPIDER), many(BEETLE)]).toEqual([spiders, beetles]);
    settings = { ...settings, wildMany: 0 };
    expect([many(SPIDER), many(BEETLE)]).toEqual([0, 0]);
  });
});
