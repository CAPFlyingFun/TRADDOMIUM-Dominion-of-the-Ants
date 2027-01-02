import { describe, expect, it } from 'vitest';
import { brought, type Before } from '../../src/game/controls/bring';
import { anchored, BUTTON, designText, FREE, isPlain, mirrored, PAD, parseDesign, pointOf, READY, readDesign, renewed, WAS, whole, written, type Design, type Placement, type Places, isLow } from '../../src/game/controls/design';
import { missingOf, screenOf } from '../../src/game/controls/devices';
import type { Glass } from '../../src/game/controls/glass';
import { barBox, laidSpots, LEAST, placesFor, rowsOf } from '../../src/game/controls/places';
import { fileName } from '../../src/game/controls/Shelf';
import { grown, inside, nested, onTop, type Room, type Spot } from '../../src/game/controls/room';

/** Held sideways, with what the phone's edges take: an iPhone 15 Plus, a small one, an iPad. */
const PLUS: Glass = { wide: 932, high: 430, left: 59, right: 59, top: 0, bottom: 21 };
const TABLET: Glass = { wide: 1180, high: 820, left: 0, right: 0, top: 24, bottom: 20 };
const spots = (places: Places, glass: Glass): Spot[] => Object.values(places).map((p) => {
  const { w, h } = BUTTON[p.shape ?? 'circle'];
  return { ...pointOf(p, glass), w: w * p.size, h: h * p.size, shape: p.shape ?? 'circle' };
});
const near = (p: Placement, g: Glass): { x: number; y: number } => {
  const { x, y } = pointOf(p, g);
  return { x: expect.closeTo(x, 5) as number, y: expect.closeTo(y, 5) as number };
};
const NONE = { both: {}, ground: {}, air: {} } as const;

it('has ready-made ones, with names of their own', () => {
  expect(READY.map((d) => d.name)).toEqual(['Standard', 'Left-handed', 'Bars at the bottom']);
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
    expect(got).toEqual({ name: 'a very long name that go', old: true, measure: 1, both: { menu: { from: 'right top', x: 0, y: 4000, size: 2 } }, ground: { fly: { from: 'right bottom', x: 5, y: 5, size: 1 } }, air: {} });
  });
  it('and nothing about how a control looks but what there is to say', () => {
    const got = readDesign({ dominionHud: 4, left: 'yes', looks: { hotbar: { opacity: -3, upright: 'yes', bare: true, onclick: 'x' }, menu: { opacity: 1 }, evil: { opacity: 0.5 }, stick: null } });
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

describe('a design from before', () => {
  const map = { from: 'left middle', x: 200, y: 0, size: 1 } as const;
  it('says how she is stood in it: in the corner up to v3.0.65, at the bottom since, unless it says otherwise', () => {
    const low = (raw: object): boolean => isLow(readDesign({ name: 'mine', ...NONE, ...raw })!);
    expect([low({ dominionHud: 1 }), low({ dominionHud: 2 }), low({ dominionHud: 2, looks: { needs: { wide: true } } }), low({ dominionHud: 3 }), low({ dominionHud: 3, looks: { needs: { corner: true } } }), low({ dominionHud: 4 }), low({ dominionHud: 4, looks: { needs: { low: true } } })])
      .toEqual([false, false, true, true, false, false, true]);
  });
  it('goes out again as what it is, and comes back the same', () => {
    for (const raw of [{ dominionHud: 1, both: { map } }, { dominionHud: 2, looks: { needs: { wide: true, opacity: 0.5 } } }, { dominionHud: 3, ground: { main: map } }, { dominionHud: 3, looks: { needs: { corner: true } }, both: { map } }]) {
      const it_ = readDesign({ name: 'mine', ...NONE, ...raw })!;
      expect(it_.old).toBe(true);
      expect(parseDesign(designText(it_)), JSON.stringify(raw)).toEqual(it_.looks === undefined ? expect.objectContaining({ ...it_, both: it_.both }) : it_);
      expect(isLow(readDesign(written(it_))!)).toBe(isLow(it_));
    }
  });
  it('is nobody’s arrangement as long as nothing in it was moved and nothing looks different', () => {
    const plain = (raw: object): boolean => isPlain(readDesign({ name: '', ...NONE, ...raw })!);
    for (const raw of [{ dominionHud: 3 }, { dominionHud: 3, name: 'Bars in the corner', looks: { needs: { corner: true } } }, { dominionHud: 2, name: 'Left-handed', left: true }, { dominionHud: 1, name: 'Standard', ...WAS }]) expect(plain(raw), JSON.stringify(raw)).toBe(true);
    for (const raw of [{ dominionHud: 3, name: 'Mine' }, { dominionHud: 3, both: { map } }, { dominionHud: 3, looks: { hotbar: { bare: true } } }, { dominionHud: 1, ground: { hop: map } }]) expect(plain(raw), JSON.stringify(raw)).toBe(false);
  });
  it('measured from inside the phone’s own edges has every piece where it was on the glass, and nothing of what only stood where the game had it', () => {
    const hop = { from: 'right bottom', x: 180, y: 60, size: 1.4, shape: 'hexagon' } as const, now = renewed(readDesign({ dominionHud: 1, name: 'mine', ...NONE, both: { ...WAS.both, map }, ground: { ...WAS.ground, hop } })!, PLUS);
    expect([Object.keys(now.both), Object.keys(now.ground)]).toEqual([['map'], ['hop']]);
    expect(pointOf(now.ground.hop, whole(PLUS))).toEqual(near(hop, PLUS));
  });
});

describe('what she had made of her screen up to v3.0.110, brought along', () => {
  const screen = screenOf('iphone-15-plus')!, glass = whole(PLUS), at = (p: Placement): number[] => Object.values(pointOf(p, glass)).map((v) => Math.round(v));
  const PLACE = (from: Placement['from'], x: number, y: number, size = 1, shape?: Placement['shape']): Placement => ({ from, x, y, size, ...(shape && { shape }) });
  /** Joshua's own, `dominion-hud-capflyingfun.json` of 2026-12-27, as v3.0.110 keeps it. */
  const HIS = {
    dominionHud: 3, name: 'CAPFlyingFun', free: true,
    both: { stick: PLACE('left bottom', 83.07, 86.7, 0.63), side: PLACE('left top', 112.78, 75.06, 0.85), place: PLACE('left top', 260.07, 33.77), quests: PLACE('right top', 229.44, 28.8), map: PLACE('right top', 73.44, 117.02), view: PLACE('right top', 99.9, 28.29) },
    ground: { main: PLACE('right bottom', 166.25, 44.42, 1, 'hexagon-flat'), hop: PLACE('right bottom', 54.33, 97.37, 1.1, 'hexagon-flat'), act: PLACE('right middle', 71.78, -0.78) }, air: {},
  };
  const bring = (raw: object, before: Before = {}, wings = false, on: Glass = PLUS): Design => brought(readDesign({ name: '', ...NONE, ...raw })!, on, missingOf(on === PLUS ? screen : null, on, 'left', 59), { wings }, before);
  /** Everything a thumb presses: nothing lies on anything else, nor on what tells her something, and all of it is on the glass. */
  const isClear = (design: Design, says: string, wings = false, on: Glass = PLUS): void => {
    const missing = missingOf(on === PLUS ? screen : null, on, 'left', 59), all = laidSpots(design, placesFor(design, on, missing, { wings }), on, missing).filter(({ id }) => id !== FREE && (wings || !['fly', 'up', 'land'].includes(id)));
    const pressed = new Set([...PAD.ground, ...PAD.air, 'hotbar', 'stick']);
    // In the air everything stands where it stands on the ground, unless she has moved it there.
    for (const [i, a] of all.entries()) {
      if (!pressed.has(a.id)) continue;
      const on_ = inside(a, { left: 0, top: 0, right: on.wide, bottom: on.high });
      expect(Math.hypot(on_.x - a.x, on_.y - a.y), `${says}: ${a.id} is on the glass`).toBeLessThan(0.2);
      for (const [k, b] of all.entries()) {
        const twins = { up: 'fly', down: 'hop' } as Record<string, string>, name = (id: string): string => twins[id] ?? id;
        if (k === i || name(a.id) === name(b.id) || (b.id === 'chat') || (a.id === 'paces')) continue;
        expect(onTop(a, b, 0), `${says}: ${a.id} is clear of ${b.id}`).toBe(false);
      }
    }
    expect(JSON.stringify(design), says).not.toContain('grip');
    for (const id of ['bite', 'sting', 'grab', 'hop']) expect((design.ground[id] ?? { size: 1 }).size * BUTTON.circle.w, `${says}: ${id} is big enough`).toBeGreaterThanOrEqual(43.9);
    const bar = design.both.hotbar;
    if (bar !== undefined) expect(bar.size).toBeGreaterThanOrEqual(LEAST - 0.004);
  };

  it('nothing moved: she has the new Standard, for the same hand', () => {
    expect(bring({ dominionHud: 3 })).toEqual({ name: '', ...NONE });
    expect(bring({ dominionHud: 3, name: 'Left-handed', left: true })).toEqual({ name: '', left: true, ...NONE });
    expect(bring({ dominionHud: 1, ...WAS })).toEqual({ name: '', ...NONE });
  });

  it('Joshua’s own: everything he put somewhere stands there, Bite where the big button was, and the new ones are round it', () => {
    const now = bring(HIS);
    expect(now.name).toBe('CAPFlyingFun');
    for (const [id, p] of Object.entries(HIS.both)) expect(at(now.both[id]), id).toEqual(at(p));
    expect([now.ground.bite, now.ground.hop, now.ground.act].map(at)).toEqual([HIS.ground.main, HIS.ground.hop, HIS.ground.act].map(at));
    expect(isLow(now)).toBe(true);
    // They look like his: the same comb.
    expect(['sting', 'grab'].map((id) => now.ground[id].shape)).toEqual(['hexagon-flat', 'hexagon-flat']);
    for (const id of ['sting', 'grab']) expect(Math.hypot(at(now.ground[id])[0] - at(now.ground.bite)[0], at(now.ground[id])[1] - at(now.ground.bite)[1]), id).toBeLessThan(230);
    isClear(now, 'Joshua’s');
    isClear(bring(HIS, {}, true), 'Joshua’s with wings', true);
  });

  it('a left-hander’s: all of it on her side', () => {
    const main = PLACE('left bottom', 150, 60, 1.2), hop = PLACE('left bottom', 60, 110), now = bring({ dominionHud: 3, name: 'Lefty', left: true, free: true, both: { stick: PLACE('right bottom', 100, 100, 0.7) }, ground: { main, hop } });
    expect([now.left, at(now.ground.bite), at(now.ground.hop), at(now.both.stick)]).toEqual([true, at(main), at(hop), [832, 330]]);
    for (const id of ['sting', 'grab']) expect(at(now.ground[id])[0], id).toBeLessThan(466);
    isClear(now, 'left-hander’s');
  });

  it('with a button for each thing: those that are still there stay, and what is before her is where Eat was', () => {
    const bite = PLACE('right bottom', 300, 60, 1.3), eat = PLACE('right bottom', 120, 200), now = bring({ dominionHud: 1, name: 'Mine', ground: { bite, eat } }, { each: true }), then = (p: Placement): number[] => Object.values(pointOf(p, PLUS)).map(Math.round);
    expect([at(now.ground.bite), at(now.ground.act)]).toEqual([then(bite), then(eat)]);
    // Those she hadn't moved stay where she knows them.
    for (const id of ['grab', 'hop']) expect(at(now.ground[id]), id).toEqual(then(WAS.ground[id]));
    expect(Object.keys(now.ground)).not.toContain('rest');
    expect(now.ground.sting).toBeDefined();
  });

  it('with the bar upright, or somewhere of her own: it stays there, with ten slots that a thumb can hit', () => {
    const upright = bring({ dominionHud: 3, free: true, looks: { hotbar: { upright: true } }, both: { hotbar: PLACE('left middle', 330, 0) } });
    expect(rowsOf(upright)).toEqual({ across: 2, down: 5 });
    expect(Math.abs(at(upright.both.hotbar)[0] - 330)).toBeLessThan(70);
    isClear(upright, 'upright');
    const high = bring({ dominionHud: 3, free: true, both: { hotbar: PLACE('middle middle', 0, -20, 1.2) } });
    expect(Math.hypot(at(high.both.hotbar)[0] - 466, at(high.both.hotbar)[1] - 195)).toBeLessThan(80);
    isClear(high, 'high');
    // Where ten in a row have no room they lie in two rows.
    const corner = bring({ dominionHud: 3, free: true, both: { hotbar: PLACE('left bottom', 170, 200) } }), box = barBox(rowsOf(corner));
    expect(box.w * corner.both.hotbar.size).toBeLessThan(700);
    isClear(corner, 'in a corner');
  });

  it('what she had on the big button keeps its place if it has a button now, and Bite has the next free one', () => {
    const main = PLACE('right bottom', 100, 100, 1.2), now = bring({ dominionHud: 3, free: true, ground: { main } }, { main: 'sting' });
    expect(at(now.ground.sting)).toEqual(at(main));
    expect(now.ground.bite).toBeDefined();
    expect(at(now.ground.bite)).not.toEqual(at(main));
    isClear(now, 'sting on the big one');
    // Something that lies in a slot now leaves its place to Bite.
    expect(at(bring({ dominionHud: 3, free: true, ground: { main } }, { main: 'sense' }).ground.bite)).toEqual(at(main));
  });

  it('on any glass, and from before anything made way for nothing', () => {
    for (const on of [PLUS, { ...PLUS, wide: 844, high: 390 }, TABLET]) for (const free of [undefined, true]) for (const wings of [false, true]) isClear(bring({ dominionHud: 3, free, ground: { hop: PLACE('right bottom', 70, 90) }, both: { map: PLACE('right top', 80, 100) } }, {}, wings, on), `${on.wide} ${String(free)} ${String(wings)}`, wings, on);
  });

  it('how clearly the big button was to be seen goes to Bite', () => {
    expect(bring({ dominionHud: 3, looks: { main: { opacity: 0.5 }, hotbar: { bare: true }, rest: { opacity: 0.4 } } }).looks).toEqual({ bite: { opacity: 0.5 }, hotbar: { bare: true }, needs: { low: true } });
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
    const flat = (x: number, y: number): Placement => ({ from: 'right bottom', x, y, size: 1, shape: 'hexagon-flat' }), up = flat(50, 117.5), down = flat(50, 46), land = flat(112, 81.75), comb = spots({ up, down, land }, PLUS), right = PLUS.wide - PLUS.right, bottom = PLUS.high - PLUS.bottom;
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
