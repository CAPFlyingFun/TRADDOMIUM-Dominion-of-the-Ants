/**
 * ONE OF THEM, THINKING. What it does next is its own (`SpiderMind.ts`, `BeetleMind.ts`). What is the same for both is here:
 *
 *   WHAT IT IS AT        one act after another, each as long as its body takes over it (`acts` in `data/hunters.json`). In the middle of one it does nothing else, and only when that is over it chooses the next
 *   WHOM IT KNOWS OF     who is near enough to be seen, by how she moves, where she is and how light it is; and who has bitten it, which it always feels. Whoever is down a hole isn't there for it: it waits before that for a while, and turns back
 *   HOW HUNGRY IT IS     goes by the world's clock. What that makes of it is its own affair
 *   WHETHER IT BEGINS    with somebody who has done nothing to it is decided once for every meeting with her, and not in every frame: or sooner or later each of them would go for everybody. It throws ONE LOT for the whole meeting. What that is held
 *                        against (`chance.ts`) is worked out when it notices her, and again only when something big has changed: it has got hungry, she has come into its territory, her company has gone. Whoever bites it, stands on it or doesn't
 *                        get out of its face has decided that for it
 *   ITS BREATH           every attack takes some, standing brings it back. A bite takes none: ants can't tire it, only what it does itself can. Without enough for what it wants to do it staggers until it has got some back
 *   WHO IS ON IT         by her jaws or her feet is shaken off after a while. The first of the shaking is the sign: whoever is off by then isn't hurt
 *
 *   WHO BRINGS IT SOMETHING it likes and comes slowly it lets come near, if it is of a kind that can be won over (`tame/`) and isn't after her. As long as she gives it that it stands there and eats, and only what she does herself startles it.
 *                        The lot of the meeting stays what it is: whoever it goes for has nothing to give it. But a meal takes hunger away, and for a while after one it lets her come near slowly with nothing at all
 *
 *   WHAT IT IS TOLD      if it belongs to somebody (`Serves`): whom to go for, where to be, and whom to leave alone. How it does that is its own affair, and it fights as any of its kind does. By itself it begins with nobody but to eat
 *
 *   WHAT A PLAYER WANTS  who moves it herself (`Reins`): then it decides nothing, and only goes and does what she says. What its body does of itself, it flinches or gets its breath back, stays its own
 *
 * NOTHING COMES WITHOUT A SIGN, and no dice say whether it hits: only where everybody is at that moment. What there is of chance, how long it waits and to which side it goes, comes out of its name.
 *
 * WHAT IT GIVES BACK is the same few objects in every frame: `moved` for its body, `threat` for whoever keeps somebody from it, `blows` for the host.
 *
 * Pure. The server runs this file.
 */
import { mulberry32, stableHash } from '../../../engine/world/random';
import { world, type WorldPoint } from '../../../engine/world/coords';
import { canBeWon, FORGETS } from '../../tame/trust';
import { set, v3, type Vec3 } from '../../vec';
import { fillBy, GIFTS, habitsNamed, isAbout, isAnt, likes, MEALS, type Habits } from '../../wildlife/habits';
import { clamp } from '../acts';
import type { Act, HunterKey, Moved, Zone } from '../contract';
import { chanceOf, daresAll, daresOf } from './chance';
import type { Around, Blow, Doing, HunterSeat, Lodge, Reins, Somebody, Threat, Led } from './contract';
import { attackIn, hardestOf, strengthOf, type Attack, type AttackId, type Make, type MindNumbers } from './numbers';
import { Tread, wrap } from './Tread';

/** What it knows of somebody. */
export interface Known {
  who: Somebody;
  /** From its middle to hers over the ground, cm, how much higher she is, and how far to its left of straight ahead, radians. */
  far: number;
  high: number;
  off: number;
  /** s since it has seen her last, and since she has bitten it. */
  unseen: number;
  bit: number;
  /** s it cares no more about her. */
  bored: number;
  /** The moment she was there last. */
  moment: number;
  /** Where that was, up on the ground. She is down a hole just now, and s until that is looked at again. */
  place: WorldPoint;
  isUnder: boolean;
  looks: number;
  /** What she was when it was last asked what somebody like her is to it: how gladly it eats her, 0..1, and whether it wants to have her near its own place. */
  what: string;
  likes: number;
  isWelcome: boolean;
  /** She has something with her that it likes, or has given it something not long ago, and it is one that takes it. */
  gives: boolean;
}

/** It has met somebody. */
interface Meeting {
  /** How often it had met her before, its lot for this time, 0..1, and another for what it does when she bites it. */
  many: number;
  lot: number;
  spirit: number;
  /** What the lot is held against, how things stood when that was worked out (`standsOf`), and s until that is looked at again. */
  chance: number;
  stood: string;
  waits: number;
  /** s since it noticed her last, and s she has been so near now that it feels her. */
  ago: number;
  near: number;
  /** She has given it a reason. */
  minds: boolean;
  /** She can do nobody any harm. How often it has met her it needn't know for good. */
  isSmall: boolean;
}

/** What it is at, for whoever wants to say it in words. */
export interface Tells {
  /** 0 full .. 1 starving. */
  hunger: number;
  doing: Doing;
  /** Whom or what it is doing that with: a name, a word for something to eat (`wildlife/habits.ts`), or null. Of one that is `about`: whom it watches. */
  on: string | null;
}

/** Somebody small that one of them has in its jaws, dead: what she was, and how long, cm. */
export interface Carried {
  readonly name: string;
  readonly what: string;
  readonly length: number;
}

/** Silk that is on its way to somebody: to whom, and how far it has got, 0..1. */
export interface Spun {
  readonly who: Somebody;
  readonly far: number;
}

/** How one is on her way through her web to whoever she is after: she comes, or has stopped and listens. */
export type Nears = 'comes' | 'listens';

type Writes<T> = { -readonly [K in keyof T]: T[K] };

/** No moment of its is longer than this, s: on a slow phone a frame is cut in two. And after a hitch no more goes by for it than so long. */
const PIECE = 0.05, LONGEST = 0.6;
/** cm/s: slower than this somebody keeps still, and it stands. */
const STILL = 1;
/** Somebody is so wide to be hit, against how long she is; and so many times as far off as it can see her at the best she is out of its mind. */
const WIDE = 0.3, GONE = 1.6;
/** s: for so long it doesn't forget who has bitten it. */
const REMEMBERS = 45;
/** s: somebody can be right at its side for so long until that is a reason. */
const SUFFERS = 1.5;
/** s: so often it looks whether somebody is still up on the ground. */
const LOOKS_DOWN = 0.1;
/** The numbers for the lots, and for how hungry one is of whom nobody knows. THEY STAND FOR GOOD: with others everybody would be met otherwise. */
const LOTS = 0x3e7, SPIRITS = 0x5a3_0000, HUNGRY = 0x91c;
/** One of whom nobody knows how hungry it is isn't hungrier than this. */
const HUNGRIEST = 0.9;
/** s: so often it looks whether something big has changed between it and somebody. */
const WEIGHS = 0.3;
/** s: longer than this it goes nowhere for no reason. Something is in its way. */
const LONG_WALK = 18;
/** Once it stands where it was told to be, that place has to be so many times as far off as when it stopped until it sets off again. */
const SETS_OFF = 1.7;
/** Steered against something it slips along it, so many radians off the way it is to go, first to the side it slipped to last. */
const SLIPS = [0.6, -0.6, 1.15, -1.15] as const;
/** Straight ahead it sees best, and at so many radians from there only as well as at its side. */
const AHEAD = 1.5;
/** It does this with its whole body, and no breath comes back meanwhile. */
const EFFORT: ReadonlySet<Act> = new Set<Act>(['leaps', 'charges', 'darts', 'lunges', 'throws', 'grabs', 'tosses', 'shakes', 'bites', 'clamps', 'rocks', 'whirls']);
/** So wild it is while it does this, 0..1, and otherwise not at all. Always less than what throws somebody off by itself (`FIGHT.throws`): when it throws them it says so (`blows`), and until then whoever sees the sign can let go. */
const WILD: Readonly<Partial<Record<Act, number>>> = { shakes: 0.45, leaps: 0.4, charges: 0.3, darts: 0.4, lunges: 0.3, grabs: 0.15, tosses: 0.4, bites: 0.15, clamps: 0.15, dies: 0.1, rocks: 0.45, whirls: 0.45 };
/** While it is at this a bite makes it flinch. */
const CALM: ReadonlySet<Act> = new Set<Act>(['stands', 'walks', 'watches', 'creeps', 'hangs']);

/** A number for a name, for whatever it does by chance. */
function seedOf(name: string): number {
  let h = 0x811c_9dc5;
  for (let i = 0; i < name.length; i += 1) h = Math.imul(h ^ name.charCodeAt(i), 0x0100_0193);
  return h | 0;
}

/** So wide somebody is to be hit, cm. */
export const wideOf = ({ length }: Somebody): number => WIDE * length;
/** How fast she gets on over the ground, cm/s. */
export const paceOf = ({ going: { x, z } }: Somebody): number => Math.hypot(x, z);

export abstract class Mind<N extends MindNumbers = MindNumbers> {
  /** How hungry it is, 0 full .. 1 starving. */
  hunger: number;
  /** The same object for as long as it lives. */
  readonly tells: Tells = { hunger: 0, doing: 'rests', on: null };
  /** Where it is and what it is at. The same object for as long as it lives. */
  readonly moved: Moved;
  /** Whom it has struck in this frame. The same list every time. */
  readonly blows: Blow[] = [];
  /** Whom it has caught in this frame, by name: somebody so small that one bite is the end of her. The same list every time. */
  readonly taken: string[] = [];
  /** What breath it has, 0..1. */
  breath = 1;
  /** So much of its hunger it has eaten away by itself so far, 1 being all of it. What somebody has given it isn't in there. */
  ate = 0;
  /** Whom it is after, and whom it has in its jaws just now: she goes nowhere until it bites or tosses her. By name, or null. */
  after: string | null = null;
  holds: string | null = null;
  /** Whom it has caught and carries off to eat her, or null. */
  carries: Carried | null = null;
  /** Another phone thinks for it: to whom its silk goes just now, and where the thread begins it hangs on. Null: neither. */
  protected spun: Somebody | null = null;
  hangsFrom: Vec3 | null = null;
  /** What somebody has to be kept from: from when it has picked her. Null: it is after nobody. */
  threat: Threat | null = null;

  /** cm, from its front to its end. */
  readonly long: number;
  protected readonly tread: Tread;
  protected readonly size: number;
  protected readonly species: HunterKey;
  /** How its kind lives, and the numbers it moves and strikes by. */
  protected readonly habits: Habits;
  protected readonly n: N;
  /** All it knows of somebody, those who are there just now. And of those who can do nobody any harm: they are nobody to get clear of, and in nobody's way. */
  protected readonly near: Known[] = [];
  protected readonly small: Known[] = [];
  protected around!: Around;
  protected health = 1;
  /** s it has been awake. */
  protected age = 0;
  protected act: Act = 'stands';
  /** s it has been at that, and how long that takes. 0: it has no end by itself. */
  protected since = 0;
  protected lasts = 0;
  /** Whom it looks at. */
  protected eyes: Known | null = null;
  /** What it counts for in a fight. */
  protected readonly counts: number;
  /** It has no breath for what it wants to do, and gets it back first. */
  protected spent = false;
  /** It is off the ground, and somebody else says where. */
  protected aloft = false;
  /** Its legs would take it so fast the way it faces, cm/s. */
  protected wants = 0;
  /** 0..1, one number after another. */
  protected readonly roll: () => number;
  /** Where somebody was last whom it was after and who isn't there any more. Null: there is no such place. And how long it has waited there, s. */
  protected gone: WorldPoint | null = null;
  protected lingered = 0;
  /** Where it is going for no reason, for how long already, and how long it sits yet, s. */
  private goal: WorldPoint | null = null;
  private walked = 0;
  private sits: number;
  /** s until somebody who hangs on it is shaken off, s until a bite makes it flinch again, and whether this shaking has thrown them. */
  private hung: number;
  private flinched = 0;
  private struck = false;
  private moments = 0;
  private readonly own: number;
  private readonly known = new Map<string, Known>();
  private readonly met = new Map<string, Meeting>();
  /** Who has startled it, by name, and when that was last (`age`). */
  private readonly frights = new Map<string, number>();
  /** Somebody gives it something: who, and for how long yet, s. Null: nobody does. Who did so last, and when she had done so to the end (`age`). And could it be won over at all? */
  private served: { readonly by: string; left: number } | null = null;
  private giver = '';
  private fed = -Infinity;
  private readonly takesGifts: boolean;
  private readonly now: Writes<Moved>;
  private readonly looks = v3();
  /** To which side it slipped along something last. And it has begun with what the player asked it for. */
  private yields: 1 | -1 = 1;
  private hasBegun = false;
  private readonly shown: Writes<Threat> & { readonly going: Vec3; readonly wants: Vec3 };

  constructor(readonly seat: HunterSeat, protected readonly make: Make<N>, long: number) {
    const { name, species, size, at, stats } = seat, { mind: n, habits } = make;
    this.n = n;
    this.habits = habits;
    this.species = species;
    this.size = size;
    this.takesGifts = canBeWon(species);
    this.own = seedOf(name);
    this.roll = mulberry32(this.own);
    this.hunger = seat.now?.hunger ?? HUNGRIEST * stableHash(this.own, 0, HUNGRY);
    this.counts = strengthOf(stats);
    this.long = long * size;
    const turn = this.roll() * Math.PI * 2;
    this.tread = new Tread({ long: this.long, thick: n.thick * size, climbs: n.climbs * size }, seat.now?.at ?? at, seat.now?.heading ?? turn);
    this.hung = this.between(n.hangs);
    this.sits = this.roll() * n.stays[1];
    const { tread } = this;
    this.moved = this.now = { name, species, size, at: tread.at, height: 0, up: tread.up, forward: tread.forward, speed: 0, act: 'stands', since: 0, along: 0, looks: null, weary: 0 };
    this.shown = { name, at: tread.at, height: 0, going: v3(), wants: v3(), length: long * size, reach: n.reach * size, after: null, danger: hardestOf(make.attacks, stats.bite), late: 0 };
  }

  // ---- What it is told -----------------------------------------------------------------------

  /** Once a frame. `health`: what it has left of it, 0..1. */
  step(dt: number, health: number, around: Around): void {
    this.blows.length = this.taken.length = 0;
    this.health = health;
    this.around = around;
    this.tread.asked = 0;
    const all = Math.min(LONGEST, dt) / (this.aloft || this.dead || this.asleep ? 1 : this.slowed), many = Math.ceil(all / PIECE - 1e-6);
    if (!this.dead) this.hunger = Math.min(1, this.hunger + all / (60 * this.habits.hunger.lasts));
    for (let i = 0; i < many; i += 1) this.moment(all / many);
    // Whatever it was in the middle of in the air, asleep it does nobody anything.
    if (this.asleep) {
      this.holds = this.after = this.carries = this.eyes = null;
      this.blows.length = this.taken.length = 0;
    }
    this.shows();
  }

  /** The host has found a bite of hers right: at that part of it, and it took so much of all its health, 0..1. */
  bitten(by: string, zone: Zone, share: number): void {
    if (this.isDead) return;
    this.served = null;
    const k = this.known.get(by);
    if (k !== undefined) {
      k.bit = k.unseen = k.bored = 0;
      this.meets(by).minds = true;
      if (this.asleep) return;
      this.isBitten(k);
    }
    if (this.asleep) return;
    if (this.flinched > 0 || share < this.n.winces || !CALM.has(this.act)) return;
    this.flinched = this.n.flinches * (zone === 'weak' ? 0.5 : 1);
    this.begins('flinches');
  }

  /** The host has said that it is dead. */
  dies(): void {
    if (this.isDead) return;
    this.holds = this.after = this.threat = this.carries = this.served = null;
    this.eyes = null;
    // One that is brought down in the air comes down first.
    if (!this.aloft) this.begins('dies');
    this.dead = true;
  }

  get isDead(): boolean {
    return this.dead;
  }
  private dead = false;

  /** It has fallen asleep (`knock/`): it lets go of everybody, and lies there until it wakes up. In the air, or up in its web, it comes down first. */
  knocked(): void {
    if (this.dead || this.asleep) return;
    this.asleep = true;
    this.holds = this.after = this.threat = this.carries = this.served = null;
    this.eyes = this.gone = null;
    this.stops();
    this.lasts = 0;
    if (!this.aloft) this.begins('sleeps');
  }

  /** It is awake again. Whoever has done that to it it hasn't forgotten. */
  rouses(): void {
    if (!this.asleep) return;
    this.asleep = false;
    this.lasts = 0;
    if (!this.aloft) this.begins('stands');
  }

  get isAsleep(): boolean {
    return this.asleep;
  }
  private asleep = false;
  /** It lies there as one that sleeps, and is awake: it is tamed, and waits for somebody to claim it (`knock/claim.ts`). It does nothing else. */
  unclaimed = false;
  /** It is drowsy, and does everything so many times as slowly. 1: it is wide awake. */
  slowed = 1;

  /** Somebody has come near enough for the pebbles to count, or nobody is near any more (`Tread.minds`). */
  minds(all: boolean): void {
    this.tread.minds(all);
  }

  /** How wildly it throws itself about, 0..1: so hard it is to hold on to. */
  get wild(): number {
    return WILD[this.act] ?? 0;
  }

  /** Questions it put to the ground in this frame. */
  get asked(): number {
    return this.tread.asked;
  }

  /** How it gets on just now, cm/s: x = wx, y = up, z = wz. The same object every time. */
  get going(): Vec3 {
    return this.tread.going;
  }

  /** What it counts for in a fight, hurt as it is. */
  get strength(): number {
    return this.counts * Math.sqrt(Math.max(0, this.health));
  }

  /** It is after nobody, and in the middle of nothing. */
  get isCalm(): boolean {
    return this.after === null && !this.aloft && this.lasts === 0;
  }

  // ---- Another phone thinks for it (`net/BeastLine.ts`) ---------------------------------------

  /** It is where that phone has it, and at what it is at there. It notices nobody and strikes nobody: that phone says whom. Once a frame, instead of `step`. */
  isLed(led: Led, health: number, around: Around): void {
    const { tread, looks, now } = this;
    this.around = around;
    this.blows.length = this.taken.length = 0;
    this.health = health;
    tread.isPut(led.at, led.height, led.up, led.forward, led.speed);
    this.act = led.act;
    this.since = led.since;
    this.lasts = this.make.acts[led.act] ?? 0;
    this.breath = 1 - led.weary;
    this.after = led.after;
    this.holds = led.holds ? led.after : null;
    this.eyes = this.gone = null;
    this.carries = led.carries;
    this.hangsFrom = led.line;
    this.aloft = false;
    this.asleep = led.act === 'sleeps';
    this.shows();
    const who = led.after === null ? undefined : around.all.find(({ name }) => name === led.after);
    this.spun = led.spins ? who ?? null : null;
    now.looks = who === undefined ? null : set(looks, who.at.wx, who.height, who.at.wz);
  }

  // ---- What somebody gives it (`tame/`) -------------------------------------------------------

  /** Nothing is on its mind that would keep it from taking something: it is after nobody and gets away from nobody, has its breath, and is in the middle of nothing. */
  get isAtEase(): boolean {
    return !this.dead && !this.asleep && this.isCalm && !this.spent && this.gone === null;
  }

  /** s since one of these startled it last. Infinity: none of them has. */
  frightBy(isThem: (name: string) => boolean): number {
    let last = -Infinity;
    for (const [name, at] of this.frights) if (at > last && isThem(name)) last = at;
    return this.age - last;
  }

  /** She holds something out to it, for so long from now on, s. False: not just now. */
  offers(by: string, seconds: number): boolean {
    if (!this.isAtEase) return false;
    this.served = { by, left: seconds + GIFTS.lingers };
    this.giver = by;
    return true;
  }

  /** That is over, and so much of its hunger is gone, 0..1. */
  had(fills: number): void {
    this.served = null;
    if (fills > 0) this.fed = this.age;
    this.hunger = Math.max(0, this.hunger - fills);
  }

  /** It eats, and is so much less hungry for it, 0..1. */
  protected fills(much: number): void {
    const was = this.hunger;
    this.hunger = Math.max(0, was - much);
    this.ate += was - this.hunger;
  }

  /** It stands there turned to her and eats, and nothing else counts. False: nobody gives it anything, or that is over, or she has startled it. */
  private isServed(dt: number): boolean {
    const { served, tread, n } = this;
    if (served === null) return false;
    const k = this.known.get(served.by), isHere = k !== undefined && this.isThere(k), isStill = isHere && paceOf(k.who) < GIFTS.still;
    if (isHere && !isStill) this.isStartledBy(k);
    if (!isStill || (served.left -= dt) <= 0) {
      this.served = null;
      return false;
    }
    this.eyes = k;
    this.begins('stands');
    tread.turns(tread.heading + k.off, n.steadies, dt);
    this.stays(dt);
    return true;
  }

  /** She has given it a good meal, and not so long ago that it has forgotten. */
  private wasFedBy(name: string): boolean {
    return name === this.giver && this.age - this.fed < FORGETS.after * 60;
  }

  /** Somebody comes slowly with something it likes, and has never given it a reason. */
  protected isKind(k: Known): boolean {
    return k.gives && this.seat.eager !== true && paceOf(k.who) < GIFTS.gently && !this.hasReason(k);
  }

  /** She has come on too fast, or moved while it ate: that was her doing. */
  protected isStartledBy({ who }: Pick<Known, 'who'>): void {
    this.frights.set(who.name, this.age);
  }

  /** It comes at somebody just now, and that one hasn't noticed in time: for small animals it is as if it weren't there. */
  get isUnheard(): boolean {
    return false;
  }

  /** The web it holds on to just now, or null: it is on the ground, or falls. */
  get web(): Lodge | null {
    return null;
  }

  /** How it is on its way through its web to whoever it is after, or null: it isn't on its way. */
  get nears(): Nears | null {
    return null;
  }

  /** How far its sign has come that something is about to land on somebody, 0..1, or null: it gives none, or the act says so by itself (`Beasts.ts`). */
  get warns(): number | null {
    return null;
  }

  /** The silk it throws at somebody or winds round her just now, or null. */
  get spins(): Spun | null {
    return null;
  }

  /** It is hungry enough to look for something to eat. */
  get isHungry(): boolean {
    return this.hunger >= this.habits.hunger.seeks;
  }

  /** It is its time of day. One that was brought here for trying out is always about, and so is one that belongs to somebody. */
  protected get isOut(): boolean {
    return this.seat.eager === true || this.seat.serves !== undefined || isAbout(this.habits.kind.about, this.around.light);
  }

  /** What it is at, in a word. */
  protected get doing(): Doing {
    if (this.after !== null) return this.met.get(this.after)?.minds === true ? 'defends' : 'hunts';
    return this.goal === null ? 'rests' : 'about';
  }

  /** And whom or what it is doing that with. One that only watches somebody is `about`, and that is who. */
  protected get on(): string | null {
    return this.after ?? (this.act === 'watches' ? this.eyes?.who.name ?? null : null);
  }

  /** How it stands with somebody just now: its lot for this meeting, and what that is held against. Null: it has never met her. */
  meetingWith(name: string): Pick<Meeting, 'many' | 'lot' | 'chance' | 'minds'> | null {
    return this.met.get(name) ?? null;
  }

  // ---- One moment -----------------------------------------------------------------------------

  private moment(dt: number): void {
    const { tread } = this;
    this.age += dt;
    this.since += dt;
    this.flinched -= dt;
    this.wants = 0;
    tread.slows = this.seat.serves?.slows ?? 1;
    tread.begins(this.around);
    this.notices(dt);
    if ((this.dead || this.asleep) && !this.aloft) this.falls(dt);
    else {
      this.does(dt);
      // Standing, all of it comes back that can.
      const share = EFFORT.has(this.act) ? 0 : tread.pace > STILL ? this.n.going : 1;
      const { n: { recovers }, seat: { serves, stats: { stamina } } } = this, rate = share === 0 ? 0 : serves?.breathes?.(tread.pace, recovers * share, recovers) ?? recovers * share;
      this.breath = Math.max(0, Math.min(1, this.breath + (rate * dt) / stamina));
    }
    if (!this.aloft) tread.settles(dt);
  }

  private falls(dt: number): void {
    if (!this.dead) this.begins('sleeps');
    else if (this.act !== 'dies' && this.act !== 'lies') this.begins('dies');
    else if (this.act === 'dies' && this.since >= this.lasts) this.begins('lies');
    this.tread.stands(dt);
  }

  private does(dt: number): void {
    const { act } = this;
    if (this.lasts === 0) {
      const reins = this.seat.serves?.reins ?? null;
      if (reins !== null) this.isSteered(reins, dt);
      else if (!this.isServed(dt)) this.chooses(dt);
      return;
    }
    if (act === 'shakes') this.shakes(dt);
    else if (act === 'flinches') this.stays(dt);
    else this.during(dt);
    if (this.act !== act || this.since < this.lasts) return;
    // It is over. What doesn't follow from it is thought of in the next moment.
    this.lasts = 0;
    this.ends(act);
  }

  // ---- A player moves it ------------------------------------------------------------------------

  private isSteered(r: Reins, dt: number): void {
    this.served = null;
    if (r.shakes && this.shakesFor(r)) return;
    if (this.strikesFor(r, dt)) return;
    this.eyes = this.after = this.gone = null;
    this.goal = null;
    this.forgetsAll();
    // It has missed, and comes to itself first, as ever.
    if (this.pauses(dt) || (r.leaps && this.leapsFor(r, dt))) return;
    r.leaps = false;
    if (r.speed <= 0) {
      this.begins('stands');
      this.stays(dt);
      return;
    }
    const { tread, n } = this, off = tread.turns(Math.atan2(r.x, r.z), n.turns, dt), pace = r.speed * Math.min(1, Math.max(0, Math.cos(off) * 1.4 - 0.4)), h = tread.heading;
    this.begins('walks');
    // Turning comes before setting off.
    this.wants = pace;
    if (pace <= 0 || tread.goes(Math.sin(h), Math.cos(h), pace, dt)) return;
    for (const aside of SLIPS) {
      const by = aside * this.yields;
      if (!tread.goes(Math.sin(h + by), Math.cos(h + by), pace * Math.cos(by), dt)) continue;
      if (aside < 0) this.yields = this.yields > 0 ? -1 : 1;
      return;
    }
    this.stays(dt);
  }

  /** It goes for whom it has been shown, by its own ways. False: nobody asks for that, or it is through with it. */
  private strikesFor(r: Reins, dt: number): boolean {
    if (!r.strikes || this.hasBegun || this.seat.serves?.foe == null) {
      r.strikes = this.hasBegun = false;
      return false;
    }
    this.chooses(dt);
    this.hasBegun = this.lasts > 0 && this.act !== 'flinches';
    if (!this.spent) return true;
    this.spent = r.strikes = this.hasBegun = false;
    r.says = 'It’s out of breath';
    return true;
  }

  /** It shakes itself as it would by itself. False: there is nobody to be thrown, or no breath for it. */
  private shakesFor(r: Reins): boolean {
    const { costs } = this.attack('shake');
    r.shakes = false;
    if (!this.isBesideIt) r.says = 'Nobody is at its sides';
    else if (this.breath * this.seat.stats.stamina < costs) r.says = 'It’s out of breath';
    else {
      r.strikes = this.hasBegun = false;
      this.forgetsAll();
      this.spends(costs);
      this.begins('shakes');
      return true;
    }
    return false;
  }

  /** Somebody is on it, or so near to its sides that shaking itself throws her. */
  get isBesideIt(): boolean {
    return this.near.some((k) => this.isOn(k) || this.sweeps(k));
  }

  /** A player moves it: it gets away from nobody by itself. */
  protected get isReined(): boolean {
    return this.seat.serves?.reins != null;
  }

  /** Whatever it had in mind it forgets. */
  protected forgetsAll(): void {}
  /** It has missed somebody, and stands there yet. */
  protected pauses(_dt: number): boolean {
    return false;
  }
  /** It leaps where that points. False: it doesn't, and is through with it. */
  protected leapsFor(_r: Reins, _dt: number): boolean {
    return false;
  }

  /** In the middle of an act of its own. It may break it off by beginning with another. */
  protected abstract during(dt: number): void;
  /** An act is over. It may begin with the next that belongs to it. */
  protected abstract ends(act: Act): void;
  /** Nothing holds it: what does it do now? */
  protected abstract chooses(dt: number): void;
  /** Somebody has bitten it. */
  protected abstract isBitten(by: Known): void;

  /** What has no end by itself goes on, if it is that already. */
  protected begins(act: Act): void {
    const lasts = this.make.acts[act] ?? 0;
    if (act === this.act && lasts === 0) return;
    this.act = act;
    this.since = 0;
    this.lasts = lasts;
    this.struck = false;
  }

  /** It stays where it is. */
  protected stays(dt: number): void {
    this.tread.stands(dt);
  }

  protected between([from, to]: readonly [number, number]): number {
    return from + (to - from) * this.roll();
  }

  // ---- Whom it knows of --------------------------------------------------------------------------

  private notices(dt: number): void {
    const { known, near, small, seat: { name, serves }, tread: { at, height, heading }, n: { sees }, folk: all } = this, most = sees * GONE;
    this.moments += 1;
    near.length = small.length = 0;
    for (const who of all) {
      if (who.name === name) continue;
      const dx = who.at.wx - at.wx, dz = who.at.wz - at.wz, far = Math.hypot(dx, dz);
      let k = known.get(who.name);
      if (k === undefined) {
        if (far > most && !this.isShown(who.name) && !this.hears(who.name)) continue;
        known.set(who.name, k = { who, far, high: 0, off: 0, unseen: Infinity, bit: Infinity, bored: 0, moment: 0, place: who.at, isUnder: false, looks: 0, what: '', likes: 0, isWelcome: true, gives: false });
      }
      k.who = who;
      if (k.what !== who.what) {
        k.what = who.what;
        k.likes = likes(this.habits, who.what);
        k.isWelcome = this.welcomes(who.what);
      }
      // Whoever has given it something not long ago it lets come near as if she had something again.
      k.gives = this.takesGifts && (this.wasFedBy(who.name) || who.brings?.some((what) => likes(this.habits, what) > 0) === true);
      k.far = far;
      k.high = who.height - height;
      k.off = wrap(Math.atan2(dx, dz) - heading);
      k.bit += dt;
      k.bored = Math.max(0, k.bored - dt);
      k.moment = this.moments;
      if ((k.looks -= dt) <= 0) {
        k.looks = LOOKS_DOWN;
        k.isUnder = this.tread.isUnder(who.at, who.height);
      }
      k.unseen = !k.isUnder && (this.isShown(who.name) || this.sees(k)) ? 0 : k.unseen + dt;
      if (k.isUnder) continue;
      k.place = who.at;
      // Hers it has nothing to do with.
      if (serves?.spares(who.name) === true) continue;
      (who.counts > 0 ? near : small).push(k);
    }
    if (known.size > near.length + small.length) for (const [name, k] of known) if (k.moment !== this.moments) known.delete(name);
    for (const [name, m] of this.met) {
      m.ago += dt;
      m.waits -= dt;
      if (m.isSmall && m.ago > this.n.parts) this.met.delete(name);
    }
    if (!this.asleep) for (const k of near) if (k.unseen === 0) this.suffers(k, dt);
  }

  /** Everybody it may notice. Whom it has been told to go for is there as whoever told it sees that one. */
  private get folk(): readonly Somebody[] {
    const { around: { all }, seat: { serves } } = this, foe = serves?.foe ?? null;
    return foe === null ? all : [...all.filter(({ name }) => name !== foe.name), foe];
  }

  /** Has it been told to go for this one? Then it knows where that one is. */
  protected isShown(name: string): boolean {
    return this.seat.serves?.foe?.name === name;
  }

  /** Does it know of her, wherever she is? */
  protected hears(_name: string): boolean {
    return false;
  }

  /** Is she there just now, and not down a hole? */
  protected isThere({ moment, isUnder }: Known): boolean {
    return moment === this.moments && !isUnder;
  }

  /** The meeting it is having with her, or a new one: the last is long ago, or there has been none. */
  protected meets(name: string, isSmall = false): Meeting {
    let m = this.met.get(name);
    if (m === undefined || m.ago > this.n.parts) {
      const { own } = this, many = m === undefined ? 0 : m.many + 1, hers = seedOf(name);
      this.met.set(name, m = { many, lot: stableHash(own, hers, LOTS + many), spirit: stableHash(own, hers, SPIRITS + many), chance: 0, stood: '', waits: 0, ago: 0, near: 0, minds: false, isSmall });
    }
    m.ago = 0;
    return m;
  }

  /** It has noticed her. Is she on it, or has she been right at its side for too long? */
  protected suffers(k: Known, dt: number): void {
    const m = this.meets(k.who.name);
    // Whoever comes after it again and again is as bad as one who stays, unless she brings it something.
    m.near = k.far < this.n.feels * this.size && !(k.gives && paceOf(k.who) < GIFTS.gently) ? m.near + dt : Math.max(0, m.near - dt / 4);
    if (this.isOn(k) || m.near > SUFFERS) m.minds = true;
    if (this.takesGifts && k.far < GIFTS.near * this.size && paceOf(k.who) >= GIFTS.gently) this.isStartledBy(k);
  }

  /** Has she given it a reason: bitten it, stood on it, been right at its side for too long? */
  protected hasReason({ who }: Known): boolean {
    return this.meets(who.name).minds;
  }

  /** Does it go for her at all, for this time? It is here for that, she has given it a reason, or that is its lot, as things stand between them. */
  protected wills(k: Known): boolean {
    const m = this.meets(k.who.name, k.who.counts <= 0);
    if (this.seat.eager === true || m.minds) return true;
    // With whoever has just fed it well and comes gently it doesn't begin, on its own ground neither. The first time she comes to it that is its lot as ever.
    if (this.isKind(k) && this.wasFedBy(k.who.name)) return false;
    if (m.waits <= 0) this.weighs(k, m);
    return m.lot < m.chance;
  }

  /** How things stand between them: what its lot is held against is worked out anew when something big has changed, and only then. */
  private weighs(k: Known, m: Meeting): void {
    const { habits, hunger, health, counts, around: { temper = 1 } } = this, { begins: b, hunger: { risks }, follows: { leash } } = habits, { who, far, high, likes: eats } = k, { going } = who;
    m.waits = WEIGHS;
    const company = this.companyOf(k, b.beside), own = counts + this.matesWithin(b.beside), away = this.fromHome(who.at), intrudes = this.intrudes(k), strong = who.counts / own;
    const isQuick = far > 0.01 && (going.x * Math.sin(this.tread.heading + k.off) + going.z * Math.cos(this.tread.heading + k.off)) > this.quickest * this.size, isSteep = high > far;
    // All that is big, in few words: of what goes up and down all the time only the quarters count.
    const stands = [
      this.isHungry, hunger >= risks, intrudes, eats > 0, company > who.counts, company > daresAll(habits, hunger) * own, strong > daresOf(habits, hunger), isQuick, isSteep, temper,
      Math.floor(4 * health), clamp(Math.ceil((4 * (away / Math.max(1, leash) - b.far)) / (1 - b.far)), 0, 5),
    ].join(' ');
    if (stands === m.stood) return;
    m.stood = stands;
    m.chance = chanceOf(habits, { hunger, likes: eats, fill: fillBy(habits, who.length, this.long), counts: who.counts, company, own, intrudes, far: away, health, isQuick, isSteep }, temper);
  }

  /** So fast it is when it goes after somebody, cm/s, at its mean size. */
  protected abstract get quickest(): number;

  /** cm from its own place to there. */
  protected fromHome({ wx, wz }: WorldPoint): number {
    const { at } = this.seat;
    return Math.hypot(wx - at.wx, wz - at.wz);
  }

  /** Has she no business there? So near its own place it suffers not everybody. */
  protected intrudes({ who, isWelcome }: Known): boolean {
    return !isWelcome && this.fromHome(who.at) < this.habits.territory.suffers;
  }

  /** Is somebody like that welcome near its own place? None of its own kind is, unless they live together. And if it hunts, nobody who could eat its young: no ant, if it isn't one that leaves ants alone, and nobody who hunts either. */
  private welcomes(what: string): boolean {
    const { habits: { kind, hunts }, species } = this;
    if (what === species) return kind.together[1] > 1;
    if (hunts === null) return true;
    return isAnt(what) ? likes(this.habits, what) <= 0 : habitsNamed(what)?.hunts == null;
  }

  /** What those of its own kind count for who are that near to it, if they live together. Of others each is by itself. */
  private matesWithin(within: number): number {
    let all = 0;
    if (this.habits.kind.together[1] <= 1) return all;
    for (const { who, far } of this.near) if (who.what === this.species && far < within) all += who.counts;
    return all;
  }

  /** Does it fight back when she bites it? That is decided once for a meeting too. */
  protected answers({ who }: Known): boolean {
    return this.meets(who.name).spirit < this.habits.defends.fights;
  }

  /** Or does it get away from her at once, whole as it is? If neither, it doesn't mind her. */
  protected shies({ who }: Known): boolean {
    const { fights, runs } = this.habits.defends, { spirit } = this.meets(who.name);
    return spirit >= fights && spirit < fights + runs;
  }

  protected sees({ who, far, off, bit }: Known): boolean {
    const { n: { sees, aside, still, dark, feels }, around: { light } } = this;
    if (far < feels || who.hangsOn === this.seat.name || who.standsOn === this.seat.name) return true;
    if (this.seat.eager === true) return far < sees;
    // It keeps an eye on whoever has bitten it, wherever she stands and however still.
    if (bit < REMEMBERS) return far < sees * (dark + (1 - dark) * light);
    const ahead = clamp(1 - Math.abs(off) / AHEAD, 0, 1), moves = Math.hypot(who.going.x, who.going.y, who.going.z) > STILL;
    return far < sees * (aside + (1 - aside) * ahead) * (moves ? 1 : still) * (dark + (1 - dark) * light);
  }

  /** Is she on it, by her jaws or her feet? */
  protected isOn({ who }: Known): boolean {
    return who.hangsOn === this.seat.name || who.standsOn === this.seat.name;
  }

  /** What all of them come to who are that near to her and are ants as she is, and herself. */
  protected companyOf({ who }: Known, within: number): number {
    let all = who.counts;
    for (const { who: o } of this.near) if (o !== who && isAnt(o.what) && Math.hypot(o.at.wx - who.at.wx, o.at.wz - who.at.wz) < within) all += o.counts;
    return all;
  }

  /** And of all who are that near to itself. */
  protected roundIt(within: number): number {
    let all = 0;
    for (const { who, far } of this.near) if (far < within) all += who.counts;
    return all;
  }

  /** Where that is from its own middle and the way it faces, into `out`: x to its left, z ahead, cm. */
  protected fromIt(at: WorldPoint, out: Vec3): Vec3 {
    const { at: { wx, wz }, heading } = this.tread, x = at.wx - wx, z = at.wz - wz, s = Math.sin(heading), c = Math.cos(heading);
    return set(out, x * c - z * s, 0, x * s + z * c);
  }

  // ---- With nothing on its mind ----------------------------------------------------------------------

  /** It sits for a while, and then goes somewhere else about its own place. A hungry one that hunts goes farther, halfway to where it would turn back: it looks for something to eat. `out`: it is a time of day to be about. */
  protected idles(dt: number, out: boolean): void {
    const { tread, habits: { hunts }, n: { roams: usual, leash, stays, walks, turns }, seat: { at: home }, size } = this, roams = this.isHungry && hunts !== null ? (usual + leash) / 2 : usual;
    this.eyes = null;
    this.after = null;
    if (this.goal === null) {
      this.begins('stands');
      this.stays(dt);
      if ((this.sits -= dt) > 0 || !out) return;
      const a = this.roll() * Math.PI * 2, r = roams * Math.sqrt(this.roll()), x = home.wx + Math.cos(a) * r, z = home.wz + Math.sin(a) * r;
      // Not to a hole, or it would go round and round that. It thinks of another place in the next moment.
      if (tread.isHole(x, z)) return;
      this.goal = world(x, z);
      this.walked = 0;
      return;
    }
    this.begins('walks');
    this.wants = walks * size;
    this.walked += dt;
    if (Math.hypot(this.goal.wx - tread.at.wx, this.goal.wz - tread.at.wz) > size && this.walked < LONG_WALK && tread.walks(this.goal, walks * size, turns * 0.4, dt)) return;
    // Who isn't hungry has no reason to go anywhere else.
    this.sits = this.between(stays) * (this.isHungry ? 1 : MEALS.lazes);
    this.stops();
  }

  // ---- Where it has been told to be ------------------------------------------------------------------

  /** It goes to where it is to be, and stands there. False: it is to be nowhere in particular. */
  protected goesAlong(dt: number): boolean {
    const { seat: { serves }, tread, n, act } = this, to = serves?.to ?? null;
    if (serves === undefined || to === null) return false;
    const far = Math.hypot(to.wx - tread.at.wx, to.wz - tread.at.wz);
    if (this.goal !== null) this.stops();
    this.eyes = this.after = null;
    if (far > serves.near * (act === 'walks' ? 1 : SETS_OFF)) {
      this.begins('walks');
      this.wants = serves.pace;
      if (tread.walks(to, this.wants, n.turns, dt)) return true;
    }
    this.begins('stands');
    if (serves.faces !== null) tread.turns(serves.faces, n.steadies, dt);
    this.stays(dt);
    return true;
  }

  /** It is going nowhere any more. */
  protected stops(): void {
    this.goal = null;
    this.tread.forgets();
  }

  /** The next it does for no reason is to walk away from there. */
  protected movesOff(from: WorldPoint): void {
    const { tread: { at: { wx, wz } }, n: { roams } } = this, far = Math.hypot(wx - from.wx, wz - from.wz) || 1;
    this.stops();
    this.goal = world(wx + ((wx - from.wx) / far) * roams, wz + ((wz - from.wz) / far) * roams);
    this.walked = 0;
  }

  // ---- Somebody it was after isn't there any more --------------------------------------------------

  /** She has gone down a hole, or she is no more. */
  protected loses({ place }: Known): void {
    this.gone = place;
    this.lingered = 0;
  }

  /** It stands there, turned to where she was, and after a while it turns back. False: it has lost nobody. */
  protected lingers(dt: number): boolean {
    const { gone, tread, n } = this;
    if (gone === null) return false;
    this.eyes = this.after = null;
    this.begins('watches');
    tread.turns(Math.atan2(gone.wx - tread.at.wx, gone.wz - tread.at.wz), n.turns, dt);
    this.stays(dt);
    if ((this.lingered += dt) < n.lingers) return true;
    this.gone = null;
    this.movesOff(gone);
    return true;
  }

  // ---- What it does to somebody ---------------------------------------------------------------------

  /** Has it the breath for that? If not it is out of breath from now on. */
  protected hasBreath(points: number): boolean {
    if (this.breath * this.seat.stats.stamina >= points) return true;
    this.spent = true;
    return false;
  }

  /** The same, and if it has, so much of it is gone. */
  protected spends(points: number): boolean {
    if (!this.hasBreath(points)) return false;
    this.breath -= points / this.seat.stats.stamina;
    return true;
  }

  /** Out of breath. It stands there and sways until it has enough of it back. True: it still does. */
  protected staggers(dt: number): boolean {
    if (this.spent && this.breath >= this.n.rested) this.spent = false;
    if (!this.spent) return false;
    this.begins('staggers');
    this.stays(dt);
    return true;
  }

  protected attack(id: AttackId): Attack {
    return attackIn(this.make.attacks, id, this.species);
  }

  /** A blow of its has landed on her. `x`, `z`: which way she is thrown, if it throws anybody. */
  protected strikes({ who }: Pick<Known, 'who'>, attack: AttackId, x = 0, z = 0): void {
    const { flung: [aside, up], effects } = this.attack(attack), far = Math.hypot(x, z) || 1;
    this.blows.push({ by: this.seat.name, on: who.name, attack, flung: aside === 0 && up === 0 ? null : v3((x / far) * aside, up, (z / far) * aside), effects });
  }

  /** Has somebody hung on it or stood on it for long enough? Then it shakes itself, if it has the breath. */
  protected isHung(dt: number): boolean {
    if (!this.near.some((k) => this.isOn(k))) return false;
    if ((this.hung -= dt) > 0 || !this.spends(this.attack('shake').costs)) return false;
    this.begins('shakes');
    return true;
  }

  private shakes(dt: number): void {
    if (!this.struck && this.since >= this.n.thrown * this.lasts) {
      this.struck = true;
      this.hung = this.between(this.n.hangs);
      const { at } = this.tread;
      for (const k of this.near) if (this.isOn(k) || this.sweeps(k)) this.strikes(k, 'shake', k.who.at.wx - at.wx, k.who.at.wz - at.wz);
    }
    this.stays(dt);
  }

  /** Is she thrown as well who only stands beside it? */
  protected sweeps(_k: Known): boolean {
    return false;
  }

  // ---- What it says --------------------------------------------------------------------------------------

  private shows(): void {
    const { now, tread, eyes, looks, shown } = this;
    now.at = tread.at;
    now.height = tread.height;
    now.speed = Math.hypot(tread.going.x, tread.going.y, tread.going.z);
    now.act = this.unclaimed && this.act === 'sleeps' ? (this.aloft ? 'hangs' : 'stands') : this.act;
    now.since = this.since;
    now.along = this.lasts > 0 ? Math.min(1, this.since / this.lasts) : 0;
    now.weary = 1 - this.breath;
    const { tells } = this;
    tells.hunger = this.hunger;
    tells.doing = this.served === null ? this.doing : 'eats';
    tells.on = this.served === null ? this.on : null;
    now.looks = eyes === null ? null : set(looks, eyes.who.at.wx, eyes.who.height, eyes.who.at.wz);
    if (this.after === null) {
      this.threat = null;
      return;
    }
    shown.at = tread.at;
    shown.height = tread.height;
    set(shown.going, tread.going.x, tread.going.y, tread.going.z);
    set(shown.wants, tread.forward.x * this.wants, tread.forward.y * this.wants, tread.forward.z * this.wants);
    shown.after = this.after;
    this.threat = shown;
  }
}
