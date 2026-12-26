/**
 * SOMETHING MUCH BIGGER THAN SHE IS, near enough that she had better call before she goes any nearer: an animal that is about,
 * by name, how far off it is and where. For now that is an earthworm that has come up.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { unitsOfMm } from '../../engine/creatures/species';
import { isPrey, PREY } from '../fight/prey';
import type { Insects } from '../insects/Insects';
import { insectName } from '../life/names';
import type { Place } from '../trail/path';

export interface Danger {
  /** As the host knows it, and as it is called on the screen. */
  readonly name: string;
  readonly what: string;
  /** Where of it is nearest. */
  readonly at: Place;
  readonly far: number;
}

/** So many times as long as she is, it is much bigger. */
const BIGGER = 3;

/** The nearest one, or null. `length`: hers, cm. */
export function dangerNear(insects: Pick<Insects, 'worms' | 'find'>, at: WorldPoint, height: number, length: number, within: number): Danger | null {
  const touch = insects.worms.touch(at, height, within), c = touch === null ? null : insects.find(touch.id), worm = touch === null ? null : insects.worms.jointsOf(touch.id);
  const parts = /^([a-z-]+):(-?\d+),(-?\d+):(\d+)$/.exec(touch?.id ?? '');
  // What lies dead does nobody any harm.
  if (touch === null || insects.worms.led.get(touch.id)?.limp === true || c === null || worm === null || parts === null || !isPrey(c.species) || unitsOfMm(c.lengthMm) < BIGGER * length) return null;
  const { joint: i } = touch, [, species, cx, cz, n] = parts;
  return { name: insectName(species, Number(cx), Number(cz), Number(n)), what: PREY[c.species].name, at: { at: world(worm.x[i], worm.z[i]), height: worm.y[i] }, far: touch.gap };
}
