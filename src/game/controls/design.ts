/**
 * A HUD DESIGN: where every control is, how big, and what shape the buttons have.
 * It can be saved under a name, copied as text, sent, and loaded on any phone.
 *
 * THE BUTTONS HAVE TWO LAYOUTS, one for on the ground and one for in the air.
 * Everything else (the stick, the compass, View) has one place for both.
 *
 * A PLACE IS MEASURED FROM A CORNER, in points, inside what the phone's own edges
 * take: "50 from the right and 46 from the bottom". So a honeycomb is still one on
 * a phone of another size. Buttons that stand together are measured from the same
 * corner (`anchored`), or a bigger screen would pull them apart.
 *
 * `READY` are the designs that come with the game, and the first of them is what
 * everyone starts with.
 *
 * Pure.
 */
import type { Glass } from './glass';
import { freeSpot, onTop, SHAPES, type Shape, type Spot } from './room';

/** On her feet (or falling), or up on her wings. */
export type Mode = 'ground' | 'air';

const SIDES = ['left', 'middle', 'right'] as const;
const LEVELS = ['top', 'middle', 'bottom'] as const;
export type Corner = `${(typeof SIDES)[number]} ${(typeof LEVELS)[number]}`;

export interface Placement {
  readonly from: Corner;
  /** Its middle: points inward from that side and that level. From the middle, right and down are positive. */
  readonly x: number;
  readonly y: number;
  readonly size: number;
  /** Buttons only. Left out: a circle. */
  readonly shape?: Shape;
}

export type Places = Readonly<Record<string, Placement>>;

export interface Design {
  readonly name: string;
  readonly both: Places;
  readonly ground: Places;
  readonly air: Places;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export const SMALLEST = 0.5;
export const LARGEST = 2;
export const LONGEST_NAME = 24;
/** More text than this is not a design. */
export const LONGEST_TEXT = 100_000;
const FAR = 4000;

/** What each part of a design may name. Anything else in it is left out. */
export const PARTS = Object.freeze({
  both: ['stick', 'paces', 'view', 'menu', 'vitals', 'needs', 'map', 'quests', 'compass', 'place', 'alert', 'side'],
  ground: ['fly', 'hop', 'grab', 'eat', 'rest', 'travel', 'bite', 'grip'],
  air: ['up', 'down', 'land', 'grab', 'eat', 'bite', 'grip'],
});

/** How big a button is at size 1, points. A hexagon covers as much glass as the circle does. */
export const BUTTON: Readonly<Record<Shape, { readonly w: number; readonly h: number }>> = Object.freeze({
  circle: { w: 72, h: 72 },
  hexagon: { w: 67.5, h: 78 },
  'hexagon-flat': { w: 78, h: 67.5 },
});

// ---- The ones that come with the game ---------------------------------------

/** The stick at size 1, points across (`thumbs.ts`). */
const STICK_WIDE = 200;

/** So far from the right and from the bottom, where the right thumb is. */
const thumb = (x: number, y: number, shape: Shape = 'circle'): Placement => ({ from: 'right bottom', x, y, size: 1, shape });
const FLAT = 'hexagon-flat', POINT = 'hexagon';

export const READY: readonly Design[] = Object.freeze<Design[]>([
  {
    // Joshua's own, made in the game on his iPhone 15 Plus (2026-12-23): one column at the edge, as low as it goes.
    name: 'Standard',
    both: { stick: { from: 'left bottom', x: 75, y: 79, size: 0.75 }, paces: { from: 'middle bottom', x: -2.34, y: 24, size: 1 } },
    // Grab came later (v3.0.30): in the notch beside the lowest two, in the same place in the air. Eat came after it, in the next notch up, and Rest
    // (v3.0.40) in the lowest one farther in. Travel stands over that one,
    // and Bite (v3.0.50) in the notch farther in, low where the thumb gets to it fast. Grip (v3.0.54) stands over it, and both are in the same place in the air.
    ground: { fly: thumb(39, 105.52, FLAT), hop: thumb(39, 33.83, FLAT), grab: thumb(101.1, 69.68, FLAT), eat: thumb(101.1, 141.37, FLAT), rest: thumb(163.2, 33.83, FLAT), travel: thumb(163.2, 105.52, FLAT), bite: thumb(225.3, 69.68, FLAT), grip: thumb(225.3, 141.37, FLAT) },
    air: { up: thumb(39, 177.21, FLAT), down: thumb(39, 105.52, FLAT), land: thumb(39, 33.83, FLAT), grab: thumb(101.1, 69.68, FLAT), eat: thumb(101.1, 141.37, FLAT), bite: thumb(225.3, 69.68, FLAT), grip: thumb(225.3, 141.37, FLAT) },
  },
  {
    name: 'Circles',
    both: {},
    ground: { fly: thumb(50, 132), hop: thumb(50, 50), grab: thumb(132, 50), eat: thumb(132, 132), rest: thumb(214, 50), travel: thumb(214, 132), bite: thumb(286, 96), grip: thumb(286, 172) },
    air: { up: thumb(50, 132), down: thumb(50, 50), land: thumb(132, 50), grab: thumb(132, 132), eat: thumb(50, 214), bite: thumb(286, 96), grip: thumb(286, 172) },
  },
  {
    // Up right over Down, and Land in the notch between them.
    name: 'Small comb',
    both: {},
    ground: { fly: thumb(50, 117.5, FLAT), hop: thumb(50, 46, FLAT), grab: thumb(112, 81.75, FLAT), eat: thumb(112, 153.25, FLAT), rest: thumb(174, 46, FLAT), travel: thumb(174, 117.5, FLAT), bite: thumb(236, 81.75, FLAT), grip: thumb(236, 153.25, FLAT) },
    air: { up: thumb(50, 117.5, FLAT), down: thumb(50, 46, FLAT), land: thumb(112, 81.75, FLAT), grab: thumb(112, 153.25, FLAT), eat: thumb(174, 117.5, FLAT), bite: thumb(236, 81.75, FLAT), grip: thumb(236, 153.25, FLAT) },
  },
  {
    // The main one in the middle, with room for a whole ring round it: two, three, two.
    name: 'Honeycomb',
    both: {},
    ground: { hop: thumb(83.5, 115, POINT), fly: thumb(47.75, 177, POINT), grab: thumb(119.25, 53, POINT), eat: thumb(155, 115, POINT), rest: thumb(47.75, 53, POINT), travel: thumb(119.25, 177, POINT), bite: thumb(190.75, 53, POINT), grip: thumb(226.5, 115, POINT) },
    air: { up: thumb(83.5, 115, POINT), land: thumb(47.75, 177, POINT), down: thumb(47.75, 53, POINT), grab: thumb(119.25, 53, POINT), eat: thumb(155, 115, POINT), bite: thumb(190.75, 53, POINT), grip: thumb(226.5, 115, POINT) },
  },
]);

export const DEFAULT = READY[0];

/** The same design with every button in it: the ones it says nothing about stand where the game puts them. */
export const complete = (d: Design): Design => ({ ...d, both: { ...DEFAULT.both, ...d.both }, ground: { ...DEFAULT.ground, ...d.ground }, air: { ...DEFAULT.air, ...d.air } });

/** Buttons that designs were saved without. The next new one goes in here. */
const NEWCOMERS = ['eat', 'rest', 'travel', 'bite', 'grip'] as const;

/**
 * A design from before a button was there (Eat came with v3.0.38, Rest with v3.0.40, Grip with v3.0.54): the new one stands where the game puts it, unless she
 * has put something else there. Then it takes the nearest free place.
 */
export function withNewcomers(design: Design, glass: Glass): Design {
  const { stick } = { ...DEFAULT.both, ...design.both }, out = { ...design }, room = { left: glass.left, top: glass.top, right: glass.wide - glass.right, bottom: glass.high - glass.bottom };
  const spotOf = (p: Placement): Spot => {
    const shape = p.shape ?? 'circle', { w, h } = BUTTON[shape];
    return { ...pointOf(p, glass), w: w * p.size, h: h * p.size, shape };
  };
  for (const part of ['ground', 'air'] as const) {
    if (Object.keys(design[part]).length === 0) continue;
    for (const id of NEWCOMERS) {
      const usual = DEFAULT[part][id] as Placement | undefined;
      if (out[part][id] !== undefined || usual === undefined) continue;
      const want = spotOf(usual);
      const others = [{ ...pointOf(stick, glass), w: STICK_WIDE * stick.size, h: STICK_WIDE * stick.size, shape: 'circle' as const }, ...PARTS[part].filter((o) => o !== id).map((o) => spotOf(out[part][o] ?? DEFAULT[part][o]))];
      if (!others.some((o) => onTop(want, o))) continue;
      const at = freeSpot(want, others, room);
      if (at !== null) out[part] = { ...out[part], [id]: { ...measured(at, cornerOf(at, glass), glass), size: usual.size, shape: usual.shape } };
    }
  }
  return withMap(out, glass, spotOf);
}

/** The small map came with v3.0.51, into the corner where the quests were. Whoever had put those there herself keeps them, and it takes the nearest free place. */
const MAP = { x: 66, y: 112, w: 104, h: 104 }, QUESTS = { w: 210, h: 97 }, ABOVE = { x: 66, y: 33, w: 104, h: 46 };

function withMap(design: Design, glass: Glass, spotOf: (p: Placement) => Spot): Design {
  const { quests, map, stick } = { ...DEFAULT.both, ...design.both } as Record<string, Placement | undefined>;
  if (quests === undefined || map !== undefined) return design;
  const corner = ({ x, y, w, h }: typeof MAP): Spot => ({ ...pointOf({ from: 'right top', x, y, size: 1 }, glass), w, h });
  const hers: Spot = { ...pointOf(quests, glass), w: QUESTS.w * quests.size, h: QUESTS.h * quests.size }, want = corner(MAP);
  if (!onTop(want, hers)) return design;
  const wide = STICK_WIDE * (stick?.size ?? 1), { ground, air } = complete(design);
  const at = freeSpot(want, [hers, corner(ABOVE), ...(stick === undefined ? [] : [{ ...pointOf(stick, glass), w: wide, h: wide, shape: 'circle' as const }]), ...[...Object.values(ground), ...Object.values(air)].map(spotOf)], { left: glass.left, top: glass.top, right: glass.wide - glass.right, bottom: glass.high - glass.bottom });
  return at === null ? design : { ...design, both: { ...design.both, map: { ...measured(at, cornerOf(at, glass), glass), size: 1 } } };
}

// ---- Places and points -------------------------------------------------------

const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));

/** The corner nearest to a point: each way the screen has three parts. */
export function cornerOf({ x, y }: Point, glass: Glass): Corner {
  const third = (v: number, all: number): 0 | 1 | 2 => (v < all / 3 ? 0 : v > (all * 2) / 3 ? 2 : 1);
  return `${SIDES[third(x, glass.wide)]} ${LEVELS[third(y, glass.high)]}`;
}

/** Where on this screen a place is. */
export function pointOf({ from, x, y }: Placement, glass: Glass): Point {
  const [side, level] = from.split(' ');
  return {
    x: side === 'left' ? glass.left + x : side === 'right' ? glass.wide - glass.right - x : glass.wide / 2 + x,
    y: level === 'top' ? glass.top + y : level === 'bottom' ? glass.high - glass.bottom - y : glass.high / 2 + y,
  };
}

/** The same point of this screen, measured from a corner. */
export function measured(at: Point, from: Corner, glass: Glass): Point & { readonly from: Corner } {
  const [side, level] = from.split(' ');
  return {
    from,
    x: side === 'left' ? at.x - glass.left : side === 'right' ? glass.wide - glass.right - at.x : at.x - glass.wide / 2,
    y: level === 'top' ? at.y - glass.top : level === 'bottom' ? glass.high - glass.bottom - at.y : at.y - glass.high / 2,
  };
}

/** Points between the rims of two buttons that still stand together. */
const TOGETHER = 24;

/** Buttons that stand together measured from one corner, each where it was. */
export function anchored(places: Places, glass: Glass): Places {
  const all = Object.entries(places).map(([id, place]) => ({ id, place, at: pointOf(place, glass), reach: (BUTTON.circle.w * place.size) / 2, group: -1 }));
  const out: Record<string, Placement> = {};
  for (const first of all) {
    if (first.group >= 0) continue;
    const group = [first];
    first.group = 0;
    // The list grows while it is walked: a friend of a friend belongs to it too.
    for (const a of group) {
      for (const b of all) {
        if (b.group >= 0 || Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y) > a.reach + b.reach + TOGETHER) continue;
        b.group = 0;
        group.push(b);
      }
    }
    const middle = { x: group.reduce((s, b) => s + b.at.x, 0) / group.length, y: group.reduce((s, b) => s + b.at.y, 0) / group.length };
    const from = cornerOf(middle, glass);
    for (const { id, place, at } of group) out[id] = { ...place, ...measured(at, from, glass) };
  }
  return out;
}

// ---- As text -----------------------------------------------------------------

const own = (raw: unknown, key: string): unknown => (typeof raw === 'object' && raw !== null && Object.prototype.hasOwnProperty.call(raw, key) ? (raw as Record<string, unknown>)[key] : undefined);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function readPlace(raw: unknown, button: boolean): Placement | null {
  const from = own(raw, 'from'), x = own(raw, 'x'), y = own(raw, 'y'), size = own(raw, 'size') ?? 1, shape = own(raw, 'shape');
  if (typeof from !== 'string' || !isNumber(x) || !isNumber(y) || !isNumber(size)) return null;
  const [side, level, more] = from.split(' ');
  if (more !== undefined || !(SIDES as readonly string[]).includes(side) || !(LEVELS as readonly string[]).includes(level)) return null;
  return {
    from: from as Corner,
    x: clamp(x, side === 'middle' ? -FAR : 0, FAR),
    y: clamp(y, level === 'middle' ? -FAR : 0, FAR),
    size: clamp(size, SMALLEST, LARGEST),
    ...(button && SHAPES.includes(shape as Shape) ? { shape: shape as Shape } : {}),
  };
}

function readPlaces(raw: unknown, part: keyof typeof PARTS): Places {
  const out: Record<string, Placement> = {};
  for (const id of PARTS[part]) {
    const place = readPlace(own(raw, id), part !== 'both');
    if (place !== null) out[id] = place;
  }
  return out;
}

export const cleanName = (raw: unknown): string => (typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, LONGEST_NAME).trim() : '');

/** Anything at all turned into a design that is safe to use, or null when it isn't one. */
export function readDesign(raw: unknown): Design | null {
  if (!isNumber(own(raw, 'dominionHud'))) return null;
  return { name: cleanName(own(raw, 'name')), both: readPlaces(own(raw, 'both'), 'both'), ground: readPlaces(own(raw, 'ground'), 'ground'), air: readPlaces(own(raw, 'air'), 'air') };
}

/** Text somebody pasted. There may be words round it, and a phone may have bent its quotation marks. */
export function parseDesign(text: string): Design | null {
  if (text.length > LONGEST_TEXT) return null;
  const body = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  for (const attempt of [body, body.replace(/[\u201c\u201d\u201e]/g, '"')]) {
    try {
      return readDesign(JSON.parse(attempt));
    } catch {
      // Not like that.
    }
  }
  return null;
}

const tidy = (v: number): number => Number(v.toFixed(2));

/** A design as text to copy or to put in a file, one control to a line. */
export function designText(design: Design, glass?: Glass): string {
  const { name, ...parts } = complete(design);
  const line = (id: string, p: Placement): string => {
    const words = Object.entries({ ...p, x: tidy(p.x), y: tidy(p.y), size: tidy(p.size) }).map(([key, v]) => `"${key}": ${JSON.stringify(v)}`);
    return `    "${id}": { ${words.join(', ')} }`;
  };
  const part = (id: keyof typeof PARTS): string => {
    const lines = Object.entries(parts[id]).map(([control, p]) => line(control, p));
    return `  "${id}": {${lines.length === 0 ? '' : `\n${lines.join(',\n')}\n  `}}`;
  };
  const head = [`  "dominionHud": 1`, `  "name": ${JSON.stringify(name)}`];
  if (glass !== undefined) head.push(`  "madeOn": "${glass.wide} x ${glass.high}"`);
  return `{\n${[...head, part('both'), part('ground'), part('air')].join(',\n')}\n}\n`;
}
