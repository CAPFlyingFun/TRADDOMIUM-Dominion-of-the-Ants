// @vitest-environment jsdom
/** The map of a nest: what of its plan is drawn, in which order, and that a picture that is still right isn't drawn again. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { allOf, firstPiece, pieceName, type Learned } from '../../src/game/discovery/NestSense';
import { planBurrow } from '../../src/game/fight/tunnel';
import type { MapMark, MapView, NestKnown } from '../../src/game/map/contract';
import { NestPicture } from '../../src/game/map/nestMap';
import { isShown, partsOf, stubsOf } from '../../src/game/map/nestParts';
import { planNest, type NestPlan } from '../../src/game/nest/plan';
import { HOME, HOME_FACES, HOME_SEED } from '../../src/game/nest/site';
import { NEST_MAP } from '../../src/game/settings';

const PLANS = [1, 2, 3].map((d) => planNest(d, HOME_SEED, HOME_FACES));
const burrow = (): NestPlan => (planBurrow({ at: HOME, heading: 1 }, 29, 29, 0.52, 7, { baseHeight: () => 0, heightAt: () => 0, roomAt: () => true, taken: () => false }) as { plan: NestPlan }).plan;
const knows = (of: Partial<Learned>): NestKnown => ({ rooms: new Set(), tunnels: new Set(), mouths: new Set(), ...of });
const roomNo = (plan: NestPlan, name: string): number => plan.rooms.findIndex((r) => r.name === name);

describe('what is drawn of a plan', () => {
  it('is every piece under the ground and every room, the deepest first', () => {
    for (const plan of [...PLANS, burrow()]) {
      const parts = partsOf(plan), all = allOf(plan);
      expect(parts.length).toBe(all.tunnels.size + all.rooms.size);
      for (let i = 1; i < parts.length; i += 1) expect(parts[i].y).toBeGreaterThanOrEqual(parts[i - 1].y);
      // What sticks out into the air is no part of it.
      for (const { line } of parts) for (const { at } of line) expect(at.y).toBeLessThan(plan.mouths[0].at.y + 0.5);
    }
  });

  it('hangs together: from any part there is a way to every other', () => {
    for (const plan of [...PLANS, burrow()]) {
      const parts = partsOf(plan), reached = new Set([0]), next = [0];
      for (let i = next.pop(); i !== undefined; i = next.pop()) for (const k of parts[i].beside) {
        expect(parts[k].beside).toContain(i);
        if (!reached.has(k)) next.push(k);
        reached.add(k);
      }
      expect(reached.size).toBe(parts.length);
    }
  });

  it('has no gap between one piece and the next', () => {
    for (const plan of PLANS) {
      const lines = new Map(partsOf(plan).map((p) => [p.name, p.line]));
      plan.tunnels.forEach(({ points }, t) => {
        for (let i = firstPiece(plan, t) + 1; i < points.length - 1; i += 1) {
          const a = lines.get(pieceName(t, i - 1))?.at(-1), b = lines.get(pieceName(t, i))?.[0];
          expect(Math.hypot((a?.at.x ?? 9) - (b?.at.x ?? 0), (a?.at.z ?? 9) - (b?.at.z ?? 0))).toBeLessThan(1e-6);
          expect((a?.sideX ?? 0) * (b?.sideX ?? 0) + (a?.sideZ ?? 0) * (b?.sideZ ?? 0)).toBeGreaterThan(0.999);
          expect(a?.wide).toBeCloseTo(b?.wide ?? 0);
        }
      });
    }
  });

  it('is only what she knows, and in a room she knows none of the tunnels that lead into it', () => {
    const [plan] = PLANS, parts = partsOf(plan), all = allOf(plan), queen = roomNo(plan, 'queen');
    expect(parts.filter((p) => isShown(p, knows({})))).toEqual([]);
    expect(parts.filter((p) => isShown(p, knows({ rooms: new Set([queen]) }))).map((p) => p.name)).toEqual([queen]);
    const inRoom = parts.filter((p) => p.within === queen);
    expect(inRoom.length).toBeGreaterThan(0);
    for (const p of inRoom) {
      expect(isShown(p, all)).toBe(false);
      expect(isShown(p, knows({ tunnels: all.tunnels }))).toBe(true);
    }
  });
});

describe('where it goes on', () => {
  it('shows the beginning of what she hasn’t walked, and nothing of it once she has', () => {
    for (const plan of PLANS) {
      expect(stubsOf(plan, knows({}), 6)).toEqual([]);
      expect(stubsOf(plan, allOf(plan), 6)).toEqual([]);
    }
    const [plan] = PLANS, known = knows({ tunnels: new Set([pieceName(0, 30), pieceName(0, 31)]) }), stubs = stubsOf(plan, known, 6);
    expect(stubs.length).toBe(2);
    const { points } = plan.tunnels[0];
    expect(stubs.map((s) => s.points[0])).toEqual([points[30], points[32]]);
    for (const { points: line } of stubs) expect(line.length).toBeLessThan(6);
  });

  it('shows a tunnel’s opening that she only passed', () => {
    for (const plan of PLANS) {
      // All of the ways she could have come by, but nothing of the store or what leads to it.
      const all = allOf(plan), food = roomNo(plan, 'food'), way = partsOf(plan).find((p) => p.within === food)?.name as string, side = way.split(':')[0];
      const known = knows({ rooms: new Set([...all.rooms].filter((r) => r !== food)), tunnels: new Set([...all.tunnels].filter((name) => name.split(':')[0] !== side)) });
      const stubs = stubsOf(plan, known, 6);
      expect(stubs.length, `design ${plan.design}`).toBe(1);
      expect(stubs[0].points[0]).toEqual(plan.tunnels[Number(side)].points[0]);
    }
  });
});

describe('the picture', () => {
  let drawn: { images: number; words: string[]; at: number[][] };
  const { getContext } = HTMLCanvasElement.prototype;
  /** A canvas that only counts. */
  const paper = (): CanvasRenderingContext2D => {
    const light = { addColorStop: () => undefined }, plain: Record<string, unknown> = {
      canvas: document.createElement('canvas'), measureText: (s: string) => ({ width: s.length * 7 }), createLinearGradient: () => light, createRadialGradient: () => light, createPattern: () => null, getTransform: () => ({ a: 3, b: 0 }),
      drawImage: () => { drawn.images += 1; }, fillText: (s: string) => { drawn.words.push(s); }, translate: (x: number, y: number) => { drawn.at.push([x, y]); },
    };
    return new Proxy(plain, { get: (on, key: string) => (key in on ? on[key] : () => undefined), set: (on, key: string, v) => { on[key] = v; return true; } }) as unknown as CanvasRenderingContext2D;
  };
  const [plan] = PLANS, nest = { name: 'n:0', at: HOME, base: 500, plan }, her = (y: number) => ({ at: world(HOME.wx + 13, HOME.wz), height: 500 + y });
  const view = (more: Partial<MapView> = {}): MapView => ({ at: HOME, scale: 0.45, up: 0, wide: 104, high: 104, ...more }), big = view({ scale: 0.15, wide: 700, high: 430 });
  let picture: NestPicture, on: CanvasRenderingContext2D;

  beforeEach(() => {
    drawn = { images: 0, words: [], at: [] };
    HTMLCanvasElement.prototype.getContext = vi.fn(paper) as unknown as typeof getContext;
    vi.stubGlobal('Path2D', class {});
    picture = new NestPicture();
    on = paper();
    return () => {
      HTMLCanvasElement.prototype.getContext = getContext;
      vi.unstubAllGlobals();
    };
  });

  it('is made once, and then only laid down, however she turns and walks on the level', () => {
    const known = allOf(plan);
    for (let i = 0; i < 50; i += 1) picture.draw(on, view({ at: world(HOME.wx + i / 10, HOME.wz), up: i * 7 }), nest, known, her(-10 + i * 0.002), []);
    expect(picture.made).toBe(1);
  });

  it('is made anew when she knows more, is on another level, or zooms', () => {
    const known = { rooms: new Set([0]), tunnels: new Set(['0:60']), mouths: new Set<number>() };
    picture.draw(on, view(), nest, known, her(-20), []);
    known.tunnels.add('0:59');
    picture.draw(on, view(), nest, known, her(-20), []);
    expect(picture.made).toBe(2);
    picture.draw(on, view(), nest, known, her(-20 + NEST_MAP.step * 2), []);
    expect(picture.made).toBe(3);
    picture.draw(on, view({ scale: 0.3 }), nest, known, her(-20 + NEST_MAP.step * 2), []);
    expect(picture.made).toBe(4);
    picture.draw(on, view({ scale: 0.3 }), { ...nest, plan: PLANS[1] }, known, her(-20 + NEST_MAP.step * 2), []);
    expect(picture.made).toBe(5);
  });

  it('never keeps more than a phone has room for, however far it is zoomed in', () => {
    const made: HTMLCanvasElement[] = [], { createElement } = document;
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const e = createElement.call(document, tag);
      if (tag === 'canvas') made.push(e as HTMLCanvasElement);
      return e;
    }) as typeof document.createElement);
    for (const scale of [0.5, 0.15, 0.08, 0.03, 0.01]) picture.draw(on, view({ scale, wide: 932, high: 430, at: her(-10).at }), nest, allOf(plan), her(-10), []);
    for (const { width, height } of made) expect(width * height).toBeLessThan(NEST_MAP.dots * 1.02);
    vi.restoreAllMocks();
  });

  it('names the rooms she knows where there is room for a name, and the way out', () => {
    picture.draw(on, view(), nest, allOf(plan), her(-10), []);
    expect(drawn.words).toEqual([]);
    picture.draw(on, big, nest, allOf(plan), her(-10), []);
    expect([...drawn.words].sort()).toEqual(['Food store', 'Nursery', 'Queen’s chamber', 'Way out']);
    drawn.words.length = 0;
    picture.draw(on, big, nest, knows({ rooms: new Set([roomNo(plan, 'nursery')]) }), her(-10), []);
    expect(drawn.words).toEqual(['Nursery']);
  });

  it('shows only the marks that are in this nest, and says no name twice', () => {
    const { at, floor } = plan.rooms[roomNo(plan, 'food')], mark = (id: string, name: string, within: string | null): MapMark => ({ id, kind: 'quest', at: world(HOME.wx + at.x, HOME.wz + at.z), height: 500 + floor, name, tint: '#fff', picture: null, within });
    picture.draw(on, big, nest, allOf(plan), null, [mark('a', 'Food store', 'n:0'), mark('b', 'Seed', 'n:0'), mark('c', 'Dew', null), mark('d', 'Honeydew', 'n:11')]);
    expect(drawn.words.filter((w) => w === 'Food store').length).toBe(1);
    expect(drawn.words).toContain('Seed');
    expect(drawn.words).not.toContain('Dew');
    expect(drawn.words).not.toContain('Honeydew');
  });

  it('draws a worm’s tunnel as well, and a nest of which she knows nothing', () => {
    const tunnel = burrow();
    picture.draw(on, view(), { name: 'burrow', at: HOME, base: 0, plan: tunnel }, allOf(tunnel), her(-505), []);
    picture.draw(on, view(), nest, knows({}), null, []);
    expect(picture.made).toBe(2);
  });

  it('keeps the way out in sight: at the map’s edge when it is farther off', () => {
    const far = view({ at: world(HOME.wx - 60, HOME.wz) }), known = knows({ mouths: new Set([0]) });
    picture.draw(on, far, nest, known, null, []);
    // The last thing put anywhere is that arrow: to the east, and still on the map.
    const [x, y] = drawn.at.at(-1) as number[];
    expect(x).toBeGreaterThan(85);
    expect(x).toBeLessThan(100);
    expect(Math.hypot(x - 52, y - 52)).toBeLessThan(47);
  });
});
