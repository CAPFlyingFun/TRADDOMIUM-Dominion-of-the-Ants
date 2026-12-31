/**
 * WHOM SHE LOOKS AT CLOSELY, OUT IN THE WORLD (`inspect/`): how far off that one is, and what this phone knows of it. It asks everybody who knows something, and makes nothing up.
 *
 * It works only while a card is open, and then a few times a second. What it finds goes into the cockpit (`cockpit.looks`), for the screen.
 */
import type { CreatureKey } from '../wild/species';
import { MM_PER_UNIT } from '../../engine/creatures/species';
import type { AntBody } from '../ants/body';
import { bodyLength } from '../ants/kinds';
import type { Colony } from '../colony/Colony';
import { cockpit } from '../controls/cockpit';
import type { Fight } from '../fight/Fight';
import { guardPartsOf } from '../guard/contract';
import type { Guards } from '../guard/Guards';
import { cardOf } from '../inspect/cards';
import { LOOK_CLOSE, type AntFacts, type Facts, type Health, type Ways, type WebFacts, type Whom } from '../inspect/contract';
import type { Life } from '../life/life';
import { mostOf } from '../life/stats';
import type { RemoteAnt, WorldLink } from '../net/link';
import { ORDERS } from '../orders/contract';
import type { Buried } from '../senses/contract';
import { isOwnName, type OwnSeen } from '../tame/contract';
import { statsOfOwn } from '../tame/own';
import { needOf, trustBy } from '../tame/trust';
import { v3, type Vec3 } from '../vec';
import type { KnockFacts } from '../knock/cards';
import { reachTo } from '../knock/numbers';
import { inCrop } from '../life/crop';
import { calledOf, statsOf } from '../wild/numbers';
import type { Pointer } from './Pointer';

export interface InspectorOptions {
  readonly link: WorldLink;
  readonly pointer: Pick<Pointer, 'gapTo'>;
  readonly guards: Guards;
  readonly colony: Colony;
  /** Who is alive under the ground, where nobody sees them. */
  readonly buried: (her: Vec3) => Iterable<Pick<Buried, 'name'>>;
  /** What a small wild animal is at, in words, or '': nobody says. */
  readonly doing: (name: string) => string;
  readonly fight: () => Fight | null;
  /** How it is with one that has a mind of its own, as far as this phone walks it: its breath and how full it is, 0..1. Null: nobody knows. */
  readonly tells?: (name: string) => { readonly stamina: number; readonly food: number } | null;
  /** What she has with her that one of this species eats: the animal the meat is from, or that it rots (`OF_LITTER`). Null: nothing. */
  readonly gives?: (species: CreatureKey) => string | null;
  /** Which ways there are for her to go about on this one or as it, and why not just now (`control/`). Left out: none. */
  readonly rides?: (name: string) => Ways;
  /** What there is to be said of the web of whoever has that seat. Null: none hangs near her. */
  readonly web?: (name: string) => Omit<WebFacts, 'isLivedIn'> | null;
}

/** cm: a little farther off than she can feed it from, its card is there already. */
const OPENS = 2;
const healthOf = (life: Life): Health => ({ left: life.health * mostOf(life, 'health'), most: mostOf(life, 'health') });

export class Inspector {
  /** Seconds since it last asked, and whose card that was for. */
  private age = 0;
  private offers = 0;
  private her: AntBody | null = null;
  private of: Whom | null = null;

  constructor(private readonly options: InspectorOptions) {}

  /** Once a frame, after the Pointer. `isOn`: she is awake, here, and out of the tutorial anthill. */
  update(her: AntBody, dt: number, isOn: boolean): void {
    const { looks } = cockpit, { link, pointer } = this.options;
    looks.isOn = isOn;
    this.her = her;
    if (!isOn) looks.close();
    else if ((this.offers -= dt) <= 0) {
      this.offers = LOOK_CLOSE.every;
      looks.offers(this.sleeper(her) ?? this.sensed());
    }
    const { whom } = looks, isNew = whom !== this.of;
    this.of = whom;
    this.age += dt;
    if (whom === null || (!isNew && this.age < LOOK_CLOSE.every)) return;
    const gap = pointer.gapTo(whom), since = isNew ? 0 : this.age;
    this.age = 0;
    looks.step(since, gap, LOOK_CLOSE.touch * bodyLength(her, link.settings.now), ORDERS.aim[whom.sort] + ORDERS.aim.slack);
    if (looks.whom === null) return;
    if (gap === null) looks.gone = this.whereabouts(whom, her);
    const facts = this.factsOf(whom);
    // One of hers she needn't feel first, nor one that sleeps before her, nor what her Antenna Sense tells her.
    if (facts?.sort === 'own' || facts?.sort === 'theirs' || (facts?.sort === 'insect' && facts.knock !== undefined)) looks.known = true;
    // Nothing to be found out about it any more: what was known stays on the card for as long as that is open.
    if (facts !== null) looks.card = cardOf(facts, looks.known);
    else if (looks.card === null) looks.close();
  }

  /** One that sleeps right before her, the nearest for how big it is. Its card opens by itself. */
  private sleeper({ at, height }: AntBody): Whom | null {
    const { link } = this.options, { drowsy, wild, settings } = link, worldMs = (): number => link.worldMs();
    let best: Whom | null = null, least = OPENS;
    if (drowsy.size > 0) for (const name of drowsy.names()) {
      const now = drowsy.of(name, worldMs(), settings.now), spot = (now?.asleep === true || now?.d.claim !== undefined) && wild.isIn(name, worldMs()) ? now.d.spot : undefined, far = now === null || spot === undefined ? Infinity : Math.hypot(spot.x - at.wx, spot.y - height, spot.z - at.wz) - reachTo(now.who);
      if (now === null || far >= least) continue;
      least = far;
      best = { sort: 'insect', name, title: calledOf(now.who) };
    }
    return best;
  }

  /** While she has her feelers down, whatever wild animal the crosshair is on. */
  private sensed(): Whom | null {
    const { sees: { on }, abilities, looks } = cockpit;
    if (!abilities.is('sense', 'active')) return null;
    if (on?.sort === 'insect' && !isOwnName(on.name)) return { sort: 'insect', name: on.name, title: on.title };
    // Looking away for a moment doesn't take it from her.
    return looks.auto ? looks.whom : null;
  }

  /** What more there is to be said of one that she senses, or that sleeps. Undefined: nothing. */
  private knock(name: string): KnockFacts | undefined {
    const { link, tells, gives } = this.options, worldMs = link.worldMs(), now = link.drowsy.of(name, worldMs, link.settings.now), whose = now?.d.claim?.whose ?? now?.d.attempt?.whose;
    if (this.her === null || (now?.asleep !== true && now?.d.claim === undefined && !cockpit.abilities.is('sense', 'active'))) return undefined;
    return { now, settings: link.settings.now, worldMs, her: this.her, ...(tells?.(name) ?? {}), ...(whose === undefined ? {} : { whose: whose === link.me ? 'You' : this.nameOf(whose) }), ...(link.beasts?.isShared === true ? { isShared: true } : {}), gives: now === null ? null : gives?.(now.who.species) ?? null, crop: inCrop(link.life, 'honeydew') };
  }

  /** Why there is nothing to be seen of it. */
  private whereabouts({ sort, name }: Whom, { at, height }: AntBody): string {
    const { link, buried } = this.options;
    if (sort === 'web') return 'Too far off';
    const theirs = isOwnName(name) ? link.beasts?.ownOf(name) ?? null : null;
    if (theirs !== null) return `${theirs.name} · level ${theirs.level} is ${link.people.find(({ id }) => id === theirs.by)?.name ?? 'somebody else'}’s`;
    if (sort !== 'insect' || isOwnName(name)) return 'Out of sight';
    if (link.wild.leftOf(name, link.worldMs()) <= 0) return 'It’s dead';
    for (const one of buried(v3(at.wx, height, at.wz))) if (one.name === name) return 'It’s under the ground';
    return 'Out of sight';
  }

  private factsOf(whom: Whom): Facts | null {
    const { link, web } = this.options, { sort, name } = whom;
    if (sort !== 'web') return sort !== 'insect' ? this.ant(sort, name) : isOwnName(name) ? this.own(name) : this.wild(name);
    const facts = web?.(name) ?? null;
    return facts === null ? null : { ...facts, isLivedIn: link.wild.isIn(name, link.worldMs()) };
  }

  private own(name: string): Facts | null {
    const { link } = this.options, it = link.hers.of(name), most = it === null ? undefined : statsOfOwn(it)?.health;
    return it === null ? this.theirs(name) : { sort: 'own', rides: this.options.rides?.(name) ?? {}, ...(link.beasts.isShared ? { shares: true } : {}), ...(it.led === undefined ? {} : { goesWith: this.nameOf(it.led) }), it, health: most === undefined ? null : { left: most * it.life.health, most } };
  }

  /** One of somebody else's: what everybody is told of it, and more if she may do something with it. */
  private theirs(name: string): Facts | null {
    const { link } = this.options, lent = link.hers.lentOf(name), seen = link.beasts.ownOf(name), most = lent === null ? seen?.stats[0] : statsOfOwn(lent.it)?.health;
    if (lent === null && seen === null) return null;
    const it = lent === null ? seen as OwnSeen : { ...lent.it, level: lent.it.life.level }, share = lent === null ? (seen as OwnSeen).left : lent.it.life.health, { until } = lent ?? {};
    return {
      sort: 'theirs', rides: this.options.rides?.(name) ?? {}, it, health: most === undefined ? null : { left: most * share, most }, owner: this.nameOf(lent?.by ?? (seen as OwnSeen).by), may: lent?.may ?? [], leads: lent?.leads === true,
      ...(until === undefined ? {} : { left: typeof until === 'number' ? until - link.worldMs() : until }),
    };
  }

  private nameOf(who: string): string {
    return this.options.link.people.find(({ id }) => id === who)?.name ?? 'somebody else';
  }

  private wild(name: string): Facts | null {
    const { link, fight, doing } = this.options, who = link.wild.who(name, link.settings.now), foe = fight()?.now;
    if (who === null) return null;
    const most = statsOf(who).health, now = link.worldMs(), trusting = link.hers.trust.of(name, who.generation, now), trust = trusting === null ? 0 : trustBy(trusting, now) / needOf(who.species, who.level);
    const knock = this.knock(name);
    // While she fights it nobody knows better than the fight itself.
    return { sort: 'insect', who, doing: doing(name), ...(knock === undefined ? {} : { knock }), ...(trust > 0 ? { trust } : {}), health: most === undefined ? null : { left: fight()?.foeName === name && foe != null ? foe.health : most * link.wild.leftOf(name, link.worldMs()), most } };
  }

  private ant(sort: 'ant' | 'player', name: string): Facts | null {
    const { link, guards, colony } = this.options, seen = this.seen(sort, name);
    if (seen === null) return null;
    const { kind, growth, speciesId, name: title } = seen, owner = guardPartsOf(name)?.owner;
    const about: AntFacts = { sort, title, kind, growth, ...(speciesId === undefined ? {} : { speciesId }), mm: bodyLength({ kind, growth }, link.settings.now) * MM_PER_UNIT };
    if (sort === 'player') return about;
    if (owner !== undefined && owner !== link.me) return { ...about, goesWith: link.others().find(({ id }) => id === owner)?.name ?? 'somebody else' };
    const state = owner === undefined ? undefined : link.guards.now?.find(({ n }) => n === guardPartsOf(name)?.n), life = owner === undefined ? link.mates.knownOf(name) : state?.life ?? null;
    const doing = (owner === undefined ? colony.doings : guards.doings).find((d) => d.name === name)?.doing;
    return { ...about, ...(life === null ? {} : { level: life.level, health: healthOf(life) }), ...(doing === undefined ? {} : { doing }), told: owner === undefined ? link.mates.toldOf(name) : state?.told ?? null };
  }

  /** Her as everybody is drawn. */
  private seen(sort: 'ant' | 'player', name: string): RemoteAnt | null {
    const { link, guards, colony } = this.options, lists = sort === 'player' ? [link.others()] : [guards.ants(), link.guardsAbout(), colony.ants(), link.matesAbout()];
    for (const list of lists) {
      const her = list.find(({ id }) => id === name);
      if (her !== undefined) return her;
    }
    return null;
  }
}
