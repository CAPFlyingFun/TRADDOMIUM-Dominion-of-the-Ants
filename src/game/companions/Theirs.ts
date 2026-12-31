/**
 * FLIES AND APHIDS THAT ARE SOMEBODY ELSE'S, in a room, for whoever draws small animals (`InsectsFrame.own`): where their player's phone has them (`net/BeastLine.ts`). Spiders and beetles of others go with all that fight back (`hunters/Beasts.ts`).
 *
 * And the other way round: where hers are, for all others.
 *
 * Pure.
 */
import { headingOn } from '../../engine/creatures/surface';
import { CREATURE_SPECIES as KINDS } from '../../engine/creatures/species';
import { newCreature, type CreatureState } from '../../engine/creatures/state';
import type { Mine } from '../net/BeastLine';
import type { WorldLink } from '../net/link';
import { isOwnName } from '../tame/contract';
import { v3 } from '../vec';

const SMALL = ['housefly', 'aphid'] as const;
const isSmall = (species: string): species is (typeof SMALL)[number] => (SMALL as readonly string[]).includes(species);

export class Theirs {
  /** The same list every time. */
  readonly small: CreatureState[] = [];
  private readonly all = new Map<string, CreatureState>();

  constructor(private readonly link: Pick<WorldLink, 'beasts'>) {}

  /** Once a frame. */
  update(): void {
    const { small, all, link: { beasts } } = this;
    small.length = 0;
    if (!beasts.isShared) return;
    for (const name of beasts.names()) {
      const it = isOwnName(name) ? beasts.ownOf(name) : null, now = it === null || !isSmall(it.species) ? null : beasts.of(name);
      if (it === null || now === null || !isSmall(it.species)) continue;
      let c = all.get(name);
      if (c === undefined) all.set(name, c = newCreature({ id: name, species: it.species, cellKey: '', at: now.at, height: now.height, heading: 0, phase: (Number(name.slice(2)) * 0.618) % 1, lengthMm: KINDS[it.species].lengthMm * it.size }));
      c.at = now.at;
      c.height = now.height;
      c.up = { ...now.up };
      c.heading = headingOn(now.up, now.forward);
      c.behaviour = now.act === 'leaps' ? 'fly' : 'idle';
      c.tier = 'full';
      small.push(c);
    }
    for (const name of all.keys()) if (beasts.of(name) === null) all.delete(name);
  }
}

/** Those of hers, for all others. `lies`: it has no health left. */
export function* smallOnes(small: Iterable<CreatureState>, lying: Iterable<{ readonly id: string; readonly at: CreatureState['at']; readonly height: number; readonly heading: number }>): Generator<Mine> {
  const of = (c: Pick<CreatureState, 'id' | 'at' | 'height' | 'heading'>, act: Mine['act'], up = v3(0, 1, 0)): Mine => {
    const s = Math.sin(c.heading), k = Math.cos(c.heading), d = s * up.x + k * up.z;
    return { name: c.id, at: c.at, height: c.height, up, forward: v3(s - up.x * d, -up.y * d, k - up.z * d), speed: act === 'leaps' ? 1 : 0, act, since: 0, weary: 0, after: null, holds: false, inWeb: false };
  };
  for (const c of small) yield of(c, c.behaviour === 'fly' ? 'leaps' : 'stands', v3(c.up.x, c.up.y, c.up.z));
  for (const c of lying) yield of(c, 'lies', v3(0, -1, 0));
}
