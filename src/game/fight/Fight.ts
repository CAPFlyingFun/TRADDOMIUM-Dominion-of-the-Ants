/**
 * A FIGHT: her jaws against something bigger than she is. For now that is an earthworm, in a world of her own.
 *
 * HOLDING ON AND BITING ARE TWO THINGS (Joshua, 2026-12-26). Both are abilities (`abilities/`): what she wants of them is asked of `cockpit.abilities`, and what
 * came of it is told there. Neither the buttons nor the keys are known here.
 *   HOLDING ON needs no button (Joshua, 2027-01-01; `attach.ts`). Her feet hold by themselves on whatever she climbs. While it throws itself about that wears, and when they slip her jaws try for a hold, which may fail. Then she dangles, and comes off when nothing is left of her
 *   grip (`grip.ts`) or of her stamina, when she hops, and when what she holds is gone. The stick toward the animal brings her back onto her feet.
 *   BITE is one bite, on her feet, on her wings or hanging there, at whatever of it is in reach then. It never holds on. Every bite tires her, and which place it was at is kept.
 * Whoever stands in its way is thrown at once. On a calm one she can walk about, and it takes her along (`Holds.ts`).
 *
 * WHAT THE WORM DOES is `prey.ts`: it throws itself about, and then goes head first into the ground. It digs right before its
 * head and no wider than it is (`tunnel.ts`, `Burrow.ts`), or takes a tunnel that is there already. Its scent leads her in after it. At the end
 * of the tunnel it lies and gets its strength back; left alone there, it digs on and is gone. How fast all that goes is the world's
 * to say (`wormReaction`, `wormWrithing`, `wormEscape`, `wormDigging`). Brought down it stays where it is, and from then on it is
 * something to eat and to cut up (`harvest/`).
 *
 * SHE CAN CALL FOR HELP (Joshua, 2026-12-26: a hatchling is no match for a worm), before she has bitten it as well (`calledAbout`). Grown nestmates come running
 * (`colony/calls.ts`), hang on to it beside her and bite too, and follow it down its tunnel. What they have to know of it is `hunt`.
 *
 * WHICH ONE IT IS, and so how much it can take, follows from its seat and who sits in it (`wild/`): `Earthworm · level 12`. It throws itself about, flees and digs as they all do. One that somebody was at before may still be hurt.
 *
 * IN A ROOM a worm goes by the fight of whoever has bitten it first, on her phone. For everybody else who is at it, it is where that phone has it (`Guest.ts`), and its tunnel is dug here as it is there (`hearsTunnel`). How much is left of an animal, and
 * that it is dead, the host says to all.
 *
 * She fights one at a time. What comes of it the host hears (`fell`, `lives`, `lies`, `digs`): what she learns, what there is to eat, what is left lying and how it is with one that has got away is kept there.
 */
import * as THREE from 'three';
import { local, world, type WorldPoint } from '../../engine/world/coords';
import { toLocal, toWorld } from '../../engine/world/origin';
import { sizeRatio } from '../../engine/creatures/species';
import type { Deed, Target } from '../abilities/deeds';
import { ABILITIES, reachOf, type AbilityId } from '../abilities/table';
import type { AntBody } from '../ants/body';
import { bodyLength } from '../ants/kinds';
import type { AntView, JawWork } from '../ants/AntView';
import { goesOn } from '../ants/air';
import { notesOf, sign, tossed } from '../ants/notes';
import { spend, tire } from '../ants/stamina';
import { cockpit } from '../controls/cockpit';
import { AimRing, TINT } from '../guide/AimRing';
import { NO_GROUND, type GroundDetail } from '../ground/GroundDetail';
import { CombinedSurface, newHit } from '../ground/surface';
import type { Aim } from '../guide/aims';
import type { Carcasses } from '../harvest/Carcasses';
import { packLine } from '../harvest/carcass';
import type { Remains } from '../harvest/contract';
import type { Insects } from '../insects/Insects';
import type { Led } from '../insects/worm/WormView';
import { nameOf as seatOf, WILD } from '../insects/wild';
import { insectIdOf, insectParts, sortOf } from '../life/names';
import type { HomeNest } from '../nest/HomeNest';
import type { WorldLink } from '../net/link';
import { TrailPath } from '../trail/path';
import { BURROW, FIGHT, GRIP, HARVEST, WET_SAND, WORM } from '../settings';
import { copy, set, v3, type Vec3 } from '../vec';
import { stingsLeft } from '../knock/Drowsy';
import { isFedAsleep, prickOf, TORPOR } from '../knock/numbers';
import { isStingId, pickedSting, STING_IDS, stingsOf } from '../knock/stings';
import { calledOf, statsOf } from '../wild/numbers';
import type { Led as LedBy, Mine } from '../net/BeastLine';
import { Burrow } from './Burrow';
import { Guest } from './Guest';
import type { Cause, Fighters, Hunt, Wounded } from './contract';
import { ANCHORS, chanceOf, curlAt, CURLS, FeetHold, lotOf, next, type Attached, type Ground, type Slip } from './attach';
import { costOf, pulls, strain } from './grip';
import { HEARD } from './shares';
import { APART, Holds } from './Holds';
import { skinAt, SURFACES } from './skins';
import { biteOf, canBeFought, HELP, isPrey, Prey, PREY } from './prey';
import { newSeat, Quarries, type Quarry, type Touch } from './quarry';
import { burrowFrom, laying, tunnelOf, wideFor, type BurrowPlan, type TunnelState } from './tunnel';

export interface FightOptions {
  readonly insects: Insects;
  readonly detail: GroundDetail;
  readonly home: HomeNest;
  readonly link: WorldLink;
  readonly scene: THREE.Object3D;
  readonly baseHeight: (at: WorldPoint) => number;
  readonly carcasses: Carcasses;
  /** Those that fight back. Left out or null: there are none. */
  readonly fighters?: Fighters | null;
}

/** Something that holds HER and that her jaws can go for when nobody is before her: a thread of a spider's web, or the silk round her (`webs/`). */
export interface Snag {
  /** x = wx, y = height, z = wz. */
  readonly at: Vec3;
  /** So many points of a bite. */
  readonly bites: (points: number) => void;
}

export interface FightFrame {
  readonly body: AntBody;
  readonly view: AntView;
  /** Her body's length, cm. */
  readonly length: number;
  readonly dt: number;
  /** She can do nothing just now. */
  readonly idle: boolean;
  /** And that only because she has something in her jaws: on her feet she is as ever, but there is no holding on with her jaws. */
  readonly full?: boolean;
  /** What holds her in a web, for jaws that are there, or null: nothing does. */
  readonly snag?: (jaws: Vec3) => Snag | null;
}

/** What the screen shows of the one she fights. */
export interface FoeNow {
  readonly name: string;
  readonly health: number;
  readonly most: number;
  /** Somebody has begun to put it to sleep: how far that is, points, how many more of her stings it takes, and whether it can be won over that way. Left out: nobody has. */
  readonly torpor?: { readonly has: number; readonly most: number; readonly stings: number; readonly tames: boolean };
}

interface Foe {
  readonly id: string;
  /** As the host knows it: its seat, and which of those who ever sat there it is. And as it is called on the screen. */
  readonly name: string;
  readonly generation: number;
  readonly called: string;
  readonly prey: Wounded;
  /** The host has been told that it is dead. */
  isTold: boolean;
  /** A worm, and how it gets away. Null: one that fights back goes where it likes (`hunters/`), or somebody else fights this worm. */
  readonly worm: Fleeing | null;
  /** That worm, on whose phone another player leads it. Left out: it is none. */
  readonly guest?: Guest;
}

/** A worm on its way into the ground. */
interface Fleeing {
  readonly id: string;
  readonly prey: Prey;
  readonly at: { wx: number; wz: number };
  height: number;
  heading: number;
  /** Where its head goes: over the ground to the hole and down to the end of the tunnel. Null: it has none yet (`seeks`), or finds no way in. */
  way: readonly Vec3[] | null;
  seeks: boolean;
  /** How far into the tunnel each of those is, cm: less than 0 before the hole. */
  far: readonly number[];
  /** The place of its way it has come to last, and how far into the tunnel its head is. */
  step: number;
  deep: number;
  /** cm/s, in the last frame. */
  goes: number;
}

const UP: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 });
/** The buttons stay so long once she has turned from what they were for, s, and that is before her within so much of straight on, as a cosine. */
const LINGERS = 0.6, BEFORE = 0.4;
/** How big the ring round the spot is, body lengths. */
const RINGED = 0.3;
/** Seconds after a bite she is still at it, whatever is before her. */
const CALMS = 2;
/** The picture comes after her in this time while it whips her about, s, and in this one when it no longer does. */
const STEADY = 0.22, BACK = 0.14;
/** A bite: seconds her jaws are open before the next one, and her head stays with it after one that isn't followed by another. */
const OPENS = 0.24, STAYS = 0.3;
/** Thrown, she isn't thrown again for so long, s. And with her back so far down she hangs under it. */
const AGAIN = 0.25, UNDER = -0.2;
/** She begins so far off its skin, cm. */
const CLEAR = 0.2;
/** How near they have to be to take hold, body lengths. In a tunnel they look so far ahead, cm. */
const TAKES = 0.7, AHEAD = 2.2;
/** The host is told how far it is dug every so many cm. */
const TELLS = 12;
/** ms of a frame for finding a worm's way through the soil. */
const SEEKS = 2.5;
const stone = newHit(), seat = newSeat(), side = v3();
/** Why she can't just now, for the player. */
const TIRED = 'Out of breath. Rest for a moment';
/** cm. Down in a tunnel there is no room to hang: she trails along it, no lower than so much under her jaws. */
const LOW = 0.1;
/** cm: no nearer over the ground than that she is up on something. */
const UP_ON = 0.05;
const { feet: FEET, dangles: DANGLES } = SURFACES;
/** What weighs most first. */
const WHYS: readonly Cause[] = ['called', 'attacked', 'hers', 'ordered', 'prowls', 'struck'];
/** No more than so many at one animal. */
const MOST = 12;

/** An animal's name, from its number among the insects. One that fights back goes by its name there too. Null: it isn't one that can be fought. */
function nameOf(id: string): string | null {
  return id.startsWith('i:') || sortOf(id) === 'own' ? id : isPrey(id.split(':')[0]) ? seatOf(id) : null;
}

export class Fight {
  readonly burrow: Burrow;
  /** Round the spot her jaws are for. */
  readonly ring = new AimRing(TINT.foe);
  private spot: Touch | null = null;
  /** With nobody before her: there is a thread there, or silk. */
  private snags = false;
  /** Where that is, on its skin. */
  private readonly marked = v3();
  /** What her jaws are at, for `AntView.work`, or null. */
  work: JawWork | null = null;
  private foe: Foe | null = null;
  /** All that can be bitten, worms and whoever fights back, as one. */
  private readonly quarry: Quarry;
  /** One that has just been brought down still stands on the screen, for so many seconds more. */
  private fallen: { readonly name: string; readonly most: number; left: number } | null = null;
  private readonly holds: Holds;
  /** Whoever was thrown off, and seconds until she can take hold again. */
  private readonly dazed = new Map<string, number>();
  /** What there is to say about it, from the last frame. */
  private said = '';
  /** Her last bite: the host may say it can't have been. */
  private last: { readonly foe: Foe; readonly points: number; readonly place: number } | null = null;
  /** How she is on an animal just now (`attach.ts`), which one that is, how well her feet hold there, and how far she has climbed back onto them, 0..1. */
  private is: Attached = 'off';
  private onto: string | null = null;
  private readonly feet = new FeetHold();
  private climbed = 0;
  /** Her feet have slipped: seconds until her jaws have caught hold or not, how wild it was, and which way it threw her, if it did. */
  private slip: { left: number; readonly wild: number; readonly shut: boolean; readonly way: Vec3 | null } | null = null;
  private clock = 0;
  /** Seconds since she stung somebody. */
  private stung = Infinity;
  /** The animal somebody has called about, by its number among the insects. */
  private called: string | null = null;
  /** Those who help: which of them each is, and where she is. */
  private readonly mates = new Map<string, { readonly n: number; body: AntBody }>();
  /** Why anybody goes for it, all there is to it. */
  private readonly whys = new Set<Cause>();
  /** Seconds since that call, for as long as nobody has bitten it. */
  private waited = 0;
  /** Where the player is, for whoever comes to help. */
  private her: AntBody | null = null;
  private since = Infinity;
  /** Seconds since her jaws shut last, and whether there was anything between them. */
  private snap = Infinity;
  private bit = false;
  private thrown = 0;
  private shown: FoeNow | null = null;
  /** Seconds since anything went on at the tunnel. */
  private quiet = Infinity;
  /** Seconds since the last bite, hers or that of somebody who helps her. */
  fought = Infinity;
  private readonly head = new THREE.Matrix4();
  private readonly mouth = v3();
  /** Where her jaws are in it. */
  private readonly bite = v3();
  private readonly bitten = new THREE.Vector3();
  private readonly every = ABILITIES.bite.cooldown ?? 1;
  private readonly jaws = { reach: this.bitten as THREE.Vector3 | null, gape: 0, yaw: 0, roll: 0 };
  /** Where the picture is taken as if she were, while she is whipped about. */
  private readonly calm = v3();
  private shaken = false;
  /** The way in, along its floor, and out again; and the plan it was dug by. */
  private paths: { readonly into: TrailPath; readonly out: TrailPath } | null = null;
  private dug: BurrowPlan | null = null;
  /** As far as the host knows it, cm. */
  private told = 0;
  /** The way that is just being looked for. */
  private search: ReturnType<typeof laying> | null = null;
  private aimed: readonly Aim[] = [];
  /** What `leftIn` was worked out for last. */
  private lookedIn: { readonly at: readonly Remains[] | null; readonly is: boolean } = { at: null, is: false };
  private readonly offCant: () => void;

  constructor(private readonly options: FightOptions) {
    this.burrow = new Burrow(options);
    const { insects: { worms, flies }, fighters = null } = options;
    this.quarry = new Quarries([worms, ...(flies === undefined ? [] : [flies]), ...(fighters === null ? [] : [fighters.quarry])]);
    this.holds = new Holds(this.quarry);
    options.scene.add(this.ring.mesh);
    this.offCant = options.link.onCant((id, words) => this.cant(id, words));
    const { tunnel } = options.link.remains ?? { tunnel: null };
    if (tunnel === null) return;
    // Dug before the game was left.
    this.lay(burrowFrom(tunnel, options.baseHeight));
    this.burrow.prepare(tunnel.dug);
    this.burrow.dig(tunnel.dug);
    this.told = this.burrow.dug;
    this.findPaths();
    this.quiet = 0;
  }

  /** The one she fights, while she is at it. */
  get now(): FoeNow | null {
    return this.shown;
  }

  /** How far her abdomen is bent under her for a sting, 0..1 (`AntView.stings`). */
  get stings(): number {
    return curlAt(this.stung);
  }

  /** Is this one asleep, or does it lie there tamed and wait for somebody to claim it, and doesn't fight either? By its name (`knock/`). */
  private sleeps(name: string): boolean {
    const { link } = this.options;
    return link.drowsy.isUnclaimed(name) || link.drowsy.depth(name, link.worldMs(), link.settings.now) === 2;
  }

  /** It was to be put to sleep, and is: nobody who helps has anything more to do with it. */
  private isLeft(name: string): boolean {
    const { link } = this.options;
    return link.drowsy.size > 0 && link.drowsy.isKnocked(name, link.worldMs()) && this.sleeps(name);
  }

  /** The hole of a worm, for whoever smells it (`senses/`): the way in along its floor, how far that is dug, cm, and how fresh it is, 0..1. Null: there is none. */
  get hole(): { readonly into: TrailPath; readonly dug: number; readonly fresh: number } | null {
    const { burrow, paths, quiet } = this;
    return paths === null || !burrow.open ? null : { into: paths.into, dug: burrow.dug, fresh: Math.max(0, 1 - quiet / BURROW.falls) };
  }

  /** She is at it, or after it: nothing else is worth showing her. */
  get busy(): boolean {
    const { foe } = this;
    return foe !== null && foe.prey.mood !== 'dead' && foe.prey.unhurt < FIGHT.busy;
  }

  /** She has one before her, or a thread to bite through, holds on to one, or has only just bitten one: Bite is for that, and the pill for nothing else that lies about. */
  get targets(): boolean {
    return this.spot !== null || this.snags || this.hangs || this.fought < CALMS;
  }

  /** Whom a bite would be for, if she doesn't hold on to anybody, by its name. Null: nobody is before her. */
  get facing(): string | null {
    return this.spot === null ? null : nameOf(this.spot.id);
  }

  /** How she is on an animal, and which one, by name. For whoever draws her, and for everybody else (`control/Stands.ts`). */
  get attached(): { readonly is: Attached; readonly on: string | null } {
    return { is: this.is, on: this.is === 'off' || this.onto === null ? null : nameOf(this.onto) };
  }

  /** Dangling: where her jaws are, and which way she faced when her feet slipped. Null: she doesn't. */
  get dangling(): { readonly at: WorldPoint; readonly height: number; readonly forward: Vec3 } | null {
    const { bite } = this, face = this.is === 'jaws' ? this.holds.facedAt(this.options.link.me, v3()) : null;
    return face === null ? null : { at: world(bite.x, bite.z), height: bite.y, forward: face };
  }

  /** She holds on to it by her jaws. */
  get hangs(): boolean {
    return this.holds.at(this.options.link.me) !== undefined;
  }

  /** One of them lies right beside her, alive or dead, or she is on it. */
  isBeside(body: { readonly at: WorldPoint; readonly height: number }): boolean {
    return this.options.insects.worms.gapTo(body.at, body.height) < FIGHT.beside;
  }

  // ---- Her --------------------------------------------------------------------------

  /** She dangles by her jaws: she goes where it goes, and nowhere by herself. False: she is on her own feet, and has been taken along by what she stands on. `push`: which way over the ground the stick points, or null; true: she goes by herself, and wants back onto it. */
  carry(body: AntBody, dt: number, push: Vec3 | true | null = null): boolean {
    const { holds, options: { link: { me } } } = this;
    if (holds.at(me) === undefined) {
      holds.ride(me, body, dt);
      return false;
    }
    if (!this.hang(me, body, dt)) return false;
    this.clock += dt;
    const calm = 1 - DANGLES.wild * pulls(this.wildOf(this.onto));
    this.climbed = Math.min(1, Math.max(0, this.climbed + ((this.isToward(body, push) ? calm : -1) * dt) / DANGLES.climbs));
    if (this.climbed < 1) return true;
    // Her feet are on it again, and her jaws open.
    const hold = holds.at(me), held = hold?.id ?? '', place = hold?.place ?? 0;
    if (!holds.climbs(me, body)) return true;
    this.tellHost(me, 'grip', 'ends', held, place);
    cockpit.abilities.ends('grip');
    this.turns('climbs');
    this.feet.left = FEET.again;
    return false;
  }

  /** Does the stick point at what she dangles from, at the very spot or at the middle of it? */
  private isToward(body: AntBody, push: Vec3 | true | null): boolean {
    if (push === true) return true;
    const n = push === null ? null : this.holds.outAt(this.options.link.me, side);
    if (push === null || n === null) return false;
    const flat = Math.hypot(n.x, n.z);
    if (flat < DANGLES.under || -(push.x * n.x + push.z * n.z) / flat > DANGLES.toward) return true;
    const mid = this.options.fighters?.middleOf?.(this.onto ?? '') ?? null, x = (mid?.x ?? 0) - body.at.wx, z = (mid?.z ?? 0) - body.at.wz;
    return mid !== null && push.x * x + push.z * z > DANGLES.toward * Math.hypot(x, z);
  }

  /** Hop, or wings, while she dangles: her jaws open. With nothing under her feet that is no leap, and she falls, as fast as it took her along (Joshua, 2027-01-01). */
  drops(body: AntBody): void {
    const { me } = this.options.link;
    if (this.holds.at(me) === undefined) return;
    this.comesOff(me);
    this.falls(body);
  }

  /** She has hopped off what she stood on. The hop is as ever, and how fast that went is hers as well. */
  hops(body: AntBody): void {
    if (this.is === 'off') return;
    this.turns('leaves');
    this.slip = null;
    goesOn(body, notesOf(body), this.holds.goes(this.options.link.me));
  }

  /** Her jaws are open, and there is nothing under her feet. */
  private falls(body: AntBody): void {
    this.turns('leaves');
    set(body.velocity, 0, 0, 0);
    tossed(body);
    const notes = notesOf(body);
    notes.hop.on = false;
    goesOn(body, notes, this.holds.goes(this.options.link.me));
    sign(body, notes);
  }

  private turns(turn: Parameters<typeof next>[1]): void {
    this.is = next(this.is, turn);
  }

  /** How wild that one is just now, and how big, by its id. */
  private wildOf(id: string | null): number {
    const { foe, options: { fighters, insects } } = this;
    if (id === null) return 0;
    return foe?.id === id ? foe.prey.wild : fighters?.prey(id)?.wild ?? insects.worms.led.get(id)?.wild ?? 0;
  }

  private groundOf(id: string, place: number): Ground {
    const { foe, options: { fighters, link } } = this, name = nameOf(id) ?? '';
    return { skin: skinAt(insectParts(name)?.species ?? '', place), wild: this.wildOf(id), size: (foe?.id === id ? foe.prey : fighters?.prey(id))?.size ?? link.wild.who(name, link.settings.now)?.size ?? 1 };
  }

  /** Is she up on it, and not on the ground right beside it? */
  private isUpOn({ at, height, up }: AntBody): boolean {
    return up.y < 0.7 || height - this.options.detail.heightAt(at) > UP_ON;
  }

  /** Once a frame, when it is known what she stands on: whether her feet hold there. On a calm animal they do, and on one that is somebody's own always. */
  private treads(body: AntBody, { dt, full = false, idle }: FightFrame): void {
    const { holds, feet, options: { link: { me, settings: { now } } } } = this, on = holds.under(me), place = holds.placeUnder(me);
    if (this.slip !== null) {
      this.slip.left -= dt;
      if (this.slip.left > 0 && on !== null) return;
      return this.catches(body, full, this.slip);
    }
    // What she dangled from is dead or gone, or she has been put somewhere else.
    if (this.is === 'jaws' && holds.at(me) === undefined) return body.mode === 'surface' ? this.falls(body) : this.turns('leaves');
    if (on === null || place === null) {
      if (this.is !== 'jaws') this.turns('leaves');
      feet.left = Math.min(1, feet.left + dt / FEET.back);
      return;
    }
    if (on !== this.onto) feet.left = 1;
    this.onto = on;
    this.turns('stands');
    if (this.is === 'both' && this.stung > ANCHORS * 2 + CURLS) this.turns('opens');
    const ground = this.groundOf(on, place);
    // While she can do nothing at all she is somewhere else, or dead.
    if ((idle && !full) || sortOf(on) === 'own' || !this.isUpOn(body)) return void (feet.left = Math.min(1, feet.left + dt / FEET.back));
    feet.step(body, body.stamina, ground, now, dt);
    if (feet.isGone) this.slides(ground.wild, null);
  }

  /** Her feet have lost it. `way`: it has thrown her, so fast. */
  private slides(wild: number, way: Vec3 | null): void {
    if (this.slip !== null) return;
    this.slip = { left: FEET.slides, wild: Math.round(Math.min(1, wild) * 100) / 100, shut: this.is === 'both', way };
    this.turns('slips');
  }

  /** And now her jaws try for it, by themselves. Whether they catch hold is a lot that the host draws as well. With something in them already there is no trying, and she keeps that. */
  private catches(body: AntBody, full: boolean, { wild, shut, way }: NonNullable<Fight['slip']>): void {
    const { holds, options: { link } } = this, { me, settings: { now } } = link, id = this.onto ?? '', name = nameOf(id) ?? '', kind = insectParts(name)?.species ?? '';
    this.slip = null;
    const has = full || this.dazed.has(me) || body.stamina < (ABILITIES.grip.needs ?? 0) ? null : holds.catches(me, reachOf('bite', bodyLength(body, now))), slip: Slip = { at: Math.round(link.worldMs()), wild, shut };
    if (has !== null && lotOf(me, name, slip.at) < chanceOf(body, skinAt(kind, has.place), slip, now)) {
      has.does();
      this.turns('catches');
      this.climbed = 0;
      cockpit.abilities.did('grip', { goesOn: true });
      this.tellHost(me, 'grip', 'does', id, has.place, body.stamina, slip);
      this.fought = 0;
      this.said = 'Your jaws caught hold! Push toward it to climb back up';
      return;
    }
    this.turns('misses');
    this.said = full ? 'It shook you off. Your jaws were full' : 'It shook you off!';
    this.dazed.set(me, GRIP.dazed);
    if (way === null) return this.throwOff(body);
    copy(body.velocity, way);
    body.repose = 'up';
    tossed(body);
    this.thrown = AGAIN;
  }

  /** Somebody hangs on it for another moment. False: she doesn't any more. */
  private hang(who: string, body: AntBody, dt: number): boolean {
    const { holds, foe, options: { link: { me, settings: { now } }, detail } } = this, hold = holds.at(who), hers = who === me;
    if (hold === undefined || dt <= 0) return hold !== undefined;
    if (!(hers ? holds.dangles(who, body, dt, { long: bodyLength(body, now), floor: this.burrow.hasIn(body) ? this.bite.y - LOW : detail.heightAt(body.at), climbs: this.climbed, clock: this.clock }, this.bite) : holds.carry(who, body, dt))) {
      this.comesOff(who, 'You lost your hold');
      if (hers) this.falls(body);
      return false;
    }
    const prey = foe?.id === hold.id ? foe.prey : null, wild = hers ? this.wildOf(hold.id) : prey?.wild ?? 0;
    hold.grip.step(body, body.stamina, { wild, size: hers ? this.groundOf(hold.id, hold.place).size : prey?.size ?? 1 }, now, dt);
    if (hers) {
      strain(body, now, dt);
      cockpit.abilities.lasts('grip', hold.grip.left);
    } else if (costOf(wild, now) > 0) spend(body, costOf(wild, now) * dt);
    else tire(body, 0, now, dt);
    const slips = hold.grip.left <= 0;
    if (!slips && !(hers && body.stamina <= 0)) return true;
    this.comesOff(who, slips ? 'It shook you off!' : 'Out of breath. You had to let go');
    if (slips) this.dazed.set(who, GRIP.dazed);
    if (slips || wild >= FIGHT.throws) this.throwOff(body);
    else if (hers) this.falls(body);
    return false;
  }

  /** She holds on no longer. `words`: it wasn't her wish. */
  private comesOff(who: string, words = ''): void {
    const { holds, options: { link } } = this, hold = holds.at(who);
    if (hold === undefined) return;
    holds.letGo(who);
    this.tellHost(who, 'grip', 'ends', hold.id, hold.place);
    if (who !== link.me) return;
    cockpit.abilities.ends('grip', words !== '');
    this.said = words;
  }

  /** What anybody does with her jaws the host has to know, and to check. */
  private tellHost(who: string, id: AbilityId, does: Deed, animal: string, place: number, stamina = 1, slip?: Slip): void {
    const { link } = this.options, on = nameOf(animal);
    let target: Target | null = null;
    if (on !== null && does !== 'ends' && this.quarry.seatOf(animal, place, seat)) target = { on, place, at: [seat.at.x, seat.at.y, seat.at.z].map((v) => Math.round(v * 100) / 100) as unknown as Target['at'] };
    const ask = { ask: 'ability' as const, id, does, target, stamina, ...(slip === undefined ? {} : { slip }) };
    if (who === link.me) link.ask(ask);
    else link.mates.ask(who, ask);
  }

  /** The host says it can't have been so. */
  private cant(id: AbilityId, words: string): void {
    const { last, options: { link: { me } } } = this;
    // The lot came out otherwise there, or she has no breath left by its book: she falls.
    if (id === 'grip' && this.holds.at(me) !== undefined && this.her !== null) {
      this.comesOff(me, words);
      this.dazed.set(me, GRIP.dazed);
      this.falls(this.her);
    }
    if ((id !== 'bite' && !isStingId(id)) || last === null) return;
    last.foe.prey.unbite(last.points, last.place);
    this.last = null;
    this.said = words;
  }

  /** Whom the camera follows: herself, or, while she is whipped about, somebody who takes it more calmly. */
  steady(body: AntBody, dt: number): AntBody {
    const { calm } = this, held = this.holds.at(this.options.link.me) !== undefined;
    if (!held && !this.shaken) return body;
    if (!this.shaken || Math.hypot(calm.x - body.at.wx, calm.y - body.height, calm.z - body.at.wz) > 12) set(calm, body.at.wx, body.height, body.at.wz);
    this.shaken = true;
    const k = 1 - Math.exp(-dt / (held ? STEADY : BACK));
    set(calm, calm.x + (body.at.wx - calm.x) * k, calm.y + (body.height - calm.y) * k, calm.z + (body.at.wz - calm.z) * k);
    if (!held && Math.hypot(calm.x - body.at.wx, calm.y - body.height, calm.z - body.at.wz) < 0.01) {
      this.shaken = false;
      return body;
    }
    // Up is the sky for it, as for somebody in the air.
    return { ...body, at: world(calm.x, calm.z), height: calm.y, up: held ? UP : body.up, mode: held ? 'air' : body.mode };
  }

  /** Once a frame, before the insects move. Returns what there is to say, or ''. */
  update(frame: FightFrame): string {
    const { body, view, length, dt, idle, snag: held } = frame;
    const { holds, quarry, options: { link: { me } } } = this, { abilities } = cockpit;
    this.her = body;
    this.snap += dt;
    this.thrown -= dt;
    this.quiet += dt;
    this.fought += dt;
    this.stung += dt;
    for (const [who, left] of this.dazed) {
      if (left > dt) this.dazed.set(who, left - dt);
      else this.dazed.delete(who);
    }
    if (view.mouth(this.head)) {
      const { elements: e } = this.head, at = toWorld(local(e[12], e[14]));
      set(this.mouth, at.wx, e[13], at.wz);
    }
    const hold = holds.at(me), reach = reachOf('bite', length), only = hold?.id ?? this.pointedAt();
    // What is dead is no foe any more: it is food.
    const alive = (t: Touch | null): Touch | null => (t !== null && t.id === this.foe?.id && this.foe.prey.mood === 'dead' ? null : t);
    const before = idle ? null : alive(quarry.touch(world(this.mouth.x, this.mouth.z), this.mouth.y, FIGHT.aims, only));
    const touch = idle ? null : before !== null && before.gap < reach ? before : alive(quarry.touch(body.at, body.height, reach));
    this.since = hold !== undefined || touch !== null || this.busy || (before !== null && this.isBefore(body, before)) ? 0 : this.since + dt;
    // With nobody in reach of her jaws they are for whatever holds her.
    const snag = idle || touch !== null || hold !== undefined ? null : held?.(this.mouth) ?? null;
    this.snags = snag !== null;
    const shown = !idle && this.since < LINGERS, near = touch !== null || hold !== undefined;
    abilities.offer('bite', shown || snag !== null, near || snag !== null);
    for (const id of stingsOf(body.speciesId)) abilities.offer(id, shown, near);
    // Hanging on it she is at it.
    this.spot = hold !== undefined ? null : touch ?? (before !== null && this.isBefore(body, before) ? before : null);
    if (hold !== undefined) this.fought = 0;
    if (idle) {
      this.letGo(me, body);
      abilities.still('bite');
      for (const id of stingsOf(body.speciesId)) abilities.still(id);
    } else {
      const bite = abilities.wish('bite');
      if (bite === 'does' && snag !== null) this.nips(body, snag);
      else if (bite === 'does') this.bites(body, holds.at(me) ?? touch);
      else if (bite === 'fails' && abilities.why('bite') === 'tired') this.said = holds.at(me) === undefined ? TIRED : 'Too tired to bite. You can still hold on';
    }
    // Her signature sting and her second one, each on its own button or slot: whichever she presses is the one that lands.
    if (!idle) for (const id of stingsOf(body.speciesId)) {
      const sting = abilities.wish(id);
      if (sting === 'does') this.pricks(body, holds.at(me) ?? touch, id);
      else if (sting === 'fails' && abilities.why(id) === 'tired') this.said = TIRED;
    }
    this.step(dt, body);
    if (holds.at(me) === undefined) {
      this.toss(body, dt);
      holds.stand(me, body);
      // It is dead, or gone.
      abilities.ends('grip');
    }
    this.treads(body, frame);
    this.gnaw(length, touch, snag);
    this.tell();
    const { said } = this;
    this.said = '';
    return said;
  }

  /** Of several that her jaws could go for, the one the crosshair is on (`aim/contract.ts`). Null: whichever is nearest. */
  private pointedAt(): string | null {
    const { mouth, quarry } = this, { on } = cockpit.sees, id = on?.sort === 'insect' ? this.idOf(on.name) : null;
    return id !== null && quarry.touch(world(mouth.x, mouth.z), mouth.y, FIGHT.aims, id) !== null ? id : null;
  }

  /** Is that before her, the way she faces? */
  private isBefore({ at, height, forward }: AntBody, { id, place }: Touch): boolean {
    if (!this.quarry.seatOf(id, place, seat)) return false;
    const x = seat.at.x - at.wx, y = seat.at.y - height, z = seat.at.z - at.wz;
    return x * forward.x + y * forward.y + z * forward.z > BEFORE * Math.hypot(x, y, z);
  }

  private letGo(who: string, body: AntBody): void {
    const hold = this.holds.at(who), { foe } = this;
    if (hold === undefined) return;
    this.comesOff(who);
    if (foe?.id === hold.id && foe.prey.wild >= FIGHT.throws) this.throwOff(body);
    else if (who === this.options.link.me) this.falls(body);
  }

  /** She is thrown that way. Hanging under it she only drops: up would be into it again. */
  private fling(body: AntBody, way: Vec3): void {
    const far = Math.hypot(way.x, way.z) || 1, [aside, up] = FIGHT.flung;
    set(body.velocity, (way.x / far) * aside, body.up.y < UNDER ? 0 : up, (way.z / far) * aside);
    body.mode = 'air';
    if (body === this.her) this.thrown = AGAIN;
  }

  /** Whoever hung on it a moment ago. */
  private throwOff(body: AntBody): void {
    const { up } = body;
    // Down in its tunnel there is soil that near.
    if (!this.burrow.hasIn(body)) {
      body.at = world(body.at.wx + up.x * CLEAR, body.at.wz + up.z * CLEAR);
      body.height += up.y * CLEAR;
    }
    this.fling(body, up);
  }

  /** Whoever is in the way of a worm that throws itself about, or stands on it with nothing to hold on by, is thrown: away from it, or off to one side when she is right on top. Whom one that fights back throws, and when, its mind says (`struck`). */
  private toss(body: AntBody, dt: number): void {
    const { foe, quarry } = this;
    // Up on it her own feet have a say in it (`treads`).
    if (body === this.her && this.is !== 'off' && this.onto === foe?.id && this.isUpOn(body)) return;
    if (foe === null || (foe.worm === null && foe.guest === undefined) || body.mode !== 'surface' || (body === this.her && this.thrown > 0) || dt <= 0 || foe.prey.mood !== 'thrashes' || foe.prey.wild < FIGHT.throws) return;
    const touch = quarry.touch(body.at, body.height, 0.12, foe.id);
    if (touch === null || !quarry.seatOf(foe.id, touch.place, seat)) return;
    const x = body.at.wx - seat.at.x, z = body.at.wz - seat.at.z, way = Math.hypot(x, z) > 0.3 * seat.r ? v3(x, 0, z) : v3(seat.x.x, 0, seat.x.z), far = Math.hypot(way.x, way.z) || 1, off = Math.max(0, CLEAR - touch.gap);
    // Touching it she would be standing on it again at once.
    body.at = world(body.at.wx + (way.x / far) * off, body.at.wz + (way.z / far) * off);
    this.fling(body, way);
  }

  /** Her jaws shut, on this place of it or on nothing. */
  private bites(body: AntBody, spot: { readonly id: string; readonly place: number } | null): void {
    const { abilities } = cockpit, { link: { me } } = this.options, foe = spot !== null && (this.foe?.id === spot.id || this.meet(spot.id)) ? this.foe : null;
    this.snap = 0;
    this.bit = foe !== null;
    abilities.did('bite', { landed: this.bit });
    if (foe === null || spot === null) return;
    this.whys.add('hers');
    this.quiet = 0;
    if (this.quarry.seatOf(spot.id, spot.place, seat) && this.holds.at(me) === undefined) copy(this.bite, seat.at);
    this.tellHost(me, 'bite', 'does', spot.id, spot.place, body.stamina);
    spend(body, ABILITIES.bite.stamina ?? 0);
    this.last = { foe, points: biteOf(body), place: spot.place };
    this.wound(foe, this.last.points, spot.place, me);
  }

  /** She bends her abdomen under her and stings it. That hardly hurts, and its venom puts it to sleep: how far that is the host says (`knock/`). */
  private pricks(body: AntBody, spot: { readonly id: string; readonly place: number } | null, id: AbilityId): void {
    const { abilities } = cockpit, { link: { me } } = this.options, foe = spot !== null && (this.foe?.id === spot.id || this.meet(spot.id)) ? this.foe : null;
    if (foe === null || spot === null) {
      abilities.fails(id, 'far');
      return;
    }
    abilities.did(id);
    this.stung = 0;
    // Her feet are set, and her jaws close for it. Dangling they are in it already, and stay there when she is done.
    this.turns('shuts');
    if (this.holds.at(me) === undefined && this.quarry.seatOf(spot.id, spot.place, seat)) copy(this.bite, seat.at);
    this.whys.add('hers');
    this.quiet = 0;
    this.tellHost(me, id, 'does', spot.id, spot.place, body.stamina);
    spend(body, ABILITIES[id].stamina ?? 0);
    this.last = { foe, points: prickOf(body, id), place: spot.place };
    this.wound(foe, this.last.points, spot.place, me);
  }

  /** Her jaws shut on what holds her. That is nobody's business but the web's. */
  private nips(body: AntBody, { at, bites }: Snag): void {
    this.snap = 0;
    this.bit = true;
    cockpit.abilities.did('bite');
    copy(this.bite, at);
    spend(body, ABILITIES.bite.stamina ?? 0);
    bites(biteOf(body));
  }

  /** Her bite, or that of somebody who helps her. When nothing is left of it the host is told, whoever did the last one, and says what that was worth to her (`merit/`). */
  private wound(foe: Foe, points: number, place: number, who: string): void {
    const { prey } = foe;
    if (prey.health <= 0) return;
    this.fought = 0;
    prey.bite(points, place, who);
    if (prey.health <= 0) this.brings(foe);
  }

  /** Nothing is left of it: the host is told, once. */
  private brings(foe: Foe): void {
    foe.isTold = true;
    this.holds.clear();
    this.options.link.ask({ ask: 'fell', prey: foe.name, generation: foe.generation });
  }

  /** One that belongs to her has struck this animal (`hunters/`): from then on it is her fight, and what is left of it lies there for her. `points`: what a worm feels of it. Whoever fights back has felt it by itself. */
  helped(name: string, points: number, by: string): void {
    const id = this.idOf(name), { target } = this;
    if (id === null || (target !== null && target !== id) || (this.foe?.id !== id && !this.meet(id))) return;
    if (points > 0) this.wound(this.foe as Foe, points, 1, by);
  }

  /** Is this the one she is at? By its name. */
  isAt(name: string): boolean {
    return this.foe?.name === name;
  }

  /** One that fights back has struck somebody (`hunters/`): she is thrown so fast, cm/s, off whatever she held on to, or (null) she stays where she is. What that costs her is the host's to say. */
  struck(who: string, body: AntBody, flung: Vec3 | null, by: string | null = null): void {
    const { me, settings: { now } } = this.options.link, { feet } = this;
    if (who === me) this.fought = 0;
    if (flung === null) return;
    // It is the one she has her feet on, and shakes itself: that is one hard jolt for them, and not the end yet.
    const on = who === me && body.mode === 'surface' && this.holds.at(me) === undefined && by !== null && this.onto !== null && nameOf(this.onto) === by && this.holds.under(me) === this.onto ? this.onto : null;
    if (on !== null && this.isUpOn(body)) {
      const ground = this.groundOf(on, this.holds.placeUnder(me) ?? 0);
      feet.jolt(body, body.stamina, ground, now);
      if (feet.isGone) this.slides(ground.wild, { ...flung });
      return;
    }
    if (who === me) this.slip = null;
    if (this.holds.at(who) !== undefined) {
      this.comesOff(who, 'It threw you off!');
      this.dazed.set(who, GRIP.dazed);
    }
    copy(body.velocity, flung);
    body.repose = 'up';
    tossed(body);
    if (who === me) {
      this.turns('leaves');
      this.thrown = AGAIN;
    }
  }

  /** A spider has thrown silk round her: she can't hold on to anything any more, and not again for a moment. */
  wrapped(who: string): void {
    if (this.holds.at(who) === undefined) return;
    this.comesOff(who, 'Silk round you! You had to let go');
    this.dazed.set(who, GRIP.dazed);
  }

  /** The animal her jaws are in, and the one she stands on, by name, or null. */
  readonly hangsOn = (who: string): string | null => {
    const hold = this.holds.at(who);
    return hold === undefined ? null : nameOf(hold.id);
  };

  readonly standsOn = (who: string): string | null => {
    const on = this.holds.under(who);
    return on === null ? null : nameOf(on);
  };

  // ---- Nestmates ----------------------------------------------------------------------

  private get alive(): boolean {
    return this.foe !== null && this.foe.prey.mood !== 'dead' && this.foe.prey.mood !== 'away' && !this.isLeft(this.foe.name);
  }

  /**
   * Somebody has called about this one, by name, or has been told to go for it, though nobody may have bitten it yet: whoever comes need not wait for that. '' or one
   * that isn't here: only what she fights counts. False: there is no going for that one, or there is another they are at.
   */
  calledAbout(name: string, why: Exclude<Cause, 'hers'> = 'called'): boolean {
    const parts = insectParts(name), id = this.idOf(name) ?? '', { target } = this;
    if (this.alive || (target !== null && (name === '' || why === 'prowls' || why === 'struck'))) {
      if (name !== '' && target !== id) return false;
      this.whys.add(why);
      return true;
    }
    // What lies dead nobody goes for, nor what was put to sleep.
    if (!canBeFought(parts?.species ?? '') || !this.isAbout(id) || this.isLeft(name)) return false;
    if (target !== id) this.whys.clear();
    this.whys.add(why);
    this.called = id;
    this.waited = 0;
    return true;
  }

  /** What one of that name goes by here: those that fight back by the name itself. Null: that is no animal's name. */
  private idOf(name: string): string | null {
    return this.options.fighters?.prey(name) != null ? name : insectIdOf(name);
  }

  /** It is here, and alive. */
  private isAbout(id: string): boolean {
    const { insects, fighters } = this.options, prey = fighters?.prey(id) ?? null;
    return prey !== null ? prey.mood !== 'dead' : insects.find(id) !== null && (insects.worms.led.get(id)?.limp !== true || this.sleeps(nameOf(id) ?? ''));
  }

  /** The name of the one that is being fought, or ''. Nobody can go for another meanwhile. */
  get foeName(): string {
    return this.alive ? (this.foe as Foe).name : '';
  }

  /** The one there is something to be done about: the one she fights, or the one somebody has called about. */
  private get target(): string | null {
    return this.alive ? (this.foe as Foe).id : this.called;
  }

  /** What whoever comes to help is told, while there is something to bite. */
  get hunt(): Hunt | null {
    return this.target === null ? null : this.orders;
  }

  private numberOf(who: string, body: AntBody): number {
    const was = this.mates.get(who);
    if (was !== undefined) {
      was.body = body;
      return was.n;
    }
    const taken = new Set([...this.mates.values()].map((m) => m.n));
    let n = 0;
    while (taken.has(n)) n += 1;
    this.mates.set(who, { n, body });
    return n;
  }

  private readonly orders: Hunt = ((fight: Fight): Hunt => ({
    get prey() {
      return nameOf(fight.target ?? '') ?? '';
    },
    get why() {
      return WHYS.find((why) => fight.whys.has(why)) ?? 'hers';
    },
    get most() {
      return Math.min(MOST, Math.floor(fight.quarry.placesOf(fight.target ?? '') / APART));
    },
    cling: (body, who, length, dt) => fight.cling(body, who, length, dt),
    toward: (body, who) => fight.toward(body, who),
    leave: (who) => {
      fight.comesOff(who);
      fight.mates.delete(who);
    },
  }))(this);

  private cling(body: AntBody, who: string, length: number, dt: number): boolean {
    const { holds, quarry, target: id, options: { link } } = this;
    this.numberOf(who, body);
    if (id === null || body.mode === 'air' || this.dazed.has(who)) return false;
    if (holds.at(who)?.id !== id) {
      const touch = quarry.touch(body.at, body.height, TAKES * length, id);
      if (touch === null) return false;
      if (!holds.isFree(touch, who) || holds.take(who, id, touch.place, body, HELP.every * 0.5) === null) {
        this.toss(body, dt);
        return false;
      }
      this.tellHost(who, 'grip', 'does', id, touch.place);
    }
    if (!this.hang(who, body, dt)) return false;
    const hold = holds.at(who);
    if (hold === undefined || (hold.wait -= dt) > 0) return true;
    hold.wait = HELP.every;
    // She may be the first who bites it.
    if (this.foe?.id === id || this.meet(id)) this.wound(this.foe as Foe, biteOf(body) * HELP.share * (link.drowsy.isKnocked((this.foe as Foe).name, link.worldMs()) ? TORPOR.help.hurts : 1), hold.place, who);
    return true;
  }

  private toward(body: AntBody, who: string): Vec3 | null {
    const { target, burrow, paths, quarry, options: { insects: { worms }, detail } } = this, n = this.numberOf(who, body), worm = target === null ? null : worms.jointsOf(target);
    // Each to a part of it of her own, as far from the others' as can be, however many there are.
    const share = (0.3 + n * 0.618) % 1;
    if (worm === null) return target !== null && quarry.seatOf(target, 1 + Math.floor(share * (quarry.placesOf(target) - 2)), seat) ? v3(seat.at.x, seat.at.y, seat.at.z) : null;
    const i = 1 + Math.round((0.06 + 0.88 * share) * (worm.x.length - 3)), there = v3(worm.x[i], worm.y[i], worm.z[i]), { nest } = burrow;
    // What of it is still outside she can get at from there.
    if (nest === null || paths === null || !burrow.open || !burrow.holds(world(there.x, there.z), there.y)) return there;
    if (!burrow.hasIn(body) && burrow.off(body.at) > burrow.wide) return v3(nest.at.wx, detail.heightAt(nest.at), nest.at.wz);
    if (Math.hypot(there.x - body.at.wx, there.y - body.height, there.z - body.at.wz) < 2 * AHEAD) return there;
    const s = paths.into.spotAt(paths.into.nearest(body, 0, true, Infinity).along + AHEAD);
    return s === null ? there : v3(s.at.x, s.at.y, s.at.z);
  }

  /** Her head goes to it and her jaws open and shut: on what she holds on to, on what she bites, and wide open while she tries to take hold. */
  private gnaw(length: number, touch: Touch | null, snag: Snag | null): void {
    const { abilities } = cockpit, { every, bite } = this, hangs = this.hangs, stings = this.stung < ANCHORS * 2 + CURLS, { down, near, left } = abilities.now('bite'), again = down && near && left < OPENS;
    if (!hangs && !stings && !again && this.snap > STAYS) {
      this.work = null;
      return;
    }
    if (!hangs && !stings && again && touch !== null && this.quarry.seatOf(touch.id, touch.place, seat)) copy(bite, seat.at);
    // She dangles, and it with her.
    else if (snag !== null) copy(bite, snag.at);
    // For a sting they are open as they come and as they go, and shut on it in between.
    const at = hangs || stings || again || this.bit, open = stings && !hangs ? Math.max(0, 1 - this.stung / ANCHORS, (this.stung - CURLS - ANCHORS) / ANCHORS) : again ? 1 - left / OPENS : Math.max(0, 1 - (this.snap / every) * 5);
    if (at) {
      const { lx, lz } = toLocal(world(bite.x, bite.z));
      this.bitten.set(lx, bite.y, lz);
    }
    this.jaws.reach = at ? this.bitten : null;
    this.jaws.gape = length * (0.03 + 0.11 * open);
    this.work = this.jaws;
  }

  // ---- It ---------------------------------------------------------------------------

  /** Bitten for the first time. False: there is nothing to fight. */
  private meet(id: string): boolean {
    const { insects, link, fighters = null } = this.options, name = nameOf(id), who = name === null ? null : link.wild.who(name, link.settings.now), fighter = fighters?.prey(id) ?? null, c = fighter === null ? insects.find(id) : null;
    if (name === null || who === null || (fighter === null && c === null)) return false;
    const { generation } = who, called = calledOf(who);
    if (fighter !== null) {
      if (fighter.mood === 'dead') return false;
      this.begins(id, { id, name, generation, called, prey: fighter, isTold: false, worm: null });
      return true;
    }
    // The seat can be somebody else's since the last frame, and the one she sees is only still there until the next.
    if (c === null || generation !== c.generation || !isPrey(c.species)) return false;
    const size = sizeRatio(c, WILD[c.species as keyof typeof WILD]), prey = new Prey(PREY[c.species], size, c.phase, statsOf(who).health, link.wild.leftOf(name, link.worldMs()));
    if (this.elsewhere(name)?.wants === true) {
      const guest = this.guestAt(name, size, prey.most);
      this.begins(id, { id, name, generation, called, prey: guest, isTold: false, worm: null, guest });
      return true;
    }
    prey.isShared = this.isRoom;
    link.beasts?.claims(name);
    // One that fell asleep on its way down is in its tunnel still.
    const worm: Fleeing = { id, prey, at: { wx: c.at.wx, wz: c.at.wz }, height: c.height, heading: c.heading, way: null, far: [], seeks: false, step: 0, deep: insects.worms.led.get(id)?.tunnel === true ? 0 : -Infinity, goes: 0 };
    this.begins(id, { id, name, generation, called, prey, isTold: false, worm });
    this.plan(worm);
    return true;
  }

  // ---- In a room (`net/BeastLine.ts`) ---------------------------------------------------

  private get isRoom(): boolean {
    return this.options.link.beasts?.isShared === true;
  }

  /** This one as another phone has it, or null: none does. */
  private elsewhere(name: string): LedBy | null {
    return this.options.link.beasts?.of(name) ?? null;
  }

  private guestAt(name: string, size: number, most: number): Guest {
    const { link } = this.options;
    return new Guest(size, most, () => this.elsewhere(name), () => (link.wild.isIn(name, link.worldMs()) ? link.wild.leftOf(name, link.worldMs()) : 0));
  }

  /** Somebody else has bitten it on her phone, and here it feels that. */
  hears(on: string): void {
    const { foe } = this;
    if (foe?.name === on) foe.worm?.prey.hears();
  }

  /** The worm this phone leads, for the host and all others. The same place every time it is asked in a frame. */
  *leads(): Generator<Mine> {
    const { foe } = this, worm = foe?.worm ?? null;
    if (foe === null || worm === null || !this.isRoom || foe.prey.mood === 'dead' || foe.prey.mood === 'away') return;
    const { at, height, heading, prey } = worm, goes = prey.mood === 'flees' && !prey.asleep && worm.way !== null;
    yield { name: foe.name, at: world(at.wx, at.wz), height, up: UP, forward: v3(Math.sin(heading), 0, Math.cos(heading)), speed: goes ? worm.goes : 0, act: goes ? 'walks' : 'stands', since: prey.since, weary: prey.wild, after: null, holds: false, inWeb: false, under: worm.deep >= 0, limp: this.isLimp(prey), wants: true };
  }

  /** Asleep it is limp. One that only waits to be claimed isn't. */
  private isLimp({ asleep }: { readonly asleep: boolean }): boolean {
    return asleep && !this.options.link.drowsy.isUnclaimed(this.foe?.name ?? '');
  }

  /** Is this the worm this phone leads? */
  isLeading(name: string): boolean {
    return this.foe?.name === name && this.foe.worm !== null;
  }

  /** A worm that somebody else fights has dug so far, or (null) its tunnel is no more. There is only ever one here: her own comes first, and one she is in. */
  hearsTunnel(tunnel: TunnelState | null): void {
    const { burrow, her, foe } = this;
    if (foe?.worm != null) return;
    if (tunnel === null) {
      if (this.isTheirs && !this.isUsed) burrow.close();
      return;
    }
    const key = tunnel.line.join();
    if (key !== this.theirs) {
      if (burrow.open && her !== null && burrow.hasIn(her)) return;
      this.lay(burrowFrom(tunnel, this.options.baseHeight));
      this.theirs = key;
    }
    this.digsTo = tunnel.dug;
    this.quiet = 0;
  }
  /** The tunnel somebody else's worm digs, by its line, and how far that is dug, cm. '': the one that is here is her own. */
  private theirs = '';
  private digsTo = 0;
  private get isTheirs(): boolean {
    return this.theirs !== '';
  }

  private begins(id: string, foe: Foe): void {
    this.leave();
    this.search = null;
    if (this.called !== id) this.whys.clear();
    this.called = null;
    this.fallen = null;
    this.foe = foe;
  }

  /** Is something left of a dead animal down in the tunnel? */
  private get leftIn(): boolean {
    const { burrow, options: { carcasses: { remains } } } = this;
    if (this.lookedIn.at !== remains) this.lookedIn = { at: remains, is: burrow.open && remains.some((r) => r.bites.some((b) => burrow.holds(world(b.at.x, b.at.z), b.at.y))) };
    return this.lookedIn.is;
  }

  /** Does one lie asleep in there? */
  private get sleptIn(): boolean {
    const { burrow, options: { link } } = this;
    if (link.drowsy.size === 0) return false;
    return link.drowsy.names().some((name) => {
      const d = insectParts(name)?.species === 'earthworm' ? link.drowsy.written(name) : null;
      return d?.slept !== undefined && d.spot !== undefined && burrow.holds(world(d.spot.x, d.spot.z), d.spot.y);
    });
  }

  /** Then nobody digs another, nor while somebody is in it. */
  private get isUsed(): boolean {
    const { burrow, her, mates } = this;
    return burrow.open && (this.sleptIn || (her !== null && burrow.hasIn(her)) || [...mates.values()].some((m) => burrow.hasIn(m.body)) || this.leftIn);
  }

  /** Where it will go into the ground: down a tunnel that is there and wide enough, and on from its end; or one of its own, which it has to look for first. */
  private plan(worm: Fleeing): void {
    const { burrow, options: { insects, detail, home, baseHeight } } = this, least = (insects.worms.jointsOf(worm.id)?.length ?? WORM.long) + BURROW.farther, wide = wideFor(worm.prey.size), { nest } = home, head = worm.at as WorldPoint;
    if (this.isUsed) return;
    if (burrow.open && burrow.off(head) < BURROW.again && burrow.wide > wide - BURROW.spare / 2 && burrow.long > least) {
      this.enter(worm);
      return;
    }
    const lying = new CombinedSurface(NO_GROUND, detail.still);
    worm.seeks = true;
    this.search = laying({ at: head, heading: worm.heading }, least, BURROW.most, wide, Math.round(worm.at.wx * 7 + worm.at.wz * 13), {
      baseHeight, heightAt: (at) => detail.heightAt(at), roomAt: (at) => insects.roomAt(at, wide), taken: (at) => nest.under(at.wx, at.wz, BURROW.apart), solid: (at, height, near) => lying.nearest(at, height, stone).distance < near, wet: WET_SAND.top,
    });
  }

  /** It looks for a way, a little in every frame, and has the walls of it worked out. */
  private seek(worm: Fleeing | null): void {
    const { burrow } = this, began = performance.now();
    while (this.search !== null && performance.now() - began < SEEKS) {
      const { done, value } = this.search.next();
      if (done !== true) continue;
      this.search = null;
      if (value !== null) this.lay(value);
      else if (worm !== null) worm.seeks = false;
    }
    if (this.search !== null) return;
    burrow.prepare();
    this.findPaths();
    if (worm?.seeks === true && burrow.ready) this.enter(worm);
  }

  /** From where its head is over the ground to the hole, and down. */
  private enter(worm: Fleeing): void {
    this.theirs = '';
    const { burrow: { floor, floorAt }, options: { detail } } = this, [hole] = floor, over: Vec3[] = [], before: number[] = [], far = Math.hypot(hole.x - worm.at.wx, hole.z - worm.at.wz), steps = Math.max(1, Math.round(far / 0.7));
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps, at = world(worm.at.wx + (hole.x - worm.at.wx) * t, worm.at.wz + (hole.z - worm.at.wz) * t);
      over.push(v3(at.wx, detail.heightAt(at), at.wz));
      before.push(far * (t - 1));
    }
    worm.way = [...over, ...floor.map((p, i) => v3(p.x, p.y + this.leans(floor, i, worm.prey.size), p.z))];
    worm.far = [...before, ...floorAt];
    worm.seeks = false;
  }

  /** Where the tunnel goes down steeply a worm so thick lies that much higher over the floor straight under it, cm. */
  private leans(floor: readonly Vec3[], i: number, size: number): number {
    const a = floor[Math.max(0, i - 1)], b = floor[Math.min(floor.length - 1, i + 1)], long = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), level = Math.max(0.4, long > 0 ? Math.hypot(b.x - a.x, b.z - a.z) / long : 1);
    return WORM.thick * size * (1 / level - 1);
  }

  private lay(plan: BurrowPlan): void {
    this.burrow.begin(plan);
    this.theirs = '';
    this.dug = plan;
    this.paths = null;
  }

  /** The ways through it, once its floor is known. */
  private findPaths(): void {
    if (this.paths !== null || !this.burrow.ready) return;
    this.paths = { into: TrailPath.along(this.burrow.floor), out: TrailPath.along([...this.burrow.floor].reverse()) };
  }

  /** The host keeps what is dug, or hears that it is no more. */
  private tellDug(): void {
    if (this.isTheirs) return;
    const { burrow: { open, nest, dug }, options: { link } } = this;
    this.told = open ? dug : 0;
    link.ask({ ask: 'digs', tunnel: open && nest !== null && this.dug !== null ? tunnelOf(this.dug, nest.base, dug) : null });
  }

  private step(dt: number, body: AntBody): void {
    const { foe, burrow, options: { insects, fighters } } = this;
    this.seek(foe?.worm ?? null);
    if (this.isTheirs && burrow.ready) burrow.dig(this.digsTo);
    if (this.fallen !== null && (this.fallen.left -= dt) <= 0) this.fallen = null;
    if (this.called !== null && ((this.waited += dt) > FIGHT.waits || !this.isAbout(this.called) || this.isLeft(nameOf(this.called) ?? ''))) this.called = null;
    if (this.hangs) this.whys.add('hers');
    if (this.target === null) {
      this.mates.clear();
      this.whys.clear();
    }
    if (foe === null) {
      if (burrow.nest !== null && this.quiet > BURROW.falls && burrow.off(body.at) > BURROW.clear && !this.isUsed) {
        burrow.close();
        this.tellDug();
      }
      return;
    }
    const { prey, worm, guest } = foe;
    // It slept, nobody bit it, and it is gone: it is somebody's, and no fight has anything to do with it any more.
    if ((worm !== null || guest !== undefined) && this.slept && prey.mood !== 'dead' && prey.unhurt > HEARD && !this.options.link.wild.isIn(foe.name, this.options.link.worldMs())) return this.lets(foe);
    this.slept = (worm !== null || guest !== undefined) && this.sleeps(foe.name);
    if (worm !== null && this.isRoom && this.elsewhere(foe.name)?.wants === true) {
      // Two bit it in the same moment, and the other one was quicker.
      this.search = null;
      const guest = this.guestAt(foe.name, prey.size, prey.most);
      this.foe = { ...foe, prey: guest, worm: null, guest };
      return;
    }
    guest?.step(dt);
    if (worm !== null) this.writhe(worm, dt);
    // It was another animal that gave it the rest.
    if (prey.mood === 'dead' && !foe.isTold) this.brings(foe);
    if (prey.mood === 'dead' && prey.since >= HARVEST.rests) return this.layDown(foe);
    // One that fights back sees to itself. She is done with it when it is gone, or when neither has touched the other for long.
    // While a worm sleeps it lies where it is, whoever goes away from it (`insects/SleepingWorms.ts`), and whatever it was at waits until it wakes up.
    if (worm !== null && this.slept && insects.find(foe.id) === null) return this.lets(foe);
    const over = guest !== undefined ? prey.mood === 'away' || (prey.mood !== 'dead' && prey.unhurt > FIGHT.done) : worm === null ? prey.mood !== 'dead' && (fighters?.prey(foe.id) == null || prey.unhurt > FIGHT.done) : prey.mood === 'away' || (prey.mood === 'rests' && worm.way === null) || insects.find(foe.id) === null;
    if (!over) return;
    this.spare(foe, worm !== null);
    this.foe = null;
    this.quiet = 0;
  }

  /** The worm she is at sleeps. */
  private slept = false;

  /** She is done with this one, and it with her. Nobody has to hear of it. */
  private lets({ name }: Foe): void {
    this.holds.clear(this.options.link.me);
    this.foe = null;
    this.slept = false;
    this.quiet = 0;
    if (this.called !== null && nameOf(this.called) === name) this.called = null;
  }

  /** A worm for another moment: it throws itself about, is on its way into the ground, or lies there. */
  private writhe(worm: Fleeing, dt: number): void {
    const { burrow, options: { insects, link } } = this, settings = link.settings.now, { prey, way } = worm, there = way === null || worm.step >= way.length - 1, long = insects.worms.jointsOf(worm.id)?.length ?? WORM.long;
    if (prey.isShared && this.foe !== null) prey.shares(link.wild.isIn(this.foe.name, link.worldMs()) ? link.wild.leftOf(this.foe.name, link.worldMs()) : 0);
    prey.asleep = this.foe !== null && prey.mood !== 'dead' && this.sleeps(this.foe.name);
    // A worm that was stung tired answers as slowly as a drowsy one (`knock/stings.ts`). It has no breath in the game, so none is taken.
    const tired = this.foe !== null && link.drowsy.isTired(this.foe.name, link.worldMs()) ? TORPOR.drowsy.slower : 1;
    prey.step(dt, { open: !worm.seeks, there, safe: worm.deep >= long + BURROW.farther, reacts: settings.wormReaction / tired });
    if (prey.mood === 'flees' && !prey.asleep && way !== null) this.crawl(worm, way, dt);
    // Now and then on its way, and always where it stops: whoever is in there wants to find it again.
    if (burrow.open && burrow.dug - this.told > (prey.mood === 'flees' ? TELLS : 0)) this.tellDug();
    if ((prey.mood === 'dead' && prey.since >= HARVEST.rests) || prey.mood === 'away' || (prey.mood === 'rests' && way === null) || insects.find(worm.id) === null) return;
    const led: Led = {
      at: world(worm.at.wx, worm.at.wz), height: worm.height, heading: worm.heading, wild: prey.wild, tempo: settings.wormWrithing, limp: prey.mood === 'dead' || this.isLimp(prey), tunnel: worm.deep >= 0, wide: burrow.wide, here: true,
    };
    insects.lead(worm.id, led);
  }

  /** It lies still now: from here on it is what is left of an animal. */
  private layDown({ id, name, called, prey, worm, guest }: Foe): void {
    const { insects, carcasses, fighters } = this.options, line = worm === null && guest === undefined ? fighters?.lineOf(id) ?? null : insects.worms.lineOf(id);
    if (line !== null) carcasses.lay({ name, size: Number(prey.size.toFixed(3)), line: packLine(line) }, id);
    if (worm === null && guest === undefined) fighters?.leave(id);
    else insects.away(id);
    this.fallen = { name: called, most: prey.most, left: Math.max(0, FIGHT.shows - HARVEST.rests) };
    this.foe = null;
    this.quiet = 0;
  }

  /** On along its way: as fast as it can where the way is free, and as fast as it can dig where it isn't. */
  private crawl(worm: Fleeing, way: readonly Vec3[], dt: number): void {
    const { burrow } = this, { prey: { spec, wild } } = worm, settings = this.options.link.settings.now, slowed = 1 - 0.5 * wild, digs = spec.digs * settings.wormDigging * slowed, flees = spec.flees * settings.wormEscape * slowed;
    const { wx, wz } = worm.at, was = worm.height;
    let time = dt;
    while (time > 1e-6 && worm.step < way.length - 1) {
      // Its walls are worked out before it gets there, but for a slow phone.
      if (burrow.room < burrow.long && worm.far[worm.step + 1] > burrow.room - BURROW.ahead) break;
      const to = way[worm.step + 1], dx = to.x - worm.at.wx, dy = to.y - worm.height, dz = to.z - worm.at.wz, long = Math.hypot(dx, dy, dz);
      const speed = worm.far[worm.step + 1] > 0 && worm.far[worm.step + 1] + BURROW.ahead > burrow.dug && burrow.dug < burrow.long ? digs : flees, t = long <= speed * time ? 1 : (speed * time) / long;
      worm.at.wx += dx * t;
      worm.height += dy * t;
      worm.at.wz += dz * t;
      worm.deep = Math.max(worm.deep, worm.far[worm.step]) + (worm.far[worm.step + 1] - Math.max(worm.deep, worm.far[worm.step])) * t;
      if (Math.hypot(dx, dz) > 1e-6) worm.heading = Math.atan2(dx, dz);
      time -= long / speed;
      if (t < 1) break;
      worm.step += 1;
    }
    if (dt > 0) worm.goes = Math.hypot(worm.at.wx - wx, worm.height - was, worm.at.wz - wz) / dt;
    if (worm.deep + BURROW.ahead > 0) burrow.dig(worm.step >= way.length - 1 ? burrow.long : worm.deep + BURROW.ahead);
    this.quiet = 0;
  }

  /** It is let go of: another one is bitten, or she is far away. */
  private leave(): void {
    const { foe } = this;
    if (foe === null) return;
    if (foe.prey.mood === 'dead') this.layDown(foe);
    else if (foe.worm !== null && this.sleeps(foe.name)) this.lets(foe);
    else this.spare(foe, (foe.worm?.deep ?? -1) >= 0);
    this.foe = null;
  }

  /** It lives, and the host hears how much of it is left, and that nobody hangs on it any more. `gone`: it is under the ground, and nobody meets it for a while. Else it goes about where it is, hurt as it is. */
  private spare({ id, name, generation, prey, worm }: Foe, gone: boolean): void {
    const { insects, link } = this.options;
    if (prey.mood !== 'dead') link.ask({ ask: 'lives', prey: name, generation, left: prey.health / prey.most, gone });
    // She herself comes off it by what she feels of it (`hang`). Of the others nobody would say anything, and their places on it would be taken for good.
    this.holds.clear(link.me);
    if (worm === null) return;
    if (gone) insects.away(id);
    else insects.lead(id, null);
  }

  // ---- What she is told ----------------------------------------------------------------

  private tell(): void {
    const { foe, fallen, shown } = this;
    if (foe === null ? fallen === null : foe.prey.mood === 'away' || this.isLeft(foe.name)) {
      this.shown = null;
      return;
    }
    const name = foe?.called ?? (fallen as NonNullable<typeof fallen>).name, most = foe?.prey.most ?? (fallen as NonNullable<typeof fallen>).most, health = Math.ceil(foe?.prey.health ?? 0);
    const torpor = foe === null || health <= 0 ? undefined : this.drowsyNow(foe.name), was = shown?.torpor;
    if (shown === null || shown.health !== health || shown.most !== most || shown.name !== name || was?.has !== torpor?.has || was?.stings !== torpor?.stings) this.shown = { name, health, most, ...(torpor === undefined ? {} : { torpor }) };
  }

  private drowsyNow(name: string): FoeNow['torpor'] {
    const { her, options: { link } } = this, { drowsy, settings } = link, ms = link.worldMs(), now = her === null || drowsy.size === 0 ? null : drowsy.of(name, ms, settings.now);
    return now === null || her === null || (now.d.torpor <= 0 && now.d.doses.length === 0) ? undefined : { has: Math.round(now.d.torpor), most: Math.round(now.takes.most), stings: stingsLeft(now, her, settings.now, ms, pickedSting(her.speciesId, cockpit.picks.sting)), tames: isFedAsleep(now.who.species) };
  }

  /** Where it has gone, or how to get out again: for the compass, the marks and the trail. The same list until something in it changes. */
  aims(body: AntBody): readonly Aim[] {
    const { foe, burrow, paths } = this, { nest } = burrow, within = burrow.hasIn(body), alive = foe !== null && foe.prey.mood !== 'dead';
    let aim: Aim | null = null;
    if (nest !== null && burrow.open && paths !== null) {
      const [m] = nest.plan.mouths, mouth = { at: nest.at, height: nest.base + m.at.y, round: m.radius, shape: 'mouth' as const, foot: null };
      if (!within && burrow.off(body.at) < FIGHT.told && ((foe?.worm?.deep ?? -1) >= 0 || this.leftIn)) aim = { quest: 'prey', sort: 'prey', what: alive ? 'Worm tunnel' : 'Earthworm', ...mouth };
      else if (within && !alive) aim = { quest: 'prey', sort: 'prey', what: 'Way out', ...mouth };
      else if (within && foe !== null && foe.worm !== null) {
        const near = this.nearestOf(foe, body);
        if (near !== null) aim = { quest: 'prey', sort: 'prey', what: foe.worm.prey.spec.name, at: near.at, height: near.height, round: 0.4, shape: 'take', foot: null };
      }
    }
    const [was] = this.aimed;
    if (aim === null) {
      if (this.aimed.length > 0) this.aimed = [];
    } else if (was === undefined || was.what !== aim.what || Math.hypot(was.at.wx - aim.at.wx, was.at.wz - aim.at.wz) > 0.05) this.aimed = [aim];
    return this.aimed;
  }

  private nearestOf(foe: Foe, { at, height }: AntBody): { readonly at: WorldPoint; readonly height: number } | null {
    const { worms } = this.options.insects, touch = worms.touch(at, height, 200, foe.id), worm = worms.jointsOf(foe.id);
    return touch === null || worm === null ? null : { at: world(worm.x[touch.place], worm.z[touch.place]), height: worm.y[touch.place] };
  }

  /** A trail for one of its aims that is known already: where it went, or the way back, and how far along that what is sought is. Null: over the ground like any other. */
  readonly trailOf = (aim: Aim): { readonly path: TrailPath; readonly to: number } | null => {
    if (aim.quest !== 'prey' || this.paths === null || !this.burrow.open) return null;
    if (aim.what === 'Way out') return { path: this.paths.out, to: this.paths.out.end };
    return aim.shape === 'mouth' ? null : { path: this.paths.into, to: this.paths.into.nearest(aim, 0, true, Infinity).along };
  };

  /** Before the picture is taken: what she would bite is marked, and fainter as long as it is out of reach. */
  look(camera: THREE.Camera, length: number): void {
    const { spot, ring } = this;
    if (spot === null || !cockpit.aims.foe || !this.quarry.seatOf(spot.id, spot.place, seat)) return ring.look(null, 0, camera);
    // On its skin, on the side she is on: there her jaws go.
    const { marked, mouth } = this, x = mouth.x - seat.at.x, y = mouth.y - seat.at.y, z = mouth.z - seat.at.z, far = Math.hypot(x, y, z) || 1, k = Math.min(1, seat.r / far);
    set(marked, seat.at.x + x * k, seat.at.y + y * k, seat.at.z + z * k);
    ring.look(marked, length * RINGED, camera, spot.gap < reachOf('bite', length) ? 0.9 : 0.4);
  }

  dispose(): void {
    this.ring.dispose();
    if (this.foe !== null && this.foe.worm !== null) this.options.insects.lead(this.foe.id, null);
    const over: readonly AbilityId[] = ['bite', 'grip', ...STING_IDS];
    for (const id of over) cockpit.abilities.offer(id, false, false);
    this.offCant();
    this.burrow.dispose();
  }
}
