/**
 * ONE OF THOSE THAT ARE HERS, as her phone has it: where it is, what it has been told, where it belongs just now and how hungry it is. How it gets about is for its kind to say: on foot (`OnFoot.ts`), on its wings (`OnWings.ts`), or not at
 * all (`Sitter.ts`). A worm crawls, and goes through the soil (`Crawler.ts`).
 *
 *   COMES ALONG   it has been told to follow, and is one of as many as the world lets (`companions` in the settings). Whoever is over that stays where it is
 *   STAYS         where it was told to
 *   IS FREE       it goes about where it was left, as any of its kind does at home. So does one that is back from lying somewhere without any health
 *
 * WHAT IT IS TOLD it is told like a guardian (`orders/Obeying.ts`), but for one thing: told to stay it stays, however far she goes.
 *
 * NOBODY IS NEAR, AND IT SLEEPS: it stays where it is, and only the host's clock goes on. How hungry it is when she comes back the host knows. One that wasn't to come along and has been by itself for long has found something meanwhile.
 *
 * Pure.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import type { Hunt } from '../fight/contract';
import type { Recruited } from '../life/recruited';
import type { ModeId, Task } from '../orders/contract';
import { Obeying } from '../orders/Obeying';
import type { OwnDoing, OwnReport } from '../tame/contract';
import { canFight } from '../tame/own';
import type { Place } from '../trail/path';
import { v3, type Vec3 } from '../vec';
import { SECOND_WIND } from '../life/stats';
import { ladenOf, UNLADEN, type Laden } from '../bag/laden';
import { COMPANIONS, type CompanionsFrame, type CompanionsOptions, type Fellow } from './contract';
import type { Leader } from './places';

const { awake: AWAKE, hunger: HUNGER, fights: FIGHTS } = COMPANIONS;
/** So much farther off one falls asleep than it wakes up, or one right on the border would do nothing else. */
const SLACK = 1.12;
/** How hungry it is both know, by the same clock. When what the host says is so much off, the host is right. */
const AGREES = 0.15;

/** What there is to know of where one begins. */
export interface Begins extends Place {
  readonly heading?: number;
}

/** One frame, and what follows from it for all of them. */
export interface Round extends CompanionsFrame {
  readonly leader: Leader;
  /** How she really gets on, cm/s: x = wx, y = up, z = wz. For how long she has been going now, and for how long she has stood still, s. */
  readonly goes: Vec3;
  readonly going: number;
  readonly still: number;
  /** What there is to bite, and how far that is from her, cm. */
  readonly hunt: Hunt | null;
  readonly prey: number;
  /** Where there is no place for this one: whoever goes with her stands there, or another of hers does or is about to. Asked by whoever looks for one. */
  readonly taken: (who: Companion) => readonly Fellow[];
  /** s since they were first walked here. */
  readonly seconds: number;
  /** Somewhere behind her where nobody looks and no other of hers is, or null: there is no such place just now. */
  readonly unseen: (who: Companion) => Place | null;
}

const apart = (a: WorldPoint, b: WorldPoint): number => Math.hypot(a.wx - b.wx, a.wz - b.wz);

export abstract class Companion {
  /** Where its feet are, and which way it faces, radians. */
  at: WorldPoint;
  height: number;
  heading: number;
  doing: OwnDoing = 'rests';
  breath: number;
  hunger: number;
  /** Where it belongs while it doesn't come along. */
  own: WorldPoint;
  readonly obeys: Obeying;
  /** She is near enough, and it is walked. */
  isAwake = false;
  /**
   * A player has gone about as it and let go of it, maybe far from her: it stays where that was, and comes on its own feet (Joshua, 2026-12-31: “remains where it physically was, rather than teleporting behind her”). Until it is with her again nothing sets it down
   * beside her, and nothing hurries it. Only when she is on a journey, or wakes up at home, it is as with all the others.
   */
  isLeft = false;
  /** Where the host had it when that was looked at last. */
  heardOf: Recruited['at'] = undefined;
  /** The host is to hear at once where that is. */
  isNews = false;
  /** It has no health left. The host may not have said so yet. */
  isDown = false;
  /** She has let it go, and it is on its way. */
  isGone = false;
  protected isHurt: boolean;
  /** It is so hungry that it sees to that first. */
  protected starves = false;
  /** Of its hunger, 0..1: what it has eaten by itself and the host hasn't heard of. */
  protected ate = 0;
  /** A load has taken all of its breath, and it hasn't got its second wind yet. */
  protected isTired = false;
  /** What its load does to it, and what that was worked out from. */
  private load: Laden = UNLADEN;
  private loadBy: readonly unknown[] = [];
  /** Whoever sits on it, with all she has on her, mg (`control/`). */
  rider = 0;
  /** One of as many as the world lets come along. */
  private comes = false;
  /** Since when nobody is near, ms of the world. Null: it was never left. */
  private slept: number | null;

  constructor(public r: Recruited, protected readonly o: CompanionsOptions, { at, height, heading = 0 }: Begins) {
    this.at = this.own = world(at.wx, at.wz);
    this.height = height;
    this.heading = heading;
    this.hunger = 1 - r.life.food;
    this.breath = r.life.stamina;
    this.isHurt = r.life.health < FIGHTS.quits;
    this.slept = r.at === undefined ? null : o.link.worldMs();
    this.obeys = new Obeying((no, strays) => o.link.hers.done(r.id, no, strays));
  }

  get name(): string {
    return this.r.id;
  }

  /** cm */
  abstract get length(): number;
  /** Where it stands or sits, or is about to. Null: it is up in the air, or in her jaws. And so much room it takes up there, cm. */
  abstract get claims(): WorldPoint | null;
  get room(): number {
    return this.length;
  }

  // ---- What the host says ----------------------------------------------------------------------------

  hears(r: Recruited): void {
    this.r = r;
    this.hasLeft(r.life.health);
    this.isDown = r.until !== undefined;
    const has = 1 - r.life.food;
    if (!this.isAwake || Math.abs(has - this.ate - this.hunger) < AGREES) return;
    this.hunger = has;
    this.isAs(has);
  }

  /** So hungry it is, whatever was thought here. */
  protected abstract isAs(hunger: number): void;

  /** So much of its health, 0..1. */
  protected hasLeft(share: number): void {
    this.isHurt = share < (this.isHurt ? FIGHTS.again : FIGHTS.quits);
  }

  /** It has something new to go by. `comes`: it may come along. */
  heeds({ hunt, prey, her, dt }: Round, comes: boolean): void {
    const { obeys, r: { told = null } } = this, isNew = obeys.hears(told), did = this.follows;
    this.comes = comes;
    if (isNew || did !== this.follows) this.belongs();
    obeys.fresh = false;
    // Told to stay it isn't left behind: it stays.
    obeys.step({ dt, far: told?.duty === 'stay' ? 0 : this.farFrom(her.at), hunt, prey: () => prey, hurt: this.isHurt, sets: this.o.sets });
  }

  /** From now on it belongs where it was told to be, or else where it is. */
  private belongs(): void {
    const { told } = this.obeys, { at } = this;
    this.own = told?.duty === 'stay' && told.at !== undefined ? world(told.at.x, told.at.z) : world(at.wx, at.wz);
  }

  get follows(): boolean {
    return this.comes && this.obeys.told?.duty === 'follow' && !this.isGone;
  }

  /** It was told to be in one place, or was to come along and there were too many already. */
  get stays(): boolean {
    const duty = this.obeys.told?.duty;
    return duty === 'stay' || (duty === 'follow' && !this.comes);
  }

  get mode(): ModeId {
    return this.obeys.mode;
  }

  protected get task(): Task | undefined {
    return this.obeys.task;
  }

  /** What it carries and what that does to it. Worked out anew only when something of it has changed. */
  protected get laden(): Laden {
    const { r, rider, o: { link }, loadBy: [bag, points, by, on] } = this, settings = link.settings.now;
    if (r.bag === undefined && rider === 0) return UNLADEN;
    if (r.bag !== bag || r.points !== points || settings !== by || rider !== on) {
      this.load = ladenOf(r, settings, rider);
      this.loadBy = [r.bag, r.points, settings, rider];
    }
    return this.load;
  }

  /** With a load and no breath left it has to take it easy, until it has some again. Without one nothing it does by itself tires it. */
  protected getsTired(): void {
    this.isTired = this.laden.felt > 0 && (this.breath <= 1e-3 || (this.isTired && this.breath < SECOND_WIND));
  }

  protected farFrom(at: WorldPoint): number {
    return apart(this.at, at);
  }

  // ---- What it does -----------------------------------------------------------------------------------

  /** It is here, on its feet and whole enough to begin with somebody, if any of its kind ever does. */
  get isFit(): boolean {
    return this.isAwake && !this.isDown && !this.isGone && !this.isHurt && canFight(this.r.species);
  }

  /** Does it go for what there is to bite (`Obeying.wants`)? `from`: how far that is from there, cm. */
  wants({ hunt, prey, her, isHere }: Round, from: (at: WorldPoint) => number): 'told' | 'hers' | null {
    if (hunt === null || !isHere || !this.isFit) return null;
    const goes = this.obeys.wants(hunt, { far: this.farFrom(her.at), prey: () => prey, place: () => from(this.own) });
    // It is there for her, and not for the fight.
    return goes === 'hers' && prey > FIGHTS.leash ? null : goes;
  }

  /** A player lets go of it, right here. */
  isLetGo(): void {
    this.isLeft = this.isNews = true;
  }

  /** A player moves it (`control/`). */
  get isSteered(): boolean {
    return false;
  }

  /** Is she near enough, or has she gone? */
  minds(her: WorldPoint, worldMs: number): void {
    // One the player goes about as is where the player is, however far off her ant may be.
    const near = this.isSteered || this.farFrom(her) < AWAKE * (this.isAwake ? SLACK : 1);
    if (near === this.isAwake) return;
    this.isAwake = near;
    if (!near) {
      this.slept = worldMs;
      this.sleeps();
      return;
    }
    if (this.slept !== null) {
      this.hunger = 1 - this.r.life.food;
      if (this.finds && !this.follows && worldMs - this.slept > HUNGER.alone * 1000 && this.hunger > HUNGER.found) {
        this.ate += this.hunger - HUNGER.found;
        this.hunger = HUNGER.found;
      }
    }
    this.wakes();
  }

  /** It finds something to eat by itself, left alone for long. */
  protected get finds(): boolean {
    return true;
  }

  /** So hungry that it goes and looks for something, whatever it has been told; and then until it has had enough of it. */
  protected seesToHunger(): void {
    this.starves = this.hunger >= (this.starves ? HUNGER.eaten : HUNGER.starves);
  }

  /** She is near again, and she is no longer. */
  protected abstract wakes(): void;
  protected abstract sleeps(): void;
  /** Once a frame, before anybody moves. */
  abstract step(round: Round): void;
  /** It was brought down: here it lies. */
  abstract falls(): void;
  /** It is somewhere else from now on. */
  abstract put(place: Begins): void;

  // ---- What it says -----------------------------------------------------------------------------------

  /** Told once: what it has eaten is only counted once. */
  report(): OwnReport {
    const { r: { id }, at, height, breath, ate } = this;
    this.ate = 0;
    return { id, at: v3(at.wx, height, at.wz), doing: this.isDown ? 'lies' : this.doing, stamina: breath, ...(ate > 0 ? { ate: Math.min(1, ate) } : {}) };
  }

  /** What it is at, why, and how it is with it: a line, for the DEV page and for the tests. */
  get line(): string {
    const { r: { name, species, life }, hunger, breath } = this;
    return `${name} ${species} · ${this.doing} · ${this.follows ? 'comes along' : this.stays ? 'stays' : 'is free'} · ${this.mode} · health ${Math.round(life.health * 100)}% · hunger ${Math.round(hunger * 100)}% · breath ${Math.round(breath * 100)}%`;
  }
}
