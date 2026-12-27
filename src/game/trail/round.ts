/**
 * THE SHORTEST WAY over the ground from here to there: the straight one, and where something stands in it, the shortest there is round that.
 *
 * It goes along the straight way first, which is nearly always free. Where it isn't, the way round is looked for on a grid as fine as what stands there is
 * wide (A*), and that is pulled tight like a string: straight to where it just gets past, close by, and straight on.
 *
 * WHAT ONLY LIES THERE could be walked over, but an ant goes on the ground where she can (Joshua, 2026-12-27: some seven times in ten, and never over a big
 * thing that could be carried off): so it is gone round too, as long as that is no great way (`wayOnGround`). Three small things in ten she walks over, always
 * the same ones, and where everything is covered she goes straight on over it.
 *
 * All of it is a little work at a time: a `yield` is where a frame may stop.
 *
 * Pure.
 */
import { stableHash } from '../../engine/world/random';

/** Somewhere on the ground: wx and wz. */
export interface Flat {
  readonly x: number;
  readonly z: number;
}

/** How far the nearest surface is at an ant's height over the ground, cm. Under it or in something: less than nothing. */
export type RoomAt = (x: number, z: number) => number;

type Work<T> = Generator<undefined, T>;

/** It keeps so far from what it goes round, cm, and looks for the way with a little more, for then it isn't caught on it again when it goes on. */
const ROOM = 0.3, SPARE = 0.12;
/** From one place on a line to the next, cm: no stem is so thin that it stands between two, and where there is nothing near it takes longer steps. */
const FINE = 0.42, COARSE = 1;
/** What stands in the way is followed through for so long, cm. */
const THICK = 160;
/** The grid: so many of its cells to what is in the way, none smaller or bigger than this, cm. So far to either side it reaches, by how thick that is, and besides. */
const CELLS = 9, SMALLEST = 0.45, BIGGEST = 5, WIDE = 1.3, BESIDES = 7;
/** So many cells are looked at before it tries again with coarser ones and more room, and so often. */
const PATIENCE = 900, TRIES = 3, COARSER = 2.4;
/** So far on toward the goal it has to be free, cm, before it leaves what it goes round. */
const SEES = 42;
/** So many places are looked at before a frame may stop. */
const PIECE = 6;
/** Round what only lies there it is looked for no longer than this, in cells. */
const BRIEFLY = 320;
/** It may be so much longer than straight over it, cm, and besides so many times what is lying in the way: a small thing, and a big one. */
const DETOUR = 0.8, FOR_SMALL = 1.2, FOR_BIG = 4;
/** As wide as this at the most, cm, the room beside it counted in, a thing is small. So many of those are walked over. */
const SMALL = 2.6, OVER = 0.3;
const SALT = 0x0f007;

const far = (a: Flat, b: Flat): number => Math.hypot(b.x - a.x, b.z - a.z);
const between = (a: Flat, b: Flat, t: number): Flat => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });

export const lengthOf = (line: readonly Flat[]): number => line.reduce((sum, p, i) => (i === 0 ? 0 : sum + far(line[i - 1], p)), 0);

/** The place so far along a line, cm. */
export function alongIt(line: readonly Flat[], cm: number): Flat {
  let left = cm;
  for (let i = 1; i < line.length; i += 1) {
    const long = far(line[i - 1], line[i]);
    if (left <= long && long > 0) return between(line[i - 1], line[i], left / long);
    left -= long;
  }
  return line[line.length - 1];
}

/** How far one gets straight from a toward b, cm. All of it: it is free. */
function* gets(a: Flat, b: Flat, room: RoomAt, needs: number): Work<number> {
  const long = far(a, b);
  let last = 0;
  for (let s = 0, k = 1; ; k += 1) {
    const p = between(a, b, long > 0 ? s / long : 0), free = room(p.x, p.z);
    if (free <= needs) return last;
    if (s >= long) return long;
    last = s;
    // Nothing is nearer than that, so nothing is overlooked.
    s = Math.min(long, s + Math.min(COARSE, Math.max(FINE, free - needs)));
    if (k % PIECE === 0) yield;
  }
}

/** Out again on the other side of what begins at `from`, on the way to `to`: how far that is, cm, or null: it doesn't end. */
function* comesOut(from: Flat, to: Flat, room: RoomAt): Work<number | null> {
  const long = far(from, to);
  let clear = 0;
  for (let s = FINE, k = 1; s <= Math.min(long, THICK); k += 1) {
    const p = between(from, to, s / long), free = room(p.x, p.z);
    clear = free > ROOM + SPARE ? clear + 1 : 0;
    // One gap between two stems isn't the other side.
    if (clear >= 3) return s;
    s += Math.max(FINE, Math.min(COARSE * 2, -free));
    if (k % PIECE === 0) yield;
  }
  return null;
}

/** On a grid laid along the way from a to b. Null: there is none within reach. */
function* search(a: Flat, b: Flat, cell: number, wide: number, room: RoomAt, patience: number): Work<Flat[] | null> {
  const long = far(a, b), ux = (b.x - a.x) / long, uz = (b.z - a.z) / long, n = Math.max(1, Math.round(long / cell)), by = long / n, side = Math.ceil(wide / cell), back = Math.ceil(wide / by), across = 2 * side + 1;
  const at = (i: number, k: number): Flat => ({ x: a.x + ux * i * by - uz * k * cell, z: a.z + uz * i * by + ux * k * cell });
  const name = (i: number, k: number): number => (i + back) * across + k + side;
  interface Cell { readonly i: number; readonly k: number; readonly came: Cell | null; readonly gone: number; readonly all: number; }
  const open: Cell[] = [], best = new Map<number, number>(), free = new Map<number, boolean>(), needs = ROOM + SPARE;
  const isFree = (i: number, k: number): boolean => {
    const id = name(i, k), known = free.get(id);
    if (known !== undefined) return known;
    const p = at(i, k), is = (i === 0 && k === 0) || (i === n && k === 0) || room(p.x, p.z) > needs;
    free.set(id, is);
    return is;
  };
  const ahead = (i: number, k: number): number => Math.hypot((n - i) * by, k * cell);
  const push = (c: Cell): void => {
    let j = open.push(c) - 1;
    for (; j > 0; ) {
      const up = (j - 1) >> 1;
      if (open[up].all <= c.all) break;
      open[j] = open[up];
      j = up;
    }
    open[j] = c;
  };
  const pop = (): Cell => {
    const top = open[0], c = open.pop() as Cell;
    if (open.length === 0) return top;
    let j = 0;
    for (;;) {
      let down = 2 * j + 1;
      if (down >= open.length) break;
      if (down + 1 < open.length && open[down + 1].all < open[down].all) down += 1;
      if (open[down].all >= c.all) break;
      open[j] = open[down];
      j = down;
    }
    open[j] = c;
    return top;
  };
  push({ i: 0, k: 0, came: null, gone: 0, all: long });
  best.set(name(0, 0), 0);
  for (let looked = 0; open.length > 0 && looked < patience; looked += 1) {
    const c = pop();
    if (c.gone > (best.get(name(c.i, c.k)) as number)) continue;
    if (c.i === n && c.k === 0) {
      const line: Flat[] = [];
      for (let o: Cell | null = c; o !== null; o = o.came) line.push(at(o.i, o.k));
      return line.reverse();
    }
    for (let di = -1; di <= 1; di += 1) for (let dk = -1; dk <= 1; dk += 1) {
      const i = c.i + di, k = c.k + dk;
      if ((di === 0 && dk === 0) || i < -back || i > n + back || Math.abs(k) > side || !isFree(i, k)) continue;
      const gone = c.gone + Math.hypot(di * by, dk * cell), id = name(i, k);
      if (gone >= (best.get(id) ?? Infinity) - 1e-9) continue;
      best.set(id, gone);
      push({ i, k, came: c, gone, all: gone + ahead(i, k) });
    }
    if (looked % 2 === 1) yield;
  }
  return null;
}

/** Pulled tight: from each place straight to the farthest one on the line that can be got to. */
function* tight(line: readonly Flat[], room: RoomAt): Work<Flat[]> {
  const out: Flat[] = [line[0]];
  for (let i = 0; i < line.length - 1; ) {
    let low = i + 1, high = line.length - 1;
    const sees = function* (k: number): Work<boolean> {
      return (yield* gets(line[i], line[k], room, ROOM)) >= far(line[i], line[k]);
    };
    if (yield* sees(high)) low = high;
    else while (high - low > 1) {
      const k = (low + high) >> 1;
      if (yield* sees(k)) low = k;
      else high = k;
    }
    out.push(line[low]);
    i = low;
  }
  return out;
}

/** It ends at the first place from which one can go straight on to the goal for so far, and not only behind the middle of what was gone round. */
function* leaves(way: readonly Flat[], goal: Flat, ahead: number, room: RoomAt): Work<readonly Flat[]> {
  const sees = function* (p: Flat): Work<boolean> {
    const left = far(p, goal), to = between(p, goal, left > 0 ? Math.min(1, ahead / left) : 0);
    return (yield* gets(p, to, room, ROOM)) >= far(p, to);
  };
  for (let i = 1; i < way.length; i += 1) {
    if (i < way.length - 1 && !(yield* sees(way[i]))) continue;
    const from = way[i - 1], to = way[i], long = far(from, to);
    let low = 0, high = long;
    while (high - low > COARSE) {
      const mid = (low + high) / 2;
      if (yield* sees(between(from, to, mid / long))) high = mid;
      else low = mid;
    }
    return [...way.slice(0, i), between(from, to, long > 0 ? high / long : 1)];
  }
  return way;
}

/**
 * The way from `a` toward `b`: where it leads, one place after the other, without `a` itself. One place: it is straight, and free as far as that.
 * More than one: round what stands there, as far as to where it can go straight on. Null: there is no way round, or `a` is in the middle of something.
 * `goal`: what it is on the way to in the end, behind `b`. `tries`, `patience`: how hard it is looked for.
 */
export function* wayRound(a: Flat, b: Flat, goal: Flat, room: RoomAt, tries = TRIES, patience = PATIENCE): Work<Flat[] | null> {
  const long = far(a, b), free = yield* gets(a, b, room, ROOM);
  if (free >= long) return [b];
  const hit = between(a, b, free / long), out = yield* comesOut(hit, goal, room);
  // What she is on her way to stands in it, or it goes on for ever.
  if (out === null) return free > 1 ? [hit] : null;
  const there = between(hit, goal, Math.min(1, out / far(hit, goal)));
  let cell = Math.min(BIGGEST, Math.max(SMALLEST, out / CELLS)), wide = out * WIDE + BESIDES;
  for (let i = 0; i < tries; i += 1, cell *= COARSER, wide *= COARSER) {
    const line = yield* search(hit, there, cell, wide, room, patience);
    if (line === null) continue;
    const way = yield* tight([a, ...line], room);
    return (yield* leaves(way, goal, Math.min(SEES, out + BESIDES), room)).slice(1);
  }
  return free > 1 ? [hit] : null;
}

/** What lies about, for a way that keeps to the ground. */
export interface Litter {
  /** The room there is here beside everything that lies or stands on the ground, and higher up beside what isn't small. As `RoomAt`. */
  readonly clear: RoomAt;
  readonly big: RoomAt;
}

/** The same way, but on the ground as far as that can be had: round what lies there, unless that is a great way round or it is one of those that are walked over. */
export function* wayOnGround(a: Flat, b: Flat, goal: Flat, room: RoomAt, { clear, big }: Litter): Work<Flat[] | null> {
  const long = far(a, b), free = yield* gets(a, b, clear, ROOM);
  if (free >= long) return [b];
  const hit = between(a, b, free / long), out = yield* comesOut(hit, goal, clear), end = far(hit, goal), past = out === null ? null : between(hit, goal, Math.min(1, out / end));
  let small = out !== null && out <= SMALL;
  // Of what lies there, how much is in the way, and is all of it low?
  let covered = 0;
  if (past !== null && out !== null) for (let s = 0, k = 1; s < out; s += FINE, k += 1) {
    const p = between(hit, goal, Math.min(1, s / end));
    if (clear(p.x, p.z) <= ROOM) covered += FINE;
    if (small && big(p.x, p.z) <= 0) small = false;
    if (k % PIECE === 0) yield;
  }
  const over = small && past !== null && stableHash(Math.round(hit.x / 3), Math.round(hit.z / 3), SALT) < OVER;
  if (over && past !== null && (yield* gets(a, past, room, ROOM)) >= far(a, past)) return [past];
  const round = past === null ? null : yield* wayRound(a, b, goal, clear, 1, BRIEFLY), straight = yield* wayRound(a, b, goal, room);
  // No more than straight up to it: there is no way past.
  if (round === null || (round.length === 1 && far(a, round[0]) + far(round[0], b) - long < 1e-6)) return straight;
  const all = (way: readonly Flat[]): number => lengthOf([a, ...way]) + far(way[way.length - 1], goal);
  return straight !== null && all(round) - all(straight) > DETOUR + covered * (small ? FOR_SMALL : FOR_BIG) ? straight : round;
}
