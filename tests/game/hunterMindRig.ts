/**
 * For the tests of the minds of the animals that fight back. GROUNDS: the real island with its bumps, stones, leaves and plants, and hand-made ones, and every question that is put to them is counted. And a STAGE: one of them with whoever is put
 * there, a frame at a time.
 */
import { WORLD_SEED } from '../../src/engine/world/objects/seed';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { plantShapes } from '../../src/game/ground/plantShapes';
import { PlantSolids } from '../../src/game/ground/plantSolids';
import { GroundShape } from '../../src/game/ground/shape';
import { SolidIndex } from '../../src/game/ground/SolidIndex';
import { CombinedSurface, type Solid, type SurfaceWorld } from '../../src/game/ground/surface';
import { ThingStore } from '../../src/game/ground/thingStore';
import { ThingMaker } from '../../src/game/ground/things';
import { HUNTER_KEYS } from '../../src/game/hunters/acts';
import type { Act, HunterKey } from '../../src/game/hunters/contract';
import type { Around, Bar, Blow, HunterSeat, SeatNow, Somebody } from '../../src/game/hunters/mind/contract';
import { mindOf } from '../../src/game/hunters/mind/make';
import type { Mind } from '../../src/game/hunters/mind/Mind';
import { MINDS } from '../../src/game/hunters/mind/numbers';
import { set, v3 } from '../../src/game/vec';
import { cleared, moundAt } from '../../src/game/nest/site';
import { statsOf } from '../../src/game/wild/numbers';
import { habitsFor, isAbout } from '../../src/game/wildlife/habits';
import { testIsland } from './groundIsland';

export interface Counted extends SurfaceWorld {
  /** Questions of the dear sort (`nearest`), and of the cheap ones. */
  asked: number;
  cheap: number;
}

export function counted(inner: SurfaceWorld): Counted {
  const c: Counted = {
    asked: 0, cheap: 0,
    groundAt: (at, from) => { c.cheap += 1; return inner.groundAt(at, from); },
    waterAt: (at) => inner.waterAt(at),
    nearest: (at, height, out) => { c.asked += 1; return inner.nearest(at, height, out); },
  };
  return c;
}

let real: SurfaceWorld | null = null;
/** The island as the game has it: the survey, its bumps, what lies on it and what grows there. The sea stands still. */
export function realGround(): SurfaceWorld {
  if (real !== null) return real;
  const island = testIsland(), shape = new GroundShape(island.habitatAt), heightAt = (wx: number, wz: number): number => island.baseHeight(world(wx, wz)) + shape.rise(wx, wz) + moundAt(wx, wz);
  const plants = new PlantSolids({ seed: WORLD_SEED, habitatAt: island.habitatAt, baseHeight: island.baseHeight, groundAt: heightAt, cleared, shapes: plantShapes() });
  const store = new ThingStore(new ThingMaker(shape, heightAt, (wx, wz) => plants.under(wx, wz)), (_size, wx, wz) => cleared(wx, wz));
  return (real = new CombinedSurface({ heightAt: (at) => heightAt(at.wx, at.wz) }, new SolidIndex(store, plants), (at) => (island.baseHeight(at) < 0 ? 0 : null)));
}

/** True island coordinates, so nothing passes only because it is near zero. */
export const OX = 2_345_678, OZ = 1_234_567;
export const at = (x: number, z: number): WorldPoint => world(OX + x, OZ + z);
/** Ground of any shape with anything on it, told from the middle. */
export const handMade = (solids: readonly Solid[] = [], ground: (x: number, z: number) => number = () => 0, water: (x: number, z: number) => number | null = () => null): SurfaceWorld =>
  new CombinedSurface({ heightAt: (p) => ground(p.wx - OX, p.wz - OZ) }, { solidsNear: () => solids }, (p) => water(p.wx - OX, p.wz - OZ));

/** Hungry, but no more than that: neither speaks for beginning with somebody nor against it. */
export const HUNGRY = 0.5;
export const seatOf = (species: HunterKey, place: WorldPoint, n = 0, size = 1): HunterSeat => {
  const { health = 1, stamina = 1, bite = 1 } = statsOf({ species, level: 1, size, wild: {} });
  return { name: `i:${species}:${n}.0.0`, species, size, at: place, stats: { health, stamina, bite }, now: { at: place, hunger: HUNGRY } };
};

export type Told = { -readonly [K in keyof Somebody]: Somebody[K] };
/** Somebody who stands there, a grown Worker unless something else is said. */
export const somebody = (name: string, place: WorldPoint, more: Partial<Somebody> = {}): Told =>
  ({ name, what: 'ant', at: place, height: 0, going: v3(), faces: v3(0, 0, 1), length: 0.45, counts: 1, flies: false, hangsOn: null, standsOn: null, ...more });

export const around = (ground: SurfaceWorld, all: readonly Somebody[] = [], light = 1): Around => ({ all, light, ground, temper: 100 });

export const SPIDER: HunterKey = 'jumping-spider', BEETLE: HunterKey = 'stag-beetle', WOLF = 'wolf-spider', CANE = 'cane-spider', MIMIC = 'ant-mimic';
export const BOTH = [SPIDER, BEETLE] as const;
/** All that go about on the ground out there, and those of them that hunt. Whoever lives in a web has tests of her own (`webMind.test.ts`, `webArena.test.ts`). */
export type OnFoot = Exclude<HunterKey, 'black-widow' | 'orb-weaver' | 'cellar-spider' | 'grass-spider'>;
export const ALL = HUNTER_KEYS.filter((species): species is OnFoot => habitsFor(species)?.hunts !== 'web'), HUNTING = ALL.filter((species) => species !== BEETLE);
/** So light it is when one of these is about. */
export const lightFor = (species: HunterKey): number => (isAbout(habitsFor(species)?.kind.about ?? 'any', 1) ? 1 : 0);

/** The same one, but it fights back whoever bites it: that is decided. In the game some of them get away at once (`defends` in `data/habits.json`). */
export function decided(mind: Mind): Mind {
  const { habits } = MINDS[mind.moved.species];
  return Object.assign(mind, { habits: { ...habits, defends: { ...habits.defends, fights: 1, runs: 0 } } });
}

export interface StageOptions {
  readonly ground?: SurfaceWorld;
  readonly fps?: number;
  readonly size?: number;
  /** Another one of the same species: it does other things by chance. */
  readonly n?: number;
  readonly home?: WorldPoint;
  /** 0 full .. 1 starving. */
  readonly hunger?: number;
  /** Its own place is so far to the west of where it begins, cm. */
  readonly away?: number;
  /** What else is known of it as it wakes up. */
  readonly now?: Partial<SeatNow>;
  /** Another mind than the one its species has. */
  readonly mind?: (seat: HunterSeat) => Mind;
}

/** One of them at `at(0, 0)`, and whoever is in `all`. Nobody moves but by `goes`, and nothing hurts anybody. */
export class Stage {
  readonly mind: Mind;
  readonly all: Told[] = [];
  readonly bars: Bar[] = [];
  readonly ground: SurfaceWorld;
  readonly dt: number;
  health = 1;
  /** Its own time of day, if nothing else is said. */
  light: number;
  /** Whether one of them begins with somebody goes by lot. Here it always does, if nothing else is said. */
  temper = 100;
  /** Where there is something for it that is no animal. */
  finds: Around['finds'] = undefined;
  /** s since the beginning. */
  t = 0;
  /** What it has done to whom, and when, and every act it has begun with, and when. */
  readonly blows: (Blow & { readonly t: number })[] = [];
  readonly acts: { readonly act: Act; readonly t: number }[] = [];

  constructor(readonly species: HunterKey, { ground = handMade(), fps = 60, size = 1, n = 0, home = at(0, 0), hunger = HUNGRY, away = 0, now = {}, mind = mindOf }: StageOptions = {}) {
    this.ground = ground;
    this.light = lightFor(species);
    this.dt = 1 / fps;
    this.mind = mind({ ...seatOf(species, world(home.wx - away, home.wz), n, size), now: { at: home, hunger, ...now } });
    this.mind.minds(true);
  }

  /** Somebody stands there, so far to the east and south of its home. */
  puts(name: string, x: number, z: number, more: Partial<Somebody> = {}): Told {
    const who = somebody(name, at(x, z), { height: this.ground.groundAt(at(x, z)), ...more });
    this.all.push(who);
    return who;
  }

  /** She is gone. */
  takes(name: string): void {
    this.all.splice(this.all.findIndex((a) => a.name === name), 1);
  }

  /** She gets on so fast in this frame, cm/s. Call it before every `step`. */
  goes(who: Told, x: number, z: number): void {
    who.at = world(who.at.wx + x * this.dt, who.at.wz + z * this.dt);
    who.height = this.ground.groundAt(who.at);
    set(who.going, x, 0, z);
  }

  step(): void {
    const { mind, all, bars, ground, light, temper, finds, health, dt } = this, was = mind.moved.act, since = mind.moved.since;
    this.t += dt;
    mind.step(dt, health, { all, light, temper, finds, ground, bars });
    const { act } = mind.moved;
    if (act !== was || mind.moved.since < since || this.acts.length === 0) this.acts.push({ act, t: this.t });
    for (const blow of mind.blows) this.blows.push({ ...blow, t: this.t });
  }

  plays(seconds: number, each?: () => void): this {
    for (let i = Math.round(seconds / this.dt); i > 0; i -= 1) {
      each?.();
      this.step();
    }
    return this;
  }

  /** Until that is so. Returns the seconds it took, or throws: it never was. */
  until(what: () => boolean, most = 30, each?: () => void): number {
    const from = this.t;
    while (!what()) {
      if (this.t - from > most) throw new Error(`after ${most} s still at '${this.mind.moved.act}': ${what.toString()}`);
      each?.();
      this.step();
    }
    return this.t - from;
  }

  /** How far she is from its middle over the ground, cm. */
  far(who: Pick<Somebody, 'at'>): number {
    const { at: { wx, wz } } = this.mind.moved;
    return Math.hypot(who.at.wx - wx, who.at.wz - wz);
  }

  get act(): Act {
    return this.mind.moved.act;
  }

  /** It has begun with that so often. */
  many(act: Act): number {
    return this.acts.filter((a) => a.act === act).length;
  }
}
