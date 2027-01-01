/**
 * THE LIVING COLONY, on the phone that walks it: twelve nestmates who go about their own business in and round the nest that is
 * dug near the player (Joshua, 2026-12-26). Who they are, how it is with them and what they bring home the host keeps
 * (`Household.ts`); it doesn't know the ground, so here their bodies are moved.
 *
 *   mind.ts     what each of them wants to do next, and who comes when somebody calls
 *   errands.ts  what that is, step by step        calls.ts   those who have been called
 *   Walker.ts   her body and how she gets about   route.ts, places.ts   which way, and where to
 *
 * AS LITTLE AS CAN BE SEEN. Those who are near the player and in sight take every step. The others are moved along their way by
 * the clock, a few times a second. With the player so far off that nobody could come if she called, nobody stirs at all, and
 * when she comes back they are where their day has brought them by then. Never more than `THINKS` ms of a frame go into finding ways.
 *
 * WHAT ONE FINDS THE OTHERS KNOW (`scent.ts`): where there was more than she could carry she and others go again, until there is nothing left. Those who go with the
 * player (`guard/`) go by the same marks and lay them too, while nothing else is wanted of them (`gathers`).
 *
 * THEY LEAVE ENOUGH: no seed from right by the nest, none near the player, and never the one she is being shown; from drops and
 * plants no more than half (`Household.ts`).
 *
 * Another phone's nestmates are drawn as it says they are (`WorldLink.matesAbout`).
 *
 * Pure, but for the parts of the world it is handed.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { poseOf, type AntBody } from '../ants/body';
import { bodyLength, type AntKindId } from '../ants/kinds';
import { fadeReach } from '../ants/crowd';
import { Helping, type Scene as Hands } from '../carry/help';
import type { Loads } from '../carry/Loads';
import { graspOf } from '../carry/Loads';
import { stationFor, type Gauge } from '../carry/team';
import { mostFor } from '../carry/weight';
import type { Hunt } from '../fight/contract';
import type { Forage } from '../forage/Forage';
import { FOODS, foodOf, poolOf } from '../forage/foods';
import { FEEDING, offersOf } from '../forage/offers';
import type { GroundDetail } from '../ground/GroundDetail';
import type { Growing } from '../ground/plantSolids';
import { isRotting } from '../bag/bag';
import { looseAround } from '../aim/around';
import { inward, nearestOn } from '../ground/load';
import { newHit, type SurfaceWorld } from '../ground/surface';
import { addressOf, spanOf, squareMiddle } from '../ground/thingName';
import { CRUMBS } from '../ground/things';
import { nearestDew, nearestSeed } from '../guide/look';
import { isPiece, type Bite, type Harvest, type Remains } from '../harvest/contract';
import type { Habitat } from '../../engine/world/habitat';
import type { Ask } from '../life/happenings';
import { takesFood } from '../knock/numbers';
import type { Life } from '../life/life';
import { insectParts } from '../life/names';
import type { NestSite } from '../nest/catalog';
import type { HomeNest } from '../nest/HomeNest';
import type { Nest } from '../nest/Nest';
import type { RemoteAnt, WorldLink } from '../net/link';
import { ORDERS, type AimAt, type FarId } from '../orders/contract';
import { Obeying } from '../orders/Obeying';
import type { Near } from '../orders/Signals';
import type { Walks } from '../net/MateLine';
import { newWirePose, STEPS_PER_CM, directionsOf, toWire, unpackTurn, type WirePose } from '../net/pose';
import { spotOf } from '../net/things';
import { WET_SAND, type WorldSettings } from '../settings';
import type { PathWorld, Place } from '../trail/path';
import { v3, type Vec3 } from '../vec';
import { CallState, goesFor } from './calls';
import { isBlocked, isHole } from './clamber';
import { aboutIn, folkOf, isMate, mateName, type Activity, type Call, type CallNow, type ColonyCost, type Folk, type MateReport, type Wish } from './contract';
import { carriesOn, errandOf, fetchesMeal, fetchesMeat, fetchesSeed, floorOf, goesBackFor, placeByDay, type Around, type Find, type Meal } from './errands';
import { ALERT, DAILY, URGENT } from './gaits';
import { answers, chooses, COLONY_NUMBERS, dayOf, dice, type AtHome, type Day } from './mind';
import { roomPlace, type Post } from './places';
import { Scents, type Mark, type Smell } from './scent';
import { mouthBetween, Trodden } from './route';
import { isCreature } from '../wild/species';
import { Walker, type Body, type Grounds, type Neighbour } from './Walker';

const { takes, ranges } = COLONY_NUMBERS;

/** ms of a frame for finding ways. */
const THINKS = 0.7;
/** cm. With the player farther from the nest than this nobody stirs. A little more than they could run when she calls. */
const AWAKE = 850;
/** Seconds they may have stood still and still go on from where they are. After more their day has gone on without them. */
const GOES_ON = 25;
/** Those who are moved along are moved every so many frames. */
const EVERY = 6;
/** Whether she is in sight is looked at every so many frames, and for so long after, s, she counts as seen. */
const LOOKS_EVERY = 5, SEEN_FOR = 0.6;
/** cm more than anybody is drawn, for one who walks into sight. */
const SPARE = 8;
/** cm between two places on the line of sight that are looked at. */
const SIGHT = 0.7;
/** cm over another player's feet: about there her eye is. */
const EYE = 1.2;
/** cm: as near as this somebody is walked round, and so much farther for each cm/s she goes. So much more room than for others there is round the player. */
const BESIDE = 2, SOONER = 0.12, ROOMY = 1.5;
/** The drops round the player are listed every so many frames. */
const DROPS_EVERY = 20;
/** Seconds nobody goes for what there was none of. */
const NONE_FOR = 75;
/** Plants with something sweet that an ant without wings can get at. */
const SWEET: ReadonlySet<string> = new Set([...FEEDING].filter((family) => family !== 'grass' && family !== 'flower'));
/** Squares of small things that are laid out round where somebody looks for a seed, each way, and so many in one go. */
const SEED_RINGS = 2, AT_ONCE = 2;
/** The seed she is being shown is one that lies this near to the mark over it, cm. */
const SHOWN = 2.5;
/** What lies dead or was dropped is looked for every so many frames. */
const NOTICES_EVERY = 20;
/** So often in a row nobody could get at something, and nobody tries any more for so long, s. */
const TRIES = 2, FORGETS = 75;
/** Those who go with the player gather what lies no farther from her than this, cm. */
const BY_HER = 150;
/** cm from the middle of an animal that sleeps: there they lay down what they bring it. */
const BESIDE_IT = 3;
/** cm: no farther than this from one that sleeps she looks for a dead leaf for it. */
const LEAVES = 40;
/** What a thing weighs whose weight nobody knows, mg. */
const SOME = 15;

export interface ColonyOptions {
  readonly link: Pick<WorldLink, 'mates' | 'stock' | 'things' | 'worldMs' | 'settings' | 'me' | 'others' | 'guardsAbout'> & Partial<Pick<WorldLink, 'drowsy'>>;
  readonly detail: Pick<GroundDetail, 'heightAt' | 'lying' | 'growing'>;
  readonly home: Pick<HomeNest, 'site' | 'nest' | 'holds'> & { readonly pool?: HomeNest['pool'] };
  readonly forage: Pick<Forage, 'offers' | 'isBare'>;
  readonly loads: Pick<Loads, 'loadOf' | 'dropSpot'> & Partial<Pick<Loads, 'goesFrom' | 'jobOf' | 'takenTo' | 'isDown' | 'restSpot'>>;
  readonly surface: SurfaceWorld;
  readonly habitatAt: (at: WorldPoint) => Habitat;
  /** The ways through the nest that is dug. */
  readonly path: () => PathWorld;
  /** The measures of one of this kind, or null while there is nothing of any. */
  readonly gauge: (kind: AntKindId) => Gauge | null;
  /** What there is to bite, once somebody has bitten it. */
  readonly hunt: () => Hunt | null;
  /** The ways through a worm's tunnel, if there is one (`fight/Burrow.ts`): nobody finds those by herself. */
  readonly tunnel?: () => Tunnel | null;
  /** What lies dead. Left out: nobody can cut anything off it. */
  readonly harvest?: () => Harvest | null;
  /** They are to go for this animal, though nobody has bitten it (`Fight.calledAbout`): a player has told them to. */
  readonly sets?: (name: string) => void;
  /** Others who are walked here and aren't of this nest: nobody walks through them. */
  readonly besides?: () => readonly Walker[];
  readonly clock?: () => number;
}

/** One who isn't of the nest and does something for it all the same. */
export interface Guest {
  /** Her phone says where she is, now. */
  tells(): void;
  life(): Life;
}

const isNear = (at: readonly number[] | undefined, within: (x: number, z: number) => boolean): boolean => at !== undefined && within(at[0] / STEPS_PER_CM, at[2] / STEPS_PER_CM);

/** A tunnel that isn't the nest's: down to a place in it and out of it again, step by step, from the hole and to the hole. None: that isn't in it. */
export interface Tunnel {
  wayDown(to: Vec3): readonly Vec3[];
  wayOut(body: AntBody): readonly Vec3[];
}
const NO_WAY: readonly Vec3[] = Object.freeze([]);

/** One frame. */
export interface ColonyFrame {
  readonly her: AntBody;
  /** Her length, cm. */
  readonly length: number;
  readonly dt: number;
  /** Where the picture is taken from. */
  readonly eye: Body;
  /** Something outside the nest is in it. */
  readonly outside: boolean;
  /** Where the things are that she is being shown. */
  readonly shown: readonly WorldPoint[];
  /** An animal that is about, for soldiers to have a look at. */
  readonly trouble: Place | null;
}

/** One of them as the rest of the game sees her: like any other ant. */
interface Shown {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly kind: AntKindId;
  readonly growth: number;
  pose: ReturnType<typeof poseOf>;
}

const q = { x: 0, y: 0, z: 0, w: 1 };

export class Colony implements Around, Grounds {
  private walkers: Walker[] = [];
  private readonly shows = new Map<Walker, Shown>();
  private walks: Walks | null = null;
  readonly trodden = new Trodden();
  private frame = 0;
  private f!: ColonyFrame;
  /** Who goes about in this nest, by number, and what that was worked out from. */
  private about: { readonly by: readonly number[]; readonly nest: string; readonly settings: WorldSettings } = { by: [], nest: '', settings: null as unknown as WorldSettings };
  /** They stand still: the player is far off, or something else is being tried out. Since when, s. */
  private still: number | null = null;
  private readonly wire = new Map<Walker, WirePose>();
  /** By walker: seconds since she was last in sight, and since another player had her in sight. */
  private readonly unseen = new Map<Walker, number>();
  private readonly unwatched = new Map<Walker, number>();
  /** The other players in this room, and those who go with them, as they are drawn in this frame. */
  private people: readonly RemoteAnt[] = [];
  private folks: readonly RemoteAnt[] = [];
  /** What somebody is after already, by name, and which post is whose. */
  private readonly claimed = new Map<string, Walker>();
  private readonly posts = new Map<Walker, number>();
  /** Until when there is none of it, as far as they know, s. */
  private readonly none = new Map<Wish, number>();
  private sweets: Meal[] | null = null;
  readonly scents = new Scents();
  /** Where her mouth goes at a source that is marked, by its name. */
  private readonly meals = new Map<string, Meal>();
  /** What lies dead near enough to the nest, the best to go for first, and pieces that were dropped. */
  private bodies: readonly Remains[] = [];
  private dropped: readonly string[] = [];
  /** How often in a row somebody couldn't get at a thing, and until when nobody tries any more, s. */
  private readonly failed = new Map<string, { times: number; until: number }>();
  /** Those who aren't of this nest and still do something for it: who says where they are, and how it is with them. */
  private readonly guests = new Map<Walker, Guest>();
  private plants: Growing[] | null = null;
  /** Those who go along with a player, for she has told them something (`orders/`), and how far each has got with it. */
  private readonly led = new Map<Walker, Obeying>();
  /** Those of them who help her to carry something. */
  private readonly helps = new Map<Walker, Helping>();
  private readonly calls = new Map<string, CallState>();
  private readonly told = new Map<string, CallNow>();
  private readonly off: () => void;
  /** The drops that lie near the player, where those are who take every step. */
  private drops: { readonly name: string; readonly body: Body; readonly length: number }[] = [];
  private began = 0;
  private cost_: ColonyCost | null = null;
  private readonly hit = newHit();
  private readonly neighbours: Neighbour[] = [];
  private readonly clock: () => number;

  constructor(private readonly options: ColonyOptions) {
    this.clock = options.clock ?? ((): number => performance.now());
    this.off = options.link.mates.onCalled((call) => this.called(call));
  }

  // ---- What they ask of the world ----------------------------------------------------

  get seconds(): number {
    return this.options.link.worldMs() / 1000;
  }

  get site(): NestSite {
    return this.options.home.site;
  }

  get nest(): Nest {
    return this.options.home.nest;
  }

  get surface(): SurfaceWorld {
    return this.options.surface;
  }

  get settings(): WorldSettings {
    return this.options.link.settings.now;
  }

  get path(): PathWorld {
    return this.options.path();
  }

  readonly heightAt = (at: WorldPoint): number => this.options.detail.heightAt(at);

  holds(at: WorldPoint, height: number): boolean {
    return this.options.home.holds(at, height);
  }

  readonly enough = (): boolean => this.clock() - this.began > THINKS;

  near(of: Walker): readonly Neighbour[] {
    const { neighbours, f, settings } = this, { at, height, speed } = of.body, reach = BESIDE + speed * SOONER;
    neighbours.length = 0;
    const is = (body: Body): boolean => Math.abs(body.at.wx - at.wx) < reach && Math.abs(body.at.wz - at.wz) < reach && Math.abs(body.height - height) < reach, by = (body: Body, length: number): void => {
      if (is(body)) neighbours.push({ body, length });
    };
    for (const w of this.walkers) if (w !== of && w.close) by(w.body, w.length);
    for (const w of this.options.besides?.() ?? NOBODY_ELSE) if (w !== of && w.close) by(w.body, w.length);
    // Water holds nobody up, and whoever walks into a drop stops there.
    for (const o of this.drops) if (o.name !== of.meal) by(o.body, o.length);
    // Round the player they make a wider way: she is not to be run into. And round everybody else who is in the room, but for whoever stands in somebody's way.
    if (f.her !== of.body && is(f.her)) neighbours.push({ body: f.her, length: f.length, wide: ROOMY });
    if (of.braced > 0) return neighbours;
    for (const { pose, kind, growth } of this.people) if (is(pose)) neighbours.push({ body: pose, length: bodyLength({ kind, growth }, settings), wide: ROOMY });
    for (const { pose, kind, growth } of this.folks) if (is(pose)) neighbours.push({ body: pose, length: bodyLength({ kind, growth }, settings) });
    return neighbours;
  }

  isGood(at: WorldPoint): boolean {
    return this.surface.waterAt(at) === null && this.heightAt(at) > WET_SAND.top + WET_SAND.fade + 2;
  }

  /** There is ground, and nothing stands on it that is too high to climb over. */
  isFree(at: WorldPoint): boolean {
    return !isBlocked(this.surface, at, 0.2) && !isHole(this.surface, at);
  }

  isTaken(at: WorldPoint, height: number, by: Walker): boolean {
    if (this.walkers.some((w) => w !== by && Math.hypot(w.body.at.wx - at.wx, w.body.at.wz - at.wz) < 1 && Math.abs(w.body.height - height) < 2)) return true;
    return this.surface.nearest(at, height + 0.35, this.hit).distance < 0.22;
  }

  lifeOf(w: Walker): Life {
    return this.guests.get(w)?.life() ?? this.options.link.mates.lifeOf(w.name);
  }

  /** Somebody who goes with the player: from now on she can take, carry and bring home like one of the nest. */
  welcomes(w: Walker, guest: Guest): void {
    this.guests.set(w, guest);
  }

  parts(w: Walker): void {
    if (this.hasInJaws(w) !== null) this.letGo(w);
    this.release(w);
    this.guests.delete(w);
  }

  /** Those who were told to bring meat to an animal that sleeps, and which one that is. */
  private readonly eaters = new Map<Walker, string>();

  /** Whom she brings her meat to, and a place right beside it, on the side she comes from (`Around.feeds`). Null: into the store with it. */
  feeds(w: Walker): { readonly name: string; readonly at: Place } | null {
    const name = this.eaters.get(w), spot = name === undefined ? null : this.sleeperAt(name);
    if (name === undefined || spot === null) return null;
    const { wx, wz } = w.body.at, x = wx - spot.x, z = wz - spot.z, far = Math.hypot(x, z) || 1, off = Math.min(far, BESIDE_IT), at = world(spot.x + (x / far) * off, spot.z + (z / far) * off);
    return { name, at: { at, height: this.heightAt(at) } };
  }

  /** Where it lies, or null: it doesn't sleep any more. */
  private sleeperAt(name: string): Vec3 | null {
    const { link } = this.options, now = link.drowsy?.of(name, link.worldMs(), link.settings.now) ?? null;
    return now?.asleep === true && now.d.attempt !== undefined ? now.d.spot ?? null : null;
  }

  /** What she was after anybody may have again. */
  release(w: Walker): void {
    this.eaters.delete(w);
    for (const [name, by] of this.claimed) if (by === w) this.claimed.delete(name);
    w.meal = null;
    w.sips = null;
  }

  dayOf(w: Walker): Day {
    return dayOf(this.site.seed, w.n, w.kind, this.seconds, this.folk.may);
  }

  /** Who lives in this nest, and what they may do. */
  private get folk(): Folk {
    return folkOf(this.site.name);
  }

  ask(w: Walker, ask: Ask): void {
    this.saysWhere(w);
    this.options.link.mates.ask(w.name, ask);
  }

  /** Where she is counts for whether she can. */
  private saysWhere(w: Walker): void {
    const guest = this.guests.get(w);
    if (guest === undefined) this.options.link.mates.tellNow([this.reportOf(w)]);
    else guest.tells();
  }

  cuts(w: Walker, name: string, at: Bite): void {
    this.saysWhere(w);
    this.harvest?.cut(w.name, name, at, { body: w.body, gauge: this.options.gauge(w.kind) });
  }

  leftIn(name: string): number {
    const { stock, worldMs } = { stock: this.options.link.stock, worldMs: this.options.link.worldMs() };
    return stock.left(name, worldMs);
  }

  fullOf(name: string): number {
    return FOODS[foodOf(name) ?? 'dew'].holds;
  }

  noneOf(wish: Wish): void {
    this.none.set(wish, this.seconds + NONE_FOR);
  }

  smelt(w: Walker, what: Smell): Mark | null {
    return this.scents.of(what, w.body, this.seconds)[0] ?? null;
  }

  marks(what: Smell, name: string, at: Place): void {
    this.scents.lay(what, name, at, this.seconds);
  }

  wipes(name: string): void {
    this.scents.wipe(name);
    this.meals.delete(name);
  }

  failsAt(name: string): void {
    const was = this.failed.get(name) ?? { times: 0, until: -1 };
    was.times += 1;
    if (was.times >= TRIES) {
      was.times = 0;
      was.until = this.seconds + FORGETS;
      this.wipes(name);
    }
    this.failed.set(name, was);
  }

  private isGivenUp(name: string): boolean {
    return (this.failed.get(name)?.until ?? -1) > this.seconds;
  }

  get pool(): { readonly at: Vec3; readonly round: number } | null {
    return this.options.home.pool ?? null;
  }

  /** How full it is, 0..1. */
  private get poolShare(): number {
    const name = poolOf(this.site.name);
    return this.pool === null ? 1 : this.leftIn(name) / this.fullOf(name);
  }

  /** What lies about to be brought home, looked for now and then. What is dead smells as long as there is anything of it. */
  private notices(): void {
    const { site: { at: home }, scents, seconds } = this, near = (x: number, z: number): boolean => Math.hypot(x - home.wx, z - home.wz) < ranges.meatWithin;
    const was = [...this.bodies.map((b) => b.name), ...this.dropped];
    this.bodies = (this.harvest?.remains ?? []).filter(({ name, left, bites }) => left > 0 && bites.length > 0 && near(bites[0].at.x, bites[0].at.z) && !this.isGivenUp(name))
      .sort((a, b) => Math.hypot(a.bites[0].at.x - home.wx, a.bites[0].at.z - home.wz) - Math.hypot(b.bites[0].at.x - home.wx, b.bites[0].at.z - home.wz));
    const loose: string[] = [];
    for (const t of this.options.link.things.values()) if (isPiece(t.name) && t.by === undefined && t.in === undefined && t.at !== undefined && near(t.at[0] / STEPS_PER_CM, t.at[2] / STEPS_PER_CM) && !this.isGivenUp(t.name)) loose.push(t.name);
    this.dropped = loose;
    for (const { name, bites: [{ at }] } of this.bodies) scents.lay('meat', name, { at: world(at.x, at.z), height: at.y }, seconds, false);
    for (const name of loose) {
      const [x, y, z] = this.options.link.things.get(name)?.at ?? [0, 0, 0];
      scents.lay('meat', name, { at: world(x / STEPS_PER_CM, z / STEPS_PER_CM), height: y / STEPS_PER_CM }, seconds, false);
    }
    for (const name of was) if (!loose.includes(name) && !this.bodies.some((b) => b.name === name)) scents.wipe(name);
  }

  loosePiece(w: Walker): Find | null {
    let best: Find | null = null, least = Infinity;
    for (const name of this.dropped) {
      if ((this.claimed.get(name) ?? w) !== w) continue;
      const find = this.find(name), far = find === null ? Infinity : w.farFrom({ at: world(find.at.wx, find.at.wz), height: find.at.height });
      if (far < least) {
        least = far;
        best = find;
      }
    }
    if (best !== null) this.claimed.set(best.load.name, w);
    return best;
  }

  /**
   * Something for one who goes with the player to see to, near `her`, while nothing is wanted of her, or null. What is dead comes first, for it won't lie there for
   * ever; then seeds and water, in turn. Only what isn't far from her nest: she brings it home on foot.
   */
  gathers(w: Walker, her: Body, turn: number, aim: AimAt | null = null, went = 0): { readonly what: Smell; readonly work: Generator<undefined, void> } | null {
    if (this.walkers.length === 0 || this.still !== null || w.kind !== 'worker') return null;
    // Food for one that sleeps, from wherever there is some near: meat, or for a worm what rots on the ground.
    if (aim?.sort === 'insect') {
      const spot = this.sleeperAt(aim.name), species = insectParts(aim.name)?.species ?? '';
      if (spot !== null && isCreature(species) && !takesFood(species, 'meat')) {
        const leaf = this.leafNear(w, spot);
        if (leaf === null) return null;
        this.eaters.set(w, aim.name);
        // As often as with meat: until it has enough, or somebody says otherwise.
        return { what: 'meat', work: goesBackFor(w, this, leaf) };
      }
      if (spot === null || !(this.dropped.some((name) => (this.claimed.get(name) ?? w) === w) || this.bodies.length > 0)) return null;
      this.eaters.set(w, aim.name);
      return { what: 'meat', work: fetchesMeat(w, this) };
    }
    const named = aim === null ? undefined : this.namedIn(w, aim, went);
    if (named !== undefined) return named;
    const within = (x: number, z: number): boolean => Math.hypot(x - her.at.wx, z - her.at.wz) < BY_HER;
    if (this.dropped.some((name) => (this.claimed.get(name) ?? w) === w && isNear(this.options.link.things.get(name)?.at, within)) || this.bodies.some(({ bites: [{ at }] }) => within(at.x, at.z))) return { what: 'meat', work: fetchesMeat(w, this) };
    if (Math.hypot(her.at.wx - this.site.at.wx, her.at.wz - this.site.at.wz) > ranges.meatWithin * 0.6 || this.holds(her.at, her.height + 0.2)) return null;
    const wants = turn % 2 === 0 || !this.has('seed') ? (['dew', 'seed'] as const) : (['seed', 'dew'] as const);
    for (const what of wants) {
      if (!this.has(what)) continue;
      if (what === 'seed') return { what, work: fetchesSeed(w, this, her.at) };
      if (this.pool !== null && this.poolShare < COLONY_NUMBERS.pool.low) return { what, work: fetchesMeal(w, this, 'dew') };
    }
    return null;
  }

  /** What she has been pointed at (`orders/`). Null: it isn't there any more, or she can't bring it home. Undefined: somebody else is after it already. */
  private namedIn(w: Walker, { sort, name }: AimAt, went: number): { readonly what: Smell; readonly work: Generator<undefined, void> } | null | undefined {
    const dead = this.bodies.some((b) => b.name === name) ? this.leftOf(name) : null;
    if (dead !== null) return { what: 'meat', work: fetchesMeat(w, this, dead) };
    if ((this.claimed.get(name) ?? w) !== w) return undefined;
    if (went > 0) return null;
    if (sort === 'food') {
      const o = [...this.options.forage.offers()].find((offer) => offer.name === name), what = o?.food === 'dew' ? 'dew' : 'sweet';
      if (o === undefined || o.inside || (o.food !== 'dew' && o.food !== 'honeydew') || this.leftIn(name) < takes.worth * this.fullOf(name)) return null;
      const foot = what === 'dew' ? world(o.at.x, o.at.z) : world(o.at.x + o.out.x * (o.round + 0.5), o.at.z + o.out.z * (o.round + 0.5)), height = this.heightAt(foot);
      // Up a tall plant they don't go.
      if (o.at.y - height > takes.low) return null;
      const meal: Meal = { name, at: o.at, round: o.round, foot: { at: foot, height } };
      this.claimed.set(name, w);
      this.meals.set(name, meal);
      return { what, work: fetchesMeal(w, this, what, meal) };
    }
    const thing = this.options.link.things.get(name), find = sort === 'thing' && thing?.by === undefined && thing?.in === undefined ? this.find(name) : null;
    if (find === null || find.load.mg > mostFor(w.kind, this.settings)) return null;
    this.claimed.set(name, w);
    return { what: 'seed', work: goesBackFor(w, this, find) };
  }

  /** What is left of that one now, or null: nothing, or there is no getting at it. */
  private leftOf(name: string): Remains | null {
    const now = this.harvest?.remains.find((r) => r.name === name);
    return now !== undefined && now.left > 0 && now.bites.length > 0 && !this.isGivenUp(name) ? now : null;
  }

  private has(wish: Wish): boolean {
    return (this.none.get(wish) ?? -1) < this.seconds;
  }

  wayDown(to: Vec3): readonly Vec3[] {
    return this.options.tunnel?.()?.wayDown(to) ?? NO_WAY;
  }

  wayOut(w: Walker): readonly Vec3[] {
    return this.options.tunnel?.()?.wayOut(w.body) ?? NO_WAY;
  }

  get harvest(): Harvest | null {
    return this.options.harvest?.() ?? null;
  }

  get remains(): Remains | null {
    // As it is now, and not as it was when it was looked for.
    for (const { name } of this.bodies) {
      const now = this.leftOf(name);
      if (now !== null) return now;
    }
    return null;
  }

  hasInJaws(w: Walker): { readonly name: string; readonly mg: number } | null {
    const load = this.options.loads.loadOf(w.name);
    return load === null ? null : { name: load.name, mg: load.mg > 0 ? load.mg : SOME };
  }

  /** The nearest of those who are out for something and have nobody with them. */
  company(w: Walker): Walker | null {
    const out = this.walkers.filter((o) => o !== w && o.kind === 'worker' && !o.inNest && (o.wish === 'explores' || o.wish === 'seed' || o.wish === 'sweet' || o.wish === 'dew' || o.wish === 'meat'));
    return out.sort((a, b) => w.farFrom(a.body) - w.farFrom(b.body))[0] ?? null;
  }

  postOf(w: Walker, posts: readonly Post[]): Post {
    const taken = new Set([...this.posts].filter(([o]) => o !== w && o.wish === 'guards').map(([, i]) => i));
    let i = 0;
    while (i < posts.length - 1 && taken.has(i)) i += 1;
    this.posts.set(w, i);
    return posts[i];
  }

  get disturbance(): Place | null {
    return this.f.trouble;
  }

  // ---- Looking for something -----------------------------------------------------------

  /** Is it somebody's already, or not for them to take? */
  private isSpokenFor(name: string, by: Walker): boolean {
    const { link } = this.options, after = this.claimed.get(name), address = addressOf(name), { f, site } = this;
    if (address === null || (after !== undefined && after !== by) || link.things.has(name) || this.isGivenUp(name)) return true;
    const { wx, wz } = squareMiddle(address), half = spanOf(address.size) / 2;
    return Math.hypot(wx - site.at.wx, wz - site.at.wz) < takes.seedFrom || Math.hypot(wx - f.her.at.wx, wz - f.her.at.wz) < takes.fromHer
      || f.shown.some((s) => Math.abs(s.wx - wx) < half + SHOWN && Math.abs(s.wz - wz) < half + SHOWN);
  }

  *findSeed(w: Walker, near: WorldPoint): Generator<undefined, Find | null> {
    const { detail: { lying } } = this.options, span = spanOf(CRUMBS), cx = Math.floor(near.wx / span), cz = Math.floor(near.wz / span);
    let made = 0;
    // What lies there is laid out where the player is anyway. Elsewhere it is, a little at a time, as somebody comes to look.
    for (let iz = cz - SEED_RINGS; iz <= cz + SEED_RINGS; iz += 1) for (let ix = cx - SEED_RINGS; ix <= cx + SEED_RINGS; ix += 1) {
      if (lying.has(CRUMBS, ix, iz)) continue;
      lying.square(CRUMBS, ix, iz);
      if ((made += 1) % AT_ONCE === 0) yield* w.rests();
    }
    const seed = nearestSeed(lying, { at: near, height: this.heightAt(near) }, mostFor(w.kind, this.settings), (name) => this.isSpokenFor(name, w));
    if (seed === null) return null;
    this.claimed.set(seed.name, w);
    return this.find(seed.name);
  }

  /** The nearest dead leaf, twig or piece of bark to there that she can lift and nobody is after. Only where things are laid out, which is wherever the player is. */
  private leafNear(w: Walker, at: Vec3): Find | null {
    const { lying } = this.options.detail, { things } = this.options.link, most = mostFor(w.kind, this.settings);
    let best: string | null = null, least = Infinity;
    for (const { name, at: there, load } of looseAround(lying, at, LEAVES, isRotting)) {
      const far = Math.hypot(there.x - at.x, there.y - at.y, there.z - at.z), after = this.claimed.get(name);
      if (far >= least || far < BESIDE_IT || (after !== undefined && after !== w) || things.has(name) || this.isGivenUp(name) || (load()?.load.mg ?? Infinity) > most) continue;
      least = far;
      best = name;
    }
    if (best === null) return null;
    this.claimed.set(best, w);
    return this.find(best);
  }

  private find(name: string): Find | null {
    const { lying } = this.options.detail, laid = lying.lying.get(name);
    if (laid !== undefined) return laid;
    const load = lying.load(name);
    return load === null ? null : { load, at: load.home };
  }

  *findMeal(w: Walker, what: 'sweet' | 'dew'): Generator<undefined, Meal | null> {
    const worth = (name: string): boolean => this.leftIn(name) > takes.worth * this.fullOf(name) && (this.claimed.get(name) ?? w) === w, { at: home } = this.site;
    let meal: Meal | null = null;
    if (what === 'dew') {
      const from = w.inNest ? home : w.body.at, drop = this.marked(w, what, worth) !== null ? null : nearestDew({ at: from, height: 0 }, (name) => worth(name) && !this.options.forage.isBare(name), (at) => this.heightAt(at));
      meal = this.marked(w, what, worth);
      if (drop !== null && Math.hypot(drop.at.wx - home.wx, drop.at.wz - home.wz) < ranges.far + 40) {
        const known = [...this.options.forage.offers()].find((o) => o.name === drop.name), at = known?.at ?? v3(drop.at.wx, drop.height + drop.round * 0.45, drop.at.wz);
        meal = { name: drop.name, at, round: drop.round * Math.max(0.35, Math.cbrt(this.leftIn(drop.name) / this.fullOf(drop.name))), foot: { at: drop.at, height: drop.height } };
      }
    } else {
      yield* this.scout(w);
      const { body } = w;
      meal = this.marked(w, what, worth) ?? (this.sweets ?? []).filter(({ name }) => worth(name)).sort((a, b) => Math.hypot(a.at.x - body.at.wx, a.at.z - body.at.wz) - Math.hypot(b.at.x - body.at.wx, b.at.z - body.at.wz))[0] ?? null;
    }
    if (meal !== null) {
      this.claimed.set(meal.name, w);
      this.meals.set(meal.name, meal);
    }
    return meal;
  }

  /** The best of those somebody has marked, if there is still enough in it for her. */
  private marked(w: Walker, what: Smell, worth: (name: string) => boolean): Meal | null {
    for (const { name } of this.scents.of(what, w.body, this.seconds)) {
      const meal = this.meals.get(name);
      if (meal !== undefined && worth(name)) return meal;
    }
    return null;
  }

  /** What is sweet and low enough round the nest: looked over once, a plant at a time. */
  private *scout(w: Walker): Generator<undefined, void> {
    if (this.sweets !== null) return;
    const { detail, surface, habitatAt } = this.options, { at: home } = this.site, found: Meal[] = [];
    this.plants ??= detail.growing(home, takes.sweetWithin, SWEET);
    for (const plant of this.plants) {
      const [offer] = offersOf([plant], surface, habitatAt);
      yield* w.rests();
      if (offer === undefined) continue;
      const { at, out, round, name } = offer, foot = world(at.x + out.x * (round + 0.5), at.z + out.z * (round + 0.5)), height = this.heightAt(foot);
      if (at.y - height < takes.low && out.y > -0.5) found.push({ name, at, round, foot: { at: foot, height } });
    }
    this.sweets = found;
  }

  *take(w: Walker, { load, at }: Find, pace?: () => number): Generator<undefined, boolean> {
    const { link } = this.options, l = w.length, near = load.size * 0.8 + 0.4 * l + 0.1;
    if (!(yield* w.goes({ at: world(at.wx, at.wz), height: at.height }, near, pace))) return false;
    yield* w.turns(v3(at.wx - w.body.at.wx, at.height - w.body.height, at.wz - w.body.at.wz), 4);
    const gauge = this.options.gauge(w.kind), had = link.things.get(load.name), { body } = w;
    if (gauge === null || had?.by !== undefined || had?.in !== undefined) return false;
    const mouth = v3(body.at.wx + body.forward.x * 0.43 * l - at.wx, body.height + 0.2 * l - at.height, body.at.wz + body.forward.z * 0.43 * l - at.wz), grip = v3();
    nearestOn(load, inward(at, mouth, v3()), grip);
    this.saysWhere(w);
    link.mates.grab(w.name, load.name, graspOf(load, stationFor(load, at, grip, body), at, body, gauge));
    for (let t = 0; t < 2.5; t += w.dt) {
      yield* w.rests();
      if (this.hasInJaws(w)?.name !== load.name) continue;
      w.holds = load.name;
      w.weighs = load.mg;
      yield* w.stays(0.5);
      return true;
    }
    return false;
  }

  letGo(w: Walker): string | null {
    const has = this.hasInJaws(w), { body } = w, l = w.length, { up, forward } = body;
    w.holds = null;
    w.weighs = 0;
    if (has === null) return null;
    // What nobody could lift she only takes her jaws off, and if she is the last it may still roll away.
    if (this.options.loads.isDown?.(w.name) === true) {
      const { loads } = this.options, at = loads.restSpot?.(w.name);
      this.options.link.mates.drop(w.name, at, at === undefined ? undefined : loads.goesFrom?.(w.name));
      return has.name;
    }
    // Where it is drawn, if it is, and else before her jaws.
    const { loads } = this.options, drawn = w.close ? loads.dropSpot(w.name) : undefined;
    const spot = drawn ?? spotOf(body.at.wx + (forward.x * 0.5 + up.x * 0.3) * l, body.height + (forward.y * 0.5 + up.y * 0.3) * l, body.at.wz + (forward.z * 0.5 + up.z * 0.3) * l, up, forward);
    this.options.link.mates.drop(w.name, spot, drawn === undefined ? undefined : loads.goesFrom?.(w.name));
    return has.name;
  }

  /** What whoever helps to carry something asks of all this (`carry/help.ts`), those who go with the player as well. */
  readonly hands: Hands = ((colony: Colony) => ({
    helping: new Set<Helping>(),
    get surface(): SurfaceWorld {
      return colony.surface;
    },
    job: (name: string) => colony.options.loads.jobOf?.(name, colony.settings) ?? null,
    gauge: (w: Walker) => colony.options.gauge(w.kind),
    lifts: (w: Walker) => mostFor(w.kind, colony.settings),
    takenTo: (w: Walker) => colony.options.loads.takenTo?.(w.name) ?? null,
    grabs: (w, { load, place }, station, gauge) => {
      colony.saysWhere(w);
      colony.options.link.mates.grab(w.name, load.name, graspOf(load, station, place, w.body, gauge));
    },
    letsGo: (w: Walker, home: boolean) => {
      const thing = colony.letGo(w);
      // Whoever let go of it last has brought it home: the host knows which of them that was.
      if (home && thing !== null) colony.ask(w, { ask: 'deliver', thing, to: colony.site.name });
    },
    store: (w: Walker) => floorOf(colony, roomPlace(colony.nest.plan, 'food', colony.site.seed, w.n, w.chosen)),
  }) satisfies Hands)(this);

  /** She helps no more, and lets go of what she had hold of for that. */
  private quits(w: Walker): void {
    this.helps.get(w)?.ends();
    if (this.helps.delete(w) && this.hasInJaws(w) !== null) this.letGo(w);
  }

  // ---- Every frame -----------------------------------------------------------------------

  /** Once a frame, when the player has moved. */
  update(f: ColonyFrame): void {
    const { link: { mates } } = this.options, { site } = this, began = this.clock();
    this.f = f;
    this.frame += 1;
    this.began = began;
    this.people = this.options.link.others();
    this.folks = this.options.link.guardsAbout();
    if (this.about.nest !== site.name || this.about.settings !== this.settings) this.about = { by: aboutIn(site.name, this.settings), nest: site.name, settings: this.settings };
    const { by } = this.about;
    mates.offer(by.length > 0 ? site.name : null);
    if (mates.walks !== this.walks) this.begin(mates.walks);
    if (this.walkers.length > by.length || (this.walks !== null && this.walkers.length < by.length) || this.walkers.some(({ n }, i) => n !== by[i])) this.count(by);
    // Whoever calls is told that nobody can come, too.
    this.passCalls(f.dt);
    if (this.walkers.length === 0) {
      this.cost_ = null;
      return;
    }
    const far = Math.hypot(f.her.at.wx - site.at.wx, f.her.at.wz - site.at.wz), busy = this.led.size > 0 || [...this.calls.values()].some((c) => c.team.length > 0);
    if (far > AWAKE && !busy) {
      this.still ??= this.seconds;
      this.cost_ = null;
      return;
    }
    if (this.still !== null) {
      const since = this.seconds - this.still;
      this.still = null;
      if (since > GOES_ON) for (const w of this.walkers) this.place(w);
    }
    if (this.frame % NOTICES_EVERY === 1) this.notices();
    if (this.frame % DROPS_EVERY === 0) this.drops = [...this.options.forage.offers()].filter((o) => o.drop && this.leftIn(o.name) > 0).map(({ name, at, round }) => ({ name, body: { at: world(at.x, at.z), height: at.y }, length: round * 2 }));
    let thinks = 0, close = 0;
    for (const w of this.walkers) {
      w.owed += f.dt;
      if ((this.frame + w.n) % LOOKS_EVERY === 0) this.lookFor(w);
      if (!w.close && (this.frame + w.n) % EVERY !== 0) continue;
      this.heeds(w);
      if (w.close) close += 1;
      if (w.work === null) {
        const from = this.clock();
        this.choose(w);
        thinks += this.clock() - from;
      }
      const dt = w.owed;
      w.owed = 0;
      w.tick(dt);
    }
    mates.tell(this.walkers.map((w) => this.reportOf(w)));
    const took = this.clock() - began;
    this.count_(close, thinks, took - thinks);
  }

  /** The ants of another nest, or the same ones anew. */
  private begin(walks: Walks | null): void {
    this.walks = walks;
    this.walkers = [];
    for (const help of this.helps.values()) help.ends();
    for (const map of [this.shows, this.unseen, this.unwatched, this.claimed, this.posts, this.none, this.calls, this.wire, this.told, this.led, this.helps]) map.clear();
    this.sweets = this.plants = null;
    this.scents.clear();
    this.meals.clear();
    this.failed.clear();
    this.bodies = this.dropped = [];
    this.trodden.clear();
    this.still = null;
  }

  /** These of them are walked. */
  private count(by: readonly number[]): void {
    const { walks } = this;
    if (walks === null || walks.nest !== this.site.name) return;
    const here = this.walkers;
    this.walkers = here.filter((w) => by.includes(w.n));
    for (const w of here) if (!by.includes(w.n)) this.drop(w);
    for (const n of by) {
      if (this.walkers.some((w) => w.n === n)) continue;
      const w = new Walker(mateName(walks.nest, n), n, this.folk.kinds[n - 1], this), state = walks.mates.find((m) => m.n === n);
      this.walkers.push(w);
      w.piece = this.dayOf(w).piece;
      w.wish = this.dayOf(w).wish;
      if (state?.at !== undefined && walks.since !== null && walks.since < GOES_ON) this.standAt(w, state.at, state.doing);
      else this.place(w);
    }
    this.walkers.sort((a, b) => a.n - b.n);
  }

  private drop(w: Walker): void {
    this.quits(w);
    if (this.hasInJaws(w) !== null) this.letGo(w);
    this.shows.delete(w);
    this.wire.delete(w);
    this.posts.delete(w);
    this.led.delete(w);
    for (const [name, by] of this.claimed) if (by === w) this.claimed.delete(name);
  }

  /** Where she stood when she was walked last. */
  private standAt(w: Walker, at: WirePose, doing: Activity): void {
    const up = v3(), forward = v3();
    directionsOf(unpackTurn(at.turn, q), up, forward);
    w.put(world(at.x / STEPS_PER_CM, at.z / STEPS_PER_CM), at.height / STEPS_PER_CM, forward);
    // Who lay asleep sleeps on.
    if (doing === 'rests') w.wish = 'rests';
    if (doing === 'rests' && at.repose > 0) w.lies('sleep');
  }

  /** Where her day has brought her by now. */
  private place(w: Walker): void {
    if (this.hasInJaws(w) !== null) this.letGo(w);
    const day = this.dayOf(w), { her, eye } = this.f, out = !this.holds(her.at, her.height + 0.2);
    w.piece = day.piece;
    w.wish = this.can(w, day.wish) ? day.wish : this.folk.may.has('explores') ? 'explores' : 'rests';
    w.chosen += 1;
    const { at, height } = placeByDay(w, this, (p) => !out || Math.min(Math.hypot(p.wx - her.at.wx, p.wz - her.at.wz), Math.hypot(p.wx - eye.at.wx, p.wz - eye.at.wz)) > fadeReach(w.length, this.f.length).gone + SPARE);
    const turn = dice(this.site.seed, w.n, 30 + w.chosen) * Math.PI * 2;
    w.put(at, height, v3(Math.cos(turn), 0, Math.sin(turn)));
    if (w.wish === 'rests' && day.until - this.seconds > 20) w.lies('sleep');
    w.doing = w.wish === 'rests' ? 'rests' : w.doing;
    w.work = errandOf(w, this);
  }

  private can(w: Walker, wish: Wish): boolean {
    const at = this.walkers.reduce((sum, o) => sum + (o !== w && o.wish === wish ? 1 : 0), 0);
    return at < COLONY_NUMBERS.most[wish];
  }

  /** She is done with something. What next? */
  private choose(w: Walker): void {
    this.release(w);
    const led = this.led.get(w);
    if (led !== undefined) {
      w.work = this.obeys(w, led);
      return;
    }
    const { again } = w;
    w.again = null;
    const day = this.dayOf(w), left = w.left === null ? null : this.find(w.left);
    w.piece = day.piece;
    w.chosen += 1;
    if (this.hasInJaws(w) !== null) {
      w.wish = 'seed';
      w.work = carriesOn(w, this);
      return;
    }
    if (left !== null) {
      w.wish = 'seed';
      w.work = goesBackFor(w, this, left);
      return;
    }
    w.left = null;
    const home: AtHome = {
      at: (wish) => this.walkers.reduce((sum, o) => sum + (o !== w && o.wish === wish ? 1 : 0), 0),
      has: (wish) => this.has(wish) && (wish !== 'meat' || this.remains !== null || this.dropped.some((name) => (this.claimed.get(name) ?? w) === w && this.find(name) !== null)) && (wish !== 'sweet' || this.sweets === null || this.sweets.length > 0), company: this.has('escorts') && this.company(w) !== null, may: this.folk.may,
      smells: (wish) => (wish === 'meat' || wish === 'seed' || wish === 'sweet' || wish === 'dew' ? this.scents.smells(wish, this.seconds) : 0),
      wants: (wish) => (wish === 'dew' && this.pool !== null ? 1 + COLONY_NUMBERS.pool.wants * Math.max(0, 1 - this.poolShare / COLONY_NUMBERS.pool.low) : 1),
    };
    w.wish = chooses(w.kind, day, this.lifeOf(w), home, dice(this.site.seed, w.n, 1000 + w.chosen * 7 + day.piece), again);
    w.work = errandOf(w, this);
  }

  // ---- In sight or not --------------------------------------------------------------------

  /** Is she near enough to be drawn, and does nothing stand between? */
  sees(w: Walker): boolean {
    const { f: { her, eye, length } } = this;
    return Math.min(w.farFrom(her), w.farFrom(eye)) < fadeReach(w.length, length).gone + SPARE && this.isSeen(w);
  }

  /** Does another player in this room see her? What this phone says of where she is that player's phone draws: then too she takes every step. */
  isWatched(w: Walker): boolean {
    const { settings } = this;
    return this.people.some(({ pose, kind, growth }) => {
      const long = bodyLength({ kind, growth }, settings);
      return w.farFrom(pose) < fadeReach(w.length, long).gone + SPARE && this.isSeen(w, { at: pose.at, height: pose.height + EYE * pose.up.y }, true);
    });
  }

  private lookFor(w: Walker): void {
    const { f: { her, eye, length, dt } } = this, far = Math.min(w.farFrom(her), w.farFrom(eye)), near = far < fadeReach(w.length, length).gone + SPARE, long = LOOKS_EVERY * dt;
    const seen = near && this.isSeen(w);
    this.unseen.set(w, seen ? 0 : (this.unseen.get(w) ?? Infinity) + long);
    this.unwatched.set(w, this.people.length > 0 && this.isWatched(w) ? 0 : (this.unwatched.get(w) ?? Infinity) + long);
    // Who is at it takes every step whether she can be seen or not: down a worm's tunnel for one.
    w.comesNear((near && (this.unseen.get(w) ?? Infinity) < SEEN_FOR) || (this.unwatched.get(w) ?? Infinity) < SEEN_FOR || (w.doing === 'fights' && far < 100) || (w.doing === 'answers' && far < 30));
  }

  /** Is there nothing but air between the eye and her? In the open plants may hide her, and that is well. */
  private isSeen(w: Walker, eye: Body = this.f.eye, outside = this.f.outside): boolean {
    const within = w.inNest, eyeIn = this.holds(eye.at, eye.height);
    if (!within && !eyeIn) return true;
    if (!within && !outside) return false;
    const { at, height, up } = w.body, over = w.length * 0.35, dx = at.wx + up.x * over - eye.at.wx, dy = height + up.y * over - eye.height, dz = at.wz + up.z * over - eye.at.wz, far = Math.hypot(dx, dy, dz), steps = Math.ceil(far / SIGHT);
    const p = { wx: 0, wz: 0 } as { wx: number; wz: number };
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps, y = eye.height + dy * t;
      p.wx = eye.at.wx + dx * t;
      p.wz = eye.at.wz + dz * t;
      if (y < this.heightAt(p as WorldPoint) && !this.holds(p as WorldPoint, y)) return false;
    }
    return true;
  }

  /** All of them that this phone walks just now. */
  get awake(): readonly Walker[] {
    return this.still !== null ? NOBODY_ELSE : this.walkers;
  }

  /** The body of one that this phone walks, by her name, or null. */
  bodyOf(name: string): AntBody | null {
    return this.still !== null ? null : this.walkers.find((w) => w.name === name)?.body ?? null;
  }

  /** She isn't to be drawn: there is soil between her and the eye. She may take every step all the same, for somebody else who sees her. */
  hides(id: string): boolean {
    const w = this.walkers.find((o) => o.name === id);
    return w !== undefined && (!w.close || ((this.unseen.get(w) ?? Infinity) >= SEEN_FOR && w.doing !== 'fights' && w.doing !== 'answers'));
  }

  /** All of them, as other ants are (`net/link.ts`). The same objects every time. */
  ants(): readonly RemoteAnt[] {
    if (this.still !== null) return NOBODY;
    return this.walkers.map((w) => {
      let shown = this.shows.get(w);
      if (shown === undefined) this.shows.set(w, shown = { id: w.name, name: 'Nestmate', color: '#d9b08c', kind: w.kind, growth: 1, pose: poseOf(w.body) });
      shown.pose = w.body.mode === 'air' ? { ...poseOf(w.body), falling: true } : poseOf(w.body);
      return shown;
    });
  }

  /** What her mouth is at, or null. */
  sipsOf(id: string): Vec3 | null {
    return this.walkers.find((w) => w.name === id)?.sips ?? null;
  }

  private reportOf(w: Walker): MateReport {
    let pose = this.wire.get(w);
    if (pose === undefined) this.wire.set(w, pose = newWirePose());
    toWire(poseOf(w.body), 1, pose);
    return { n: w.n, doing: w.doing, pose };
  }

  // ---- What a player has told them (`orders/`) ---------------------------------------------------

  /** Has she been told something new? Then she leaves what she is at, but for a call for help, which comes first. And when she is let go she takes up her own day again. */
  private heeds(w: Walker): void {
    const { mates } = this.options.link, told = mates.toldOf(w.name);
    let led = this.led.get(w);
    if (told === null) {
      if (led === undefined) return;
      this.led.delete(w);
      this.quits(w);
      this.options.hunt()?.leave(w.name);
      w.forget();
      w.doing = 'returns';
      w.work = this.goesHome(w);
      return;
    }
    if (led === undefined) this.led.set(w, led = new Obeying((no, strays) => mates.done(w.name, no, strays)));
    if (!led.hears(told) || [...this.calls.values()].some(({ team, over }) => !over && team.includes(w))) return;
    // On with what she helps to carry already: it has only been said where to.
    const { task } = told, goesOn = task?.order === 'carry' && this.helps.has(w) && this.hasInJaws(w)?.name === task.aim?.name;
    if (goesOn) this.helps.get(w)?.ends();
    else this.quits(w);
    this.helps.delete(w);
    const has = goesOn ? null : this.letGo(w);
    // What she was bringing home when she was called away she goes back for one day.
    if (has !== null && w.wish !== 'rests') w.left = has;
    this.release(w);
    this.options.hunt()?.leave(w.name);
    w.forget();
    w.work = this.obeys(w, led);
  }

  /** Out of wherever she was led. What next she then thinks of herself. */
  private *goesHome(w: Walker): Generator<undefined, void> {
    yield* w.passes(this.wayOut(w), DAILY);
  }

  /** One who has been told something, for as long as nothing else is said to her: what she is to do now first, and else what she was told to do all along. */
  private *obeys(w: Walker, led: Obeying): Generator<undefined, void> {
    const { scene } = this;
    let there = false, stands: Place | null = null;
    led.fresh = false;
    if (w.body.repose !== 'up') {
      w.lies('up');
      yield* w.stays(0.7);
    }
    w.forget();
    for (;;) {
      const { told } = led, her = told === null ? null : scene.caller(told.by), { hunt } = scene;
      if (told === null || her === null) {
        w.stop();
        yield;
        continue;
      }
      const far = w.farFrom(her), off = (from: Body): number => {
        const to = hunt?.toward(w.body, w.name) ?? null;
        return to === null ? Infinity : Math.hypot(to.x - from.at.wx, to.y - from.height, to.z - from.at.wz);
      }, prey = (): number => off(her);
      led.step({ dt: w.dt, far, hunt, prey, hurt: false, sets: (name) => this.options.sets?.(name) });
      const { task } = led, at = told.at;
      if (hunt !== null && led.wants(hunt, { far, prey, place: () => (at === undefined ? Infinity : off({ at: world(at.x, at.z), height: at.y })) }) !== null) {
        const how = goesFor(w, hunt, there);
        there ||= how === 'holds';
        if (how !== null) {
          this.quits(w);
          yield;
          continue;
        }
      } else if (there) {
        there = false;
        hunt?.leave(w.name);
        w.forget();
      }
      if (task?.order === 'gather') {
        const finds = led.trips < ORDERS.gather.trips && far < ORDERS.gather.strays ? this.gathers(w, her, w.chosen + led.trips, task.aim ?? null, led.trips) : null;
        if (finds === null) led.finishes();
        else {
          if (finds.what !== 'meat') led.trips += 1;
          yield* finds.work;
          this.release(w);
        }
        yield;
        continue;
      }
      if (task?.order === 'carry' && task.aim !== undefined) {
        const help = this.helps.get(w) ?? new Helping(w, { name: task.aim.name, by: told.by, to: task.to }, this.hands);
        this.helps.set(w, help);
        if (!help.tick()) {
          this.helps.delete(w);
          led.finishes();
        }
        yield;
        continue;
      }
      if (this.wayOut(w).length > 0 && (told.duty === 'stay' || scene.wayOut(her as AntBody).length === 0)) {
        yield* w.passes(this.wayOut(w), ALERT);
        yield;
        continue;
      }
      if (told.duty === 'stay') {
        if (stands === null) {
          stands = at === undefined ? { at: w.body.at, height: w.body.height } : { at: world(at.x, at.z), height: at.y };
          if (!this.holds(stands.at, stands.height + 0.2) && Math.abs(this.heightAt(stands.at) - stands.height) < 4) stands = { at: stands.at, height: this.heightAt(stands.at) };
        }
        yield* this.waitsAt(w, stands);
        continue;
      }
      yield* this.goesAlong(w, her, told.far, far);
    }
  }

  /** One tick of coming along with her: in a ring round her, as far off as was said, and out of her way. */
  private *goesAlong(w: Walker, her: Body, how: FarId, far: number): Generator<undefined, void> {
    const turn = 0.9 + w.n * 1.9, ring = (3 + 0.6 * (w.n % 3)) * ORDERS.far[how], side: Place = { at: world(her.at.wx + Math.cos(turn) * ring, her.at.wz + Math.sin(turn) * ring), height: her.height };
    w.doing = 'escorts';
    if (far > ring + 11) w.chase({ at: her.at, height: her.height }, w.hastens(far), 7);
    else if (w.flatTo(side) > (w.body.speed > 0.3 ? 0.5 : 1.8)) {
      w.forget();
      w.across(side, w.flatTo(side) > 8 ? URGENT : w.flatTo(side) > 2.5 ? ALERT : DAILY, Math.min(1, w.flatTo(side) / 1.2));
    } else {
      yield* w.turns(v3(her.at.wx - w.body.at.wx, 0, her.at.wz - w.body.at.wz));
      yield* w.rests();
      return;
    }
    yield;
  }

  /** There, or on her way there, for a little while. */
  private *waitsAt(w: Walker, place: Place): Generator<undefined, void> {
    if (w.farFrom(place) > ORDERS.stay.near) {
      w.doing = 'escorts';
      // As near as she gets, and there she stands. At the mouth of the nest or on a stone she may be right over the place or under it and never any nearer: asked anew at once, she would be sent there for good within one tick
      // (Joshua, 2026-12-29: the game stood still).
      yield* w.goes(place, ORDERS.stay.near * 0.6, () => w.hastens(w.farFrom(place)));
    }
    w.doing = 'guards';
    yield* w.stays(1.5 + (w.n % 3) * 0.5);
  }

  /** Those who might hear her, for the wheel. */
  allies(her: Body): readonly Near[] {
    return this.still !== null ? [] : this.walkers.map((w) => ({ name: w.name, called: 'Nestmate', kind: w.kind, group: 'colony' as const, told: this.options.link.mates.toldOf(w.name), far: w.farFrom(her) }));
  }

  /** One of those who go with this phone's player looks for trouble: whatever is near enough to her is to be gone for. */
  get prowls(): boolean {
    return [...this.led.values()].some(({ told, mode }) => mode === 'aggressive' && told?.duty !== 'stay' && told?.by === this.options.link.me);
  }

  // ---- Calls --------------------------------------------------------------------------------

  private readonly scene = ((colony: Colony) => ({
    caller: (by: string): Body | null => (by === colony.options.link.me ? colony.f.her : colony.options.link.others().find((o) => o.id === by)?.pose ?? colony.bodyOf(by)),
    get hunt(): Hunt | null {
      return colony.options.hunt();
    },
    wayOut: (body: AntBody): readonly Vec3[] => colony.options.tunnel?.()?.wayOut(body) ?? NO_WAY,
  }))(this);

  /** Somebody has called. */
  private called(call: Call): void {
    if (this.f === undefined || this.calls.get(call.by)?.over === false) return;
    this.musters(call, this.scene, this.walkers);
  }

  /** An animal (`by`) has struck one of the nest out there. Nobody has to call for that: its soldiers who are near enough go for it, and for nothing else. Never for one that only passes. */
  struck(name: string, by: string): void {
    const { scene } = this, at = this.bodyOf(name);
    if (this.f === undefined || at === null || [...this.calls.values()].some(({ call, over }) => (call.about === by || call.by === name) && !over)) return;
    const soldiers = this.walkers.filter((w) => w.kind === 'soldier' && w.name !== name);
    if (soldiers.length === 0) return;
    this.musters({ by: name, at: v3(at.at.wx, at.height, at.at.wz), about: by }, {
      caller: scene.caller, wayOut: scene.wayOut,
      get hunt() {
        const { hunt } = scene;
        return hunt?.prey === by ? hunt : null;
      },
    }, soldiers);
  }

  /** Those of these who can be there soon enough come. */
  private musters(call: Call, scene: CallState['scene'], who: readonly Walker[]): void {
    const state = new CallState(call, scene), at: Place = { at: world(call.at.x, call.at.z), height: call.at.y };
    this.calls.set(call.by, state);
    if (this.still !== null) return;
    const seconds = new Map(who.map((w) => [w.name, w.hurries(this.wayTo(w, at))]));
    // Whoever is to keep out of every fight does.
    const come = answers(who.filter((w) => this.led.get(w)?.mode !== 'passive').map((w) => ({ name: w.name, kind: w.kind, doing: w.doing, seconds: seconds.get(w.name) as number })));
    for (const name of come) {
      const w = this.walkers.find((o) => o.name === name) as Walker;
      this.quits(w);
      const has = this.letGo(w);
      if (has !== null) w.left = has;
      state.team.push(w);
      w.sips = null;
      w.doing = 'answers';
    }
    for (const w of state.team) w.work = this.goes(w, state);
  }

  /** She comes, and when it is over she goes back to what she was at. */
  private *goes(w: Walker, state: CallState): Generator<undefined, void> {
    const { wish } = w;
    yield* state.answer(w);
    w.forget();
    w.doing = 'returns';
    yield* w.passes(this.wayOut(w), DAILY);
    if (w.left !== null || wish === 'rests' || this.led.has(w)) return;
    w.wish = wish;
    yield* errandOf(w, this);
  }

  /** About how far she has to go, cm. */
  private wayTo(w: Walker, to: Place): number {
    const { nest, site } = this, here = (at: WorldPoint, height: number): Vec3 => v3(at.wx - site.at.wx, height - nest.base, at.wz - site.at.wz), a = here(w.body.at, w.body.height), b = here(to.at, to.height);
    const within = w.inNest, there = this.holds(to.at, to.height + 0.2), long = (p: Vec3, r: Vec3): number => {
      const line = this.path.ways.between(p, r);
      return line.reduce((sum, s, i) => (i === 0 ? 0 : sum + Math.hypot(s.x - line[i - 1].x, s.y - line[i - 1].y, s.z - line[i - 1].z)), 0);
    }, flat = (p: Vec3, r: Vec3): number => Math.hypot(p.x - r.x, p.z - r.z) * 1.15;
    if (within && there) return long(a, b);
    if (!within && !there) return flat(a, b);
    const [inside, outside] = within ? [a, b] : [b, a], m = mouthBetween(nest.plan, inside, outside);
    return m === null ? Infinity : long(inside, m.at) + flat(m.at, outside);
  }

  private passCalls(dt: number): void {
    const { link: { mates } } = this.options;
    for (const [by, state] of this.calls) {
      state.pass(dt);
      const last = this.told.get(by), { now } = state;
      if (!isMate(by) && (last === undefined || last.state !== now.state || last.coming !== now.coming || last.there !== now.there || Math.abs(last.seconds - now.seconds) >= 1)) {
        this.told.set(by, now);
        mates.answer(by, now);
      }
      if (!state.over) continue;
      this.calls.delete(by);
      this.told.delete(by);
    }
  }

  // ---- For the reports -------------------------------------------------------------------------

  private count_(close: number, thinks: number, moves: number): void {
    const doing: Partial<Record<Activity, number>> = {};
    for (const w of this.walkers) doing[w.doing] = (doing[w.doing] ?? 0) + 1;
    this.cost_ = { population: this.about.by.length, awake: this.walkers.length, close, drawn: 0, answering: [...this.calls.values()].reduce((sum, c) => sum + c.team.length, 0), doing, thinks, moves };
  }

  /** `drawn`: how many of them are in the picture, and `limbs`: ms their legs and feelers took. */
  cost(drawn: number, limbs: number): ColonyCost {
    const { cost_: c } = this;
    return c === null ? { population: this.walks === null ? 0 : this.about.by.length, awake: 0, close: 0, drawn, answering: 0, doing: {}, thinks: 0, moves: limbs } : { ...c, drawn, moves: c.moves + limbs };
  }

  /** What each of them is at, for the tests and whoever looks. */
  get doings(): readonly { readonly name: string; readonly kind: AntKindId; readonly doing: Activity; readonly wish: Wish; readonly at: Vec3; readonly inside: boolean; readonly close: boolean; readonly holds: string | null; readonly tale: readonly string[] }[] {
    return this.walkers.map((w) => ({ name: w.name, kind: w.kind, doing: w.doing, wish: w.wish, at: v3(w.body.at.wx - this.site.at.wx, w.body.height - this.nest.base, w.body.at.wz - this.site.at.wz), inside: w.inNest, close: w.close, holds: w.holds, tale: w.tale }));
  }

  dispose(): void {
    this.off();
    this.walkers = [];
  }
}

const NOBODY: readonly RemoteAnt[] = Object.freeze([]);
const NOBODY_ELSE: readonly Walker[] = Object.freeze([]);
