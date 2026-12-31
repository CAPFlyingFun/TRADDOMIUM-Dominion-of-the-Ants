/**
 * FLIES AND APHIDS IN A ROOM. The engine of each phone moves its own, by what it has seen of them, so two phones would have the same fly in two places. One phone thinks for each that is awake (`net/BeastLine.ts`), and on all others it is where
 * that one has it, and at what it is at there: it sits, eats, takes wing and comes down for everybody at once, and one that hangs in a spider's web hangs there for all.
 *
 *   WHO THINKS      whoever was first, as for all wild animals (`wild/Herd.ts`). She who gives one something takes it over for as long as that takes, for only her phone knows how still she keeps. And so does she whom it knows, when she is
 *                   beside it: on another phone it would shy at her like at anybody
 *   WHOM IT SHIES AT  all of them: the phone that thinks for it has all others about it too
 *   WHAT IS NOT TOLD  how hungry it is. When another phone goes on with it, it is as hungry as that one thinks
 *
 * With nobody else near, nothing of it is told at all.
 *
 * Pure.
 */
import type { Behaviour, CreatureState } from '../../engine/creatures/state';
import { headingOn } from '../../engine/creatures/surface';
import { CREATURE_SPECIES as KINDS, type WildCreatureId } from '../../engine/creatures/species';
import type { WorldPoint } from '../../engine/world/coords';
import type { Act } from '../hunters/contract';
import { insectIdOf, insectParts } from '../life/names';
import type { Mine } from '../net/BeastLine';
import type { WorldLink } from '../net/link';
import { v3, type Vec3 } from '../vec';
import type { Insects } from './Insects';
import { nameOf } from './wild';

/** One of them as it is drawn: with its feet on what is under it. */
export interface Shown extends Pick<CreatureState, 'at' | 'height' | 'heading' | 'up' | 'behaviour' | 'behaviourS'> {
  readonly id: string;
  readonly species: WildCreatureId;
  readonly lengthMm: number;
  /** A spider's web holds it. */
  readonly inWeb: boolean;
}

/** What it is at, in the words that go over the wire (`ACTS` in `net/beasts.ts`). THEY STAND FOR GOOD. Those it sits still at are still ones there too: of them there is a word only now and then. */
const SAYS: Readonly<Partial<Record<Behaviour, Act>>> = { idle: 'stands', feed: 'sits', rest: 'lies', wander: 'walks', flee: 'runs', takeoff: 'leaps', fly: 'darts', hover: 'whirls', land: 'lands' };
const MEANS = Object.freeze(Object.fromEntries(Object.entries(SAYS).map(([behaviour, act]) => [act, behaviour]))) as Readonly<Partial<Record<Act, Behaviour>>>;
const SMALL: ReadonlySet<string> = new Set<WildCreatureId>(['aphid', 'housefly']);
/** cm: so near to one that knows her she takes it over, and lets go of it when she is so far off. */
const BESIDE = 12, LEAVES = 20;
/** Of how fast it got on in the last frame so much counts at once. cm/s: nothing of theirs is faster, so farther it was put. */
const NEW = 0.3, FASTEST = 400;

export interface SharedSmallOptions {
  readonly link: Pick<WorldLink, 'beasts' | 'wild' | 'worldMs'>;
  readonly insects: Pick<Insects, 'seen' | 'isServed' | 'knowsHer'>;
  /** Where she is. */
  readonly her: () => WorldPoint;
}

export class SharedSmall {
  /** Those another phone thinks for, by the number they have among the insects. The same map every time. */
  readonly led = new Map<string, Shown>();
  private readonly goes = new Map<string, { at: WorldPoint; height: number; speed: number }>();
  /** Those she has taken over because they know her. */
  private readonly friends = new Set<string>();

  constructor(private readonly options: SharedSmallOptions) {}

  /** Those this phone thinks for. */
  *mine(): Generator<Mine> {
    const { goes, friends, options: { link, insects } } = this, { beasts, wild } = link, ms = link.worldMs();
    for (const { id, at, height, heading, up, behaviour, behaviourS, inWeb } of insects.seen()) {
      const name = nameOf(id);
      if (name === null || this.led.has(id) || !wild.isIn(name, ms) || !beasts.isMine(name)) continue;
      const s = Math.sin(heading), k = Math.cos(heading), d = s * up.x + k * up.z, wants = insects.isServed(name) || friends.has(name);
      yield { name, at, height, up: v3(up.x, up.y, up.z), forward: v3(s - up.x * d, -up.y * d, k - up.z * d), speed: goes.get(id)?.speed ?? 0, act: SAYS[behaviour] ?? 'stands', since: behaviourS, weary: 0, after: null, holds: false, inWeb, isSmall: true, ...(wants ? { wants } : {}) };
    }
  }

  /** Once a frame, before the insects move. */
  update(dt: number): void {
    const { led, goes, friends, options: { link, insects, her } } = this, { beasts, wild } = link;
    led.clear();
    if (!beasts.isShared) return;
    const ms = link.worldMs(), { wx, wz } = her(), here = new Set<string>();
    for (const { id, at, height } of insects.seen()) {
      const was = goes.get(id), far = was === undefined ? 0 : Math.hypot(at.wx - was.at.wx, height - was.height, at.wz - was.at.wz), speed = dt > 0 && far < FASTEST * dt ? far / dt : 0, off = Math.hypot(at.wx - wx, at.wz - wz), name = nameOf(id);
      here.add(id);
      goes.set(id, { at, height, speed: (was?.speed ?? 0) * (1 - NEW) + speed * NEW < 0.02 ? 0 : (was?.speed ?? 0) * (1 - NEW) + speed * NEW });
      if (name === null) continue;
      if (off < BESIDE && insects.knowsHer(name) && !friends.has(name)) {
        friends.add(name);
        beasts.claims(name);
      } else if (off > LEAVES) friends.delete(name);
    }
    for (const id of goes.keys()) if (!here.has(id)) goes.delete(id);
    for (const name of beasts.names()) {
      const parts = insectParts(name), id = parts !== null && SMALL.has(parts.species) && wild.isIn(name, ms) ? insectIdOf(name) : null, now = id === null ? null : beasts.of(name);
      if (parts === null || id === null || now === null) continue;
      const species = parts.species as WildCreatureId, up: Vec3 = { ...now.up };
      led.set(id, { id, species, lengthMm: KINDS[species].lengthMm, at: now.at, height: now.height, up, heading: headingOn(up, now.forward), behaviour: MEANS[now.act] ?? 'idle', behaviourS: now.since, inWeb: now.inWeb });
    }
  }
}
