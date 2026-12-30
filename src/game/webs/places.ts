/**
 * WHERE A WEB CAN HANG: out of what really stands there, plants, stones, twigs and the ground. From a spot in the air it is felt in all directions what comes near (`feel`), and that is what the web is fastened to. Most
 * spots don't do:
 *
 *   wheel    a gap between plants, as high as a hand or two, with nothing in it as wide as the wheel is and something to hang on all round that
 *   tangle   a little over the ground, close under or beside stone or wood. Where it is open on the other side, the ground there will do to hang on
 *   loose    a corner with something nearly all round it
 *   funnel   low over the ground, as high as its tube is deep, so that this ends on the ground: the ground all round it will do to peg it to, and what stands there besides is the better. Not on an edge, and not in a hole
 *
 * WHOEVER LIVES THERE LOOKS FOR ONE HERSELF (`seeks`): a black widow and a cellar spider at the rocks and trunks about, the nearest first, each felt for from outside; the others all round where they live. It takes a while, and so it goes in
 * small steps.
 *
 * It asks one thing of the world, how near the nearest surface is (`SurfaceWorld.nearest`), and comes to the same on every phone, for that does.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { stableHash } from '../../engine/world/random';
import { newHit, type SurfaceKind, type SurfaceWorld } from '../ground/surface';
import { normalize, v3, type Vec3 } from '../vec';
import { PLANS, type Hold, type Pattern, type Site } from './contract';
import { atOnce, type Steps } from './steps';
import { seenFrom, shelterOf } from './tangle';
import { acrossOf } from './wheel';

const TAU = 2 * Math.PI, STEPS = 90;
/** How much each bears. */
const STRONG: Readonly<Record<SurfaceKind, number>> = { rock: 1, wood: 0.95, soil: 0.8, sand: 0.45, plant: 0.65, leaf: 0.4, drop: 0, silk: 0 };
/** How far out it feels, cm, and how high over the ground the middle of a web may be. */
const FAR: Readonly<Record<Pattern, number>> = { wheel: 64, tangle: 15, loose: 26, funnel: 19 };
const HIGH: Readonly<Record<Pattern, readonly [number, number]>> = { wheel: [27, 44], tangle: [4.5, 8], loose: [7, 20], funnel: [6.8, 8.2] };

const hit = newHit();

/** The first thing that comes near a line, or null: `near` at its beginning and a little farther off with every cm, for a spider drifts about on her thread until it catches somewhere. */
export function feel(surface: SurfaceWorld, from: Vec3, way: Vec3, far: number, near = 0.3, wider = 0.03): { readonly hold: Hold; readonly gone: number } | null {
  for (let gone = 0, i = 0; gone < far && i < STEPS; i += 1) {
    const x = from.x + way.x * gone, y = from.y + way.y * gone, z = from.z + way.z * gone, { distance, normal: { x: nx, y: ny, z: nz }, kind } = surface.nearest(world(x, z), y, hit);
    if (distance < Math.min(2, near + wider * gone)) return STRONG[kind] === 0 ? null : { gone, hold: { at: v3(x - nx * (distance + 0.01), y - ny * (distance + 0.01), z - nz * (distance + 0.01)), out: v3(nx, ny, nz), strong: STRONG[kind] } };
    // The surface knows of nothing farther off than 3 cm but the ground.
    gone += Math.max(0.25, Math.min(2.6, distance * 0.9));
  }
  return null;
}

/** So that nothing is fastened twice to the same spot. */
function spread(holds: readonly Hold[], apart: number): Hold[] {
  const out: Hold[] = [];
  for (const h of holds) if (!out.some(({ at }) => Math.hypot(at.x - h.at.x, at.y - h.at.y, at.z - h.at.z) < apart)) out.push(h);
  return out;
}

export interface Place {
  readonly site: Site;
  /** The more the better it suits. */
  readonly worth: number;
}

function* wheelAt(surface: SurfaceWorld, at: Vec3, seed: number): Steps<Place | null> {
  const { across: [least, most], above, lean } = PLANS.wheel, off = (1 - above) / (1 + above), leans = ((lean[0] + (lean[1] - lean[0]) * stableHash(seed, 1, 861)) * Math.PI) / 180, first = stableHash(seed, 2, 861) * Math.PI, WAYS = 26;
  let best: Place | null = null;
  for (let n = 0; n < 6; n += 1) {
    yield;
    const turn = first + (n / 6) * Math.PI, faces = v3(Math.cos(turn) * Math.cos(leans), Math.sin(leans), Math.sin(turn) * Math.cos(leans)), { u, v } = acrossOf(faces), holds: Hold[] = [], angles: number[] = [];
    let room = most / 2;
    for (let k = 0; k < WAYS && room >= least / 2; k += 1) {
      const a = (k / WAYS) * TAU, reach = 1 - off * Math.sin(a), out = (tilt: number): Vec3 => {
        const c = Math.cos(a) * Math.cos(tilt), s = Math.sin(a) * Math.cos(tilt), t = Math.sin(tilt);
        return v3(u.x * c + v.x * s + faces.x * t, u.y * c + v.y * s + faces.y * t, u.z * c + v.z * s + faces.z * t);
      };
      const met = feel(surface, at, out(0), FAR.wheel, 0.5, 0.035) ?? feel(surface, at, out(0.16), FAR.wheel, 0.5, 0.035) ?? feel(surface, at, out(-0.16), FAR.wheel, 0.5, 0.035);
      if (met === null) continue;
      room = Math.min(room, (met.gone / reach) * 0.93);
      holds.push(met.hold);
      angles.push(a);
    }
    if (room < least / 2 || holds.length < 4) continue;
    const gap = angles.reduce((m, a, i) => Math.max(m, (i + 1 < angles.length ? angles[i + 1] : angles[0] + TAU) - a), 0);
    // As even all round as may be, the bigger the better, and best with something strong over it.
    const worth = room * 0.05 - gap * 1.1 + 0.12 * holds.length + holds.reduce((m, h) => Math.max(m, h.at.y > at.y + 8 ? h.strong : 0), 0);
    if (gap < 2.35 && (best === null || worth > best.worth)) best = { worth, site: { pattern: 'wheel', at, faces, across: room * 2, holds: spread(holds, 2) } };
  }
  return best;
}

/** `turns`: how many ways round, and how steep up and down, rad. */
function* allRound(surface: SurfaceWorld, at: Vec3, far: number, turns: number, steeps: readonly number[], near = 0.25): Steps<{ readonly holds: Hold[]; readonly met: number; readonly over: number; readonly gap: number }> {
  const holds: Hold[] = [], angles: number[] = [];
  let met = 0, ups = 0, over = 0;
  for (const [i, steep] of steeps.entries()) for (let k = 0; k < turns; k += 1) {
    if (k === 0) yield;
    const a = ((k + 0.5 * (i % 2)) / turns) * TAU, c = Math.cos(steep), found = feel(surface, at, v3(Math.cos(a) * c, Math.sin(steep), Math.sin(a) * c), far, near, 0.05), isUp = steep > 0.25;
    if (isUp) ups += 1;
    if (found === null) continue;
    met += 1;
    if (isUp) over += 1;
    holds.push(found.hold);
    if (steep > -0.3) angles.push(a);
  }
  angles.sort((a, b) => a - b);
  const gap = angles.length === 0 ? TAU : angles.reduce((m, a, i) => Math.max(m, (i + 1 < angles.length ? angles[i + 1] : angles[0] + TAU) - a), 0);
  return { holds, met: met / (turns * steeps.length), over: over / Math.max(1, ups), gap };
}
/** The ground under it, and whatever lies there: from so far out to so far out, cm. */
function floorUnder(surface: SurfaceWorld, at: Vec3, [least, most]: readonly [number, number], many: number, seed: number): Hold[] {
  return Array.from({ length: many }, (_, i) => {
    const a = stableHash(seed, i, 862) * TAU, r = Math.sqrt(least * least + (most * most - least * least) * stableHash(seed, i, 863)), found = feel(surface, v3(at.x + Math.cos(a) * r, at.y - 0.5, at.z + Math.sin(a) * r), v3(0, -1, 0), 14, 0.02, 0);
    return found === null || found.gone < 1.5 ? null : found.hold;
  }).filter((h): h is Hold => h !== null);
}

const UP = v3(0, 1, 0);
/** Of the 48 ways down from where a funnel web is to hang, so many have to come to something: or it is over an edge. */
const PEGS = 40;
/** cm over its middle: what she can hang a thread on from there up is over her sheet (`funnel.ts`). */
const ABOVE = 3;
/** At so many spots of where its sheet will be it is asked whether something stands there. */
const RIM = 16;

/** With its middle there, or null: that is no place for one. */
export const placeAt = (pattern: Pattern, surface: SurfaceWorld, at: Vec3, seed: number): Place | null => atOnce(placesAt(pattern, surface, at, seed));
/** The same step by step. */
export function* placesAt(pattern: Pattern, surface: SurfaceWorld, at: Vec3, seed: number): Steps<Place | null> {
  if (surface.nearest(world(at.x, at.z), at.y, hit).distance < (pattern === 'wheel' ? 2.5 : pattern === 'funnel' ? 0.6 : 1)) return null;
  if (pattern === 'wheel') return yield* wheelAt(surface, at, seed);
  const [least, most] = PLANS[pattern].across, across = least + (most - least) * stableHash(seed, 3, 861);
  if (pattern === 'tangle') {
    const { holds, over, gap, met } = yield* allRound(surface, at, FAR.tangle, 18, [-0.12, 0.2, 0.6, 1.05]), walls = holds.filter((h) => h.strong > 0.5), solid = walls.filter((h) => h.strong > 0.9);
    if (solid.length < 14 || over < 0.2) return null;
    yield;
    const floor = floorUnder(surface, at, [0, across * 0.5], 110, seed);
    yield;
    const open = gap < 1.2 ? [] : floorUnder(surface, at, [across * 0.62, across * 0.85], 26, seed + 1);
    if (floor.length < 30) return null;
    // Round where her tent will be a few more, close together, to hold it.
    const { at: base, out } = walls[shelterOf(seenFrom({ pattern, at, faces: UP, across, holds: walls }), across / 2).i], { u, v } = acrossOf(out), from = v3(base.x + out.x * 1.4, base.y + out.y * 1.4, base.z + out.z * 1.4);
    const about = Array.from({ length: 12 }, (_, k) => {
      const a = ((k + 0.6 * stableHash(seed, k, 867)) / 12) * TAU, c = Math.cos(a), d = Math.sin(a), e = 0.35 + 0.5 * stableHash(seed, k, 868), way = normalize(v3((u.x * c + v.x * d) - out.x * e, (u.y * c + v.y * d) - out.y * e, (u.z * c + v.z * d) - out.z * e));
      return feel(surface, from, way, 5, 0.03, 0)?.hold ?? null;
    }).filter((h): h is Hold => h !== null);
    return { worth: over + 0.6 * met + 0.012 * solid.length - 0.1 * gap + solid.reduce((n, h) => n + (h.out.y < -0.15 ? 0.05 : 0), 0), site: { pattern, at, faces: UP, across, holds: [...spread([...about, ...walls], 0.8), ...spread(open, 1.5), ...floor] } };
  }
  if (pattern === 'loose') {
    const { holds, met, over, gap } = yield* allRound(surface, at, FAR.loose, 18, [-0.7, -0.25, 0.1, 0.45, 0.85, 1.25]);
    return met < 0.5 || over < 0.45 || gap > 1.9 ? null : { worth: met + over - 0.3 * gap, site: { pattern, at, faces: UP, across, holds: spread(holds, 1) } };
  }
  // Two rounds down to the ground, which is where most of it is pegged, and three for what stands about. In the grass nothing does that anybody here knows of (`SpinGround.ts`), and it hangs there all the same.
  // Nothing stands where its sheet is going to be: a rock or a trunk there it would go right through. The ground may come up to it, for there it is pegged.
  for (let k = 0; k < RIM; k += 1) {
    const a = (k / RIM) * TAU, r = (k % 2 === 0 ? 0.5 : 0.28) * across, there = world(at.x + Math.cos(a) * r, at.z + Math.sin(a) * r);
    if (surface.nearest(there, at.y, hit).distance < 0.3 && surface.groundAt(there) < at.y - 3) return null;
  }
  yield;
  const { holds, gap, over } = yield* allRound(surface, at, FAR.funnel, 24, [-0.9, -0.55, 0.02, 0.3, 0.9]), pegs = holds.filter((h) => h.at.y < at.y - 3).length;
  // What stands over it is where the threads over her sheet go: with some of those a place is worth more than any without.
  const above = holds.filter((h) => h.at.y > at.y + ABOVE).length;
  return pegs < PEGS ? null : { worth: holds.length * 0.03 + 0.25 * Math.min(above, 8) - 0.3 * Math.min(gap, 3) - Math.abs(over - 0.35), site: { pattern, at, faces: UP, across, holds: spread(holds, 0.9) } };
}

/** The best of so many spots within `within` cm of a place, or null. Always the same one for the same seed. */
export function findPlace(pattern: Pattern, surface: SurfaceWorld, near: Pick<Vec3, 'x' | 'z'>, within: number, tries: number, seed: number): Place | null {
  let best: Place | null = null;
  const [low, high] = HIGH[pattern];
  for (let i = 0; i < tries; i += 1) {
    const a = stableHash(seed, i, 864) * TAU, r = within * Math.sqrt(stableHash(seed, i, 865)), x = near.x + Math.cos(a) * r, z = near.z + Math.sin(a) * r, y = surface.groundAt(world(x, z)) + low + (high - low) * stableHash(seed, i, 866), found = placeAt(pattern, surface, v3(x, y, z), seed * 1000 + i);
    if (found !== null && found.worth > (best?.worth ?? -Infinity)) best = found;
  }
  return best;
}

// ---- Whoever lives there looks for one ---------------------------------------------------------

/** A rock or a trunk that stands there, and how far from its middle its surface is at the most, cm. */
export interface Stand {
  readonly x: number;
  readonly z: number;
  readonly round: number;
}
/** What she who looks for a place has to know of the land (`SpinGround.ts`). */
export interface Outside {
  readonly surface: SurfaceWorld;
  /** The rocks and trunks in the same square of 16 m as that place. */
  readonly stands: (at: WorldPoint) => readonly Stand[];
  /** Is everything within so many cm of a place there already? If not, a piece of it is made now. */
  readonly isReady: (at: WorldPoint, height: number, within: number) => boolean;
  /** May anybody live there: not in the water, not where it is too steep, not on a nest? */
  readonly suits: (at: WorldPoint) => boolean;
}

/** She looks no farther from home than so many cm, at so many rocks and trunks, so often at each, and no longer than until so many spots there have done: the best of those it is. Two webs of one square are so far from one another, cm. */
const SEEKS = { about: 800, stands: 7, tries: 10, enough: 3, apart: 60 } as const;
/** From outside she comes from so far, cm, and her web's middle is so far off what she comes to, from .. to. */
const COMES = 16, OFF: Readonly<Record<'tangle' | 'loose', readonly [number, number]>> = { tangle: [3.5, 7], loose: [5, 11] };
/** For the others: so far about her home, cm, and so many tries. */
const ROUND: Readonly<Record<'wheel' | 'funnel', { readonly within: number; readonly tries: number }>> = { wheel: { within: 230, tries: 36 }, funnel: { within: 90, tries: 6 } };
/** A funnel beside what stands there: no farther from her home than so far, cm, beside so many of those at the most, so many tries at each, its rim so far from the side of one, from .. to, and with so many holds over it a place is taken at once. */
const BESIDE = { about: 260, stands: 3, tries: 2, off: [0.5, 3], enough: 2 } as const;
/** A little more than she feels for has to be there, cm. */
const MORE = 4;

const isAtStands = (pattern: Pattern): pattern is 'tangle' | 'loose' => pattern === 'tangle' || pattern === 'loose';

/** Where the web hangs of her who lives there, or null: there is no place for one. `taken`: where others of the same square hang already. Always the same for the same home and seed. */
export function* seeks(pattern: Pattern, outside: Outside, home: WorldPoint, seed: number, taken: readonly Vec3[] = []): Steps<Place | null> {
  const { surface, stands, isReady, suits } = outside, [low, high] = HIGH[pattern], hash = (i: number, ask: number): number => stableHash(seed, i, ask);
  const isFree = ({ x, z }: Vec3): boolean => suits(world(x, z)) && taken.every((t) => Math.hypot(t.x - x, t.z - z) > SEEKS.apart);
  function* ready(x: number, y: number, z: number, within: number): Steps<void> {
    for (const at = world(x, z); !isReady(at, y, within); ) yield;
  }
  const far = ({ x, z }: Stand): number => Math.hypot(x - home.wx, z - home.wz);
  if (!isAtStands(pattern)) {
    const { within, tries } = ROUND[pattern];
    let best: Place | null = null;
    // A funnel is tried beside what stands near her home first, a trunk or a rock: she feels for its side as one does who hangs a tangle there, and on what rises over her sheet she hangs the threads over it. A place that has some of those is taken at once. Then anywhere about, as a wheel is, and the ground alone will do.
    if (pattern === 'funnel') {
      const beside = stands(home).filter((s) => far(s) < BESIDE.about).sort((p, q) => far(p) - far(q) || p.x - q.x || p.z - q.z).slice(0, BESIDE.stands), [nearest, farthest] = BESIDE.off;
      if (beside.length > 0) yield;
      for (let n = 0; n < beside.length * BESIDE.tries; n += 1) {
        const { x: mx, z: mz, round } = beside[Math.floor(n / BESIDE.tries)], a = hash(n, 867) * TAU, c = Math.cos(a), s = Math.sin(a), edge = world(mx + c * round, mz + s * round), y = surface.groundAt(edge) + low + (high - low) * hash(n, 866), r = round + COMES;
        if (!isFree(v3(edge.wx, y, edge.wz))) continue;
        yield* ready(edge.wx, y, edge.wz, COMES + MORE);
        const met = feel(surface, v3(mx + c * r, y, mz + s * r), v3(-c, 0, -s), r, 0.25, 0);
        yield;
        if (met === null || met.gone < 0.5 || met.hold.strong <= 0.9) continue;
        // Its rim comes to a little before that side, however wide it is going to be (`placesAt`).
        const own = seed * 1000 + 500 + n, [least, most] = PLANS.funnel.across, across = least + (most - least) * stableHash(own, 3, 861);
        const back = across / 2 + nearest + (farthest - nearest) * hash(n, 868), x = met.hold.at.x + c * back, z = met.hold.at.z + s * back, at = v3(x, surface.groundAt(world(x, z)) + low + (high - low) * hash(n, 866), z);
        if (!isFree(at)) continue;
        yield* ready(x, at.y, z, FAR[pattern] + MORE);
        const found = yield* placesAt(pattern, surface, at, own);
        if (found === null) continue;
        if (found.worth > (best?.worth ?? -Infinity)) best = found;
        if (found.site.holds.filter((h) => h.at.y > at.y + ABOVE).length >= BESIDE.enough) return found;
      }
    }
    for (let i = 0; i < tries; i += 1) {
      const a = hash(i, 864) * TAU, r = within * Math.sqrt(hash(i, 865)), x = home.wx + Math.cos(a) * r, z = home.wz + Math.sin(a) * r, at = v3(x, surface.groundAt(world(x, z)) + low + (high - low) * hash(i, 866), z);
      if (!isFree(at)) continue;
      yield* ready(x, at.y, z, FAR[pattern] + MORE);
      const found = yield* placesAt(pattern, surface, at, seed * 1000 + i);
      if (found !== null && found.worth > (best?.worth ?? -Infinity)) best = found;
    }
    return best;
  }
  const [near, off] = OFF[pattern];
  yield;
  // Two that are equally far away have an order as well, or it might be another one on another phone.
  const all = stands(home).filter((s) => far(s) < SEEKS.about).sort((p, q) => far(p) - far(q) || p.x - q.x || p.z - q.z).slice(0, SEEKS.stands);
  for (const [n, { x: mx, z: mz, round }] of all.entries()) {
    let best: Place | null = null, fits = 0;
    for (let i = n * SEEKS.tries; i < (n + 1) * SEEKS.tries && fits < SEEKS.enough; i += 1) {
      const a = hash(i, 864) * TAU, c = Math.cos(a), s = Math.sin(a), edge = world(mx + c * round, mz + s * round), over = low + (high - low) * hash(i, 866), y = surface.groundAt(edge) + over, r = round + COMES;
      if (!isFree(v3(edge.wx, y, edge.wz))) continue;
      yield* ready(edge.wx, y, edge.wz, COMES + MORE);
      const met = feel(surface, v3(mx + c * r, y, mz + s * r), v3(-c, 0, -s), r, 0.25, 0);
      yield;
      // Something else may stand before it, or she is in the middle of it already.
      if (met === null || met.gone < 0.5 || met.hold.strong <= 0.9) continue;
      const back = near + (off - near) * hash(i, 865), x = met.hold.at.x + c * back, z = met.hold.at.z + s * back, at = v3(x, Math.max(y, surface.groundAt(world(x, z)) + low), z);
      if (!isFree(at)) continue;
      yield* ready(x, at.y, z, FAR[pattern] + MORE);
      const found = yield* placesAt(pattern, surface, at, seed * 1000 + i);
      if (found === null) continue;
      fits += 1;
      if (found.worth > (best?.worth ?? -Infinity)) best = found;
    }
    if (best !== null) return best;
  }
  return null;
}
