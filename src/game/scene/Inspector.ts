/**
 * WHOM SHE LOOKS AT CLOSELY, OUT IN THE WORLD (`inspect/`): how far off that one is, and what this phone knows of it. It asks everybody who knows something, and makes nothing up.
 *
 * It works only while a card is open, and then a few times a second. What it finds goes into the cockpit (`cockpit.looks`), for the screen.
 */
import { MM_PER_UNIT } from '../../engine/creatures/species';
import type { AntBody } from '../ants/body';
import { bodyLength } from '../ants/kinds';
import type { Colony } from '../colony/Colony';
import { cockpit } from '../controls/cockpit';
import type { Fight } from '../fight/Fight';
import { guardPartsOf } from '../guard/contract';
import type { Guards } from '../guard/Guards';
import { cardOf } from '../inspect/cards';
import { LOOK_CLOSE, type AntFacts, type Facts, type Health, type WebFacts, type Whom } from '../inspect/contract';
import type { Life } from '../life/life';
import { mostOf } from '../life/stats';
import type { RemoteAnt, WorldLink } from '../net/link';
import { ORDERS } from '../orders/contract';
import type { Buried } from '../senses/contract';
import { isOwnName } from '../tame/contract';
import { statsOfOwn } from '../tame/own';
import { needOf, trustBy } from '../tame/trust';
import { v3, type Vec3 } from '../vec';
import { statsOf } from '../wild/numbers';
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
  /** What there is to be said of the web of whoever has that seat. Null: none hangs near her. */
  readonly web?: (name: string) => Omit<WebFacts, 'isLivedIn'> | null;
}

const healthOf = (life: Life): Health => ({ left: life.health * mostOf(life, 'health'), most: mostOf(life, 'health') });

export class Inspector {
  /** Seconds since it last asked, and whose card that was for. */
  private age = 0;
  private of: Whom | null = null;

  constructor(private readonly options: InspectorOptions) {}

  /** Once a frame, after the Pointer. `isOn`: she is awake, here, and out of the tutorial anthill. */
  update(her: AntBody, dt: number, isOn: boolean): void {
    const { looks } = cockpit, { link, pointer } = this.options;
    looks.isOn = isOn;
    if (!isOn) looks.close();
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
    // One of hers she needn't feel first.
    if (facts?.sort === 'own') looks.known = true;
    // Nothing to be found out about it any more: what was known stays on the card for as long as that is open.
    if (facts !== null) looks.card = cardOf(facts, looks.known);
    else if (looks.card === null) looks.close();
  }

  /** Why there is nothing to be seen of it. */
  private whereabouts({ sort, name }: Whom, { at, height }: AntBody): string {
    const { link, buried } = this.options;
    if (sort === 'web') return 'Too far off';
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
    const it = this.options.link.hers.of(name), most = it === null ? undefined : statsOfOwn(it)?.health;
    return it === null ? null : { sort: 'own', it, health: most === undefined ? null : { left: most * it.life.health, most } };
  }

  private wild(name: string): Facts | null {
    const { link, fight, doing } = this.options, who = link.wild.who(name, link.settings.now), foe = fight()?.now;
    if (who === null) return null;
    const most = statsOf(who).health, now = link.worldMs(), trusting = link.hers.trust.of(name, who.generation, now), trust = trusting === null ? 0 : trustBy(trusting, now) / needOf(who.species, who.level);
    // While she fights it nobody knows better than the fight itself.
    return { sort: 'insect', who, doing: doing(name), ...(trust > 0 ? { trust } : {}), health: most === undefined ? null : { left: fight()?.foeName === name && foe != null ? foe.health : most * link.wild.leftOf(name, link.worldMs()), most } };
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
