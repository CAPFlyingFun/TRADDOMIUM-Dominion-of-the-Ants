import { describe, expect, it } from 'vitest';
import { ISLAND_SPAN, world, type WorldPoint } from '../../src/engine/world/coords';
import { offMap, onMap, type MapView } from '../../src/game/map/contract';
import { partOf } from '../../src/game/map/Fog';
import { bearingWords, centred, DRAG_SLOP, isDrag, legsAt, lookAt, panned, resized, scaleBar, widest, worthDrawing, zoomed, type Frame } from '../../src/game/map/view';
import { MAPS } from '../../src/game/settings';

/** From TRADDOMIUM v0 (`mapView.test.ts`, `minimap.test.ts`), for this game's own view. The phone, a small one, a window on its side, a square. */
const PORTS = [[932, 430], [667, 375], [360, 780], [512, 512]] as const;
const EDGE = ISLAND_SPAN / 2, HOME = world(2_551_077, -914_732);
const CENTRES: readonly WorldPoint[] = [world(0, 0), world(-1_200_000, -900_000), HOME];
const SCALES = [MAPS.closest, 5, 80, 1_280, 1e9];
const all = (test: (view: MapView, wide: number, high: number) => void): void => {
  for (const [wide, high] of PORTS) for (const at of CENTRES) for (const scale of SCALES) test(lookAt(at, scale, wide, high), wide, high);
};
/** A thousandth of a dot. */
const near = (v: MapView): number => v.scale / 1000;

describe('a view of the island', () => {
  it('says the same in both directions, off its edges too, and turned', () => {
    all((v) => {
      for (const up of [0, 37, 270]) for (const [x, y] of [[0, 0], [v.wide, v.high], [-140, 60], [1400, 900]]) {
        const view = { ...v, up }, at = offMap(view, x, y), back = onMap(view, at.wx, at.wz);
        expect(Math.hypot(back.x - x, back.y - y)).toBeLessThan(1e-3);
      }
    });
  });

  it('holds all of it at its widest, by the shorter side, with the island in the middle', () => {
    for (const [wide, high] of PORTS) {
      const v = lookAt(HOME, 1e9, wide, high), nw = offMap(v, 0, 0), se = offMap(v, wide, high);
      expect(v.scale).toBe(widest(wide, high));
      expect([v.at.wx + 0, v.at.wz + 0]).toEqual([0, 0]);
      expect(Math.max(nw.wx, nw.wz)).toBeLessThanOrEqual(-EDGE + 1);
      expect(Math.min(se.wx, se.wz)).toBeGreaterThanOrEqual(EDGE - 1);
    }
  });

  it('is never out of numbers before the page is laid out', () => {
    const v = lookAt(HOME, 5, 0, 0), at = offMap(v, 0, 0);
    expect([v.scale, at.wx, at.wz].every(Number.isFinite)).toBe(true);
    expect(resized(v, 932, 430)).toMatchObject({ wide: 932, high: 430, at: HOME });
  });

  it('has north up and east to the right', () => {
    const v = lookAt(world(0, 0), 100, 932, 430);
    expect(onMap(v, 0, -1000).y).toBeLessThan(onMap(v, 0, 1000).y);
    expect(onMap(v, 1000, 0).x).toBeGreaterThan(onMap(v, -1000, 0).x);
  });

  it('goes with the finger, like a sheet of paper', () => {
    const v = lookAt(world(0, 0), 100, 932, 430);
    expect(panned(v, 100, 0).at.wx).toBeCloseTo(-10_000, 3);
    expect(panned(v, 0, 80).at.wz).toBeCloseTo(-8_000, 3);
    expect(panned(v, 100, 80).scale).toBe(v.scale);
  });

  it('can’t be pushed off the island, however hard it is dragged', () => {
    all((v) => {
      for (const [dx, dy] of [[9e6, 9e6], [-9e6, -9e6], [1e9, -1e9]]) {
        const { at } = panned(v, dx, dy);
        expect(Math.max(Math.abs(at.wx), Math.abs(at.wz))).toBeLessThanOrEqual(EDGE);
      }
    });
    expect(centred(lookAt(HOME, 5, 932, 430), world(-2_000_000, 1_000_000)).at).toEqual(world(-2_000_000, 1_000_000));
  });

  it('keeps what is under the fingers there as it comes nearer, and stops at both ends', () => {
    const v = lookAt(world(-300_000, 200_000), 400, 932, 430), under = offMap(v, 700, 90), nearer = zoomed(v, 0.31, 700, 90), now = offMap(nearer, 700, 90);
    expect(Math.hypot(now.wx - under.wx, now.wz - under.wz)).toBeLessThan(near(v));
    expect(zoomed(v, 0.5).at).toEqual(v.at);
    expect(zoomed(v, 1e-9).scale).toBe(MAPS.closest);
    expect(zoomed(v, 1e9).scale).toBe(widest(932, 430));
  });

  it('gets from the whole island to a few strides in a handful of presses', () => {
    let v = lookAt(HOME, 1e9, 932, 430), presses = 0;
    for (; v.scale > MAPS.closest; presses += 1) v = zoomed(v, 1 / MAPS.step);
    expect(presses).toBeLessThanOrEqual(8);
  });
});

it('a pan is not a tap, by how far the thumb went and not by either way alone', () => {
  expect(DRAG_SLOP).toBe(12);
  expect([isDrag(0, 0), isDrag(11, 0), isDrag(0, -11), isDrag(8, 8)]).toEqual([false, false, false, false]);
  expect([isDrag(12, 0), isDrag(0, -12), isDrag(11, 11), isDrag(-11, 11)]).toEqual([true, true, true, true]);
});

it('says bearings with three figures, and none that doesn’t exist', () => {
  expect([41, 0, 359.7, 360, -90, 450].map(bearingWords)).toEqual(['NE 041°', 'N 000°', 'N 000°', 'N 000°', 'W 270°', 'E 090°']);
  expect(bearingWords(NaN)).toBe('');
});

it('has a round length for its scale that fits, from centimetres to kilometres', () => {
  expect(scaleBar(2.5, 42)).toEqual({ points: 40, words: '1 m' });
  expect(scaleBar(0.62, 42).words).toBe('20 cm');
  expect(scaleBar(13_000, 130).words).toBe('10 km');
  for (let s = 0.03; s < 14_000; s *= 1.7) expect(scaleBar(s, 100).points).toBeLessThanOrEqual(100.001);
});

describe('whether there is anything to draw', () => {
  const DOT = 1.25, frame = (more: Partial<Frame> = {}): Frame => ({ at: HOME, bearing: 90, looks: 90, up: 0, scale: 2.5, rest: 3, ...more });
  it('there is the first time, and never while nothing changes', () => {
    expect(worthDrawing(null, frame(), DOT)).toBe(true);
    expect(worthDrawing(frame(), frame(), DOT)).toBe(false);
  });
  it('there is when anything else on it is another, though she stands', () => {
    expect(worthDrawing(frame(), frame({ rest: 4 }), DOT)).toBe(true);
    expect(worthDrawing(frame(), frame({ scale: 10 }), DOT)).toBe(true);
  });
  it('less than half a dot is nothing, and a dot is something', () => {
    expect(worthDrawing(frame(), frame({ at: world(HOME.wx + DOT * 0.2, HOME.wz - DOT * 0.2) }), DOT)).toBe(false);
    expect(worthDrawing(frame(), frame({ at: world(HOME.wx, HOME.wz - DOT) }), DOT)).toBe(true);
  });
  it('goes the short way round through north, for her and for the map', () => {
    expect(worthDrawing(frame({ bearing: 359.8 }), frame({ bearing: 0.1 }), DOT)).toBe(false);
    expect(worthDrawing(frame({ bearing: 359.8 }), frame({ bearing: 2 }), DOT)).toBe(true);
    expect(worthDrawing(frame({ up: 359.8 }), frame({ up: 2 }), DOT)).toBe(true);
  });
  it('leaves the last good picture when she is nowhere, and catches up by itself', () => {
    expect(worthDrawing(frame(), frame({ at: world(NaN, 0) }), DOT)).toBe(false);
    expect(worthDrawing(frame(), frame({ bearing: NaN }), DOT)).toBe(false);
    expect(worthDrawing(frame(), frame({ at: world(HOME.wx + 1, HOME.wz) }), NaN)).toBe(true);
  });
});

it('cuts out of a mask what is in view and a little more, and nothing when it is elsewhere', () => {
  const mask = { wx: 0, wz: 0, wide: 100, high: 100, cell: 10 }, v: MapView = { at: world(500, 500), scale: 1, up: 0, wide: 100, high: 50 };
  expect(partOf(mask, v)).toEqual({ x: 43, y: 45, w: 14, h: 10 });
  expect(partOf(mask, { ...v, at: world(9_000, 500) })).toBeNull();
});

describe('how fast her legs go on a map', () => {
  it('is a quarter on the small map, more the nearer it is and less the farther', () => {
    expect(legsAt(MAPS.small.ground)).toBeCloseTo(0.25, 6);
    expect(legsAt(MAPS.closest)).toBeCloseTo(0.5, 6);
    expect(legsAt(MAPS.small.air)).toBeCloseTo(0.125, 6);
    const all = [0.03, 0.16, 0.625, 2.5, 5, 20, 80, 14_000].map(legsAt);
    expect([...all].sort((a, b) => b - a)).toEqual(all);
    // Any faster and there are too few pictures to a stride to follow it, any slower and she seems to stand.
    expect([all[0], all[all.length - 1]]).toEqual([MAPS.her.legs.most, MAPS.her.legs.least]);
    expect(MAPS.her.open / (9 * MAPS.her.legs.most)).toBeGreaterThan(5);
    expect(MAPS.her.moving / (9 * legsAt(MAPS.small.ground))).toBeGreaterThan(8);
  });
});
