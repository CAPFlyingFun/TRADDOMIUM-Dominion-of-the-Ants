import { describe, expect, it } from 'vitest';
import { BUTTON, PAD, pointOf, STICK_WIDE, whole, type Design, type Placement } from '../../src/game/controls/design';
import { findScreen, missingOf, SCREENS, screenOf, type Missing, type Screen } from '../../src/game/controls/devices';
import type { Glass } from '../../src/game/controls/glass';
import { barBox, boxOf, holeSpots, middleOf, PACES, placesFor, type Kit, type Usual, type UsualPlaces } from '../../src/game/controls/places';
import { inside, onTop, type Spot } from '../../src/game/controls/room';

const NOTHING: Design = { name: '', both: {}, ground: {}, air: {} };
const CORNER: Design = { ...NOTHING, looks: { needs: { corner: true } } };
const TOUCH: Kit = { buttons: 'hotbar', slots: 5, wings: false };
const SIDES = ['left', 'right'] as const;
const sized = SCREENS.filter((s) => s.wide !== undefined);
const glassOf = ({ wide = 1600, high = 900, inset = 0, home = 0 }: Screen): Glass => ({ wide, high, left: inset, right: inset, top: 0, bottom: home });
const missingIn = (s: Screen, side: 'left' | 'right'): Missing => missingOf(s, glassOf(s), side, s.inset ?? 0);
const PLUS = screenOf('iphone-15-plus')!;

/** Every piece of a mode as it lies on the glass. */
function all({ both, ...parts }: UsualPlaces, mode: 'ground' | 'air', glass: Glass, { buttons, slots, wings }: Kit, upright = false): (Spot & { id: string })[] {
  const at = (id: string, p: Placement, box?: { w: number; h: number }): Spot & { id: string } => ({ id, ...pointOf(p, whole(glass)), w: (box ?? BUTTON[p.shape ?? 'circle']).w * p.size, h: (box ?? BUTTON[p.shape ?? 'circle']).h * p.size, ...(box === undefined ? { shape: p.shape ?? 'circle' } : {}) });
  const boxes: Record<string, { w: number; h: number }> = { hotbar: barBox(slots, upright), paces: PACES, needs: { w: 388, h: 34 }, growth: { w: 302, h: 18 } };
  return [
    ...Object.entries(both).map(([id, p]: [string, Usual]) => (id === 'stick' ? { ...at(id, p, { w: STICK_WIDE, h: STICK_WIDE }), shape: 'circle' as const } : at(id, middleOf(p), p.edge ?? boxes[id]))),
    ...PAD[buttons][mode].filter((id) => wings || !['fly', 'up', 'land'].includes(id)).map((id) => at(id, parts[mode][id], boxOf(id))),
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
    const inset = s.shape === 'circle' ? (s.w / 2) * (1 - Math.SQRT1_2) : s.id === 'vitals' ? 11 : s.shape !== undefined ? s.w / 8 : ({ view: 12.6, menu: 12.6, map: 12, needs: 8, quests: 13, act: 15, more: 14.6, paces: 11.3 }[s.id] ?? 8) * (1 - Math.SQRT1_2);
    for (const right of [false, true]) for (const low of [false, true]) {
      const x = right ? glass.wide - (s.x + s.w / 2 - inset) : s.x - s.w / 2 + inset, y = low ? glass.high - (s.y + s.h / 2 - inset) : s.y - s.h / 2 + inset + above;
      if (x < round && y < round) expect(Math.hypot(round - x, round - y), `${says} isn’t cut by a corner`).toBeLessThanOrEqual(round + 0.1);
    }
  }
}

describe('on Joshua’s phone', () => {
  const glass = glassOf(PLUS), box = (id: string, places: UsualPlaces): number[] => {
    const s = all(places, 'ground', glass, TOUCH).find((p) => p.id === id)!;
    return [s.x - s.w / 2, s.y - s.h / 2, s.w, s.h].map((v) => Math.round(v * 10) / 10);
  };
  it('how she is stands at the bottom, right under what she can do, and nothing else has moved for it', () => {
    const now = placesFor(NOTHING, glass, missingIn(PLUS, 'left'), TOUCH), was = placesFor(CORNER, glass, missingIn(PLUS, 'left'), TOUCH);
    expect(Object.fromEntries(['hotbar', 'growth', 'needs', 'paces'].map((id) => [id, box(id, now)]))).toEqual({ hotbar: [391.5, 317.5, 241.4, 43.5], growth: [361.3, 363, 302, 18], needs: [318.3, 383, 388, 34], paces: [188, 384.6, 128.4, 22.7] });
    for (const id of ['view', 'menu', 'map', 'quests', 'act', 'more', 'main', 'hop', 'stick', 'vitals']) expect(box(id, now), id).toEqual(box(id, was));
  });
  it('with that in the corner everything is as he measured it, held the way he holds it, but for the two pieces in the corners', () => {
    const now = placesFor(CORNER, glass, missingIn(PLUS, 'left'), TOUCH);
    expect(Object.fromEntries(['view', 'map', 'quests', 'act', 'more', 'hotbar', 'paces', 'stick'].map((id) => [id, box(id, now)]))).toEqual({
      view: [799, 8.6, 79.9, 25.2], map: [793, 41.3, 130.4, 104.9], quests: [776.3, 153.8, 149.1, 26.2], act: [771.8, 236, 87.4, 30.2], more: [880, 237, 38.9, 29.2], hotbar: [361.4, 351.4, 301.8, 54.4], paces: [188, 384.6, 128.4, 22.7], stick: [22.7, 261.2, 125.4, 125.4],
    });
    // By how much those two are shifted: the least that keeps the curve off them.
    const moved = (id: string, x: number, y: number): number[] => [now.both[id].x - x, now.both[id].y - y].map((v) => Math.round(v * 10) / 10);
    expect([moved('vitals', 10.1, 5), moved('menu', 8.6, 8.6), moved('needs', 10.1, 51.9)]).toMatchInlineSnapshot(`
      [
        [
          3.7,
          3.1,
        ],
        [
          4.5,
          4.5,
        ],
        [
          -0,
          2.7,
        ],
      ]
    `);
  });
  it('and turned round only what the camera would cover has moved', () => {
    const [left, right] = SIDES.map((side) => placesFor(NOTHING, glass, missingIn(PLUS, side), TOUCH));
    const differ = (part: 'both' | 'ground'): string[] => Object.keys(left[part]).filter((id) => JSON.stringify(left[part][id]) !== JSON.stringify(right[part][id]));
    expect([differ('both'), differ('ground')]).toMatchInlineSnapshot(`
      [
        [
          "quests",
        ],
        [
          "fly",
          "more",
        ],
      ]
    `);
  });
});

describe('every screen in the table, both ways round', () => {
  it.each(sized.flatMap((s) => SIDES.map((side) => [s.id, side] as const)))('%s, camera on the %s', (id, side) => {
    const s = screenOf(id)!, glass = glassOf(s), missing = missingIn(s, side);
    for (const wings of [false, true]) for (const left of [undefined, true] as const) for (const upright of [undefined, true] as const) for (const corner of [undefined, true] as const) {
      const kit = { ...TOUCH, wings }, places = placesFor({ ...NOTHING, left, looks: { ...(upright && { hotbar: { upright } }), ...(corner && { needs: { corner } }) } }, glass, missing, kit);
      for (const mode of ['ground', 'air'] as const) check(`${id} ${side}${wings ? ' wings' : ''}${left ? ' left-handed' : ''}${upright ? ' upright' : ''}${corner ? ' bars in the corner' : ''} ${mode}`, all(places, mode, glass, kit, upright), glass, missing);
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
