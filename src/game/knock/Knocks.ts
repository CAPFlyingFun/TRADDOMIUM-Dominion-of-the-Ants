/**
 * THE HOST'S PART OF PUTTING ANIMALS TO SLEEP AND FEEDING THEM WHILE THEY DO (`numbers.ts` has what is kept apart, `state.ts` how it goes by the time). It is told what has been found right (a sting, a helper's bite, a wound) and says what comes of it.
 *
 *   SHE STINGS IT       a dose comes on, by how strong she is. From then on those who help her put it to sleep as well, for a while, or for as long as they were told to (`leads`)
 *   IT FALLS ASLEEP     everybody lets go of it. Whoever did it has it to feed, if it is of a kind that can be won over that way. How well that begins goes by the health it has left
 *   SHE FEEDS IT        what she has in her jaws is laid before it, if that is anything it eats (`takesFood`), and it eats a portion whenever it is hungry again. Nothing but that wins it over
 *   SHE CALMS IT        and it sleeps on. That wins nothing, and costs nothing
 *   IN A ROOM           several may knock it out and feed it together, and what each of them does is written down (`Part`). Tamed it belongs to nobody at first: one after another is asked, and then it is for whoever claims it (`claim.ts`)
 *   SOMEBODY HURTS IT   and it is worth less. Dead, it is over
 *   IT WAKES UP         and is as wild as before. What it hadn't eaten lies there
 *   IT HAS EATEN ENOUGH and is hers, with so many levels on top, or in a room for one of them to claim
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
import { OWNING, type Deed } from '../own/contract';
import { CREATURES } from '../wild/species';
import type { Wilds } from '../wild/Wilds';
import { claimFor, firstOf, forAll, offeredOn, teamOf, waited, withPart, type Claim, type Part } from './claim';
import { Drowsy, type Now } from './Drowsy';
import { foodWord, isFedAsleep, OF_LITTER, reachTo, takesFood, takesOf, TORPOR, wantsFood } from './numbers';
import { signatureOf, stingRow, woundOf, type StingRow } from './stings';
import { ailsAt, dosed, portionsIn, readDrowsing, withAil, woundsClosed, type Attempt, type Drowsing, type Portion } from './state';
import type { AbilityId } from '../abilities/table';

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
  /** A wound a sting left open has taken so many points off it, and whose sting it was. Left out: nothing of the kind ever happens (a phone's copy). */
  readonly hurts?: (name: string, points: number, by?: string) => void;
  /** It is this player's from now on. `team`: who has helped to win it over. False: she isn't to be found. */
  readonly won: (player: string, it: Being, well: number, worldMs: number, team: readonly string[]) => boolean;
  /** In a room: it is tamed. Those who had a part in that get something for it. */
  readonly tamed?: (it: Being, parts: readonly Part[]) => void;
  /** Nobody has claimed it, and it is as wild as before. */
  readonly wildAgain?: (it: Being, team: readonly string[]) => void;
  /** What it hadn't eaten lies there. */
  readonly leaves: (bag: readonly Portion[], at: Vec3) => void;
  readonly no: (player: string, words: string) => void;
  /** In a room, where several may be at one: where this player is just now, or null: she isn't here. Left out: nobody else ever is. */
  readonly whereIs?: (player: string) => Vec3 | null;
}

/** cm: she and the animal may have moved so far since the host heard of her. */
const MOVED = 5;
/** cm: no farther from where it was stung last than this it can have got before it fell asleep. */
const GOT_ON = 400;
/** ms of the world: one nobody has touched since for so long isn't gone for any more, whatever was said once. */
const FORGOTTEN = 300_000;

/** ms from one look to the next: when more has gone by nobody was here, and that doesn't count for those who wait to be claimed. */
const HOLDS = 5000;
/** One of those a sleeping one has to be kept safe from. */
interface Threat {
  readonly of: string;
  readonly until: number;
}

export class Knocks {
  readonly drowsy: Drowsy;
  /** Who was at it last, by its name: whoever that is as it falls asleep has it to feed. */
  private readonly leads = new Map<string, string>();
  /** Wild animals that have gone for one that sleeps, or for somebody beside it, by their names. */
  private readonly threats = new Map<string, Threat>();
  /** When it was looked round last, ms of the world. Null: not yet. */
  private lookedAt: number | null = null;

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

  private get isRoom(): boolean {
    return this.options.whereIs !== undefined;
  }

  /** What she has done for it, written beside the rest. Alone there is nobody to share it with. */
  private with(d: Drowsing, player: string, what: Deed, much: number, worldMs: number): Drowsing {
    const parts = this.isRoom ? withPart(d.parts, player, what, much, worldMs) : [];
    return parts.length === 0 ? d : { ...d, parts };
  }

  /** She has stung it, with one of her species' stings (`stings.ts`), or somebody who helps this player has bitten it for that. */
  dosed(player: string, by: Living, how: 'help' | AbilityId, name: string, spot: Vec3 | null, worldMs: number, share = 1): boolean {
    const now = this.asNow(name, worldMs);
    if (now === null || now.d.claim !== undefined) return false;
    const sting = how === 'help' ? null : stingRow(by.speciesId, how) ?? signatureOf(by.speciesId);
    const { atOnce, slowly, seconds } = sting === null ? TORPOR.help : { atOnce: 0, slowly: sting.torpor, seconds: sting.seconds };
    const k = jawsOf(by) * share * this.options.settings().knockPower;
    if (!now.asleep) this.leads.set(name, player);
    const was = this.with(now.d, player, now.asleep ? 'calm' : 'torpor', (atOnce + slowly) * k, worldMs);
    this.write({
      ...dosed(sting === null || how === 'help' ? was : this.leaves(was, sting, how, by, player, now.asleep, worldMs), now.takes, { atOnce: atOnce * k, slowly: slowly * k, seconds }, worldMs), ...(spot === null ? {} : { spot }),
      // Whoever only helps goes by what she wants.
      ...(sting === null ? {} : { until: Math.round(worldMs + TORPOR.intent.lasts * 1000) }),
    }, worldMs);
    return true;
  }

  /** What that sting leaves in it besides the torpor (`Ail`). A wound is for one that is awake: one that lies senseless takes nothing more from it. */
  private leaves(d: Drowsing, sting: StingRow, id: AbilityId, by: Living, player: string, asleep: boolean, worldMs: number): Drowsing {
    const { lingers, drains, slows, marks } = sting, from = Math.round(worldMs);
    let now = d;
    if (lingers !== undefined && !asleep) now = withAil(now, { of: woundOf(id), strong: lingers.points * jawsOf(by), from, until: from + lingers.seconds * 1000, by: player });
    if (slows !== undefined) now = withAil(now, { of: 'tired', strong: drains ?? 0, from, until: from + slows * 1000, by: player });
    if (marks !== undefined) now = withAil(now, { of: 'marked', strong: 1, from, until: from + marks * 1000, by: player });
    return now;
  }

  /** Somebody was told to go for it, to kill or to put it to sleep. */
  told(player: string, name: string, order: 'attack' | 'knockout', worldMs: number): void {
    const now = this.asNow(name, worldMs);
    if (now === null || now.d.claim !== undefined || (order === 'attack' && this.drowsy.written(name) === null)) return;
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
    // From now on nobody who helps touches it, for as long as it sleeps, until somebody says so (`told`). What a sting left open closes: health is what it was then (Joshua, 2026-12-31).
    const d: Drowsing = { ...woundsClosed(was), told: true };
    const { wild, settings } = this.options, who = wild.who(d.name, settings()), by = this.leads.get(d.name);
    this.leads.delete(d.name);
    const isPupil = who !== null && isFedAsleep(who.species);
    this.options.sleeps(d.name, isPupil ? by : undefined);
    if (!isPupil) return d;
    return { ...d, attempt: { ...(by === undefined || this.isRoom ? {} : { by }), trust: 0, well: Math.min(1, wild.leftOf(d.name, worldMs) / TORPOR.quality.clean), ate: 0, bag: [], next: Math.round((d.slept ?? worldMs) + TORPOR.food.first * 1000) } };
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
    if (now === null || !(now.asleep || now.d.claim !== undefined) || now.d.generation !== generation || (was !== undefined && Math.hypot(spot.x - was.x, spot.y - was.y, spot.z - was.z) > GOT_ON)) return false;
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
    if (!this.isRoom && attempt.by !== undefined && attempt.by !== player) {
      no(player, 'Somebody else is taming it');
      return false;
    }
    // In a room it is nobody's yet: whether she has room for it counts when she claims it.
    const full = this.isRoom ? '' : noRoom(player);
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
    if (now === null || !now.asleep || attempt === undefined || !takesFood(now.who.species, of) || (!this.isRoom && attempt.by !== undefined && attempt.by !== player) || portionsIn(attempt.bag) >= TORPOR.food.most) return false;
    if (spot !== undefined && Math.hypot(at.x - spot.x, at.y - spot.y, at.z - spot.z) > reachTo(now.who) + MOVED) return false;
    this.lays(now, attempt, player, of, holds, worldMs);
    return true;
  }

  private lays({ d }: Now, attempt: Attempt, player: string, of: string, holds: number, worldMs: number): void {
    const many = Math.min(TORPOR.food.most - portionsIn(attempt.bag), Math.max(1, Math.round(holds / TORPOR.food.portion))), same = attempt.bag.find((p) => p.of === of);
    const bag = same === undefined ? [...attempt.bag, { of, many }] : attempt.bag.map((p) => (p === same ? { ...p, many: p.many + many } : p));
    this.write({ ...this.with(d, player, 'food', many, worldMs), attempt: { ...attempt, ...(this.isRoom ? {} : { by: attempt.by ?? player }), bag, next: Math.max(attempt.next, Math.round(worldMs)) } }, worldMs);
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
    const much = TORPOR.calm.worth * takes.most * Math.min(1, jawsOf(by)) * this.options.settings().sedative;
    this.write({ ...this.with(d, her.player, 'calm', much, worldMs), torpor: Math.min(takes.most, d.torpor + much), attempt: { ...attempt, calmed: Math.round(worldMs) } }, worldMs);
    return true;
  }

  // ---- The time -------------------------------------------------------------------------------------------

  /** Now and then. `isEmpty`: nobody is here, and nobody could claim anything. True: something has to be written down. */
  step(worldMs: number, isEmpty = false): boolean {
    let news = false;
    const gone = this.lookedAt === null ? 0 : worldMs - this.lookedAt;
    this.lookedAt = worldMs;
    if (gone > 0) this.wounds(gone / 1000, worldMs);
    if (gone > 0 && (isEmpty || gone > HOLDS)) for (const name of this.drowsy.names()) {
      const d = this.drowsy.written(name);
      if (d?.claim !== undefined) this.isFor(d, waited(d.claim, gone), worldMs);
    }
    for (const name of this.drowsy.names()) news = this.passes(name, worldMs) || news;
    return news;
  }

  /**
   * What an open wound takes in those seconds. It counts as a bite of hers whose sting it was (`hurts`), so what she learns from it, what there is to eat of it and
   * her part in taming it are hers, and the animal trusts her the less. One that lies senseless has no open wound (`woundsClosed`).
   */
  private wounds(seconds: number, worldMs: number): void {
    const { hurts } = this.options;
    if (hurts === undefined || this.drowsy.size === 0) return;
    for (const name of this.drowsy.names()) {
      const d = this.drowsy.written(name);
      if (d === null || d.slept !== undefined || d.claim !== undefined) continue;
      for (const ail of ailsAt(d, worldMs - seconds * 1000)) {
        // Only as far as it still ran in those seconds.
        if (ail.of !== 'venom' && ail.of !== 'festering') continue;
        const over = Math.min(seconds, (ail.until - (worldMs - seconds * 1000)) / 1000);
        if (over > 0) hurts(name, ail.strong * over, ail.by);
      }
    }
  }

  private passes(name: string, worldMs: number): boolean {
    const { drowsy, options: { settings, wild } } = this, was = drowsy.written(name), now = drowsy.of(name, worldMs, settings());
    if (was === null) return false;
    if (now === null || !wild.isIn(name, worldMs)) {
      this.over(name, was.slept !== undefined || now !== null);
      return true;
    }
    if (was.claim !== undefined) return this.waits(was, was.claim, worldMs);
    if (now.asleep && was.slept === undefined) {
      this.write(now.d, worldMs);
      return true;
    }
    if (!now.asleep && now.d.torpor <= 0 && worldMs - was.at > FORGOTTEN) {
      this.over(name, false);
      return true;
    }
    return now.asleep && now.d.attempt !== undefined && this.eats(now, now.d.attempt, worldMs);
  }

  // ---- Tamed, and nobody's yet (`claim.ts`) ------------------------------------------------------------------

  /** It is tamed. In peace that is said from outside: `parts`, who has fed or stroked it, she whose trust was full first. */
  tames(who: Being, d: Drowsing, well: number, parts: readonly Part[], worldMs: number): void {
    const { settings, sleeps, tamed } = this.options, { claimTime, claimFirst } = settings(), { name, generation, spot } = d;
    // Nobody is at it any more.
    this.leads.delete(name);
    this.lookedAt = worldMs;
    sleeps(name);
    tamed?.(who, parts);
    const claim: Claim = { well: Math.round(well * 1e4) / 1e4, until: Math.round(worldMs + claimTime * 60_000) }, now: Drowsing = { name, generation, torpor: 0, at: Math.round(worldMs), doses: [], ...(spot === undefined ? {} : { spot }), parts };
    this.write({ ...now, claim: offeredOn(claim, parts, (one) => this.canHave(now, one), claimFirst * 1000, worldMs) }, worldMs);
  }

  private isNear({ spot }: Drowsing, player: string): boolean {
    const at = this.options.whereIs?.(player) ?? null;
    return at !== null && (spot === undefined || Math.hypot(at.x - spot.x, at.y - spot.y, at.z - spot.z) <= OWNING.claims.near + MOVED);
  }

  /** Is she here, near enough, and has she room for one more? */
  private canHave(d: Drowsing, player: string): boolean {
    return this.isNear(d, player) && this.options.noRoom(player) === '';
  }

  private isFor(d: Drowsing, claim: Claim, worldMs: number): void {
    this.write({ ...d, claim }, worldMs);
  }

  private asksNext(d: Drowsing, claim: Claim, worldMs: number): void {
    this.isFor(d, offeredOn(claim, d.parts ?? [], (one) => this.canHave(d, one), this.options.settings().claimFirst * 1000, worldMs), worldMs);
  }

  /** She claims it, or lets it pass. Whatever two of them say in the same moment, one is heard before the other, and that decides it. True: that has to be written down. */
  claims(player: string, name: string, generation: number, wants: boolean, worldMs: number): boolean {
    const d = this.drowsy.written(name), { no, noRoom, won, settings, wild } = this.options, who = wild.who(name, settings()), claim = d?.claim;
    if (d === null || claim === undefined || who === null || d.generation !== generation || who.generation !== generation || claim.until <= worldMs) {
      if (wants) no(player, 'Somebody else has claimed it, or it is wild again');
      return false;
    }
    const isAsked = claim.to === player;
    if (!wants) {
      if (isAsked) this.asksNext(d, claim, worldMs);
      return isAsked;
    }
    if (claim.to !== undefined && !isAsked) {
      no(player, `Somebody else is asked first. In ${Math.max(1, Math.ceil(((claim.till ?? worldMs) - worldMs) / 1000))} s anybody can claim it`);
      return false;
    }
    if (!this.isNear(d, player)) {
      no(player, 'Get closer to it');
      return false;
    }
    const full = noRoom(player);
    if (full !== '') {
      no(player, full);
      if (isAsked) this.asksNext(d, claim, worldMs);
      return isAsked;
    }
    if (!won(player, who, claim.well, worldMs, teamOf(d.parts ?? []).filter((one) => one !== player))) return false;
    drops(this.drowsy, name, this.options);
    return true;
  }

  /** Has the one who is asked had her time, or gone? And is the time up for all? */
  private waits(d: Drowsing, claim: Claim, worldMs: number): boolean {
    const { settings, wild } = this.options;
    if (claim.until <= worldMs) {
      const who = wild.who(d.name, settings());
      drops(this.drowsy, d.name, this.options);
      if (who !== null) this.options.wildAgain?.(who, (d.parts ?? []).map((p) => p.who));
      return true;
    }
    if (claim.to === undefined) return false;
    if ((claim.till ?? 0) <= worldMs) this.isFor(d, forAll(claim), worldMs);
    else if (!this.canHave(d, claim.to)) this.asksNext(d, claim, worldMs);
    else return false;
    return true;
  }

  // ---- Keeping it safe --------------------------------------------------------------------------------------

  /** A wild animal has gone for somebody there, or for one that sleeps (`on`): whoever bites it from now on defends those that sleep beside that place. */
  threatens(by: string, at: Vec3, on: string, worldMs: number): void {
    if (!this.isRoom || this.drowsy.size === 0) return;
    for (const name of this.drowsy.names()) {
      const d = this.drowsy.written(name), spot = d?.spot;
      if (name === by || d?.attempt === undefined || (name !== on && (spot === undefined || Math.hypot(at.x - spot.x, at.y - spot.y, at.z - spot.z) > OWNING.helps.beside))) continue;
      this.threats.set(by, { of: name, until: worldMs + OWNING.helps.for * 1000 });
      return;
    }
  }

  /** This player, or somebody who goes with her, has taken so much of its health from that one. */
  defends(player: string, by: string, points: number, worldMs: number): void {
    const threat = this.threats.size === 0 ? undefined : this.threats.get(by), d = threat === undefined ? null : this.drowsy.written(threat.of);
    if (threat === undefined || d?.attempt === undefined || threat.until < worldMs) return void this.threats.delete(by);
    const next = this.with(d, player, 'guard', points, worldMs);
    // Nobody has to hear of that: no phone is told what is written there.
    if (next !== d) this.drowsy.put(next);
  }

  // ---- What it eats --------------------------------------------------------------------------------------------

  /** It is hungry again, and there is something for it. */
  private eats({ who, d }: Now, attempt: Attempt, worldMs: number): boolean {
    if (attempt.next > worldMs || attempt.bag.length === 0) return false;
    const { species, level, name } = who, { won, settings } = this.options, best = attempt.bag.reduce((a, b) => (wantsFood(species, b.of) > wantsFood(species, a.of) ? b : a)), wants = wantsFood(species, best.of);
    const bag = attempt.bag.flatMap((p) => (p !== best ? [p] : p.many > 1 ? [{ ...p, many: p.many - 1 }] : []));
    const next: Attempt = {
      ...attempt, bag, ate: attempt.ate + 1, trust: attempt.trust + MEAL.worth * (MEAL.least + (1 - MEAL.least) * wants), well: Math.max(0, attempt.well - TORPOR.quality.poor * (1 - wants) * this.options.settings().tameLoss),
      next: Math.round(worldMs + (tamingOf(species).every * 1000) / Math.max(0.01, settings().tameSpeed)),
    };
    const isTamed = next.trust >= needOf(species, level) - 1e-6;
    if (isTamed && this.isRoom) {
      this.leavesBag({ ...d, attempt: next });
      this.tames(who, d, next.well, d.parts ?? [], worldMs);
      return true;
    }
    if (isTamed && next.by !== undefined && won(next.by, who, next.well, worldMs, [])) {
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
    if (was === null) return;
    if (slept) this.leavesBag(was);
    drops(this.drowsy, name, this.options);
  }

  // ---- A save ------------------------------------------------------------------------------------------------

  list(): Drowsing[] {
    return this.drowsy.names().flatMap((name) => this.drowsy.written(name) ?? []);
  }

  /** `savedAt`: how old the world was then, ms. What has gone by since doesn't count for those that wait to be claimed. */
  open(raw: unknown, savedAt?: number): void {
    this.drowsy.clear();
    this.threats.clear();
    this.lookedAt = savedAt ?? null;
    for (const one of (Array.isArray(raw) ? raw : []).slice(0, 100)) {
      const d = readDrowsing(one);
      if (d !== null) this.drowsy.put(this.begun(d));
    }
  }
}

function drops(drowsy: Drowsy, name: string, { tells }: Pick<KnocksOptions, 'tells'>): void {
  if (drowsy.over(name)) tells([], [name]);
}

/** As one player is told of it: of what lies before one that is somebody's to feed she hears only of her own, and never who else has done what. In a room everybody may feed it, so everybody hears what lies there. */
export function forPlayer(d: Drowsing, player: string, isRoom = false, idOf?: (player: string) => string | undefined): Drowsing {
  const { attempt, parts, claim, ...rest } = d, claims = claim === undefined ? {} : { claim: claimFor(claim, player, idOf) };
  if (attempt === undefined) return { ...rest, ...claims };
  const { by, ...most } = attempt;
  if (!isRoom) return { ...rest, attempt: by === player ? { ...most, mine: true } : { ...most, bag: by === undefined ? most.bag : [] } };
  const first = firstOf(parts), whose = first === null ? undefined : idOf?.(first), has = parts?.some((p) => p.who === player) === true;
  return { ...rest, ...claims, attempt: { ...most, ...(has ? { mine: true as const } : (parts?.length ?? 0) > 0 ? { helps: true as const } : {}), ...(whose === undefined ? {} : { whose }) } };
}
