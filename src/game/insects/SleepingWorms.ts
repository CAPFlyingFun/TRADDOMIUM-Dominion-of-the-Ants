/**
 * EARTHWORMS THAT SLEEP (`knock/`) and nobody fights just now. While somebody is at one the fight has it (`fight/Fight.ts`). As soon as she goes away, for the leaves it eats, or because the game is opened again, it lies here where it fell, just
 * as it lay, until it wakes up or is somebody's. Without this the engine would go on with it, and it would crawl off in its sleep.
 *
 *   WHERE IT LIES   the host is told once it has come to rest (`does: 'lies'`): by its middle, for it is long, and wherever along it she stands she is beside it (`reachTo` in `knock/numbers.ts`)
 *   IN A ROOM       the phone that thinks for it does this. On the others it lies where that one has it (`SharedWorms.ts`), and when that phone is gone the next goes on from there
 *   IT WAKES UP     on the ground, and it goes about again. Under it, and it is gone for a while, like any that has got away
 */
import { world } from '../../engine/world/coords';
import { stableHash } from '../../engine/world/random';
import type { Fight } from '../fight/Fight';
import { insectIdOf, insectParts } from '../life/names';
import type { WorldLink } from '../net/link';
import { WORM } from '../settings';
import { v3, type Vec3 } from '../vec';
import type { Insects } from './Insects';
import type { Led } from './worm/WormView';

export interface SleepingWormsOptions {
  readonly link: Pick<WorldLink, 'drowsy' | 'wild' | 'worldMs' | 'settings' | 'ask' | 'beasts'>;
  readonly insects: Pick<Insects, 'find' | 'lead' | 'away' | 'worms'>;
  readonly fight: () => Pick<Fight, 'isLeading' | 'burrow'> | null;
  /** How high the ground is there, cm. */
  readonly groundAt: (at: Led['at']) => number;
}

interface Lying {
  readonly id: string;
  led: Led;
  /** s it has lain there, and until it is said again where that is. */
  lain: number;
  tells: number;
}

/** s it takes to come to rest, and until the host must have heard where it lies. cm: nearer than this to where the host has it needn't be said. */
const RESTS = 0.8, HEARS = 3, OFF = 1.5;
/** How deep it lies when it is down in its tunnel and not on the ground, cm. */
const UNDER = 0.8;
const SALT = 0x51ee;

/** One of those that sleep near her, for whoever says so over it: its middle, and how thick it is there. */
export interface Sleeper {
  readonly name: string;
  readonly at: Vec3;
  readonly round: number;
}

export class SleepingWorms {
  private readonly all = new Map<string, Lying>();

  constructor(private readonly options: SleepingWormsOptions) {}

  /** Once a frame, after the fight and those of other phones, and before the insects move. */
  update(dt: number): void {
    const { all, options: { link, insects, fight } } = this, { drowsy } = link, ms = link.worldMs();
    if (drowsy.size === 0 && all.size === 0) return;
    for (const name of drowsy.names()) {
      if (insectParts(name)?.species !== 'earthworm' || !link.wild.isIn(name, ms)) continue;
      const now = drowsy.of(name, ms, link.settings.now), id = insectIdOf(name);
      // One that waits to be claimed (`knock/claim.ts`) lies there as well, and is awake.
      const waits = now?.d.claim !== undefined;
      if (now === null || (!now.asleep && !waits) || id === null) continue;
      const isLed = fight()?.isLeading(name) === true || link.beasts?.isMine(name) === false, was = all.get(name), led = insects.worms.led.get(id);
      let one = was;
      if (isLed || one === undefined) {
        // As whoever leads it has it. Nobody has since the game was opened: it lies where the host says, one way or another.
        const lies = led ?? (now.d.spot === undefined ? null : this.laid(name, now.d.spot, now.who.size));
        if (lies === null) continue;
        if (one === undefined) all.set(name, one = { id, led: lies, lain: 0, tells: 0 });
        one.led = lies;
      }
      if (insects.find(id) === null) continue;
      if (!isLed) insects.lead(id, one.led = { ...one.led, wild: 0, limp: !waits, here: true });
      one.lain += dt;
      if (link.beasts?.isMine(name) !== false) this.tells(name, now.d.generation, one, now.d.spot, dt);
    }
    for (const [name, one] of all) {
      if (link.wild.isIn(name, ms) && drowsy.of(name, ms, link.settings.now)?.asleep === true) continue;
      if (link.wild.isIn(name, ms) && drowsy.isUnclaimed(name)) continue;
      all.delete(name);
      // It is dead, somebody's, or led by somebody: then nobody has to do with it here.
      if (!link.wild.isIn(name, ms) || fight()?.isLeading(name) === true || link.beasts?.isMine(name) === false || insects.find(one.id) === null) continue;
      if (!one.led.tunnel) insects.lead(one.id, null);
      else {
        insects.away(one.id);
        link.ask({ ask: 'lives', prey: name, generation: link.wild.generationOf(name), left: link.wild.leftOf(name, ms), gone: true });
      }
    }
  }

  /** With its middle at that place, on the ground or in a tunnel under it. */
  private laid(name: string, { x, y, z }: Vec3, size: number): Led {
    const { groundAt } = this.options, { cx = 0, cz = 0, n = 0 } = insectParts(name) ?? {}, heading = stableHash(cx * 31 + n, cz, SALT) * Math.PI * 2, half = (WORM.long * size) / 2, isUnder = groundAt(world(x, z)) - y > UNDER;
    const at = isUnder ? world(x, z) : world(x + Math.sin(heading) * half, z + Math.cos(heading) * half);
    return { at, height: isUnder ? y : groundAt(at), heading, wild: 0, limp: true, tunnel: isUnder, here: true, ...(isUnder ? { wide: this.options.fight()?.burrow.wide ?? 0 } : {}) };
  }

  private tells(name: string, generation: number, one: Lying, spot: Vec3 | undefined, dt: number): void {
    if ((one.tells -= dt) > 0 || one.lain < RESTS) return;
    const at = this.middleOf(one.id);
    if (at === null || (spot !== undefined && Math.hypot(spot.x - at.x, spot.y - at.y, spot.z - at.z) < OFF)) return;
    one.tells = HEARS;
    this.options.link.ask({ ask: 'knock', who: name, generation, does: 'lies', ...at });
  }

  private middleOf(id: string): Vec3 | null {
    const worm = this.options.insects.worms.jointsOf(id), i = worm === null ? 0 : worm.x.length >> 1;
    return worm === null ? null : v3(worm.x[i], worm.y[i], worm.z[i]);
  }

  /** Those that can be seen, wherever they lie. */
  *seen(): Generator<Sleeper> {
    for (const [name, { id }] of this.all) {
      const at = this.options.insects.worms.meshOf(id) === null ? null : this.middleOf(id);
      if (at !== null) yield { name, at, round: this.options.insects.worms.jointsOf(id)?.r[WORM.joints >> 1] ?? 0 };
    }
  }

  /** It is somebody's now, and lies as it lay. */
  isTaken(name: string): void {
    this.all.delete(name);
  }
}
