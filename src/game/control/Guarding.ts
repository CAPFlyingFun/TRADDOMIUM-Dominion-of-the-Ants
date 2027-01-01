/**
 * HER OWN ANT WHILE THE PLAYER GOES ABOUT AS AN ANIMAL (Joshua, 2026-12-31: “the original ant should become a protective AI companion rather than simply lying down”). She is walked like any ant that goes with somebody: the body is the
 * colony's `Walker`, how she keeps by the animal is the guardians' `Company`, and whom she goes for is what any of them in the mode Assist would (`orders/rules.ts`). Nothing of her is lent for it: her legs, her breath, her jaws, her level, her health.
 *
 * WHAT SHE IS AT goes by what is most urgent:
 *
 *   held      something has her in its jaws, or a web has her. In a web she pulls and bites as a thumb would
 *   falls     she was thrown, and comes down
 *   backs     somebody is after her or the animal, and she is badly hurt, or it would be her end, or she can't get at that one: she keeps on the far side of the animal, or runs if that is too far off
 *   fights    it goes for one of the two, or the animal is at it already: she bites it, by the button's own way (`Abilities`, `Fight`), so a bite of hers is worth, costs and takes what it always does. She stings only what somebody has
 *             begun to put to sleep, for her venom would lay down what the player wants to fight
 *   follows   half a metre to a metre behind the animal, by the way it went (`guard/follow.ts`, `trails`)
 *
 * SHE MAY BE FAR BEHIND (Joshua, 2026-12-31): a wolf spider or a fly is gone in no time, and she comes after it at her own speed, for as long as it takes. Nothing brings her there any faster. Whether she gets on at all is for `Stuck.ts` to say, and it is asked
 * twice a second. Alone back there she sees to herself: whoever goes for her she fights if she can, as `threat.ts` weighs it, and else she runs.
 *
 * WHAT SHE DOESN'T DO: eat or pick up anything, go down a hole or a worm's tunnel after somebody, or farther from the animal, or from where she is, than `leash` after anybody. Where the animal went she goes, and that never goes into water.
 *
 * ONE THING PUTS HER SOMEWHERE ELSE: when she is in the ground or in a stone, where nobody can be, and stays there. Then she is back where she last stood on something. Never for being far behind.
 *
 * Pure, but for the parts of the world it is handed.
 */
import { world } from '../../engine/world/coords';
import type { Abilities } from '../abilities/Abilities';
import { STILL, type AntBody } from '../ants/body';
import { stepAnt } from '../ants/motion';
import { allowedSpeed } from '../ants/paces';
import { ALERT, FASTEST } from '../colony/gaits';
import { dice } from '../colony/mind';
import { Walker, type Body, type Grounds } from '../colony/Walker';
import type { Hunt } from '../fight/contract';
import { heldOff, type Bar } from '../fight/inTheWay';
import type { Threat } from '../fight/threat';
import { Company, type Country, type Follower } from '../guard/follow';
import { GUARD_NUMBERS } from '../guard/contract';
import { newHit } from '../ground/surface';
import { joins } from '../orders/rules';
import { v3, type Vec3 } from '../vec';
import type { Steered } from './contract';
import { RIDE } from './ride';
import { Stuck } from './Stuck';
import { dares, type Dares } from './threat';

const { places: PLACES, thinks: THINKS } = GUARD_NUMBERS, { guards: G } = RIDE, [QUITS, AGAIN] = G.hurt;
/** cm: deeper than this under the ground somebody is where she doesn't go, and higher over it where she can't. */
const DEEP = 0.6, HIGH = 5;
/** cm a second look ahead goes when she runs from somebody. */
const RUNS = 20;
const hit = newHit();
/** So deep in something nobody can be, times her length, and after so many looks at her in a row that find her there she is taken out of it. */
const INSIDE = 0.6, SURE = 4;
/** s: of one who was too strong for her she speaks again only after nobody has been after either of them for so long. */
const QUIET = 20;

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
  /** What it has left of its health, 0..1, how fast one of its kind goes, cm/s, and how many of hers are at it besides her, the animal among them. */
  readonly left: (name: string) => number;
  readonly fastest: (name: string) => number;
  readonly helpers: (name: string) => number;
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
  /** Is she stuck? And who would be the end of her, until somebody has asked; and of whom that has been said already, and s since anybody was after either of them. */
  readonly stuck = new Stuck();
  private strong: string | null = null;
  private readonly told = new Set<string>();
  private quiet = 0;
  /** Where she last stood on something, and how often in a row she has been found inside of something since. */
  private stood: Body | null = null;
  private inside = 0;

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
    this.stuck.begins();
    this.told.clear();
    this.strong = this.stood = null;
    this.quiet = this.inside = 0;
    company.track.breakOff();
    company.crumbs.clear();
    company.drops = true;
    f.trails = G.follows;
    f.goes = false;
    f.crumb = -1;
    f.has = false;
    f.kept = Infinity;
    f.round = 0;
    f.behind.leave();
    // Out from under its legs, however big it is.
    f.spread = Math.max(1, (G.clear * span + G.room) / (PLACES.lengths[0] * w.length));
    this.at = 'follows';
    this.foe = this.leaves = '';
    this.thinks = 0;
    body.repose = 'up';
    w.forget();
    w.work = this.works(colony.wayOut(w));
  }

  /** It is before her and could take her up: she waits, or comes to its jaws (`to`). Null: nobody wants her. */
  calls(to: { readonly to: Body | null } | null): void {
    this.wanted = to;
  }
  private wanted: { readonly to: Body | null } | null = null;

  /** The player is back in her: she stands where she is, and nothing of all this goes on. */
  ends(): void {
    const { walker: w, o: { body, abilities, hunt } } = this;
    this.of = this.wanted = null;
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
    if (this.stuck.due(dt)) this.looksAfterHer(of);
  }

  /** Twice a second: does she get on, and is she anywhere where nobody can be? */
  private looksAfterHer(of: Steered): void {
    const { stuck, follower: f, company: { track }, walker: w, o: { body, colony: { surface, settings } } } = this, { at, height } = body, on = f.mode === 'behind';
    stuck.hears({
      at, height, to: of.body, left: this.at === 'follows' ? f.left : null, along: on ? { piece: track.piece, at: f.behind.way } : null, speed: allowedSpeed(body, FASTEST, body.spent, settings) * w.free, long: w.length,
      busy: this.at === 'fights' || this.at === 'backs' || (this.at === 'held' && !this.o.isCaught()),
    }, RIDE.stuck.every);
    if (this.at === 'held') return;
    const { distance } = surface.nearest(at, height, hit);
    if (distance > -INSIDE * w.length && Number.isFinite(height)) {
      this.inside = 0;
      if (body.mode === 'surface' && Math.abs(distance) < 0.1) this.stood = { at, height };
      return;
    }
    if ((this.inside += 1) < SURE) return;
    // It can't be, and it stays so: that is the game's fault, and not hers.
    this.inside = 0;
    const back = this.stood ?? { at, height: this.o.colony.heightAt(at) };
    w.put(back.at, back.height);
    w.forget();
    f.kept = Infinity;
  }

  /** Who would be the end of her, once for each, or null: nobody. */
  warns(): string | null {
    const { strong } = this;
    this.strong = null;
    return strong;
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
    this.isHurt = share < (this.isHurt ? AGAIN : QUITS);
    const danger = this.danger(), thinks = danger === null ? 'goes' : this.dares(danger.name, danger), flees = danger !== null && (thinks !== 'goes' || (danger.name === this.leaves && this.left > 0));
    this.quiet = danger === null ? this.quiet + THINKS : 0;
    if (this.quiet > QUIET) this.told.clear();
    if (danger !== null && thinks === 'strong' && !this.told.has(danger.name)) {
      this.told.add(danger.name);
      this.strong = danger.name;
    }
    if (danger !== null && !flees && this.o.hunt() === null) this.o.sets(danger.name);
    const hunt = this.goesFor();
    this.at = flees ? 'backs' : hunt !== null ? 'fights' : 'follows';
    if (this.at === was) return;
    w.forget();
    this.follower.kept = Infinity;
    this.follower.has = false;
  }

  private dares(name: string, by: Threat | null): Dares {
    const { o, isHurt, walker: w } = this;
    return dares({ points: o.health().points, isHurt, worst: o.worst(name), left: o.left(name), onHer: by === null || by.after === o.name, helpers: o.helpers(name), far: by === null ? Infinity : w.farFrom(by), isFaster: o.fastest(name) > allowedSpeed(o.body, FASTEST, o.body.spent, o.colony.settings) });
  }

  /** The nearest to her of those who are after one of the two: of her, near her, and of the animal, near that. */
  private danger(): Threat | null {
    const { o: { name, threats }, of, walker: w } = this;
    let best: Threat | null = null, least = Infinity;
    for (const t of threats()) {
      const far = w.farFrom(t), { at, height } = t, onHer = t.after === name;
      if ((!onHer && t.after !== of?.name) || far >= least || (onHer ? far : of === null ? Infinity : Math.hypot(at.wx - of.body.at.wx, height - of.body.height, at.wz - of.body.at.wz)) >= G.leash) continue;
      least = far;
      best = t;
    }
    return best;
  }

  /** Whom that one is after, if it is after anybody. */
  private threatOf(name: string): Threat | null {
    for (const t of this.o.threats()) if (t.name === name) return t;
    return null;
  }

  /** What there is to bite, if it is for her: as for one who goes along and assists. */
  private goesFor(): Hunt | null {
    const { of, o: { hunt, colony } } = this, now = hunt();
    if (of === null || now === null || !joins('assist', now.why) || this.dares(now.prey, this.threatOf(now.prey)) !== 'goes' || (now.prey === this.leaves && this.left > 0)) return null;
    const to = now.toward(this.o.body, this.o.name);
    if (to === null) return null;
    const over = to.y - colony.heightAt(world(to.x, to.z)), { at, height } = of.body;
    if (over < -DEEP || over > HIGH || (Math.hypot(to.x - at.wx, to.y - height, to.z - at.wz) > G.leash && this.walker.farFrom({ at: world(to.x, to.z), height: to.y }) > G.leash)) return null;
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

  /** On the far side of the animal from whoever it is, and no nearer to that one than she has to be. With the animal far off she runs from that one, and rather toward the animal than away from it. */
  private backs(): void {
    const { walker: w, follower: f, of, o: { colony } } = this, t = this.danger();
    if (of === null || t === null) return this.follows();
    const { at } = of.body, x = at.wx - t.at.wx, z = at.wz - t.at.wz, l = Math.hypot(x, z) || 1, off = PLACES.lengths[0] * w.length * f.spread * G.behind, to = world(at.wx + (x / l) * off, at.wz + (z / l) * off);
    w.doing = 'escorts';
    if (w.farFrom(of.body) > G.calls) return this.runs(t, of);
    if (w.flatTo({ at: to, height: 0 }) < w.length) return w.stop();
    if (!colony.isGood(to)) return this.follows();
    w.forget();
    w.across({ at: to, height: colony.heightAt(to) }, FASTEST);
  }

  private runs(from: Threat, of: Steered): void {
    const { walker: w, o: { body: { at }, colony } } = this, x = at.wx - from.at.wx, z = at.wz - from.at.wz, l = Math.hypot(x, z) || 1, tx = of.body.at.wx - at.wx, tz = of.body.at.wz - at.wz, tl = Math.hypot(tx, tz) || 1;
    // Half of it toward the animal, unless that one is in between.
    const k = (x * tx + z * tz) / (l * tl) > -0.3 ? 0.5 : 0, way = Math.atan2(z / l + (tz / tl) * k, x / l + (tx / tl) * k);
    w.forget();
    for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
      const to = world(at.wx + Math.cos(way + turn) * RUNS, at.wz + Math.sin(way + turn) * RUNS);
      if (colony.isGood(to) && colony.isFree(to)) return w.across({ at: to, height: colony.heightAt(to) }, FASTEST);
    }
    this.follows();
  }

  private waitsFor(to: Body | null): void {
    const { walker: w } = this;
    if (to === null || w.flatTo(to) < w.length * 0.4) return w.stop();
    w.forget();
    w.straightTo({ at: to.at, height: this.o.body.height }, ALERT);
  }

  private follows(): void {
    const { walker: w, company, follower: f, of } = this;
    if (of === null) return;
    w.doing = 'escorts';
    if (this.wanted !== null) return this.waitsFor(this.wanted.to);
    company.follow(w, f, () => dice(7, this.asked += 1, 3));
  }

  /** Why, in a few words, for the DEV page and the tests. */
  get line(): string {
    return `your ant · ${this.at}${this.at === 'fights' ? ` ${this.foe}` : this.at === 'follows' ? ` ${this.follower.mode}, ${this.follower.goes ? 'goes' : 'waits'}` : ''} · ${this.stuck.line}`;
  }
}
