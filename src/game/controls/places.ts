/**
 * WHERE EVERY PIECE OF THE SCREEN STANDS THAT NOBODY HAS MOVED.
 *
 * THE SIZES AND PLACES ARE JOSHUA'S OWN (2026-12-26): measured on his picture of the screen, in points of an iPhone 15 Plus held sideways, 932 x 430. On another
 * screen each piece keeps its size and how far it is from the edge or the corner it belongs to; the hotbar, the speed and the compass go by the middle.
 *
 * WITH HOW SHE IS AT THE BOTTOM (`isLow`), which is the Standard, they are his as well where the glass is wide enough for it (`HIS_LEAST`), from the layout he made of it in the game (`CAPFlyingFun`, 2026-12-27): `HIS`.
 * The older ones, which go with the panel in the corner, stand first.
 *
 * THE CHAT'S BUTTON came when everybody had the rest as they like it (v3.0.90), so it is laid last and nothing makes way for it: it takes a free place, which is right under her portrait as a rule.
 *
 * All of the glass counts. Only where the camera looks out and beyond the round corners there is none (`devices.ts`), and what would stand there, or where she
 * has put something else, moves out by as little as it takes. So on his phone, held the way he holds it, nothing moves but two pieces in the upper corners.
 *
 * Pure.
 */
import { BUTTON, isLow, mirrored, across, cornerOf, measured, oldPlaces, PAD, pointOf, STICK_WIDE, whole, type Buttons, type Corner, type Design, type Mode, type Placement, type Places } from './design';
import type { Missing } from './devices';
import type { Glass } from './glass';
import { SHOWN } from '../hotbar/contract';
import { freeSpot, inside, onTop, type Room, type Spot } from './room';

export interface Box {
  readonly w: number;
  readonly h: number;
}

/** A slot of the hotbar and the gap between two. */
export const SLOT: Box = { w: 56.6, h: 54.4 }, GAP = 4.7;
/** What isn't a circle or a hexagon, at size 1. `OTHER` is the second, smaller pill that may stand beside `act`. */
export const ACT: Box = { w: 87.4, h: 30.2 }, OTHER: Box = { w: 76, h: 26 }, MORE: Box = { w: 38.9, h: 29.2 }, PACES: Box = { w: 128.4, h: 22.7 };

/** `slots` in a row, or one over the other. */
export const barBox = (slots: number, upright = false): Box => (upright ? { w: SLOT.w, h: slots * (SLOT.h + GAP) - GAP } : { w: slots * (SLOT.w + GAP) - GAP, h: SLOT.h });
export const boxOf = (id: string): Box | undefined => ({ act: ACT, more: MORE } as Readonly<Record<string, Box>>)[id];

/** What only says something, by the corner it stands in: from there to its near edges, how big it is, and how round. */
interface Said extends Box {
  readonly from: 'left top' | 'right top';
  readonly x: number;
  readonly y: number;
  readonly round: number;
}
const SAID: Readonly<Record<string, Said>> = Object.freeze({
  vitals: { from: 'left top', x: 10.1, y: 5, w: 162.2, h: 47.9, round: 0 },
  needs: { from: 'left top', x: 10.1, y: 51.9, w: 132.4, h: 86.2, round: 8 },
  view: { from: 'right top', x: 53.1, y: 8.6, w: 79.9, h: 25.2, round: 12.6 },
  menu: { from: 'right top', x: 8.6, y: 8.6, w: 35.9, h: 25.2, round: 12.6 },
  map: { from: 'right top', x: 8.6, y: 41.3, w: 130.4, h: 104.9, round: 12 },
  quests: { from: 'right top', x: 6.6, y: 153.8, w: 149.1, h: 26.2, round: 13 },
  // Her growth (v3.0.65) isn't in his picture. It goes on where her name plate ends, as high as that is.
  growth: { from: 'left top', x: 177.3, y: 10.6, w: 150, h: 36.8, round: 8 },
});
/** The same for how he has it with the bars at the bottom. What she is at stands in one line with the compass, and where there is no room for that, under the map as before. */
const HIS_SAID: Readonly<Record<string, Said>> = Object.freeze({
  ...SAID,
  view: { ...SAID.view, x: 59.95, y: 15.69 },
  map: { ...SAID.map, x: 8.24, y: 64.57 },
  quests: { ...SAID.quests, x: 154.89, y: 15.7 },
});
/** As wide as the line of a quest is, as a rule: wider than its piece, and away from the edge. */
const QUEST_LINE = 171, UNDER_MAP = 7.6;
/** From her portrait's piece to it: `x` from the one's right edge, `y` from the upper one. */
const BY_PLATE = { x: 5, y: 5.6 } as const;
/** Of her portrait, a hexagon, only its corners come near the edge: from the corner of its piece. */
const PORTRAIT = [[0, 11.98], [22.25, 0], [0, 35.93]] as const;
/** What stands where the style sheet has it, as big as it is about, for whoever has put one of these down where something else is. */
const LOOSE: Readonly<Record<string, Box>> = { compass: { w: 237, h: 52 }, place: { w: 150, h: 18 }, alert: { w: 220, h: 34 }, side: { w: 132, h: 40 } };

/** The chat's button, as big across as it is drawn, points. Its number may stand a little beyond its edge, so it keeps `beyond` more to itself. */
export const CHAT_ROUND = 38;
const CHAT_AT = { from: 'left top', x: 29.1, y: 104, size: 1 } as const satisfies Placement, BEYOND = 8;
/** What the style sheet has under her portrait or under her bars when a blow has left something with her, and where it puts what the game has to say of itself. */
const AILS = { apart: 5, w: 170, h: 22 }, SIDE_AT = { left: 10, more: 4, top: 145 };

/**
 * HOW SHE IS, AT THE BOTTOM (`isLow`), in the middle of the lower edge: health and stamina under one another, food and water in a circle to either side of them, her
 * growth right over that, and over all of it what she can do, a little smaller. So much is between two of them.
 */
const LOW: Readonly<Record<'needs' | 'growth', Box>> = { needs: { w: 388, h: 34 }, growth: { w: 302, h: 18 } };
const LOW_AT = 30, LOW_APART = 2, LOW_BAR = 0.8;

const FLAT = 'hexagon-flat';
/** By their middles, for the right hand. Her wings' button isn't in his picture: it stands over Hop like a cell of the same comb. Up in the air the main one lands her. */
const HOP = { from: 'right bottom', x: 64.65, y: 69.85, size: 1.1, shape: FLAT } as const satisfies Placement;
const OVER_HOP = HOP.y + BUTTON[FLAT].h * HOP.size + 4;
const THUMB: Readonly<Record<string, Placement>> = Object.freeze({
  stick: { from: 'left bottom', x: 85.4, y: 106.15, size: 125.4 / STICK_WIDE },
  hop: HOP, down: HOP, fly: { ...HOP, y: OVER_HOP }, up: { ...HOP, y: OVER_HOP },
  main: { from: 'right bottom', x: 154.9, y: 112.2, size: 1.285, shape: FLAT },
  act: { from: 'right bottom', x: 116.5, y: 178.95, size: 1 },
  more: { from: 'right bottom', x: 32.6, y: 178.45, size: 1 },
  hotbar: { from: 'middle bottom', x: 46.25, y: 51.4, size: 1 },
  paces: { from: 'middle bottom', x: -213.8, y: 34.05, size: 1 },
});
/** And where he has it with the bars at the bottom, by the middles too. Her wings' button isn't there with him either: it is the next cell of a comb with Hop, on the inside. */
const HIS_HOP = { from: 'right bottom', x: 54.33, y: 97.37, size: 1.1, shape: FLAT } as const satisfies Placement;
const HIS_WING = { ...HIS_HOP, x: HIS_HOP.x + BUTTON[FLAT].w * HIS_HOP.size * 0.75 + 3.46, y: HIS_HOP.y + (BUTTON[FLAT].h * HIS_HOP.size) / 2 + 2 } as const;
const HIS: Readonly<Record<string, Placement>> = Object.freeze({
  ...THUMB,
  stick: { from: 'left bottom', x: 83.07, y: 86.7, size: 0.63 },
  hop: HIS_HOP, down: HIS_HOP, fly: HIS_WING, up: HIS_WING,
  main: { from: 'right bottom', x: 166.25, y: 44.42, size: 1, shape: FLAT },
  act: { from: 'right bottom', x: 71.78, y: 215.78, size: 1 },
});
/** On a glass narrower than this the big button beside the bars leaves no room for them. There it stands over the hotbar as before, and the rest with it. */
const HIS_LEAST = 890;
/** What stands in the middle of the upper edge or at the side of it for the others: with him place and time are beside her name, and how fast the game runs under it. */
const HIS_LOOSE: Readonly<Record<'place' | 'side', Placement>> = Object.freeze({ place: { from: 'left top', x: 260.07, y: 33.77, size: 1 }, side: { from: 'left top', x: 112.78, y: 75.06, size: 0.85 } });
/** One slot over the other, it stands beside the buttons. And with a keyboard, where there are none, in the middle, and the speed beside it. */
const UPRIGHT: Placement = { from: 'right middle', x: 287, y: 0, size: 1 }, WIDE_BAR: Placement = { ...THUMB.hotbar, x: 0 };
const beside = (slots: number): Placement => ({ ...THUMB.paces, x: -(barBox(slots).w + PACES.w) / 2 - 14 });
/** With wings what she can do and the rest stand so much higher, to make room for that button. On a screen too low for that it is this size instead and stands between them. */
const LIFTED = 25.4, SMALL_WING = { size: 0.72, y: 135.4 } as const;
/** A design's places are to a hundredth of a point. Two pieces keep this between them where one has to make way, what only says something less, and so far they are inside a round corner. */
const APART = 4, TOUCHING = 0.6, IN_CURVE = 1;
/** What a thumb presses is no higher than this over the lower edge. */
const REACH = 240;

export interface Kit {
  readonly buttons: Buttons;
  /** How many slots the hotbar shows. */
  readonly slots: number;
  /** Her wings carry her. */
  readonly wings: boolean;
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
function aside(want: Spot, others: readonly Spot[], room: Room, apart = APART, round = 0): Spot {
  /** Too far into a corner of the room for the curve there. */
  const isCut = ({ x, y, w, h }: Spot): boolean => {
    const dx = round - Math.min(x - w / 2 - room.left, room.right - x - w / 2), dy = round - (room.bottom - y - h / 2);
    return dx > 0 && dy > 0 && Math.hypot(dx, dy) > round;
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

/** Where everything goes that this design says nothing about. `design`: one of today's (`renewed`). `edges`: what the phone's edges take, for the single buttons. */
export function placesFor(design: Design, edges: Glass, missing: Missing, kit: Kit): UsualPlaces {
  const all = laidOut(design, edges, missing, kit);
  return { ...all, both: { ...all.both, chat: chatFor(design, all, edges, missing, kit) } };
}

/** The chat's button, when all the rest has its place: hers, the game's, on the ground and in the air. */
function chatFor(design: Design, { both, ground, air }: UsualPlaces, edges: Glass, missing: Missing, { buttons, slots }: Kit): Placement {
  const glass = whole(edges), { wide, high } = glass, isLowered = isLow(design, buttons), taken = holeSpots(missing.hole), laid: Places = { ...Object.fromEntries(Object.entries(both).map(([id, p]) => [id, middleOf(p)])), ...design.both };
  const boxes: Readonly<Record<string, Box>> = { ...LOOSE, ...SAID, ...(isLowered ? LOW : {}), paces: PACES, hotbar: barBox(slots, design.looks?.hotbar?.upright === true) };
  const lay = (p: Placement, box: Box, shape?: Spot['shape']): Spot => {
    const spot = { ...pointOf(p, glass), w: box.w * p.size, h: box.h * p.size, ...(shape === undefined ? {} : { shape }) };
    taken.push(spot);
    return spot;
  };
  for (const [id, box] of Object.entries(boxes)) {
    if (laid[id] === undefined || (id === 'hotbar' && buttons !== 'hotbar')) continue;
    const { x, y, w, h } = lay(laid[id], box);
    if (id === (isLowered ? 'vitals' : 'needs')) taken.push({ x: x - w / 2 + AILS.w / 2, y: y + h / 2 + AILS.apart + AILS.h / 2, w: AILS.w, h: AILS.h });
    // The name of the page stands on it.
    if (id === 'hotbar') taken.push({ x, y: y - 9, w, h: h + 18 });
  }
  const { stick } = laid, { hole } = missing;
  if (stick !== undefined) {
    const { x, y, w } = lay(stick, { w: STICK_WIDE, h: STICK_WIDE }, 'circle');
    // Its padlock, as long as somebody holds it.
    taken.push({ x, y: y - w * 0.775, w: w * 0.36, h: w * 0.36 });
  }
  if (laid.compass === undefined) taken.push({ x: wide / 2, y: 30, w: LOOSE.compass.w, h: 60 });
  if (laid.place === undefined) taken.push({ x: wide / 2, y: 70, ...LOOSE.place });
  if (laid.side === undefined) taken.push({ x: Math.max(SIDE_AT.left, hole !== null && hole.left < wide / 2 ? hole.right : 0) + SIDE_AT.more + LOOSE.side.w / 2, y: SIDE_AT.top + LOOSE.side.h / 2, ...LOOSE.side });
  for (const mode of ['ground', 'air'] as const) for (const [id, p] of Object.entries({ ...(mode === 'ground' ? ground : air), ...design[mode] })) {
    if (PAD[buttons][mode].includes(id)) lay(p, boxOf(id) ?? BUTTON[p.shape ?? 'circle'], boxOf(id) === undefined ? p.shape ?? 'circle' : undefined);
  }
  const want: Spot = { ...pointOf(CHAT_AT, glass), w: CHAT_ROUND + BEYOND, h: CHAT_ROUND + BEYOND, shape: 'circle' }, at = aside(want, taken, { left: 0, top: 0, right: wide, bottom: high }, APART, missing.round);
  return at === want ? CHAT_AT : placed(at, CHAT_AT, glass);
}

/** All of them but the chat's button. */
function laidOut(design: Design, edges: Glass, missing: Missing, kit: Kit): UsualPlaces {
  const { wide } = edges;
  if (design.free === true) return freely(design, edges, missing, kit);
  if (design.left === true) {
    // The other way round everything is the same, and then all of it is turned round again but what only says something.
    const { hole } = missing, turnedHole = hole === null ? null : { ...hole, left: wide - hole.right, right: wide - hole.left }, back = (places: Places): Places => Object.fromEntries(Object.entries(places).map(([id, p]) => [id, across(p)]));
    const upright = laidOut({ ...design, left: undefined, ground: {}, air: {}, both: said(design.both) }, edges, missing, kit), mirror = mirrored(design), { both, ground, air } = laidOut({ ...mirror, both: { ...mirror.both, ...turnedSaid(upright.both, design.both) } }, { ...edges, left: edges.right, right: edges.left }, { ...missing, hole: turnedHole }, kit);
    return { both: { ...upright.both, ...back(Object.fromEntries(Object.entries(both).filter(([id, p]) => p.edge === undefined && !(id in HIS_LOOSE)))) }, ground: back(ground), air: back(air) };
  }
  const glass = whole(edges), room: Room = { left: 0, top: 0, right: glass.wide, bottom: glass.high }, { buttons, slots, wings } = kit, hotbar = buttons === 'hotbar';
  const spotOf = (p: Placement, box?: Box): Spot => {
    const shape = p.shape ?? 'circle', { w, h } = box ?? BUTTON[shape];
    return { ...pointOf(p, glass), w: w * p.size, h: h * p.size, ...(box === undefined ? { shape } : {}) };
  };
  const isLowered = isLow(design, buttons), isHis = isLowered && wide >= HIS_LEAST, texts = isHis ? HIS_SAID : SAID, thumb = isHis ? HIS : THUMB;
  const both: Record<string, Usual> = {}, taken: Spot[] = holeSpots(missing.hole), stands = design.both, isUpright = design.looks?.hotbar?.upright === true, keys = slots > SHOWN.touch;
  for (const [id, box] of Object.entries({ ...LOOSE, ...SAID, ...(isLowered ? LOW : {}) })) if (stands[id] !== undefined) taken.push(spotOf(stands[id], box));
  if (stands.stick !== undefined) taken.push(spotOf({ ...stands.stick, shape: 'circle' }, undefined));
  if (stands.paces !== undefined) taken.push(spotOf(stands.paces, PACES));
  if (hotbar && stands.hotbar !== undefined) taken.push(spotOf(stands.hotbar, barBox(slots, isUpright)));

  /** What the style sheet has in the middle of the upper edge, for the one piece that comes near it. */
  const top: Spot[] = [...(stands.compass === undefined ? [{ x: wide / 2, y: 30, w: LOOSE.compass.w, h: 60 }] : []), ...(stands.place === undefined ? [{ x: wide / 2, y: 70, ...LOOSE.place }] : [])];
  /** What she is at: in one line with the compass if all of it fits between that and View, or else under the map. */
  const layQuests = ({ from, x, y, w, h }: Said, map: Usual | Said, others: readonly Spot[]): Usual => {
    const line: Spot = { x: glass.wide - x - QUEST_LINE / 2, y: y + h / 2, w: QUEST_LINE, h };
    if (!others.some((o) => onTop(line, o, 0.5))) return { from, x, y, size: 1, edge: { w, h } };
    const want: Spot = { x: glass.wide - SAID.quests.x - w / 2, y: map.y + SAID.map.h + UNDER_MAP + h / 2, w, h }, at = aside(want, others, room, TOUCHING);
    return { from, x: glass.wide - at.x - w / 2, y: at.y - h / 2, size: 1, edge: { w, h } };
  };
  // What only says something. If the bars don't fit between her portrait and the camera then, she goes straight to the side and they stay.
  const lay = (straight: boolean): boolean => {
    const own: Spot[] = [], laid: Spot[] = [];
    for (const [id, usual] of Object.entries(texts)) {
      if (stands[id] !== undefined || (isLowered && id in LOW)) continue;
      const isGrowth = id === 'growth', plate = isGrowth ? both.vitals : undefined, piece = plate === undefined ? usual : { ...usual, x: plate.x + SAID.vitals.w + BY_PLATE.x, y: plate.y + BY_PLATE.y };
      if (isHis && id === 'quests') {
        both.quests = layQuests(usual, both.map ?? texts.map, [...taken, ...laid, ...top]);
        const at: Spot = { x: glass.wide - both.quests.x - usual.w / 2, y: both.quests.y + usual.h / 2, w: usual.w, h: usual.h };
        own.push(at);
        laid.push(at);
        continue;
      }
      const { from, w, h } = piece, isLeft = from === 'left top', isHer = id === 'vitals', cut = { ...piece, y: piece.y + missing.above }, [dx, dy] = isHer && straight ? [toTheSide(cut, missing.round), 0] : outOfCurve(cut, missing.round, isHer ? PORTRAIT : undefined);
      const x = piece.x + dx, y = piece.y + dy, want: Spot = { x: isLeft ? x + w / 2 : glass.wide - x - w / 2, y: y + h / 2, w, h }, at = aside(want, [...taken, ...(isGrowth ? [...laid, ...top] : own)], room, isGrowth ? APART : TOUCHING);
      if (id === 'needs' && !straight && Math.abs(at.x - want.x) > 1) return false;
      both[id] = { from, x: isLeft ? at.x - w / 2 : glass.wide - at.x - w / 2, y: at.y - h / 2, size: 1, edge: { w, h } };
      // The next of them may lie on the edge of this one, as they do in the picture.
      own.push({ ...at, w: w - 2, h: h - 4 });
      laid.push(at);
    }
    taken.push(...own);
    return true;
  };
  if (!lay(false)) lay(true);
  // Beside her name and under it, where there is room for them. Where there isn't the style sheet has them in their old places.
  if (isHis) for (const id of ['place', 'side'] as const) {
    const usual = HIS_LOOSE[id], at = spotOf(usual, LOOSE[id]);
    if (stands[id] !== undefined || [...taken, ...(id === 'place' ? top.slice(0, 1) : [])].some((o) => onTop(at, o, 0.5))) continue;
    both[id] = usual;
    taken.push(at);
  }

  // With keys in her hands there is nothing for thumbs (`cockpit.hands`), and nothing to make room for.
  const clear = keys ? [...taken] : taken;
  const circle = (p: Placement): Spot => ({ ...pointOf(p, glass), w: STICK_WIDE * p.size, h: STICK_WIDE * p.size, shape: 'circle' });
  if (stands.stick === undefined) {
    const at = aside(circle(thumb.stick), taken.filter((s) => !(s.x > glass.wide / 2 && s.y < glass.high / 2)), room);
    both.stick = placed(at, thumb.stick, glass);
    taken.push(at);
  } else taken.push(circle(stands.stick));

  /** The wide block, as far down as it can, and her growth on it. What comes back is what stands over that, if it is there at all. */
  const layLow = (others: Spot[], usual: Placement): Spot => {
    let on = stands.needs === undefined ? spotOf(usual, LOW.needs) : spotOf(stands.needs, LOW.needs);
    if (stands.needs === undefined) {
      const at = aside(on, others, room, APART, missing.round);
      both.needs = at === on ? usual : placed(at, usual, glass);
      others.push(on = at);
    }
    if (stands.growth !== undefined) return on;
    const want: Spot = { x: on.x, y: on.y - on.h / 2 - LOW_APART - LOW.growth.h / 2, ...LOW.growth }, at = aside(want, others, room);
    both.growth = placed(at, usual, glass);
    if (kit.grown === true) return on;
    others.push(at);
    return at === want ? at : on;
  };

  // The buttons, each in the same place on the ground and in the air as far as it is there in both.
  const parts: Record<Mode, Record<string, Placement>> = { ground: {}, air: {} };
  if (!hotbar) {
    const old = oldPlaces(edges);
    for (const mode of ['ground', 'air'] as const) {
      const here = [...taken, ...PAD.each[mode].flatMap((id) => (design[mode][id] === undefined ? [] : [spotOf(design[mode][id])]))];
      for (const id of PAD.each[mode]) {
        if (design[mode][id] !== undefined) continue;
        const usual = old[mode][id], want = spotOf(usual), at = aside(want, here, room);
        parts[mode][id] = at === want ? usual : placed(at, usual, glass);
        here.push(at);
      }
    }
    if (stands.paces === undefined) both.paces = old.both.paces;
    return { both, ...parts };
  }

  for (const mode of ['ground', 'air'] as const) for (const id of PAD.hotbar[mode]) if (design[mode][id] !== undefined) taken.push(spotOf(design[mode][id], boxOf(id)));
  // Whoever has round buttons gets round ones.
  const worn = design.ground.hop?.shape, quests = both.quests === undefined ? 0 : both.quests.y + SAID.quests.h, lifts = wings && glass.high - thumb.act.y - LIFTED - ACT.h / 2 >= quests + 1;
  // With him there is a place for that button, and nothing has to make room.
  const raise = (id: string, p: Placement): Placement => (isHis ? p : id === 'fly' || id === 'up' ? (lifts ? p : { ...p, ...SMALL_WING }) : lifts && (id === 'act' || id === 'more') ? { ...p, y: p.y + LIFTED } : p);
  const seen = new Map<string, Placement>(), low: Room = { ...room, top: Math.max(0, glass.high - REACH) };
  for (const id of ['hop', 'down', ...(wings ? ['fly', 'up'] : []), 'main', 'act', 'more', 'fly', 'up']) {
    if (seen.has(id)) continue;
    const hers = design.ground[id] ?? design.air[id], twin = { down: 'hop', up: 'fly' }[id], usual = raise(id, { ...thumb[id], ...(worn === undefined || thumb[id].shape === undefined ? {} : { shape: worn }) });
    let p: Placement | undefined = hers;
    // One button with two names is in one place until it is moved in the air as well.
    if (p === undefined && twin !== undefined && (isHis || design.ground[twin] === undefined)) p = seen.get(twin);
    if (p === undefined) {
      const want = spotOf(usual, boxOf(id)), at = aside(want, taken, low, APART, missing.round);
      p = at === want ? usual : placed(at, usual, glass);
      // Without wings nobody misses them.
      if (wings || (id !== 'fly' && id !== 'up')) taken.push(at);
    }
    seen.set(id, p);
  }
  for (const mode of ['ground', 'air'] as const) for (const id of PAD.hotbar[mode]) if (design[mode][id] === undefined) parts[mode][id] = seen.get(id) as Placement;

  const under = isLowered ? layLow(clear, { ...thumb.hotbar, ...(keys || isUpright ? { x: 0 } : {}), y: LOW_AT }) : null;
  if (stands.hotbar === undefined) {
    const low = under === null || isUpright || stands.needs !== undefined ? null : { ...measured({ x: under.x, y: under.y - under.h / 2 - LOW_APART - (SLOT.h * LOW_BAR) / 2 }, 'middle bottom', glass), size: LOW_BAR };
    const usual = isUpright ? { ...UPRIGHT, size: under === null ? 1 : LOW_BAR } : low ?? (keys ? WIDE_BAR : thumb.hotbar), want = spotOf(usual, barBox(slots, isUpright)), at = aside(want, clear, room);
    both.hotbar = at === want ? usual : placed(at, usual, glass);
    // The name of the page is on it.
    clear.push({ ...at, y: at.y - 9, h: at.h + 18 });
  }
  if (stands.paces === undefined) {
    const usual = keys ? { ...beside(slots), ...(isLowered ? { x: Math.min(beside(slots).x, -(LOW.needs.w + PACES.w) / 2 - 14) } : {}) } : thumb.paces, want = spotOf(usual, PACES), at = aside(want, clear, room);
    both.paces = at === want ? usual : placed(at, usual, glass);
  }
  return { both, ...parts };
}

/**
 * From the first piece on that she moves herself (`Design.free`) nothing makes way for anything any more: what stands where nobody has moved it is where it would be if
 * nothing had been, so what she sees while she moves things is what she gets (Joshua, 2026-12-27: "shows one thing but then after I lock it in, it shows something else").
 * Only her wings' button does, which may come long after.
 */
function freely({ free: _, ...design }: Design, edges: Glass, missing: Missing, kit: Kit): UsualPlaces {
  const still = laidOut({ ...design, both: {}, ground: {}, air: {} }, edges, missing, kit), glass = whole(edges), { wide: right, high: bottom } = glass, { hop, fly } = design.ground;
  // One button with two names is in one place until it is moved in the air as well.
  const plain = isLow(design, kit.buttons) && right >= HIS_LEAST ? { ...still, air: { ...still.air, ...(hop && { down: hop }), ...(fly && { up: fly }) } } : still;
  if (kit.buttons !== 'hotbar' || !kit.wings || design.ground.fly !== undefined) return plain;
  const spotOf = (id: string, p: Placement, box = boxOf(id)): Spot => ({ ...pointOf(p, glass), w: (box ?? BUTTON[p.shape ?? 'circle']).w * p.size, h: (box ?? BUTTON[p.shape ?? 'circle']).h * p.size, ...(box === undefined ? { shape: p.shape ?? 'circle' } : {}) });
  const others = [...PAD.hotbar.ground.filter((id) => id !== 'fly').map((id) => spotOf(id, design.ground[id] ?? plain.ground[id])), ...(design.both.map === undefined ? [] : [spotOf('map', design.both.map, SAID.map)])];
  const usual = plain.ground.fly, want = spotOf('fly', usual), at = aside(want, others, { left: 0, top: 0, right, bottom });
  if (at === want) return plain;
  const wing = placed(at, usual, glass);
  return { ...plain, ground: { ...plain.ground, fly: wing }, air: { ...plain.air, up: wing } };
}

/** At that point, held by the corner the game measures it from, so that it stays there on the way to a screen a little larger. */
function placed(at: Spot, { from, size, shape }: Placement, glass: Glass): Placement {
  const near: Corner = from.startsWith('middle') ? from : cornerOf(at, glass);
  return { ...measured(at, near, glass), size, ...(shape === undefined ? {} : { shape }) };
}

/** Of what she has moved only what says something. */
const said = (both: Places): Places => Object.fromEntries(Object.entries(both).filter(([id]) => !(id in THUMB)));
/** And that as it would lie on a screen turned round. */
const turnedSaid = (usual: UsualPlaces['both'], hers: Places): Places => ({
  ...Object.fromEntries(Object.entries(usual).filter(([, p]) => p.edge !== undefined).map(([id, { from, x, y, edge }]) => [id, across({ from, x: x + (edge as Box).w / 2, y: y + (edge as Box).h / 2, size: 1 })])),
  ...Object.fromEntries(Object.entries(usual).filter(([id]) => id in HIS_LOOSE).map(([id, p]) => [id, across(p)])),
  ...Object.fromEntries(Object.entries(said(hers)).map(([id, p]) => [id, across(p)])),
});
