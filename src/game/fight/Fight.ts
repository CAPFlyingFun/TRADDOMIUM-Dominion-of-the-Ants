/**
 * A FIGHT: her jaws against something bigger than she is. For now that is an earthworm, in a world of her own.
 *
 * HOLDING ON AND BITING ARE TWO THINGS (Joshua, 2026-12-26). Both are abilities (`abilities/`): what she wants of them is asked of `cockpit.abilities`, and what
 * came of it is told there. Neither the buttons nor the keys are known here.
 *   GRIP, held for a moment, closes her jaws on the nearest free place within reach, and she hangs there with no finger on the button, while the worm whips about
 *   with her on it. She comes off when she wants to, when nothing is left of her grip (`grip.ts`) or of her stamina, and when what she holds is gone. Let go while it
 *   throws itself about, and she is thrown off.
 *   BITE is one bite, on her feet, on her wings or hanging there, at whatever of it is in reach then. It never holds on. Every bite tires her, and which place it was at is kept.
 * Whoever only stands on it, or in its way, is thrown at once. While it is calm she can walk about on it, and it takes her along (`Holds.ts`).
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
 * She fights one at a time. What comes of it the host hears (`fell`, `lives`, `lies`, `digs`): what she learns, what there is to eat, what is left lying and how it is with one that has got away is kept there.
 */
import * as THREE from 'three';
import { local, world, type WorldPoint } from '../../engine/world/coords';
import { toLocal, toWorld } from '../../engine/world/origin';
import { sizeRatio } from '../../engine/creatures/species';
import type { Why } from '../abilities/Abilities';
import type { Deed, Target } from '../abilities/deeds';
import { ABILITIES, reachOf, type AbilityId } from '../abilities/table';
import type { AntBody } from '../ants/body';
import type { AntView, JawWork } from '../ants/AntView';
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
import { insectIdOf, insectParts } from '../life/names';
import type { HomeNest } from '../nest/HomeNest';
import type { WorldLink } from '../net/link';
import { TrailPath } from '../trail/path';
import { BURROW, FIGHT, GRIP, HARVEST, WET_SAND, WORM } from '../settings';
import { copy, set, v3, type Vec3 } from '../vec';
import { calledOf, statsOf } from '../wild/numbers';
import { Burrow } from './Burrow';
import type { Cause, Hunt } from './contract';
import { costOf, strain } from './grip';
import { APART, Holds } from './Holds';
import { biteOf, HELP, isPrey, Prey, PREY } from './prey';
import { newSeat, type Touch } from './quarry';
import { burrowFrom, laying, tunnelOf, wideFor, type BurrowPlan } from './tunnel';

export interface FightOptions {
  readonly insects: Insects;
  readonly detail: GroundDetail;
  readonly home: HomeNest;
  readonly link: WorldLink;
  readonly scene: THREE.Object3D;
  readonly baseHeight: (at: WorldPoint) => number;
  readonly carcasses: Carcasses;
}

export interface FightFrame {
  readonly body: AntBody;
  readonly view: AntView;
  /** Her body's length, cm. */
  readonly length: number;
  readonly dt: number;
  /** She can do nothing just now. */
  readonly idle: boolean;
}

/** What the screen shows of the one she fights. */
export interface FoeNow {
  readonly name: string;
  readonly health: number;
  readonly most: number;
}

interface Foe {
  readonly id: string;
  /** As the host knows it: its seat, and which of those who ever sat there it is. And as it is called on the screen. */
  readonly name: string;
  readonly generation: number;
  readonly called: string;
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
/** A free place to hold on to beside one that isn't may be so much farther off than she reaches otherwise. */
const ASIDE = 1.6;
/** How near they have to be to take hold, body lengths. In a tunnel they look so far ahead, cm. */
const TAKES = 0.7, AHEAD = 2.2;
/** The host is told how far it is dug every so many cm. */
const TELLS = 12;
/** ms of a frame for finding a worm's way through the soil. */
const SEEKS = 2.5;
const stone = newHit(), seat = newSeat();
/** Why nothing came of it, for the player. */
const NO_GRIP: Readonly<Record<Why, string>> = { locked: '', unequipped: '', busy: '', tired: 'Out of breath. Rest for a moment', far: 'Get closer to hold on', gone: 'You didn’t get a hold of it', taken: 'Somebody’s holding on there already' };
/** What weighs most first. */
const WHYS: readonly Cause[] = ['called', 'hers', 'ordered', 'prowls'];
/** No more than so many at one animal. */
const MOST = 12;

/** An animal's name, from its number among the insects. Null: it isn't one that can be fought. */
function nameOf(id: string): string | null {
  return isPrey(id.split(':')[0]) ? seatOf(id) : null;
}

export class Fight {
  readonly burrow: Burrow;
  /** Round the spot her jaws are for. */
  readonly ring = new AimRing(TINT.foe);
  private spot: Touch | null = null;
  /** Where that is, on its skin. */
  private readonly marked = v3();
  /** What her jaws are at, for `AntView.work`, or null. */
  work: JawWork | null = null;
  private foe: Foe | null = null;
  /** One that has just been brought down still stands on the screen, for so many seconds more. */
  private fallen: { readonly name: string; readonly most: number; left: number } | null = null;
  private readonly holds: Holds;
  /** Whoever was thrown off, and seconds until she can take hold again. */
  private readonly dazed = new Map<string, number>();
  /** What there is to say about it, from the last frame. */
  private said = '';
  /** Her last bite: the host may say it can't have been. */
  private last: { readonly foe: Foe; readonly points: number; readonly place: number } | null = null;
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
    this.holds = new Holds(options.insects.worms);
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

  /** She is at it, or after it: nothing else is worth showing her. */
  get busy(): boolean {
    const { foe } = this;
    return foe !== null && foe.prey.mood !== 'dead' && foe.prey.unhurt < FIGHT.busy;
  }

  /** She has one before her, holds on to one, or has only just bitten one: the big button is for that, and for nothing else that lies about. */
  get targets(): boolean {
    return this.spot !== null || this.hangs || this.fought < CALMS;
  }

  /** She holds on to it. */
  get hangs(): boolean {
    return this.holds.at(this.options.link.me) !== undefined;
  }

  /** One of them lies right beside her, alive or dead, or she is on it. */
  isBeside(body: { readonly at: WorldPoint; readonly height: number }): boolean {
    return this.options.insects.worms.gapTo(body.at, body.height) < FIGHT.beside;
  }

  // ---- Her --------------------------------------------------------------------------

  /** She holds on: she goes where it goes, and nowhere by herself. False: she is on her own feet, and has been taken along by what she stands on. */
  carry(body: AntBody, dt: number): boolean {
    const { me } = this.options.link;
    if (this.holds.at(me) !== undefined) return this.hang(me, body, dt, this.bite);
    this.holds.ride(me, body);
    return false;
  }

  /** Somebody hangs on it for another moment. False: she doesn't any more. */
  private hang(who: string, body: AntBody, dt: number, into?: Vec3): boolean {
    const { holds, foe, options: { link: { me, settings: { now } } } } = this, hold = holds.at(who), hers = who === me;
    if (hold === undefined || dt <= 0) return hold !== undefined;
    if (!holds.carry(who, body, dt, into)) {
      this.comesOff(who, 'You lost your hold');
      return false;
    }
    const prey = foe?.id === hold.id ? foe.prey : null, wild = prey?.wild ?? 0;
    hold.grip.step(body, body.stamina, { wild, size: prey?.size ?? 1 }, now, dt);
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
  private tellHost(who: string, id: AbilityId, does: Deed, animal: string, place: number, stamina = 1): void {
    const { link, insects: { worms } } = this.options, on = nameOf(animal);
    let target: Target | null = null;
    if (on !== null && does !== 'ends' && worms.seatOf(animal, place, seat)) target = { on, place, at: [seat.at.x, seat.at.y, seat.at.z].map((v) => Math.round(v * 100) / 100) as unknown as Target['at'] };
    const ask = { ask: 'ability' as const, id, does, target, stamina };
    if (who === link.me) link.ask(ask);
    else link.mates.ask(who, ask);
  }

  /** The host says it can't have been so. */
  private cant(id: AbilityId, words: string): void {
    const { last, options: { link: { me } } } = this;
    if (id === 'grip') this.comesOff(me, words);
    if (id !== 'bite' || last === null) return;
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
  update({ body, view, length, dt, idle }: FightFrame): string {
    const { holds, options: { insects: { worms }, link: { me } } } = this, { abilities } = cockpit;
    this.her = body;
    this.snap += dt;
    this.thrown -= dt;
    this.quiet += dt;
    this.fought += dt;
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
    const before = idle ? null : alive(worms.touch(world(this.mouth.x, this.mouth.z), this.mouth.y, FIGHT.aims, only));
    const touch = idle ? null : before !== null && before.gap < reach ? before : alive(worms.touch(body.at, body.height, reach));
    this.since = hold !== undefined || touch !== null || this.busy || (before !== null && this.isBefore(body, before)) ? 0 : this.since + dt;
    const shown = !idle && this.since < LINGERS, near = touch !== null || hold !== undefined;
    abilities.offer('bite', shown, near);
    abilities.offer('grip', shown, near && !this.dazed.has(me));
    // Hanging on it she is at it.
    this.spot = hold !== undefined ? null : touch ?? (before !== null && this.isBefore(body, before) ? before : null);
    if (hold !== undefined) this.fought = 0;
    if (idle) {
      this.letGo(me, body);
      abilities.still('grip');
      abilities.still('bite');
    } else {
      this.grips(body, touch, reach);
      const bite = abilities.wish('bite');
      if (bite === 'does') this.bites(body, holds.at(me) ?? touch);
      else if (bite === 'fails' && abilities.why('bite') === 'tired') this.said = holds.at(me) === undefined ? NO_GRIP.tired : 'Too tired to bite. You can still hold on';
    }
    this.step(dt, body);
    if (holds.at(me) === undefined) {
      this.toss(body, dt);
      holds.stand(me, body);
      // It is dead, or gone.
      abilities.ends('grip');
    }
    this.gnaw(length, touch);
    this.tell();
    const { said } = this;
    this.said = '';
    return said;
  }

  /** Of several that her jaws could go for, the one the crosshair is on (`aim/contract.ts`). Null: whichever is nearest. */
  private pointedAt(): string | null {
    const { mouth, options: { insects: { worms } } } = this, { on } = cockpit.sees, id = on?.sort === 'insect' ? insectIdOf(on.name) : null;
    return id !== null && worms.touch(world(mouth.x, mouth.z), mouth.y, FIGHT.aims, id) !== null ? id : null;
  }

  /** Is that before her, the way she faces? */
  private isBefore({ at, height, forward }: AntBody, { id, place }: Touch): boolean {
    if (!this.options.insects.worms.seatOf(id, place, seat)) return false;
    const x = seat.at.x - at.wx, y = seat.at.y - height, z = seat.at.z - at.wz;
    return x * forward.x + y * forward.y + z * forward.z > BEFORE * Math.hypot(x, y, z);
  }

  /** What she wants of her grip. */
  private grips(body: AntBody, touch: Touch | null, reach: number): void {
    const { abilities } = cockpit, { holds, options: { link: { me } } } = this, wish = abilities.wish('grip');
    if (wish === 'ends') this.letGo(me, body);
    else if (wish === 'begins' && touch !== null) this.tellHost(me, 'grip', 'begins', touch.id, touch.place, body.stamina);
    else if (wish === 'fails') this.said = NO_GRIP[abilities.why('grip')];
    if (wish !== 'does' || touch === null) return;
    const place = holds.freeBy(touch, me, this.mouth, reach * ASIDE);
    if (place === null || holds.take(me, touch.id, place, body) === null) {
      abilities.fails('grip', 'taken');
      this.said = NO_GRIP.taken;
      return;
    }
    abilities.did('grip', { goesOn: true });
    this.tellHost(me, 'grip', 'does', touch.id, place, body.stamina);
  }

  private letGo(who: string, body: AntBody): void {
    const hold = this.holds.at(who), { foe } = this;
    if (hold === undefined) return;
    this.comesOff(who);
    if (foe?.id === hold.id && foe.prey.wild >= FIGHT.throws) this.throwOff(body);
  }

  /** She is thrown that way. Hanging under it she only drops: up would be into it again. */
  private fling(body: AntBody, way: Vec3): void {
    const far = Math.hypot(way.x, way.z) || 1, [aside, up] = FIGHT.flung;
    set(body.velocity, (way.x / far) * aside, body.up.y < UNDER ? 0 : up, (way.z / far) * aside);
    body.mode = 'air';
    if (body !== this.her) return;
    this.thrown = AGAIN;
    if (!cockpit.abilities.is('grip', 'holding')) return;
    cockpit.abilities.fails('grip', 'gone');
    this.said = 'It threw you off!';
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

  /** Whoever stands on one that throws itself about, or in its way, is thrown: away from it, or off to one side when she is right on top. */
  private toss(body: AntBody, dt: number): void {
    const { foe, options: { insects: { worms } } } = this;
    if (foe === null || body.mode !== 'surface' || (body === this.her && this.thrown > 0) || dt <= 0 || foe.prey.mood !== 'thrashes' || foe.prey.wild < FIGHT.throws) return;
    const touch = worms.touch(body.at, body.height, 0.12, foe.id);
    if (touch === null || !worms.seatOf(foe.id, touch.place, seat)) return;
    const x = body.at.wx - seat.at.x, z = body.at.wz - seat.at.z, way = Math.hypot(x, z) > 0.3 * seat.r ? v3(x, 0, z) : v3(seat.x.x, 0, seat.x.z), far = Math.hypot(way.x, way.z) || 1, off = Math.max(0, CLEAR - touch.gap);
    // Touching it she would be standing on it again at once.
    body.at = world(body.at.wx + (way.x / far) * off, body.at.wz + (way.z / far) * off);
    this.fling(body, way);
  }

  /** Her jaws shut, on this place of it or on nothing. */
  private bites(body: AntBody, spot: { readonly id: string; readonly place: number } | null): void {
    const { abilities } = cockpit, { worms } = this.options.insects, foe = spot !== null && (this.foe?.id === spot.id || this.meet(spot.id)) ? this.foe : null;
    this.snap = 0;
    this.bit = foe !== null;
    abilities.did('bite', { landed: this.bit });
    if (foe === null || spot === null) return;
    this.whys.add('hers');
    this.quiet = 0;
    if (worms.seatOf(spot.id, spot.place, seat) && this.holds.at(this.options.link.me) === undefined) copy(this.bite, seat.at);
    this.tellHost(this.options.link.me, 'bite', 'does', spot.id, spot.place, body.stamina);
    spend(body, ABILITIES.bite.stamina ?? 0);
    this.last = { foe, points: biteOf(body), place: spot.place };
    this.wound(foe, this.last.points, spot.place);
  }

  /** Her bite, or that of somebody who helps her. When nothing is left of it the host is told, whoever did the last one, and says what that was worth to her (`merit/`). */
  private wound({ prey, name, generation }: Foe, points: number, place: number): void {
    if (prey.health <= 0) return;
    this.fought = 0;
    prey.bite(points, place);
    if (prey.health > 0) return;
    this.holds.clear();
    this.options.link.ask({ ask: 'fell', prey: name, generation });
  }

  // ---- Nestmates ----------------------------------------------------------------------

  private get alive(): boolean {
    return this.foe !== null && this.foe.prey.mood !== 'dead' && this.foe.prey.mood !== 'away';
  }

  /**
   * Somebody has called about this one, by name, or has been told to go for it, though nobody may have bitten it yet: whoever comes need not wait for that. '' or one
   * that isn't here: only what she fights counts. False: there is no going for that one, or there is another they are at.
   */
  calledAbout(name: string, why: Exclude<Cause, 'hers'> = 'called'): boolean {
    const parts = insectParts(name), id = insectIdOf(name) ?? '', { target, options: { insects } } = this;
    if (this.alive || (target !== null && (name === '' || why === 'prowls'))) {
      if (name !== '' && target !== id) return false;
      this.whys.add(why);
      return true;
    }
    // What lies dead nobody goes for.
    if (!isPrey(parts?.species ?? '') || insects.find(id) === null || insects.worms.led.get(id)?.limp === true) return false;
    if (target !== id) this.whys.clear();
    this.whys.add(why);
    this.called = id;
    this.waited = 0;
    return true;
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
      return Math.min(MOST, Math.floor(fight.options.insects.worms.placesOf(fight.target ?? '') / APART));
    },
    cling: (body, who, length, dt) => fight.cling(body, who, length, dt),
    toward: (body, who) => fight.toward(body, who),
    leave: (who) => {
      fight.comesOff(who);
      fight.mates.delete(who);
    },
  }))(this);

  private cling(body: AntBody, who: string, length: number, dt: number): boolean {
    const { holds, target: id, options: { insects: { worms } } } = this;
    this.numberOf(who, body);
    if (id === null || body.mode === 'air' || this.dazed.has(who)) return false;
    if (holds.at(who)?.id !== id) {
      const touch = worms.touch(body.at, body.height, TAKES * length, id);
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
    if (this.foe?.id === id || this.meet(id)) this.wound(this.foe as Foe, biteOf(body) * HELP.share, hold.place);
    return true;
  }

  private toward(body: AntBody, who: string): Vec3 | null {
    const { target, burrow, paths, options: { insects: { worms }, detail } } = this, n = this.numberOf(who, body), worm = target === null ? null : worms.jointsOf(target);
    if (worm === null) return null;
    // Each to a part of it of her own, as far from the others' as can be, however many there are.
    const share = (0.3 + n * 0.618) % 1, i = 1 + Math.round((0.06 + 0.88 * share) * (worm.x.length - 3)), there = v3(worm.x[i], worm.y[i], worm.z[i]), { nest } = burrow;
    // What of it is still outside she can get at from there.
    if (nest === null || paths === null || !burrow.open || !burrow.holds(world(there.x, there.z), there.y)) return there;
    if (!burrow.hasIn(body) && burrow.off(body.at) > burrow.wide) return v3(nest.at.wx, detail.heightAt(nest.at), nest.at.wz);
    if (Math.hypot(there.x - body.at.wx, there.y - body.height, there.z - body.at.wz) < 2 * AHEAD) return there;
    const s = paths.into.spotAt(paths.into.nearest(body, 0, true, Infinity).along + AHEAD);
    return s === null ? there : v3(s.at.x, s.at.y, s.at.z);
  }

  /** Her head goes to it and her jaws open and shut: on what she holds on to, on what she bites, and wide open while she tries to take hold. */
  private gnaw(length: number, touch: Touch | null): void {
    const { abilities } = cockpit, { every, bite } = this, hangs = this.hangs, takes = abilities.is('grip', 'holding'), { down, near, left } = abilities.now('bite'), again = down && near && left < OPENS;
    if (!hangs && !takes && !again && this.snap > STAYS) {
      this.work = null;
      return;
    }
    if (!hangs && (takes || again) && touch !== null && this.options.insects.worms.seatOf(touch.id, touch.place, seat)) copy(bite, seat.at);
    const at = hangs || takes || again || this.bit, open = takes ? 1 : again ? 1 - left / OPENS : Math.max(0, 1 - (this.snap / every) * 5);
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
    const { insects, link } = this.options, c = insects.find(id), name = nameOf(id), who = name === null ? null : link.wild.who(name, link.settings.now);
    // The seat can be somebody else's since the last frame, and the one she sees is only still there until the next.
    if (c === null || name === null || who === null || who.generation !== c.generation || !isPrey(c.species)) return false;
    this.leave();
    this.search = null;
    if (this.called !== id) this.whys.clear();
    this.called = null;
    this.fallen = null;
    const { generation } = who, size = sizeRatio(c, WILD[c.species]), prey = new Prey(PREY[c.species], size, c.phase, statsOf(who).health, link.wild.leftOf(name, link.worldMs()));
    this.foe = { id, name, generation, called: calledOf(who), prey, at: { wx: c.at.wx, wz: c.at.wz }, height: c.height, heading: c.heading, way: null, far: [], seeks: false, step: 0, deep: -Infinity };
    this.plan(this.foe);
    return true;
  }

  /** Is something left of a dead animal down in the tunnel? */
  private get leftIn(): boolean {
    const { burrow, options: { carcasses: { remains } } } = this;
    if (this.lookedIn.at !== remains) this.lookedIn = { at: remains, is: burrow.open && remains.some((r) => r.bites.some((b) => burrow.holds(world(b.at.x, b.at.z), b.at.y))) };
    return this.lookedIn.is;
  }

  /** Then nobody digs another, nor while somebody is in it. */
  private get isUsed(): boolean {
    const { burrow, her, mates } = this;
    return burrow.open && ((her !== null && burrow.hasIn(her)) || [...mates.values()].some((m) => burrow.hasIn(m.body)) || this.leftIn);
  }

  /** Where it will go into the ground: down a tunnel that is there and wide enough, and on from its end; or one of its own, which it has to look for first. */
  private plan(foe: Foe): void {
    const { burrow, options: { insects, detail, home, baseHeight } } = this, least = (insects.worms.jointsOf(foe.id)?.length ?? WORM.long) + BURROW.farther, wide = wideFor(foe.prey.size), { nest } = home, head = foe.at as WorldPoint;
    if (this.isUsed) return;
    if (burrow.open && burrow.off(head) < BURROW.again && burrow.wide > wide - BURROW.spare / 2 && burrow.long > least) {
      this.enter(foe);
      return;
    }
    const lying = new CombinedSurface(NO_GROUND, detail.still);
    foe.seeks = true;
    this.search = laying({ at: head, heading: foe.heading }, least, BURROW.most, wide, Math.round(foe.at.wx * 7 + foe.at.wz * 13), {
      baseHeight, heightAt: (at) => detail.heightAt(at), roomAt: (at) => insects.roomAt(at, wide), taken: (at) => nest.under(at.wx, at.wz, BURROW.apart), solid: (at, height, near) => lying.nearest(at, height, stone).distance < near, wet: WET_SAND.top,
    });
  }

  /** It looks for a way, a little in every frame, and has the walls of it worked out. */
  private seek(foe: Foe | null): void {
    const { burrow } = this, began = performance.now();
    while (this.search !== null && performance.now() - began < SEEKS) {
      const { done, value } = this.search.next();
      if (done !== true) continue;
      this.search = null;
      if (value !== null) this.lay(value);
      else if (foe !== null) foe.seeks = false;
    }
    if (this.search !== null) return;
    burrow.prepare();
    this.findPaths();
    if (foe?.seeks === true && burrow.ready) this.enter(foe);
  }

  /** From where its head is over the ground to the hole, and down. */
  private enter(foe: Foe): void {
    const { burrow: { floor, floorAt }, options: { detail } } = this, [hole] = floor, over: Vec3[] = [], before: number[] = [], far = Math.hypot(hole.x - foe.at.wx, hole.z - foe.at.wz), steps = Math.max(1, Math.round(far / 0.7));
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps, at = world(foe.at.wx + (hole.x - foe.at.wx) * t, foe.at.wz + (hole.z - foe.at.wz) * t);
      over.push(v3(at.wx, detail.heightAt(at), at.wz));
      before.push(far * (t - 1));
    }
    foe.way = [...over, ...floor.map((p, i) => v3(p.x, p.y + this.leans(floor, i, foe.prey.size), p.z))];
    foe.far = [...before, ...floorAt];
    foe.seeks = false;
  }

  /** Where the tunnel goes down steeply a worm so thick lies that much higher over the floor straight under it, cm. */
  private leans(floor: readonly Vec3[], i: number, size: number): number {
    const a = floor[Math.max(0, i - 1)], b = floor[Math.min(floor.length - 1, i + 1)], long = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), level = Math.max(0.4, long > 0 ? Math.hypot(b.x - a.x, b.z - a.z) / long : 1);
    return WORM.thick * size * (1 / level - 1);
  }

  private lay(plan: BurrowPlan): void {
    this.burrow.begin(plan);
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
    const { burrow: { open, nest, dug }, options: { link } } = this;
    this.told = open ? dug : 0;
    link.ask({ ask: 'digs', tunnel: open && nest !== null && this.dug !== null ? tunnelOf(this.dug, nest.base, dug) : null });
  }

  private step(dt: number, body: AntBody): void {
    const { foe, burrow, options: { insects, link } } = this, settings = link.settings.now;
    this.seek(foe);
    if (this.fallen !== null && (this.fallen.left -= dt) <= 0) this.fallen = null;
    if (this.called !== null && ((this.waited += dt) > FIGHT.waits || insects.find(this.called) === null)) this.called = null;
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
    const { prey, way } = foe, there = way === null || foe.step >= way.length - 1, long = insects.worms.jointsOf(foe.id)?.length ?? WORM.long;
    prey.step(dt, { open: !foe.seeks, there, safe: foe.deep >= long + BURROW.farther, reacts: settings.wormReaction });
    if (prey.mood === 'flees' && way !== null) this.crawl(foe, way, dt);
    // Now and then on its way, and always where it stops: whoever is in there wants to find it again.
    if (burrow.open && burrow.dug - this.told > (prey.mood === 'flees' ? TELLS : 0)) this.tellDug();
    if (prey.mood === 'dead' && prey.since >= HARVEST.rests) {
      this.layDown(foe);
      return;
    }
    if (prey.mood === 'away' || (prey.mood === 'rests' && way === null) || insects.find(foe.id) === null) {
      this.spare(foe, true);
      this.foe = null;
      this.quiet = 0;
      return;
    }
    const led: Led = {
      at: world(foe.at.wx, foe.at.wz), height: foe.height, heading: foe.heading, wild: prey.wild, tempo: settings.wormWrithing, limp: prey.mood === 'dead', tunnel: foe.deep >= 0, wide: burrow.wide, here: true,
    };
    insects.lead(foe.id, led);
  }

  /** It lies still now: from here on it is what is left of an animal. */
  private layDown({ id, name, called, prey }: Foe): void {
    const { insects, carcasses } = this.options, line = insects.worms.lineOf(id);
    if (line !== null) carcasses.lay({ name, size: Number(prey.size.toFixed(3)), line: packLine(line) }, id);
    insects.away(id);
    this.fallen = { name: called, most: prey.most, left: Math.max(0, FIGHT.shows - HARVEST.rests) };
    this.foe = null;
    this.quiet = 0;
  }

  /** On along its way: as fast as it can where the way is free, and as fast as it can dig where it isn't. */
  private crawl(foe: Foe, way: readonly Vec3[], dt: number): void {
    const { burrow } = this, { prey: { spec, wild } } = foe, settings = this.options.link.settings.now, slowed = 1 - 0.5 * wild, digs = spec.digs * settings.wormDigging * slowed, flees = spec.flees * settings.wormEscape * slowed;
    let time = dt;
    while (time > 1e-6 && foe.step < way.length - 1) {
      // Its walls are worked out before it gets there, but for a slow phone.
      if (burrow.room < burrow.long && foe.far[foe.step + 1] > burrow.room - BURROW.ahead) break;
      const to = way[foe.step + 1], dx = to.x - foe.at.wx, dy = to.y - foe.height, dz = to.z - foe.at.wz, long = Math.hypot(dx, dy, dz);
      const speed = foe.far[foe.step + 1] > 0 && foe.far[foe.step + 1] + BURROW.ahead > burrow.dug && burrow.dug < burrow.long ? digs : flees, t = long <= speed * time ? 1 : (speed * time) / long;
      foe.at.wx += dx * t;
      foe.height += dy * t;
      foe.at.wz += dz * t;
      foe.deep = Math.max(foe.deep, foe.far[foe.step]) + (foe.far[foe.step + 1] - Math.max(foe.deep, foe.far[foe.step])) * t;
      if (Math.hypot(dx, dz) > 1e-6) foe.heading = Math.atan2(dx, dz);
      time -= long / speed;
      if (t < 1) break;
      foe.step += 1;
    }
    if (foe.deep + BURROW.ahead > 0) burrow.dig(foe.step >= way.length - 1 ? burrow.long : foe.deep + BURROW.ahead);
    this.quiet = 0;
  }

  /** It is let go of: another one is bitten, or she is far away. */
  private leave(): void {
    const { foe } = this;
    if (foe === null) return;
    if (foe.prey.mood === 'dead') this.layDown(foe);
    else this.spare(foe, foe.deep >= 0);
    this.foe = null;
  }

  /** It lives, and the host hears how much of it is left, and that nobody hangs on it any more. `gone`: it is under the ground, and nobody meets it for a while. Else it goes about where it is, hurt as it is. */
  private spare({ id, name, generation, prey }: Foe, gone: boolean): void {
    const { insects, link } = this.options;
    if (prey.mood !== 'dead') link.ask({ ask: 'lives', prey: name, generation, left: prey.health / prey.most, gone });
    // She herself comes off it by what she feels of it (`hang`). Of the others nobody would say anything, and their places on it would be taken for good.
    this.holds.clear(link.me);
    if (gone) insects.away(id);
    else insects.lead(id, null);
  }

  // ---- What she is told ----------------------------------------------------------------

  private tell(): void {
    const { foe, fallen, shown } = this;
    if (foe === null ? fallen === null : foe.prey.mood === 'away') {
      this.shown = null;
      return;
    }
    const name = foe?.called ?? (fallen as NonNullable<typeof fallen>).name, most = foe?.prey.most ?? (fallen as NonNullable<typeof fallen>).most, health = Math.ceil(foe?.prey.health ?? 0);
    if (shown === null || shown.health !== health || shown.most !== most || shown.name !== name) this.shown = { name, health, most };
  }

  /** Where it has gone, or how to get out again: for the compass, the marks and the trail. The same list until something in it changes. */
  aims(body: AntBody): readonly Aim[] {
    const { foe, burrow, paths } = this, { nest } = burrow, within = burrow.hasIn(body), alive = foe !== null && foe.prey.mood !== 'dead';
    let aim: Aim | null = null;
    if (nest !== null && burrow.open && paths !== null) {
      const [m] = nest.plan.mouths, mouth = { at: nest.at, height: nest.base + m.at.y, round: m.radius, shape: 'mouth' as const, foot: null };
      if (!within && burrow.off(body.at) < FIGHT.told && ((foe !== null && foe.deep >= 0) || this.leftIn)) aim = { quest: 'prey', sort: 'prey', what: alive ? 'Worm tunnel' : 'Earthworm', ...mouth };
      else if (within && !alive) aim = { quest: 'prey', sort: 'prey', what: 'Way out', ...mouth };
      else if (within && foe !== null) {
        const near = this.nearestOf(foe, body);
        if (near !== null) aim = { quest: 'prey', sort: 'prey', what: foe.prey.spec.name, at: near.at, height: near.height, round: 0.4, shape: 'take', foot: null };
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
    const { spot, ring, options: { insects: { worms } } } = this;
    if (spot === null || !cockpit.aims.foe || !worms.seatOf(spot.id, spot.place, seat)) return ring.look(null, 0, camera);
    // On its skin, on the side she is on: there her jaws go.
    const { marked, mouth } = this, x = mouth.x - seat.at.x, y = mouth.y - seat.at.y, z = mouth.z - seat.at.z, far = Math.hypot(x, y, z) || 1, k = Math.min(1, seat.r / far);
    set(marked, seat.at.x + x * k, seat.at.y + y * k, seat.at.z + z * k);
    ring.look(marked, length * RINGED, camera, spot.gap < reachOf('bite', length) ? 0.9 : 0.4);
  }

  dispose(): void {
    this.ring.dispose();
    if (this.foe !== null) this.options.insects.lead(this.foe.id, null);
    for (const id of ['bite', 'grip'] as const) cockpit.abilities.offer(id, false, false);
    this.offCant();
    this.burrow.dispose();
  }
}
