import { describe, expect, it } from 'vitest';
import { anchored, BUTTON, complete, DEFAULT, designText, parseDesign, pointOf, READY, readDesign, withNewcomers, type Design, type Places } from '../../src/game/controls/design';
import type { Glass } from '../../src/game/controls/glass';
import { fileName } from '../../src/game/controls/Shelf';
import { grown, inside, nested, onTop, type Room, type Spot } from '../../src/game/controls/room';

/** Held sideways, with what the phone's edges take: an iPhone 15 Plus, a small one, an iPad. */
const PLUS: Glass = { wide: 932, high: 430, left: 59, right: 59, top: 0, bottom: 21 };
const SMALL: Glass = { wide: 667, high: 375, left: 0, right: 0, top: 0, bottom: 0 };
const PAD: Glass = { wide: 1180, high: 820, left: 0, right: 0, top: 24, bottom: 20 };
const spots = (places: Places, glass: Glass): Spot[] => Object.values(places).map((p) => {
  const { w, h } = BUTTON[p.shape ?? 'circle'];
  return { ...pointOf(p, glass), w: w * p.size, h: h * p.size, shape: p.shape ?? 'circle' };
});
const roomOf = (g: Glass): Room => ({ left: g.left, top: g.top, right: g.wide - g.right, bottom: g.high - g.bottom });

describe('the designs that come with the game', () => {
  it('fit on every phone with nothing on top of anything else', () => {
    for (const design of READY) for (const glass of [PLUS, SMALL, PAD]) for (const mode of ['ground', 'air'] as const) {
      const all = spots(design[mode], glass);
      for (const [i, s] of all.entries()) {
        const at = inside(s, roomOf(glass));
        expect([at.x, at.y]).toEqual([expect.closeTo(s.x, 5), expect.closeTo(s.y, 5)]);
        for (const o of all.slice(i + 1)) expect(onTop(s, o)).toBe(false);
      }
    }
  });
  it('have every button in them, and names of their own', () => {
    for (const d of READY) expect(complete(d)).toEqual({ ...d, both: { ...DEFAULT.both, ...d.both } });
    expect(new Set(READY.map((d) => d.name)).size).toBe(READY.length);
  });
});

describe('a design as text', () => {
  const mine: Design = { name: 'Señor "Thumb"', both: { menu: { from: 'middle top', x: -12.35, y: 30, size: 1.25 } }, ground: { hop: { from: 'left bottom', x: 40, y: 60, size: 0.5, shape: 'hexagon' } }, air: {} };
  it('comes back as it went, whole', () => {
    expect(parseDesign(designText(mine, PLUS))).toEqual(complete(mine));
    expect(designText(mine, PLUS)).toContain('    "hop": { "from": "left bottom", "x": 40, "y": 60, "size": 0.5, "shape": "hexagon" }');
  });
  it('lets nothing through but places', () => {
    const got = parseDesign(`{"dominionHud":1,"name":"  a   very long name that goes on and on ","__proto__":{"x":1},
      "both":{"menu":{"from":"right top","x":-50,"y":1e9,"size":99,"shape":"hexagon","onclick":"x"},"stick":{"from":"up there","x":1,"y":1},"evil":{"from":"left top","x":1,"y":1},"constructor":{"from":"left top","x":1,"y":1}},
      "ground":{"hop":{"from":"right bottom","x":"5","y":5},"fly":{"from":"right bottom","x":5,"y":5,"shape":"star"}}}`);
    expect(got).toEqual({ name: 'a very long name that go', both: { menu: { from: 'right top', x: 0, y: 4000, size: 2 } }, ground: { fly: { from: 'right bottom', x: 5, y: 5, size: 1 } }, air: {} });
  });
  it('knows what isn’t one', () => {
    for (const no of ['', 'hello', '{}', '[]', '{"a":1}', 'null', `{"dominionHud":1,"x":"${'y'.repeat(200_000)}"}`]) expect(parseDesign(no)).toBeNull();
    for (const no of [null, undefined, 4, 'x', [], { dominionHud: '1' }]) expect(readDesign(no)).toBeNull();
  });
  it('makes a file name any phone takes', () => {
    expect(fileName('Left thumb / v2!')).toBe('dominion-hud-left-thumb-v2.json');
    expect(fileName('')).toBe('dominion-hud-mine.json');
  });
});

describe('a layout from before Eat was there', () => {
  /** Joshua's own as v3.0.34 kept it: his places, and nothing about Eat or about her health, food and water. */
  const old = (places: Partial<Design> = {}): Design => {
    const without = ({ eat: _, travel: __, ...rest }: Places): Places => rest;
    return readDesign({ dominionHud: 1, name: 'mine', both: DEFAULT.both, ground: without(DEFAULT.ground), air: without(DEFAULT.air), ...places })!;
  };
  it('loads, and the new pieces are in their usual places', () => {
    const now = complete(withNewcomers(old(), PLUS));
    expect([now.ground.eat, now.air.eat, now.ground.travel]).toEqual([DEFAULT.ground.eat, DEFAULT.air.eat, DEFAULT.ground.travel]);
    expect(now.both.quests).toBeUndefined();
    expect(now.both.needs).toBeUndefined();
    expect(withNewcomers({ name: '', both: {}, ground: {}, air: {} }, PLUS)).toEqual({ name: '', both: {}, ground: {}, air: {} });
  });
  it('and where she has put something else there, the new one stands beside it, on nothing at all', () => {
    const { eat } = DEFAULT.ground, hers = { ground: { ...old().ground, hop: { ...eat, size: 1.4 } }, both: { stick: { from: 'right bottom', x: 230, y: 90, size: 1 } } } as Partial<Design>;
    for (const glass of [PLUS, SMALL, PAD]) {
      const now = complete(withNewcomers(old(hers), glass)), all = spots(now.ground, glass), stick = { ...pointOf(now.both.stick, glass), w: 200, h: 200, shape: 'circle' as const };
      expect(now.ground.hop).toEqual(hers.ground!.hop);
      const at = spots({ eat: now.ground.eat }, glass)[0];
      expect(onTop(at, stick)).toBe(false);
      expect(all.filter((s) => s.x !== at.x || s.y !== at.y).some((o) => onTop(at, o))).toBe(false);
      expect(inside(at, roomOf(glass))).toMatchObject({ x: expect.closeTo(at.x, 5), y: expect.closeTo(at.y, 5) });
    }
  });
});

describe('a layout from before Grip was there', () => {
  const without = (of: Places, ...ids: string[]): Places => Object.fromEntries(Object.entries(of).filter(([id]) => !ids.includes(id)));
  it('loads, in every design, and Bite and Grip have a free place on the ground and in the air', () => {
    for (const { name, both, ground, air } of READY) for (const glass of [PLUS, SMALL, PAD]) {
      // Bite came to the ground with v3.0.50, and into the air together with Grip.
      const kept = readDesign({ dominionHud: 1, name, both, ground: without(ground, 'grip'), air: without(air, 'grip', 'bite') })!, now = complete(withNewcomers(kept, glass));
      for (const part of ['ground', 'air'] as const) {
        expect(without(now[part], 'grip', ...(part === 'air' ? ['bite'] : []))).toEqual(kept[part]);
        const all = spots(now[part], glass), [grip, bite] = [spots({ a: now[part].grip }, glass)[0], spots({ a: now[part].bite }, glass)[0]];
        for (const at of [grip, bite]) {
          expect(all.filter((o) => o.x !== at.x || o.y !== at.y).some((o) => onTop(at, o)), `${name} ${part}`).toBe(false);
          expect(inside(at, roomOf(glass))).toMatchObject({ x: expect.closeTo(at.x, 5), y: expect.closeTo(at.y, 5) });
        }
      }
    }
  });
});

describe('buttons that stand together', () => {
  it('are measured from one corner, so a bigger screen doesn’t pull them apart', () => {
    // A tall comb: its top would be nearer the middle of the screen than the bottom.
    const comb: Places = {
      down: { from: 'right bottom', x: 50, y: 50, size: 1.5, shape: 'hexagon-flat' },
      up: { from: 'right middle', x: 50, y: 39.25, size: 1.5, shape: 'hexagon-flat' },
      land: { from: 'left top', x: 20, y: 60, size: 1 },
    };
    const at = anchored(comb, PLUS);
    expect([at.down.from, at.up.from]).toEqual([at.down.from, at.down.from]);
    expect(at.land.from).toBe('left top');
    for (const id of ['down', 'up', 'land']) expect(pointOf(at[id], PLUS)).toEqual({ x: expect.closeTo(pointOf(comb[id], PLUS).x, 6), y: expect.closeTo(pointOf(comb[id], PLUS).y, 6) });
    const apart = (g: Glass): number => pointOf(at.down, g).y - pointOf(at.up, g).y;
    expect(apart(PAD)).toBeCloseTo(apart(PLUS), 6);
  });
});

describe('hexagons', () => {
  const room: Room = { left: 0, top: 0, right: 900, bottom: 430 };
  const flat = (x: number, y: number): Spot => ({ x, y, ...BUTTON['hexagon-flat'], shape: 'hexagon-flat' });
  const point = (x: number, y: number): Spot => ({ x, y, ...BUTTON.hexagon, shape: 'hexagon' });
  it('fit into each other’s corners, where boxes would not', () => {
    const a = point(400, 200), b = point(435.75, 261.92);
    expect(onTop(a, b)).toBe(false);
    expect(onTop({ ...a, shape: undefined }, { ...b, shape: undefined })).toBe(true);
    expect(onTop(a, point(433, 258))).toBe(true);
    // Circles roll closer than their boxes too.
    const round = (x: number, y: number): Spot => ({ x, y, w: 72, h: 72, shape: 'circle' });
    expect(onTop(round(0, 0), round(54, 54))).toBe(false);
    expect(onTop(round(0, 0), round(52, 52))).toBe(true);
  });
  it.each([['flat', flat], ['point', point]])('a %s one clicks into any of the six places round another', (_, make) => {
    const middle = make(400, 200), turn = make === flat ? 90 : 0;
    for (let i = 0; i < 6; i++) {
      const a = ((turn + i * 60) * Math.PI) / 180, x = 400 + 71.5 * Math.cos(a), y = 200 + 71.5 * Math.sin(a);
      const got = nested(make(x + 5, y - 6), [middle], room);
      expect(got).toMatchObject({ x: expect.closeTo(x, 1), y: expect.closeTo(y, 1) });
      // Taken, or too far away: it stays with the finger.
      expect(nested(make(x + 5, y - 6), [middle, make(x, y)], room)).toBeNull();
    }
    expect(nested(make(550, 200), [middle], room)).toBeNull();
  });
  it('keep their gap when all of them grow, and the corner they stand in', () => {
    const { up, down, land } = READY.find((d) => d.name === 'Small comb')!.air, comb = spots({ up, down, land }, PLUS), right = PLUS.wide - PLUS.right, bottom = PLUS.high - PLUS.bottom;
    for (const by of [0.5, 0.8, 1.4]) {
      const all = grown(comb, by, 1, 1);
      expect(right - Math.max(...all.map((s) => s.x + s.w / 2))).toBeCloseTo(11, 5);
      expect(bottom - Math.max(...all.map((s) => s.y + s.h / 2))).toBeCloseTo(12.25, 5);
      for (const [i, s] of all.entries()) for (const o of all.slice(i + 1)) {
        expect(onTop(s, o)).toBe(false);
        expect(onTop(s, o, 7)).toBe(true);
      }
    }
  });
});

it('starts everyone with Joshua’s own: three in a column in the air, two on the ground, each where the next will be', () => {
  expect(DEFAULT).toBe(READY[0]);
  const { ground: { fly, hop }, air: { up, down, land }, both: { stick } } = DEFAULT;
  expect([hop, fly]).toEqual([land, down]);
  expect([up.x, down.x, land.x]).toEqual([39, 39, 39]);
  expect(stick).toEqual({ from: 'left bottom', x: 75, y: 79, size: 0.75 });
});
