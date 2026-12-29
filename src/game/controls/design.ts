/**
 * A HUD DESIGN: where every control is, how big, and what shape the buttons have.
 * It can be saved under a name, copied as text, sent, and loaded on any phone.
 *
 * THE BUTTONS HAVE TWO LAYOUTS, one for on the ground and one for in the air.
 * Everything else (the stick, the compass, View) has one place for both.
 *
 * A PLACE IS MEASURED FROM A CORNER OF THE GLASS, in points: "50 from the right and 46
 * from the bottom". So a honeycomb is still one on a phone of another size. Buttons that
 * stand together are measured from the same corner (`anchored`), or a bigger screen would
 * pull them apart. Up to v3.0.55 it was measured inside what the phone's own edges take
 * (`measure: 1`). Such a design is made one of today's before it is worn (`renewed`), with every
 * piece where it was on the glass.
 *
 * `READY` are the designs that come with the game. Where everything stands that nobody
 * has moved is `places.ts`: a design says only what was moved.
 *
 * Pure.
 */
import type { Glass } from './glass';
import { SHAPES, type Shape } from './room';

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

/** How a control looks, wherever it stands. */
export interface Look {
  /** How well it is to be seen, `FAINTEST` .. 1. Left out: 1. */
  readonly opacity?: number;
  /** The hotbar: its slots one over the other, and without a word under each picture. */
  readonly upright?: true;
  readonly bare?: true;
  /** How she is (`needs`): in a panel under her portrait, five bars with a number each, and her growth beside her name, as it was up to v3.0.65 (`isLow`). */
  readonly corner?: true;
}
export type Looks = Readonly<Record<string, Look>>;

export type Places = Readonly<Record<string, Placement>>;

export interface Design {
  readonly name: string;
  /** For the other hand: the stick is on the right and the buttons on the left, and so is all of it that she hasn't moved herself. */
  readonly left?: true;
  /** Nothing the game places makes way for what she has moved (`places.ts`): she has moved it since v3.0.67. */
  readonly free?: true;
  /** Its places are from inside the phone's own edges, as they were up to v3.0.55. */
  readonly measure?: 1;
  /** By the name a control has on the ground. */
  readonly looks?: Looks;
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
export const FAINTEST = 0.25;
export const LONGEST_NAME = 24;
/** More text than this is not a design. */
export const LONGEST_TEXT = 100_000;
const FAR = 4000;

/** What each part of a design may name. Anything else in it is left out. */
export const PARTS = Object.freeze({
  both: ['stick', 'paces', 'view', 'menu', 'vitals', 'needs', 'growth', 'map', 'quests', 'compass', 'place', 'alert', 'side', 'hotbar', 'chat'],
  ground: ['fly', 'hop', 'grab', 'eat', 'rest', 'travel', 'bite', 'grip', 'main', 'act', 'more'],
  air: ['up', 'down', 'land', 'grab', 'eat', 'bite', 'grip', 'main', 'act', 'more'],
});

/** A hotbar for most of what she does and one button that says what it would do (v3.0.56), or a button for each. */
export const BUTTON_SETS = [{ id: 'hotbar', label: 'Hotbar' }, { id: 'each', label: 'One for each' }] as const;
export type Buttons = (typeof BUTTON_SETS)[number]['id'];
/** Which buttons there are then. A design keeps the places of both, so whoever turns back finds hers as it was. */
export const PAD: Readonly<Record<Buttons, Readonly<Record<Mode, readonly string[]>>>> = Object.freeze({
  hotbar: { ground: ['hop', 'fly', 'main', 'act', 'more'], air: ['down', 'up', 'main', 'act', 'more'] },
  each: { ground: ['fly', 'hop', 'grab', 'eat', 'rest', 'travel', 'bite', 'grip'], air: ['up', 'down', 'land', 'grab', 'eat', 'bite', 'grip'] },
});

/** How big a button is at size 1, points. A hexagon covers as much glass as the circle does. */
export const BUTTON: Readonly<Record<Shape, { readonly w: number; readonly h: number }>> = Object.freeze({
  circle: { w: 72, h: 72 },
  hexagon: { w: 67.5, h: 78 },
  'hexagon-flat': { w: 78, h: 67.5 },
});

// ---- The ones that come with the game ---------------------------------------

/** The stick at size 1, points across (`thumbs.ts`). */
export const STICK_WIDE = 200;

/** So far from the right and from the bottom, where the right thumb is. */
const thumb = (x: number, y: number, shape: Shape = 'circle'): Placement => ({ from: 'right bottom', x, y, size: 1, shape });
const FLAT = 'hexagon-flat', POINT = 'hexagon';

const SINGLE: readonly Design[] = Object.freeze<Design[]>([
  {
    // Joshua's own, made in the game on his iPhone 15 Plus (2026-12-23): one column at the edge, as low as it goes.
    name: 'Standard', measure: 1,
    both: { stick: { from: 'left bottom', x: 75, y: 79, size: 0.75 }, paces: { from: 'middle bottom', x: -2.34, y: 24, size: 1 } },
    // Grab came later (v3.0.30): in the notch beside the lowest two, in the same place in the air. Eat came after it, in the next notch up, and Rest
    // (v3.0.40) in the lowest one farther in. Travel stands over that one,
    // and Bite (v3.0.50) in the notch farther in, low where the thumb gets to it fast. Grip (v3.0.54) stands over it, and both are in the same place in the air.
    ground: { fly: thumb(39, 105.52, FLAT), hop: thumb(39, 33.83, FLAT), grab: thumb(101.1, 69.68, FLAT), eat: thumb(101.1, 141.37, FLAT), rest: thumb(163.2, 33.83, FLAT), travel: thumb(163.2, 105.52, FLAT), bite: thumb(225.3, 69.68, FLAT), grip: thumb(225.3, 141.37, FLAT) },
    air: { up: thumb(39, 177.21, FLAT), down: thumb(39, 105.52, FLAT), land: thumb(39, 33.83, FLAT), grab: thumb(101.1, 69.68, FLAT), eat: thumb(101.1, 141.37, FLAT), bite: thumb(225.3, 69.68, FLAT), grip: thumb(225.3, 141.37, FLAT) },
  },
  {
    name: 'Circles', measure: 1,
    both: {},
    ground: { fly: thumb(50, 132), hop: thumb(50, 50), grab: thumb(132, 50), eat: thumb(132, 132), rest: thumb(214, 50), travel: thumb(214, 132), bite: thumb(286, 96), grip: thumb(286, 172) },
    air: { up: thumb(50, 132), down: thumb(50, 50), land: thumb(132, 50), grab: thumb(132, 132), eat: thumb(50, 214), bite: thumb(286, 96), grip: thumb(286, 172) },
  },
  {
    // Up right over Down, and Land in the notch between them.
    name: 'Small comb', measure: 1,
    both: {},
    ground: { fly: thumb(50, 117.5, FLAT), hop: thumb(50, 46, FLAT), grab: thumb(112, 81.75, FLAT), eat: thumb(112, 153.25, FLAT), rest: thumb(174, 46, FLAT), travel: thumb(174, 117.5, FLAT), bite: thumb(236, 81.75, FLAT), grip: thumb(236, 153.25, FLAT) },
    air: { up: thumb(50, 117.5, FLAT), down: thumb(50, 46, FLAT), land: thumb(112, 81.75, FLAT), grab: thumb(112, 153.25, FLAT), eat: thumb(174, 117.5, FLAT), bite: thumb(236, 81.75, FLAT), grip: thumb(236, 153.25, FLAT) },
  },
  {
    // The main one in the middle, with room for a whole ring round it: two, three, two.
    name: 'Honeycomb', measure: 1,
    both: {},
    ground: { hop: thumb(83.5, 115, POINT), fly: thumb(47.75, 177, POINT), grab: thumb(119.25, 53, POINT), eat: thumb(155, 115, POINT), rest: thumb(47.75, 53, POINT), travel: thumb(119.25, 177, POINT), bite: thumb(190.75, 53, POINT), grip: thumb(226.5, 115, POINT) },
    air: { up: thumb(83.5, 115, POINT), land: thumb(47.75, 177, POINT), down: thumb(47.75, 53, POINT), grab: thumb(119.25, 53, POINT), eat: thumb(155, 115, POINT), bite: thumb(190.75, 53, POINT), grip: thumb(226.5, 115, POINT) },
  },
]);

/** Where everything stood up to v3.0.55. */
const WAS = SINGLE[0];

/** What there is to load, by the buttons she has. With a hotbar everything stands where the game puts it, for the one hand or the other. */
export const READY: Readonly<Record<Buttons, readonly Design[]>> = Object.freeze({
  hotbar: [
    { name: 'Standard', both: {}, ground: {}, air: {} },
    { name: 'Left-handed', left: true, both: {}, ground: {}, air: {} },
    // The Standard up to v3.0.65, Joshua's own picture of it.
    { name: 'Bars in the corner', looks: { needs: { corner: true } }, both: {}, ground: {}, air: {} },
  ],
  each: SINGLE,
});

/**
 * HOW SHE IS, AT THE BOTTOM: one wide block in the middle of the lower edge under what she can do, health with stamina under it, food and water in a circle to
 * either side, and her growth on top. The Standard since v3.0.66 (Joshua, 2026-12-27: "Yes, make it the standard"). A button for each thing has no hotbar to
 * go with it, and keeps the panel in the corner.
 */
export const isLow = ({ looks }: Pick<Design, 'looks'>, buttons: Buttons): boolean => buttons === 'hotbar' && looks?.needs?.corner !== true;

/** All of the glass, whatever the phone's edges take of it. */
export const whole = ({ wide, high }: Pick<Glass, 'wide' | 'high'>): Glass => ({ wide, high, left: 0, right: 0, top: 0, bottom: 0 });

const map = (places: Places, to: (p: Placement, id: string) => Placement | null): Places => Object.fromEntries(Object.entries(places).flatMap(([id, p]) => {
  const now = to(p, id);
  return now === null ? [] : [[id, now]];
}));

const isSame = (a: Placement, b: Placement | undefined): boolean => b !== undefined && a.from === b.from && Math.abs(a.x - b.x) < 0.1 && Math.abs(a.y - b.y) < 0.1 && Math.abs(a.size - b.size) < 1e-3 && a.shape === b.shape;

/** A design from up to v3.0.55 as one of today's: every piece stays where it is on this glass. What stood where the game had put it hasn't been moved, and goes where the game puts it now. */
export function renewed({ measure, ...d }: Design, glass: Glass): Design {
  if (measure !== 1) return d;
  const part = (id: 'both' | Mode): Places => map(d[id], (p, piece) => (isSame(p, WAS[id][piece]) ? null : { ...p, ...measured(pointOf(p, glass), p.from, whole(glass)) }));
  return { ...d, both: part('both'), ground: part('ground'), air: part('air') };
}
/** The single buttons as they stood then, on this glass. */
export const oldPlaces = (glass: Glass): Pick<Design, 'both' | Mode> => {
  const part = (id: 'both' | Mode): Places => map(WAS[id], (p) => ({ ...p, ...measured(pointOf(p, glass), p.from, whole(glass)) }));
  return { both: part('both'), ground: part('ground'), air: part('air') };
};

/** The same place on the other side of the screen. */
export const across = (p: Placement): Placement => ({ ...p, from: p.from.replace(/left|right/, (side) => (side === 'left' ? 'right' : 'left')) as Corner, x: p.from.startsWith('middle') ? -p.x : p.x });
/** What the thumbs have besides the buttons. */
const THUMBS = ['stick', 'paces', 'hotbar'];

/** For the other hand: everything the thumbs have on the other side. What only says something stays. */
export function mirrored({ left, ...d }: Design): Design {
  return { ...d, both: map(d.both, (p, id) => (THUMBS.includes(id) ? across(p) : p)), ground: map(d.ground, across), air: map(d.air, across), ...(left === true ? {} : { left: true as const }) };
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

/** Every control by the name it has on the ground, or its only one. */
const NAMES = [...new Set([...PARTS.both, ...PARTS.ground, 'land'])];

/** Only what is out of the ordinary. */
export function cleanLook(raw: unknown): Look {
  const opacity = own(raw, 'opacity');
  return {
    ...(isNumber(opacity) && opacity < 1 ? { opacity: Math.max(FAINTEST, opacity) } : {}),
    ...(own(raw, 'upright') === true ? { upright: true as const } : {}),
    ...(own(raw, 'bare') === true ? { bare: true as const } : {}),
    ...(own(raw, 'corner') === true ? { corner: true as const } : {}),
  };
}

function readLooks(raw: unknown): Looks | undefined {
  const all = NAMES.map((id) => [id, cleanLook(own(raw, id))] as const).filter(([, look]) => Object.keys(look).length > 0);
  return all.length === 0 ? undefined : Object.fromEntries(all);
}

export const cleanName = (raw: unknown): string => (typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim().slice(0, LONGEST_NAME).trim() : '');

/** What a design says it is, `dominionHud`. 1: its places are from inside the phone's edges (`measure`). Up to 2 how she is stood in the corner, unless it said `wide`. */
export const VERSION = 3;

/** Anything at all turned into a design that is safe to use, or null when it isn't one. One from before looks as it did then. */
export function readDesign(raw: unknown): Design | null {
  const version = own(raw, 'dominionHud');
  if (!isNumber(version)) return null;
  const read = readLooks(own(raw, 'looks')), stays = version < 3 && own(own(own(raw, 'looks'), 'needs'), 'wide') !== true;
  const looks = stays ? { ...read, needs: { ...read?.needs, corner: true as const } } : read;
  return { name: cleanName(own(raw, 'name')), ...(own(raw, 'left') === true ? { left: true as const } : {}), ...(own(raw, 'free') === true ? { free: true as const } : {}), ...(version < 2 ? { measure: 1 as const } : {}), ...(looks === undefined ? {} : { looks }), both: readPlaces(own(raw, 'both'), 'both'), ground: readPlaces(own(raw, 'ground'), 'ground'), air: readPlaces(own(raw, 'air'), 'air') };
}

/**
 * The one she has on. Whoever has moved nothing, changed nothing and given it no name of her own has the Standard, or the one for the left hand, and with that
 * what it looks like now.
 */
export function readWorn(raw: unknown): Design | null {
  const d = readDesign(raw);
  if (d === null || own(raw, 'dominionHud') === VERSION || (d.name !== '' && !Object.values(READY).flat().some(({ name }) => name === d.name))) return d;
  const { looks, ...rest } = d, isMoved = (['both', 'ground', 'air'] as const).some((part) => Object.entries(d[part]).some(([id, p]) => d.measure !== 1 || !isSame(p, WAS[part][id])));
  return isMoved || Object.entries(looks ?? {}).some(([id, look]) => Object.keys(look).length > (id === 'needs' && look.corner === true ? 1 : 0)) ? d : rest;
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
export function designText({ name, left, free, measure, looks, ...parts }: Design, glass?: Glass): string {
  const line = ([id, says]: readonly [string, object]): string => `    "${id}": { ${Object.entries(says).map(([key, v]) => `"${key}": ${JSON.stringify(typeof v === 'number' ? tidy(v) : v)}`).join(', ')} }`;
  const part = (id: keyof typeof PARTS | 'looks', from: Readonly<Record<string, object>> = parts[id as keyof typeof PARTS]): string => {
    const lines = Object.entries(from).map(line);
    return `  "${id}": {${lines.length === 0 ? '' : `\n${lines.join(',\n')}\n  `}}`;
  };
  const head = [`  "dominionHud": ${measure ?? VERSION}`, `  "name": ${JSON.stringify(name)}`];
  if (left === true) head.push('  "left": true');
  if (free === true) head.push('  "free": true');
  if (glass !== undefined) head.push(`  "madeOn": "${glass.wide} x ${glass.high}"`);
  if (looks !== undefined) head.push(part('looks', looks));
  return `{\n${[...head, part('both'), part('ground'), part('air')].join(',\n')}\n}\n`;
}
