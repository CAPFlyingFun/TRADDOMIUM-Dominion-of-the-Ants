/**
 * For the tests of those that are hers: she, what is hers and whoever is wild, on flat ground. The host's part (`tame/Tamer.ts`, `orders/Commander.ts`), her phone's ear (`tame/Hers.ts`), minds, bodies and the small ones are the real ones. Only the
 * fight is a stand-in: somebody says what there is to bite.
 */
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import type { Fellow } from '../../src/game/companions/contract';
import { Companions } from '../../src/game/companions/Companions';
import type { Companion } from '../../src/game/companions/Companion';
import type { Cause, Hunt } from '../../src/game/fight/contract';
import { CombinedSurface, type Solid } from '../../src/game/ground/surface';
import { Beasts } from '../../src/game/hunters/Beasts';
import type { HunterSeat } from '../../src/game/hunters/mind/contract';
import { Hunters } from '../../src/game/hunters/Hunters';
import { isHunter } from '../../src/game/hunters/acts';
import { hitOf } from '../../src/game/hunters/blows';
import { struckBy } from '../../src/game/hunters/mind/numbers';
import type { Insects } from '../../src/game/insects/Insects';
import { isFedAsleep } from '../../src/game/knock/numbers';
import { statsOf } from '../../src/game/wild/numbers';
import type { Ask } from '../../src/game/life/happenings';
import { insectParts } from '../../src/game/life/names';
import { grownLife } from '../../src/game/life/life';
import type { Recruited } from '../../src/game/life/recruited';
import { FIRST_HOME } from '../../src/game/nest/catalog';
import type { WorldLink } from '../../src/game/net/link';
import { Commander } from '../../src/game/orders/Commander';
import type { Command, Obeyed } from '../../src/game/orders/contract';
import { DEFAULT_SETTINGS, type WorldSettings } from '../../src/game/settings';
import { DROP, STROKE } from '../../src/game/tame/contract';
import { Hers } from '../../src/game/tame/Hers';
import { Tamer, type Owner } from '../../src/game/tame/Tamer';
import { v3, type Vec3 } from '../../src/game/vec';
import { Wilds } from '../../src/game/wild/Wilds';
import { BESIDE, clearInsects, GROUND, live, spot } from './insectRig';

export const DT = 1 / 30, ME = 'a1';
const PIECE = 'm:7';

let bodies: Hunters | null = null;
/** Before all tests: what they are drawn with takes a while to be made. */
export const makeBodies = async (): Promise<void> => {
  bodies = new Hunters({ still: new CombinedSurface({ heightAt: () => GROUND }, { solidsNear: () => [] }), groundAt: () => GROUND, dotsAt: (length, distance) => (length * 640) / Math.max(0.1, distance) });
  await bodies.ready();
};

export class Pasture {
  t = 0;
  settings: WorldSettings = DEFAULT_SETTINGS;
  readonly owner: Owner = { id: ME, player: 'p-anna01', life: grownLife(ME, 'worker', null, FIRST_HOME) };
  readonly her = newBody('worker', BESIDE, GROUND);
  readonly solids: Solid[] = [];
  /** All that was asked of the host, and what came of orders. */
  readonly asked: Ask[] = [];
  readonly heard: Obeyed[] = [];
  readonly hers: Hers;
  readonly tamer: Tamer;
  readonly commander = new Commander();
  companions: Companions;
  private readonly makes: () => Companions;
  readonly beasts: Beasts;
  /** Wild ones that fight back and are about, by their seats. */
  readonly out: HunterSeat[] = [];
  /** Somebody sees everything, or nothing. */
  sees = true;
  isHere = true;
  prey: { readonly name: string; readonly why: Cause } | null = null;
  readonly sets: string[] = [];
  readonly helped: { readonly name: string; readonly points: number; readonly by: string }[] = [];
  fellows: Fellow[] = [];
  standsOn: string | null = null;
  /** Which way her thumb pushes her, whether she gets on or not. */
  pushes: Vec3 | null = null;
  bleeds = false;
  /** All of it is land, where somebody can sit down. And why a fly of hers has to stay where it sits, or ''. */
  dry = true;
  onWing: (name: string) => string = () => '';

  constructor(readonly insects: Insects, readonly wild: Wilds) {
    const still = new CombinedSurface({ heightAt: () => GROUND }, { solidsNear: () => this.solids });
    this.hers = new Hers({ alone: true, now: () => this.t * 1000, send: (m) => { if (!(m instanceof Uint8Array)) this.host(m as { readonly kind: string }); } });
    this.tamer = new Tamer({
      wild, settings: () => this.settings, most: () => 100, holds: (_, name) => (name === PIECE ? { of: 'housefly', holds: 40 } : null), eaten: () => undefined, leaves: (name, worldMs) => void wild.falls(name, worldMs, this.settings),
      trusts: (_, all) => this.hers.trusts(all), hers: (_, all, gone) => this.hers.hears(all.map((r) => structuredClone(r)), gone), won: () => undefined, no: (_, words) => { throw new Error(words); },
    });
    this.tamer.greet(this.owner, 0);
    const link = { me: ME, hers: this.hers, wild, worldMs: () => this.t * 1000, settings: { get now() { return self.settings; } }, ask: (a: Ask) => { this.asked.push(a); this.answers(a); } } as unknown as WorldLink, self = this;
    this.beasts = new Beasts({
      link, bodies: bodies as Hunters, ground: still, insects, seats: () => (at, within) => this.out.filter((s) => wild.isIn(s.name, this.t * 1000) && Math.hypot(s.at.wx - at.wx, s.at.wz - at.wz) < within),
      bodyOf: () => null, strikes: () => undefined, own: { seats: () => this.companions.seats, leftOf: (name) => this.companions.leftOf(name) }, helps: (name, points, by) => void this.helped.push({ name, points, by }),
    });
    this.makes = () => new Companions({
      link, beasts: this.beasts, insects, still, country: { settings: this.settings, heightAt: () => GROUND, isGood: () => this.dry, isFree: (at) => still.nearest(at, GROUND + 0.6, { distance: 0, normal: v3(), kind: 'soil' }).distance > 0.3 },
      hunt: () => this.hunt, sets: (name) => { this.sets.push(name); if (this.prey?.name !== name) this.prey = { name, why: 'ordered' }; }, bleeds: () => this.bleeds, sees: () => this.sees, onWing: (name) => this.onWing(name),
    });
    this.companions = this.makes();
  }

  /** The game is closed and opened again: her phone knows no more of hers than what the host has kept. */
  opens(): void {
    // What was last told, for the host hears of it once a second.
    this.hers.tell(this.companions.here.map((c) => c.report()), true);
    this.hers.clear();
    this.companions = this.makes();
    this.tamer.greet(this.owner, this.t * 1000);
  }

  private get hunt(): Hunt | null {
    const { prey } = this;
    return prey === null ? null : { prey: prey.name, why: prey.why, most: 9, cling: () => false, toward: () => null, leave: () => undefined };
  }

  /** What her phone says of hers. */
  private host(m: { readonly kind: string; readonly ask?: Ask; readonly who?: string; readonly no?: number; readonly strays?: boolean }): void {
    if (m.kind === 'ask' && m.ask?.ask === 'walked') this.tamer.walked(this.owner, m.ask.all);
    if (m.kind !== 'done') return;
    const own = this.tamer.hearers(this.owner).find(({ name }) => name === m.who);
    if (own !== undefined && this.commander.done(own, m.no as number, m.strays === true)) this.tamer.tellOf(this.owner.player, new Set([own.name]), this.t * 1000);
  }

  /** What the host makes of a blow or a kill, as far as these tests need it. */
  private answers(a: Ask): void {
    const ms = this.t * 1000;
    if (a.ask === 'preyed' && a.prey.startsWith('o:')) this.tamer.caught(a.prey, ms);
    else if (a.ask === 'preyed') this.wild.falls(a.prey, ms, this.settings);
    if (a.ask !== 'struck') return;
    const by = this.tamer.fighter(a.by, this.owner.player) ?? this.wild.who(a.by, this.settings), hit = by === null ? null : hitOf(by, a.attack), species = this.tamer.find(a.whom)?.species ?? insectParts(a.whom)?.species ?? '';
    if (hit === null || !isHunter(species)) return;
    if (a.whom.startsWith('o:')) this.tamer.struck(a.whom, struckBy(species, hit.points), ms);
    else this.wild.hurt(a.whom, struckBy(species, hit.points), ms, this.settings);
  }

  /** One of the small ones there, or a wild spider or beetle that is there from now on; and it is hers at once. */
  wins(seat: string): Recruited {
    // Those that are won over in their sleep (`knock/`) are hers when the last of it is eaten.
    const it = this.wild.who(seat, this.settings);
    if (it !== null && isFedAsleep(it.species)) {
      this.tamer.wins(this.owner, it, 1, this.t * 1000);
      return this.last;
    }
    const species = insectParts(seat)?.species ?? '', gives = species === 'aphid' ? STROKE : species === 'jumping-spider' ? PIECE : DROP;
    for (let n = 1; n < 80; n += 1) {
      this.owner.life.crop.length = 0;
      this.owner.life.crop.push({ kind: 'honeydew', amount: 400 });
      const own = this.tamer.of(this.owner.player).length;
      this.tamer.feeds(this.owner, { who: seat, generation: this.wild.generationOf(seat), gives, well: true }, this.t * 1000 - (80 - n) * 60_000);
      if (this.tamer.of(this.owner.player).length > own) return this.last;
    }
    throw new Error(`${seat} doesn't trust her`);
  }
  get last(): Recruited {
    return this.tamer.of(this.owner.player).at(-1) as Recruited;
  }

  /** A wild one that fights back lives there. */
  brings(seat: string, at: WorldPoint, more: Partial<HunterSeat> = {}): HunterSeat {
    const who = this.wild.who(seat, this.settings);
    if (who === null || !isHunter(who.species)) throw new Error(`nobody sits in ${seat}`);
    const { health = 1, stamina = 1, bite = 1 } = statsOf(who), it: HunterSeat = { name: seat, species: who.species, size: who.size, at, stats: { health, stamina, bite }, ...more };
    this.out.push(it);
    this.beasts.minds.leave(seat);
    return it;
  }

  /** What she says to those that are hers. */
  says(c: Omit<Command, 'far'> & Partial<Pick<Command, 'far'>>): Obeyed {
    const { her: { at, height }, owner } = this, { obeyed, told } = this.commander.give(ME, v3(at.wx, height, at.wz), { far: 'normal', ...c }, this.tamer.hearers(owner), this.t * 1000);
    this.tamer.tellOf(owner.player, new Set(told.map(({ name }) => name)), this.t * 1000);
    this.heard.push(obeyed);
    return obeyed;
  }

  /** So many seconds, in which she goes so fast, cm/s, that way (0 is along wz). */
  pass(seconds: number, each?: (dt: number) => boolean | void, going?: { readonly speed: number; readonly turn?: number; readonly up?: number }): this {
    const { her, companions, beasts, insects } = this;
    for (let i = 0; i < seconds / DT - 1e-6; i += 1) {
      this.t += DT;
      const { speed = 0, turn = 0, up = 0 } = going ?? {};
      her.speed = speed;
      if (speed > 0) {
        her.at = world(her.at.wx + Math.sin(turn) * speed * DT, her.at.wz + Math.cos(turn) * speed * DT);
        Object.assign(her.forward, v3(Math.sin(turn), 0, Math.cos(turn)));
      }
      her.height += up * DT;
      her.mode = her.height > GROUND + 0.01 ? 'air' : 'surface';
      this.tamer.pass(this.owner, DT, this.t * 1000);
      const eye = world(her.at.wx - her.forward.x * 3, her.at.wz - her.forward.z * 3), eyeHeight = her.height + 1.2;
      companions.update({ her, length: 0.45, isHere: this.isHere, mouth: () => v3(her.at.wx + her.forward.x * 0.25, her.height + 0.12, her.at.wz + her.forward.z * 0.25), eye: { at: eye, height: eyeHeight }, fellows: () => this.fellows, standsOn: this.standsOn, pushes: this.pushes, dt: DT });
      beasts.update({ her, isHere: this.isHere, folk: [], hangsOn: () => null, standsOn: () => this.standsOn, light: 1, eye, eyeHeight, dt: DT });
      insects.update({ passers: [{ at: her.at, height: her.height, length: 0.45, speed: her.speed }], stirs: beasts.stirs, carried: [...beasts.carried, ...companions.lying], own: companions.small, eye, eyeHeight, dt: DT });
      companions.after();
      if (each?.(DT) === true) break;
    }
    return this;
  }

  /** Those that are walked just now, by name. A list of the animals themselves is no good to compare: half the world hangs on each. */
  get walked(): readonly string[] {
    return this.companions.here.map(({ name }) => name);
  }
  /** One of hers, as it is walked. */
  of(id = this.last.id): Companion {
    const c = this.companions.find(id);
    if (c === null) throw new Error(`${id} isn't walked`);
    return c;
  }
  /** cm from her, over the ground. And how far before her that is, the way she faces. */
  far(id = this.last.id): number {
    const { at } = this.of(id);
    return Math.hypot(at.wx - this.her.at.wx, at.wz - this.her.at.wz);
  }
  ahead(id = this.last.id): number {
    const { at } = this.of(id), { her } = this;
    return (at.wx - her.at.wx) * her.forward.x + (at.wz - her.at.wz) * her.forward.z;
  }
}

/** `wild`: small ones live there, as they do anywhere. Left out: nobody does. `more`: what else there is for them. */
export const pasture = async (wild = false, more: Parameters<typeof live>[0] = {}): Promise<Pasture> => {
  const settings: WorldSettings = wild ? DEFAULT_SETTINGS : { ...DEFAULT_SETTINGS, wildAphids: 0, wildFlies: 0, wildWorms: 0 }, wilds = new Wilds(), ms = (): number => p.t * 1000;
  const p: Pasture = new Pasture(await live({ settings: () => settings, who: { get changes() { return wilds.changes; }, generationOf: (name) => wilds.generationOf(name), isIn: (name) => wilds.isIn(name, ms()) }, ...more }), wilds);
  return p;
};
export { BESIDE, clearInsects, GROUND, spot };
