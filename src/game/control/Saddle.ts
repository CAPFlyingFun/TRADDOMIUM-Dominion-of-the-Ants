/**
 * GETTING ON, SITTING THERE AND GETTING OFF, and going about as an animal from afar: her phone's part of it (`docs/CREATURES.md`; Joshua, 2026-12-31). The host says who is on what (`net/BeastLine.ts`), and this phone goes by that: what is asked
 * for here is only asked for.
 *
 *   RIDING       her body sits where the animal's back is, as it is drawn, and goes with it. She does nothing else meanwhile
 *   FROM AFAR    she goes along by herself and guards it (`Guarding.ts`). Whatever happens to her there she sees to; the player is told when it goes badly with her, and is back in her before she dies. How far off she is ends nothing (Joshua, 2026-12-31), until the land itself ends (`steer.far`)
 *   IN ITS JAWS  going about as one that can, the player has it take up her own ant (`hold.ts`). She comes the last bit by herself, hangs there and does nothing, and nothing keeps anybody from biting her. Put down she stands on free firm ground before it, and where there
 *                is none it keeps her, and that is said. The player is back in her only once she stands. What ends all of it ends this too: then she comes down right there
 *   PASSENGER    she had her feet on the animal when the player took it over (Joshua, 2026-12-31): then she crawls to her seat on it by herself and stays there (`Passenger.ts`). It is no carrying, and nothing of the animal is taken up by it. Whoever throws
 *                her, grabs her or catches her in a web ends it, and she follows from where she is then. A Flyer only crawls down. One that flies lands first before the player is in her again. Back to ant lets the animal stop first, and then the player is in her, on its back, right where she is
 *   GETTING OFF  puts her on the first free place round it (`off.ts`). If there is none she is on its back, and walks down
 *
 * IT IS OVER, and one line says why, when she says so, when somebody throws her off its back, when the animal has no health left, when it is some kilometres from her, when she has hardly any health left, when she isn't allowed any more, and when the connection is gone.
 *
 * Pure.
 */
import { bodyLength } from '../ants/kinds';
import type { AntBody } from '../ants/body';
import { tossed } from '../ants/notes';
import { tire } from '../ants/stamina';
import type { Companions } from '../companions/Companions';
import { OnFoot } from '../companions/OnFoot';
import { OnWings } from '../companions/OnWings';
import { newSeat, type Seat } from '../fight/quarry';
import type { SurfaceWorld } from '../ground/surface';
import type { WorldLink } from '../net/link';
import type { PartsKey } from '../hunters/contract';
import { seatsOn } from '../hunters/climbs';
import type { Jointed } from '../hunters/bodies';
import { perchIn, perchOn, wingOf } from '../hunters/perches';
import { copy, v3, type Vec3 } from '../vec';
import { world } from '../../engine/world/coords';
import type { Guarding } from './Guarding';
import { Flown } from './Flown';
import type { WorldSettings } from '../settings';
import { Mount } from './Mount';
import { Riders } from './Riders';
import { newAboard, Passenger, type Aboard, type Boards } from './Passenger';
import { mgOf } from '../bag/bag';
import { apartFrom, canHold, canRise, HOLD, isNearEnough, isTaken, lightOf, riddenLight, whyNotHold, type Apart } from './hold';
import { placeDown, placeOff, type Place } from './off';
import { RIDE, rides as ridesAny, type How, type Rides } from './ride';

export interface SaddleOptions {
  readonly link: Pick<WorldLink, 'me' | 'settings' | 'ask'> & Partial<Pick<WorldLink, 'worldMs'>> & { readonly beasts: Pick<WorldLink['beasts'], 'rideOf'> };
  /** Her own ant. */
  readonly body: AntBody;
  readonly companions: Pick<Companions, 'find' | 'before'> | null;
  /** Where somebody sits on an animal, as it is drawn just now. False: it isn't here. */
  readonly seatOf: (name: string, out: Seat) => boolean;
  /** The ground with everything on it, but without the animals. */
  readonly still: SurfaceWorld;
  /** Her own ant by herself, while the player is an animal. Left out: she stands there. */
  readonly guarding?: Pick<Guarding, 'begins' | 'ends' | 'calls'>;
  /** Where somebody so long, cm, hangs in the jaws of this one, as it is drawn just now. False: it isn't here. Left out: nobody is ever taken up. */
  readonly jawsOf?: (name: string, long: number, out: Seat) => boolean;
  /** What she weighs with all she has on her, mg, and why nobody could take her up just now, in words, or ''. */
  readonly weighs?: () => number;
  readonly kept?: () => string;
  /** The animal she has had her feet on for a while (`Afoot`), or null. And the joints of one, as it is drawn just now, or null: it isn't here. Left out: nobody ever goes along on one. */
  readonly standsOn?: () => string | null;
  readonly jointsOf?: (name: string) => Jointed | null;
  /** Others who may be on it as well: where each of them is, and what she weighs, mg, for when she is. Left out: nobody is. */
  readonly others?: () => Iterable<Other>;
}

export interface Other {
  readonly id: string;
  readonly at: { readonly wx: number; readonly wz: number };
  readonly height: number;
  readonly weighs: () => number;
}

/** How it stands between her and the jaws of the one the player goes about as. `never`: one of these can't. `far`: not from here. `has`: she is in them. */
export type Hold = 'never' | 'far' | 'near' | 'has';

/** How it is with her, 0..1 each. */
export interface Vital {
  readonly food: number;
  readonly water: number;
  readonly health: number;
}

/** s: so long after she has said that it is over nothing else is believed. */
const SURE = 2;
/** s: no sooner than that has an animal come to a stand. */
const SETTLED = 0.15;
/** s: with no land in reach that is said again no sooner than this, nor is it looked for. */
const NO_LAND = 6;
/** Below this share of her food or water a line says so, while she is somewhere else in mind. */
const LOW = 0.15;
/** Below the first share of her health the player is told, and not again before she has the second. */
const [QUITS, AGAIN] = RIDE.guards.hurt;
/** 0: she has enough. 1: she is hungry or thirsty. 2: that costs her health. */
const needOf = ({ food, water }: Vital): number => (Math.min(food, water) <= 0 ? 2 : Math.min(food, water) < LOW ? 1 : 0);
const NEEDS_WORDS = [['', ''], ['Your ant is hungry', 'Your ant is thirsty'], ['Your ant is starving', 'Your ant is dying of thirst']] as const;

export class Saddle {
  /** Whom the player moves instead of her own ant, or null. */
  mount: Mount | Flown | null = null;
  private readonly seat = newSeat();
  /** What she has said is over, and s since. */
  private done: Rides | null = null;
  private since = 0;
  /** s it hasn't been here, and until the next line about how far it is. */
  private lost = 0;
  private warned = 0;
  /** What she has been told of already, and that it goes badly with her. */
  private hungry = 0;
  private hurt = false;
  private said = '';
  /** She is coming to its jaws, for so many s yet. 0: nobody has called her. */
  private comes = 0;
  /** She is in them, or on her way in or down: how far over, 0..1, from where, and where to. */
  private inJaws = false;
  private along = 1;
  private readonly from = { at: world(0, 0), height: 0 };
  private down: Place | null = null;
  /** As soon as she stands the player is back in her: why, in words, or ''. Null: not that. */
  private then: string | null = null;
  /** She goes along on it by her own feet, and how she is there. s until the host has to have heard that she is off it. And s the animal has had to stop, before the player is back in her. */
  private passenger: Passenger | null = null;
  private readonly aboard = newAboard();
  private off = 0;
  /** All who are on the animal the player goes about as, she among them, and s until it is looked at again who else is. What it has been slowed by: after how many changes, and by which settings. And what of her own weight has changed since it was worked out. */
  riders = new Riders();
  private looks = 0;
  private readonly slowed = { changes: -1, settings: null as WorldSettings | null, leaves: 1 };
  private readonly weighed = { growth: NaN, bag: NaN };
  private stopping = 0;
  /** s until one that flies looks once more for land to come down on with her. */
  private noLand = 0;
  /** She has put her down, and s until the host has to have heard of it. */
  private put = 0;

  constructor(private readonly o: SaddleOptions) {}

  get how(): How | null {
    return this.mount?.how ?? null;
  }

  // ---- What she wants --------------------------------------------------------------------------------------

  asks(on: string, how: How): void {
    this.done = null;
    const sits = how === 'steer' ? this.boards(on) : null;
    this.o.link.ask({ ask: 'rides', on, how, ...(sits === null ? {} : { sits }) });
  }

  /** Where she is on that animal, if she stands on it, and to which seat she goes: the first where nobody else is. A Flyer gets down. Null: she isn't on it. */
  private boards(on: string): Boards | null {
    const { body, standsOn, jointsOf, others, link } = this.o, moves = standsOn?.() === on ? jointsOf?.(on) ?? null : null;
    if (moves === null) return null;
    const from = perchOn(moves, v3(body.at.wx, body.height, body.at.wz), RIDE.rides.reach), long = bodyLength(body, link.settings.now);
    if (from === null) return null;
    if (!ridesAny(body.kind)) return { from, to: null };
    const { kind: { key }, frame: { size } } = moves, seats = seatsOn(key as PartsKey, long, size), there = [...(others?.() ?? [])], at = v3();
    // With all of them taken she lies among the others, where there is most room yet: nobody is refused for how many there are (Joshua, 2027-01-01). With no place at all she stays where she is.
    let to = from, most = -1;
    for (const seat of seats) {
      perchIn(moves, seat, at);
      const room = there.reduce((least, who) => Math.min(least, Math.hypot(who.at.wx - at.x, who.height - at.y, who.at.wz - at.z)), Infinity);
      if (room <= most) continue;
      to = seat;
      most = room;
      if (room > RIDE.rides.room * long) break;
    }
    return { from, to };
  }

  /** It is over from this moment on, whatever the host makes of it. `words`: why, or '': she wanted to. `hurries`: there is no time for anything first. */
  ends(words = '', hurries = false): void {
    const { link } = this.o, now = link.beasts.rideOf(link.me);
    if (now === null && this.mount === null) return;
    // It stops first (Joshua, 2026-12-31: “stop the controlled creature safely”). Who is about to die can't wait for that.
    // And in the air it lands first, however much of a hurry there is: nowhere is she put down in the air or on water.
    const { mount } = this, isUp = mount instanceof Flown && mount.body.mode === 'air';
    if (this.passenger !== null && (!hurries || isUp)) {
      if (this.then !== null || (isUp && this.noLand > 0)) return;
      this.then = words;
      this.stopping = 0;
      if (isUp) this.said = words === '' ? `${mount.animal.r.name} lands first` : `${words}. ${mount.animal.r.name} lands`;
      return;
    }
    // Out of its jaws first (Joshua, 2026-12-31: “set her down safely before switching”).
    if (this.inJaws) {
      if (this.then === null && (this.down !== null || this.puts())) this.then = words;
      return;
    }
    this.goes(words);
  }

  private goes(words: string): void {
    const { link } = this.o, now = link.beasts.rideOf(link.me);
    this.done = now;
    this.since = 0;
    if (words !== '') this.said = words;
    this.then = null;
    link.ask({ ask: 'rides', on: null });
    this.leaves();
  }

  /** Somebody has struck her. `thrown`: off whatever she is on. */
  struck(thrown: boolean): void {
    if (this.how === 'ride' && thrown) this.ends('You were thrown off');
    if (thrown) this.slips('Your ant was thrown off');
  }

  // ---- On it by her own feet -----------------------------------------------------------------------------

  /** Does she go along on it? */
  get isAboard(): boolean {
    return this.passenger !== null;
  }
  /** How she is there, and since when, or null: she doesn't. */
  get going(): { readonly is: Aboard; readonly since: number } | null {
    return this.passenger === null ? null : { is: this.aboard, since: this.passenger.sits.since };
  }
  /** Why one that flies has to wait for her before it takes off, in words, or ''. */
  get keepsDown(): string {
    const { passenger, mount } = this;
    return passenger === null || mount === null ? '' : passenger.sits.to === null ? 'Your ant is getting off' : wingOf(mount.animal.r.species as PartsKey, passenger.part) !== null ? 'Your ant is on its wing' : '';
  }
  /** She has got to her seat, and lies there. */
  get isSettled(): boolean {
    return this.passenger !== null && this.aboard.isThere;
  }

  /** She is off it, wherever she is now, and goes along by herself from there. `words`: how that came, or ''. */
  slips(words = ''): void {
    const { mount, o: { link, guarding } } = this;
    if (this.passenger === null || mount === null) return;
    this.passenger = null;
    this.off = SURE;
    if (words !== '') this.said = words;
    link.ask({ ask: 'slips', on: mount.name });
    guarding?.begins(mount, mount.animal.length);
  }

  /** Once a frame: does she, by the host's word? */
  private boarded(mount: Mount | Flown, { sits }: Rides, dt: number): void {
    const { body, guarding } = this.o, { animal } = mount;
    this.noLand -= dt;
    this.off = sits === undefined ? 0 : this.off - dt;
    const now = sits === undefined || this.off > 0 ? null : sits;
    if (now === null && this.passenger !== null) {
      // The host has heard first that something has her.
      this.passenger = null;
      guarding?.begins(mount, animal.length);
    } else if (now !== null && this.passenger?.sits.since !== now.since) {
      this.passenger = new Passenger(now, { at: v3(body.at.wx, body.height, body.at.wz), forward: { ...body.forward } });
      this.aboard.isThere = false;
      body.repose = 'up';
      guarding?.ends();
    }
    this.counts(mount, dt);
    if (this.passenger === null) {
      // Off it while it was stopping: there is nothing to wait for any more.
      if (this.then !== null && !this.inJaws) this.goes(this.then);
      return;
    }
    const { then } = this, [slow, most] = RIDE.rides.stops;
    mount.stays = then !== null;
    if (then === null) return;
    this.stopping += dt;
    if (mount instanceof Flown) {
      if (mount.reins.hasNowhere) {
        this.then = null;
        mount.stays = false;
        this.noLand = NO_LAND;
        this.said = `There is no land near. Fly ${animal.r.name} there first`;
      } else if (mount.reins.hasLanded) {
        this.then = null;
        this.goes(then);
      }
      return;
    }
    if (this.stopping < SETTLED || (mount.animal.speed > slow && this.stopping < most)) return;
    this.then = null;
    this.goes(then);
  }

  /** Who is on it, and what that leaves it of its speed. Worked out when somebody gets on or off or has come to weigh something else, and not in between (Joshua, 2027-01-01). */
  private counts(mount: Mount | Flown, dt: number): void {
    const { animal, reins } = mount, speed = mount.body.speed;
    const { o: { link, body, weighs, others, jointsOf }, riders, slowed, weighed } = this, settings = link.settings.now, { me } = link;
    if (this.passenger === null) riders.off(me);
    else if (!riders.has(me) || weighed.growth !== body.growth || weighed.bag !== (body.bag ?? 0) || slowed.settings !== settings) {
      weighed.growth = body.growth;
      weighed.bag = body.bag ?? 0;
      riders.on(me, weighs?.() ?? 0);
    }
    if ((this.looks -= dt) <= 0) {
      this.looks = RIDE.rides.looks;
      const moves = jointsOf?.(animal.name) ?? null, there = new Set([me]);
      // Of the others it is known where they are a moment later than where it is itself. While it goes nobody is taken to be off it for that.
      const stands = speed < RIDE.rides.stops[0];
      for (const { id, at, height, weighs: mg } of others?.() ?? []) {
        const isOn = riders.has(id), far = Math.hypot(at.wx - animal.at.wx, height - animal.height, at.wz - animal.at.wz);
        if (far > animal.length * 2 + RIDE.rides.behind || (stands ? moves === null || perchOn(moves, v3(at.wx, height, at.wz), RIDE.rides.reach) === null : !isOn)) continue;
        there.add(id);
        if (!isOn) riders.on(id, mg());
      }
      for (const id of riders.ids()) if (!there.has(id)) riders.off(id);
    }
    if (slowed.changes !== riders.changes || slowed.settings !== settings) Object.assign(slowed, { changes: riders.changes, settings, leaves: riddenLight(animal.r, riders.mg, settings) });
    // What it has in its jaws counts besides, and whichever of the two leaves it less.
    if (mount instanceof Flown) Object.assign(mount.reins, { light: slowed.leaves, rises: canRise(animal.r, riders.mg, settings) });
    else if (slowed.leaves < mount.animal.light) mount.animal.light = reins.light = slowed.leaves;
  }

  /** When the animal has moved and is drawn: she on it, a little farther on her way. */
  private crawls(mount: Mount | Flown, passenger: Passenger, dt: number): void {
    const { body, link, still, jointsOf } = this.o, { aboard } = this, moves = jointsOf?.(mount.name) ?? null;
    if (moves === null) return;
    passenger.step(moves, bodyLength(body, link.settings.now), link.worldMs?.() ?? 0, dt, aboard);
    setsOn(body, aboard);
    body.travelled += aboard.speed * dt;
    const water = still.waterAt(body.at);
    // She has come down, or it has gone in too deep for her.
    if ((aboard.isThere && passenger.sits.to === null) || (water !== null && water > body.height)) this.slips();
  }

  /** What is before it, that it could bite: its name, or null. With her in its jaws nobody is, if it bites with those. */
  get before(): string | null {
    const { mount, o: { companions } } = this;
    return mount instanceof Mount && !this.isBusy(mount) ? companions?.before(mount.animal) ?? null : null;
  }

  /** Its own attack, at whoever is before it. */
  strikes(at: string | null): void {
    const { mount } = this;
    if (!(mount instanceof Mount) || mount.reins.strikes) return;
    if (this.isBusy(mount)) this.said = 'Put your ant down first. Its jaws are full';
    else if (at === null) this.said = 'Nothing in reach';
    else mount.animal.goesFor(at);
  }

  private isBusy({ animal: { r } }: Mount): boolean {
    return this.inJaws && isTaken(r.species, 'main');
  }

  /** It shakes itself, and throws whoever is right at its sides. */
  shakes(): void {
    const { mount } = this;
    if (!(mount instanceof Mount)) return;
    if (this.inJaws && isTaken(mount.animal.r.species, 'shakes')) this.said = 'Put your ant down first. Its jaws are full';
    else mount.reins.shakes = true;
  }

  /** It goes to what there is for it to eat right here, if it can. Pressed again it leaves that. */
  feeds(): void {
    const { mount } = this;
    if (mount instanceof Flown) mount.reins.feeds = !mount.reins.feeds;
  }

  // ---- In its jaws -----------------------------------------------------------------------------------------

  /** Is she in them, or on her way in or down? */
  get holds(): boolean {
    return this.inJaws;
  }

  /** How it stands, for the buttons. */
  hold: Hold = 'never';

  /** Why it could never take her up as the two are now, however near, or ''. */
  get whyNot(): string {
    const { mount, o: { weighs, kept, link } } = this;
    return !(mount instanceof Mount) ? 'It can’t carry your ant' : whyNotHold({ it: mount.animal.r, mg: weighs?.() ?? 0, settings: link.settings.now, kept: kept?.() ?? '', isFull: false });
  }

  private apart({ animal }: Mount): Apart {
    const { body, jawsOf } = this.o;
    return apartFrom({ at: animal.at, height: animal.height, heading: animal.heading, long: animal.length, mouth: jawsOf?.(animal.name, 0, this.seat) === true ? this.seat.at : null }, body);
  }

  /** The button for it: take her up, or put her down. */
  takes(): void {
    const { mount } = this;
    if (!(mount instanceof Mount)) return;
    if (this.inJaws) {
      if (this.down === null) this.puts();
      return;
    }
    if (this.passenger !== null) {
      this.said = `Your ant rides on ${mount.animal.r.name} already`;
      return;
    }
    const why = this.whyNot, apart = this.apart(mount);
    if (why !== '') this.said = why;
    else if (!isNearEnough(apart)) this.said = apart.far <= HOLD.calls && Math.abs(apart.over) <= HOLD.over ? `Turn ${mount.animal.r.name} to your ant` : `Get ${mount.animal.r.name} closer to your ant`;
    else this.comes = HOLD.waits;
  }

  /** Somebody else's jaws have her now, and she is out of these. */
  torn(): void {
    this.slips();
    const { mount, o: { link, guarding } } = this;
    if (!this.inJaws || !(mount instanceof Mount)) return;
    this.inJaws = false;
    this.down = this.then = null;
    this.put = SURE;
    link.ask({ ask: 'holds', on: mount.name, who: null });
    guarding?.begins(mount, mount.animal.length);
  }

  /** Down with her. False: there is no room here, and it keeps her. */
  private puts(): boolean {
    const { mount, o: { body, still, link } } = this;
    if (!(mount instanceof Mount)) return false;
    const { animal } = mount, place = placeDown({ at: animal.at, height: animal.height, heading: animal.heading, long: animal.length }, bodyLength(body, link.settings.now), still);
    if (place === null) {
      this.said = 'There is no room here to put your ant down';
      return false;
    }
    this.lets(place);
    return true;
  }

  private lets(place: Place): void {
    this.down = place;
    this.along = 0;
    this.leavesFrom();
  }

  private leavesFrom(): void {
    Object.assign(this.from, { at: this.o.body.at, height: this.o.body.height });
  }

  /** Once a frame: she comes, is taken up, and the animal goes as fast as it can with her. */
  private carriesHer(mount: Mount, now: Rides, dt: number): void {
    const { animal, reins } = mount, { link, body, weighs, guarding } = this.o, settings = link.settings.now;
    this.put = now.jaws === undefined ? 0 : this.put - dt;
    const isIn = now.jaws === link.me && this.put <= 0;
    if (isIn !== this.inJaws) {
      this.inJaws = isIn;
      this.comes = 0;
      if (isIn) {
        this.along = 0;
        this.leavesFrom();
        body.repose = 'up';
        guarding?.ends();
      } else {
        // The host has heard that something tore her out of them, or she stands again.
        this.down = null;
        guarding?.begins(mount, animal.length);
      }
    }
    this.hold = this.o.jawsOf === undefined || mount.how !== 'steer' || now.sits !== undefined || !canHold(animal.r.species) ? 'never' : isIn ? 'has' : this.whyNot === '' && isNearEnough(this.apart(mount)) ? 'near' : 'far';
    if (this.comes > 0) this.beckons(mount, dt);
    // As long as it stands before her and could take her up she waits for it, and doesn't get out from under its feet.
    guarding?.calls(this.comes > 0 || this.hold === 'near' ? { to: this.comes > 0 && this.o.jawsOf?.(animal.name, 0, this.seat) === true ? { at: world(this.seat.at.x, this.seat.at.z), height: animal.height } : null } : null);
    mount.stays = this.down !== null;
    animal.light = reins.light = isIn ? lightOf(animal.r, { jaws: weighs?.() ?? 0, bag: mgOf(animal.r.bag) }, settings) : 1;
  }

  private beckons(mount: Mount, dt: number): void {
    const { o: { link, body } } = this, apart = this.apart(mount), why = this.whyNot;
    this.comes -= dt;
    if (why !== '' || !isNearEnough(apart, 1)) {
      this.comes = 0;
      this.said = why !== '' ? why : `Get ${mount.animal.r.name} closer to your ant`;
    } else if (apart.far <= HOLD.takes + bodyLength(body, link.settings.now) / 2 || this.comes <= 0) {
      this.comes = 0;
      link.ask({ ask: 'holds', on: mount.name, who: link.me });
    }
  }

  /** When the animal has moved and is drawn: she is in its jaws, or a little way from there to them or to the ground. */
  private hangs(mount: Mount, dt: number): void {
    const { body, link, jawsOf } = this.o, { from, down, seat } = this;
    this.along = Math.min(1, this.along + dt / HOLD.draws);
    const k = this.along * this.along * (3 - 2 * this.along);
    if (jawsOf?.(mount.name, bodyLength(body, link.settings.now), seat) !== true) return;
    sits(body, seat);
    const to: Place = down ?? { at: body.at, height: body.height };
    if (down !== null) copy(body.up, UP);
    body.at = world(from.at.wx + (to.at.wx - from.at.wx) * k, from.at.wz + (to.at.wz - from.at.wz) * k);
    body.height = from.height + (to.height - from.height) * k;
    if (down === null || this.along < 1) return;
    this.stands(mount, down);
    this.inJaws = false;
    this.down = null;
    this.put = SURE;
    link.ask({ ask: 'holds', on: mount.name, who: null });
    mount.animal.light = mount.reins.light = 1;
    const { then } = this;
    this.then = null;
    if (then !== null) this.goes(then);
    else this.o.guarding?.begins(mount, mount.animal.length);
  }

  /** On her feet there, the way it faces. */
  private stands({ animal: { heading } }: Mount, place: Place): void {
    const { body } = this.o;
    body.at = place.at;
    body.height = place.height;
    body.mode = 'surface';
    body.speed = 0;
    copy(body.up, UP);
    Object.assign(body.forward, { x: Math.sin(heading), y: 0, z: Math.cos(heading) });
  }

  // ---- What there is to say --------------------------------------------------------------------------------

  /** What there is to say, once, or ''. */
  news(): string {
    const { said, mount } = this, says = mount?.reins.says ?? '';
    this.said = '';
    if (mount !== null) mount.reins.says = '';
    return said || says;
  }

  // ---- Once a frame ---------------------------------------------------------------------------------------------

  /** Before anybody moves: how it stands, by the host's word. `down`: she has no life in her just now, or is on a journey. */
  update(dt: number, down: boolean, life: Vital): void {
    const { link, companions, body } = this.o;
    this.since += dt;
    this.warned -= dt;
    let now = link.beasts.rideOf(link.me);
    if (now !== null && now.on === this.done?.on && now.how === this.done.how) {
      if (this.since < SURE) now = null;
      else this.done = null;
    }
    if (now !== null && down) {
      this.goes(now.how === 'steer' && life.health <= 0 ? 'Your ant has died' : '');
      return;
    }
    if (now === null) {
      if (this.mount === null) return;
      // The host may have heard of it first.
      if (this.how === 'steer' && life.health <= 0) this.said = 'Your ant has died';
      this.leaves();
      return;
    }
    const animal = companions?.find(now.on) ?? null, { mount } = this;
    const moves = animal instanceof OnFoot || (animal instanceof OnWings && now.how === 'steer');
    if (!moves || animal.isDown || animal.isGone) {
      // Handed over to this phone a moment ago it may not be here yet.
      if (moves || (this.lost += dt) > RIDE.waits) this.goes(animal === null ? '' : `${animal.r.name} can’t go on`);
      return;
    }
    this.lost = 0;
    if (mount?.animal !== animal || mount.how !== now.how) {
      // From one to another, or from its back to going about as it: off first, on the ground.
      this.leaves();
      this.mount = animal instanceof OnWings ? new Flown(animal) : new Mount(animal, now.how, RIDE.camera.least * bodyLength(body, link.settings.now));
      this.hungry = needOf(life);
      this.hurt = life.health < QUITS;
      this.warned = 0;
      // Is she on it, she goes along on it.
      if (now.how === 'steer' && now.sits === undefined) this.o.guarding?.begins(this.mount, animal.length);
    }
    if (now.how === 'steer' && this.mount instanceof Mount) this.carriesHer(this.mount, now, dt);
    if (now.how === 'steer' && this.mount !== null) this.boarded(this.mount, now, dt);
    // That may have been the end of it.
    if (now.how === 'steer' && this.mount !== null) this.minds(animal, life);
  }

  /** How it is with her ant while the player is somewhere else. */
  private minds({ at, height, r: { name } }: OnFoot | OnWings, life: Vital): void {
    const { body } = this.o, far = Math.hypot(at.wx - body.at.wx, height - body.height, at.wz - body.at.wz), { steer: { far: MOST, warns, again, dying } } = RIDE, need = needOf(life);
    if (far > MOST) return this.ends(`${name} was too far from your ant`);
    // Nobody waits for a better place then.
    if (life.health < dying) return this.inJaws && this.down === null && !this.puts() ? this.goes('Your ant is dying') : this.ends('Your ant is dying', this.passenger !== null);
    if (need > this.hungry) this.said = NEEDS_WORDS[need][life.food <= life.water ? 0 : 1];
    this.hungry = need;
    const hurt = life.health < (this.hurt ? AGAIN : QUITS);
    if (hurt && !this.hurt) this.said = 'Your ant is badly hurt';
    this.hurt = hurt;
    if (far < warns || this.warned > 0) return;
    this.warned = again;
    this.said = `${name} can’t go much farther from your ant`;
  }

  /** Her own body in a frame in which the player moves an animal: she gets her breath back, and is where she is. */
  rests(dt: number): void {
    const { body, link } = this.o;
    body.speed = 0;
    tire(body, 0, link.settings.now, dt);
  }

  /** When all animals have moved and are drawn: where the one she moves is now, and she on its back. */
  follows(dt = 0): void {
    const { mount, o: { body } } = this;
    if (mount === null) return;
    mount.follows();
    if (this.inJaws && mount instanceof Mount) this.hangs(mount, dt);
    if (this.passenger !== null) this.crawls(mount, this.passenger, dt);
    if (mount.how === 'ride' && this.o.seatOf(mount.name, this.seat)) sits(body, this.seat);
  }

  private leaves(): void {
    const { mount, o: { body, still, link } } = this;
    this.mount = null;
    if (mount === null) return;
    // It can't go on, or the host says so: she comes down right there, before it if there is room, and else from where she hangs.
    if (this.inJaws && mount instanceof Mount) {
      const { animal } = mount, long = bodyLength(body, link.settings.now), lies = { at: animal.at, height: animal.height, heading: animal.heading, long: animal.length }, place = this.down ?? placeDown(lies, long, still) ?? placeOff(lies, long, still);
      if (place !== null) this.stands(mount, place);
    }
    // Whoever goes along on it stays right where she is on it, on her feet. If it is no longer there she falls, as fast as it went.
    if (this.passenger !== null && mount instanceof Flown && mount.body.mode === 'air' && (mount.animal.isDown || mount.animal.isGone || this.o.companions?.find(mount.name) !== mount.animal)) {
      tossed(body);
      copy(body.velocity, mount.body.velocity);
    }
    this.passenger = null;
    this.inJaws = false;
    this.hold = 'never';
    this.down = this.then = null;
    this.comes = this.put = this.off = this.looks = 0;
    this.riders = new Riders();
    this.slowed.changes = -1;
    if (mount instanceof Mount) mount.animal.light = mount.reins.light = 1;
    mount.over();
    body.repose = 'up';
    if (mount.how === 'steer') return this.o.guarding?.ends();
    const { animal } = mount, place = placeOff({ at: animal.at, height: animal.height, heading: animal.heading, long: animal.length }, bodyLength(body, link.settings.now), still);
    if (place === null) return;
    body.at = place.at;
    body.height = place.height;
    copy(body.up, UP);
    body.forward.x = Math.sin(animal.heading);
    body.forward.y = 0;
    body.forward.z = Math.cos(animal.heading);
  }
}

/** On the skin of an animal there, on her feet. */
export function setsOn(who: Parameters<typeof sits>[0], { at, up, forward, speed }: { readonly at: Vec3; readonly up: Vec3; readonly forward: Vec3; readonly speed: number }): void {
  who.at = world(at.x, at.z);
  who.height = at.y;
  copy(who.up, up);
  copy(who.forward, forward);
  who.mode = 'surface';
  who.speed = speed;
}

const UP = Object.freeze({ x: 0, y: 1, z: 0 });

/** On its back, on her feet, the way it faces. */
export function sits(who: Pick<AntBody, 'up' | 'forward'> & { at: AntBody['at']; height: number; mode: AntBody['mode']; speed: number }, { at, y, z }: Seat): void {
  who.at = world(at.x, at.z);
  who.height = at.y;
  copy(who.up, y);
  copy(who.forward, z);
  who.mode = 'surface';
  who.speed = 0;
}
