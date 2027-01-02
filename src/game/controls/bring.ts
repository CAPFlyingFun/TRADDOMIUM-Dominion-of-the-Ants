/**
 * A DESIGN FROM UP TO v3.0.110, MADE ONE OF TODAY'S. Then there was one big button that did whatever was before her, five slots on pages, and by choice a button for each thing instead. Now there are the five buttons that never do
 * anything else, ten slots, and a pill for what is before her (`hotbar/sets.ts`, `interact.ts`).
 *
 *   NOTHING MOVED    she has today's Standard, for the same hand
 *   ANYTHING MOVED   she keeps it. What she has put somewhere stays there, and how she is stays at the bottom or in the corner as it was. The big button's place is Bite's, or that of whichever of the five she had put on it. The others stand in free places round
 *                    hers, as far as there are any, and cover nothing. The slots stay where she had them, and are as big as she had them if ten of them have room there
 *   ONE FOR EACH     what was a button of its own and still is one stays where it was. The pill is where Eat was. Rest and Travel are in the slots
 *
 * GRIP had a button up to v3.0.119. It is left out of any design that has it, and everything else stays just where it stood with it (`ungripped`).
 *
 * All of it is worked out once, on the glass she plays on, and written down: from then on it is hers.
 *
 * Pure.
 */
import { BUTTON, FREE, isPlain, measured, LAID, pointOf, renewed, SMALLEST, WAS, whole, type Design, type Look, type Looks, type Mode, type Placement, type Places } from './design';
import type { Missing } from './devices';
import type { Glass } from './glass';
import { aside, barBox, boxOf, freed, laidSpots, LEAST, placed, placesFor, rowsOf, type Kit } from './places';
import { inside, onTop, type Spot } from './room';

export interface Before {
  /** What was on the big button. */
  readonly main?: string;
  /** She had a button for each thing. */
  readonly each?: boolean;
}

const EMPTY = { both: {}, ground: {}, air: {} } as const;
/** From the middle of Bite to where another one is wanted, points, for the right hand: right and down. As the arc has it (`places.ts`). */
const ROUND: Readonly<Record<string, readonly [number, number]>> = { bite: [0, 0], sting: [10, -94], grip: [-87, 16], grab: [-70, -60], hop: [-58, -136], land: [-114, -172] };
/** The smallest a button may get to find room, and how far the slots may move from where she had them, points. */
const SMALL = 44 / BUTTON.circle.w, FAR = 150;

/** What a control was called then, by what it is called now. */
function named(looks: Looks | undefined, main: string, each: boolean): Looks | undefined {
  const out: Record<string, Look> = {};
  for (const [id, look] of Object.entries(looks ?? {})) {
    const now = id === 'main' ? (each ? null : main) : id === 'eat' ? (each ? 'act' : null) : id === 'rest' || id === 'travel' || (!each && ['bite', 'grab', 'land'].includes(id)) || id === FREE ? null : id;
    if (now !== null) out[now] = look;
  }
  return Object.keys(out).length === 0 ? undefined : out;
}

/** `hers`: what she had put somewhere, by the name it had then. Of those the ones that are still there, by today's. */
function kept(hers: Places, mode: Mode, main: string, each: boolean): Record<string, Placement> {
  const out: Record<string, Placement> = {}, put = (id: string, p: Placement | undefined): void => {
    if (p !== undefined && LAID[mode].includes(id)) out[id] = p;
  };
  for (const id of ['hop', 'fly', 'down', 'up', 'more']) put(id, hers[id]);
  if (each) {
    for (const id of ['bite', 'grip', 'grab', 'land']) put(id, hers[id]);
    put('act', hers.eat);
  } else {
    // Up in the air the big one landed her.
    put(mode === 'air' ? 'land' : main, hers.main);
    put('act', hers.act);
  }
  return out;
}

/** `design`: one that is `old`. `edges`: the glass she plays on, held sideways. */
export function brought(design: Design, edges: Glass, missing: Missing, kit: Kit, { main: was = 'bite', each = false }: Before = {}): Design {
  if (design.old !== true) return ungripped(design, edges, missing, kit);
  const { left } = design, hand = left === true ? { left } : {};
  if (isPlain(design)) return { name: '', ...hand, ...EMPTY };
  const now = renewed(design, edges), glass = whole(edges), main = was === 'sting' ? was : 'bite', looks = named(now.looks, main, each);
  // One for each that she hadn't moved stood where the game had it then, and it is those that she knows.
  const then = (mode: Mode): Places => (each ? { ...Object.fromEntries(Object.entries(WAS[mode]).map(([id, p]) => [id, { ...p, ...measured(pointOf(p, edges), p.from, glass) }])), ...now[mode] } : now[mode]);
  const base: Design = { name: design.name, ...hand, ...(design.free === true ? { free: true as const } : {}), ...(looks === undefined ? {} : { looks }), both: now.both, ground: kept(then('ground'), 'ground', main, each), air: kept(then('air'), 'air', main, each) };
  return bare(fitted(freed(base, edges, missing, kit), edges, missing, kit));
}

/** Is it one from before, or does it have a button there is none for any more? */
export const isFromBefore = ({ old, looks, ground, air }: Design): boolean => old === true || [looks ?? {}, ground, air].some((part) => FREE in part);

/** The same without that button. */
export function bare(design: Design): Design {
  const without = <T>(part: Readonly<Record<string, T>>): Readonly<Record<string, T>> => Object.fromEntries(Object.entries(part).filter(([id]) => id !== FREE)), { looks, ...rest } = design, left = without(looks ?? {});
  return { ...rest, ...(Object.keys(left).length === 0 ? {} : { looks: left }), ground: without(design.ground), air: without(design.air) };
}

/** One of today's with that button in it. Whatever had made way for it on this glass stays there, and says so from now on. */
export function ungripped(design: Design, edges: Glass, missing: Missing, kit: Kit): Design {
  const now = bare(design), glass = whole(edges), was = placesFor(design, edges, missing, kit), is = placesFor(now, edges, missing, kit);
  const stays = (mode: Mode): Places => Object.fromEntries(Object.entries(was[mode]).filter(([id, p]) => {
    const a = pointOf(p, glass), b = is[mode][id] === undefined ? null : pointOf(is[mode][id], glass);
    return id !== FREE && now[mode][id] === undefined && b !== null && Math.hypot(a.x - b.x, a.y - b.y) > 0.1;
  }));
  return { ...now, ground: { ...stays('ground'), ...now.ground }, air: { ...stays('air'), ...now.air } };
}

/** With a place for everything that is new, round what she has. */
function fitted(design: Design, edges: Glass, missing: Missing, kit: Kit): Design {
  const glass = whole(edges), room = { left: 0, top: 0, right: glass.wide, bottom: glass.high }, side = design.left === true ? -1 : 1, laid = laidSpots(design, placesFor(design, edges, missing, kit), edges, missing);
  const round = (id: string): boolean => LAID.ground.includes(id) || LAID.air.includes(id), hers = (mode: Mode): Spot[] => Object.entries(design[mode]).map(([id, p]) => spotOf(id, p));
  const spotOf = (id: string, p: Placement): Spot => {
    const box = boxOf(id), { w, h } = box ?? BUTTON[p.shape ?? 'circle'];
    return { ...pointOf(p, glass), w: w * p.size, h: h * p.size, ...(box === undefined ? { shape: p.shape ?? 'circle' } : {}) };
  };
  // Words that come and go may be under a button, as they always could. Everything else is in the way.
  const still: Spot[] = laid.filter(({ id }) => !round(id) && id !== 'hotbar' && id !== 'chat' && id !== 'alert'), taken = [...still, ...hers('ground'), ...hers('air')];
  const isFree = (s: Spot, others: readonly Spot[]): boolean => {
    const on = inside(s, room);
    return Math.hypot(on.x - s.x, on.y - s.y) < 0.1 && !others.some((o) => onTop(s, o, 0.5));
  };
  /** The nearest free place, a little smaller if there is none for all of it. */
  const find = (want: Spot, others: readonly Spot[], least: number): Spot | null => {
    for (let by = 1; by >= least - 1e-6; by -= 0.05) {
      const spot = aside({ ...want, w: want.w * by, h: want.h * by }, others, room, 4, missing.round);
      if (isFree(spot, others)) return spot;
    }
    return null;
  };

  // The slots first: they have the least choice.
  let { both, looks } = design;
  const old = both.hotbar;
  if (old !== undefined) {
    const at = pointOf(old, glass), upright = looks?.hotbar?.upright === true, lie = (double: boolean): Spot & { readonly size: number } => {
      const { w, h } = barBox(rowsOf({ looks: { hotbar: { ...(upright ? { upright } : {}), ...(double ? { double } : {}) } } })), size = Math.max(LEAST, Math.min(old.size, (glass.wide - 8) / w, (glass.high - 8) / h));
      return { ...at, w: w * size, h: h * size, size };
    };
    for (const double of upright ? [false] : [false, true]) {
      const want = lie(double), spot = find(want, taken, LEAST / want.size);
      if (spot === null || (!double && !upright && Math.hypot(spot.x - at.x, spot.y - at.y) > FAR)) continue;
      both = { ...both, hotbar: placed(spot, { ...old, size: (want.size * spot.w) / want.w }, glass) };
      if (double) looks = { ...looks, hotbar: { ...looks?.hotbar, double: true } };
      taken.push(spot);
      break;
    }
  } else {
    const bar = laid.find(({ id }) => id === 'hotbar');
    if (bar !== undefined) taken.push(bar);
  }

  const parts: Record<Mode, Record<string, Placement>> = { ground: { ...design.ground }, air: { ...design.air } }, usual = placesFor({ ...design, both }, edges, missing, kit);
  const shape = design.ground.hop?.shape ?? design.ground.bite?.shape ?? usual.ground.bite.shape, size = Math.min(1.1, Math.max(0.8, design.ground.hop?.size ?? design.ground.bite?.size ?? 1));
  const lay = (id: string, mode: Mode): void => {
    if (parts[mode][id] !== undefined || (mode === 'air' && parts.ground[id] !== undefined)) return;
    const bite = parts.ground.bite ?? usual.ground.bite, from = pointOf(bite, glass), by = ROUND[id], own = usual[mode][id], box = boxOf(id), p: Placement = by === undefined ? own : { ...own, ...(box === undefined ? { size, shape } : {}) };
    const middle = by === undefined ? {} : { x: from.x + by[0] * side, y: from.y + by[1] }, spot = find(inside({ ...spotOf(id, p), ...middle }, room), taken, (box === undefined ? SMALL : 1) / p.size) ?? inside({ ...spotOf(id, p), ...middle }, room);
    const now = box === undefined ? { ...p, size: Math.max(SMALLEST, spot.w / BUTTON[p.shape ?? 'circle'].w) } : p;
    parts[mode][id] = placed(spot, now, glass);
    taken.push(spot);
  };
  for (const id of ['bite', 'sting', 'grip', 'grab', 'hop', ...(kit.wings ? ['fly'] : []), 'more', 'act']) lay(id, 'ground');
  if (kit.wings) lay('land', 'air');
  return { ...design, free: true, ...(looks === undefined ? {} : { looks }), both, ...parts };
}
