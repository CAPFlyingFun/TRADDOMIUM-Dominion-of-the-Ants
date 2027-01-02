import { describe, expect, it } from 'vitest';
import { BUTTON, PAD, pointOf, STICK_WIDE, whole, type Design, type Placement } from '../../src/game/controls/design';
import { findScreen, missingOf, SCREENS, screenOf, type Missing, type Screen } from '../../src/game/controls/devices';
import type { Glass } from '../../src/game/controls/glass';
import { barBox, boxOf, CHAT_ROUND, holeSpots, LEAST, middleOf, OTHER, PACES, placesFor, rowsOf, showsLow, SLOT, type Kit, type Usual, type UsualPlaces } from '../../src/game/controls/places';
import { inside, onTop, type Spot } from '../../src/game/controls/room';

const NOTHING: Design = { name: '', both: {}, ground: {}, air: {} };
const LOW: Design = { ...NOTHING, looks: { needs: { low: true } } };
const TOUCH: Kit = { wings: false }, WINGS: Kit = { wings: true }, FLIER: Kit = { wings: true, flier: true };
const SIDES = ['left', 'right'] as const;
const sized = SCREENS.filter((s) => s.wide !== undefined);
const glassOf = ({ wide = 1600, high = 900, inset = 0, home = 0 }: Screen): Glass => ({ wide, high, left: inset, right: inset, top: 0, bottom: home });
const missingIn = (s: Screen, side: 'left' | 'right'): Missing => missingOf(s, glassOf(s), side, s.inset ?? 0);
const PLUS = screenOf('iphone-15-plus')!;

/** Every piece of a mode as it lies on the glass. */
function all({ both, ...parts }: UsualPlaces, mode: 'ground' | 'air', glass: Glass, { wings, flier = false }: Kit, design: Design = NOTHING): (Spot & { id: string })[] {
  const at = (id: string, p: Placement, box?: { w: number; h: number }): Spot & { id: string } => ({ id, ...pointOf(p, whole(glass)), w: (box ?? BUTTON[p.shape ?? 'circle']).w * p.size, h: (box ?? BUTTON[p.shape ?? 'circle']).h * p.size, ...(box === undefined ? { shape: p.shape ?? 'circle' } : {}) });
  const boxes: Record<string, { w: number; h: number }> = { hotbar: barBox(rowsOf(design)), paces: PACES, needs: { w: 388, h: 34 }, growth: { w: 302, h: 18 }, place: { w: 150, h: 18 }, side: { w: 132, h: 40 } };
  return [
    ...Object.entries(both).map(([id, p]: [string, Usual]) => (id === 'stick' || id === 'chat' ? { ...at(id, p, id === 'chat' ? { w: CHAT_ROUND, h: CHAT_ROUND } : { w: STICK_WIDE, h: STICK_WIDE }), shape: 'circle' as const } : at(id, middleOf(p), p.edge ?? boxes[id]))),
    ...PAD[mode].filter((id) => !flier || !['sting', 'grab', 'hop'].includes(id)).filter((id) => wings || !['fly', 'up', 'land'].includes(id)).map((id) => at(id, parts[mode][id], boxOf(id))),
  ];
}

/** Portrait and plate lie on the edge of the bars by a point, as in his picture. */
const touching = (a: string, b: string): boolean => [a, b].sort().join() === 'needs,vitals';

function check(name: string, pieces: ReturnType<typeof all>, glass: Glass, { hole, round, above }: Missing): void {
  const room = { left: 0, top: 0, right: glass.wide, bottom: glass.high };
  for (const [i, s] of pieces.entries()) {
    const at = inside(s, room), says = `${name}: ${s.id}`;
    expect(Math.hypot(at.x - s.x, at.y - s.y), `${says} is on the glass`).toBeLessThan(0.1);
    for (const h of holeSpots(hole)) expect(onTop(s, h, 0.2), `${says} is clear of the camera`).toBe(false);
    for (const o of pieces.slice(i + 1)) if (!touching(s.id, o.id)) expect(onTop(s, o, 0.2), `${says} is clear of ${o.id}`).toBe(false);
    // The corners of the box itself, or for what is round or has a face in it, a good way in from there.
    const inset = s.shape === 'circle' ? (s.w / 2) * (1 - Math.SQRT1_2) : s.id === 'vitals' ? 11 : s.shape !== undefined ? s.w / 8 : ({ view: 12.6, menu: 12.6, map: 12, needs: 8, quests: 13, act: 22, more: 14.6, paces: 11.3 }[s.id] ?? 8) * (1 - Math.SQRT1_2);
    for (const right of [false, true]) for (const low of [false, true]) {
      const x = right ? glass.wide - (s.x + s.w / 2 - inset) : s.x - s.w / 2 + inset, y = low ? glass.high - (s.y + s.h / 2 - inset) : s.y - s.h / 2 + inset + above;
      if (x < round && y < round) expect(Math.hypot(round - x, round - y), `${says} isn’t cut by a corner`).toBeLessThanOrEqual(round + 0.1);
    }
  }
}

describe('on Joshua’s phone', () => {
  const glass = glassOf(PLUS), spots = (design: Design, side: 'left' | 'right' = 'left', kit = WINGS): Record<string, Spot> => Object.fromEntries(all(placesFor(design, glass, missingIn(PLUS, side), kit), 'ground', glass, kit, design).map((s) => [s.id, s]));
  it('is his picture: ten slots in the middle of the lower edge, the big buttons in an arc round Bite, the stick on the left, and how she is under her portrait', () => {
    const { bite, sting, grab, hop, hotbar, stick, act, vitals, needs, map, ...rest } = spots(NOTHING), free = pointOf(placesFor(NOTHING, glass, missingIn(PLUS, 'left'), WINGS).ground.grip, whole(glass)), slot = SLOT.w * (hotbar.w / barBox(rowsOf(NOTHING)).w);
    expect([hotbar.x, hotbar.y + hotbar.h / 2]).toEqual([expect.closeTo(466, 0), expect.closeTo(412, 0)]);
    expect([slot, hotbar.h].every((v) => v >= 44)).toBe(true);
    // Bite is the biggest, then Sting, and none is smaller than a thumb wants.
    expect([bite.w, sting.w, grab.w, hop.w].map(Math.round)).toEqual([96, 80, 64, 64]);
    expect(Object.keys(rest)).not.toContain('grip');
    const far = (s: Spot): number => Math.hypot(s.x - bite.x, s.y - bite.y);
    expect([sting, grab].every((s) => far(s) < 100)).toBe(true);
    // Carry and Hop go up from there, and Sting stands over Bite. Where Grip was up to v3.0.119 nothing stands: nothing has moved under her thumb for it.
    expect([free.x, free.y]).toEqual([932 - 149, 430 - 46]);
    for (const s of [bite, sting, grab, hop, hotbar, act]) expect(onTop(s, { ...free, w: 72, h: 72, shape: 'circle' }, 0.2)).toBe(false);
    expect(grab.y > hop.y && Math.abs(sting.x - bite.x) < 15 && sting.y < bite.y).toBe(true);
    // The pill is over the slots, on the side of that thumb.
    expect([act.h, act.x > 600, act.y + act.h / 2 < hotbar.y - hotbar.h / 2]).toEqual([44, true, true]);
    expect([stick.x < 110, stick.y > 300, needs.y > vitals.y, needs.x < 100, map.x > 780]).toEqual([true, true, true, true, true]);
  });
  it('is his picture of the dragonfly for whoever flies: the main deed in the middle, each of the others where nothing else ever is, and the slots where they always are', () => {
    const places = placesFor(NOTHING, glass, missingIn(PLUS, 'left'), FLIER), air = Object.fromEntries(all(places, 'air', glass, FLIER).map((s) => [s.id, s])), ground = Object.fromEntries(all(places, 'ground', glass, FLIER).map((s) => [s.id, s])), { bite, up, down, land, more, hotbar } = air, { fly } = ground;
    expect([bite, up, down, land, fly].map(({ w }) => Math.round(w))).toEqual([96, 70, 76, 70, 72]);
    expect([up.y < bite.y, bite.y < down.y, fly.x < bite.x, land.x < bite.x, fly.y < land.y, more.x > up.x, hotbar.w]).toEqual([true, true, true, true, true, true, spots(NOTHING).hotbar.w]);
    expect([ground.bite, ground.more]).toEqual([bite, more]);
    // Take off is nowhere near where Ascend comes to be under the same thumb.
    for (const s of [up, down, land, bite]) expect(onTop(fly, s, 0.2), 'id' in s ? String(s.id) : '').toBe(false);
  });
  it('keeps the arc whole when the camera comes to lie on that side, and moves it in', () => {
    const [left, right] = [spots(NOTHING), spots(NOTHING, 'right')], by = left.sting.x - right.sting.x;
    expect(by).toBeGreaterThan(20);
    for (const id of ['bite', 'sting', 'grab', 'hop', 'fly', 'more']) expect([left[id].x - right[id].x, left[id].y - right[id].y], id).toEqual([expect.closeTo(by, 1), expect.closeTo(0, 1)]);
    expect(right.hotbar.h).toBeGreaterThanOrEqual(44);
  });
  it('has the Standard from before to load, with how she is at the bottom, where he had put everything', () => {
    const now = placesFor(LOW, glass, missingIn(PLUS, 'left'), TOUCH), at = (id: string, p: Placement): (string | number)[] => {
      const { x, y } = pointOf(p, whole(glass));
      return [id, Math.round(x), Math.round(y), p.size];
    };
    // `dominion-hud-capflyingfun.json`, 2026-12-27, by their middles, points of 932 x 430.
    const his: Record<string, Placement> = {
      stick: { from: 'left bottom', x: 83.07, y: 86.7, size: 0.63 }, side: { from: 'left top', x: 112.78, y: 75.06, size: 0.85 }, place: { from: 'left top', x: 260.07, y: 33.77, size: 1 },
      quests: { from: 'right top', x: 229.44, y: 28.8, size: 1 }, map: { from: 'right top', x: 73.44, y: 117.02, size: 1 }, view: { from: 'right top', x: 99.9, y: 28.29, size: 1 },
    }, buttons: Record<string, Placement> = { bite: { from: 'right bottom', x: 166.25, y: 44.42, size: 1 }, hop: { from: 'right bottom', x: 54.33, y: 97.37, size: 1.1 } };
    expect(Object.keys(his).map((id) => at(id, middleOf(now.both[id])))).toEqual(Object.entries(his).map(([id, p]) => at(id, p)));
    expect(Object.keys(buttons).map((id) => at(id, now.ground[id]))).toEqual(Object.entries(buttons).map(([id, p]) => at(id, p)));
    const { needs, growth, hotbar } = spots(LOW);
    expect([needs.x, needs.y, needs.w, growth.y < needs.y, hotbar.y < growth.y, hotbar.h]).toEqual([expect.closeTo(512.3, 0), expect.closeTo(400, 0), 388, true, true, expect.closeTo(44, 1)]);
  });
  it('has room for a second pill beside the first', () => {
    const { act, ...rest } = spots(NOTHING), other: Spot = { x: act.x - (act.w + OTHER.w) / 2 - 6, y: act.y, ...OTHER };
    expect(Object.values(rest).filter((s) => onTop(s, other, 1))).toEqual([]);
  });
});

describe('once she has moved something herself', () => {
  const glass = glassOf(PLUS), missing = missingIn(PLUS, 'left'), kit = WINGS;
  it('nothing makes way for it any more, wherever she puts it', () => {
    const plain = placesFor(NOTHING, glass, missing, TOUCH), at = (id: string): Placement => middleOf(plain.both[id]);
    const heaped: Design = { ...NOTHING, free: true, both: { view: at('needs'), stick: at('hotbar'), needs: at('map'), quests: at('vitals'), compass: at('quests') }, ground: { bite: plain.ground.hop } };
    const now = placesFor(heaped, glass, missing, TOUCH);
    for (const id of Object.keys(plain.both)) if (!(id in heaped.both) && id !== 'chat') expect(now.both[id], id).toEqual(plain.both[id]);
    for (const id of ['hop', 'grip', 'act', 'more']) expect(now.ground[id], id).toEqual(plain.ground[id]);
  });
  it('Hop is still Down in the air, in one place with it, also where that was moved', () => {
    const hop: Placement = { from: 'right bottom', x: 90, y: 120, size: 1, shape: 'hexagon-flat' };
    for (const free of [undefined, true] as const) {
      expect(placesFor({ ...NOTHING, free, ground: { hop } }, glass, missing, kit).air.down, String(free)).toEqual(hop);
    }
  });
  it('a button she has moved on the ground is there in the air too, until she moves it there', () => {
    const bite: Placement = { from: 'right bottom', x: 300, y: 200, size: 1.2, shape: 'circle' }, inAir: Placement = { ...bite, x: 400 };
    expect(placesFor({ ...NOTHING, free: true, ground: { bite } }, glass, missing, kit).air.bite).toEqual(bite);
    expect(placesFor({ ...NOTHING, free: true, ground: { bite }, air: { bite: inAir } }, glass, missing, kit).ground.bite).not.toEqual(inAir);
  });
  it('but her wings’ button, which wasn’t there when she did, finds a free place', () => {
    const usual = placesFor(NOTHING, glass, missing, kit).ground.fly, moved = placesFor({ ...NOTHING, free: true, ground: { bite: usual } }, glass, missing, kit);
    expect(moved.ground.fly).not.toEqual(usual);
    expect(moved.air.up).toEqual(moved.ground.fly);
    expect(onTop({ ...pointOf(moved.ground.fly, whole(glass)), w: 60, h: 60, shape: 'circle' }, { ...pointOf(usual, whole(glass)), w: 60, h: 60, shape: 'circle' })).toBe(false);
    expect(placesFor({ ...NOTHING, free: true }, glass, missing, kit)).toEqual(placesFor(NOTHING, glass, missing, kit));
  });
});

describe('the chat’s button, which came when everybody had the rest as they like it', () => {
  const at = (p: Placement, glass: Glass): number[] => Object.values(pointOf(p, whole(glass))).map(Math.round), round = (p: Placement, glass: Glass): Spot => ({ ...pointOf(p, whole(glass)), w: CHAT_ROUND * p.size, h: CHAT_ROUND * p.size, shape: 'circle' });
  const SMALL = screenOf('iphone-se')!, put = (from: Placement['from'], x: number, y: number, size = 1): Placement => ({ from, x, y, size });
  it('stands at the left in the upper half, clear of everything, on his phone and on the smallest', () => {
    for (const s of [PLUS, SMALL]) for (const left of [undefined, true] as const) {
      const [x, y] = at(placesFor({ ...NOTHING, left }, glassOf(s), missingIn(s, 'left'), TOUCH).both.chat, glassOf(s));
      expect([x < 200, left === true || y < glassOf(s).high * 0.6], `${s.id} ${x} ${y}`).toEqual([true, true]);
    }
  });
  it('moves nothing, wherever it is: a design with it has everything else where one without it has it', () => {
    for (const s of [PLUS, SMALL]) for (const more of [{}, { left: true as const }, { looks: { needs: { low: true as const } } }, { free: true as const, both: { map: put('left top', 80, 120) } }, { both: { stick: put('left bottom', 150, 120, 0.9) }, ground: { hop: put('right bottom', 90, 120) } }]) {
      const glass = glassOf(s), missing = missingIn(s, 'left'), plain = { ...NOTHING, ...more } as Design, { both: { chat: _, ...both }, ...parts } = placesFor(plain, glass, missing, TOUCH);
      const { both: { chat: __, ...same }, ...theSame } = placesFor({ ...plain, both: { ...plain.both, chat: put('right bottom', 100, 100, 2) } }, glass, missing, TOUCH);
      expect([same, theSame]).toEqual([both, parts]);
    }
  });
  it('finds a free place in a layout from before it, whatever she has put where it would stand', () => {
    for (const s of [PLUS, SMALL]) for (const free of [undefined, true] as const) {
      const glass = glassOf(s), missing = missingIn(s, 'left'), hers = { map: put('left top', 80, 120), view: put('left top', 200, 110), quests: put('left middle', 90, 20) }, now = placesFor({ ...NOTHING, free, both: hers }, glass, missing, TOUCH), chat = round(now.both.chat, glass);
      const others = all({ ...now, both: { ...Object.fromEntries(Object.entries(now.both).filter(([id]) => id !== 'chat')), ...hers } }, 'ground', glass, TOUCH);
      const map: Spot = { ...pointOf(hers.map, whole(glass)), w: 130.4, h: 104.9 };
      for (const o of [...others.filter((o) => !(o.id in hers)), map]) expect(onTop(chat, o, 0.2), `${s.id} ${'id' in o ? String(o.id) : 'map'}`).toBe(false);
      expect(inside(chat, { left: 0, top: 0, right: glass.wide, bottom: glass.high })).toEqual(chat);
    }
  });
});

describe('every screen in the table, both ways round', () => {
  it.each(sized.flatMap((s) => SIDES.map((side) => [s.id, side] as const)))('%s, camera on the %s', (id, side) => {
    const s = screenOf(id)!;
    for (const left of [undefined, true] as const) for (const look of [{}, { upright: true as const }, { double: true as const }]) for (const low of [undefined, true] as const) for (const kit of [TOUCH, WINGS, FLIER]) {
      const glass = glassOf(s), missing = missingOf(s, glass, side, s.inset ?? 0), design: Design = { ...NOTHING, left, looks: { hotbar: look, ...(low && { needs: { low } }) } }, places = placesFor(design, glass, missing, kit);
      for (const mode of ['ground', 'air'] as const) check(`${id} ${side} ${JSON.stringify(design)} ${kit.wings ? 'wings' : ''} ${kit.flier ? 'flier' : ''} ${mode}`, all(places, mode, glass, kit, design), glass, missing);
      expect(places.both.hotbar.size, `${id} ${JSON.stringify(design)}: a slot is as big as a thumb wants it`).toBeGreaterThanOrEqual(LEAST - 0.004);
      expect(showsLow(design, glass.wide)).toBe(low === true && glass.wide >= 890);
    }
  });
});

describe('which screen it is', () => {
  const told = { wide: 430, high: 932, ratio: 3, ends: 59, fingers: true };
  it('is found by its size, how fine it is and what it takes off its ends, whichever way it is held', () => {
    expect(findScreen(told)?.id).toBe('iphone-15-plus');
    expect(findScreen({ ...told, wide: 932, high: 430 })?.id).toBe('iphone-15-plus');
    for (const s of sized) expect(findScreen({ wide: s.high!, high: s.wide!, ratio: s.ratio!, ends: s.inset ?? (s.hole === null ? 0 : 44), fingers: true })?.id).toBe(s.id);
  });
  it('is no iPhone when only the size is the same, and nothing known when it has a hole nobody told us of', () => {
    expect(findScreen({ ...told, ends: 0 })?.id).toBe('phone');
    expect(findScreen({ ...told, ratio: 2.625 })).toBeNull();
    expect(findScreen({ ...told, fingers: false })?.id).toBe('computer');
    // Of two of one size, the one that takes as much off its ends.
    expect([50, 44].map((ends) => findScreen({ wide: 375, high: 812, ratio: 3, ends, fingers: true })?.id)).toEqual(['iphone-13-mini', 'iphone-x']);
  });
  it('a phone that isn’t in the table keeps all of that free that it takes off its end, on the side of the camera', () => {
    const page = { wide: 900, high: 400 };
    expect(missingOf(null, page, 'left', 59).hole).toMatchObject({ left: 0, right: 59, top: 137, bottom: 263 });
    expect(missingOf(null, page, 'right', 40).hole).toMatchObject({ left: 860, right: 900 });
    expect(missingOf(null, page, 'left', 8)).toMatchObject({ hole: null, round: 0 });
    expect(missingOf(PLUS, { wide: 430, high: 932 }, 'left', 0).hole).toBeNull();
  });
  it('under a browser’s bars the camera is by so much higher on the page', () => {
    expect(missingOf(PLUS, { wide: 932, high: 380 }, 'left', 59, 50).hole).toMatchObject({ left: 11, right: 48, top: 102, bottom: 228 });
  });
});
