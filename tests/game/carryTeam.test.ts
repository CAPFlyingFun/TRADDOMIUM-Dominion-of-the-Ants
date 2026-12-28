/** Several ants on one thing: where they stand, that everybody works out the same, and that it only leaves the ground when they are strong enough. */
import { beforeAll, describe, expect, it } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { poseOf, newBody } from '../../src/game/ants/body';
import { stepAnt } from '../../src/game/ants/motion';
import { rotateAbout } from '../../src/game/ants/turn';
import { carriedBy, ELBOW, headAt, middleOf, newStand, roomAt, standAt, stationFor, stationsRound, type Gauge, type Station } from '../../src/game/carry/team';
import { mostFor, speedOf, strengthOf } from '../../src/game/carry/weight';
import { loadOf, newPlace, outward, type Load, type Place } from '../../src/game/ground/load';
import { GroundShape } from '../../src/game/ground/shape';
import { CombinedSurface } from '../../src/game/ground/surface';
import { nameOf, spanOf } from '../../src/game/ground/thingName';
import { ThingStore } from '../../src/game/ground/thingStore';
import { BALL, BITS, CRUMBS, STICK, ThingMaker } from '../../src/game/ground/things';
import { holdFor, readHoldOut } from '../../src/game/net/things';
import { CARRY, DEFAULT_SETTINGS } from '../../src/game/settings';
import { dot, v3, type Vec3 } from '../../src/game/vec';
import { PLACES, testIsland } from './groundIsland';

/** A worker's own measures. */
const WORKER: Gauge = { length: 0.45, height: 0.097, neck: 0.11, jaw: 0.1 };
const DEGREES = Math.PI / 180;
const flat = new CombinedSurface({ heightAt: () => 10 }, null);

let loads: Load[] = [];
beforeAll(() => {
  const island = testIsland(), shape = new GroundShape(island.habitatAt);
  const store = new ThingStore(new ThingMaker(shape, (wx, wz) => island.baseHeight(world(wx, wz)) + shape.rise(wx, wz)));
  for (const p of Object.values(PLACES)) {
    for (const size of [CRUMBS, BITS]) {
      const ix = Math.floor(p.wx / spanOf(size)), iz = Math.floor(p.wz / spanOf(size)), sq = store.square(size, ix, iz);
      for (let i = 0; i < sq.count; i += 1) {
        const load = loadOf(sq, i, nameOf(size, ix, iz, i));
        if (load !== null && load.size > 0.2) loads.push(load);
      }
    }
  }
}, 60_000);

/** Lying flat on the plain, turned some way. */
function lying(load: Load, way = 0.7): Place {
  const p = newPlace();
  let low = 0;
  for (let i = 1; i < load.points.length; i += 3) low = Math.min(low, load.points[i]);
  p.wx = 300;
  p.wz = -200;
  p.height = 10 - low;
  rotateAbout(p.forward, v3(0, 1, 0), way);
  return p;
}
/** Where her jaws are when she stands there and turns her head as told. */
function jawsOf(s: { wx: number; height: number; wz: number; up: Vec3; forward: Vec3 }, yaw: number, g: Gauge): Vec3 {
  const ahead = rotateAbout({ ...s.forward }, s.up, yaw);
  return v3(s.wx + s.forward.x * g.neck + ahead.x * g.jaw + s.up.x * g.height, s.height + s.forward.y * g.neck + ahead.y * g.jaw + s.up.y * g.height, s.wz + s.forward.z * g.neck + ahead.z * g.jaw + s.up.z * g.height);
}

describe('a station', () => {
  it('has her jaws on the thing and her feet on the ground, whatever it is', () => {
    let n = 0;
    for (const load of loads) {
      const place = lying(load);
      for (const st of stationsRound(load, 1, WORKER)) {
        const s = standAt(load, st, place, 1, WORKER, flat, newStand()), grip = outward(place, st.grip, v3()), jaws = jawsOf(s, headAt(load, st).yaw, WORKER);
        expect(s.height).toBeCloseTo(10, 3);
        expect(Math.hypot(jaws.x - place.wx - grip.x, jaws.z - place.wz - grip.z)).toBeLessThan(0.02);
        n += 1;
      }
    }
    expect(n).toBeGreaterThan(1000);
  });

  it('is never square to a twig: 45 degrees at the most, with her head turned the rest', () => {
    const twigs = loads.filter((l) => l.form === STICK);
    expect(twigs.length).toBeGreaterThan(10);
    for (const load of twigs) {
      const along = (facing: number): number => Math.min(Math.abs(Math.sin(facing)), 1);
      for (let way = 0; way < 360; way += 10) {
        const her = { up: v3(0, 1, 0), forward: v3(Math.sin(way * DEGREES), 0, Math.cos(way * DEGREES)) }, st = stationFor(load, lying(load), v3(0.1, 0, 0), her);
        expect(along(st.facing)).toBeLessThanOrEqual(Math.sin(45 * DEGREES) + 1e-9);
        const { yaw, roll } = headAt(load, st);
        expect(along(st.facing + yaw)).toBeLessThan(1e-6);
        expect(Math.abs(roll)).toBeLessThanOrEqual(45 * DEGREES + 1e-9);
      }
      for (const st of stationsRound(load, 1, WORKER)) expect(along(st.facing)).toBeLessThanOrEqual(Math.sin(45 * DEGREES) + 1e-9);
    }
  });

  it('is on the ground also for one who hangs under the twig', () => {
    const load = loads.find((l) => l.form === STICK)!;
    expect(stationFor(load, lying(load), v3(0.1, 0, 0), { up: v3(0, -1, 0), forward: v3(0, 0, 1) }).over).toBe(1);
  });

  it('there is room for as many as the thing is big, and nobody stands in another', () => {
    const settle = (load: Load): Station[] => {
      const taken: Station[] = [];
      for (;;) {
        const free = stationsRound(load, 1, WORKER).map((st) => ({ st, room: roomAt(load, st, WORKER, taken.map((station) => ({ station, gauge: WORKER }))) })).filter((f) => f.room > 0).sort((a, b) => b.room - a.room)[0];
        if (free === undefined) return taken;
        taken.push(free.st);
      }
    };
    const pebbles = loads.filter((l) => l.form === BALL).sort((a, b) => a.size - b.size), small = settle(pebbles[0]), big = settle(pebbles.at(-1)!);
    expect(small.length).toBeGreaterThanOrEqual(4);
    expect(big.length).toBeGreaterThan(small.length);
    const at = big.map((st) => middleOf(pebbles.at(-1)!, st, WORKER, v3()));
    at.forEach((p, i) => at.slice(i + 1).forEach((q) => expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThanOrEqual(ELBOW * WORKER.length)));
  });

  it('comes over the wire as it was', () => {
    const st: Station = { grip: v3(0.31, -0.07, 1.2), facing: -2.1, over: -1 }, out = readHoldOut(holdFor({ at: v3(), up: v3(0, 1, 0), forward: v3(0, 0, 1), yaw: 0.7, roll: -0.78 }, st)).station;
    expect(out.facing).toBeCloseTo(st.facing, 3);
    expect(out.over).toBe(-1);
    for (const k of ['x', 'y', 'z'] as const) expect(out.grip[k]).toBeCloseTo(st.grip[k], 2);
  });
});

describe('carried between them', () => {
  it('it hangs together: from the thing to her place and back again is the same place', () => {
    for (const load of loads.slice(0, 60)) {
      for (const over of [1, -1] as const) {
        const place = lying(load);
        if (over < 0) { place.up.y = -1; }
        for (const st of stationsRound(load, over, WORKER).slice(0, 6)) {
          const s = standAt(load, st, place, over, WORKER, null, newStand()), back = carriedBy(load, st, { at: world(s.wx, s.wz), height: s.height, up: s.up, forward: s.forward }, WORKER, newPlace());
          expect(back.wx).toBeCloseTo(place.wx, 4);
          expect(back.wz).toBeCloseTo(place.wz, 4);
          expect(dot(back.up, place.up)).toBeCloseTo(1, 6);
          expect(dot(back.forward, place.forward)).toBeCloseTo(1, 6);
        }
      }
    }
  });

  it('it is clear of the ground, and everybody keeps her jaws on it while the first one walks and turns', () => {
    const load = loads.filter((l) => l.form === BALL).sort((a, b) => b.size - a.size)[0], all = stationsRound(load, 1, WORKER), [first, ...rest] = [all[0], all[4], all[8], all[12]];
    const s = standAt(load, first, lying(load), 1, WORKER, flat, newStand()), body = newBody('worker', world(s.wx, s.wz), s.height);
    Object.assign(body.forward, s.forward);
    const was = rest.map(() => newStand());
    let turned = 0, before = Math.atan2(body.forward.x, body.forward.z);
    for (let f = 0; f < 240; f += 1) {
      stepAnt(body, { moveX: 0, moveY: 0.6, look: v3(Math.sin(f / 60), 0, Math.cos(f / 60)), right: v3(-Math.cos(f / 60), 0, Math.sin(f / 60)), pace: 2, fly: false, lift: 0, turn: CARRY.turn }, flat, DEFAULT_SETTINGS, 1 / 60);
      const now = Math.atan2(body.forward.x, body.forward.z), step = Math.atan2(Math.sin(now - before), Math.cos(now - before));
      expect(Math.abs(step)).toBeLessThanOrEqual(CARRY.turn / 60 + 1e-6);
      turned += step;
      before = now;
      const place = carriedBy(load, first, poseOf(body), WORKER, newPlace());
      let low = Infinity;
      for (let i = 0; i < load.points.length; i += 3) low = Math.min(low, place.height + outward(place, v3(load.points[i], load.points[i + 1], load.points[i + 2]), v3()).y);
      expect(low).toBeGreaterThan(10.01);
      rest.forEach((st, i) => {
        const t = standAt(load, st, place, 1, WORKER, flat, newStand()), grip = outward(place, st.grip, v3()), jaws = jawsOf(t, headAt(load, st).yaw, WORKER);
        expect(Math.hypot(jaws.x - place.wx - grip.x, jaws.z - place.wz - grip.z)).toBeLessThan(0.02);
        expect(t.height).toBeCloseTo(10, 3);
        // Nobody is thrown about, wherever she stands.
        if (f > 0) expect(Math.hypot(t.wx - was[i].wx, t.wz - was[i].wz) * 60).toBeLessThan(14);
        was[i] = t;
      });
    }
    expect(Math.abs(turned)).toBeGreaterThan(1);
  });

  it('their strengths add up, and the more there are the quicker it goes', () => {
    const one = mostFor('worker', DEFAULT_SETTINGS);
    expect(strengthOf(['worker', 'soldier', 'flyer'], DEFAULT_SETTINGS)).toBeCloseTo(one * 2.8);
    const s = DEFAULT_SETTINGS, soldiers = (n: number): 'soldier'[] => Array.from({ length: n }, () => 'soldier' as const);
    expect(speedOf(one * 3, soldiers(2), s)).toBeCloseTo(CARRY.slowest);
    expect(speedOf(one * 3, soldiers(6), s)).toBeGreaterThan(speedOf(one * 3, soldiers(3), s));
    // Each bears as much of it as she is strong. So with a Worker among them it goes quicker than with Soldiers only who are as strong between them, and slower than with Workers only.
    const mixed = speedOf(one * 2.5, ['worker', 'soldier'], s), slows = 1 - CARRY.slowest;
    expect(mixed).toBeCloseTo(1 - slows * ((1 * 0.5 + 1.5 * 1) / 2.5));
    expect(mixed).toBeGreaterThan(CARRY.slowest);
    expect(mixed).toBeLessThan(speedOf(one * 2, ['worker', 'worker'], s));
  });
});
