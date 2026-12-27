/**
 * WHAT NESTMATES DO, each errand from setting out to being done with it. Everything that is taken, eaten or brought home is
 * asked of the host in her name, and comes to something only when the host says so.
 *
 *   tends      from room to room in the nest, seeing to the brood, the queen and the store
 *   explores   from place to place round the nest, stopping to feel about her
 *   seed       looks for a seed, takes it home in her jaws and lays it down in the store
 *   sweet      honeydew or sap: has some herself, fills her crop, and gives it to the store
 *   dew        the same with water, which goes to the brood in the nursery
 *   meat       cuts a piece off something dead and takes it to the store (`harvest/`)
 *   guards     stands at her post and looks about; patrols: goes round the nest; escorts: goes along with one who is out
 *   rests      lies down somewhere out of the way, and sleeps
 *
 * An errand can be dropped at any moment, when somebody calls. What she had in her jaws she lays down then, and fetches later.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { AntBody } from '../ants/body';
import { BITE_SECONDS } from '../forage/foods';
import type { Load, Place as Lying } from '../ground/load';
import type { Harvest, Remains } from '../harvest/contract';
import type { CropKind } from '../life/crop';
import { cropRoom, inCrop } from '../life/crop';
import type { Ask } from '../life/happenings';
import type { Life } from '../life/life';
import type { NestSite } from '../nest/catalog';
import type { Nest } from '../nest/Nest';
import type { FloorPlace } from '../nest/plan';
import type { Place } from '../trail/path';
import { set, v3, type Vec3 } from '../vec';
import type { Activity, Wish } from './contract';
import { ALERT, DAILY, dailyOf, URGENT } from './gaits';
import { COLONY_NUMBERS, dice, type Day } from './mind';
import { guardPosts, patrolTo, restPlaces, roomPlace, wanderTo, type Post } from './places';
import type { Walker } from './Walker';

const { stays, takes, ranges } = COLONY_NUMBERS;

type Work<T = void> = Generator<undefined, T>;

/** Something sweet or a drop of dew: its name, where her mouth goes, and where she stands for it. */
export interface Meal {
  readonly name: string;
  readonly at: Vec3;
  /** How far round its middle it goes, cm. */
  readonly round: number;
  /** On the ground below or before it. */
  readonly foot: Place;
}

/** A seed or a piece of meat lying somewhere. */
export interface Find {
  readonly load: Load;
  readonly at: Lying;
}

/** What an errand needs of the world. */
export interface Around {
  /** How old the world is, s. */
  readonly seconds: number;
  readonly site: NestSite;
  readonly nest: Nest;
  heightAt(at: WorldPoint): number;
  /** Is it dry land where an ant would go? */
  isGood(at: WorldPoint): boolean;
  /** Does somebody stand there, or something? */
  isTaken(at: WorldPoint, height: number, by: Walker): boolean;
  lifeOf(w: Walker): Life;
  dayOf(w: Walker): Day;
  ask(w: Walker, ask: Ask): void;
  /** A seed near there that nobody is after, a little of looking at a time. */
  findSeed(w: Walker, near: WorldPoint): Work<Find | null>;
  findMeal(w: Walker, what: 'sweet' | 'dew'): Work<Meal | null>;
  leftIn(name: string): number;
  fullOf(name: string): number;
  /** She closes her jaws on it. True once she has it. */
  take(w: Walker, find: Find): Work<boolean>;
  /** She lets go of what she has. Returns its name. */
  letGo(w: Walker): string | null;
  /** There was none to be had: nobody goes for it for a while. */
  noneOf(wish: Wish): void;
  readonly harvest: Harvest | null;
  /** Down a worm's tunnel to a place in it, and out again from where she is. None: that isn't in one. */
  wayDown(to: Vec3): readonly Vec3[];
  wayOut(w: Walker): readonly Vec3[];
  /** What lies dead near enough to the nest, or null. */
  readonly remains: Remains | null;
  /** The name of what she has in her jaws, as the host says it. */
  hasInJaws(w: Walker): { readonly name: string; readonly mg: number } | null;
  /** Somebody who is out and about and could do with company. */
  company(w: Walker): Walker | null;
  /** The post that is hers for now. */
  postOf(w: Walker, posts: readonly Post[]): Post;
  /** Something is going on that a soldier has a look at, or null. */
  readonly disturbance: Place | null;
}

/** Everybody at her own pace. */
const strolls = (w: Walker): (() => number) => () => dailyOf(w.n);
const alert = (): number => ALERT;

/** How far her mouth is ahead of her middle and over her feet, body lengths. */
const MOUTH = 0.43, HIGH = 0.2;
/** Seconds the host has to say yes. */
const ANSWERS = 2.5;

/** On the floor as it was dug: lumps and all, it isn't quite where the plan has it. */
export function floorOf({ site, nest, heightAt }: Pick<Around, 'site' | 'nest' | 'heightAt'>, { x, z, floor }: FloorPlace): Place {
  const at = world(site.at.wx + x, site.at.wz + z), height = nest.base + floor;
  return { at, height: nest.floorUnder(at.wx, height + 1, at.wz, heightAt(at)) ?? height };
}

/** What she is seen at on the way to what she has set out for: coming back from a call it is that she returns. */
const sets = (w: Walker, doing: Activity): void => {
  if (w.doing !== 'returns') w.doing = doing;
};

function* explores(w: Walker, c: Around): Work {
  const { until, piece } = c.dayOf(w), start = Math.floor(dice(c.site.seed, w.n, 40 + w.chosen) * 5);
  for (let i = 0; i < 6 && (i < 2 || c.seconds < until); i += 1) {
    const at = wanderTo(c.site, w.n, piece, start + i);
    if (!c.isGood(at)) continue;
    sets(w, 'explores');
    if (!(yield* w.goes({ at, height: c.heightAt(at) }, 2.5, strolls(w)))) return;
    w.doing = 'explores';
    yield* feels(w, stays.explores, 50 + i);
  }
}

/** From room to room, seeing to the brood, the queen and the store, and in the tutorial anthill to the little ones. */
function* tends(w: Walker, c: Around): Work {
  const { until } = c.dayOf(w), rooms = (['nursery', 'queen', 'food', 'nursery', 'hall', 'practice', 'spring', 'seeds'] as const).filter((name) => c.nest.plan.rooms.some((r) => r.name === name)), start = Math.floor(dice(c.site.seed, w.n, 45 + w.chosen) * rooms.length);
  for (let i = 0; i < 6 && (i < 2 || c.seconds < until); i += 1) {
    sets(w, 'tends');
    if (!(yield* w.goes(floorOf(c, roomPlace(c.nest.plan, rooms[(start + i) % rooms.length], c.site.seed, w.n, w.chosen * 8 + i)), 0.9, strolls(w)))) return;
    w.doing = 'tends';
    yield* feels(w, stays.tends, 30 + i, [1.5, 3.5]);
  }
}

/** She stands and feels about her for a moment. */
function* feels(w: Walker, long: readonly number[], q: number, every: readonly number[] = [0.8, 2]): Work {
  let k = 0;
  const roll = (): number => dice(w.piece, w.n, 60 + q * 8 + (k += 1));
  yield* w.stays(long[0] + (long[1] - long[0]) * roll(), () => aside(w.body, (roll() - 0.5) * 3), every, roll);
}

/** Her forward turned round her up by so much. */
function aside({ up, forward }: AntBody, turn: number): Vec3 {
  const c = Math.cos(turn), s = Math.sin(turn);
  return v3(forward.x * c + (up.y * forward.z - up.z * forward.y) * s, forward.y * c + (up.z * forward.x - up.x * forward.z) * s, forward.z * c + (up.x * forward.y - up.y * forward.x) * s);
}

/** Home with what she has in her jaws, into the store. True: it is there. */
function* bringsHome(w: Walker, c: Around): Work<boolean> {
  w.doing = 'hauls';
  const to = floorOf(c, roomPlace(c.nest.plan, 'food', c.site.seed, w.n, w.chosen));
  if (!(yield* w.goes(to, 1.4, strolls(w)))) return false;
  w.doing = 'stores';
  yield* w.stays(0.4);
  const thing = c.letGo(w);
  if (thing !== null) c.ask(w, { ask: 'deliver', thing, to: c.site.name });
  yield* w.stays(1);
  return thing !== null;
}

function* fetchesSeed(w: Walker, c: Around): Work {
  sets(w, 'seeks');
  const { piece } = c.dayOf(w);
  let near = wanderTo(c.site, w.n, piece, w.chosen % 7);
  for (let i = 1; i < 5 && !c.isGood(near); i += 1) near = wanderTo(c.site, w.n, piece, (w.chosen + i) % 7);
  if (!c.isGood(near)) return;
  // Not to the far end of where they go: there are enough on the way.
  const { at: home } = c.site, far = Math.hypot(near.wx - home.wx, near.wz - home.wz), k = Math.min(1, (takes.seedFrom + 45) / far);
  near = world(home.wx + (near.wx - home.wx) * k, home.wz + (near.wz - home.wz) * k);
  if (!(yield* w.goes({ at: near, height: c.heightAt(near) }, 6, strolls(w)))) return;
  w.doing = 'seeks';
  const find = yield* c.findSeed(w, near);
  if (find === null) {
    c.noneOf('seed');
    yield* feels(w, stays.explores, 3);
    return;
  }
  if (yield* c.take(w, find)) yield* bringsHome(w, c);
}

/** She still has something in her jaws from before: something was in her way. After a few tries she lays it down. */
export function* carriesOn(w: Walker, c: Around): Work {
  if ((yield* bringsHome(w, c)) || (w.failed += 1) < 3) return;
  w.failed = 0;
  c.letGo(w);
}

/** What she dropped on the way home, when she was called. */
export function* goesBackFor(w: Walker, c: Around, find: Find): Work {
  w.left = null;
  sets(w, 'seeks');
  if (yield* c.take(w, find)) yield* bringsHome(w, c);
}

/** Has her fill of it, and then as much again for those at home. */
function* fills(w: Walker, c: Around, meal: Meal, ask: 'eat' | 'drink'): Work<boolean> {
  sets(w, 'seeks');
  w.meal = meal.name;
  if (!(yield* w.goes(meal.foot, meal.round + w.length * 0.6 + 0.15, strolls(w)))) return false;
  w.doing = 'fills';
  const mouth = v3(), gap = (): number => {
    const { at, height, up, forward: f } = w.body, l = w.length;
    set(mouth, at.wx + (f.x * MOUTH + up.x * HIGH) * l, height + (f.y * MOUTH + up.y * HIGH) * l, at.wz + (f.z * MOUTH + up.z * HIGH) * l);
    return Math.hypot(mouth.x - meal.at.x, mouth.y - meal.at.y, mouth.z - meal.at.z) - meal.round;
  }, to: Place = { at: world(meal.at.x, meal.at.z), height: meal.at.y };
  // Up to it, and no longer than that brings her nearer: a drop is hard enough to stand on, and up there she would go round and round for what is under her.
  if (w.close) for (let t = 0, since = 0, best = Infinity; t < 5 && since < 0.4 && gap() > 0.16; t += w.dt, since += w.dt) {
    if (gap() < best - 0.02) {
      best = gap();
      since = 0;
    }
    w.straightTo(to, 2);
    yield;
  }
  yield* w.turns(v3(meal.at.x - w.body.at.wx, meal.at.y - w.body.height, meal.at.z - w.body.at.wz), 4);
  const kind: CropKind = ask === 'eat' ? 'honeydew' : 'water';
  for (let i = 0; i < 24; i += 1) {
    const life = c.lifeOf(w), had = c.leftIn(meal.name);
    if (cropRoom(life) < 1 && life[ask === 'eat' ? 'food' : 'water'] > 0.99) break;
    c.ask(w, { ask, from: meal.name });
    for (let t = 0; t < BITE_SECONDS * 1.05; t += w.dt) {
      // Her head goes down to it with every mouthful.
      w.sips = t < BITE_SECONDS * 0.62 ? meal.at : null;
      yield* w.rests();
    }
    // It is down to what is left for others.
    if (i > 0 && had - c.leftIn(meal.name) < 1) break;
  }
  w.meal = null;
  return inCrop(c.lifeOf(w), kind) > 1;
}

function* fetchesMeal(w: Walker, c: Around, what: 'sweet' | 'dew'): Work {
  sets(w, 'seeks');
  const meal = yield* c.findMeal(w, what);
  if (meal === null) {
    c.noneOf(what);
    yield* w.rests();
    return;
  }
  const kind: CropKind = what === 'sweet' ? 'honeydew' : 'water';
  if (!(yield* fills(w, c, meal, what === 'sweet' ? 'eat' : 'drink'))) return;
  w.doing = 'hauls';
  const to = floorOf(c, roomPlace(c.nest.plan, what === 'sweet' ? 'food' : 'nursery', c.site.seed, w.n, w.chosen));
  if (!(yield* w.goes(to, 1.4, strolls(w)))) return;
  w.doing = 'stores';
  yield* w.stays(1.5);
  c.ask(w, { ask: 'share', what: kind, to: c.site.name });
  yield* w.stays(1.5);
}

function* fetchesMeat(w: Walker, c: Around): Work {
  sets(w, 'seeks');
  const { harvest, remains } = c;
  if (harvest === null || remains === null || remains.bites.length === 0) {
    c.noneOf('meat');
    return;
  }
  // Each of them somewhere else along it.
  const bite = remains.bites[Math.floor(dice(c.site.seed, w.n, 80 + w.chosen) * remains.bites.length)], { at, out } = bite, to: Place = { at: world(at.x + out.x * 0.3, at.z + out.z * 0.3), height: at.y };
  const down = c.wayDown(at), [hole] = down;
  if (!(yield* w.goes(hole === undefined ? to : { at: world(hole.x, hole.z), height: hole.y }, 1.1, strolls(w)))) return;
  yield* w.passes(down, DAILY);
  yield* w.turns(v3(at.x - w.body.at.wx, at.y - w.body.height, at.z - w.body.at.wz), 4);
  w.sips = at;
  harvest.cut(w.name, remains.name, bite);
  for (let t = 0; t < ANSWERS; t += w.dt) {
    const has = c.hasInJaws(w);
    if (has !== null) {
      w.holds = has.name;
      w.weighs = has.mg;
      yield* w.stays(0.5);
      yield* w.passes(c.wayOut(w), DAILY);
      yield* bringsHome(w, c);
      return;
    }
    yield* w.rests();
  }
  // Nothing came of it: there is no more to be had here.
  yield* w.passes(c.wayOut(w), DAILY);
  c.noneOf('meat');
}

function standsAt(c: Around, { inside, at: { x, y, z } }: Post): Place {
  if (inside) return floorOf(c, { x, z, floor: y });
  const at = world(c.site.at.wx + x, c.site.at.wz + z);
  return { at, height: c.heightAt(at) };
}

function* guards(w: Walker, c: Around): Work {
  sets(w, 'guards');
  const post = c.postOf(w, guardPosts(c.nest.plan));
  if (!(yield* w.goes(standsAt(c, post), 0.7, strolls(w)))) return;
  w.doing = 'guards';
  yield* w.turns(post.looks);
  let k = 0;
  const roll = (): number => dice(w.piece, w.n, 300 + (k += 1)), { until } = c.dayOf(w), long = Math.min(150, Math.max(35, until - c.seconds));
  // Mostly toward the way in, and now and then over her shoulder.
  yield* w.stays(long, () => {
    const turn = (roll() - 0.5) * (roll() < 0.25 ? 4.5 : 1.5), cos = Math.cos(turn), sin = Math.sin(turn), { x, z } = post.looks;
    return v3(x * cos - z * sin, 0, x * sin + z * cos);
  }, stays.guards, roll);
}

function* patrols(w: Walker, c: Around): Work {
  const { until, piece } = c.dayOf(w), start = Math.floor(dice(c.site.seed, w.n, 90 + w.chosen) * 7);
  for (let i = 0; i < 8 && (i < 3 || c.seconds < until); i += 1) {
    const trouble = c.disturbance, at = patrolTo(c.site, w.n, piece, start + i);
    if (trouble !== null && i > 0 && w.kind === 'soldier') {
      // As near as it takes to smell what it is.
      if (yield* w.goes(trouble, 5, alert)) {
        yield* w.turns(v3(trouble.at.wx - w.body.at.wx, 0, trouble.at.wz - w.body.at.wz));
        yield* w.stays(4);
      }
      continue;
    }
    if (!c.isGood(at)) continue;
    sets(w, 'patrols');
    if (!(yield* w.goes({ at, height: c.heightAt(at) }, 2.5, strolls(w)))) return;
    w.doing = 'patrols';
    yield* feels(w, stays.patrols, 20 + i, [1, 2.5]);
  }
}

function* escorts(w: Walker, c: Around): Work {
  const mate = c.company(w), start = c.seconds, { until } = c.dayOf(w);
  if (mate === null) {
    c.noneOf('escorts');
    yield* w.rests();
    return;
  }
  sets(w, 'escorts');
  const side = w.n % 2 === 0 ? 1 : -1;
  while (c.seconds - start < 25 || (c.seconds < until && c.seconds - start < 140)) {
    if (mate.inNest || mate.wish === 'rests') return;
    const { body: b } = mate, l = w.length, to: Place = { at: world(b.at.wx - (b.forward.x * 2 - b.forward.z * 0.9 * side) * l, b.at.wz - (b.forward.z * 2 + b.forward.x * 0.9 * side) * l), height: b.height }, far = w.farFrom(to);
    if (far > 14) w.chase(to, far > 40 ? URGENT : ALERT, 6);
    else {
      w.doing = 'escorts';
      w.forget();
      // She stops when the other one does, or she would dance round her.
      if (far > (b.speed > 0.5 ? 0.5 : 1.6)) w.across(to, far > 3 ? ALERT : DAILY, Math.min(1, far / (1.5 * l)));
      else {
        yield* w.rests();
        continue;
      }
    }
    yield;
  }
}

function* rests(w: Walker, c: Around): Work {
  sets(w, 'rests');
  const { until, piece } = c.dayOf(w), all = restPlaces(c.nest.plan, c.site.seed, w.n, piece).map((p) => floorOf(c, p));
  const bed = all.find((p) => !c.isTaken(p.at, p.height, w)) ?? all[0];
  if (bed === undefined || !(yield* w.goes(bed, 0.6, strolls(w)))) return;
  w.doing = 'rests';
  yield* w.stays(1.2);
  w.lies('rest');
  // A nap at the least, whatever her day says.
  const long = Math.max(40, until - c.seconds), sleeps = stays.sleepsAfter * (0.6 + 0.8 * dice(c.site.seed, w.n, 95 + piece));
  for (let t = 0; t < long; t += w.dt) {
    if (t > sleeps && w.body.repose === 'rest') w.lies('sleep');
    yield;
  }
  w.lies('up');
  yield* w.stays(1.5);
}

const ERRANDS: Readonly<Record<Wish, (w: Walker, c: Around) => Work>> = {
  tends, explores, seed: fetchesSeed, sweet: (w, c) => fetchesMeal(w, c, 'sweet'), dew: (w, c) => fetchesMeal(w, c, 'dew'), meat: fetchesMeat, guards, patrols, escorts, rests,
};

export const errandOf = (w: Walker, c: Around): Work => ERRANDS[w.wish](w, c);

/** Where her day would have brought her by now: somewhere on what she has set out for. */
export function placeByDay(w: Walker, c: Around, isFree: (at: WorldPoint) => boolean): Place {
  const { piece } = c.dayOf(w), { plan } = c.nest;
  if (w.wish === 'rests') {
    const all = restPlaces(plan, c.site.seed, w.n, piece).map((p) => floorOf(c, p));
    return all.find((p) => !c.isTaken(p.at, p.height, w)) ?? all[0];
  }
  if (w.wish === 'guards') {
    return standsAt(c, c.postOf(w, guardPosts(plan)));
  }
  for (let i = 0; i < 9 && w.wish !== 'tends'; i += 1) {
    const at = (w.wish === 'patrols' ? patrolTo : wanderTo)(c.site, w.n, piece, i);
    if (c.isGood(at) && isFree(at) && Math.hypot(at.wx - c.site.at.wx, at.wz - c.site.at.wz) <= ranges.far) return { at, height: c.heightAt(at) };
  }
  // Out of sight for sure.
  return floorOf(c, roomPlace(plan, w.n % 2 === 0 ? 'food' : 'nursery', c.site.seed, w.n, piece));
}
