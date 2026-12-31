/**
 * WHERE SOMEBODY IS WHOM SHE HAS MARKED (`map/waypoints.ts`), as far as this phone may know: one of the nest, a guardian, an animal of hers, a wild one, another player, or a thing that somebody has carried off.
 *
 *   HERS                 an animal of hers and her own guardians she knows of wherever they are
 *   OF THE NEST          as on her maps: as long as there is no ground between
 *   A WILD ANIMAL        as long as it is awake and out of the ground
 *   ANOTHER PLAYER       only while she could see her, and for a moment longer: “markers must not reveal concealed players” (`docs/SENSES.md`). In a world of her own the others are her helpers, and hide from nobody
 *   A THING              where it lies, or with whoever has it
 *
 * Nothing in here is sent, and nothing is asked of the host.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { AntPose } from '../ants/body';
import type { Colony } from '../colony/Colony';
import type { Companions } from '../companions/Companions';
import type { SurfaceWorld } from '../ground/surface';
import type { ThingStore } from '../ground/thingStore';
import { guardPartsOf } from '../guard/contract';
import type { Guards } from '../guard/Guards';
import type { Beasts } from '../hunters/Beasts';
import type { Insects } from '../insects/Insects';
import { isDead } from '../life/needs';
import { insectIdOf, sortOf } from '../life/names';
import type { Whereabouts as Where } from '../map/waypoints';
import type { HomeNest } from '../nest/HomeNest';
import type { RemoteAnt, WorldLink } from '../net/link';
import { STEPS_PER_CM } from '../net/pose';
import { MARKED } from '../settings';
import { v3, type Vec3 } from '../vec';
import { isInView } from './Names';

export interface WhereaboutsOptions {
  readonly link: WorldLink;
  readonly her: () => Pick<AntPose, 'at' | 'height' | 'up'>;
  readonly eye: () => Vec3;
  readonly surface: () => Pick<SurfaceWorld, 'nearest'>;
  readonly home: Pick<HomeNest, 'hasIn'>;
  readonly colony: Pick<Colony, 'ants'>;
  readonly guards: Pick<Guards, 'ants'>;
  readonly companions: Pick<Companions, 'find'> | null;
  readonly insects: { readonly about: Insects['about']; readonly worms: Pick<Insects['worms'], 'jointsOf'> } | null;
  readonly beasts: Pick<Beasts, 'about'> | null;
  /** What was moved and lies near her: how it has come to lie. */
  readonly lying: Pick<ThingStore, 'lying'>;
}

/** So much of a worm is out of the ground when it can be seen, 0..1. And so near before a player nothing hides her, cm: she stands on it. */
const OUT = 0.5, BEFORE = 0.5;

export class Whereabouts {
  /** Of each player who is marked: when it was looked whether she can be seen, and when she was, s. */
  private readonly seen = new Map<string, { looked: number; at: number }>();

  constructor(private readonly options: WhereaboutsOptions) {}

  /** Which one of an animal's seat that is now, for a mark that is only about this one. */
  readonly which = (name: string): number | undefined => (sortOf(name) === 'insect' ? this.options.link.wild.generationOf(name) : undefined);

  readonly of = (name: string, one?: number, now = performance.now() / 1000): Where => {
    const { link, guards, companions } = this.options;
    switch (sortOf(name)) {
      case 'player':
        return this.player(name, now);
      case 'mate': {
        const known = link.mates.knownOf(name);
        return known !== null && isDead(known) ? 'dead' : this.mate(name);
      }
      case 'guard': {
        const { owner, n } = guardPartsOf(name) ?? {}, hers = link.guards.now;
        // Hers are counted: whoever isn't among them any more has fallen, or has gone home for good.
        if (owner === link.me && hers !== null && !hers.some((g) => g.n === n)) return 'gone';
        return standing([...guards.ants(), ...link.guardsAbout()].find(({ id }) => id === name));
      }
      case 'own': {
        if (link.hers.now !== null && link.hers.known(name) === null && link.beasts.ownOf(name) === null) return 'gone';
        return companions === null ? 'unseen' : this.animal(name, name);
      }
      case 'insect':
        if ((one !== undefined && link.wild.generationOf(name) !== one) || link.wild.leftOf(name, link.worldMs()) <= 0) return 'dead';
        return this.animal(name, insectIdOf(name) ?? name);
      case 'thing':
      case 'piece':
        return this.thing(name);
      default:
        return 'still';
    }
  };

  private player(name: string, now: number): Where {
    const { link, eye, surface, her: at } = this.options, one = link.others().find(({ id }) => id === name);
    if (one === undefined) {
      this.seen.delete(name);
      return 'unseen';
    }
    if (link.status.state === 'solo') return standing(one);
    const s = this.seen.get(name) ?? { looked: -Infinity, at: -Infinity }, { pose: { at: to, height, up } } = one, her = at();
    this.seen.set(name, s);
    if (now - s.looked >= MARKED.every) {
      s.looked = now;
      if (Math.hypot(to.wx - her.at.wx, height - her.height, to.wz - her.at.wz) <= MARKED.sees && isInView(surface(), eye(), v3(to.wx + up.x * BEFORE * 0.5, height + up.y * BEFORE * 0.5, to.wz + up.z * BEFORE * 0.5), BEFORE)) s.at = now;
    }
    return now - s.at <= MARKED.lingers ? standing(one) : 'unseen';
  }

  private mate(name: string): Where {
    const { link, colony, home, her } = this.options, one = [...colony.ants(), ...link.matesAbout()].find(({ id }) => id === name);
    return one === undefined || home.hasIn(one.pose) !== home.hasIn(her()) ? 'unseen' : standing(one);
  }

  private animal(name: string, id: string): Where {
    const { insects, beasts } = this.options, big = beasts?.about.find((b) => b.name === name), small = big === undefined ? insects?.about.find((c) => c.id === id) : undefined;
    if (big !== undefined) return { at: big.at, height: big.height };
    if (small === undefined) return 'unseen';
    // One of hers she knows of under the ground as well.
    if (small.species !== 'earthworm' || sortOf(name) === 'own') return { at: small.at, height: small.height };
    const worm = insects?.worms.jointsOf(id) ?? null;
    if (worm === null || worm.shown < OUT) return 'unseen';
    const i = Math.floor(worm.x.length / 2);
    return { at: { wx: worm.x[i], wz: worm.z[i] } as WorldPoint, height: worm.y[i] };
  }

  private thing(name: string): Where {
    const { link, her, colony, guards, lying } = this.options, lies = lying.lying.get(name)?.at, state = link.things.get(name);
    // One that lies where it grew nobody speaks of. A piece that was cut off is spoken of for as long as there is any of it.
    if (state === undefined) return sortOf(name) === 'piece' ? 'gone' : 'still';
    const by = state.by?.[0]?.id;
    if (by === undefined && lies !== undefined) return { at: { wx: lies.wx, wz: lies.wz } as WorldPoint, height: lies.height };
    if (by === undefined) return state.at === undefined ? 'still' : { at: { wx: state.at[0] / STEPS_PER_CM, wz: state.at[2] / STEPS_PER_CM } as WorldPoint, height: state.at[1] / STEPS_PER_CM };
    if (by === link.me) return her();
    if (sortOf(by) === 'player') return this.player(by, performance.now() / 1000);
    return standing([...colony.ants(), ...guards.ants(), ...link.matesAbout(), ...link.guardsAbout()].find(({ id }) => id === by));
  }
}

const standing = (one: RemoteAnt | undefined): Where => (one === undefined ? 'unseen' : { at: one.pose.at, height: one.pose.height });
