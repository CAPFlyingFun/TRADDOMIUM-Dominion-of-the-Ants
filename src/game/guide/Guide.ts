/**
 * WHERE THE NEAREST ONE IS, for each quest on her screen: dew when she is to drink, something sweet that she can get at, a
 * seed she can lift, or the store once she has one in her jaws.
 *
 * IN A NEST THE WAY IS WHAT SHE NEEDS TO KNOW. What lies outside is behind a way out, and the store of a nest behind its
 * mouth. So with a wall between, the mouth is what she is shown first.
 *
 * WHAT IS HIGH UP HAS A FOOT: the top of a blade, or honeydew on a leaf, is reached by its stem, so she is told where that is.
 *
 * It looks a few times a second and goes on showing the same one until another is clearly nearer.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Habitat } from '../../engine/world/habitat';
import type { AntBody } from '../ants/body';
import { canFly } from '../ants/kinds';
import type { Loads } from '../carry/Loads';
import { mostFor } from '../carry/weight';
import type { Forage } from '../forage/Forage';
import { FOODS, type FoodId } from '../forage/foods';
import { FEEDING, offersOf } from '../forage/offers';
import type { GroundDetail } from '../ground/GroundDetail';
import type { Growing } from '../ground/plantSolids';
import type { SurfaceWorld } from '../ground/surface';
import { inCrop } from '../life/crop';
import { sourceName } from '../life/names';
import { SCHOOL_BASE, siteOf } from '../nest/catalog';
import type { HomeNest } from '../nest/HomeNest';
import { roomOf } from '../nest/plan';
import { planOf } from '../nest/site';
import type { WorldLink } from '../net/link';
import type { QuestRow, Seeks } from '../quest/view';
import { isSchool } from '../school/contract';
import { roomIn } from '../school/place';
import { GUIDE, type WorldSettings } from '../settings';
import type { Aim, MarkShape, Standing } from './aims';
import { nearestDew, nearestLaid, nearestSeed, seemsFar, type Spot } from './look';

export interface GuideOptions {
  readonly link: WorldLink;
  readonly detail: GroundDetail;
  readonly home: HomeNest;
  readonly forage: Forage;
  readonly loads: Loads;
  readonly surface: SurfaceWorld;
  readonly habitatAt: (at: WorldPoint) => Habitat;
}

/** Plants with something sweet on them. Seed oil isn't. */
const SWEET: ReadonlySet<string> = new Set([...FEEDING].filter((family) => family !== 'grass'));
/** What each food is called. */
export const FOOD_NAMES: Readonly<Record<FoodId, string>> = { nectar: 'Nectar', sap: 'Tree sap', honeydew: 'Honeydew', seeds: 'Seed oil', store: 'Food store', meat: 'Worm meat', dew: 'Dew', spring: 'Spring', pool: 'Water pool' };
/** What is climbed by a stem of its own, not by a trunk she could go up anywhere on. */
const STEMS: ReadonlySet<string> = new Set(['grass', 'flower', 'shrub', 'broadleaf']);
const HIDDEN: readonly Aim[] = [];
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
  /** Plants farther off, the nearest first, from where that was, and what those that were looked at have. */
  private plants: readonly { readonly name: string; readonly plant: Growing }[] = [];
  private readonly from = { wx: NaN, wz: NaN };
  private readonly known = new Map<string, Spot | null>();
  /** Where the stems of those that are high up come out of the ground. */
  private readonly feet = new Map<string, Standing>();

  constructor(private readonly options: GuideOptions) {}

  /** Once a frame, with the quests that stand on the screen. The same list until something in it changes. */
  update(body: AntBody, quests: readonly QuestRow[], settings: WorldSettings, dt: number): readonly Aim[] {
    const { home, loads } = this.options;
    this.age += dt;
    const within = home.hasIn(body) ? home.site.name : null, carries = loads.carrying === 'seed' && !loads.moves, how = `${within} ${carries}`;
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

  // ---- What it is ---------------------------------------------------------------

  private find(quest: string, seeks: Seeks, body: AntBody, settings: WorldSettings, within: string | null, carries: boolean): Spot | null {
    const { detail, forage, link, home } = this.options, last = this.last.get(quest) ?? null;
    switch (seeks.sort) {
      case 'climb':
        return { name: seeks.name, what: capital(seeks.what), at: seeks.at, height: seeks.height + this.over(seeks.nest), round: 0.4, inside: seeks.nest ?? null, ...(seeks.foot === undefined ? {} : { foot: seeks.foot }) };
      case 'place':
        return { name: `${seeks.nest} ${seeks.what}`, what: seeks.what, at: seeks.at, height: seeks.height + this.over(seeks.nest), round: seeks.round, inside: seeks.nest, go: seeks.take !== true };
      case 'explore':
        return null;
      case 'home':
        if (isSchool(seeks.nest)) {
          const { at, height, wide } = roomIn('nursery');
          return { name: 'nursery', what: 'Nursery', at, height: height + this.over(seeks.nest), round: wide * 0.4, inside: seeks.nest, go: true };
        }
        // In it she is there. In another one she has to get out first.
        return within === seeks.nest ? null : within !== null ? OUT : { name: seeks.nest, what: 'Home', at: siteOf(seeks.nest)?.at ?? home.site.at, height: 0, round: 0, inside: seeks.nest };
      case 'seed': {
        if (carries) return this.storeOf(seeks.nest, settings);
        if (isSchool(within)) return nearestLaid(detail.lying, body, mostFor(body, settings), detail.heightAt(home.site.at) - DEEP, (name) => link.things.get(name)?.in !== undefined, within as string, last);
        return within !== null ? OUT : nearestSeed(detail.lying, body, mostFor(body, settings), (name) => link.things.get(name)?.in !== undefined, last);
      }
      default: {
        // She may be told of a drop that is empty by now: what she knows of it counts.
        if (seeks.unlessSaved === true && inCrop(link.life, 'honeydew') > 0) return null;
        const now = link.worldMs(), of = new Set(seeks.of), flies = canFly(body);
        let best: Spot | null = null, least = Infinity;
        const weigh = (spot: Spot, far: number): void => {
          const seems = seemsFar(spot.name, far, last);
          if (seems >= least) return;
          least = seems;
          best = spot;
        };
        for (const { name, food, at, round, inside } of forage.offers()) {
          if (!of.has(food) || !link.stock.has(name, now) || (food === 'nectar' && !flies)) continue;
          const spot: Spot = { name, what: FOOD_NAMES[food], at: world(at.x, at.z), height: at.y, round, inside: inside ? home.site.name : null };
          if ((spot.inside === null) !== (within === null)) {
            // Through the mouth it is farther than it looks.
            if (spot.inside !== null) weigh(spot, this.toMouth(body, spot.inside, settings) + GUIDE.tunnel);
          } else weigh(spot, Math.hypot(at.x - body.at.wx, at.y - body.height, at.z - body.at.wz));
        }
        if (within !== null) return best ?? (isSchool(within) ? null : OUT);
        const more = seeks.sort === 'water' ? nearestDew(body, (name) => link.stock.has(name, now) && !forage.isBare(name), (at) => detail.heightAt(at), last) : this.scout(body, of, flies, now);
        if (more !== null) weigh(more, Math.hypot(more.at.wx - body.at.wx, more.height - body.height, more.at.wz - body.at.wz));
        return best;
      }
    }
  }

  /** How much higher the ground over the tutorial anthill is on this phone than where its places were written down, cm: nothing, but until the finest survey has come. */
  private over(nest: string | undefined): number {
    const { home } = this.options;
    return nest !== undefined && isSchool(nest) && home.site.name === nest ? home.nest.base - SCHOOL_BASE : 0;
  }

  private storeOf(nest: string, settings: WorldSettings): Spot | null {
    const site = siteOf(nest), { home } = this.options;
    if (site === null) return null;
    const plan = home.site.name === nest ? home.nest.plan : planOf(site, settings.nestDesign), { at, floor, wide } = roomOf(plan, 'food');
    const base = home.site.name === nest ? home.nest.base : this.options.detail.heightAt(site.at);
    return { name: nest, what: 'Food store', at: world(site.at.wx + at.x, site.at.wz + at.z), height: base + floor, round: wide * 0.4, inside: nest, go: true };
  }

  /** Something sweet on a plant that is too far off for `Forage` to have looked at it. The nearest are looked at first, a few at a time. */
  private scout({ at }: Standing, of: ReadonlySet<string>, flies: boolean, now: number): Spot | null {
    const { detail, surface, habitatAt, link } = this.options, { known, from } = this;
    if (!(Math.hypot(at.wx - from.wx, at.wz - from.wz) < GUIDE.moved)) {
      if (known.size > KEPT) known.clear();
      this.plants = detail.growing(at, GUIDE.sweetWithin, SWEET)
        .map((plant) => ({ plant, name: sourceName(plant.source.family, plant.cell.cx, plant.cell.cz, plant.site), far: Math.hypot(plant.source.at.wx - at.wx, plant.source.at.wz - at.wz) }))
        .filter(({ plant }) => flies || plant.source.family !== 'flower').sort((a, b) => a.far - b.far);
      from.wx = at.wx;
      from.wz = at.wz;
    }
    let left: number = GUIDE.plantsAtOnce;
    for (const { name, plant } of this.plants) {
      let spot = known.get(name);
      if (spot === undefined) {
        if (left === 0) return null;
        left -= 1;
        const [offer] = offersOf([plant], surface, habitatAt);
        spot = offer === undefined ? null : { name, what: FOOD_NAMES[offer.food], at: world(offer.at.x, offer.at.z), height: offer.at.y, round: offer.round, inside: null };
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
      return { quest, sort, what: spot.what, at: spot.at, height: spot.height, round: spot.round, shape, foot: spot.inside === null ? this.footOf(spot) : spot.foot ?? null };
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

/** Whatever it is, it is outside. */
const OUT: Spot = Object.freeze({ name: 'out', what: '', at: world(0, 0), height: 0, round: 0, inside: null });

const FOODS_OF = new Map((Object.keys(FOODS) as FoodId[]).flatMap((id) => FOODS[id].plants.map((family) => [family, id] as const)));

/** A hair's breadth is no news. */
const same = (a: Aim, b: Aim): boolean => a.quest === b.quest && a.foot === b.foot && a.what === b.what && a.shape === b.shape && Math.abs(a.at.wx - b.at.wx) + Math.abs(a.at.wz - b.at.wz) + Math.abs(a.height - b.height) < 0.05;
