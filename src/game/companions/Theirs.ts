/**
 * FLIES, APHIDS AND WORMS THAT ARE SOMEBODY ELSE'S, in a room, for whoever draws small animals (`InsectsFrame.own`): where their player's phone has them (`net/BeastLine.ts`). Spiders and beetles of others go with all that fight back (`hunters/Beasts.ts`).
 *
 * And the other way round: where hers are, for all others.
 *
 * Pure.
 */
import { headingOn } from '../../engine/creatures/surface';
import { CREATURE_SPECIES as KINDS } from '../../engine/creatures/species';
import { newCreature, type CreatureState } from '../../engine/creatures/state';
import type { Insects } from '../insects/Insects';
import { insectIdOf } from '../life/names';
import { world } from '../../engine/world/coords';
import type { Led, Mine } from '../net/BeastLine';
import type { WorldLink } from '../net/link';
import { isOwnName } from '../tame/contract';
import { v3 } from '../vec';

/** A worm that gets on, over the ground or under it. */
const CRAWLS: ReadonlySet<string> = new Set(['wander', 'burrow']);
const SMALL = ['housefly', 'aphid', 'earthworm'] as const;
const isSmall = (species: string): species is (typeof SMALL)[number] => (SMALL as readonly string[]).includes(species);

export class Theirs {
  /** The same list every time. */
  readonly small: CreatureState[] = [];
  private readonly all = new Map<string, CreatureState>();
  /** Of one that waits far from its player nobody has to say anything more: it sits there. */
  private readonly sits = new Map<string, Pick<Led, 'at' | 'height' | 'up' | 'forward' | 'act'>>();

  /** `insects`: who draws them. Of a worm it has to hear that it lies there without any health, and whose it was until now. */
  constructor(private readonly link: Pick<WorldLink, 'beasts'>, private readonly insects: Pick<Insects, 'lead' | 'worms' | 'sitsOn'> | null = null) {}

  /** Once a frame. */
  update(): void {
    const { small, all, insects, link: { beasts } } = this;
    small.length = 0;
    if (!beasts.isShared) return;
    const waits = this.waits();
    for (const name of waits.size === 0 ? beasts.names() : new Set([...beasts.names(), ...waits.keys()])) {
      const it = isOwnName(name) ? beasts.ownOf(name) : null, now = it === null || !isSmall(it.species) ? null : beasts.of(name) ?? waits.get(name) ?? null;
      if (it === null || now === null || !isSmall(it.species)) continue;
      let c = all.get(name);
      if (c === undefined) {
        if (it.species === 'earthworm' && it.seat !== undefined) insects?.worms.renames(insectIdOf(it.seat) ?? '', name);
        all.set(name, c = newCreature({ id: name, species: it.species, cellKey: '', at: now.at, height: now.height, heading: 0, phase: (Number(name.slice(2)) * 0.618) % 1, lengthMm: KINDS[it.species].lengthMm * it.size }));
      }
      c.at = now.at;
      c.height = now.height;
      c.up = { ...now.up };
      c.heading = headingOn(now.up, now.forward);
      c.behaviour = now.act === 'leaps' ? 'fly' : now.act === 'walks' && it.species === 'housefly' ? 'wander' : 'idle';
      if (it.species === 'earthworm') insects?.lead(name, now.act !== 'lies' ? null : { at: c.at, height: c.height, heading: c.heading, wild: 0, limp: true, tunnel: false, here: true });
      c.tier = 'full';
      small.push(c);
    }
    for (const name of all.keys()) if (beasts.of(name) === null && !waits.has(name)) {
      all.delete(name);
      if (beasts.ownOf(name)?.species === 'earthworm') insects?.lead(name, null);
    }
  }

  private waits(): Theirs['sits'] {
    const { sits, insects, link: { beasts } } = this, here = new Set<string>();
    for (const { id, species, left, waits } of beasts.waiting()) {
      if (waits === undefined || !isSmall(species)) continue;
      here.add(id);
      const [x, y, z, faces] = waits, was = sits.get(id);
      if (was !== undefined && was.at.wx === x && was.at.wz === z && (was.act === 'lies') === (left <= 0)) continue;
      const at = world(x, z);
      // One that was up in the air has come down.
      sits.set(id, { at, height: species === 'earthworm' ? y : insects?.sitsOn(at) ?? y, up: v3(0, left <= 0 && species !== 'earthworm' ? -1 : 1, 0), forward: v3(Math.sin(faces), 0, Math.cos(faces)), act: left <= 0 ? 'lies' : 'stands' });
    }
    for (const id of sits.keys()) if (!here.has(id)) sits.delete(id);
    return sits;
  }
}

/** Those of hers, for all others. `lies`: it has no health left. `flown`: how fast one is that the player goes about as, cm/s, or null: it isn't that one. */
export function* smallOnes(small: Iterable<CreatureState>, lying: Iterable<{ readonly id: string; readonly at: CreatureState['at']; readonly height: number; readonly heading: number }>, flown: (id: string) => number | null = () => null): Generator<Mine> {
  const of = (c: Pick<CreatureState, 'id' | 'at' | 'height' | 'heading'>, act: Mine['act'], up = v3(0, 1, 0), speed = act === 'leaps' ? 1 : 0): Mine => {
    const s = Math.sin(c.heading), k = Math.cos(c.heading), d = s * up.x + k * up.z;
    return { name: c.id, at: c.at, height: c.height, up, forward: v3(s - up.x * d, -up.y * d, k - up.z * d), speed, act, since: 0, weary: 0, after: null, holds: false, inWeb: false };
  };
  // How deep a worm is in the ground follows from how high it is: that it is under it isn't said, for that is for one that gets away.
  for (const c of small) {
    if (c.species === 'earthworm') yield of(c, c.behaviour === 'rest' ? 'lies' : CRAWLS.has(c.behaviour) ? 'walks' : 'stands', undefined, CRAWLS.has(c.behaviour) ? 1 : 0);
    // How fast one is that a player flies, or walks about as, the others have to know, or they would see it late (`Track`).
    else yield of(c, c.behaviour === 'fly' || c.behaviour === 'takeoff' ? 'leaps' : c.behaviour === 'wander' ? 'walks' : 'stands', v3(c.up.x, c.up.y, c.up.z), flown(c.id) ?? undefined);
  }
  for (const c of lying) yield of(c, 'lies', v3(0, -1, 0));
}
