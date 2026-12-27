/**
 * WHERE EVERY PIECE OF THE SCREEN STANDS THAT NOBODY HAS MOVED.
 *
 * THE SIZES AND PLACES ARE JOSHUA'S OWN (2026-12-26): measured on his picture of the screen, in points of an iPhone 15 Plus held sideways, 932 x 430. On another
 * screen each piece keeps its size and how far it is from the edge or the corner it belongs to; the hotbar, the speed and the compass go by the middle.
 *
 * All of the glass counts. Only where the camera looks out and beyond the round corners there is none (`devices.ts`), and what would stand there, or where she
 * has put something else, moves out by as little as it takes. So on his phone, held the way he holds it, nothing moves but two pieces in the upper corners.
 *
 * Pure.
 */
import { BUTTON, mirrored, across, cornerOf, measured, oldPlaces, PAD, pointOf, STICK_WIDE, whole, type Buttons, type Corner, type Design, type Mode, type Placement, type Places } from './design';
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
/** From her portrait's piece to it: `x` from the one's right edge, `y` from the upper one. */
const BY_PLATE = { x: 5, y: 5.6 } as const;
/** Of her portrait, a hexagon, only its corners come near the edge: from the corner of its piece. */
const PORTRAIT = [[0, 11.98], [22.25, 0], [0, 35.93]] as const;
/** What stands where the style sheet has it, as big as it is about, for whoever has put one of these down where something else is. */
const LOOSE: Readonly<Record<string, Box>> = { compass: { w: 237, h: 52 }, place: { w: 150, h: 18 }, alert: { w: 220, h: 34 }, side: { w: 140, h: 40 } };

/**
 * HOW SHE IS, WIDE (`Look.wide`), in the middle of the lower edge: health and stamina under one another, food and water in a circle to either side of them, her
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
  const { wide } = edges;
  if (design.left === true) {
    // The other way round everything is the same, and then all of it is turned round again but what only says something.
    const { hole } = missing, turnedHole = hole === null ? null : { ...hole, left: wide - hole.right, right: wide - hole.left }, back = (places: Places): Places => Object.fromEntries(Object.entries(places).map(([id, p]) => [id, across(p)]));
    const upright = placesFor({ ...design, left: undefined, ground: {}, air: {}, both: said(design.both) }, edges, missing, kit), mirror = mirrored(design), { both, ground, air } = placesFor({ ...mirror, both: { ...mirror.both, ...turnedSaid(upright.both, design.both) } }, { ...edges, left: edges.right, right: edges.left }, { ...missing, hole: turnedHole }, kit);
    return { both: { ...upright.both, ...back(Object.fromEntries(Object.entries(both).filter(([, p]) => p.edge === undefined))) }, ground: back(ground), air: back(air) };
  }
  const glass = whole(edges), room: Room = { left: 0, top: 0, right: glass.wide, bottom: glass.high }, { buttons, slots, wings } = kit, hotbar = buttons === 'hotbar';
  const spotOf = (p: Placement, box?: Box): Spot => {
    const shape = p.shape ?? 'circle', { w, h } = box ?? BUTTON[shape];
    return { ...pointOf(p, glass), w: w * p.size, h: h * p.size, ...(box === undefined ? { shape } : {}) };
  };
  const both: Record<string, Usual> = {}, taken: Spot[] = holeSpots(missing.hole), stands = design.both, isUpright = design.looks?.hotbar?.upright === true, isWide = design.looks?.needs?.wide === true, keys = slots > SHOWN.touch;
  for (const [id, box] of Object.entries({ ...LOOSE, ...SAID, ...(isWide ? LOW : {}) })) if (stands[id] !== undefined) taken.push(spotOf(stands[id], box));
  if (stands.stick !== undefined) taken.push(spotOf({ ...stands.stick, shape: 'circle' }, undefined));
  if (stands.paces !== undefined) taken.push(spotOf(stands.paces, PACES));
  if (hotbar && stands.hotbar !== undefined) taken.push(spotOf(stands.hotbar, barBox(slots, isUpright)));

  /** What the style sheet has in the middle of the upper edge, for the one piece that comes near it. */
  const top: Spot[] = [...(stands.compass === undefined ? [{ x: wide / 2, y: 30, w: LOOSE.compass.w, h: 60 }] : []), ...(stands.place === undefined ? [{ x: wide / 2, y: 70, ...LOOSE.place }] : [])];
  // What only says something. If the bars don't fit between her portrait and the camera then, she goes straight to the side and they stay.
  const lay = (straight: boolean): boolean => {
    const own: Spot[] = [], laid: Spot[] = [];
    for (const [id, usual] of Object.entries(SAID)) {
      if (stands[id] !== undefined || (isWide && id in LOW)) continue;
      const isGrowth = id === 'growth', plate = isGrowth ? both.vitals : undefined, piece = plate === undefined ? usual : { ...usual, x: plate.x + SAID.vitals.w + BY_PLATE.x, y: plate.y + BY_PLATE.y };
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

  // With keys in her hands there is nothing for thumbs (`cockpit.hands`), and nothing to make room for.
  const clear = keys ? [...taken] : taken;
  const circle = (p: Placement): Spot => ({ ...pointOf(p, glass), w: STICK_WIDE * p.size, h: STICK_WIDE * p.size, shape: 'circle' });
  if (stands.stick === undefined) {
    const at = aside(circle(THUMB.stick), taken.filter((s) => !(s.x > glass.wide / 2 && s.y < glass.high / 2)), room);
    both.stick = placed(at, THUMB.stick, glass);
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
    if (isWide) {
      const { paces } = { ...both, ...stands }, here = [...taken, spotOf(paces, PACES), ...(['ground', 'air'] as const).flatMap((mode) => PAD.each[mode].map((id) => spotOf(design[mode][id] ?? parts[mode][id])))];
      layLow(here, { from: 'middle bottom', x: 0, y: LOW_AT + PACES.h + APART, size: 1 });
    }
    return { both, ...parts };
  }

  for (const mode of ['ground', 'air'] as const) for (const id of PAD.hotbar[mode]) if (design[mode][id] !== undefined) taken.push(spotOf(design[mode][id], boxOf(id)));
  // Whoever has round buttons gets round ones.
  const worn = design.ground.hop?.shape, quests = both.quests === undefined ? 0 : both.quests.y + SAID.quests.h, lifts = wings && glass.high - THUMB.act.y - LIFTED - ACT.h / 2 >= quests + 1;
  const raise = (id: string, p: Placement): Placement => (id === 'fly' || id === 'up' ? (lifts ? p : { ...p, ...SMALL_WING }) : lifts && (id === 'act' || id === 'more') ? { ...p, y: p.y + LIFTED } : p);
  const seen = new Map<string, Placement>(), low: Room = { ...room, top: Math.max(0, glass.high - REACH) };
  for (const id of ['hop', 'down', ...(wings ? ['fly', 'up'] : []), 'main', 'act', 'more', 'fly', 'up']) {
    if (seen.has(id)) continue;
    const hers = design.ground[id] ?? design.air[id], twin = { down: 'hop', up: 'fly' }[id], usual = raise(id, { ...THUMB[id], ...(worn === undefined || THUMB[id].shape === undefined ? {} : { shape: worn }) });
    let p: Placement | undefined = hers;
    if (p === undefined && twin !== undefined && design.ground[twin] === undefined) p = seen.get(twin);
    if (p === undefined) {
      const want = spotOf(usual, boxOf(id)), at = aside(want, taken, low, APART, missing.round);
      p = at === want ? usual : placed(at, usual, glass);
      // Without wings nobody misses them.
      if (wings || (id !== 'fly' && id !== 'up')) taken.push(at);
    }
    seen.set(id, p);
  }
  for (const mode of ['ground', 'air'] as const) for (const id of PAD.hotbar[mode]) if (design[mode][id] === undefined) parts[mode][id] = seen.get(id) as Placement;

  const under = isWide ? layLow(clear, { ...THUMB.hotbar, ...(keys || isUpright ? { x: 0 } : {}), y: LOW_AT }) : null;
  if (stands.hotbar === undefined) {
    const low = under === null || isUpright || stands.needs !== undefined ? null : { ...measured({ x: under.x, y: under.y - under.h / 2 - LOW_APART - (SLOT.h * LOW_BAR) / 2 }, 'middle bottom', glass), size: LOW_BAR };
    const usual = isUpright ? UPRIGHT : low ?? (keys ? WIDE_BAR : THUMB.hotbar), want = spotOf(usual, barBox(slots, isUpright)), at = aside(want, clear, room);
    both.hotbar = at === want ? usual : placed(at, usual, glass);
    // The name of the page is on it.
    clear.push({ ...at, y: at.y - 9, h: at.h + 18 });
  }
  if (stands.paces === undefined) {
    const usual = keys ? { ...beside(slots), ...(isWide ? { x: Math.min(beside(slots).x, -(LOW.needs.w + PACES.w) / 2 - 14) } : {}) } : THUMB.paces, want = spotOf(usual, PACES), at = aside(want, clear, room);
    both.paces = at === want ? usual : placed(at, usual, glass);
  }
  return { both, ...parts };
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
  ...Object.fromEntries(Object.entries(said(hers)).map(([id, p]) => [id, across(p)])),
});
