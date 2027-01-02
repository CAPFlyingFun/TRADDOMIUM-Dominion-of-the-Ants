/**
 * WHERE EVERY PIECE OF THE SCREEN STANDS THAT NOBODY HAS MOVED, in points. There are two pictures of it, and one that can be loaded. All of it is for a phone held sideways: the game is played no other way (Joshua, 2026-12-31).
 *
 *   STANDARD   Joshua's and ChatGPT's of 2026-12-31: who and how she is in the upper left, the stick under that, ten slots in the middle of the lower edge, and round the right thumb the big buttons in an arc about the biggest of them, Bite.
 *              It was drawn for an iPhone 15 Plus, 932 x 430. On a smaller phone what the thumbs have is as much smaller, but no slot is ever too small for a thumb (`LEAST`)
 *   SMALL      where ten slots and the buttons don't fit beside each other the buttons stand over the slots, closer together
 *   AT THE BOTTOM   how she is stands there in one wide block (`isLow`): the Standard from v3.0.66 to v3.0.110, from the layout Joshua made in the game (2026-12-27). Only where the glass is wide enough for it (`HIS_LEAST`)
 *
 * What is at the top is his as well (2026-12-26 and -27): the sizes, and how far each is from the edge or the corner it belongs to.
 *
 * THE CHAT'S BUTTON came when everybody had the rest as they like it (v3.0.90), so it is laid last and nothing makes way for it: it takes a free place.
 *
 * All of the glass counts. Only where the camera looks out and beyond the round corners there is none (`devices.ts`), and what would stand there, or where she
 * has put something else, moves out by as little as it takes.
 *
 * Pure.
 */
import { across, BUTTON, FREE, cornerOf, isLow, measured, mirrored, LAID, pointOf, STICK_WIDE, THUMBS, whole, type Corner, type Design, type Mode, type Placement, type Places } from './design';
import type { Missing } from './devices';
import type { Glass } from './glass';
import { freeSpot, inside, onTop, type Room, type Spot } from './room';

export interface Box {
  readonly w: number;
  readonly h: number;
}

/** A slot of the hotbar and the gap between two. */
export const SLOT: Box = { w: 56.6, h: 54.4 }, GAP = 4.7;
/** What isn't a circle or a hexagon, at size 1. `OTHER` is the second pill that may stand beside `act`. */
export const ACT: Box = { w: 124, h: 44 }, OTHER: Box = { w: 104, h: 44 }, MORE: Box = { w: 38.9, h: 29.2 }, PACES: Box = { w: 128.4, h: 22.7 };

/** How the ten slots lie: in one row, in two, or in two columns. */
export interface Rows {
  readonly across: number;
  readonly down: number;
}
export const rowsOf = ({ looks }: Pick<Design, 'looks'>): Rows => (looks?.hotbar?.upright === true ? { across: 2, down: 5 } : looks?.hotbar?.double === true ? { across: 5, down: 2 } : { across: 10, down: 1 });
export const barBox = ({ across: a, down: d }: Rows): Box => ({ w: a * (SLOT.w + GAP) - GAP, h: d * (SLOT.h + GAP) - GAP });
export const boxOf = (id: string): Box | undefined => ({ act: ACT, more: MORE } as Readonly<Record<string, Box>>)[id];
/** A bar smaller than this has slots that are too small for a thumb, 44 points high. */
export const LEAST = 44 / SLOT.h;

/** What only says something, by the corner it stands in: from there to its near edges, how big it is, and how round. */
interface Said extends Box {
  readonly from: 'left top' | 'right top';
  readonly x: number;
  readonly y: number;
  readonly round: number;
}
type Texts = Readonly<Record<string, Said>>;
const SAID: Texts = Object.freeze({
  vitals: { from: 'left top', x: 10.1, y: 5, w: 162.2, h: 47.9, round: 0 },
  needs: { from: 'left top', x: 10.1, y: 51.9, w: 132.4, h: 86.2, round: 8 },
  view: { from: 'right top', x: 53.1, y: 8.6, w: 79.9, h: 25.2, round: 12.6 },
  menu: { from: 'right top', x: 8.6, y: 8.6, w: 35.9, h: 25.2, round: 12.6 },
  map: { from: 'right top', x: 8.6, y: 41.3, w: 130.4, h: 104.9, round: 12 },
  quests: { from: 'right top', x: 6.6, y: 153.8, w: 149.1, h: 26.2, round: 13 },
  // Her growth (v3.0.65) goes on where her name plate ends, as high as that is.
  growth: { from: 'left top', x: 177.3, y: 10.6, w: 150, h: 36.8, round: 8 },
});
/** As he has them himself: what she is at stands in one line with the compass, and where there is no room for that, beside the map. */
const HIS_SAID: Texts = Object.freeze({ ...SAID, view: { ...SAID.view, x: 59.95, y: 15.69 }, map: { ...SAID.map, x: 8.24, y: 64.57 }, quests: { ...SAID.quests, x: 154.89, y: 15.7 } });
/** On a small phone the buttons come up to right under the map, and what she is at stands beside that. */
const SMALL_SAID: Texts = Object.freeze({ ...SAID, quests: { ...SAID.quests, x: 146.6, y: 88 } });

/** As wide as the line of a quest is, as a rule: wider than its piece, and away from the edge. */
const QUEST_LINE = 171;
/** From her portrait's piece to it: `x` from the one's right edge, `y` from the upper one. */
const BY_PLATE = { x: 5, y: 5.6 } as const;
/** Of her portrait, a hexagon, only its corners come near the edge: from the corner of its piece. */
const PORTRAIT = [[0, 11.98], [22.25, 0], [0, 35.93]] as const;
/** What stands where the style sheet has it, as big as it is about, for whoever has put one of these down where something else is. */
const LOOSE: Readonly<Record<string, Box>> = { compass: { w: 237, h: 52 }, place: { w: 150, h: 18 }, alert: { w: 220, h: 34 }, side: { w: 132, h: 40 } };

/** The chat's button, as big across as it is drawn, points. Its number may stand a little beyond its edge, so it keeps `beyond` more to itself. */
export const CHAT_ROUND = 38;
const BEYOND = 8;
/** What the style sheet has under her portrait or under her bars when a blow has left something with her, and where it puts what the game has to say of itself. */
const AILS = { apart: 5, w: 170, h: 22 }, SIDE_AT = { left: 10, more: 4, top: 145 };

/**
 * HOW SHE IS, AT THE BOTTOM (`isLow`), in the middle of the lower edge: health and stamina under one another, food and water in a circle to either side of them, her
 * growth right over that, and over all of it what she can do, a little smaller. So much is between two of them.
 */
const LOW: Readonly<Record<'needs' | 'growth', Box>> = { needs: { w: 388, h: 34 }, growth: { w: 302, h: 18 } };
const LOW_AT = 30, LOW_APART = 2, LOW_BAR = LEAST;

/** By the middles, for the right hand: from the right and from the bottom, and points across. */
type Ring = Readonly<Record<string, readonly [number, number, number]>>;
/** The arc round Bite: Sting over it at the edge, beside it the free place where Grip was (`FREE` in `design.ts`), Carry and Hop on the way up. With wings Fly is the next one in, and in the air, over that, what lands her. */
const ARC: Ring = { bite: [62, 62, 96], sting: [52, 156, 80], grip: [149, 46, 72], grab: [132, 122, 64], hop: [120, 198, 64], fly: [192, 168, 60], land: [176, 234, 60] };
/** The same on a small phone, over the slots. */
const SMALL_ARC: Ring = { bite: [50, 98, 80], sting: [45, 177, 68], grip: [124, 92, 60], grab: [112, 153, 56], hop: [172, 137, 56], fly: [172, 196, 54], land: [231, 170, 54] };
/**
 * ONE THAT FLIES, whatever it is (Joshua's and ChatGPT's picture of the dragonfly, 2026-12-31): its main deed in the middle, and round that Ascend over it, Descend under it, Take off to the upper left and Land to the lower left. A place is for that one thing
 * only, and empty while it can't be done: what the thumb has learned on a fly is so on a dragonfly. The Flyer ant has more in her jaws than all of them, and keeps the arc.
 */
const FLYING: Ring = { ...ARC, bite: [62, 148, 96], up: [98, 228, 70], down: [66, 53, 76], fly: [166, 196, 72], land: [148, 119, 70] };
const SMALL_FLYING: Ring = { ...SMALL_ARC, bite: [50, 164, 80], up: [122, 184, 58], down: [44, 92, 60], fly: [176, 140, 58], land: [118, 110, 58] };
const MORE_AT = [34, 226] as const, SMALL_MORE = [112, 205] as const, FLYING_MORE = [34, 226] as const, SMALL_FLYING_MORE = [180, 192] as const;
/** The stick beside them: its middle from the left and from the bottom, and its size. */
const STICK = { x: 96, y: 96, size: 0.7 } as const;
/** What the picture was drawn for, and the least it is made smaller by the glass. */
const DRAWN = { wide: 932, high: 430, least: 0.8 } as const;
/** Between the slots and what stands beside them; from them to the lower edge; and to the line over them with the pill and her speed in it. */
const ASIDE = 7, UNDER = 18, SMALL_UNDER = 8, OVER = 6;
/** The slots at their biggest. */
const BAR = 0.9;

const at = (from: Corner, x: number, y: number, size: number): Placement => ({ from, x, y, size });
const ringOf = (ring: Ring, k: number, right = 0, up = 0): Record<string, Placement> => Object.fromEntries(Object.entries(ring).map(([id, [x, y, round]]) => [id, { ...at('right bottom', x * k + right, y * k + up, (round * k) / BUTTON.circle.w), shape: 'circle' as const }]));

/** And where he has it with the bars at the bottom, by the middles too: a comb. */
const FLAT = 'hexagon-flat';
const comb = (x: number, y: number, size = 1.1): Placement => ({ from: 'right bottom', x, y, size, shape: FLAT });
const HIS_THUMB: Readonly<Record<string, Placement>> = Object.freeze({
  stick: at('left bottom', 83.07, 86.7, 0.63), paces: at('middle bottom', -213.8, 34.05, 1), hotbar: at('middle bottom', 46.25, 51.4, 1),
  bite: comb(166.25, 44.42, 1), hop: comb(54.33, 97.37), fly: comb(122.14, 136.5), sting: comb(54.33, 175.62), grip: comb(203, 111, 0.85), grab: comb(189.9, 175.62, 0.95), land: comb(122.14, 208.2, 0.9),
  act: at('middle bottom', 175, 139, 1), more: at('right bottom', 32.6, 232, 1),
});
/** On a glass narrower than this there is no room beside the bars for the buttons, and she has them under her portrait whatever she says. */
const HIS_LEAST = 890;
export const showsLow = (design: Pick<Design, 'looks'>, wide: number): boolean => isLow(design) && wide >= HIS_LEAST;
/** What stands in the middle of the upper edge or at the side of it for the others: with him place and time are beside her name, and how fast the game runs under it. */
const HIS_LOOSE: Readonly<Record<'place' | 'side', Placement>> = Object.freeze({ place: at('left top', 260.07, 33.77, 1), side: at('left top', 112.78, 75.06, 0.85) });

/** A design's places are to a hundredth of a point. Two pieces keep this between them where one has to make way, what only says something less, and so far they are inside a round corner. */
const APART = 4, TOUCHING = 0.6, IN_CURVE = 1;

export interface Kit {
  /** Her wings carry her. */
  readonly wings: boolean;
  /** She plays with a keyboard: there is nothing for thumbs, and nothing to make room for. */
  readonly keys?: boolean;
  /** It is one that flies, and has its buttons where all of those have them (`FLYING`). Left out: an ant's. */
  readonly flier?: boolean;
  /** She is grown: there is no bar for that any more, and nothing to keep free for it. */
  readonly grown?: boolean;
}

/** The middle of a piece, whichever way it is held. */
export const middleOf = ({ from, x, y, size, edge }: Usual): Placement => ({ from, x: x + (edge?.w ?? 0) / 2, y: y + (edge?.h ?? 0) / 2, size });
/** A place, and whether it is held by the edges it is measured from and not by its middle: it may grow away from them. */
export interface Usual extends Placement {
  readonly edge?: Box;
}
export interface UsualPlaces {
  readonly both: Readonly<Record<string, Usual>>;
  readonly ground: Places;
  readonly air: Places;
}

/** One of the pictures, worked out for this glass. */
interface Picture {
  readonly thumb: Readonly<Record<string, Placement>>;
  readonly texts: Texts;
  readonly isHis: boolean;
  readonly isSmall: boolean;
}

/** Whichever picture this glass has room for, as big as it goes there. */
function pictureFor(design: Design, edges: Glass, { hole }: Missing, { keys, flier = false }: Kit): Picture {
  const arc = flier ? FLYING : ARC, [moreX, moreY] = flier ? FLYING_MORE : MORE_AT;
  const { wide, high } = edges, rows = rowsOf(design), bar = barBox(rows), isUpright = rows.across === 2;
  const over = (size: number, y: number, right: number, left: number): Pick<Record<string, Placement>, string> => {
    const top = y + (bar.h * size) / 2 + OVER;
    return { act: at('right bottom', wide - right + ACT.w / 2, top + ACT.h / 2, 1), paces: at('left bottom', left + PACES.w / 2, top + PACES.h / 2 + 2, 1) };
  };
  if (showsLow(design, wide)) return { thumb: keys === true ? { ...HIS_THUMB, act: at('middle bottom', 175, 146, 1) } : HIS_THUMB, texts: HIS_SAID, isHis: true, isSmall: false };
  // The camera is on the right: all of the arc moves in from it, so that it stays one.
  const depth = hole !== null && hole.right > wide / 2 ? wide - hole.left : 0, inward = (ring: Ring, k: number): number => (depth === 0 ? 0 : Math.max(0, depth + APART + ring.sting[2] * k * 0.5 - ring.sting[0] * k));
  const k = Math.max(DRAWN.least, Math.min(1, wide / DRAWN.wide, high / DRAWN.high)), right = inward(ARC, k), left = (STICK.x + STICK.size * STICK_WIDE * 0.5) * k + ASIDE, end = wide - (ARC.grip[0] + ARC.grip[2] / 2) * k - right - ASIDE, fits = keys === true ? 1 : (end - left) / bar.w;
  if (keys === true || isUpright || fits >= LEAST - 0.002) {
    const size = keys === true ? 1 : isUpright ? Math.max(LEAST, Math.min(k, 0.95)) : Math.max(LEAST - 0.002, Math.min(BAR * k, fits)), half = (bar.w * size) / 2, x = keys === true ? wide / 2 : Math.max(left + half, Math.min(end - half, wide / 2)), y = UNDER + (bar.h * size) / 2;
    return {
      thumb: {
        ...ringOf(arc, k, right), more: at('right bottom', moreX * k + right, moreY * k, 1), stick: at('left bottom', STICK.x * k, STICK.y * k, STICK.size * k),
        ...(isUpright ? { hotbar: at('right middle', 290 * k + right, 0, size), act: at('middle bottom', 0, 42, 1), paces: at('middle bottom', -146, 32, 1) } : { hotbar: at('middle bottom', x - wide / 2, y, size), ...over(size, y, x + half, x - half) }),
        ...(keys === true && !isUpright ? { paces: at('middle bottom', -(bar.w + PACES.w) / 2 - 14, 34, 1) } : {}),
      },
      texts: HIS_SAID, isHis: false, isSmall: false,
    };
  }
  const size = Math.min(BAR, Math.max(LEAST, (wide - 40) / bar.w > LEAST ? LEAST : (wide - 16) / bar.w)), y = SMALL_UNDER + (bar.h * size) / 2, by = inward(SMALL_ARC, 1);
  return {
    thumb: { ...ringOf(flier ? SMALL_FLYING : SMALL_ARC, 1, by), more: at('right bottom', (flier ? SMALL_FLYING_MORE : SMALL_MORE)[0] + by, (flier ? SMALL_FLYING_MORE : SMALL_MORE)[1], 1), stick: at('left bottom', 64, 118, 0.56), hotbar: at('middle bottom', 0, y, size), act: at('right bottom', 220 + by, y + (bar.h * size) / 2 + OVER + ACT.h / 2, 1), paces: at('left bottom', 194, y + (bar.h * size) / 2 + OVER + PACES.h / 2, 1) },
    texts: SMALL_SAID, isHis: false, isSmall: true,
  };
}

/** How far this has to come in from the corner it stands in so that the curve doesn't cut it, x and y alike pointing inward. */
export function outOfCurve({ x, y, w, h, round: own }: Omit<Said, 'from'>, round: number, corners: readonly (readonly [number, number])[] = [[own, own]]): readonly [number, number] {
  let over = 0, way: readonly [number, number] = [0, 0];
  if (round <= 0 || x > round || y > round || w <= 0 || h <= 0) return way;
  for (const [cx, cy] of corners) {
    const dx = round - x - cx, dy = round - y - cy, far = Math.hypot(dx, dy), out = far + own + IN_CURVE - round;
    if (dx <= 0 || dy <= 0 || out <= over) continue;
    over = out;
    way = [(dx / far) * out, (dy / far) * out];
  }
  return way;
}

/** The same for her portrait, and only to the side. */
function toTheSide({ x, y }: Omit<Said, 'from'>, round: number): number {
  return Math.max(0, ...PORTRAIT.map(([cx, cy]) => (y + cy >= round ? 0 : round - Math.sqrt(Math.max(0, (round - IN_CURVE) ** 2 - (round - y - cy) ** 2)) - x - cx)));
}

/** The nearest free place, straight to one side if there is one. */
export function aside(want: Spot, others: readonly Spot[], room: Room, apart = APART, round = 0): Spot {
  /** Too far into a corner of the room for the curve there. What is round itself fits farther into it. */
  const isCut = ({ x, y, w, h, shape }: Spot): boolean => {
    const own = shape === 'circle' ? w / 2 : 0, dx = round - Math.min(x - w / 2 - room.left, room.right - x - w / 2) - own, dy = round - (room.bottom - y - h / 2) - own;
    return dx > 0 && dy > 0 && Math.hypot(dx, dy) + own > round;
  };
  const isFree = (s: Spot): boolean => {
    const at = inside(s, room);
    return !isCut(s) && Math.abs(at.x - s.x) < 0.05 && Math.abs(at.y - s.y) < 0.05 && !others.some((o) => onTop(s, o, 0.5));
  };
  if (isFree(want)) return want;
  const tries: Spot[] = others.filter((o) => onTop(want, o, 0.5)).flatMap((o) => {
    const x = (o.w + want.w) / 2 + apart, y = (o.h + want.h) / 2 + apart;
    return [{ ...want, x: o.x - x }, { ...want, x: o.x + x }, { ...want, y: o.y - y }, { ...want, y: o.y + y }];
  }).filter(isFree);
  const far = (s: Spot): number => Math.hypot(s.x - want.x, s.y - want.y), corner = { y: room.bottom, w: round, h: round }, free = freeSpot(want, round === 0 ? others : [...others, { ...corner, x: room.left }, { ...corner, x: room.right }], room);
  if (free !== null) tries.push(free);
  return tries.sort((a, b) => far(a) - far(b))[0] ?? inside(want, room);
}

/** What the camera looks out of. One that is known to the point has round ends, and there a round piece may stand close to it. */
export function holeSpots(hole: Missing['hole']): Spot[] {
  if (hole === null) return [];
  const { left, top, right, bottom, pill } = hole, x = (left + right) / 2, w = right - left;
  if (!pill) return [{ x, y: (top + bottom) / 2, w, h: bottom - top }];
  const end = (y: number): Spot => ({ x, y, w, h: w, shape: 'circle' });
  return [{ x, y: (top + bottom) / 2, w, h: bottom - top - w }, end(top + w / 2), end(bottom - w / 2)];
}

/** Where everything goes that this design says nothing about. `design`: one of today's (`bring.ts`). */
export function placesFor(design: Design, edges: Glass, missing: Missing, kit: Kit): UsualPlaces {
  const all = laidOut(design, edges, missing, kit);
  return { ...all, both: { ...all.both, chat: chatFor(design, all, edges, missing) } };
}

/** The middles of what the style sheet has in the middle of the upper edge: the compass with what hangs from it, and the line under that. */
const topOf = ({ both }: Design, { wide }: Glass): Spot[] => [
  ...(both.compass === undefined ? [{ x: wide / 2, y: 30, w: LOOSE.compass.w, h: 60 }] : []), ...(both.place === undefined ? [{ x: wide / 2, y: 70, ...LOOSE.place }] : []),
];

/** All that lies on this glass: hers, the game's, on the ground and in the air. */
export function laidSpots(design: Design, { both, ground, air }: UsualPlaces, edges: Glass, missing: Missing): (Spot & { readonly id: string })[] {
  const glass = whole(edges), isLowered = showsLow(design, glass.wide), laid: Places = { ...Object.fromEntries(Object.entries(both).map(([id, p]) => [id, middleOf(p)])), ...design.both }, { hole } = missing;
  const boxes: Readonly<Record<string, Box>> = { ...LOOSE, ...SAID, ...(isLowered ? LOW : {}), paces: PACES, hotbar: barBox(rowsOf(design)) }, taken: (Spot & { readonly id: string })[] = holeSpots(hole).map((s) => ({ ...s, id: 'camera' }));
  const lay = (id: string, p: Placement, box: Box, shape?: Spot['shape']): Spot => {
    const spot = { id, ...pointOf(p, glass), w: box.w * p.size, h: box.h * p.size, ...(shape === undefined ? {} : { shape }) };
    taken.push(spot);
    return spot;
  };
  for (const [id, box] of Object.entries(boxes)) if (laid[id] !== undefined) lay(id, laid[id], box);
  const { stick } = laid;
  if (stick !== undefined) lay('stick', stick, { w: STICK_WIDE, h: STICK_WIDE }, 'circle');
  taken.push(...topOf(design, edges).map((s, i) => ({ ...s, id: i === 0 ? 'compass' : 'place' })));
  if (laid.side === undefined) taken.push({ id: 'side', x: Math.max(SIDE_AT.left, hole !== null && hole.left < glass.wide / 2 ? hole.right : 0) + SIDE_AT.more + LOOSE.side.w / 2, y: SIDE_AT.top + LOOSE.side.h / 2, ...LOOSE.side });
  for (const mode of ['ground', 'air'] as const) for (const [id, p] of Object.entries({ ...(mode === 'ground' ? ground : air), ...design[mode] })) {
    if (LAID[mode].includes(id)) lay(id, p, boxOf(id) ?? BUTTON[p.shape ?? 'circle'], boxOf(id) === undefined ? p.shape ?? 'circle' : undefined);
  }
  return taken;
}

/** The chat's button, when all the rest has its place. */
function chatFor(design: Design, all: UsualPlaces, edges: Glass, missing: Missing): Placement {
  const glass = whole(edges), { wide, high } = glass, isLowered = showsLow(design, wide), taken: Spot[] = laidSpots(design, all, edges, missing), under = taken.find((s) => 'id' in s && s.id === (isLowered ? 'vitals' : 'needs'));
  if (under !== undefined) taken.push({ x: under.x - under.w / 2 + AILS.w / 2, y: under.y + under.h / 2 + AILS.apart + AILS.h / 2, w: AILS.w, h: AILS.h });
  const stick = taken.find((s) => 'id' in s && s.id === 'stick');
  // Its padlock, as long as somebody holds it.
  if (stick !== undefined) taken.push({ x: stick.x, y: stick.y - stick.w * 0.775, w: stick.w * 0.36, h: stick.w * 0.36 });
  const usual = at('left top', 29.1, isLowered ? 104 : 175, 1);
  const want: Spot = { ...pointOf(usual, glass), w: CHAT_ROUND + BEYOND, h: CHAT_ROUND + BEYOND, shape: 'circle' }, place = aside(want, taken, { left: 0, top: 0, right: wide, bottom: high }, APART, missing.round);
  return place === want ? usual : placed(place, usual, glass);
}

/** The buttons in the order they are given their places in: what matters most first. */
const ORDER = ['bite', 'sting', 'grip', 'grab', 'hop', 'down', 'fly', 'up', 'land', 'more'] as const;
/** One button with two names. */
const TWIN: Readonly<Record<string, string>> = { down: 'hop', up: 'fly' };
const WINGS: ReadonlySet<string> = new Set(['fly', 'up', 'land']);
/** What one that flies has none of: nothing makes way for that. */
const ANTS_OWN: ReadonlySet<string> = new Set(['sting', 'grip', 'grab', 'hop']);

/** All of them but the chat's button. */
function laidOut(design: Design, edges: Glass, missing: Missing, kit: Kit): UsualPlaces {
  const { wide } = edges;
  if (design.free === true) return freely(design, edges, missing, kit);
  if (design.left === true) {
    // The other way round everything is the same, and then all of it is turned round again but what only says something.
    const { hole } = missing, turnedHole = hole === null ? null : { ...hole, left: wide - hole.right, right: wide - hole.left }, back = (places: Places): Places => Object.fromEntries(Object.entries(places).map(([id, p]) => [id, across(p)]));
    const straight = laidOut({ ...design, left: undefined, ground: {}, air: {}, both: said(design.both) }, edges, missing, kit), mirror = mirrored(design), { both, ground, air } = laidOut({ ...mirror, both: { ...mirror.both, ...turnedSaid(straight.both, design.both) } }, { ...edges, left: edges.right, right: edges.left }, { ...missing, hole: turnedHole }, kit);
    return { both: { ...straight.both, ...back(Object.fromEntries(Object.entries(both).filter(([id, p]) => p.edge === undefined && !(id in HIS_LOOSE)))) }, ground: back(ground), air: back(air) };
  }
  const glass = whole(edges), room: Room = { left: 0, top: 0, right: glass.wide, bottom: glass.high }, { wings, keys = false } = kit, rows = rowsOf(design), bar = barBox(rows);
  const spotOf = (p: Placement, box?: Box): Spot => {
    const shape = p.shape ?? 'circle', { w, h } = box ?? BUTTON[shape];
    return { ...pointOf(p, glass), w: w * p.size, h: h * p.size, ...(box === undefined ? { shape } : {}) };
  };
  const { thumb, texts, isHis, isSmall } = pictureFor(design, edges, missing, kit), both: Record<string, Usual> = {}, taken: Spot[] = holeSpots(missing.hole), stands = design.both;
  for (const [id, box] of Object.entries({ ...LOOSE, ...SAID, ...(isHis ? LOW : {}) })) if (stands[id] !== undefined) taken.push(spotOf(stands[id], box));
  if (stands.stick !== undefined) taken.push(spotOf({ ...stands.stick, shape: 'circle' }, undefined));
  if (stands.paces !== undefined) taken.push(spotOf(stands.paces, PACES));
  if (stands.hotbar !== undefined) taken.push(spotOf(stands.hotbar, bar));

  const top = topOf(design, edges);
  /** What she is at: in one line with the compass if all of it fits between that and View, or else beside the map. */
  const layQuests = ({ from, x, y, w, h }: Said, others: readonly Spot[]): Usual => {
    const line: Spot = { x: glass.wide - x - QUEST_LINE / 2, y: y + h / 2, w: QUEST_LINE, h };
    if (!others.some((o) => onTop(line, o, 0.5))) return { from, x, y, size: 1, edge: { w, h } };
    const beside = SMALL_SAID.quests, want: Spot = { x: glass.wide - beside.x - w / 2, y: beside.y + h / 2, w, h }, there = aside(want, others, room, TOUCHING);
    return { from, x: glass.wide - there.x - w / 2, y: there.y - h / 2, size: 1, edge: { w, h } };
  };
  // What only says something. If the bars don't fit between her portrait and the camera then, she goes straight to the side and they stay.
  const lay = (straight: boolean): boolean => {
    const own: Spot[] = [], laid: Spot[] = [];
    for (const [id, usual] of Object.entries(texts)) {
      if (stands[id] !== undefined || (isHis && id in LOW)) continue;
      const isGrowth = id === 'growth', plate = isGrowth ? both.vitals : undefined, piece = plate === undefined ? usual : { ...usual, x: plate.x + SAID.vitals.w + BY_PLATE.x, y: plate.y + BY_PLATE.y };
      if (id === 'quests' && !isSmall) {
        both.quests = layQuests(usual, [...taken, ...laid, ...top]);
        const spot: Spot = { x: glass.wide - both.quests.x - usual.w / 2, y: both.quests.y + usual.h / 2, w: usual.w, h: usual.h };
        own.push(spot);
        laid.push(spot);
        continue;
      }
      const { from, w, h } = piece, isLeft = from === 'left top', isHer = id === 'vitals', cut = { ...piece, y: piece.y + missing.above }, [dx, dy] = isHer && straight ? [toTheSide(cut, missing.round), 0] : outOfCurve(cut, missing.round, isHer ? PORTRAIT : undefined);
      const x = piece.x + dx, y = piece.y + dy, want: Spot = { x: isLeft ? x + w / 2 : glass.wide - x - w / 2, y: y + h / 2, w, h }, spot = aside(want, [...taken, ...(isGrowth || id === 'quests' ? [...laid, ...top] : own)], room, isGrowth ? APART : TOUCHING);
      if (id === 'needs' && !straight && Math.abs(spot.x - want.x) > 1) return false;
      both[id] = { from, x: isLeft ? spot.x - w / 2 : glass.wide - spot.x - w / 2, y: spot.y - h / 2, size: 1, edge: { w, h } };
      // The next of them may lie on the edge of this one, as they do in the picture.
      own.push({ ...spot, w: w - 2, h: h - 4 });
      laid.push(spot);
    }
    taken.push(...own);
    return true;
  };
  if (!lay(false)) lay(true);
  // Beside her name and under it, where there is room for them. Where there isn't the style sheet has them in their old places.
  if (isHis) for (const id of ['place', 'side'] as const) {
    const usual = HIS_LOOSE[id], spot = spotOf(usual, LOOSE[id]);
    if (stands[id] !== undefined || [...taken, ...(id === 'place' ? top.slice(0, 1) : [])].some((o) => onTop(spot, o, 0.5))) continue;
    both[id] = usual;
    taken.push(spot);
  }

  // With keys in her hands there is nothing for thumbs (`cockpit.hands`), and nothing to make room for.
  const clear = keys ? [...taken] : taken;
  const circle = (p: Placement): Spot => ({ ...pointOf(p, glass), w: STICK_WIDE * p.size, h: STICK_WIDE * p.size, shape: 'circle' });
  if (stands.stick === undefined) {
    const spot = aside(circle(thumb.stick), taken.filter((s) => !(s.x > glass.wide / 2 && s.y < glass.high / 2)), room);
    both.stick = placed(spot, thumb.stick, glass);
    taken.push(spot);
  } else taken.push(circle(stands.stick));

  /** The wide block, as far down as it can, and her growth on it. What comes back is what stands over that, if it is there at all. */
  const layLow = (others: Spot[], usual: Placement): Spot => {
    let on = stands.needs === undefined ? spotOf(usual, LOW.needs) : spotOf(stands.needs, LOW.needs);
    if (stands.needs === undefined) {
      const spot = aside(on, others, room, APART, missing.round);
      both.needs = spot === on ? usual : placed(spot, usual, glass);
      others.push(on = spot);
    }
    if (stands.growth !== undefined) return on;
    const want: Spot = { x: on.x, y: on.y - on.h / 2 - LOW_APART - LOW.growth.h / 2, ...LOW.growth }, spot = aside(want, others, room);
    both.growth = placed(spot, usual, glass);
    if (kit.grown === true) return on;
    others.push(spot);
    return spot === want ? spot : on;
  };
  const layBar = (usual: Placement): void => {
    if (stands.hotbar !== undefined) return;
    const want = spotOf(usual, bar), spot = aside(want, clear, room);
    both.hotbar = spot === want ? usual : placed(spot, usual, glass);
    clear.push(spot);
  };

  // The buttons, each in the same place on the ground and in the air as far as it is there in both.
  const parts: Record<Mode, Record<string, Placement>> = { ground: {}, air: {} };
  for (const mode of ['ground', 'air'] as const) for (const id of LAID[mode]) if (design[mode][id] !== undefined) taken.push(spotOf(design[mode][id], boxOf(id)));
  // Two rows of slots or one, they have their place before the buttons. Over her bars it is the other way round.
  if (!isHis) layBar(thumb.hotbar);
  // Whoever has round buttons gets round ones.
  const worn = design.ground.hop?.shape, seen = new Map<string, Placement>(), low: Room = { ...room, top: Math.max(room.top, glass.high * 0.38) };
  const laySpot = (id: string): void => {
    // Up and Down are where Fly and Hop are, unless they have places of their own (`FLYING`).
    const twin = thumb[id] === undefined ? TWIN[id] : undefined, hers = design.ground[id] ?? design.air[id], own = thumb[twin ?? id], usual = worn === undefined || own.shape === undefined ? own : { ...own, shape: worn };
    let p: Placement | undefined = hers ?? (twin === undefined ? undefined : seen.get(twin));
    if (p === undefined) {
      const want = spotOf(usual, boxOf(id)), spot = aside(want, taken, low, APART, missing.round);
      p = spot === want ? usual : placed(spot, usual, glass);
      // Without wings nobody misses them.
      if ((wings || !WINGS.has(id)) && !(kit.flier === true && ANTS_OWN.has(id) && (id !== 'hop' || thumb.down !== undefined))) taken.push(spot);
    }
    seen.set(id, p);
  };
  for (const id of ORDER) laySpot(id);
  if (isHis) {
    const under = layLow(clear, { ...HIS_THUMB.hotbar, ...(keys ? { x: 0 } : {}), y: LOW_AT });
    layBar(rows.across === 2 ? at('right middle', 330, 0, 0.9) : stands.needs !== undefined ? HIS_THUMB.hotbar : { ...measured({ x: under.x, y: under.y - under.h / 2 - LOW_APART - (bar.h * LOW_BAR) / 2 }, 'middle bottom', glass), size: LOW_BAR });
  }
  laySpot('act');
  for (const mode of ['ground', 'air'] as const) for (const id of LAID[mode]) if (design[mode][id] === undefined) parts[mode][id] = seen.get(id) as Placement;
  if (stands.paces === undefined) {
    const usual = keys && isHis ? { ...thumb.paces, x: -(LOW.needs.w + PACES.w) / 2 - 30 } : thumb.paces, want = spotOf(usual, PACES), spot = aside(want, clear, room);
    both.paces = spot === want ? usual : placed(spot, usual, glass);
  }
  return { both, ...parts };
}

/**
 * From the first piece on that she moves herself (`Design.free`) nothing makes way for anything any more: what stands where nobody has moved it is where it would be if
 * nothing had been, so what she sees while she moves things is what she gets (Joshua, 2026-12-27: "shows one thing but then after I lock it in, it shows something else").
 * A button she has moved on the ground is there in the air as well, until she moves it there. Only what comes with her wings, which may be long after, finds a free place.
 */
function freely({ free: _, ...design }: Design, edges: Glass, missing: Missing, kit: Kit): UsualPlaces {
  const still = laidOut({ ...design, both: {}, ground: {}, air: {} }, edges, missing, kit);
  // Each of its buttons has one place for good, in the air or on the ground.
  if (kit.flier === true) return still;
  const glass = whole(edges), { wide: right, high: bottom } = glass, ground = { ...still.ground };
  const spotOf = (id: string, p: Placement, box = boxOf(id)): Spot => ({ ...pointOf(p, glass), w: (box ?? BUTTON[p.shape ?? 'circle']).w * p.size, h: (box ?? BUTTON[p.shape ?? 'circle']).h * p.size, ...(box === undefined ? { shape: p.shape ?? 'circle' } : {}) });
  const settle = (id: string, usual: Placement, others: readonly Spot[]): Placement => {
    const want = spotOf(id, usual), spot = aside(want, others, { left: 0, top: 0, right, bottom });
    return spot === want ? usual : placed(spot, usual, glass);
  };
  const others = [...(design.both.map === undefined ? [] : [spotOf('map', design.both.map, SAID.map)]), ...(design.both.hotbar === undefined ? [] : [spotOf('hotbar', design.both.hotbar, barBox(rowsOf(design)))])];
  if (kit.wings && design.ground.fly === undefined) ground.fly = settle('fly', ground.fly, [...LAID.ground.filter((id) => id !== 'fly').map((id) => spotOf(id, design.ground[id] ?? ground[id])), ...others]);
  const air: Record<string, Placement> = {};
  for (const id of LAID.air) air[id] = design.ground[TWIN[id] ?? id] ?? (TWIN[id] === undefined ? still.air[id] : ground[TWIN[id]]);
  if (kit.wings && design.air.land === undefined) air.land = settle('land', air.land, [...LAID.air.filter((id) => id !== 'land').map((id) => spotOf(id, design.air[id] ?? air[id])), ...others]);
  return { ...still, ground, air };
}

/** This design with nothing making way for anything any more (`Design.free`), and whatever had made way until now where it is. */
export function freed(design: Design, edges: Glass, missing: Missing, kit: Kit): Design {
  if (design.free === true) return design;
  const glass = whole(edges), was = placesFor(design, edges, missing, kit), free: Design = { ...design, free: true }, plain = placesFor(free, edges, missing, kit);
  const stays = (part: 'both' | Mode): Places => Object.fromEntries((Object.entries(was[part]) as [string, Usual][]).flatMap(([id, p]) => {
    if ((part === 'both' && id === 'chat') || id === FREE) return [];
    const { edge: _, ...now } = { ...p, ...middleOf(p) }, to = (plain[part] as Readonly<Record<string, Usual>>)[id], a = pointOf(now, glass), b = to === undefined ? null : pointOf(middleOf(to), glass);
    return b !== null && Math.hypot(a.x - b.x, a.y - b.y) < 0.1 && Math.abs(now.size - to.size) < 1e-3 ? [] : [[id, now]];
  }));
  return { ...free, both: { ...stays('both'), ...design.both }, ground: { ...stays('ground'), ...design.ground }, air: { ...stays('air'), ...design.air } };
}

/** At that point, held by the corner the game measures it from, so that it stays there on the way to a screen a little larger. */
export function placed(spot: Spot, { from, size, shape }: Placement, glass: Glass): Placement {
  const near: Corner = from.startsWith('middle') ? from : cornerOf(spot, glass);
  return { ...measured(spot, near, glass), size, ...(shape === undefined ? {} : { shape }) };
}

/** Of what she has moved only what says something. */
const said = (both: Places): Places => Object.fromEntries(Object.entries(both).filter(([id]) => !THUMBS.includes(id)));
/** And that as it would lie on a screen turned round. */
const turnedSaid = (usual: UsualPlaces['both'], hers: Places): Places => ({
  ...Object.fromEntries(Object.entries(usual).filter(([, p]) => p.edge !== undefined).map(([id, { from, x, y, edge }]) => [id, across({ from, x: x + (edge as Box).w / 2, y: y + (edge as Box).h / 2, size: 1 })])),
  ...Object.fromEntries(Object.entries(usual).filter(([id]) => id in HIS_LOOSE).map(([id, p]) => [id, across(p)])),
  ...Object.fromEntries(Object.entries(said(hers)).map(([id, p]) => [id, across(p)])),
});
