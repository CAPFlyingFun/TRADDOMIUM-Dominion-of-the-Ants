/**
 * WORMS IN A ROOM. The engine of each phone moves its own, so two phones would have the same worm in two places. One phone thinks for each that is awake (`net/BeastLine.ts`), and all others lay it where that one has it; the one that is
 * fought goes by the fight of whoever leads it (`fight/Fight.ts`).
 *
 * Aphids and flies go another way (`SharedSmall.ts`): nobody fights those.
 */
import type { WorldPoint } from '../../engine/world/coords';
import type { Fight } from '../fight/Fight';
import { insectIdOf, insectParts } from '../life/names';
import type { Mine } from '../net/BeastLine';
import type { WorldLink } from '../net/link';
import { v3 } from '../vec';
import type { Insects } from './Insects';
import { nameOf } from './wild';

export interface SharedWormsOptions {
  readonly link: Pick<WorldLink, 'beasts' | 'wild' | 'worldMs' | 'settings'>;
  readonly insects: Pick<Insects, 'about' | 'lead' | 'worms'>;
  readonly fight: () => Pick<Fight, 'isLeading' | 'leads' | 'burrow'> | null;
}

const UP = Object.freeze(v3(0, 1, 0));
/** Of how fast it got on in the last frame so much counts at once. */
const NEW = 0.3;

export class SharedWorms {
  /** Those that are led from another phone. */
  private readonly led = new Set<string>();
  /** Where each near was a moment ago, and how fast it has got on, cm/s: the engine doesn't say. */
  private readonly crawls = new Map<string, { at: WorldPoint; goes: number }>();

  constructor(private readonly options: SharedWormsOptions) {}

  /** Those this phone thinks for, and first of all the one it fights. */
  *mine(): Generator<Mine> {
    const { link: { beasts, wild }, insects, fight } = this.options, at = fight();
    if (at !== null) yield* at.leads();
    for (const { id, species, tier, at: spot, height, heading } of insects.about) {
      const name = species === 'earthworm' && tier !== 'far' ? nameOf(id) : null;
      if (name === null || at?.isLeading(name) === true || !wild.isIn(name, this.options.link.worldMs()) || !beasts.isMine(name)) continue;
      // One that sleeps lies where it is (`SleepingWorms.ts`).
      const goes = this.crawls.get(id)?.goes ?? 0, led = insects.worms.led.get(id);
      yield { name, at: spot, height, up: UP, forward: v3(Math.sin(heading), 0, Math.cos(heading)), speed: goes, act: goes > 0.01 ? 'walks' : 'stands', since: 0, weary: 0, after: null, holds: false, inWeb: false, ...(led?.limp === true || led?.tunnel === true ? { limp: led.limp, under: led.tunnel } : {}) };
    }
  }

  /** Once a frame, before the insects move. */
  update(dt: number): void {
    const { led, crawls, options: { link, insects, fight } } = this, { beasts } = link, at = fight();
    if (!beasts.isShared) return;
    const about = new Set<string>();
    for (const { id, species, tier, at: spot } of insects.about) {
      if (species !== 'earthworm' || tier === 'far') continue;
      about.add(id);
      const was = crawls.get(id), far = was === undefined ? 0 : Math.hypot(spot.wx - was.at.wx, spot.wz - was.at.wz);
      crawls.set(id, { at: spot, goes: dt > 0 ? (was?.goes ?? 0) * (1 - NEW) + (far / dt) * NEW : 0 });
    }
    for (const id of crawls.keys()) if (!about.has(id)) crawls.delete(id);
    // One that somebody has just won over is there under its new name, and not where it was as well.
    const taken = new Set([...beasts.names()].flatMap((name) => beasts.ownOf(name)?.seat ?? []));
    for (const name of beasts.names()) {
      const id = insectParts(name)?.species === 'earthworm' ? insectIdOf(name) : null, now = id === null || at?.isLeading(name) === true || taken.has(name) ? null : beasts.of(name);
      if (id === null || now === null) continue;
      led.add(name);
      insects.lead(id, { at: now.at, height: now.height, heading: Math.atan2(now.forward.x, now.forward.z), wild: now.weary, tempo: link.settings.now.wormWrithing, limp: now.limp || !link.wild.isIn(name, link.worldMs()), tunnel: now.under, wide: at?.burrow.wide ?? 0, here: true });
    }
    for (const name of led) {
      const leading = at?.isLeading(name) === true;
      if (!leading && beasts.of(name) !== null && !taken.has(name)) continue;
      led.delete(name);
      const id = insectIdOf(name);
      // It goes on by itself from there, or her own fight leads it.
      if (id !== null && !leading) insects.lead(id, null);
    }
  }
}
