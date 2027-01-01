/**
 * HER OWN ANT WHILE THE PLAYER GOES ABOUT AS AN ANIMAL (Joshua, 2026-12-31: “the original ant should become a protective AI companion rather than simply lying down”). She is walked like any ant that goes with somebody: the body is the
 * colony's `Walker`, how she keeps by the animal is the guardians' `Company`, and whom she goes for is what any of them in the mode Assist would (`orders/rules.ts`). Nothing of her is lent for it: her legs, her breath, her jaws, her level, her health.
 *
 * WHAT SHE IS AT goes by what is most urgent:
 *
 *   held      something has her in its jaws, or a web has her. In a web she pulls and bites as a thumb would
 *   falls     she was thrown, and comes down
 *   backs     somebody is after her or the animal, and she is badly hurt, or a few blows of that one would kill her, or she can't get at that one: she keeps on the far side of the animal
 *   fights    it goes for one of the two, or the animal is at it already: she bites it, by the button's own way (`Abilities`, `Fight`), so a bite of hers is worth, costs and takes what it always does. She stings only what somebody has
 *             begun to put to sleep, for her venom would lay down what the player wants to fight
 *   follows   beside the animal, out from under its legs, or after it the way it went
 *
 * WHAT SHE DOESN'T DO: eat or pick up anything, go down a hole or a worm's tunnel after somebody, or farther from the animal than `leash`. Where water lies between the two she goes the way the animal went, and that never goes into any.
 *
 * Pure, but for the parts of the world it is handed.
 */
import { world } from '../../engine/world/coords';
import type { Abilities } from '../abilities/Abilities';
import { STILL, type AntBody } from '../ants/body';
import { stepAnt } from '../ants/motion';
import { ALERT, FASTEST } from '../colony/gaits';
import { dice } from '../colony/mind';
import { Walker, type Body, type Grounds } from '../colony/Walker';
import type { Hunt } from '../fight/contract';
import { heldOff, type Bar } from '../fight/inTheWay';
import type { Threat } from '../fight/threat';
import { Company, type Country, type Follower } from '../guard/follow';
import { GUARD_NUMBERS } from '../guard/contract';
import { joins } from '../orders/rules';
import { v3, type Vec3 } from '../vec';
import type { Steered } from './contract';
import { RIDE } from './ride';

const { hurt: HURT, places: PLACES, thinks: THINKS } = GUARD_NUMBERS, { guards: G } = RIDE;
/** cm: deeper than this under the ground somebody is where she doesn't go, and higher over it where she can't. */
const DEEP = 0.6, HIGH = 5;
/** s: by the way the animal went for so long, when there is water ahead of her. And so far ahead she looks for some, s of her way and cm. */
const ROUND = 1.6, AHEAD = 0.5, NEAR = 0.8, FAR = 99;

export type At = 'held' | 'falls' | 'backs' | 'fights' | 'follows';

export interface GuardingOptions {
  readonly name: string;
  readonly body: AntBody;
  /** The ground, and who else is on it (`Colony`). */
  readonly colony: Grounds & Country & { wayOut(w: Walker): readonly Vec3[] };
  /** What her buttons are pressed on. Asked for anew each time: the cockpit begins with others in every world. */
  readonly abilities: Pick<Abilities, 'now' | 'press' | 'letGo'>;
  /** What there is to bite, and why. */
  readonly hunt: () => Hunt | null;
  /** This one is after one of the two, and is to be gone for before it has struck. */
  readonly sets: (name: string) => void;
  /** Whoever is after her or one of hers. */
  readonly threats: () => readonly Threat[];
  /** The most one blow of this one costs, points. And that it is being put to sleep. */
  readonly worst: (name: string) => number;
  readonly drowses: (name: string) => boolean;
  /** Points of health she has left, and 0..1. */
  readonly health: () => { readonly points: number; readonly share: number };
  /** Something has hold of her and takes her along in this frame. */
  readonly carries: (dt: number) => boolean;
  readonly bars: () => readonly Bar[];
  /** A web has her and she can't go. And she pulls at it. */
  readonly isCaught: () => boolean;
  readonly pulls: (dt: number) => void;
  /** What is left of her pace: venom, threads. */
  readonly pace: () => number;
}

export class Guarding {
  readonly walker: Walker;
  at: At = 'follows';
  /** The animal she guards. */
  private of: Steered | null = null;
  private readonly company: Company;
  private readonly follower: Follower;
  private asked = 0;
  private thinks = 0;
  private isHurt = false;
  /** Whom she goes for, how near she has got to that one, and s since she got nearer. And whom she leaves alone, and for how long. */
  private foe = '';
  private least = Infinity;
  private tries = 0;
  private leaves = '';
  private left = 0;
  private bites = false;

  constructor(private readonly o: GuardingOptions) {
    this.walker = new Walker(o.name, 0, o.body.kind, o.colony, o.body);
    this.walker.close = true;
    this.company = new Company(o.colony);
    this.follower = this.company.join(0);
  }

  /** From here on she goes by herself. `span`: how long the animal is, cm. */
  begins(of: Steered, span: number): void {
    const { walker: w, follower: f, company, o: { body, colony } } = this;
    this.of = of;
    company.track.breakOff();
    f.has = false;
    f.kept = Infinity;
    f.round = 0;
    f.behind.leave();
    // Out from under its legs, however big it is.
    f.turns = G.turns;
    f.least = G.least;
    f.spread = Math.max(1, (G.clear * span + G.room) / (PLACES.lengths[0] * w.length));
    this.at = 'follows';
    this.foe = this.leaves = '';
    this.thinks = 0;
    body.repose = 'up';
    w.forget();
    w.work = this.works(colony.wayOut(w));
  }

  /** The player is back in her: she stands where she is, and nothing of all this goes on. */
  ends(): void {
    const { walker: w, o: { body, abilities, hunt } } = this;
    this.of = null;
    w.work = null;
    w.forget();
    body.speed = body.mode === 'surface' ? 0 : body.speed;
    for (const id of ['bite', 'sting'] as const) abilities.letGo(id);
    hunt()?.leave(w.name);
  }

  /** Once a frame, instead of her player's step. `eye`: where the picture is taken from: she doesn't stand before it. */
  step(eye: Body | null, dt: number): void {
    const { of, walker: w, company, o: { body, colony, carries, bars, isCaught, pulls, pace } } = this;
    if (of === null || dt <= 0) return;
    company.lead(of.body, false, eye, dt);
    this.left -= dt;
    this.bites = false;
    const from = { at: body.at, height: body.height };
    if (carries(dt) || isCaught()) {
      this.at = 'held';
      pulls(dt);
      this.presses(true);
      if (isCaught()) w.stop();
      else w.clings();
    } else if (body.mode === 'air') {
      this.at = 'falls';
      stepAnt(body, STILL, colony.surface, colony.settings, dt);
      w.clings();
    } else {
      if ((this.thinks -= dt) <= 0) {
        this.thinks = THINKS;
        this.think();
      }
      w.free = Math.min(1, Math.max(0.02, pace()));
      w.tick(dt);
      heldOff(body, from, w.length, bars(), colony.surface);
    }
    if (!this.bites) this.presses(false);
  }

  // ---- What next ---------------------------------------------------------------------------------------------

  /** Her jaws are for it as often as they can be, or not at all. `sting`: her venom instead. */
  private presses(on: boolean, sting = false): void {
    const { abilities } = this.o;
    this.bites = on;
    for (const id of ['bite', 'sting'] as const) {
      const wants = on && (id === 'sting') === sting, { state, down } = abilities.now(id);
      if (!wants && down) abilities.letGo(id);
      else if (wants && state === 'ready') {
        abilities.press(id);
        abilities.letGo(id);
      }
    }
  }

  private think(): void {
    const { o: { health }, walker: w } = this, { share } = health(), was = this.at;
    this.isHurt = share < (this.isHurt ? HURT.again : HURT.quits);
    const danger = this.danger(), flees = danger !== null && (!this.dares(danger.name) || (danger.name === this.leaves && this.left > 0));
    if (danger !== null && !flees && this.o.hunt() === null) this.o.sets(danger.name);
    const hunt = this.goesFor();
    this.at = flees ? 'backs' : hunt !== null ? 'fights' : 'follows';
    if (this.at === was) return;
    w.forget();
    this.follower.kept = Infinity;
    this.follower.has = false;
  }

  private dares(name: string): boolean {
    return !this.isHurt && this.o.health().points > G.dares * this.o.worst(name);
  }

  /** The nearest to her of those who are after one of the two. */
  private danger(): Threat | null {
    const { o: { name, threats }, of, walker: w } = this;
    let best: Threat | null = null, least: number = G.leash;
    for (const t of threats()) {
      const far = w.farFrom(t);
      if ((t.after !== name && t.after !== of?.name) || far >= least) continue;
      least = far;
      best = t;
    }
    return best;
  }

  /** What there is to bite, if it is for her: as for one who goes along and assists. */
  private goesFor(): Hunt | null {
    const { of, o: { hunt, colony } } = this, now = hunt();
    if (of === null || now === null || !joins('assist', now.why) || !this.dares(now.prey) || (now.prey === this.leaves && this.left > 0)) return null;
    const to = now.toward(this.o.body, this.o.name);
    if (to === null) return null;
    const over = to.y - colony.heightAt(world(to.x, to.z)), { at, height } = of.body;
    if (over < -DEEP || over > HIGH || Math.hypot(to.x - at.wx, to.y - height, to.z - at.wz) > G.leash) return null;
    if (now.prey !== this.foe) {
      this.foe = now.prey;
      this.least = Infinity;
      this.tries = 0;
    }
    return now;
  }

  // ---- Doing it ----------------------------------------------------------------------------------------------

  private *works(out: readonly Vec3[]): Generator<undefined, void> {
    // Out of a worm's tunnel first, if that is where she is.
    yield* this.walker.passes(out, ALERT);
    for (;;) {
      if (this.at === 'fights') this.fights();
      else if (this.at === 'backs') this.backs();
      else this.follows();
      yield;
    }
  }

  private fights(): void {
    const { walker: w, o: { body, name, hunt, abilities, drowses } } = this, now = hunt(), to = now?.toward(body, name) ?? null;
    if (now === null || to === null) return w.stop();
    const goal = { at: world(to.x, to.z), height: to.y }, far = w.farFrom(goal), near = abilities.now('bite').near;
    w.doing = 'fights';
    this.presses(true, drowses(now.prey) && abilities.now('sting').state !== 'locked');
    if (near || far < this.least - 0.3) {
      this.least = Math.min(this.least, far);
      this.tries = 0;
    } else if ((this.tries += w.dt) > G.patience) {
      this.leaves = now.prey;
      this.left = G.forgets;
      this.thinks = 0;
    }
    // At it she stands and keeps her face to it.
    if (near) {
      if (w.faces(v3(to.x - body.at.wx, 0, to.z - body.at.wz), 8)) w.stop();
    } else if (far < 14) {
      w.forget();
      w.straightTo(goal, FASTEST);
    } else w.chase(goal, FASTEST, 5);
  }

  /** On the far side of the animal from whoever it is, and no nearer to that one than she has to be. */
  private backs(): void {
    const { walker: w, follower: f, of, o: { colony } } = this, t = this.danger();
    if (of === null || t === null) return this.follows();
    const { at } = of.body, x = at.wx - t.at.wx, z = at.wz - t.at.wz, l = Math.hypot(x, z) || 1, off = PLACES.lengths[0] * w.length * f.spread * G.behind, to = world(at.wx + (x / l) * off, at.wz + (z / l) * off);
    w.doing = 'escorts';
    if (w.flatTo({ at: to, height: 0 }) < w.length) return w.stop();
    if (!colony.isGood(to)) return this.follows();
    w.forget();
    w.across({ at: to, height: colony.heightAt(to) }, FASTEST);
  }

  private follows(): void {
    const { walker: w, company, follower: f, of, o: { body } } = this;
    if (of === null) return;
    w.doing = 'escorts';
    // Water ahead: round it by the way the animal went.
    if (f.mode === 'beside' && f.round <= 0 && body.mode === 'surface' && (this.isWet(of.body.at.wx, of.body.at.wz) || (f.has && this.isWet(f.place.x, f.place.z)) || this.isWet(body.at.wx + body.forward.x * FAR, body.at.wz + body.forward.z * FAR))) {
      f.round = ROUND;
      f.kept = Infinity;
    }
    company.follow(w, f, () => dice(7, this.asked += 1, 3));
  }

  /** Is there water a little way ahead of her, on the way there? */
  private isWet(wx: number, wz: number): boolean {
    const { body, colony: { surface } } = this.o, x = wx - body.at.wx, z = wz - body.at.wz, l = Math.hypot(x, z), far = Math.min(l, body.speed * AHEAD + NEAR);
    return l > 0.1 && surface.waterAt(world(body.at.wx + (x / l) * far, body.at.wz + (z / l) * far)) !== null;
  }

  /** Why, in a few words, for the DEV page and the tests. */
  get line(): string {
    return `your ant · ${this.at}${this.at === 'fights' ? ` ${this.foe}` : this.at === 'follows' ? ` ${this.follower.mode}` : ''}`;
  }
}
