/**
 * GETTING ON, SITTING THERE AND GETTING OFF, and going about as an animal from afar: her phone's part of it (`docs/CREATURES.md`; Joshua, 2026-12-31). The host says who is on what (`net/BeastLine.ts`), and this phone goes by that: what is asked
 * for here is only asked for.
 *
 *   RIDING       her body sits where the animal's back is, as it is drawn, and goes with it. She does nothing else meanwhile
 *   FROM AFAR    she goes along by herself and guards it (`Guarding.ts`). Whatever happens to her there she sees to; the player is told when it goes badly with her, and is back in her before she dies. How far off she is ends nothing (Joshua, 2026-12-31), until the land itself ends (`steer.far`)
 *   GETTING OFF  puts her on the first free place round it (`off.ts`). If there is none she is on its back, and walks down
 *
 * IT IS OVER, and one line says why, when she says so, when somebody throws her off its back, when the animal has no health left, when it is some kilometres from her, when she has hardly any health left, when she isn't allowed any more, and when the connection is gone.
 *
 * Pure.
 */
import { bodyLength } from '../ants/kinds';
import type { AntBody } from '../ants/body';
import { tire } from '../ants/stamina';
import type { Companions } from '../companions/Companions';
import { OnFoot } from '../companions/OnFoot';
import { OnWings } from '../companions/OnWings';
import { newSeat, type Seat } from '../fight/quarry';
import type { SurfaceWorld } from '../ground/surface';
import type { WorldLink } from '../net/link';
import { copy } from '../vec';
import { world } from '../../engine/world/coords';
import type { Guarding } from './Guarding';
import { Flown } from './Flown';
import { Mount } from './Mount';
import { placeOff } from './off';
import { RIDE, type How, type Rides } from './ride';

export interface SaddleOptions {
  readonly link: Pick<WorldLink, 'me' | 'settings' | 'ask'> & { readonly beasts: Pick<WorldLink['beasts'], 'rideOf'> };
  /** Her own ant. */
  readonly body: AntBody;
  readonly companions: Pick<Companions, 'find' | 'before'> | null;
  /** Where somebody sits on an animal, as it is drawn just now. False: it isn't here. */
  readonly seatOf: (name: string, out: Seat) => boolean;
  /** The ground with everything on it, but without the animals. */
  readonly still: SurfaceWorld;
  /** Her own ant by herself, while the player is an animal. Left out: she stands there. */
  readonly guarding?: Pick<Guarding, 'begins' | 'ends'>;
}

/** How it is with her, 0..1 each. */
export interface Vital {
  readonly food: number;
  readonly water: number;
  readonly health: number;
}

/** s: so long after she has said that it is over nothing else is believed. */
const SURE = 2;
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

  constructor(private readonly o: SaddleOptions) {}

  get how(): How | null {
    return this.mount?.how ?? null;
  }

  // ---- What she wants --------------------------------------------------------------------------------------

  asks(on: string, how: How): void {
    this.done = null;
    this.o.link.ask({ ask: 'rides', on, how });
  }

  /** It is over from this moment on, whatever the host makes of it. `words`: why, or '': she wanted to. */
  ends(words = ''): void {
    const { link } = this.o, now = link.beasts.rideOf(link.me);
    if (now === null && this.mount === null) return;
    this.done = now;
    this.since = 0;
    if (words !== '') this.said = words;
    link.ask({ ask: 'rides', on: null });
    this.leaves();
  }

  /** Somebody has struck her. `thrown`: off whatever she is on. */
  struck(thrown: boolean): void {
    if (this.how === 'ride' && thrown) this.ends('You were thrown off');
  }

  /** What is before it, that it could bite: its name, or null. */
  get before(): string | null {
    const { mount, o: { companions } } = this;
    return mount instanceof Mount ? companions?.before(mount.animal) ?? null : null;
  }

  /** Its own attack, at whoever is before it. */
  strikes(at: string | null): void {
    const { mount } = this;
    if (!(mount instanceof Mount) || mount.reins.strikes) return;
    if (at === null) this.said = 'Nothing in reach';
    else mount.animal.goesFor(at);
  }

  /** It shakes itself, and throws whoever is right at its sides. */
  shakes(): void {
    const { mount } = this;
    if (mount instanceof Mount) mount.reins.shakes = true;
  }

  /** It goes to what there is for it to eat right here, if it can. Pressed again it leaves that. */
  feeds(): void {
    const { mount } = this;
    if (mount instanceof Flown) mount.reins.feeds = !mount.reins.feeds;
  }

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
    if (now !== null && now === this.done) {
      if (this.since < SURE) now = null;
      else this.done = null;
    }
    if (now !== null && down) {
      this.ends(now.how === 'steer' && life.health <= 0 ? 'Your ant has died' : '');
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
      if (moves || (this.lost += dt) > RIDE.waits) this.ends(animal === null ? '' : `${animal.r.name} can’t go on`);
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
      if (now.how === 'steer') this.o.guarding?.begins(this.mount, animal.length);
    }
    if (now.how === 'steer') this.minds(animal, life);
  }

  /** How it is with her ant while the player is somewhere else. */
  private minds({ at, height, r: { name } }: OnFoot | OnWings, life: Vital): void {
    const { body } = this.o, far = Math.hypot(at.wx - body.at.wx, height - body.height, at.wz - body.at.wz), { steer: { far: MOST, warns, again, dying } } = RIDE, need = needOf(life);
    if (far > MOST) return this.ends(`${name} was too far from your ant`);
    if (life.health < dying) return this.ends('Your ant is dying');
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
  follows(): void {
    const { mount, o: { body } } = this;
    if (mount === null) return;
    mount.follows();
    if (mount.how === 'ride' && this.o.seatOf(mount.name, this.seat)) sits(body, this.seat);
  }

  private leaves(): void {
    const { mount, o: { body, still, link } } = this;
    this.mount = null;
    if (mount === null) return;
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
