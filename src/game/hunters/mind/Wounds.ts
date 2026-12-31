/**
 * HOW MUCH ONE OF THEM HAS LEFT, as a fight asks for it (`Wounded` in `contract.ts`). A bite is told here: how hard, at which of its places, and whose. What that part of it makes of a bite (`zones` in `data/hunters.json`) is reckoned in
 * here and nowhere else, and its mind hears of it. A blow by another animal (`struck`) has no place of its own: it counts as one at its middle, here and at the host alike.
 *
 * WHOSE WORD COUNTS. While somebody is at it, what is counted here, for here every bite is known first. It mends all the while, as the host has it (`mends` in `data/creatures.json`). Once nobody has touched it for longer than a fight goes on
 * without a bite, what the host says of it counts again, as it does for one that nobody has bitten here.
 *
 * Pure. The server runs this file.
 */
import { feltAt } from '../../fight/prey';
import { HEARD } from '../../fight/shares';
import { HARVEST } from '../../settings';
import { CREATURES } from '../../wild/species';
import { HUNTERS } from '../acts';
import type { Zone } from '../contract';
import { zoneOf } from '../places';
import type { Wounded } from './contract';
import type { Mind } from './Mind';
import { struckBy } from './numbers';

/** s: longer than a fight lasts in which nobody bites anybody (`FIGHT.done`). By then the host has been told what is left of it. */
const TOLD = 45;
/** s: it is taken for something to eat when it has been dead for `HARVEST.rests`. That is to be no sooner than so long after it has fallen over, however long that takes. */
const LIES = 0.15;

/** In a room so many points are left as long as the host hasn't said that it is dead. */
const LEAST = 1;

export class Wounds implements Wounded {
  readonly size: number;
  readonly most: number;
  health: number;
  since = 0;
  unhurt = Infinity;
  private was: Wounded['mood'] = 'fights';

  /** `left`: what it has left of its health, 0..1. Somebody may have been at it before. */
  constructor(private mind: Mind, left: number, private readonly isShared = false) {
    const { size, stats } = mind.seat;
    this.size = size;
    this.most = Math.max(1, Math.round(stats.health));
    this.health = this.most * Math.min(1, left);
  }

  /** It has another mind from now on: this phone goes on thinking for it where another has left off. */
  goesOnWith(mind: Mind): void {
    this.mind = mind;
  }

  /** What it has left, 0..1. */
  get left(): number {
    return this.health / this.most;
  }

  get mood(): Wounded['mood'] {
    return this.mind.isDead ? 'dead' : this.mind.moved.act === 'shakes' ? 'thrashes' : 'fights';
  }

  get wild(): number {
    return this.mind.wild;
  }

  /** Once for every step of its mind, before that. `left`: what the host says it has left, 0..1. */
  step(dt: number, left: number): void {
    const { mind: { isDead, moved: { act }, seat: { species } }, most, mood } = this;
    this.unhurt += dt;
    if (mood !== this.was) this.turns(mood);
    // One that was brought down in the air falls first, and lies there from then on.
    else if (!isDead || act === 'dies' || act === 'lies') this.since += dt;
    if (isDead) return;
    if (this.isShared) {
      // Others bite it as well, and the host counts all of it. Of what was bitten off here it may not have heard yet.
      this.health = Math.max(LEAST, this.unhurt > HEARD ? most * left : Math.min(this.health, most * left));
      if (left <= 0) this.falls();
      return;
    }
    this.health = this.unhurt > TOLD ? most * Math.min(1, left) : Math.min(most, this.health + (most / (CREATURES[species].mends * 60)) * dt);
    // Whoever has brought it down, dead is dead.
    if (left <= 0 || this.health <= 0) this.falls();
  }

  /** Somebody else has bitten it, on another phone, or (`place` -1) an animal there has struck it. How much that took the host says. */
  hears(points: number, place: number, who: string): void {
    const { mind, most } = this, { species } = mind.seat;
    if (!mind.isDead) mind.bitten(who, place < 0 ? 'middle' : zoneOf(species, place), (place < 0 ? struckBy(species, points) : this.countsAt(points, place)) / most);
  }

  bite(points: number, place: number, who: string): void {
    this.takes(this.countsAt(points, place), zoneOf(this.mind.seat.species, place), who);
  }

  /** Another animal has struck it, so hard. */
  struck(points: number, by: string): void {
    this.takes(struckBy(this.mind.seat.species, points), 'middle', by);
  }

  private takes(points: number, zone: Zone, who: string): void {
    const { mind, most } = this;
    if (mind.isDead) return;
    // In a room it is the host who says that it is dead.
    this.health = Math.max(this.isShared ? LEAST : 0, this.health - points);
    this.unhurt = 0;
    mind.bitten(who, zone, points / most);
    if (this.health <= 0) this.falls();
  }

  unbite(points: number, place: number): void {
    if (!this.mind.isDead) this.health = Math.min(this.most, this.health + this.countsAt(points, place));
  }

  private countsAt(points: number, place: number): number {
    return feltAt(this.mind.seat.species, place, points);
  }

  private falls(): void {
    const { mind } = this;
    this.health = 0;
    mind.dies();
    this.turns('dead');
    this.since = Math.min(0, HARVEST.rests - (HUNTERS[mind.seat.species].acts.dies ?? 0) - LIES);
  }

  private turns(mood: Wounded['mood']): void {
    this.was = mood;
    this.since = 0;
  }
}
