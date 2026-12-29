/** How things come down (Joshua, 2026-12-29: "objects naturally roll and fall depending on shape, size, weight"): real pebbles, seeds, twigs and leaves off the real island, on made ground first and then on the real one. */
import { describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { rotateAbout } from '../../src/game/ants/turn';
import { Fall, liesOn, type Under } from '../../src/game/carry/fall';
import data from '../../src/game/data/fall.json';
import { GroundDetail } from '../../src/game/ground/GroundDetail';
import { loadOf, outward, type Load, type Place } from '../../src/game/ground/load';
import { GroundLook } from '../../src/game/ground/look';
import { MovedThings } from '../../src/game/ground/moved';
import { CombinedSurface, newHit, solidDistance, type Solid } from '../../src/game/ground/surface';
import { nameOf, spanOf } from '../../src/game/ground/thingName';
import { BITS, CRUMBS, GRAINS, LOOK, STICK, STICK_TAPER, STRIDE } from '../../src/game/ground/things';
import { pieceLoad } from '../../src/game/harvest/piece';
import { Nest } from '../../src/game/nest/Nest';
import { HOME, HOME_FACES, HOME_SEED } from '../../src/game/nest/site';
import { normalize, v3 } from '../../src/game/vec';
import { PLACES, testIsland } from './groundIsland';

const island = testIsland(), detail = new GroundDetail({ baseHeight: island.baseHeight, habitatAt: island.habitatAt, look: new GroundLook() }), nest = new Nest(HOME, 1, HOME_SEED, HOME_FACES);
detail.setNest(nest);
const store = detail.lying, surface = new CombinedSurface(detail, detail), hit = newHit();

/** All there is round a few places of the island. */
const all: Load[] = Object.values(PLACES).flatMap(({ wx, wz }) => [GRAINS, CRUMBS, BITS].flatMap((size) => {
  const out: Load[] = [], cx = Math.floor(wx / spanOf(size)), cz = Math.floor(wz / spanOf(size));
  for (let iz = cz - 1; iz <= cz + 1; iz += 1) for (let ix = cx - 1; ix <= cx + 1; ix += 1) {
    const sq = store.square(size, ix, iz);
    for (let i = 0; i < sq.count; i += 1) {
      const load = loadOf(sq, i, nameOf(size, ix, iz, i));
      if (load !== null) out.push(load);
    }
  }
  return out;
}));
const MEAT = [0.6, 3, 12].map((mg, i) => pieceLoad(`m:${i + 1}`, { of: 'earthworm', shape: 'flesh', mg } as never));
const KINDS = ['crumb', 'grain', 'stone', 'seed', 'wood', 'straw', 'leaf', 'shell', 'bark'] as const;
/** So many of one sort, light ones and heavy ones. */
function some(kind: (typeof KINDS)[number] | 'meat', many = 10, least = 0.05): Load[] {
  if (kind === 'meat') return MEAT;
  const those = all.filter((l) => l.look === LOOK[kind] && l.mg >= least && l.mg <= 60).sort((a, b) => a.mg - b.mg), step = Math.max(1, Math.floor(those.length / many));
  return those.filter((_, i) => i % step === 0).slice(0, many);
}

/** 0..1, the same each time. */
let s = 7;
const roll = (): number => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
/** Turned any way. */
function anyHow(at: { wx: number; height: number; wz: number }): Place {
  const up = v3(0, 1, 0), forward = v3(0, 0, 1);
  for (let i = 0; i < 3; i += 1) {
    const axis = normalize(v3(roll() - 0.5, roll() - 0.5, roll() - 0.5)), turn = roll() * 6;
    rotateAbout(up, axis, turn);
    rotateAbout(forward, axis, turn);
  }
  return { ...at, up, forward };
}

/** Made ground: how high it is, and what stands on it. */
const made = (heightAt: Under['heightAt'], solids: readonly Solid[] = []): Under => ({ heightAt, hollows: [], version: 1, solids: (_x0, _y0, _z0, _x1, _y1, _z1, out) => void out.push(...solids) });
const LEVEL = made(() => 0), slope = (rise: number): Under => made((x) => -x * rise);
const REAL: Under = {
  heightAt: (wx, wz) => detail.heightAt(world(wx, wz)), hollows: [nest], version: 1,
  solids: (x0, y0, z0, x1, y1, z1, out) => (detail as unknown as { solids: { standing(...a: unknown[]): void } }).solids.standing(x0, y0, z0, x1, y1, z1, out),
};

/** The least any part of it is out of what it could be in, cm: below 0 it is in something. On the real island as she herself would walk there. */
function clear(load: Load, at: Place, under: Under): number {
  const list: Solid[] = [], r = load.size + 0.2, q = v3(), n = v3(), p = load.points;
  if (under !== REAL) under.solids(at.wx - r, at.height - r, at.wz - r, at.wx + r, at.height + r, at.wz + r, list);
  let least = Infinity;
  /** A place on it, or, `round` it, all that is so near to that. */
  const asks = (px: number, py: number, pz: number, round = 0): void => {
    outward(at, v3(px, py, pz), q);
    const x = at.wx + q.x, y = at.height + q.y, z = at.wz + q.z;
    least = Math.min(least, (under === REAL ? surface.nearest(world(x, z), y, hit).distance : y - under.heightAt(x, z)) - round);
    for (const solid of list) least = Math.min(least, solidDistance(solid, x, y, z, n) - round);
  };
  if (load.form !== STICK) for (let i = 0; i < p.length; i += 3) asks(p[i], p[i + 1], p[i + 2]);
  // A twig is asked for all along its middle: how thick it is there it has to be away.
  else for (let o = 0, { pieces: d } = load; o < d.length; o += STRIDE) {
    const thick = Math.hypot(d[o], d[o + 1], d[o + 2]);
    for (let t = 0; t <= 1; t += 0.05) asks(d[o + 9] + d[o + 3] * t, d[o + 10] + d[o + 4] * t, d[o + 11] + d[o + 5] * t, thick * (1 + (STICK_TAPER - 1) * t));
  }
  return least;
}
/** How flat it lies, 0..1: a sheet on its face, a stick along the ground. */
const flat = ({ look }: Load, { up, forward }: Place): number => (look === LOOK.wood || look === LOOK.straw ? 1 - Math.abs(forward.y) : Math.abs(up.y));
const far = (a: Place, b: Place): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
/** Let go of from so high over the ground, with its lowest part. */
function over(load: Load, under: Under, x: number, z: number, high: number): Place {
  const at = anyHow({ wx: x, height: under.heightAt(x, z) + high + load.size * 1.2, wz: z });
  return at;
}
const mean = (list: readonly number[]): number => list.reduce((sum, v) => sum + v, 0) / list.length;
const STAYS = v3();

describe('on level ground', () => {
  for (const kind of [...KINDS, 'meat'] as const) {
    it(`a ${kind} comes to rest: on the ground, not in it, and lying down`, () => {
      s = 11;
      for (const load of some(kind)) for (const high of [0.2, 6]) {
        const f = new Fall(load, over(load, LEVEL, 0, 0, high), v3(roll() * 12 - 6, 0, roll() * 12 - 6), LEVEL, 1.2), at = f.finish(), what = `${load.name} ${load.mg.toFixed(1)} mg from ${high}`;
        expect(f.touched, what).toBeLessThanOrEqual(data.tires.ends + 0.01);
        const gap = clear(load, at, LEVEL);
        expect(gap, what).toBeGreaterThan(-0.06);
        expect(gap, what).toBeLessThan(0.06);
        if (['wood', 'straw', 'leaf', 'shell', 'bark'].includes(kind) && load.size > 0.25) expect(flat(load, at), what).toBeGreaterThan(0.7);
      }
    });
  }

  it('a pebble hops a little and a leaf doesn’t, and whatever is flat and light sails down slowly, to one side and the other', () => {
    s = 5;
    const falls = (load: Load): { readonly down: number; readonly hops: number; readonly aside: number } => {
      const f = new Fall(load, anyHow({ wx: 0, height: 30, wz: 0 }), STAYS, LEVEL, 1.2);
      let down = 0, hops = 0, aside = 0, low = Infinity;
      while (!f.isOver) {
        f.step(1 / 60);
        if (f.touched < 0) {
          down = f.time;
          aside = Math.max(aside, Math.hypot(f.place.wx, f.place.wz));
        } else {
          low = Math.min(low, f.place.height);
          hops = Math.max(hops, f.place.height - low);
        }
      }
      return { down, hops, aside };
    };
    const of = (kind: 'stone' | 'leaf', what: 'down' | 'hops' | 'aside'): number => mean(some(kind, 12, 5).map((load) => falls(load)[what]));
    // As anything falls: 30 cm in a quarter of a second.
    expect(of('stone', 'down')).toBeGreaterThan(0.2);
    expect(of('stone', 'down')).toBeLessThan(0.27);
    expect(of('leaf', 'down')).toBeGreaterThan(0.32);
    expect(of('leaf', 'aside')).toBeGreaterThan(0.6);
    expect(of('stone', 'aside')).toBeLessThan(0.05);
    expect(of('stone', 'hops')).toBeGreaterThan(0.4);
    expect(of('leaf', 'hops')).toBeLessThan(0.4);
  });

  it('in thin air everything falls alike', () => {
    const [stone] = some('stone', 1, 20), [leaf] = some('leaf', 1, 8), down = (load: Load): number => {
      const f = new Fall(load, { wx: 0, height: 30, wz: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1) }, STAYS, LEVEL, 0);
      while (f.touched < 0) f.step(1 / 240);
      return f.time;
    };
    expect(Math.abs(down(stone) - down(leaf))).toBeLessThan(0.03);
  });
});

describe('down a slope', () => {
  it('pebbles and seeds roll, a twig across it rolls as well, and what is flat or soft hardly does; and all of it comes to lie', () => {
    s = 3;
    const hill = slope(0.45), goes = (kind: Parameters<typeof some>[0], how: (at: Place) => void = () => undefined): number => mean(some(kind, 12, 2).map((load) => {
      const at = over(load, hill, 0, 0, 0.3);
      how(at);
      const f = new Fall(load, at, STAYS, hill, 1.2), p = f.finish();
      expect(clear(load, p, hill), load.name).toBeGreaterThan(-0.06);
      expect(clear(load, p, hill), load.name).toBeLessThan(0.08);
      expect(f.touched).toBeLessThanOrEqual(data.tires.ends + 0.01);
      return p.wx;
    }));
    const across = (at: Place): void => void Object.assign(at, { up: v3(0, 1, 0), forward: v3(0, 0, 1) }), rolls = { stone: goes('stone'), seed: goes('seed'), wood: goes('wood', across), leaf: goes('leaf'), meat: goes('meat') };
    // A flat pebble lies where it falls, and a round one goes far.
    expect(rolls.stone).toBeGreaterThan(5);
    expect(rolls.seed).toBeGreaterThan(5);
    expect(rolls.wood).toBeGreaterThan(5);
    expect(rolls.leaf).toBeLessThan(2.5);
    expect(rolls.meat).toBeLessThan(2.5);
    // Where it is nearly level nothing rolls away.
    const lawn = slope(0.06);
    for (const load of some('stone', 6, 2)) expect(far(new Fall(load, over(load, lawn, 0, 0, 0.3), STAYS, lawn, 1.2).finish(), { ...load.home, wx: 0, wz: 0 })).toBeLessThan(6);
  });

  it('nothing goes on for ever, however steep it is', () => {
    s = 2;
    const cliff = slope(1.6);
    for (const kind of KINDS) for (const load of some(kind, 3)) {
      const f = new Fall(load, over(load, cliff, 0, 0, 0.3), STAYS, cliff, 1.2);
      f.finish();
      expect(f.time, load.name).toBeLessThan(data.tires.ends + 1);
    }
  });
});

describe('on what stands there', () => {
  const stone: Solid = { shape: 'ellipsoid', kind: 'rock', x: 0, y: 0.6, z: 0, rx: 2.2, ry: 1.4, rz: 1.9, up: v3(0, 1, 0), side: v3(1, 0, 0) };
  const leaf: Solid = { shape: 'slab', kind: 'leaf', x: 0, y: 5, z: 0, hx: 3.4, hy: 0.02, hz: 2.6, up: normalize(v3(0.12, 1, 0.05)), side: normalize(v3(1, -0.12, 0)), round: 0.01 };
  const stem: Solid = { shape: 'capsule', kind: 'plant', ax: -6, ay: 4, az: 0, bx: 6, by: 4.6, bz: 0, ra: 0.12, rb: 0.1 };

  it('on a stone it stays or rolls off, and is never in it', () => {
    s = 21;
    const under = made(() => 0, [stone]);
    for (const kind of KINDS) for (const load of some(kind, 6)) {
      const f = new Fall(load, over(load, made(() => 2), roll() - 0.5, roll() - 0.5, 1), STAYS, under, 1.2), at = f.finish();
      expect(clear(load, at, under), load.name).toBeGreaterThan(-0.06);
      expect(clear(load, at, under), load.name).toBeLessThan(0.1);
    }
  });

  it('on a leaf it lies, or slides off it and down to the ground; past a stem it goes down to the ground too', () => {
    s = 33;
    for (const [solid, top] of [[leaf, 5.1], [stem, 4.7]] as const) {
      const under = made(() => 0, [solid]);
      let up = 0, down = 0;
      for (const kind of KINDS) for (const load of some(kind, 6)) {
        const at = new Fall(load, over(load, made(() => top), roll() - 0.5, roll() * 0.4 - 0.2, 0.4), STAYS, under, 1.2).finish(), gap = clear(load, at, under);
        expect(gap, load.name).toBeGreaterThan(-0.06);
        expect(gap, load.name).toBeLessThan(0.12);
        if (at.height > 2) up += 1;
        else down += 1;
      }
      expect(up + down).toBeGreaterThan(40);
      if (solid === leaf) expect(up).toBeGreaterThan(20);
      else expect(down).toBeGreaterThan(up);
    }
  });
});

describe('on the real island', () => {
  it('down the side of the anthill, and all round it: never in anything, never in the air', () => {
    s = 9;
    let went = 0, many = 0;
    for (const kind of KINDS) for (const load of some(kind, 8)) for (const [out, what] of [[13, 'side'], [60, 'open']] as const) {
      const turn = roll() * Math.PI * 2, x = HOME.wx + Math.cos(turn) * out, z = HOME.wz + Math.sin(turn) * out, from = over(load, REAL, x, z, 0.4), f = new Fall(load, from, v3(Math.cos(turn) * 3, 0, Math.sin(turn) * 3), REAL, 1.2), at = f.finish(), gap = clear(load, at, REAL);
      expect(gap, `${what} ${load.name}`).toBeGreaterThan(-0.08);
      expect(gap, `${what} ${load.name}`).toBeLessThan(0.15);
      if (what === 'side' && (kind === 'stone' || kind === 'seed')) {
        went += far(from, at);
        many += 1;
      }
    }
    expect(went / many).toBeGreaterThan(1.5);
  });

  it('in a room of the nest it lies on the floor, let go of in the middle, at a wall or off the ceiling', () => {
    s = 17;
    for (const { name, at: { x, y, z }, wide } of nest.plan.rooms) for (const kind of ['stone', 'seed', 'wood', 'leaf'] as const) for (const load of some(kind, 3, 1).filter((l) => l.size < 1.6)) for (const out of [0, 0.75]) {
      const turn = roll() * Math.PI * 2, wx = HOME.wx + x + Math.cos(turn) * wide * out, wz = HOME.wz + z + Math.sin(turn) * wide * out, floor = nest.floorUnder(wx, nest.base + y, wz, detail.heightAt(world(wx, wz)));
      if (floor === null) continue;
      // As high as there is room for it.
      let high = floor + load.size + 0.1;
      while (nest.outside(wx, high + load.size + 0.2, wz) < -0.1 && high < floor + 12) high += 0.2;
      if (nest.outside(wx, high, wz) > -load.size) continue;
      const f = new Fall(load, anyHow({ wx, height: high, wz }), STAYS, REAL, 1.2), at = f.finish();
      expect(clear(load, at, REAL), `${name} ${load.name}`).toBeGreaterThan(-0.09);
      expect(at.height, `${name} ${load.name}`).toBeLessThan(floor + 1.5 + load.size);
      expect(at.height, `${name} ${load.name}`).toBeGreaterThan(floor - 3);
    }
  });
});

describe('the same for everybody', () => {
  it('at any picture rate, with hitches in it, or all at once: the same numbers to the last', () => {
    s = 4;
    for (const kind of KINDS) for (const load of some(kind, 3)) {
      const from = over(load, REAL, HOME.wx - 14, HOME.wz + 5, 1), copy = (): Place => ({ ...from, up: { ...from.up }, forward: { ...from.forward } }), fell = (dt: (i: number) => number): Place => {
        const f = new Fall(load, copy(), v3(-3, 0, 1), REAL, 1.2);
        for (let i = 0; !f.isOver && i < 5000; i += 1) f.step(dt(i));
        return f.place;
      };
      const once = new Fall(load, copy(), v3(-3, 0, 1), REAL, 1.2).finish();
      for (const dt of [(): number => 1 / 60, (): number => 1 / 27, (i: number): number => (i % 40 === 9 ? 0.4 : 1 / 60)]) expect(fell(dt), load.name).toEqual(once);
    }
  });

  it('what is said to have come to rest somewhere lies just there, and comes down when what it lay on is gone', () => {
    const phone = (): MovedThings => new MovedThings(store, REAL.solids, REAL.heightAt, () => undefined, () => nest as never, () => REAL.hollows as never), a = phone(), b = phone();
    s = 8;
    let n = 0;
    for (const kind of KINDS) for (const load of some(kind, 4)) {
      const wx = HOME.wx + roll() * 90 - 45, wz = HOME.wz + 50 + roll() * 20, at = a.fall(load, over(load, REAL, wx, wz, 0.3), STAYS, world(wx, wz))!.finish(), told: Place = { ...at, up: { ...at.up }, forward: { ...at.forward } }, lies = b.drop(load, (n += 1), told, world(wx, wz), 'rest')!;
      expect([lies.wx, lies.height, lies.wz], load.name).toEqual([told.wx, told.height, told.wz]);
    }
    const [load] = some('stone', 1, 5), top = made(() => 0, [{ shape: 'slab', kind: 'rock', x: 0, y: 1, z: 0, hx: 2, hy: 1, hz: 2, up: v3(0, 1, 0), side: v3(1, 0, 0), round: 0 }]), rest = new Fall(load, { wx: 0, height: 3, wz: 0, up: v3(0, 1, 0), forward: v3(0, 0, 1) }, STAYS, top, 1.2).finish(), kept: Place = { ...rest, up: { ...rest.up }, forward: { ...rest.forward } };
    expect(liesOn(load, kept, top)).toBe(kept);
    expect(liesOn(load, kept, LEVEL).height).toBeLessThan(kept.height - 1.9);
  });

  it('let go of in the ground it comes out of it, and nothing it is given makes it hang', () => {
    for (const kind of KINDS) for (const load of some(kind, 2)) {
      const f = new Fall(load, anyHow({ wx: 0, height: -0.4, wz: 0 }), STAYS, LEVEL, 1.2);
      expect(clear(load, f.finish(), LEVEL), load.name).toBeGreaterThan(-0.06);
      const lost = new Fall(load, anyHow({ wx: 0, height: 3, wz: 0 }), v3(NaN, 0, 0), LEVEL, 1.2);
      lost.finish();
      expect([lost.isOver, Number.isFinite(lost.place.wx + lost.place.height + lost.place.up.y)]).toEqual([true, true]);
      expect(lost.time).toBeLessThan(0.1);
    }
  });
});
