/**
 * WHERE THE NEAREST ONE IS, for each quest on her screen: dew when she is to drink, something sweet that she can get at, a
 * seed she can lift, or the store once she has one in her jaws.
 *
 * IN A NEST THE WAY IS WHAT SHE NEEDS TO KNOW. What lies outside is behind a way out, and the store of a nest behind its
 * mouth. So with a wall between, the mouth is what she is shown first.
 *
 * WHAT IS HIGH UP HAS A FOOT: the top of a blade, or honeydew on a leaf, is reached by its stem, so she is told where that is.
 *
 * SOME QUESTS ARE CHOOSY (`quest/view.ts`, `Only`): it has to be so far from her nest, or another one than the last. What wouldn't count she isn't
 * shown, and where there is nothing that would, the way to where there is more of it.
 *
 * It looks a few times a second and goes on showing the same one until another is clearly nearer.
 */
import { isFood } from '../bag/bag';
import { world, type WorldPoint } from '../../engine/world/coords';
import { SEED_HEAD_VARIANT } from '../../engine/world/ecology/derive';
import type { Habitat } from '../../engine/world/habitat';
import type { AntBody } from '../ants/body';
import { canFly } from '../ants/kinds';
import type { Loads } from '../carry/Loads';
import { mostFor } from '../carry/weight';
import type { Forage } from '../forage/Forage';
import { FOODS, poolOf, type FoodId } from '../forage/foods';
import { FEEDING, offersOf } from '../forage/offers';
import type { GroundDetail } from '../ground/GroundDetail';
import type { Growing } from '../ground/plantSolids';
import type { SurfaceWorld } from '../ground/surface';
import { meatNameOf } from '../harvest/carcass';
import { inCrop } from '../life/crop';
import { sortOf, sourceName } from '../life/names';
import { SCHOOL_BASE, siteOf } from '../nest/catalog';
import type { HomeNest } from '../nest/HomeNest';
import { roomOf, type RoomName } from '../nest/plan';
import { planOf } from '../nest/site';
import type { WorldLink } from '../net/link';
import { liesRight, type Flat } from '../quest/rounds';
import type { Only, QuestRow, Seeks } from '../quest/view';
import { isSchool } from '../school/contract';
import { roomIn } from '../school/place';
import { GUIDE, WET_SAND, type WorldSettings } from '../settings';
import { regionAt } from '../world/regions';
import { farTo, type Aim, type MarkShape, type Standing } from './aims';
import { nearestDew, nearestLaid, nearestNew, nearestSeed, seemsFar, type Spot } from './look';

export interface GuideOptions {
  readonly link: WorldLink;
  readonly detail: GroundDetail;
  readonly home: HomeNest;
  readonly forage: Forage;
  readonly loads: Loads;
  readonly surface: SurfaceWorld;
  readonly habitatAt: (at: WorldPoint) => Habitat;
  /** The nearest wild animal that is about, or null. Left out: there are none. */
  readonly prey?: () => Prey | null;
  /** And whom she could put to sleep and win over, or who sleeps already (`knock/Pupils.ts`). */
  readonly tames?: () => Prey | null;
}

/** By name, what it is called on the screen, and where of it is nearest to her. */
export interface Prey extends Standing {
  readonly name: string;
  readonly what: string;
}

/** What is known of plants farther off, the nearest first, from where that was looked at. */
interface Field {
  readonly families: ReadonlySet<string>;
  readonly within: number;
  plants: readonly { readonly name: string; readonly plant: Growing }[];
  readonly from: { wx: number; wz: number };
}
const newField = (families: readonly string[], within: number): Field => ({ families: new Set(families), within, plants: [], from: { wx: NaN, wz: NaN } });

/** She was put down somewhere if she is so far from where she was a moment ago, cm. */
const JUMP = 600;
/** What each food is called. */
export const FOOD_NAMES: Readonly<Record<FoodId, string>> = { nectar: 'Nectar', sap: 'Tree sap', honeydew: 'Honeydew', seeds: 'Seed oil', store: 'Food store', meat: 'Meat', dew: 'Dew', spring: 'Spring', pool: 'Water pool' };
/** What it is called where it comes from: of an animal it is that one's meat. */
export const nameOfFood = (food: FoodId, from: string): string => (food === 'meat' ? meatNameOf(from) : FOOD_NAMES[food]);
const ROOM_NAMES: Readonly<Partial<Record<RoomName, string>>> = { food: 'Food store', queen: 'The Queen' };
/** What is climbed by a stem of its own, not by a trunk she could go up anywhere on. */
const STEMS: ReadonlySet<string> = new Set(['grass', 'flower', 'shrub', 'broadleaf']);
const HIDDEN: readonly Aim[] = [];
/** What can be carried away, or goes by itself. */
const LOOSE: ReadonlySet<string | null> = new Set(['thing', 'piece', 'insect']);
/** All of the tutorial anthill lies deeper than this under the ground, cm. */
const DEEP = 12;
/** What is known of plants farther off is forgotten beyond so many. */
const KEPT = 400;

const capital = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

export class Guide {
  private aims: readonly Aim[] = HIDDEN;
  private quests: readonly QuestRow[] = [];
  private how = '';
  private age = Infinity;
  /** What each quest was shown last. */
  private readonly last = new Map<string, string>();
  /** Plants with something sweet on them, and grass with ripe seeds. And what those that were looked at have. */
  private readonly sweets = newField([...FEEDING].filter((family) => family !== 'grass'), GUIDE.sweetWithin);
  private readonly oil = newField(['grass'], GUIDE.oilWithin);
  private readonly known = new Map<string, Spot | null>();
  /** Where the animal was that she is shown. */
  private stalked: Spot | null = null;
  /** Where she was a moment ago, and where she was put down last: that is no place she has got to by herself. */
  private readonly was = { wx: NaN, wz: NaN };
  private put: Flat | null = null;
  /** Where the stems of those that are high up come out of the ground. */
  private readonly feet = new Map<string, Standing>();

  constructor(private readonly options: GuideOptions) {}

  /** Once a frame, with the quests that stand on the screen. The same list until something in it changes. */
  update(body: AntBody, quests: readonly QuestRow[], settings: WorldSettings, dt: number): readonly Aim[] {
    const { home, loads } = this.options, { was } = this;
    this.age += dt;
    if (!(Math.hypot(body.at.wx - was.wx, body.at.wz - was.wz) < JUMP)) {
      this.put = { wx: body.at.wx, wz: body.at.wz };
      this.age = Infinity;
    }
    was.wx = body.at.wx;
    was.wz = body.at.wz;
    // What was handed in before and is only being moved is no business of a quest's.
    const within = home.hasIn(body) ? home.site.name : null, carries = loads.moves ? '' : loads.carrying, how = `${within} ${carries}`;
    if (quests === this.quests && how === this.how && this.age < GUIDE.every) return this.aims;
    this.age = 0;
    this.quests = quests;
    this.how = how;
    const now = quests.flatMap((q): Aim[] => {
      const spot = q.seeks === null ? null : this.find(q.id, q.seeks, body, settings, within, carries);
      if (spot === null || q.seeks === null) return [];
      // Out of the tutorial anthill there is no way to be shown.
      if (isSchool(within) && spot.inside !== within) return [];
      this.last.set(q.id, spot.name);
      return [this.lead(q.id, q.seeks.sort, spot, body, settings, within)];
    });
    if (now.length !== this.aims.length || now.some((a, i) => !same(a, this.aims[i]))) this.aims = now;
    return this.aims;
  }

  /** What she could have for her hunger or her thirst nearest to her, as far as anybody knows, and how far that is, cm. Her own nest counts, for she knows the way. Null: there is nothing. For the bell (`guide/FarOff.ts`). */
  nearestFor(body: AntBody, bar: 'food' | 'water', settings: WorldSettings): { readonly what: string; readonly far: number } | null {
    const { home, link } = this.options, nest = link.life.home, site = nest === null ? null : siteOf(nest);
    if (home.hasIn(body)) return null;
    const of = (Object.keys(FOODS) as FoodId[]).filter((id) => FOODS[id].fills === bar), spot = this.find(`need ${bar}`, { sort: bar, of }, body, settings, null, '');
    const there = spot === null || spot === OUT ? null : { what: spot.inside === null ? spot.what : `${spot.what} at home`, far: Math.hypot(spot.at.wx - body.at.wx, spot.height - body.height, spot.at.wz - body.at.wz) };
    if (there !== null) this.last.set(`need ${bar}`, (spot as Spot).name);
    if (nest === null || site === null || isSchool(nest) || !link.stock.has(bar === 'food' ? nest : poolOf(nest), link.worldMs())) return there;
    const far = farFlat(site.at, body.at) + GUIDE.tunnel;
    return there !== null && there.far <= far ? there : { what: `${bar === 'food' ? 'Food store' : 'Water pool'} at home`, far };
  }

  /** How far off what this quest is about is, cm, if she is on the same side of the ground as that, and where. Null: she isn't, or there is none. For whether a quest is to come forward (`guide/Near.ts`). */
  nearTo(body: AntBody, { id, seeks }: QuestRow, settings: WorldSettings): Standing | null {
    const { home, loads } = this.options, within = home.hasIn(body) ? home.site.name : null, spot = seeks === null ? null : this.find(id, seeks, body, settings, within, loads.carrying);
    // Of what is high up it is its foot that she comes near to.
    return spot === null || spot === OUT || spot.inside !== within || spot.go === true ? null : (within === null ? this.footOf(spot) : null) ?? spot;
  }

  // ---- What it is ---------------------------------------------------------------

  /** `within`: the nest she is in, or null. `carries`: what she has in her jaws, in a word, or ''. */
  private find(quest: string, seeks: Seeks, body: AntBody, settings: WorldSettings, within: string | null, carries: string): Spot | null {
    const { detail, forage, link, home } = this.options, last = this.last.get(quest) ?? null;
    switch (seeks.sort) {
      case 'climb':
        return { name: seeks.name, what: capital(seeks.what), at: seeks.at, height: seeks.height + this.over(seeks.nest), round: 0.4, inside: seeks.nest ?? null, ...(seeks.foot === undefined ? {} : { foot: seeks.foot }) };
      case 'place':
        return { name: `${seeks.nest} ${seeks.what}`, what: seeks.what, at: seeks.at, height: seeks.height + this.over(seeks.nest), round: seeks.round, inside: seeks.nest, go: seeks.take !== true };
      case 'explore': {
        const { only } = seeks, { put } = this;
        if (only === undefined) return null;
        const spot = nearestNew(body, put === null ? only : { ...only, been: [...only.been, put] }, (at) => isIn(only, at) && this.isDry(at), last);
        return spot === null ? this.toMore(only, body, within) : { ...spot, height: detail.heightAt(spot.at) };
      }
      case 'prey':
        return this.nearestPrey(within, seeks.tame === true ? this.options.tames : this.options.prey);
      case 'home':
        if (isSchool(seeks.nest)) {
          const { at, height, wide } = roomIn('nursery');
          return { name: 'nursery', what: 'Nursery', at, height: height + this.over(seeks.nest), round: wide * 0.4, inside: seeks.nest, go: true };
        }
        // In it she is there, unless it is a room of it that she is to go to. In another one she has to get out first.
        return within === seeks.nest ? (seeks.room === undefined ? null : this.roomSpot(seeks.nest, seeks.room, settings)) : within !== null ? OUT : { name: seeks.nest, what: 'Home', at: siteOf(seeks.nest)?.at ?? home.site.at, height: 0, round: 0, inside: seeks.nest };
      case 'seed': {
        if (seeks.bagged === true ? (link.life.bag ?? []).some(({ look }) => isFood(look)) : carries === 'seed') return this.roomSpot(seeks.nest, 'food', settings);
        if (isSchool(within)) return nearestLaid(detail.lying, body, mostFor(body, settings), detail.heightAt(home.site.at) - DEEP, (name) => link.things.get(name)?.in !== undefined, within as string, last);
        if (within !== null) return OUT;
        const there = seeks.there === true ? siteOf(seeks.nest)?.at : undefined;
        if (there !== undefined && farFlat(there, body.at) > GUIDE.there) return this.placeAt('Next nest', there);
        return nearestSeed(detail.lying, body, mostFor(body, settings), (name) => link.things.get(name)?.in !== undefined, last);
      }
      default: {
        const { only, bring, nest } = seeks;
        if (bring !== undefined) return carries === 'meat' ? this.roomSpot(bring, 'food', settings) : this.nearestMeat(body, within, last);
        // What is in her own store is there and nowhere else. Until she is in, that is all there is to know.
        if (nest !== undefined && within !== nest) return within !== null ? OUT : this.roomSpot(nest, 'food', settings);
        // She may be told of a drop that is empty by now: what she knows of it counts.
        if (seeks.unlessSaved === true && inCrop(link.life, 'honeydew') > 0) return null;
        const now = link.worldMs(), of = new Set(seeks.of), flies = canFly(body), counts = (name: string, at: WorldPoint): boolean => only === undefined || (!only.not.includes(name) && isIn(only, at) && liesRight(only, at, only.home, only.been));
        let best: Spot | null = null, least = Infinity;
        const weigh = (spot: Spot, far: number): void => {
          const seems = seemsFar(spot.name, far, last);
          if (seems >= least) return;
          least = seems;
          best = spot;
        };
        for (const { name, food, at, round, inside } of forage.offers()) {
          if (!of.has(food) || !link.stock.has(name, now) || (food === 'nectar' && !flies) || !counts(name, world(at.x, at.z))) continue;
          const spot: Spot = { name, what: FOOD_NAMES[food], at: world(at.x, at.z), height: at.y, round, inside: inside ? home.site.name : null };
          if ((spot.inside === null) !== (within === null)) {
            // Through the mouth it is farther than it looks.
            if (spot.inside !== null) weigh(spot, this.toMouth(body, spot.inside, settings) + GUIDE.tunnel);
          } else weigh(spot, Math.hypot(at.x - body.at.wx, at.y - body.height, at.z - body.at.wz));
        }
        if (within !== null) return best ?? (isSchool(within) ? null : nest !== undefined ? this.roomSpot(nest, 'food', settings) : OUT);
        const more = seeks.sort === 'water' ? nearestDew(body, (name, at) => link.stock.has(name, now) && !forage.isBare(name) && counts(name, at), (at) => detail.heightAt(at), last) : this.scout(body, of, flies, now, counts);
        if (more !== null) weigh(more, Math.hypot(more.at.wx - body.at.wx, more.height - body.height, more.at.wz - body.at.wz));
        return best ?? (only === undefined ? null : this.toMore(only, body, within));
      }
    }
  }

  /** Can she walk about there, with no wave running up to it? */
  private isDry(at: WorldPoint): boolean {
    const { surface, detail } = this.options;
    return surface.waterAt(at) === null && detail.heightAt(at) > WET_SAND.top + WET_SAND.fade + 2;
  }

  /** Nothing that would count is near. Where there is more of it, or null: she is there, and has to look for herself. */
  private toMore({ first }: Only, { at }: Standing, within: string | null): Spot | null {
    if (within !== null) return OUT;
    return first === null || farFlat(first.at, at) < GUIDE.there / 2 ? null : this.placeAt(first.what, first.at);
  }

  /** Somewhere on the ground to go to. */
  private placeAt(what: string, at: WorldPoint): Spot {
    return { name: `${what} ${Math.round(at.wx)}`, what, at, height: this.options.detail.heightAt(at), round: 2, inside: null, go: true };
  }

  /** An animal doesn't wait for her. It is shown where it was until it is somewhere else by a good deal, or mark and trail would never stand still. */
  private nearestPrey(within: string | null, about: GuideOptions['prey'] = this.options.prey): Spot | null {
    if (within !== null) return OUT;
    const prey = about?.() ?? null, was = this.stalked;
    if (prey !== null && was !== null && was.name === prey.name && farTo(was, prey) < GUIDE.preyMoves) return was;
    return (this.stalked = prey === null ? null : { name: prey.name, what: prey.what, at: prey.at, height: prey.height, round: 0.4, inside: null });
  }

  /** A dead animal to cut a piece off, or one that is about: it has to be brought down first. */
  private nearestMeat({ at, height }: Standing, within: string | null, last: string | null): Spot | null {
    if (within !== null) return OUT;
    let best: Spot | null = null, least = Infinity;
    for (const { name, food, at: { x, y, z }, round, along = 0 } of this.options.forage.carcass) {
      const part = `${name} ${along}`, far = seemsFar(part, Math.hypot(x - at.wx, y - height, z - at.wz), last);
      if (far >= least) continue;
      least = far;
      best = { name: part, what: nameOfFood(food, name), at: world(x, z), height: y, round, inside: null };
    }
    return least < GUIDE.meatWithin ? best : this.nearestPrey(within) ?? best;
  }

  /** How much higher the ground over the tutorial anthill is on this phone than where its places were written down, cm: nothing, but until the finest survey has come. */
  private over(nest: string | undefined): number {
    const { home } = this.options;
    return nest !== undefined && isSchool(nest) && home.site.name === nest ? home.nest.base - SCHOOL_BASE : 0;
  }

  private roomSpot(nest: string, room: RoomName, settings: WorldSettings): Spot | null {
    const site = siteOf(nest), { home } = this.options;
    if (site === null) return null;
    const plan = home.site.name === nest ? home.nest.plan : planOf(site, settings.nestDesign), { at, floor, wide } = roomOf(plan, room);
    const base = home.site.name === nest ? home.nest.base : this.options.detail.heightAt(site.at);
    return { name: `${nest} ${room}`, what: ROOM_NAMES[room] ?? 'Here', at: world(site.at.wx + at.x, site.at.wz + at.z), height: base + floor, round: wide * 0.4, inside: nest, go: true };
  }

  /** Something sweet on a plant, or a ripe seed head, that is too far off for `Forage` to have looked at it. The nearest are looked at first, a few at a time. */
  private scout({ at }: Standing, of: ReadonlySet<string>, flies: boolean, now: number, counts: (name: string, at: WorldPoint) => boolean): Spot | null {
    const { detail, surface, habitatAt, link } = this.options, { known } = this, field = of.has('seeds') ? this.oil : this.sweets, { from } = field;
    if (!(Math.hypot(at.wx - from.wx, at.wz - from.wz) < GUIDE.moved)) {
      if (known.size > KEPT) known.clear();
      field.plants = detail.growing(at, field.within, field.families)
        .filter(({ source: { family, variant } }) => (family === 'grass' ? variant === SEED_HEAD_VARIANT : flies || family !== 'flower'))
        .map((plant) => ({ plant, name: sourceName(plant.source.family, plant.cell.cx, plant.cell.cz, plant.site), far: Math.hypot(plant.source.at.wx - at.wx, plant.source.at.wz - at.wz) }))
        .sort((a, b) => a.far - b.far);
      from.wx = at.wx;
      from.wz = at.wz;
    }
    let left: number = GUIDE.plantsAtOnce;
    for (const { name, plant } of field.plants) {
      if (!counts(name, plant.source.at)) continue;
      let spot = known.get(name);
      if (spot === undefined) {
        if (left === 0) return null;
        left -= 1;
        const [offer] = offersOf([plant], surface, habitatAt);
        spot = offer === undefined ? null : { name, what: nameOfFood(offer.food, name), at: world(offer.at.x, offer.at.z), height: offer.at.y, round: offer.round, inside: null };
        known.set(name, spot);
      }
      const food = FOODS_OF.get(plant.source.family);
      if (spot !== null && food !== undefined && of.has(food) && link.stock.has(name, now)) return spot;
    }
    return null;
  }

  // ---- The way there -------------------------------------------------------------

  private lead(quest: string, sort: Seeks['sort'], spot: Spot, body: Standing, settings: WorldSettings, within: string | null): Aim {
    if (spot !== OUT && spot.inside === within) {
      const shape: MarkShape = sort === 'climb' ? 'top' : spot.go === true ? 'go' : 'take';
      const of = LOOSE.has(sortOf(spot.name)) ? { of: spot.name } : {};
      return { quest, sort, what: spot.what, at: spot.at, height: spot.height, round: spot.round, shape, ...of, foot: spot.inside === null ? this.footOf(spot) : spot.foot ?? null };
    }
    const mouth = this.mouthOf(within ?? (spot.inside as string), body, settings);
    return { quest, sort, what: within !== null ? 'Way out' : 'Way in', ...mouth, shape: 'mouth', foot: null };
  }

  /** Where one begins to climb to it, or null: it is as good as on the ground. */
  private footOf({ name, at, height }: Spot): Standing | null {
    const { detail } = this.options, ground = detail.heightAt(at);
    if (!(height - ground > GUIDE.high)) return null;
    const known = this.feet.get(name);
    if (known !== undefined) return known;
    const family = name.split(':')[1] ?? '', under = { at, height: ground };
    // A drop on a trunk is right over where one climbs to it. On anything thinner the way up is its stem.
    if (!STEMS.has(family)) return under;
    const plant = detail.growing(at, GUIDE.spread, new Set([family])).find(({ source, cell, site }) => sourceName(source.family, cell.cx, cell.cz, site) === name);
    // Its square isn't there yet.
    if (plant === undefined) return under;
    const foot = { at: plant.source.at, height: detail.heightAt(plant.source.at) };
    if (this.feet.size > KEPT) this.feet.clear();
    this.feet.set(name, foot);
    return foot;
  }

  /** The nearest way in or out of a nest. */
  private mouthOf(name: string, { at, height }: Standing, settings: WorldSettings): { at: WorldPoint; height: number; round: number } {
    const { home, detail } = this.options, dug = home.site.name === name, site = siteOf(name) ?? home.site, plan = dug ? home.nest.plan : planOf(site, settings.nestDesign);
    let best = { at: site.at, height: NaN, round: plan.mouths[0]?.radius ?? 0 }, least = Infinity;
    for (const m of plan.mouths) {
      const there = world(site.at.wx + m.at.x, site.at.wz + m.at.z), high = dug ? home.nest.base + m.at.y : detail.heightAt(there), far = Math.hypot(there.wx - at.wx, high - height, there.wz - at.wz);
      if (far >= least) continue;
      least = far;
      best = { at: there, height: high, round: m.radius };
    }
    return best;
  }

  private toMouth(from: Standing, nest: string, settings: WorldSettings): number {
    const { at, height } = this.mouthOf(nest, from, settings);
    return Math.hypot(at.wx - from.at.wx, height - from.height, at.wz - from.at.wz);
  }
}

const farFlat = (a: Flat, b: Flat): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);
/** Is that in the region it has to be in? */
const isIn = ({ region }: Only, at: WorldPoint): boolean => region === undefined || regionAt(at).id === region;

/** Whatever it is, it is outside. */
const OUT: Spot = Object.freeze({ name: 'out', what: '', at: world(0, 0), height: 0, round: 0, inside: null });

const FOODS_OF = new Map((Object.keys(FOODS) as FoodId[]).flatMap((id) => FOODS[id].plants.map((family) => [family, id] as const)));

/** A hair's breadth is no news. */
const same = (a: Aim, b: Aim): boolean => a.quest === b.quest && a.foot === b.foot && a.what === b.what && a.shape === b.shape && Math.abs(a.at.wx - b.at.wx) + Math.abs(a.at.wz - b.at.wz) + Math.abs(a.height - b.height) < 0.05;
