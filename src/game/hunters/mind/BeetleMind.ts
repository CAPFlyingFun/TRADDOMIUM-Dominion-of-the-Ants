/**
 * THE STAG BEETLE WANTS TO BE LEFT ALONE (Kauaʻi's flightless one, *Apterocyclus honoluluensis*). It goes about slowly and grazes. It sees next to nothing, but whoever stands before its jaws it turns to and keeps an eye on. If she stays there it
 * goes off, unless she comes slowly and with something it likes (`Mind.isKind`). Only now and then does it begin with such a one (`Mind.wills`). Whoever bites it, stands on it or doesn't move from its side it always minds.
 *
 *   IT TURNS TO YOU    slowly. Its side and its back are where to be
 *   THE SIGN           it rears with its jaws wide. A moment before it is off its way is settled, and that is a straight line
 *   IT CHARGES         along that and nowhere else. Whoever is before its jaws is clamped and tossed away, whoever is only brushed by its side is shoved. The first one it meets stops it
 *   IT HAS MISSED      and stands there for a while: that is the time to get at its waist
 *   IT SHAKES ITSELF   when somebody hangs on it. That goes for all of them at once, and the first of the shaking is the sign
 *   THEY ARE AT ITS SIDES, where its jaws don't get: after two bites it shakes itself, and now and then it rears instead and charges straight on, out from among them. Then it can turn round to them
 *
 * ONE THAT BELONGS TO SOMEBODY goes up to whom it is told to go for, as near as it takes for a charge, and minds nobody else but whoever bites it.
 *
 * IT FOLLOWS NOBODY. Whoever goes a few steps away is soon forgotten, and it goes on grazing.
 *
 * WHAT IT LIVES ON is the sap that runs out of a stem, and what lies rotten on the ground. By night, when it is hungry, it goes to the nearest place there is some and eats until it is full. By day it sits at the foot of something and stays
 * there, for the cover.
 *
 * Pure. The server runs this file.
 */
import { v3 } from '../../vec';
import { isAnt } from '../../wildlife/habits';
import type { Table, TableFor } from '../../wildlife/pantry';
import { clamp, ramp } from '../acts';
import type { Act } from '../contract';
import { LONG } from '../beetle/plan';
import type { Doing, HunterSeat, Serves } from './contract';
import { Mind, wideOf, type Known } from './Mind';
import { BEETLE, type BeetleNumbers } from './numbers';

/** At its mean size, cm: from where to where ahead of its middle its jaws get hold of somebody while it charges (`JAWS` in `../places.ts`: their middle is 0.95 ahead then, and they reach 0.24), how far its trunk reaches ahead and back, and how thick that is. */
const JAWS = [0.7, 1.2] as const, TRUNK = [-0.45, 0.35] as const, THICK = 0.42;
/** It faces somebody, radians. */
const FACES = 0.2;
/** cm: higher than this over its feet nobody is in its way. */
const OVER = 0.6;
/** Having got hold of somebody it is as good as still after so long, s. */
const STOPS = 0.05;
/** How much a foe counts for being the one it was at already, radians, and for being the one it has been told to go for. */
const KEEPS = 0.5, TOLD = 100;
/** So many of the bites at its sides it forgets in a second. */
const EASES = 0.2;
/** s: so long it looks at somebody who only stands before it, and then it goes somewhere else. */
const GAZES = 3;
/** cm at its mean size: so near it stands to what it eats. And cm: when it can't get on no farther from there than this, it is as good as there. */
const TABLE = 0.9, NEARLY = 5;
/** To whom it has been told to go for it goes so near, of how far it rears at somebody, and so fast, of its charge. */
const UP_TO = 0.75, HURRIES = 0.7;
/** s: so long it doesn't look again when there was nothing, or no way there. And longer than this it is on its way nowhere. */
const LOOKS_AGAIN = 30, LONG_WAY = 60;

export class BeetleMind extends Mind<BeetleNumbers> {
  private foe: Known | null = null;
  /** Who stands before its jaws, the nearest of them, and s it has looked at somebody like that whom it doesn't mind. */
  private front: Known | null = null;
  private gazed = 0;
  /** s somebody has stood before its jaws; how often it has been bitten where they don't get, which it forgets again; and how often it has shaken itself for that since it last charged out. */
  private warned = 0;
  private bother = 0;
  private shook = 0;
  /** s it stands there yet. */
  private missed = 0;
  /** The charge it is at or about to make: its way is settled, whom it has got hold of, whether that has hurt her already, whom it has shoved, and how fast it is, cm/s. */
  private settled = false;
  private caught: Known | null = null;
  private squeezed = false;
  private readonly shoved: string[] = [];
  private speed = 0;
  /** What it wants of a place just now, the one it has picked for that, for how long it has been on its way there and how long it doesn't look for another, s. And it is there. */
  private seeks: TableFor | null = null;
  private table: Table | null = null;
  private onWay = 0;
  private looked = 0;
  private isThereNow = false;
  /** It has begun to eat, and isn't full yet. */
  private feeds: boolean;
  private readonly p = v3();

  constructor(seat: HunterSeat) {
    super(seat, BEETLE, LONG);
    this.feeds = seat.now?.doing === 'eats';
  }

  // ---- What it does next, the most urgent first ----------------------------------------------------

  protected chooses(dt: number): void {
    this.bother = Math.max(0, this.bother - dt * EASES);
    if (this.staggers(dt) || this.isHung(dt) || this.isCrowded()) return;
    if (this.pauses(dt)) return;
    this.picks(dt);
    const { foe, seat: { serves } } = this;
    if (serves !== undefined) this.serves(serves, dt);
    else if (foe !== null) this.faces(foe, dt);
    else if (!this.lingers(dt) && !this.letsBe(dt) && !this.keepsHouse(dt)) this.idles(dt, this.isOut);
  }

  protected override forgetsAll(): void {
    this.foe = null;
    this.leaves();
  }

  protected override pauses(dt: number): boolean {
    if (this.missed <= 0) return false;
    this.missed -= dt;
    this.eyes = null;
    this.begins('stands');
    this.stays(dt);
    return true;
  }

  /** What it does for whoever it belongs to. */
  private serves({ isFree }: Serves, dt: number): void {
    const { foe, tread, n, size } = this;
    this.gone = null;
    if (foe !== null && foe.far > n.far * size * UP_TO) {
      this.eyes = foe;
      this.begins('walks');
      this.wants = n.charges * size * HURRIES;
      if (!tread.walks(foe.who.at, this.wants, n.turns, dt)) this.stays(dt);
    } else if (foe !== null) this.faces(foe, dt);
    else if (!(isFree && this.keepsHouse(dt)) && !this.goesAlong(dt)) this.idles(dt, true);
  }

  protected get quickest(): number {
    return this.n.charges;
  }

  override get isAtEase(): boolean {
    return super.isAtEase && this.foe === null && this.missed <= 0;
  }

  protected override get doing(): Doing {
    return this.after === null && this.isThereNow ? (this.seeks === 'cover' ? 'rests' : 'eats') : this.table !== null && this.after === null ? 'about' : super.doing;
  }

  protected override get on(): string | null {
    return this.isThereNow && this.after === null && this.seeks !== 'cover' ? this.seeks : super.on;
  }

  // ---- What it lives on ----------------------------------------------------------------------------

  /** By night it eats when it is hungry, until it is full, and by day it sits under something. False: it does neither, for it isn't hungry or there is no such place. */
  private keepsHouse(dt: number): boolean {
    const { n, size, tread, table } = this, hides = !this.isOut;
    this.isThereNow = false;
    if (!hides && !this.isHungry && !this.feeds) {
      this.leaves();
      return false;
    }
    if (hides !== (this.seeks === 'cover')) this.leaves();
    if (table === null || this.table === null) return (this.looked -= dt) <= 0 && this.looksFor(hides);
    const far = Math.hypot(table.at.wx - tread.at.wx, table.at.wz - tread.at.wz) - table.round;
    if (far > TABLE * size && !(far < NEARLY && tread.goesRound)) {
      this.begins('walks');
      this.wants = n.walks * size;
      if ((this.onWay += dt) < LONG_WAY && tread.walks(table.at, this.wants, n.turns * 0.4, dt)) return true;
      if (far > NEARLY) {
        this.leaves();
        this.looked = LOOKS_AGAIN;
        return false;
      }
    }
    this.isThereNow = true;
    this.onWay = 0;
    this.eyes = null;
    this.begins('stands');
    this.stays(dt);
    if (hides) return true;
    this.fills(dt / this.habits.hunger.takes);
    this.feeds = this.hunger > 0;
    return true;
  }

  /** The nearest place for that. Of what it eats, first what it likes best. */
  private looksFor(hides: boolean): boolean {
    const { around: { finds }, habits: { eats }, n: { leash }, seat: { at: home } } = this, foods = hides ? ['cover'] as const : (['sap', 'litter'] as const).filter((what) => (eats[what] ?? 0) > 0).sort((a, b) => (eats[b] ?? 0) - (eats[a] ?? 0));
    this.looked = LOOKS_AGAIN;
    for (const what of foods) {
      this.table = finds?.(what, home, leash) ?? null;
      if (this.table === null) continue;
      this.seeks = what;
      this.stops();
      return true;
    }
    return false;
  }

  /** It has nothing more to do there. */
  private leaves(): void {
    this.table = this.seeks = null;
    this.feeds = false;
    this.onWay = this.looked = 0;
  }

  /** Whom it minds: of those who have given it a reason and those it begins with the one it has to turn least for. */
  private picks(dt: number): void {
    const { near, n, size, seat: { at: home, eager = false, serves }, tread: { at } } = this;
    let best: Known | null = null, least = Infinity;
    this.front = null;
    // Too far from its own place it minds only who bites it.
    const isFar = Math.hypot(at.wx - home.wx, at.wz - home.wz) > n.leash;
    for (const k of near) {
      const { who, far, off, bit, unseen } = k;
      if (this.isOn(k) || (who.flies && k.high > 2 * size)) continue;
      const isClose = !isFar && unseen === 0 && far < (n.minds + JAWS[0]) * size, stands = isClose && Math.abs(off) < n.front;
      if (stands && far < (this.front?.far ?? Infinity)) this.front = k;
      const minds = serves !== undefined ? this.isShown(who.name) || (bit < n.angry && !serves.isMeek && far < n.calms * size)
        : ((bit < n.angry || (eager && isAnt(who.what))) && far < n.calms * size) || (isClose && this.hasReason(k)) || (stands && this.wills(k) && (k === this.foe || this.warned > n.warns));
      if (!minds) continue;
      const counts = Math.abs(off) + 0.1 * far - (k === this.foe ? KEEPS : 0) - (serves !== undefined && this.isShown(who.name) ? TOLD : 0);
      if (counts >= least) continue;
      least = counts;
      best = k;
    }
    this.warned = this.front !== null ? this.warned + dt : Math.max(0, this.warned - dt);
    if (best !== null) {
      this.gone = null;
      if (this.foe === null) this.stops();
    } else if (this.foe !== null && !near.includes(this.foe)) this.loses(this.foe);
    this.foe = best;
    this.after = best?.who.name ?? null;
  }

  protected isBitten(k: Known): void {
    if (Math.abs(k.off) > FACES || this.isOn(k)) this.bother += 1;
  }

  /** Somebody stands before its jaws whom it doesn't mind. It turns to her and keeps an eye on her for a while, and if she is still there then it goes off. Whoever brings it something it turns to wherever she stands, and waits for. False: there is nobody, or it is on its way. */
  private letsBe(dt: number): boolean {
    const { near, tread, n, size } = this, guest = near.find((k) => k.unseen === 0 && k.far < (n.minds + JAWS[0]) * size && this.isKind(k)) ?? null, front = guest ?? this.front;
    if (front === null) this.gazed = Math.max(0, this.gazed - dt);
    if (front === null || (guest === null && this.gazed > GAZES)) return false;
    if (guest === null) this.gazed += dt;
    this.eyes = front;
    this.begins('watches');
    tread.turns(tread.heading + front.off, n.turns, dt);
    this.stays(dt);
    if (guest === null && this.gazed > GAZES) this.movesOff(front.who.at);
    return true;
  }

  /** It turns to whoever that is, and rears once it faces her. */
  private faces(k: Known, dt: number): void {
    const { n, size, tread } = this;
    this.eyes = k;
    this.begins('watches');
    const off = tread.turns(tread.heading + k.off, n.turns, dt);
    this.stays(dt);
    if (Math.abs(off) > FACES || k.far > n.far * size) return;
    this.threatens();
  }

  /** It rears, if it has the breath for a charge. */
  private threatens(): boolean {
    if (!this.hasBreath(this.attack('clamp').costs)) return false;
    this.settled = false;
    this.begins('rears');
    return true;
  }

  // ---- The charge ---------------------------------------------------------------------------------------

  protected during(dt: number): void {
    if (this.act === 'rears') this.rears(dt);
    else if (this.act === 'charges') this.charges(dt);
    else if (this.act === 'clamps') this.clamps(dt);
    else if (this.act === 'tosses') this.tosses(dt);
  }

  private rears(dt: number): void {
    const { n, tread, foe } = this;
    this.stays(dt);
    if (this.settled) return;
    // From here on it is a straight line, the way it faces.
    if (this.since >= this.lasts - n.fixes) this.settled = true;
    else if (foe !== null && this.near.includes(foe)) tread.turns(tread.heading + foe.off, n.steadies, dt);
  }

  private charges(dt: number): void {
    const { n, size, tread, near, p } = this, s = Math.sin(tread.heading), c = Math.cos(tread.heading);
    this.speed = this.wants = n.charges * size * ramp(0, n.starts, this.since);
    const isFree = tread.goes(s, c, this.speed, dt, true), come = this.speed * dt;
    let first: Known | null = null, least = Infinity;
    for (const k of near) {
      const { who } = k;
      if (this.isOn(k) || who.height - tread.height > OVER * size) continue;
      const { x, z } = this.fromIt(who.at, p), wide = wideOf(who), aside = Math.abs(x);
      // What it has come in this moment counts as well, or on a slow phone it would leap over somebody.
      if (aside < n.jaws * size + wide && z > JAWS[0] * size - come && z < JAWS[1] * size + wide && z < least) {
        least = z;
        first = k;
      } else if (aside < n.side * size + wide && z > TRUNK[0] * size - come && z < JAWS[0] * size + wide && !this.shoved.includes(who.name)) {
        this.shoved.push(who.name);
        this.strikes(k, 'shove', c * Math.sign(x) + s * 0.4, -s * Math.sign(x) + c * 0.4);
      }
    }
    if (first !== null) {
      this.caught = this.eyes = first;
      this.holds = first.who.name;
      this.squeezed = false;
      this.begins('clamps');
    } else if (!isFree) {
      // It has run into something.
      this.missed = this.between(n.misses);
      this.begins('stands');
    }
  }

  /** Its jaws are shut on her, and it squeezes. */
  private clamps(dt: number): void {
    const { caught, n, tread } = this;
    this.speed *= Math.exp(-dt / STOPS);
    if (this.speed > 0.3) tread.goes(Math.sin(tread.heading), Math.cos(tread.heading), this.speed, dt, true);
    else this.stays(dt);
    if (caught === null || this.squeezed || this.since < n.squeezes * this.lasts) return;
    this.squeezed = true;
    if (this.hasStill(caught)) this.strikes(caught, 'clamp');
    else this.caught = this.holds = null;
  }

  /** And away with her, up and to one side. */
  private tosses(dt: number): void {
    const { caught, n, tread: { heading } } = this;
    this.stays(dt);
    if (caught === null || this.since < n.flings * this.lasts) return;
    this.caught = this.holds = null;
    if (!this.hasStill(caught)) return;
    const way = heading + (this.roll() < 0.5 ? -0.7 : 0.7);
    this.strikes(caught, 'toss', Math.sin(way), Math.cos(way));
  }

  /** Is she still between its jaws? */
  private hasStill(k: Known): boolean {
    if (!this.near.includes(k)) return false;
    const { x, z } = this.fromIt(k.who.at, this.p), wide = wideOf(k.who);
    return Math.abs(x) < this.n.jaws * this.size * 1.5 + wide && z > 0 && z < JAWS[1] * this.size * 1.4 + wide;
  }

  protected ends(act: Act): void {
    if (act === 'rears') {
      if (!this.spends(this.attack('clamp').costs)) return;
      this.shoved.length = 0;
      this.begins('charges');
    } else if (act === 'charges') this.missed = this.between(this.n.misses);
    else if (act === 'clamps' && this.caught !== null) this.begins('tosses');
    else if (act === 'tosses' || act === 'clamps') this.missed = this.n.after;
  }

  // ---- Those at its sides ------------------------------------------------------------------------------------

  /** When it has been bitten often enough where its jaws don't get, it shakes itself: soon with several of them at it, and later with one. With several it does so by turns with charging out from among them, wherever it faces, and with one it does that less often (`alone`). */
  private isCrowded(): boolean {
    const { near, n, size } = this;
    if (this.bother < n.crowded) return false;
    const several = near.filter(({ bit, far }) => bit < n.angry && far < 2 * size).length > 1, breaksOut = this.shook >= (several ? 1 : n.alone);
    if (breaksOut) {
      if (!this.threatens()) return false;
    } else if (this.spends(this.attack('shake').costs)) this.begins('shakes');
    else return false;
    this.shook = breaksOut ? 0 : this.shook + 1;
    this.bother = 0;
    return true;
  }

  protected override sweeps(k: Known): boolean {
    return this.gapOf(k) < this.n.sweeps * this.size;
  }

  /** How far somebody is from its skin, cm, from hers. */
  private gapOf({ who }: Known): number {
    const { size } = this, { x, z } = this.fromIt(who.at, this.p), along = z - clamp(z, TRUNK[0] * size, TRUNK[1] * size);
    if (who.height - this.tread.height > (OVER + 0.3) * size) return Infinity;
    return Math.hypot(x, along) - THICK * size - wideOf(who);
  }
}
