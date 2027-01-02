/**
 * THE WILD INSECTS ROUND HER: aphids on their plants, earthworms in the soil and flies. The engine thinks and moves for them
 * (`CreatureSim`) and draws them (`FaunaView`), with the same lighter shapes farther off as every ant's, but for the worm, which
 * the game draws itself (`worm/`); how many there are and how they are set is in `wild.ts`. This joins them to the island: what they stand on, what they feed on, the weather,
 * her, and what she bumps into.
 *
 * SHE IS SO SMALL THAT THEY ARE A PART OF THE LANDSCAPE. A worm is up to a hundred times as long as she is, and she can walk along it,
 * and up onto a fly that sits. So those near her are solids, made anew in every frame from where they are drawn
 * (`GroundDetail.setMoving`).
 *
 * Two simulations, because a fly sits on whatever lies on top (a pebble, a dead leaf) and the others go by the ground itself.
 *
 * WHO OF THEM SITS WHERE is the host's to say (`wild/Wilds.ts`, `InsectsOptions.who`). One that was brought down or has got away isn't about, though the engine goes on with it and it keeps its place among the nearest; and where somebody new
 * has come, the engine makes that one, in every square there is just now, near her or not. Nothing of it is remembered here, so nobody is somebody else because she walked off and came back.
 *
 * WHOEVER WAKES UP because she has come near may have been eaten in the meantime, and is at what it was at while nobody looked: that says the clockwork (`wildlife/clock.ts`). Whoever is about already isn't asked about there any more.
 *
 * THEY FIND SOMETHING TO EAT, are hungry and are full: what the engine asks about that is answered in `Meals.ts`.
 */
import * as THREE from 'three';
import type { Assets } from '../../engine/assets/assets';
import { CreatureSim } from '../../engine/creatures/CreatureSim';
import { RAINING_MM_HR } from '../../engine/creatures/intent';
import { unitsOfMm, type CreatureId, type CreatureSpecies, type WildCreatureId } from '../../engine/creatures/species';
import { newCreature, type CreatureState, type NewCreatureOptions } from '../../engine/creatures/state';
import { aheadOn } from '../../engine/creatures/surface';
import type { CreatureWeather, CreatureWorld, Disturbance } from '../../engine/creatures/world';
import { addDetail, castShade } from '../../engine/fauna/detail';
import { FaunaView } from '../../engine/fauna/FaunaView';
import { world, type WorldPoint } from '../../engine/world/coords';
import type { PlantSource } from '../../engine/world/ecology/resources';
import type { Habitat } from '../../engine/world/habitat';
import type { Normal } from '../../engine/world/heightfield';
import type { ObjectCellId } from '../../engine/world/objects/cells';
import { litLikeGround } from '../ants/antModel';
import { SolidList } from '../ground/solidBox';
import { newHit, type IsLaidOut, type SurfaceWorld } from '../ground/surface';
import { insectIdOf, sortOf } from '../life/names';
import type { Buried } from '../senses/contract';
import { INSECT_DETAIL, SMALL_LEGS, WORM } from '../settings';
import type { Mood } from '../tame/contract';
import { v3, type Vec3 } from '../vec';
import type { Budget } from '../wildlife/budget';
import type { Told } from '../wildlife/clock';
import { kindFor } from '../wildlife/kinds';
import { Larder, type Dead, type LarderOptions } from '../wildlife/larder';
import type { Wildlife } from '../wildlife/Wildlife';
import { Meals, type Meal } from './Meals';
import { Seats } from './seats';
import type { Shown } from './SharedSmall';
import { awayFromNest, beginningOf, disturbanceOf, manyOf, nameOf, NAPS, onNest, SITTING, WILD, WILD_IDS, wildOf, type Ground, type HowMany, type InJaws, type Passer, type Wild } from './wild';
import { Underway } from './worm/underway';
import { WormView, type Led } from './worm/WormView';
import { isOwnName } from '../tame/contract';
import type { Jointed } from '../hunters/bodies';
import { hardenBody } from '../hunters/places';
import { readFly } from './fly/drawn';
import { FlyQuarry } from './fly/FlyQuarry';
import { FLY as FLY_BODY, FlyParts } from './fly/parts';

export interface InsectsOptions {
  readonly seed: number;
  readonly rung: string;
  /** Copies of the game's own models (`engine/fauna/insects.ts`). */
  readonly loadModel: Assets['loadModel'];
  readonly groundAt: (at: WorldPoint) => number;
  readonly normalAt: (at: WorldPoint) => Normal;
  readonly habitatAt: (at: WorldPoint) => Habitat;
  readonly plantsOf: (cx: number, cz: number) => readonly PlantSource[] | null;
  /** How high the ground is that plants are rooted in, cm: without its bumps. Left out: as high as any other. */
  readonly rootsAt?: (at: WorldPoint) => number;
  /** What lies about dead, and the scraps of dead leaves within so many cm of a place. Left out: nothing does. */
  readonly dead?: () => readonly Dead[];
  readonly leaves?: LarderOptions['leaves'];
  readonly weather: () => CreatureWeather;
  /** The ground with everything that lies and grows on it, but none of the insects. */
  readonly still: SurfaceWorld;
  /** Only that, without the ground. */
  readonly lying: SurfaceWorld;
  readonly nest: () => Ground;
  /** How many dots tall one so long comes out so far from the eye, cm. */
  readonly dotsAt: (length: number, distance: number) => number;
  /** Is everything there that lies near a place? Left out: it always is. */
  readonly isLaidOut?: IsLaidOut;
  /** May anything of a ball there, its radius in cm, be in the picture? Left out: all of it is. */
  readonly sees?: (at: WorldPoint, height: number, radius: number) => boolean;
  /** What she bumps into besides what stands still, or null: nothing. */
  readonly bump: (solids: SolidList | null) => void;
  /** Animals of another sort (`hunters/`) that are to be solid as well: there is one list for all that moves. How many solids that were. */
  readonly others?: (at: WorldPoint, height: number, near: number, into: SolidList) => number;
  /**
   * Which of those who ever sat in a seat is there, by name, and whether it is about just now. `changes`: how often that has been somebody else. Left out: the first ones, all of them about.
   * And of one that hasn't been about until now, whether it is there to wake up, and what it was at. Left out: it is there if it is about, and begins as it comes.
   */
  readonly who?: { readonly changes: number; generationOf(name: string): number; isIn(name: string): boolean; wakes?(name: string): boolean; told?(name: string): Told | null };
  /** The world's settings, for how many of a kind move at once. The same object until one of them changes. Left out: as many as to begin with. */
  readonly settings?: () => HowMany;
  /** For a test (`dev/WildlifeRun.ts`): nobody lives here by itself, only whoever is put here (`puts`), of these kinds and however many. Left out: the wild ones. */
  readonly only?: readonly CreatureSpecies[];
  /** A clock, ms, for whoever wants to know what they cost (`cost`). Left out: nobody does. */
  readonly now?: () => number;
  /** How many live in a square (`wildlife/`), and how many of all wild animals may be awake at once. Left out: as many as were laid out, and as many as there may be of a kind. */
  readonly wildlife?: Pick<Wildlife, 'expected'>;
  readonly budget?: Pick<Budget, 'room'>;
  /** She gives this one something, by name: from now on this phone thinks for it. Left out: it does anyway. */
  readonly claims?: (name: string) => void;
}

export interface InsectsFrame {
  /** Her, and everybody else there is. */
  readonly passers: readonly Passer[];
  /** Round where they live and are seen to, if that isn't her: whom the player goes about as. Left out: her. */
  readonly centre?: WorldPoint;
  /** What else they shy at: whoever hunts them (`Beasts.stirs`). Left out: nobody does. */
  readonly stirs?: readonly Disturbance[];
  /** Dead ones in somebody's jaws (`Beasts.carried`). Left out: there are none. */
  readonly carried?: readonly InJaws[];
  /** Flies, aphids and worms that are hers (`companions/`). Whoever has them there moves them: they are only fed, seated and drawn here like the others, and are there for everybody to meet. Left out: there are none. */
  readonly own?: readonly CreatureState[];
  /** Those that a spider's web holds, by their number, and where (`webs/Strays.ts`). They are alive and about, and that is where they are, whatever they want. Left out: none is. */
  readonly held?: ReadonlyMap<string, InJaws>;
  /** Flies and aphids that another phone thinks for, by their number, and where that one has them (`SharedSmall.ts`). Left out: there are none. */
  readonly led?: ReadonlyMap<string, Shown>;
  readonly eye: WorldPoint;
  readonly eyeHeight: number;
  readonly dt: number;
}

/** A fly looks for something to sit on this far over the ground, cm, and is this near when it sits. */
const OVER = 3, SITS = 0.02;
/**
 * What a fly sits on is looked for only this near to her, cm. The plants and pebbles there are laid out already; for one
 * anywhere in a square she comes near to they had to be laid out first, and the game stood still for it. Farther off it
 * sits on the ground, and at that distance nobody can tell.
 */
const LOOKED_AT = 300;
/**
 * The first question about a place takes milliseconds, and a worm that looks for a way asks about dozens of them. So no more than so many pieces of the ground are made in one frame for all of them together, and until it is its turn a place
 * counts as bare. What is left over of that goes to the worms by turns, for what lies so many cm round each: where one crawls it learns in time what is in its way, and where one is down nobody has to wait when it wants to come up.
 */
const PIECES = 2, ROUND_WORM = 7;
/** Every so many cm it is looked whether a worm gets through to what it wants to eat. */
const STEP = 1.5;
/** Insects this near to her, cm, are solid, and these throw a shadow. */
const NEAR = 6, SHADES = 10;
/** One that is let go of as dead or gone isn't shown any more, and the host has this long to say so too, ms. */
const HEARS = 10_000;
/** So many names of theirs are kept, so that they aren't put together anew in every frame. */
const NAMES = 1000;
const NO_LED: ReadonlyMap<string, Shown> = new Map();
/** How thick they are against how long, and where their middle is over their feet. */
const FLY = { wide: 0.17, high: 0.17, up: 0.24 }, APHID = { wide: 0.23, high: 0.19, up: 0.35 };

export class Insects {
  readonly group: THREE.Group;
  /** Aphids and worms, and flies. */
  private sims: readonly [CreatureSim, CreatureSim];
  /** Makes the two for this many of each. */
  private readonly living: (wild: Wild) => readonly [CreatureSim, CreatureSim];
  /** The settings they were made for. */
  private made: HowMany | null = null;
  private readonly view: FaunaView;
  private readonly all: CreatureState[] = [];
  private passers: readonly Disturbance[] = [];
  private folk: readonly Passer[] = [];
  /** Those that a spider's web holds. */
  private webbed: InsectsFrame['held'] = undefined;
  /** Those another phone thinks for, and of these whoever isn't about here by itself. */
  private led: ReadonlyMap<string, Shown> = NO_LED;
  private readonly strangers = new Map<string, CreatureState>();
  /** Where flies sat last, and how high that is: they mostly sit still. */
  private readonly tops = new Map<string, number>();
  private readonly hit = newHit();
  /** Pieces of the ground that may still be made in this frame (`PIECES`), and whose turn it was last to have the ground over it made. */
  private pieces = PIECES;
  private turn = 0;
  /** Where one of them wanted to eat and nobody could say yet what lies there. When it asks again it is there. */
  private wanted: { readonly at: WorldPoint; readonly height: number } | null = null;
  /** Where she is. */
  private her: WorldPoint = { wx: Infinity, wz: Infinity } as WorldPoint;
  private bumping = false;
  /** The worms, which the game draws itself. */
  readonly worms: WormView;
  /** Those that were about in the last frame, by id. */
  private readonly awake = new Set<string>();
  /** Those that have just been let go of as dead or gone, by id, and until when the host has to say so, ms. */
  private readonly gone = new Map<string, number>();
  private readonly names = new Map<string, string>();
  /** `InsectsOptions.who.changes` as it was when the engine was told last. */
  private heard = 0;
  /** How flies and aphids sit on what is under them. */
  private readonly seats: Seats;
  /** What they eat, where they find it, and how hungry each of them is. */
  private readonly larder: Larder;
  private readonly meals: Meals;
  /** What there is of flies and aphids: the same, sitting properly. And all that is drawn: those, and the dead ones in somebody's jaws. */
  private readonly shown: CreatureState[] = [];
  private readonly drawn: CreatureState[] = [];
  /** There is nothing there that a worm so thick, cm, can't crawl over. */
  readonly roomAt: (at: WorldPoint, radius: number, canWait?: boolean) => boolean;
  /** What throws a shadow just now. */
  private readonly shading = new Set<THREE.Mesh>();

  constructor(private readonly options: InsectsOptions) {
    const { seed, rung, loadModel, groundAt, normalAt, habitatAt, weather, nest, dotsAt, who, settings, wildlife, budget, only, now } = options;
    // A cell's plants are asked for at every thought, and they stand still.
    const plants = new Map<string, readonly PlantSource[]>();
    const bare = (at: WorldPoint): number => (onNest(nest(), at) ? NaN : groundAt(at));
    const ground: CreatureWorld = {
      policy: { predation: 'off' }, groundAt: bare, normalAt, habitatAt,
      inBounds: (at, margin) => !onNest(nest(), at, margin),
      inwardTarget: (at, distance) => awayFromNest(nest(), at, distance),
      plantsOf: (cx, cz) => {
        const key = `${cx},${cz}`, known = plants.get(key) ?? options.plantsOf(cx, cz);
        if (known !== null) plants.set(key, known);
        if (plants.size > 40) plants.delete(plants.keys().next().value as string);
        return known;
      },
      resourcesOf: (cx, cz) => this.meals.resourcesOf(cx, cz), water: null, weather, disturbances: () => this.passers,
    };
    const under = new Underway(options.lying, groundAt, this.isReady);
    this.roomAt = under.roomAt;
    this.larder = new Larder({
      plantsOf: ground.plantsOf, rootsAt: options.rootsAt ?? groundAt, normalAt, dead: options.dead, leaves: (at, within) => (this.isLookedAt(at) ? options.leaves?.(at, within) ?? [] : []),
      surfaceAt: (at, height) => {
        if (!this.isLookedAt(at)) return 'far';
        if (this.isReady(at, height)) return options.still;
        this.wanted = { at, height };
        return null;
      },
    });
    this.meals = new Meals({
      larder: this.larder, passers: () => this.passers, folk: () => this.folk, groundAt, isKept: (at) => onNest(nest(), at), topAt: (at) => this.topAt(at, groundAt(at)), isDamp: () => weather().night || weather().rainMmHr >= RAINING_MM_HR,
      isClear: (c, to) => isClear(under, c, to), taken: () => this.led.values(),
    });
    /** Whoever asks about the ground may be about to ask what there is to eat. */
    const asks = (at: WorldPoint): WorldPoint => {
      this.meals.under(at);
      return at;
    };
    const generationOf = who === undefined ? undefined : (id: string): number => who.generationOf(this.nameOf(id));
    // The engine's own word for a species is the game's for it too, and these are the three it is asked about.
    const counts = {
      expectedIn: wildlife === undefined ? undefined : ({ id }: CreatureSpecies, cell: ObjectCellId): number => wildlife.expected(kindFor(id as WildCreatureId), cell),
      room: budget === undefined ? undefined : (id: CreatureId, far: readonly number[]): number => budget.room(kindFor(id as WildCreatureId), far),
      begins: who?.told === undefined ? undefined : (c: Readonly<CreatureState>, sleptS: number) => {
        const told = who.told?.(this.nameOf(c.id)) ?? null;
        return told === null ? null : beginningOf(sleptS < NAPS ? told : this.meals.wakes(c, told), c, sleptS);
      },
    };
    const flies = ({ id }: CreatureSpecies): boolean => id === 'housefly', more = { seed, rung, generationOf, populate: only === undefined, now, ...counts };
    this.living = (wild) => {
      const all = only ?? WILD_IDS.map((id) => wild[id]);
      return [
        new CreatureSim({ world: { ...ground, groundAt: (at) => bare(asks(at)), roomAt: under.roomAt }, species: all.filter((s) => !flies(s)), ...more }),
        new CreatureSim({ world: { ...ground, groundAt: (at) => this.meals.heightAt(asks(at)) ?? this.topAt(at, bare(at)) }, species: all.filter(flies), ...more }),
      ];
    };
    this.made = settings?.() ?? null;
    this.sims = this.living(this.made === null ? WILD : wildOf(this.made));
    this.view = new FaunaView({
      species: only?.filter(({ id }) => id !== 'earthworm') ?? [WILD.aphid, WILD.housefly], rung, groundAt,
      loadModel: async (path, standIn) => {
        const model = await loadModel(path, standIn);
        await addDetail(model, INSECT_DETAIL);
        return litLikeGround(model);
      },
      detail: { rule: INSECT_DETAIL, dotsAt }, farther: SMALL_LEGS, shared: true,
    });
    this.view.setUncapped(true);
    this.group = this.view.group;
    this.group.name = 'wild insects';
    this.worms = new WormView(groundAt, dotsAt, under.liftAt, options.sees);
    this.group.add(this.worms.group);
    this.seats = new Seats((at) => this.topAt(at, groundAt(at)), (at, height, out) => {
      if (!this.isLookedAt(at)) return false;
      options.still.nearest(at, height, out);
      return true;
    }, (c) => this.meals.placeOf(c));
  }

  /** The models are here. */
  ready(): Promise<void> {
    return this.view.ready();
  }

  /** All that are about, near and far. Read it now, don't keep it. */
  get about(): readonly CreatureState[] {
    return this.all;
  }

  /** What one of them is at, as far as food goes: how hungry it is, what it eats and of whom. */
  mealOf(c: Readonly<CreatureState>): Meal {
    return this.meals.tells(c);
  }

  /** How one of them is just now, for whoever comes near it with something, by its name in the world (`tame/`). */
  moodOf(name: string): Mood | null {
    const c = this.named(name), mood = c === null ? null : this.meals.moodOf(c);
    // Whoever hangs in a spider's web takes nothing from anybody.
    return c === null || mood === null ? null : { ...mood, calm: mood.calm && !this.isHung(c.id), at: c.species === 'earthworm' ? this.headOf(c) : spotOn(this.shown.find(({ id }) => id === c.id) ?? c) };
  }

  /** Where a worm's mouth is: right at its front end. */
  private headOf({ id, at, height }: CreatureState): Vec3 {
    const worm = this.worms.jointsOf(id);
    return worm === null ? v3(at.wx, height, at.wz) : v3(worm.x[0], worm.y[0], worm.z[0]);
  }

  offers(name: string, seconds: number): boolean {
    const c = this.named(name), takes = c !== null && !this.isHung(c.id) && this.meals.offers(c, seconds);
    if (takes) this.options.claims?.(name);
    return takes;
  }

  private isHung(id: string): boolean {
    return this.webbed?.has(id) === true || this.led.get(id)?.inWeb === true;
  }

  /** These wait to be claimed, by their names in the world, and stay as they sit (`Meals.kept`). */
  keeps(names: readonly string[]): void {
    if (names.length > 0 || this.meals.kept.size > 0) this.meals.kept = new Set(names.flatMap((name) => insectIdOf(name) ?? []));
  }

  /** She gives this one something just now. And: it knows her, and shies at her no more as long as she goes gently. */
  isServed(name: string): boolean {
    const c = this.named(name);
    return c !== null && this.meals.isAtTable(c);
  }

  knowsHer(name: string): boolean {
    const c = this.named(name);
    return c !== null && this.meals.knowsHer(c);
  }

  /** The flies and aphids that are awake, as they are drawn, for the phones of others. Not those that are somebody's own. */
  *seen(): Generator<Shown> {
    const sits = new Map(this.shown.map((c) => [c.id, c] as const));
    for (const { id, species, tier, lengthMm, behaviour, behaviourS } of this.all) {
      if ((species !== 'aphid' && species !== 'housefly') || tier === 'far' || sortOf(id) === 'own') continue;
      const hung = this.webbed?.get(id), at = hung ?? sits.get(id);
      if (at !== undefined) yield { id, species, lengthMm, at: at.at, height: at.height, heading: at.heading, up: at.up, behaviour, behaviourS, inWeb: hung !== undefined };
    }
  }

  had(name: string, fills: number): void {
    const c = this.named(name);
    if (c !== null) this.meals.had(c, fills);
  }

  /** One that is hers goes by its own name here as well. */
  private named(name: string): CreatureState | null {
    const id = sortOf(name) === 'own' ? name : insectIdOf(name);
    return id === null ? null : this.find(id);
  }

  /** What whoever moves those that are hers has to know of them: when one is here for the first time, so hungry (`begins`); what it has eaten, whether it is just given something, and where it finds something. */
  get table(): Pick<Meals, 'begins' | 'ateOf' | 'isAtTable' | 'seeks' | 'finds' | 'tells'> {
    return this.meals;
  }

  /** How high whatever lies on top there is, for somebody small who wants to sit on it. */
  sitsOn(at: WorldPoint): number {
    return this.topAt(at, this.options.groundAt(at));
  }

  /** One comes to live here, where nobody does by itself (`InsectsOptions.only`). */
  puts(who: NewCreatureOptions): CreatureState {
    return this.sims[who.species === 'housefly' ? 1 : 0].spawn(who);
  }

  /** What thinking and moving took in the last frame, ms, without what it takes to draw them. Nothing without a clock. */
  get cost(): { readonly think: number; readonly move: number } {
    const [a, b] = this.sims.map((sim) => sim.cost());
    return { think: a.thinkMs + b.thinkMs, move: a.moveMs + b.moveMs };
  }

  /** Once a frame while there is anything of them to be seen. The first of `passers` is her. */
  update({ passers, centre, stirs, carried, own, held, led = NO_LED, eye, eyeHeight, dt }: InsectsFrame): void {
    const her = passers[0], round = centre ?? her.at;
    this.pieces = PIECES;
    this.her = round;
    this.group.visible = true;
    this.folk = passers;
    this.webbed = held;
    this.led = led;
    this.passers = [...passers.map(disturbanceOf), ...(stirs ?? [])];
    this.count();
    this.larder.nears(round);
    const { awake, options: { who } } = this, changes = who?.changes ?? 0, isNews = changes !== this.heard;
    this.heard = changes;
    this.all.length = 0;
    for (const sim of this.sims) {
      if (isNews) sim.renew();
      sim.update(round, dt);
      // Whatever a fight leads is there until the fight lets go of it: it may just be dying.
      for (const c of sim.creatures()) if (this.worms.led.has(c.id) || (this.isIn(c.id) && (awake.has(c.id) || who?.wakes?.(this.nameOf(c.id)) !== false))) this.all.push(c);
    }
    awake.clear();
    for (const { id } of this.all) awake.add(id);
    this.follow();
    this.all.push(...(own ?? []));
    for (const c of held === undefined || held.size === 0 ? [] : this.all) {
      const to = held?.get(c.id);
      if (to === undefined) continue;
      c.at = to.at;
      c.height = to.height;
      c.heading = to.heading;
      c.target = c.hostId = null;
      c.alarm = 0;
      // It sits there, for whoever sees it. Let go of, it thinks again at once.
      c.behaviour = 'idle';
      c.behaviourS = c.behaviourUntilS = 0;
    }
    // Whoever hangs in a web neither looks for food nor eats: it would be set down at its flower.
    this.meals.update((held === undefined || held.size === 0) && led.size === 0 ? this.all : this.all.filter(({ id }) => held?.has(id) !== true && !led.has(id)), dt);
    this.makeWay();
    this.shown.length = 0;
    // Whoever else a test puts here walks about, and doesn't sit on anything.
    for (const c of this.all) {
      const there = led.get(c.id);
      // As it sits there: this phone's own ground isn't asked again.
      if (there !== undefined && !there.inWeb) this.shown.push({ ...c, up: there.up, pitch: 0 });
      if (there !== undefined || c.species === 'earthworm' || held?.has(c.id) === true) continue;
      this.shown.push(c.species === 'aphid' || c.species === 'housefly' ? this.seats.sit(c, dt) : c);
    }
    this.seats.forget(this.all);
    this.drawn.length = 0;
    this.drawn.push(...this.shown);
    for (const c of carried ?? []) this.drawn.push({ ...newCreature({ ...c, cellKey: '', phase: 0 }), tier: 'full' });
    // A fly's wings go all the time.
    for (const c of held === undefined || held.size === 0 ? [] : this.all) {
      const to = held?.get(c.id);
      if (to !== undefined) this.drawn.push({ ...c, up: to.up, pitch: 0, behaviour: c.species === 'housefly' ? 'fly' : 'idle', tier: 'full' });
    }
    for (const c of led.size === 0 ? [] : this.all) {
      const there = led.get(c.id);
      if (there?.inWeb === true) this.drawn.push({ ...c, up: there.up, pitch: 0, behaviour: c.species === 'housefly' ? 'fly' : 'idle', tier: 'full' });
    }
    this.view.update(this.drawn, eye, dt, eyeHeight);
    this.pictures += 1;
    this.worms.update(this.all, eye, eyeHeight, dt);
    this.shadeNear(centre === undefined ? her : { ...her, at: centre, height: eyeHeight });
    this.harden(her);
  }

  /** Those another phone thinks for are where that one has them, whatever they would do here. One nobody has awake here is there all the same. */
  private follow(): void {
    const { led, strangers, all } = this;
    if (led.size === 0 && strangers.size === 0) return;
    const about = new Map(all.map((c) => [c.id, c] as const));
    for (const [id, { species, lengthMm, at, height, heading, behaviour, behaviourS }] of led) {
      let c = about.get(id);
      if (c !== undefined) strangers.delete(id);
      else {
        c = strangers.get(id);
        if (c === undefined) strangers.set(id, c = newCreature({ id, species, cellKey: '', at, height, heading, lengthMm, phase: (id.length * 0.618 + id.charCodeAt(id.length - 1) * 0.37) % 1 }));
        all.push(c);
      }
      c.at = at;
      c.height = height;
      c.heading = heading;
      c.pitch = 0;
      c.target = c.hostId = null;
      c.alarm = 0;
      c.behaviour = behaviour;
      c.behaviourS = behaviourS;
      // Let go of, it soon thinks of something by itself.
      c.behaviourUntilS = behaviourS + 1;
      if (c.tier === 'far') c.tier = 'near';
    }
    for (const id of strangers.keys()) if (!led.has(id)) strangers.delete(id);
  }

  /** As many as the world has by now. One that is in a fight would be gone by it, so then that waits. */
  private count(): void {
    const now = this.options.settings?.() ?? null, { made } = this;
    if (now === null || now === made || this.worms.led.size > 0) return;
    this.made = now;
    if (made === null || WILD_IDS.some((id) => manyOf(id, made) !== manyOf(id, now))) this.sims = this.living(wildOf(now));
  }

  private nameOf(id: string): string {
    const { names } = this;
    let name = names.get(id);
    if (name === undefined) {
      if (names.size >= NAMES) names.clear();
      names.set(id, name = nameOf(id) ?? '');
    }
    return name;
  }

  /** Those that are alive and under the ground just now, so that nobody sees them: which part of each is nearest to there. For what can be felt of them and not for showing them (`senses/`). */
  *buried({ x, y, z }: Vec3): Generator<Buried> {
    for (const { id, species, at, height, lengthMm } of this.all) {
      const worm = species === 'earthworm' ? this.worms.jointsOf(id) : null;
      if (species !== 'earthworm' || sortOf(id) === 'own' || (worm !== null && worm.shown >= 0.5) || this.worms.led.get(id)?.limp === true) continue;
      let nearest = v3(at.wx, height, at.wz), least = Math.hypot(at.wx - x, height - y, at.wz - z), round = (WORM.thick * unitsOfMm(lengthMm)) / WORM.long;
      for (let i = 1; worm !== null && i < worm.x.length - 1; i += 3) {
        const far = Math.hypot(worm.x[i] - x, worm.y[i] - y, worm.z[i] - z);
        if (far >= least) continue;
        least = far;
        nearest = v3(worm.x[i], worm.y[i], worm.z[i]);
        round = worm.r[i];
      }
      yield { name: this.nameOf(id), at: nearest, round, own: v3(at.wx, height, at.wz) };
    }
  }

  // ---- In a fight (`fight/Fight.ts`) -------------------------------------------------

  /** One that is about, or null. */
  find(id: string): CreatureState | null {
    return this.all.find((c) => c.id === id) ?? null;
  }

  /** From now on a fight says where this worm is and what it does, or, with null, it lives on from where it was left. */
  lead(id: string, led: Led | null): void {
    if (led === null) {
      this.worms.led.delete(id);
      return;
    }
    this.worms.led.set(id, led);
    const c = this.find(id);
    if (c === null) return;
    c.at = led.at;
    c.height = led.height;
    c.heading = led.heading;
    c.target = null;
    c.alarm = 0;
  }

  /** It is dead, or has got away: it goes down where it lies, and from here on the host says when there is one again. */
  away(id: string): void {
    this.worms.led.delete(id);
    this.gone.set(id, performance.now() + HEARS);
  }

  /** Is it there for anybody to meet? That is the host's to say, and of one that has just been let go of it may not have heard yet. */
  private isIn(id: string): boolean {
    const { gone, options: { who } } = this, said = who?.isIn(this.nameOf(id)) === false, until = gone.get(id);
    if (until !== undefined && !said && performance.now() < until) return false;
    if (until !== undefined) gone.delete(id);
    return !said;
  }

  /** Nobody sees them just now, and for them no time goes by. */
  rest(): void {
    this.group.visible = false;
    this.awake.clear();
    if (this.bumping) this.options.bump(null);
    this.bumping = false;
  }

  /** One of each right before the eye, for the chip to build what they are drawn with. The next `update` takes them away again. */
  tryOn(eye: WorldPoint, eyeHeight: number): void {
    this.group.visible = true;
    this.worms.tryOn(eye, eyeHeight);
    this.view.update(WILD_IDS.filter((id) => id !== 'earthworm').map((species) => ({ ...newCreature({ id: `try:${species}`, species, cellKey: '', at: eye, height: eyeHeight, heading: 0, phase: 0 }), tier: 'full' })), eye, 0, eyeHeight);
  }

  /** What lies round the worms is made, as far as there is time left for it in this frame, and before that where one of them wants to eat. */
  private makeWay(): void {
    const { all, wanted, options: { isLaidOut, groundAt } } = this;
    if (isLaidOut === undefined) return;
    if (wanted !== null && (!this.isLookedAt(wanted.at) || this.isReady(wanted.at, wanted.height))) this.wanted = null;
    for (let i = 0; i < all.length && this.pieces > 0; i += 1) {
      const c = all[(this.turn += 1) % all.length], ground = c.species === 'earthworm' && c.tier !== 'far' ? groundAt(c.at) : NaN;
      if (Number.isFinite(ground) && !isLaidOut(c.at, ground, ROUND_WORM, true)) this.pieces -= 1;
    }
  }

  /** Is everything there that lies at this place? What is missing is made now, as far as there is time for it in this frame. */
  private readonly isReady = (at: WorldPoint, height: number): boolean => {
    const { isLaidOut } = this.options;
    if (isLaidOut === undefined) return true;
    for (; this.pieces > 0; this.pieces -= 1) if (isLaidOut(at, height, 0, true)) return true;
    return isLaidOut(at, height, 0);
  };

  /** Near enough to her for what lies there to be looked at (`LOOKED_AT`). */
  private isLookedAt({ wx, wz }: WorldPoint): boolean {
    return Math.hypot(wx - this.her.wx, wz - this.her.wz) <= LOOKED_AT;
  }

  /** The top of whatever lies there. */
  private topAt(at: WorldPoint, ground: number): number {
    if (!Number.isFinite(ground) || !this.isLookedAt(at)) return ground;
    const { tops, hit, options: { still } } = this, key = `${at.wx.toFixed(2)},${at.wz.toFixed(2)}`, known = tops.get(key);
    if (known !== undefined) return known;
    if (!this.isReady(at, ground + OVER / 2)) return ground;
    let height = ground + OVER;
    for (let i = 0; i < 24 && height > ground; i += 1) {
      const { distance } = still.nearest(at, height, hit);
      if (distance < SITS) break;
      height -= distance * 0.95;
    }
    const top = Math.max(ground, height);
    if (tops.size > 200) tops.clear();
    tops.set(key, top);
    return top;
  }

  /** Those near her throw a shadow, so that they are seen to stand on the ground. */
  private shadeNear({ at, height, length }: Passer): void {
    const { shading } = this;
    for (const mesh of shading) mesh.castShadow = false;
    shading.clear();
    for (const c of this.drawn) {
      if (c.tier === 'far' || Math.hypot(c.at.wx - at.wx, c.height - height, c.at.wz - at.wz) > SHADES + length) continue;
      for (const { mesh } of this.view.skinsOf(c.id)) {
        castShade(mesh);
        shading.add(mesh);
      }
    }
  }

  /** What this one is seen as, or null: it isn't there, or no more than a dot. */
  bodyOf(id: string): THREE.Object3D | null {
    return this.worms.meshOf(id) ?? this.view.rootOf(id);
  }

  // ---- What she bumps into -----------------------------------------------------------

  // ---- Flies that are somebody's, as something to hold on to (`fly/`) --------------------

  private readonly parts = new Map<string, { readonly parts: FlyParts; drawn: number }>();
  /** How many times they have been drawn. */
  private pictures = 0;
  /** An ant can stand on those. */
  readonly flies = new FlyQuarry(() => this.ownFlies(), (name) => this.jointsOf(name));

  private *ownFlies(): Generator<string> {
    for (const { id, species } of this.shown) if (species === 'housefly' && isOwnName(id)) yield id;
  }

  /** The parts of somebody's fly as it is drawn just now, or null: it isn't here, or lies there. Looked up once for each picture, and only when somebody asks. */
  jointsOf(name: string): Jointed | null {
    const c = this.shown.find(({ id }) => id === name);
    if (c === undefined || c.species !== 'housefly' || !isOwnName(name)) {
      this.parts.delete(name);
      return null;
    }
    let own = this.parts.get(name);
    if (own === undefined) this.parts.set(name, own = { parts: new FlyParts(name), drawn: -1 });
    if (own.drawn === this.pictures) return own.parts;
    own.drawn = this.pictures;
    const { parts } = own, size = unitsOfMm(c.lengthMm) / FLY_BODY.long, root = this.view.rootOf(name);
    parts.isUp = !SITTING.has(c.behaviour);
    if (root === null || !readFly(parts, root, size)) parts.stands(v3(c.at.wx, c.height, c.at.wz), c.up, c.heading, size);
    return parts;
  }

  /** What of them is near her can be stood on and walked round. Once a frame, and before she comes back to where she stood. */
  harden({ at, height, length }: Pick<Passer, 'at' | 'height' | 'length'>): void {
    const near = NEAR + length;
    let list: SolidList | null = new SolidList();
    if (this.worms.harden(at, height, near, list) + (this.options.others?.(at, height, near, list) ?? 0) === 0) list = null;
    for (const c of this.shown) {
      if (c.tier === 'far') continue;
      const long = unitsOfMm(c.lengthMm);
      if (Math.hypot(c.at.wx - at.wx, c.height - height, c.at.wz - at.wz) > near) continue;
      // One that is somebody's is as solid as it looks, and in the air as well: whoever is on it stays on it.
      const own = c.species === 'housefly' && isOwnName(c.id) ? this.jointsOf(c.id) : null;
      if (own !== null) {
        list ??= new SolidList();
        hardenBody(own, at.wx, height, at.wz, near, list);
        continue;
      }
      if (c.species === 'housefly' && !SITTING.has(c.behaviour)) continue;
      const { wide, high, up } = c.species === 'housefly' ? FLY : APHID, u = c.up, s = Math.sin(c.heading), k = Math.cos(c.heading);
      list ??= new SolidList();
      const flat = -(s * u.x + k * u.z) / Math.max(0.2, u.y), l = Math.hypot(s, flat, k), fx = s / l, fy = flat / l, fz = k / l;
      list.add({
        shape: 'ellipsoid', kind: 'plant', x: c.at.wx + u.x * up * long, y: c.height + u.y * up * long, z: c.at.wz + u.z * up * long,
        rx: wide * long, ry: high * long, rz: long * 0.46, up: u, side: { x: u.y * fz - u.z * fy, y: u.z * fx - u.x * fz, z: u.x * fy - u.y * fx },
      });
    }
    if (list !== null || this.bumping) this.options.bump(list);
    this.bumping = list !== null;
  }

  dispose(): void {
    this.rest();
    this.group.removeFromParent();
    // Each insect's bones are a small picture on the chip, which only its own skeleton knows of.
    this.group.traverse((o) => (o as THREE.SkinnedMesh).skeleton?.dispose());
    this.worms.dispose();
    this.view.dispose();
  }
}

/** Where somebody's mouth or feelers are to be at a fly, which is right before its head, and on the back of an aphid: so far ahead of its middle, and over its feet, in its own lengths. */
const SPOTS = { fly: { ahead: 0.44, up: 0.12 }, aphid: { ahead: -0.2, up: 0.52 } }, way = { x: 0, y: 0, z: 0 };
function spotOn({ species, at, height, heading, up, lengthMm }: Readonly<CreatureState>): Vec3 {
  const spot = species === 'housefly' ? SPOTS.fly : SPOTS.aphid, long = unitsOfMm(lengthMm), on = spot.ahead * long, over = spot.up * long;
  aheadOn(up, heading, way);
  return v3(at.wx + way.x * on + up.x * over, height + way.y * on + up.y * over, at.wz + way.z * on + up.z * over);
}

/** Can a worm of that size crawl straight from where it is to there? What hasn't been laid out yet it takes for being in the way. */
function isClear({ roomAt }: Underway, { at: { wx, wz }, lengthMm }: Readonly<CreatureState>, to: WorldPoint): boolean {
  const n = Math.ceil(Math.hypot(to.wx - wx, to.wz - wz) / STEP), round = (WORM.thick * unitsOfMm(lengthMm)) / WORM.long;
  for (let i = 1; i < n; i += 1) if (!roomAt(world(wx + ((to.wx - wx) * i) / n, wz + ((to.wz - wz) * i) / n), round, true)) return false;
  return true;
}
