/** Lifting things off the ground, holding them and laying them down again, with the real ground's own things. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import { ANT_KIND_IDS, bodyLength } from '../../src/game/ants/kinds';
import { rotateAbout } from '../../src/game/ants/turn';
import { holdOf, thinWay, type Hold } from '../../src/game/carry/hold';
import { findReach } from '../../src/game/carry/reach';
import { handsFor, handsWords, lackWords, mostFor, speedWith } from '../../src/game/carry/weight';
import { inward, layOut, loadOf, nearestOn, newPlace, outward, type Load, type Place } from '../../src/game/ground/load';
import { MovedThings } from '../../src/game/ground/moved';
import { fallen, fallSpeed, fallTime, settle } from '../../src/game/ground/settle';
import { GroundShape } from '../../src/game/ground/shape';
import { SolidIndex } from '../../src/game/ground/SolidIndex';
import { solidDistance, type Solid } from '../../src/game/ground/surface';
import { addressOf, nameOf, spanOf } from '../../src/game/ground/thingName';
import { ThingStore } from '../../src/game/ground/thingStore';
import { AT_EXTRA, AT_FOOT, BALL, BITS, CLASSES, CRUMBS, GONE, GRAINS, SCRAP, SHOOTS, STICK, STRIDE, ThingMaker } from '../../src/game/ground/things';
import { CARRY, DEFAULT_SETTINGS } from '../../src/game/settings';
import { dot, set, v3, type Vec3 } from '../../src/game/vec';
import { PLACES, testIsland, type TestIsland } from './groundIsland';

// These go through thousands of real things. On GitHub's computers one took 5.3 s, and the limit was 5.
vi.setConfig({ testTimeout: 30_000 });

let island: TestIsland;
beforeAll(() => { island = testIsland(); }, 60_000);

interface Phone {
  readonly store: ThingStore;
  readonly moved: MovedThings;
  readonly heightAt: (wx: number, wz: number) => number;
}

/** What one phone knows of the ground, made from nothing. */
function phone(): Phone {
  const shape = new GroundShape(island.habitatAt);
  const heightAt = (wx: number, wz: number): number => island.baseHeight(world(wx, wz)) + shape.rise(wx, wz);
  const store = new ThingStore(new ThingMaker(shape, heightAt)), solids = new SolidIndex(store, null);
  return { store, heightAt, moved: new MovedThings(store, (...box) => solids.standing(...box), heightAt, () => solids.clear()) };
}

/** Every thing that can be lifted in a few squares round a place. */
function loadsNear(store: ThingStore, at: WorldPoint, sizes = [GRAINS, CRUMBS, BITS], round = 1): Load[] {
  const out: Load[] = [];
  for (const size of sizes) {
    const cx = Math.floor(at.wx / spanOf(size)), cz = Math.floor(at.wz / spanOf(size));
    for (let iz = cz - round; iz <= cz + round; iz += 1) {
      for (let ix = cx - round; ix <= cx + round; ix += 1) {
        const sq = store.square(size, ix, iz);
        for (let i = 0; i < sq.count; i += 1) {
          const load = loadOf(sq, i, nameOf(size, ix, iz, i));
          if (load !== null) out.push(load);
        }
      }
    }
  }
  return out;
}

const HERS = { up: v3(0, 1, 0), forward: v3(0, 0, 1) };
/** From the frame that turns with her head to her body's: a direction, or a point from her mouth. */
function hers(h: Hold, v: Vec3, point: boolean): Vec3 {
  const q = point ? v3(v.x + h.at.x, v.y + h.at.y, v.z + h.at.z) : v3(v.x, v.y, v.z);
  return rotateAbout(rotateAbout(q, v3(0, 0, 1), h.roll), v3(0, 1, 0), h.yaw);
}
const lifted = (load: Load, up: number, dx = 0, dz = 0): Place => ({ ...load.home, wx: load.home.wx + dx, wz: load.home.wz + dz, height: load.home.height + up });

describe('the name of a thing', () => {
  it('says which one it is, and nothing else passes for one', () => {
    expect(addressOf(nameOf(2, -371, 45, 17))).toEqual({ size: 2, ix: -371, iz: 45, i: 17 });
    for (const bad of ['', '3.0.0.0', '1.0.0', '1.0.0.300', '1.9999999.0.0', '1.-0.0.0', '01.0.0.0', '1.0.0.0 ', 7, null, {}, '1.1e3.0.0']) expect(addressOf(bad), String(bad)).toBeNull();
  });
});

describe('a thing on its own', () => {
  it('laid back where it was is the very thing it was', () => {
    const { store, heightAt } = phone();
    let seen = 0;
    for (const p of Object.values(PLACES)) {
      for (const load of loadsNear(store, p)) {
        const a = addressOf(load.name)!, sq = store.square(a.size, a.ix, a.iz), out = layOut(load, load.home, heightAt);
        for (let k = 0; k < load.count; k += 1) {
          const was = sq.data.subarray((a.i + k) * STRIDE, (a.i + k + 1) * STRIDE), now = out.data.subarray(k * STRIDE, (k + 1) * STRIDE);
          for (let e = 0; e < 9; e += 1) expect(now[e]).toBeCloseTo(was[e], 4);
          expect(out.x + now[9]).toBeCloseTo(sq.x + was[9], 1);
          expect(out.level + now[10]).toBeCloseTo(sq.level + was[10], 1);
          expect(now[AT_FOOT]).toBeCloseTo(was[AT_FOOT], 1);
          if (load.form !== BALL) expect(now[AT_EXTRA]).toBeCloseTo(was[AT_EXTRA], 5);
        }
        seen += 1;
      }
    }
    expect(seen).toBeGreaterThan(500);
  });

  it('is one thing however many bends a twig has, and moss is none', () => {
    const { store } = phone();
    const twigs = Object.values(PLACES).flatMap((p) => loadsNear(store, p, [BITS])).filter((l) => l.form === STICK);
    expect(new Set(twigs.map((l) => l.count))).toEqual(new Set([2, 3]));
    for (const l of twigs) {
      const a = addressOf(l.name)!;
      // Asked for by a bend in its middle there is no such thing.
      expect(loadOf(store.square(a.size, a.ix, a.iz), a.i + 1, 'x')).toBeNull();
    }
    for (const l of Object.values(PLACES).flatMap((p) => loadsNear(store, p))) expect(l.look).not.toBe(4);
  });

  it('weighs what such a thing weighs', () => {
    const { store } = phone(), all = Object.values(PLACES).flatMap((p) => loadsNear(store, p));
    const of = (look: number): number[] => all.filter((l) => l.look === look).map((l) => l.mg);
    // A grain of sand a tenth of a milligram to ten or so, a pebble up to some grams.
    for (const mg of all.filter((l) => l.name.startsWith('0.')).map((l) => l.mg)) expect(mg).toBeLessThan(20);
    for (const mg of of(2)) expect(mg).toBeLessThan(20_000);
    expect(Math.max(...of(2))).toBeGreaterThan(500);
    // A leaf of a square centimetre about five milligrams.
    for (const l of all.filter((o) => o.look === 7)) expect(l.mg / (2 * l.size) ** 2).toBeGreaterThan(0.5);
  });
});

describe('what she can carry', () => {
  it('goes by her kind, and slows her to half at the most, and a Worker only half as much', () => {
    const s = DEFAULT_SETTINGS;
    expect(mostFor('soldier', s)).toBeGreaterThan(mostFor('worker', s));
    expect(mostFor('worker', s)).toBeGreaterThan(mostFor('flyer', s));
    for (const kind of ANT_KIND_IDS) {
      expect(speedWith(0, kind, s)).toBe(1);
      const slows = (1 - CARRY.slowest) * (kind === 'worker' ? 0.5 : 1);
      expect(speedWith(mostFor(kind, s), kind, s)).toBeCloseTo(1 - slows);
      expect(speedWith(mostFor(kind, s) / 2, kind, s)).toBeCloseTo(1 - slows / 2);
    }
    // What both can lift the Worker brings home sooner, though a Soldier lifts more.
    for (const mg of [10, 25, 40]) expect(s.sprintSpeed * speedWith(mg, 'worker', s)).toBeGreaterThan(s.soldierSpeed * speedWith(mg, 'soldier', s) * 1.2);
    // Twice as long, four times as strong.
    expect(mostFor('worker', { ...s, antSize: 2 })).toBeCloseTo(4 * mostFor('worker', s));
  });
});

describe('how it hangs from her jaws', () => {
  it('is by the spot she took it at, clear of the ground, and never through her', () => {
    const { store } = phone(), wrong: string[] = [];
    // Tens of thousands of questions: one `expect` for all of them, or a slow computer runs out of time.
    const must = (ok: boolean, what: string, load: Load): void => { if (!ok) wrong.push(`${what}: ${load.name}`); };
    for (const kind of ANT_KIND_IDS) {
      const length = bodyLength(kind, DEFAULT_SETTINGS), mouth = { worker: 0.097, soldier: 0.142, flyer: 0.108 }[kind], most = mostFor(kind, DEFAULT_SETTINGS);
      let n = 0;
      for (const p of Object.values(PLACES)) {
        for (const load of loadsNear(store, p)) {
          if (load.mg > most) continue;
          n += 1;
          // From ahead, and from well to either side.
          for (const from of [v3(0, 0.05, -length), v3(length, 0.05, -length * 0.6), v3(-length, 0.05, -length * 0.6)]) {
            const grip = v3();
            nearestOn(load, inward(load.home, from, v3()), grip);
            const h = holdOf(load, grip, load.home, HERS, mouth, length), at = outward(h, grip, v3());
            must(Math.abs(Math.hypot(h.up.x, h.up.y, h.up.z) - 1) < 5e-6 && Math.abs(dot(h.up, h.forward)) < 5e-6, `${kind}, square`, load);
            // That spot is between her jaws. A leaf may have been shifted along its rim, but it is had by its rim.
            if (load.form < SCRAP) must(Math.hypot(at.x + h.at.x, at.y + h.at.y, at.z + h.at.z) < 0.03 * length, `${kind}, where she took it`, load);
            else {
              const m = inward(h, v3(-h.at.x, -h.at.y, -h.at.z), v3()), rim = v3();
              nearestOn(load, m, rim);
              must(Math.hypot(rim.x - m.x, rim.y - m.y, rim.z - m.z) < 0.03 * length, `${kind}, by its rim`, load);
            }
            let low = Infinity, back = Infinity;
            for (let i = 0; i < load.points.length; i += 3) {
              // Her mouth's frame turns with her head. This is in her body's.
              const q = hers(h, outward(h, set(v3(), load.points[i], load.points[i + 1], load.points[i + 2]), v3()), true);
              low = Math.min(low, q.y);
              // Low enough to be in the way of her body, not over her head.
              if (Math.abs(q.x) < 0.12 * length && q.y < 0.1 * length) back = Math.min(back, q.z);
            }
            // A twig is tipped up only as far as its other end leaves room for, and one end of a crooked one may brush the ground.
            if (load.form !== STICK) must(low > -mouth - (load.form === BALL ? 0 : 0.05 * length), `${kind}, clear of the ground`, load);
            // A very crooked twig may touch her side: 4 holds in 2251 come this near.
            must(back > (load.form >= SCRAP ? -0.12 : -0.6) * length, `${kind}, not through her`, load);
          }
        }
      }
      expect(n).toBeGreaterThan(100);
    }
    expect(wrong).toEqual([]);
  });

  it('is never straight across: her jaws close from side to side, so she turns her head and has it at 45 degrees at the most', () => {
    const { store } = phone(), all = Object.values(PLACES).flatMap((p) => loadsNear(store, p)), degrees = Math.PI / 180;
    const sticks = all.filter((l) => l.form === STICK).slice(0, 60), flat = all.filter((l) => l.form === BALL && l.size > 0.08 && Math.abs(outward(l.home, thinWay(l) ?? v3(), v3()).y) > 0.7).slice(0, 120);
    expect(sticks.length).toBe(60);
    expect(flat.length).toBe(120);
    let turned = 0;
    for (const load of [...sticks, ...flat]) {
      for (let way = 0; way < 360; way += 15) {
        const her = { up: v3(0, 1, 0), forward: v3(Math.sin(way * degrees), 0, Math.cos(way * degrees)) }, grip = v3(), length = 0.6;
        nearestOn(load, inward(load.home, v3(-her.forward.x * length, 0.05, -her.forward.z * length), v3()), grip);
        const h = holdOf(load, grip, load.home, her, 0.142, length);
        expect(Math.abs(h.roll)).toBeLessThanOrEqual(45 * degrees + 1e-9);
        if (load.form === STICK) {
          // Square across her jaws, and not more than 45 degrees off straight ahead of her.
          expect(Math.abs(h.forward.x), load.name).toBeLessThan(0.02);
          const along = hers(h, h.forward, false), off = Math.atan2(Math.abs(along.x), Math.abs(along.z));
          expect(off, load.name).toBeLessThan(45.5 * degrees);
          if (off > 40 * degrees && Math.abs(h.roll) > 40 * degrees) turned += 1;
        } else {
          // Its thin way is between her jaws, give or take what it is tipped.
          const thin = outward(h, thinWay(load)!, v3());
          expect(Math.abs(thin.x), load.name).toBeGreaterThan(0.55);
        }
      }
    }
    expect(turned).toBeGreaterThan(300);
  });

  it('has a leaf on edge over her head, as leafcutters do', () => {
    const { store } = phone(), leaf = Object.values(PLACES).flatMap((p) => loadsNear(store, p)).find((l) => l.form >= SCRAP && l.form < SHOOTS)!;
    const grip = v3();
    nearestOn(leaf, v3(0, 0, -5), grip);
    const h = holdOf(leaf, grip, leaf.home, HERS, 0.1, 0.45);
    expect(Math.abs(h.up.x)).toBeCloseTo(1, 3);
    expect(h.at.y).toBeGreaterThan(0.6 * Math.hypot(grip.x, grip.z));
  });
});

describe('letting go', () => {
  const touching = (load: Load, rest: Place, heightAt: (wx: number, wz: number) => number): number => {
    let gap = Infinity;
    for (let i = 0; i < load.points.length; i += 3) {
      const q = outward(rest, v3(load.points[i], load.points[i + 1], load.points[i + 2]), v3());
      gap = Math.min(gap, rest.height + q.y - heightAt(rest.wx + q.x, rest.wz + q.z));
    }
    return gap;
  };

  it('puts it on the ground: nothing hovers and nothing is buried', () => {
    const { store, heightAt } = phone();
    let n = 0;
    for (const p of Object.values(PLACES)) {
      for (const load of loadsNear(store, p)) {
        if (n++ % 5 !== 0) continue;
        const rest = settle(load, lifted(load, 3, 1.5, -0.7), heightAt, []), gap = touching(load, rest, heightAt);
        expect(gap, load.name).toBeLessThan(0.001);
        expect(gap, load.name).toBeGreaterThan(-0.021);
        // On its flat: up is out of the ground, or into it.
        expect(Math.abs(rest.up.y), load.name).toBeGreaterThan(0.6);
      }
    }
  });

  it('lies on what is under it, and slides off a trunk down to the ground', () => {
    const { store } = phone(), load = loadsNear(store, PLACES.start, [CRUMBS]).find((l) => l.form === BALL && l.mg > 5)!, flat = (): number => 0;
    const stone: Solid = { shape: 'ellipsoid', kind: 'rock', x: 0, y: 0, z: 0, rx: 2, ry: 1, rz: 2, up: v3(0, 1, 0), side: v3(1, 0, 0) };
    const at = (wx: number, height: number): Place => ({ ...newPlace(), wx, height });
    const rest = settle(load, at(0.1, 4), flat, [stone]);
    expect(rest.height).toBeGreaterThan(1);
    expect(solidDistance(stone, rest.wx, rest.height, rest.wz, v3())).toBeLessThan(load.size);
    const trunk: Solid = { shape: 'capsule', kind: 'wood', ax: 0, ay: -2, az: 0, bx: 0, by: 120, bz: 0, ra: 10, rb: 5 };
    for (const h of [1, 5, 20, 47, 100]) {
      const foot = settle(load, at(10 - (5 * (h + 2)) / 122 + 0.3, h), flat, [trunk]);
      expect(foot.height, `from ${h}`).toBeLessThan(load.size + 0.05);
      expect(foot.wx).toBeGreaterThan(9.5);
    }
  });

  it('takes as long to fall as it is light', () => {
    const { store } = phone(), all = Object.values(PLACES).flatMap((p) => loadsNear(store, p)).filter((l) => l.mg < 60 && l.mg > 2);
    const mean = (f: (l: Load) => boolean): number => { const v = all.filter(f).map((l) => fallSpeed(l, 1.2)); return v.reduce((a, b) => a + b) / v.length; };
    const leaf = mean((l) => l.look === 7), pebble = mean((l) => l.look === 2);
    expect(leaf).toBeGreaterThan(40);
    expect(leaf).toBeLessThan(200);
    expect(pebble).toBeGreaterThan(leaf * 3);
    for (const drop of [0.5, 5, 50, 5000]) for (const v of [leaf, pebble]) expect(fallen(fallTime(drop, v), v)).toBeCloseTo(drop, 1);
    // From half a metre: a pebble in a third of a second.
    expect(fallTime(50, pebble)).toBeCloseTo(0.33, 1);
  });
});

describe('things out of their places', () => {
  it('are gone from where they were, whether that is made before or after, and back when they go home', () => {
    const { store, moved } = phone(), load = loadsNear(store, PLACES.forest, [BITS]).find((l) => l.form === STICK)!, a = addressOf(load.name)!;
    const whole = Uint8Array.from(store.square(a.size, a.ix, a.iz).form), sq = store.square(a.size, a.ix, a.iz);
    moved.lift(load.name);
    for (let k = 0; k < load.count; k += 1) expect(sq.form[a.i + k]).toBe(GONE);
    expect(sq.form[a.i + load.count]).not.toBe(GONE);
    const solids: Solid[] = [], h = load.home;
    store.clear();
    expect(store.square(a.size, a.ix, a.iz).form[a.i]).toBe(GONE);
    // It is still known by its name, wherever it is.
    expect(store.load(load.name)!.mg).toBeCloseTo(load.mg, 6);
    moved.goHome(load.name);
    expect(store.square(a.size, a.ix, a.iz).form).toEqual(whole);
    store.gather(h.wx - 0.2, h.height - 1, h.wz - 0.2, h.wx + 0.2, h.height + 1, h.wz + 0.2, solids);
    expect(solids.length).toBeGreaterThan(0);
  });

  it('can be climbed where they are laid, and not where they were', () => {
    const { store, moved } = phone(), at = PLACES.rocky, load = loadsNear(store, at, [BITS]).find((l) => l.form === BALL && l.size > 0.4)!;
    const has = (x: number, y: number, z: number): boolean => { const out: Solid[] = []; store.gather(x, y, z, x, y, z, out); return out.some((s) => solidDistance(s, x, y, z, v3()) < 0); };
    const { wx, height, wz } = load.home;
    expect(has(wx, height, wz)).toBe(true);
    const rest = moved.drop(load, 1, lifted(load, 2, 30, 4), at)!;
    expect(has(wx, height, wz)).toBe(false);
    expect(has(rest.wx, rest.height, rest.wz)).toBe(true);
  });

  it('lie the same on every phone, in whatever order it hears of them and whenever it comes by', () => {
    const at = PLACES.grass, first = phone(), pebbles = loadsNear(first.store, at, [CRUMBS, BITS], 2).filter((l) => l.form === BALL && l.size > 0.1 && l.size < 0.5).slice(0, 7);
    expect(pebbles.length).toBe(7);
    // A heap: each let go of over the same spot.
    const over = (i: number): Place => ({ ...newPlace(), wx: at.wx + 0.05 * i, wz: at.wz - 0.04 * i, height: first.heightAt(at.wx, at.wz) + 4 });
    const heap = (p: Phone, order: readonly number[], near: WorldPoint): Place[] => {
      for (const i of order) p.moved.drop(p.store.load(pebbles[i].name)!, i + 1, over(i), near);
      for (let k = 0; k < 10; k += 1) p.moved.look(at);
      return pebbles.map((l) => p.store.lying.get(l.name)!.at);
    };
    const one = heap(first, [0, 1, 2, 3, 4, 5, 6], at), away = world(at.wx + 5000, at.wz);
    // Heaped up, not all in one place.
    expect(Math.max(...one.map((r) => r.height)) - Math.min(...one.map((r) => r.height))).toBeGreaterThan(0.3);
    const two = heap(phone(), [0, 1, 2, 3, 4, 5, 6], away);
    const close = (a: Place, b: Place): void => { for (const k of ['wx', 'height', 'wz'] as const) expect(a[k]).toBeCloseTo(b[k], 4); };
    one.forEach((r, i) => close(r, two[i]));

    // The lowest is taken out from under: the rest comes down, and is as if it had never been there.
    first.moved.lift(pebbles[0].name);
    const without = phone();
    without.moved.lift(pebbles[0].name);
    for (let i = 1; i < 7; i += 1) without.moved.drop(without.store.load(pebbles[i].name)!, i + 1, over(i), at);
    for (let i = 1; i < 7; i += 1) close(first.store.lying.get(pebbles[i].name)!.at, without.store.lying.get(pebbles[i].name)!.at);
  });

  it('are forgotten far away and known again on the way back', () => {
    const { store, moved } = phone(), at = PLACES.start, load = loadsNear(store, at, [CRUMBS])[0];
    const rest = { ...moved.drop(load, 1, lifted(load, 1, 3), at)! };
    moved.look(world(at.wx + 900, at.wz));
    expect(store.lying.size).toBe(0);
    moved.look(at);
    expect(store.lying.get(load.name)!.at.height).toBeCloseTo(rest.height, 6);
  });
});

describe('what is in reach', () => {
  /** She stands on the ground so that her mouth comes to a thing from one side. */
  function stand(p: Phone, load: Load, kind: 'worker' | 'soldier' | 'flyer', bearing: number, gap: number): { found: ReturnType<typeof findReach>; length: number } {
    const length = bodyLength(kind, DEFAULT_SETTINGS), ahead = v3(Math.sin(bearing), 0, Math.cos(bearing)), { home } = load;
    const grip = v3();
    nearestOn(load, inward(home, set(v3(), -ahead.x * 5, 0, -ahead.z * 5), v3()), grip);
    const at = outward(home, grip, v3()), mouth = v3(home.wx + at.x - ahead.x * gap, home.height + at.y + 0.02, home.wz + at.z - ahead.z * gap);
    const body = newBody(kind, world(mouth.x - ahead.x * length * 0.46, mouth.z - ahead.z * length * 0.46), 0);
    body.height = p.heightAt(body.at.wx, body.at.wz);
    Object.assign(body.forward, ahead);
    return { found: findReach(p.store, body, mouth, length, mostFor(kind, DEFAULT_SETTINGS)), length };
  }

  it('is the twig, straw or pebble she walked up to rather than a grain beside it', () => {
    const p = phone();
    let hits = 0, tried = 0;
    for (const place of Object.values(PLACES)) {
      for (const load of loadsNear(p.store, place, [CRUMBS])) {
        if (load.mg > 12 || load.size < 0.15) continue;
        const { found } = stand(p, load, 'flyer', load.form === STICK ? Math.atan2(load.home.forward.x, load.home.forward.z) + Math.PI / 2 : 0.4, 0.05);
        tried += 1;
        if (found?.load.name === load.name) hits += 1;
        expect(found === null || found.heavy || found.load.mg <= mostFor('flyer', DEFAULT_SETTINGS)).toBe(true);
      }
    }
    expect(tried).toBeGreaterThan(60);
    // Now and then something else is as near and as big.
    expect(hits / tried).toBeGreaterThan(0.8);
  });

  it('says so when all there is is too heavy, and finds nothing behind her or far off', () => {
    const p = phone(), rock = loadsNear(p.store, PLACES.rocky, [BITS], 3).filter((l) => l.form === BALL).sort((a, b) => b.mg - a.mg)[0];
    // Everything lighter is carried off first.
    for (const l of loadsNear(p.store, world(rock.home.wx, rock.home.wz), [GRAINS, CRUMBS, BITS], 1)) if (l.name !== rock.name) p.moved.lift(l.name);
    const { found } = stand(p, rock, 'worker', 0.4, 0.05);
    expect(found?.load.name).toBe(rock.name);
    expect(found?.heavy).toBe(true);
    expect(stand(p, rock, 'worker', 0.4, 1).found).toBeNull();
    const body = newBody('worker', world(rock.home.wx, rock.home.wz), rock.home.height), l = bodyLength('worker', DEFAULT_SETTINGS);
    // Standing on it, she can't lift it.
    body.height += 0.9 * Math.abs(rock.size);
    expect(findReach(p.store, body, v3(body.at.wx, body.height + 0.1, body.at.wz + l / 2), l, 1e9)?.load.name).not.toBe(rock.name);
  });

  it('costs next to nothing to look for', () => {
    const p = phone(), at = PLACES.start, body = newBody('flyer', at, p.heightAt(at.wx, at.wz)), mouth = v3(at.wx, body.height + 0.1, at.wz + 0.35);
    findReach(p.store, body, mouth, 0.8, 12);
    const began = performance.now();
    for (let i = 0; i < 200; i += 1) findReach(p.store, body, mouth, 0.8, 12);
    expect((performance.now() - began) / 200).toBeLessThan(1.5);
  });
});

it('squares are as before for everybody who carries nothing', () => {
  const { store } = phone(), other = phone().store, span = spanOf(BITS);
  const ix = Math.floor(PLACES.forest.wx / span), iz = Math.floor(PLACES.forest.wz / span);
  expect(store.square(BITS, ix, iz)).toEqual(other.square(BITS, ix, iz));
  expect(CLASSES[BITS].places).toBe(8);
});

describe('how many it takes', () => {
  it('goes by what those can lift who have hold of it, then by those who are near, and else by her own strength', () => {
    // A young Soldier alone, and nobody about: as many like her as it takes.
    expect(handsFor(70, [18], [], 18)).toEqual({ has: 1, needs: 4 });
    // Two grown workers near her are enough.
    expect(handsFor(70, [18], [40, 40, 40], 18)).toEqual({ has: 1, needs: 3 });
    expect(handsFor(50, [18], [40], 18)).toEqual({ has: 1, needs: 2 });
    expect(handsFor(70, [18, 40], [40], 18)).toEqual({ has: 2, needs: 3 });
    // Nobody has it yet; and more have it than it takes.
    expect([handsFor(70, [], [40, 40], 18), handsFor(5, [], [], 18), handsFor(70, [18, 40, 40, 40], [], 18)]).toEqual([{ has: 0, needs: 2 }, { has: 0, needs: 1 }, { has: 4, needs: 2 }]);
  });

  it('in words', () => {
    expect([handsWords({ has: 1, needs: 3 }), handsWords({ has: 3, needs: 3 }), handsWords({ has: 1, needs: 1 }), handsWords({ has: 0, needs: 2 }), handsWords({ has: 0, needs: 1 })]).toEqual(['1 of 3 ants', '3 ants', '1 ant', 'takes 2 ants', 'takes 1 ant']);
    expect([lackWords({ has: 1, needs: 2 }), lackWords({ has: 2, needs: 3 })]).toEqual(['Too heavy alone: it takes 2 ants', '2 of 3 ants have it']);
  });
});
