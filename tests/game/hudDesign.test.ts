import { describe, expect, it } from 'vitest';
import { anchored, BUTTON, designText, mirrored, oldPlaces, PAD, parseDesign, pointOf, READY, readDesign, renewed, whole, type Design, type Mode, type Placement, type Places, isLow, readWorn } from '../../src/game/controls/design';
import { NOTHING_MISSING } from '../../src/game/controls/devices';
import type { Glass } from '../../src/game/controls/glass';
import { placesFor } from '../../src/game/controls/places';
import { fileName } from '../../src/game/controls/Shelf';
import { grown, inside, nested, onTop, type Room, type Spot } from '../../src/game/controls/room';

/** Held sideways, with what the phone's edges take: an iPhone 15 Plus, a small one, an iPad. */
const PLUS: Glass = { wide: 932, high: 430, left: 59, right: 59, top: 0, bottom: 21 };
const SMALL: Glass = { wide: 667, high: 375, left: 0, right: 0, top: 0, bottom: 0 };
const TABLET: Glass = { wide: 1180, high: 820, left: 0, right: 0, top: 24, bottom: 20 };
const spots = (places: Places, glass: Glass): Spot[] => Object.values(places).map((p) => {
  const { w, h } = BUTTON[p.shape ?? 'circle'];
  return { ...pointOf(p, glass), w: w * p.size, h: h * p.size, shape: p.shape ?? 'circle' };
});
const roomOf = (g: Glass): Room => ({ left: g.left, top: g.top, right: g.wide - g.right, bottom: g.high - g.bottom });

const EACH = { buttons: 'each', slots: 5, wings: true } as const;
/** All the single buttons of a mode as she has them with this design: hers where she put them, and the rest where they go. */
const worn = (design: Design, glass: Glass, mode: Mode): Places => {
  const now = renewed(design, glass);
  return { ...placesFor(now, glass, NOTHING_MISSING, EACH)[mode], ...Object.fromEntries(Object.entries(now[mode]).filter(([id]) => PAD.each[mode].includes(id))) };
};
const near = (p: Placement, g: Glass): { x: number; y: number } => {
  const { x, y } = pointOf(p, g);
  return { x: expect.closeTo(x, 5) as number, y: expect.closeTo(y, 5) as number };
};

describe('the designs that come with the game', () => {
  it('fit on every phone with nothing on top of anything else', () => {
    for (const design of READY.each) for (const glass of [PLUS, SMALL, TABLET]) for (const mode of ['ground', 'air'] as const) {
      const all = spots(design[mode], glass);
      for (const [i, s] of all.entries()) {
        const at = inside(s, roomOf(glass));
        expect([at.x, at.y]).toEqual([expect.closeTo(s.x, 5), expect.closeTo(s.y, 5)]);
        for (const o of all.slice(i + 1)) expect(onTop(s, o)).toBe(false);
      }
    }
  });
  it('have every button in them, and names of their own', () => {
    for (const d of READY.each) for (const mode of ['ground', 'air'] as const) expect(Object.keys(d[mode]).sort()).toEqual([...PAD.each[mode]].sort());
    const all = [...new Set(Object.values(READY).flat().map((d) => d.name))];
    expect(all.sort()).toEqual(['Bars in the corner', 'Circles', 'Honeycomb', 'Left-handed', 'Small comb', 'Standard']);
  });
});

describe('a design as text', () => {
  const mine: Design = { name: 'Señor "Thumb"', left: true, looks: { hotbar: { opacity: 0.6, upright: true }, menu: { opacity: 0.25 } }, both: { menu: { from: 'middle top', x: -12.35, y: 30, size: 1.25 } }, ground: { hop: { from: 'left bottom', x: 40, y: 60, size: 0.5, shape: 'hexagon' } }, air: {} };
  it('comes back as it went, whole', () => {
    expect(parseDesign(designText(mine, PLUS))).toEqual(mine);
    expect(designText(mine, PLUS)).toContain('    "hop": { "from": "left bottom", "x": 40, "y": 60, "size": 0.5, "shape": "hexagon" }');
  });
  it('lets nothing through but places', () => {
    const got = parseDesign(`{"dominionHud":1,"name":"  a   very long name that goes on and on ","__proto__":{"x":1},
      "both":{"menu":{"from":"right top","x":-50,"y":1e9,"size":99,"shape":"hexagon","onclick":"x"},"stick":{"from":"up there","x":1,"y":1},"evil":{"from":"left top","x":1,"y":1},"constructor":{"from":"left top","x":1,"y":1}},
      "ground":{"hop":{"from":"right bottom","x":"5","y":5},"fly":{"from":"right bottom","x":5,"y":5,"shape":"star"}}}`);
    expect(got).toEqual({ name: 'a very long name that go', measure: 1, looks: { needs: { corner: true } }, both: { menu: { from: 'right top', x: 0, y: 4000, size: 2 } }, ground: { fly: { from: 'right bottom', x: 5, y: 5, size: 1 } }, air: {} });
  });
  it('and nothing about how a control looks but what there is to say', () => {
    const got = readDesign({ dominionHud: 3, left: 'yes', looks: { hotbar: { opacity: -3, upright: 'yes', bare: true, onclick: 'x' }, menu: { opacity: 1 }, evil: { opacity: 0.5 }, stick: null } });
    expect(got).toEqual({ name: '', looks: { hotbar: { opacity: 0.25, bare: true } }, both: {}, ground: {}, air: {} });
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

describe('how she is, in the corner up to v3.0.65 and at the bottom since', () => {
  const map = { from: 'left middle', x: 200, y: 0, size: 1 } as const, none = { both: {}, ground: {}, air: {} };
  const low = (d: Design | null): boolean => isLow(d!, 'hotbar');
  it('stays where it was in every design from before, but in one that had it at the bottom already', () => {
    for (const dominionHud of [1, 2]) for (const more of [{}, { both: { map } }, { looks: { map: { opacity: 0.5 } } }]) expect(low(readDesign({ dominionHud, name: 'mine', ...none, ...more }))).toBe(false);
    expect(readDesign({ dominionHud: 2, name: 'x', looks: { needs: { wide: true, opacity: 0.5 } }, ...none })).toEqual({ name: 'x', looks: { needs: { opacity: 0.5 } }, ...none });
    // And it says so when it goes out again.
    const mine = readDesign({ dominionHud: 2, name: 'mine', ...none, both: { map } })!;
    expect(parseDesign(designText(mine))).toEqual(mine);
  });
  it('is at the bottom for whoever wears the game’s own and has changed nothing, and stays for all who have', () => {
    const { both, ground, air } = READY.each[0];
    for (const plain of [{ name: '' }, { name: 'Standard' }, { name: 'Left-handed', left: true }, { name: '', looks: {} }]) for (const dominionHud of [1, 2]) expect(low(readWorn({ dominionHud, ...none, ...plain })), JSON.stringify(plain)).toBe(true);
    expect(low(readWorn({ dominionHud: 1, name: 'Standard', both, ground, air }))).toBe(true);
    for (const hers of [{ name: 'Mine' }, { name: '', both: { map } }, { name: 'Left-handed', left: true, ground: { hop: map } }, { name: '', looks: { needs: { opacity: 0.6 } } }, { name: '', looks: { hotbar: { bare: true } } }]) expect(low(readWorn({ dominionHud: 2, ...none, ...hers })), JSON.stringify(hers)).toBe(false);
    // From now on it is as she has it, moved or not.
    expect(low(readWorn({ dominionHud: 3, name: '', ...none, looks: { needs: { corner: true } } }))).toBe(false);
    expect(low(readWorn({ dominionHud: 3, name: 'Mine', ...none, both: { map } }))).toBe(true);
    expect(readWorn('x')).toBeNull();
  });
  it('is in the corner with a button for each thing, which have no hotbar to go with it', () => {
    expect(isLow({}, 'each')).toBe(false);
  });
});

describe('a layout from up to v3.0.56, measured from inside the phone’s own edges', () => {
  const old = (more: Partial<Design> = {}): Design => readDesign({ dominionHud: 1, name: 'mine', both: {}, ground: {}, air: {}, ...more })!;
  it('has every piece she moved where it was on the glass', () => {
    const hers = { ground: { hop: { from: 'right bottom', x: 180, y: 60, size: 1.4, shape: 'hexagon' }, bite: { from: 'left middle', x: 20, y: -10, size: 1 } }, both: { menu: { from: 'right top', x: 23, y: 33, size: 1 }, stick: { from: 'left bottom', x: 90, y: 100, size: 0.9 }, compass: { from: 'middle top', x: 40, y: 12, size: 1 } } } as Partial<Design>, now = renewed(old(hers), PLUS);
    expect(now.measure).toBeUndefined();
    for (const part of ['both', 'ground'] as const) for (const [id, p] of Object.entries(hers[part]!)) {
      expect(pointOf(now[part][id], whole(PLUS)), id).toEqual(near(p, PLUS));
      expect({ ...now[part][id], x: 0, y: 0 }).toEqual({ ...p, x: 0, y: 0 });
    }
    // Whatever goes out again says so, and is read as it is.
    expect(readDesign(JSON.parse(designText(now)))?.measure).toBeUndefined();
    expect(renewed(now, PLUS)).toEqual(now);
  });
  it('and nothing of what only stood where the game had put it then', () => {
    const { both, ground, air } = READY.each[0];
    expect(renewed(old({ both, ground, air }), PLUS)).toEqual({ name: 'mine', looks: { needs: { corner: true } }, both: {}, ground: {}, air: {} });
  });
  it('keeps the old places for whoever has a button for each thing', () => {
    for (const mode of ['ground', 'air'] as const) for (const [id, p] of Object.entries(READY.each[0][mode])) {
      expect(pointOf(oldPlaces(PLUS)[mode][id], whole(PLUS)), id).toEqual(near(p, PLUS));
      expect(pointOf(worn(old(), PLUS, mode)[id], whole(PLUS)), id).toEqual(near(p, PLUS));
    }
  });
  it('from before Eat, Travel, Bite and Grip were there loads in every design, and those have a free place', () => {
    const newer = ['eat', 'travel', 'bite', 'grip'], without = (of: Places): Places => Object.fromEntries(Object.entries(of).filter(([id]) => !newer.includes(id)));
    for (const { name, both, ground, air } of READY.each) for (const glass of [PLUS, SMALL, TABLET]) for (const mode of ['ground', 'air'] as const) {
      const now = worn(old({ both, ground: { ...without(ground), hop: { ...ground.eat, size: 1.3 } }, air: without(air) }), glass, mode), all = Object.entries(now);
      expect(all.map(([id]) => id).sort()).toEqual([...PAD.each[mode]].sort());
      for (const [id, p] of all.filter(([id]) => newer.includes(id))) {
        const [at] = spots({ [id]: p }, whole(glass)), rest = spots(Object.fromEntries(all.filter(([other]) => other !== id)), whole(glass));
        expect(rest.some((o) => onTop(at, o, 0.2)), `${name} ${mode} ${id} on ${glass.wide}`).toBe(false);
        expect(inside(at, roomOf(whole(glass)))).toMatchObject({ x: expect.closeTo(at.x, 3), y: expect.closeTo(at.y, 3) });
      }
    }
  });
});

describe('for the other hand', () => {
  it('what the thumbs have goes to the other side, and comes back as it was', () => {
    const mine: Design = { name: 'mine', both: { stick: { from: 'left bottom', x: 90, y: 100, size: 1 }, menu: { from: 'right top', x: 20, y: 20, size: 1 }, hotbar: { from: 'middle bottom', x: 40, y: 50, size: 1 } }, ground: { hop: { from: 'right bottom', x: 60, y: 70, size: 1, shape: 'circle' } }, air: {} }, left = mirrored(mine);
    expect(left).toMatchObject({ left: true, both: { stick: { from: 'right bottom', x: 90 }, menu: { from: 'right top', x: 20 }, hotbar: { x: -40 } }, ground: { hop: { from: 'left bottom', x: 60 } } });
    expect(mirrored(left)).toEqual(mine);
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
    expect(apart(TABLET)).toBeCloseTo(apart(PLUS), 6);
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
    const { up, down, land } = READY.each.find((d) => d.name === 'Small comb')!.air, comb = spots({ up, down, land }, PLUS), right = PLUS.wide - PLUS.right, bottom = PLUS.high - PLUS.bottom;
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

it('had, for single buttons, Joshua’s first own: three in a column in the air, two on the ground, each where the next will be', () => {
  const { ground: { fly, hop }, air: { up, down, land } } = READY.each[0];
  expect([hop, fly]).toEqual([land, down]);
  expect([up.x, down.x, land.x]).toEqual([39, 39, 39]);
});
