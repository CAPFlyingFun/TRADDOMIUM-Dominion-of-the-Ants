/**
 * SOMETHING THAT CAN HURT SOMEBODY ("Orders and threats" in `docs/SYSTEMS.md`): who it is, where it is and where it is heading, how far it reaches, whom it is after and how dangerous it is.
 * It is the other side of a `Hunt` (`contract.ts`): that says what there is to bite, this says what bites.
 *
 * WHOEVER KNOWS OF ONE SAYS SO, and whoever has to keep somebody from it reads them all alike, without knowing what sort of thing it is: guardians now (`guard/stand.ts`), nestmates and companions later.
 *
 *   AN ANT, a player's or one who goes with him, is one when the host has named her: he struck first (`guard/rules.ts`). `Attackers` watches where she goes.
 *   AN ANIMAL THAT ATTACKS will be one from when it has picked somebody, before it has bitten anybody (step 6). Whoever moves it hands them over (`GuardsOptions.threats`). None does yet.
 *
 * AN EARTHWORM IS NONE. It throws off whoever is on it and is after nobody. She is at it because she wants to be, and guardians who kept the two apart would only stand in her way.
 *
 * Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { AntPose } from '../ants/body';
import { bodyLength, type AntKindId } from '../ants/kinds';
import type { SpeciesId } from '../ants/species';
import { reachOf } from '../abilities/table';
import type { WorldSettings } from '../settings';
import { set, v3, type Vec3 } from '../vec';
import { jawsOf } from './prey';

export interface Threat {
  /** As the host knows it. */
  readonly name: string;
  readonly at: WorldPoint;
  readonly height: number;
  /** How it really gets on, cm/s: x = wx, y = up, z = wz. And where its legs would take it: one who is held off runs, and stays where he is. */
  readonly going: Vec3;
  readonly wants: Vec3;
  /** cm: how long it is, and how far from its own skin it can hurt. */
  readonly length: number;
  readonly reach: number;
  /** Whom it is after, by name, or null: whoever is nearest. */
  readonly after: string | null;
  /** What one bite of it does, a grown Worker's being 1. */
  readonly danger: number;
  /** s: another phone walks it, and this one sees it where it was so long ago, as that one sees whoever is walked here. 0: this phone walks it. */
  readonly late: number;
}

/** An ant as this phone sees her (`RemoteAnt`). */
export interface SeenAnt {
  readonly id: string;
  readonly kind: AntKindId;
  readonly speciesId?: SpeciesId;
  readonly growth: number;
  readonly pose: AntPose;
}

/** s: over so long it is looked at how somebody gets on. cm: farther than that in one frame she was put there. */
const LOOKS = 0.07, PUT = 5;

type Watched = { -readonly [K in keyof Threat]: Threat[K] } & { seen: boolean };

/** Ants who are after somebody. How they get on is seen and not taken from what they say: one who is held off runs and stays where she is. */
export class Attackers {
  private readonly all = new Map<string, Watched>();
  private readonly list: Threat[] = [];

  /** Once a frame. `names`: whom the host has named. Returns those of them who are there, the same list and objects every time. */
  look(names: readonly string[], ants: readonly SeenAnt[], after: string, late: number, settings: WorldSettings, dt: number): readonly Threat[] {
    const { all, list } = this;
    list.length = 0;
    if (names.length === 0) {
      all.clear();
      return list;
    }
    for (const one of all.values()) one.seen = false;
    for (const { id, kind, speciesId, growth, pose: { at, height, forward, speed } } of ants) {
      if (!names.includes(id)) continue;
      const who = { kind, growth, speciesId }, length = bodyLength(who, settings);
      let one = all.get(id);
      if (one === undefined) all.set(id, one = { name: id, at, height, going: v3(), wants: v3(), length, reach: 0, after, danger: 0, late, seen: true });
      const dx = at.wx - one.at.wx, dy = height - one.height, dz = at.wz - one.at.wz, k = 1 - Math.exp(-dt / LOOKS), { going: g } = one;
      if (Math.hypot(dx, dy, dz) > PUT) set(g, 0, 0, 0);
      else if (dt > 0) set(g, g.x + (dx / dt - g.x) * k, g.y + (dy / dt - g.y) * k, g.z + (dz / dt - g.z) * k);
      set(one.wants, forward.x * speed, forward.y * speed, forward.z * speed);
      one.at = at;
      one.height = height;
      one.length = length;
      one.reach = reachOf('bite', length);
      one.danger = jawsOf(who);
      one.late = late;
      one.seen = true;
      list.push(one);
    }
    for (const [id, one] of all) if (!one.seen) all.delete(id);
    return list;
  }
}
