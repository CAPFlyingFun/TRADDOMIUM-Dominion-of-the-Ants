// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorldPoint } from '../../src/engine/world/coords';
import { offMap, type MapView } from '../../src/game/map/contract';
import { GroundPainter } from '../../src/game/map/ground';
import { dotOf, levelFor, Tiles } from '../../src/game/map/Tiles';
import { MAPS } from '../../src/game/settings';
import { PLACES, testIsland } from './groundIsland';

/**
 * A canvas as an iPhone has it: a copy of another one is only made when the frame is over, and takes what is on that by then. What
 * is put onto it dot by dot is there at once.
 */
class Late {
  dots: Uint8ClampedArray | null = null;
  puts = 0;
  readonly laid: { from: HTMLCanvasElement; x: number; y: number; wide: number; share: number }[] = [];
  globalAlpha = 1;
  constructor(readonly canvas: HTMLCanvasElement) {}
  createImageData(wide: number, high: number): { data: Uint8ClampedArray } {
    return { data: new Uint8ClampedArray(wide * high * 4) };
  }
  putImageData({ data }: { data: Uint8ClampedArray }): void {
    this.puts += 1;
    this.dots = data.slice();
  }
  drawImage(from: HTMLCanvasElement, x: number, y: number, wide: number): void {
    this.laid.push({ from, x, y, wide, share: this.globalAlpha });
  }
}

const inks = new Map<HTMLCanvasElement, Late>(), inkOf = (c: HTMLCanvasElement): Late => inks.get(c) ?? (inks.set(c, new Late(c)), inks.get(c) as Late);
const { habitatAt, baseHeight } = testIsland(), land = { heightAt: baseHeight, habitatAt, moundAt: () => 0 };
let clock = 0, tiles: Tiles, screen: HTMLCanvasElement;

beforeEach(() => {
  clock = 1_000;
  inks.clear();
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return inkOf(this) as never;
  });
  tiles = new Tiles({ ...land, populationOf: () => null, cleared: () => false, changedNear: () => 0 });
  tiles.most = 200;
  screen = document.createElement('canvas');
});
afterEach(() => vi.restoreAllMocks());

// From so far up nothing is drawn one by one, and a piece is its ground alone.
const view = (at: WorldPoint, scale = 400): MapView => ({ at, scale, up: 0, wide: 300, high: 160 });
/** Lays it down, and gives back what it laid. */
function lay(v: MapView, gently = true): Late['laid'] {
  const ink = inkOf(screen);
  ink.laid.length = 0;
  tiles.lay(ink as never, v, 2, gently);
  return [...ink.laid];
}
/** Makes all that is wanted, whatever it takes. */
const make = (): boolean => tiles.work(Infinity);

describe('the squares of the map', () => {
  it('each show their own place, though a phone copies pictures late', () => {
    const v = view(PLACES.start);
    lay(v);
    make();
    const laid = lay(v), dot = dotOf(levelFor(v.scale)), painter = new GroundPainter(land), out = new Uint8ClampedArray(128 * 128 * 4);
    expect(laid.length).toBeGreaterThan(8);
    for (const { from, x, y, wide } of laid) {
      const { wx, wz } = offMap(v, x, y), mine = inkOf(from).dots as Uint8ClampedArray, size = (wide * v.scale) / 128;
      if (Math.abs(size / dot - 1) > 0.02) continue;
      const at = (w: number): number => Math.round(w / (128 * dot)) * 128 * dot;
      for (const _ of painter.paint({ wx: at(wx), wz: at(wz), side: 128, dot }, out)) { /* A row at a time. */ }
      expect(mine).toEqual(out);
    }
  });
  it('never share a canvas, and none is painted from another one or used twice', () => {
    for (const at of [PLACES.start, PLACES.forest, PLACES.rocky]) {
      lay(view(at));
      make();
    }
    for (const [canvas, ink] of inks) if (canvas !== screen) {
      expect(ink.puts).toBe(1);
      expect(ink.laid).toEqual([]);
    }
  });
  it('meet without a seam: a dot beside the edge is as if it were painted in one piece', () => {
    for (const dot of [2.5, 40, 80, 320]) {
      const painter = new GroundPainter(land), long = 64 * dot, x0 = Math.floor(PLACES.forest.wx / long) * long, z0 = Math.floor(PLACES.forest.wz / long) * long;
      const paint = (wx: number, side: number): Uint8ClampedArray => {
        const out = new Uint8ClampedArray(side * side * 4);
        for (const _ of painter.paint({ wx, wz: z0, side, dot }, out)) { /* A row at a time. */ }
        return out;
      };
      const left = paint(x0, 64), right = paint(x0 + long, 64);
      let across = 0, within = 0;
      for (let row = 0; row < 64; row += 1) {
        for (let c = 0; c < 3; c += 1) {
          across += Math.abs(left[(row * 64 + 63) * 4 + c] - right[row * 64 * 4 + c]);
          within += Math.abs(right[row * 64 * 4 + c] - right[(row * 64 + 1) * 4 + c]);
        }
      }
      expect(across).toBeLessThan(within * 1.6 + 64);
    }
  });
});

describe('while the map moves', () => {
  it('there is a coarse picture of all of it first, and then the fine one from the middle out', () => {
    const v = view(PLACES.forest, 100);
    lay(v);
    expect(tiles.bare).toBe(true);
    // The clock stands still while it works, so this stops after one step: bit by bit until the first piece is there.
    for (let i = 0; i < 4_000 && tiles.version === 0; i += 1) {
      const until = clock + 1, now = vi.spyOn(performance, 'now');
      let asked = 0;
      now.mockImplementation(() => (asked++ === 0 ? clock : until));
      tiles.work(until);
      now.mockImplementation(() => clock);
    }
    const [first] = lay(v);
    expect(first.wide).toBeGreaterThan(1_000);
    expect(tiles.settled).toBe(false);
  });
  it('a new piece comes in gently on the big map, and is there at once on the small one', () => {
    const v = view(PLACES.forest);
    lay(v);
    make();
    expect(lay(v).some(({ share }) => share < 1)).toBe(true);
    expect(tiles.coming).toBe(true);
    clock += 1_000;
    expect(lay(v).every(({ share }) => share === 1)).toBe(true);
    expect(tiles.coming).toBe(false);
    lay(view(PLACES.rocky), false);
    make();
    expect(lay(view(PLACES.rocky), false).every(({ share }) => share === 1)).toBe(true);
  });
  it('what she saw stays while she goes farther out, until there is something better', () => {
    const v = view(PLACES.forest);
    lay(v);
    make();
    clock += 1_000;
    const fine = new Set(lay(v).map(({ from }) => from)), out = lay(view(PLACES.forest, 800));
    expect(out.filter(({ from }) => fine.has(from)).length).toBeGreaterThan(5);
  });
  it('gives back the dots of what is gone, but never of what was just laid down', () => {
    tiles.most = 18;
    lay(view(PLACES.start));
    make();
    const shown = lay(view(PLACES.start)).map(({ from }) => from);
    lay(view(PLACES.forest));
    make();
    expect(shown.every(({ width }) => width === 128)).toBe(true);
    for (let i = 0; i < 6; i += 1) lay(view(PLACES.forest));
    expect(shown.filter(({ width }) => width === 0).length).toBeGreaterThan(0);
    expect(lay(view(PLACES.forest)).every(({ from }) => from.width === 128)).toBe(true);
  });
});

it('is as fine as the glass, and about as fine as it needs to be all the way out', () => {
  for (let s: number = MAPS.closest; s < dotOf(12) * 2; s *= 1.3) {
    const dot = dotOf(levelFor(s));
    expect(dot).toBeGreaterThanOrEqual(Math.min(s * 0.46, dotOf(12)));
    expect(dot).toBeLessThan(Math.max(MAPS.finest * 1.01, s));
  }
});

it('has the same colours from one size of piece to the next, or it would change under her while she comes nearer', () => {
  const painter = new GroundPainter(land), out = new Uint8ClampedArray(64 * 64 * 4);
  for (const place of ['forest', 'grass', 'rocky'] as const) {
    let was: number[] | null = null;
    // The same 80 m of ground each time, as far as one piece reaches.
    for (const dot of [80, 160, 320, 640]) {
      const { wx, wz } = PLACES[place], now = [0, 0, 0], n = Math.max(6, Math.min(32, 4_000 / dot));
      let count = 0;
      for (const _ of painter.paint({ wx: wx - 32 * dot, wz: wz - 32 * dot, side: 64, dot }, out)) { /* A row at a time. */ }
      for (let y = Math.ceil(32 - n); y < 32 + n; y += 1) for (let x = Math.ceil(32 - n); x < 32 + n; x += 1, count += 1) for (let c = 0; c < 3; c += 1) now[c] += out[(y * 64 + x) * 4 + c];
      const mean = now.map((v) => v / count);
      if (was !== null) mean.forEach((v, c) => expect(Math.abs(v - (was as number[])[c])).toBeLessThan(16));
      was = mean;
    }
  }
});
