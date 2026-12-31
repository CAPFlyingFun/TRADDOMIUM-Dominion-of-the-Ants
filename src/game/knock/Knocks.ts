/**
 * THE HOST'S PART OF PUTTING ANIMALS TO SLEEP AND FEEDING THEM WHILE THEY DO (`numbers.ts` has what is kept apart, `state.ts` how it goes by the time). It is told what has been found right (a sting, a helper's bite, a wound) and says what comes of it.
 *
 *   SHE STINGS IT       a dose comes on, by how strong she is. From then on those who help her put it to sleep as well, for a while, or for as long as they were told to (`leads`)
 *   IT FALLS ASLEEP     everybody lets go of it. Whoever did it has it to feed, if it is of a kind that can be won over that way. How well that begins goes by the health it has left
 *   SHE FEEDS IT        what she has in her jaws is laid before it, if that is anything it eats (`takesFood`), and it eats a portion whenever it is hungry again. Nothing but that wins it over
 *   SHE CALMS IT        and it sleeps on. That wins nothing, and costs nothing
 *   IN A ROOM           several may knock it out and feed it together. It will be whose dose put it to sleep, for one animal has one owner. When she has been gone from the room for longer than `HEIR`, or has no room for it, it will be whose who has
 *                       fed it most of those who are here (`heir`)
 *   SOMEBODY HURTS IT   and it is worth less. Dead, it is over
 *   IT WAKES UP         and is as wild as before. What it hadn't eaten lies there
 *   IT HAS EATEN ENOUGH and is hers, with so many levels on top
 *
 * Pure. The server runs this file.
 */
import type { Living } from '../ants/kinds';
import { jawsOf } from '../fight/prey';
import type { WorldSettings } from '../settings';
import { DROP } from '../tame/contract';
import type { Held } from '../tame/Tamer';
import { MEAL, needOf, tamingOf } from '../tame/trust';
import type { Vec3 } from '../vec';
import type { Being } from '../wild/contract';
import { CREATURES } from '../wild/species';
import type { Wilds } from '../wild/Wilds';
import { Drowsy, type Now } from './Drowsy';
import { foodWord, isFedAsleep, OF_LITTER, reachTo, takesFood, takesOf, TORPOR, wantsFood } from './numbers';
import { dosed, portionsIn, readDrowsing, type Attempt, type Drowsing, type Portion } from './state';

/** A player, as far as it matters here. */
export interface Knocker {
  /** The id that never changes. */
  readonly player: string;
  readonly at: Vec3;
}

export interface KnocksOptions {
  readonly wild: Wilds;
  readonly settings: () => WorldSettings;
  /** What she has to give: what is in her jaws, if it goes by that name, or a portion out of her second stomach (`DROP`). And it is given: she has it no more. */
  readonly holds: (player: string, name: string) => Held | null;
  readonly given: (player: string, name: string) => void;
  /** Why this player can't have another animal, or ''. */
  readonly noRoom: (player: string) => string;
  /** To everybody: how it is with these from now on, and who is wide awake again. */
  readonly tells: (all: readonly Drowsing[], gone: readonly string[]) => void;
  /** It sleeps: nobody holds on to it any more. */
  readonly sleeps: (name: string, by?: string) => void;
  /** It is this player's from now on. False: she isn't to be found. */
  readonly won: (player: string, it: Being, well: number, worldMs: number) => boolean;
  /** What it hadn't eaten lies there. */
  readonly leaves: (bag: readonly Portion[], at: Vec3) => void;
  readonly no: (player: string, words: string) => void;
  /** In a room, where several may be at one: is this player here just now? Left out: nobody else ever is. */
  readonly isHere?: (player: string) => boolean;
}

/** cm: she and the animal may have moved so far since the host heard of her. */
const MOVED = 5;
/** cm: no farther from where it was stung last than this it can have got before it fell asleep. */
const GOT_ON = 400;
/** ms of the world: one nobody has touched since for so long isn't gone for any more, whatever was said once. */
const FORGOTTEN = 300_000;

/** ms: whoever is gone from the room for so long has given it up. */
export const HEIR = 180_000;

export class Knocks {
  readonly drowsy: Drowsy;
  /** Who was at it last, by its name: whoever that is as it falls asleep has it to feed. */
  private readonly leads = new Map<string, string>();
  /** Since when the one it is to be isn't here, by its name, ms of the world. */
  private readonly missed = new Map<string, number>();

  constructor(private readonly options: KnocksOptions) {
    this.drowsy = new Drowsy(options.wild);
  }

  // ---- Until it sleeps -------------------------------------------------------------------------------

  /** As it is now, or wide awake. Null: it can't be put to sleep, or isn't there. */
  private asNow(name: string, worldMs: number): Now | null {
    const { drowsy, options: { wild, settings } } = this, was = drowsy.of(name, worldMs, settings());
    if (was !== null) return was;
    const who = wild.isIn(name, worldMs) ? wild.who(name, settings()) : null, takes = who === null ? null : takesOf(who, settings());
    return who === null || takes === null ? null : { who, takes, d: { name, generation: who.generation, torpor: 0, at: Math.round(worldMs), doses: [] }, asleep: false };
  }

  /** She has stung it, or somebody who helps this player has bitten it for that. */
  dosed(player: string, by: Living, how: 'sting' | 'help', name: string, spot: Vec3 | null, worldMs: number, share = 1): boolean {
    const now = this.asNow(name, worldMs);
    if (now === null) return false;
    const { atOnce, slowly, seconds } = TORPOR[how], k = jawsOf(by) * share * this.options.settings().knockPower;
    if (!now.asleep) this.leads.set(name, player);
    this.write({
      ...dosed(now.d, now.takes, { atOnce: atOnce * k, slowly: slowly * k, seconds }, worldMs), ...(spot === null ? {} : { spot }),
      // Whoever only helps goes by what she wants.
      ...(how === 'sting' ? { until: Math.round(worldMs + TORPOR.intent.lasts * 1000) } : {}),
    }, worldMs);
    return true;
  }

  /** Somebody was told to go for it, to kill or to put it to sleep. */
  told(player: string, name: string, order: 'attack' | 'knockout', worldMs: number): void {
    const now = this.asNow(name, worldMs);
    if (now === null || (order === 'attack' && this.drowsy.written(name) === null)) return;
    const { told: _, until: __, ...d } = now.d;
    if (order === 'knockout' && !now.asleep) this.leads.set(name, player);
    this.write(order === 'attack' ? d : { ...d, told: true }, worldMs);
  }

  /** Written down, and everybody hears of it. It may have fallen asleep since the last look round, and whoever stings it then, or says where it lies, is the first who comes upon it: that it sleeps is seen to here, whoever that is, or nobody could ever win it over. */
  private write(d: Drowsing, worldMs: number): void {
    const was = this.drowsy.written(d.name), slept = was?.generation === d.generation && was.slept !== undefined;
    const next = d.slept !== undefined && !slept ? this.sleeps(d, worldMs) : d;
    this.drowsy.put(next);
    this.options.tells([next], []);
  }

  private sleeps(was: Drowsing, worldMs: number): Drowsing {
    // From now on nobody who helps touches it, for as long as it sleeps, until somebody says so (`told`).
    const d: Drowsing = { ...was, told: true };
    const { wild, settings } = this.options, who = wild.who(d.name, settings()), by = this.leads.get(d.name);
    this.leads.delete(d.name);
    const isPupil = who !== null && isFedAsleep(who.species);
    this.options.sleeps(d.name, isPupil ? by : undefined);
    if (!isPupil) return d;
    return { ...d, attempt: { ...(by === undefined ? {} : { by }), trust: 0, well: Math.min(1, wild.leftOf(d.name, worldMs) / TORPOR.quality.clean), ate: 0, bag: [], next: Math.round((d.slept ?? worldMs) + TORPOR.food.first * 1000) } };
  }

  /** Out of a save. A worm that was put to sleep before anybody could win one over (up to v3.0.106) sleeps on, and can be fed from now on by whoever is first. */
  private begun(d: Drowsing): Drowsing {
    const { wild, settings } = this.options, species = d.slept === undefined || d.attempt !== undefined ? undefined : wild.who(d.name, settings())?.species;
    return species === undefined || !isFedAsleep(species) ? d : { ...d, attempt: { trust: 0, well: Math.min(1, wild.leftOf(d.name, d.at) / TORPOR.quality.clean), ate: 0, bag: [], next: Math.round((d.slept ?? d.at) + TORPOR.food.first * 1000) } };
  }

  /** It has lost so much of all its health, 0..1. While it sleeps that is what makes it worth less. */
  hurt(name: string, share: number, worldMs: number): void {
    const now = this.drowsy.size === 0 ? null : this.drowsy.of(name, worldMs, this.options.settings()), attempt = now?.d.attempt;
    if (now === null || !now.asleep || attempt === undefined || !(share > 0)) return;
    this.write({ ...now.d, attempt: { ...attempt, well: Math.max(0, attempt.well - TORPOR.quality.hurt * share * this.options.settings().tameLoss) } }, worldMs);
  }

  // ---- While it sleeps ---------------------------------------------------------------------------------

  /** One of them that sleeps, with her right beside it, or why nothing comes of it. */
  private beside({ player, at }: Knocker, name: string, generation: number, worldMs: number): Now | null {
    const now = this.drowsy.of(name, worldMs, this.options.settings()), spot = now?.d.spot;
    if (now === null || !now.asleep || now.d.generation !== generation) {
      this.options.no(player, 'It isn’t asleep any more');
      return null;
    }
    if (spot !== undefined && Math.hypot(at.x - spot.x, at.y - spot.y, at.z - spot.z) > reachTo(now.who) + MOVED) {
      this.options.no(player, 'Get closer to it');
      return null;
    }
    return now;
  }

  /** Where it lies: it doesn't fall asleep where it was stung last, but a while after that, and has run on until then. True: that has to be written down. */
  lies(name: string, generation: number, spot: Vec3, worldMs: number): boolean {
    const now = this.drowsy.of(name, worldMs, this.options.settings()), was = now?.d.spot;
    if (now === null || !now.asleep || now.d.generation !== generation || (was !== undefined && Math.hypot(spot.x - was.x, spot.y - was.y, spot.z - was.z) > GOT_ON)) return false;
    this.write({ ...now.d, spot }, worldMs);
    return true;
  }

  /** She lays what she has in her jaws or her inventory before it: a piece of meat, something that rots on the ground, or a drop out of her second stomach. That it does rot, and is no pebble, only her phone can tell. True: that has to be written down. */
  feeds(her: Knocker, name: string, generation: number, gives: string, worldMs: number): boolean {
    const { holds, given, noRoom, no } = this.options, { player } = her, now = this.beside(her, name, generation, worldMs);
    if (now === null) return false;
    const { d, who } = now, { attempt } = d, has = holds(player, gives), kind = CREATURES[who.species].name;
    if (attempt === undefined) {
      no(player, `${kind}: food won’t win this one over`);
      return false;
    }
    if (this.options.isHere === undefined && attempt.by !== undefined && attempt.by !== player) {
      no(player, 'Somebody else is taming it');
      return false;
    }
    // Whoever only helps to feed it needs no room for it.
    const full = attempt.by === undefined || attempt.by === player ? noRoom(player) : '';
    if (full !== '') {
      no(player, full);
      return false;
    }
    const word = foodWord(who.species), what = has === null ? undefined : has.of ?? OF_LITTER;
    if (has === null || what === undefined) {
      no(player, gives === DROP ? 'Your reserve stomach is empty' : `Bring it ${word} in your jaws`);
      return false;
    }
    if (!takesFood(who.species, what)) {
      no(player, `It doesn’t eat that. Bring it ${word}`);
      return false;
    }
    if (portionsIn(attempt.bag) >= TORPOR.food.most) {
      no(player, 'There is plenty of food before it');
      return false;
    }
    given(player, gives);
    this.lays(now, attempt, player, what, has.holds, worldMs);
    return true;
  }

  /** One of those who help this player has brought it something, a piece of meat or, without `of`, what rots on the ground (`Host.onDeliver`). False: it goes to nobody, and lies there. */
  brings(player: string, name: string, { of = OF_LITTER, holds }: Held, at: Vec3, worldMs: number): boolean {
    const now = this.drowsy.of(name, worldMs, this.options.settings()), attempt = now?.d.attempt, spot = now?.d.spot;
    if (now === null || !now.asleep || attempt === undefined || !takesFood(now.who.species, of) || (this.options.isHere === undefined && attempt.by !== undefined && attempt.by !== player) || portionsIn(attempt.bag) >= TORPOR.food.most) return false;
    if (spot !== undefined && Math.hypot(at.x - spot.x, at.y - spot.y, at.z - spot.z) > reachTo(now.who) + MOVED) return false;
    this.lays(now, attempt, player, of, holds, worldMs);
    return true;
  }

  private lays({ d }: Now, attempt: Attempt, player: string, of: string, holds: number, worldMs: number): void {
    const many = Math.min(TORPOR.food.most - portionsIn(attempt.bag), Math.max(1, Math.round(holds / TORPOR.food.portion))), same = attempt.bag.find((p) => p.of === of);
    const bag = same === undefined ? [...attempt.bag, { of, many }] : attempt.bag.map((p) => (p === same ? { ...p, many: p.many + many } : p));
    const by = attempt.by ?? player, was = attempt.fed ?? [], fed = was.some(([who]) => who === player) ? was.map(([who, n]) => [who, who === player ? n + many : n] as const) : [...was, [player, many] as const];
    this.write({ ...d, attempt: { ...attempt, by, ...(this.options.isHere === undefined ? {} : { fed }), bag, next: Math.max(attempt.next, Math.round(worldMs)) } }, worldMs);
  }

  /** She dabs a drop of venom on its feelers, and it sleeps on. */
  calms(her: Knocker, by: Living, name: string, generation: number, worldMs: number): boolean {
    const now = this.beside(her, name, generation, worldMs);
    if (now === null) return false;
    const { d, takes } = now, { attempt } = d, left = attempt?.calmed === undefined ? 0 : TORPOR.calm.every - (worldMs - attempt.calmed) / 1000;
    if (attempt === undefined) {
      this.options.no(her.player, 'Sting it again to keep it asleep');
      return false;
    }
    if (left > 0.5) {
      this.options.no(her.player, `Your venom is used up. Again in ${Math.ceil(left)} s`);
      return false;
    }
    this.write({ ...d, torpor: Math.min(takes.most, d.torpor + TORPOR.calm.worth * takes.most * Math.min(1, jawsOf(by)) * this.options.settings().sedative), attempt: { ...attempt, calmed: Math.round(worldMs) } }, worldMs);
    return true;
  }

  // ---- The time -------------------------------------------------------------------------------------------

  /** Now and then. True: something has to be written down. */
  step(worldMs: number): boolean {
    let news = false;
    for (const name of this.drowsy.names()) news = this.passes(name, worldMs) || news;
    return news;
  }

  private passes(name: string, worldMs: number): boolean {
    const { drowsy, options: { settings, wild } } = this, was = drowsy.written(name), now = drowsy.of(name, worldMs, settings());
    if (was === null) return false;
    if (now === null || !wild.isIn(name, worldMs)) {
      this.over(name, was.slept !== undefined || now !== null);
      return true;
    }
    if (now.asleep && was.slept === undefined) {
      this.write(now.d, worldMs);
      return true;
    }
    if (!now.asleep && now.d.torpor <= 0 && worldMs - was.at > FORGOTTEN) {
      this.over(name, false);
      return true;
    }
    return now.asleep && now.d.attempt !== undefined && (this.passesOn(now, now.d.attempt, worldMs) || this.eats(now, now.d.attempt, worldMs));
  }

  /** She it was to be is gone for good, or has no room for it any more: then it will be somebody else's, if anybody else has fed it. True: it is. */
  private passesOn({ d }: Now, attempt: Attempt, worldMs: number): boolean {
    const { missed, options: { isHere, noRoom } } = this, { by } = attempt;
    if (isHere === undefined || by === undefined) return false;
    const isFull = noRoom(by) !== '';
    if (isHere(by) && !isFull) {
      missed.delete(d.name);
      return false;
    }
    const since = missed.get(d.name) ?? worldMs;
    missed.set(d.name, since);
    if (!isFull && worldMs - since < HEIR) return false;
    const heir = heirOf(attempt, (who) => who !== by && isHere(who) && noRoom(who) === '');
    if (heir === null) return false;
    missed.delete(d.name);
    this.write({ ...d, attempt: { ...attempt, by: heir } }, worldMs);
    return true;
  }

  /** It is hungry again, and there is something for it. */
  private eats({ who, d }: Now, attempt: Attempt, worldMs: number): boolean {
    if (attempt.next > worldMs || attempt.bag.length === 0) return false;
    const { species, level, name } = who, { won, settings } = this.options, best = attempt.bag.reduce((a, b) => (wantsFood(species, b.of) > wantsFood(species, a.of) ? b : a)), wants = wantsFood(species, best.of);
    const bag = attempt.bag.flatMap((p) => (p !== best ? [p] : p.many > 1 ? [{ ...p, many: p.many - 1 }] : []));
    const next: Attempt = {
      ...attempt, bag, ate: attempt.ate + 1, trust: attempt.trust + MEAL.worth * (MEAL.least + (1 - MEAL.least) * wants), well: Math.max(0, attempt.well - TORPOR.quality.poor * (1 - wants) * this.options.settings().tameLoss),
      next: Math.round(worldMs + (tamingOf(species).every * 1000) / Math.max(0.01, settings().tameSpeed)),
    };
    if (next.trust >= needOf(species, level) - 1e-6 && next.by !== undefined && won(next.by, who, next.well, worldMs)) {
      this.leavesBag({ ...d, attempt: next });
      drops(this.drowsy, name, this.options);
      return true;
    }
    this.write({ ...d, attempt: next }, worldMs);
    return true;
  }

  private leavesBag({ attempt, spot }: Drowsing): void {
    if (attempt !== undefined && spot !== undefined && attempt.bag.length > 0) this.options.leaves(attempt.bag, spot);
  }

  /** It has woken up, is dead, or is somebody's. `slept`: what lay before it lies there still. */
  over(name: string, slept = true): void {
    const was = this.drowsy.written(name);
    this.leads.delete(name);
    this.missed.delete(name);
    if (was === null) return;
    if (slept) this.leavesBag(was);
    drops(this.drowsy, name, this.options);
  }

  // ---- A save ------------------------------------------------------------------------------------------------

  list(): Drowsing[] {
    return this.drowsy.names().flatMap((name) => this.drowsy.written(name) ?? []);
  }

  open(raw: unknown): void {
    this.drowsy.clear();
    for (const one of (Array.isArray(raw) ? raw : []).slice(0, 100)) {
      const d = readDrowsing(one);
      if (d !== null) this.drowsy.put(this.begun(d));
    }
  }
}

function drops(drowsy: Drowsy, name: string, { tells }: Pick<KnocksOptions, 'tells'>): void {
  if (drowsy.over(name)) tells([], [name]);
}

/** Who has laid most before it, of those who may have it. Of two who have done as much whoever began sooner. Null: nobody. */
export function heirOf({ fed = [] }: Attempt, may: (who: string) => boolean): string | null {
  let best: readonly [string, number] | null = null;
  for (const one of fed) if (may(one[0]) && (best === null || one[1] > best[1])) best = one;
  return best?.[0] ?? null;
}

/** As one player is told of it: whose it is to feed she hears only of her own, and what lies before it as well. */
export function forPlayer(d: Drowsing, player: string, isRoom = false): Drowsing {
  const { attempt } = d;
  if (attempt === undefined) return d;
  const { by, fed: _, ...rest } = attempt;
  // In a room everybody may feed it, so everybody hears what lies there.
  return { ...d, attempt: by === player ? { ...rest, mine: true } : { ...rest, bag: by === undefined || isRoom ? rest.bag : [], ...(isRoom && by !== undefined ? { helps: true as const } : {}) } };
}
