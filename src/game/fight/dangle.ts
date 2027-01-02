/**
 * DANGLING BY HER JAWS: how somebody hangs from a spot of an animal's skin with no foot on it. Her jaws are at the spot, and the rest of her hangs down from there, a little off the skin, never through the animal and never into the ground. From the top of a back there is no hanging
 * down: there she is flung out behind her jaws. Her belly is toward the animal, so that her feet are where she wants them.
 *
 * The same for her own phone and for everybody else's, out of the spot and its way out of the skin (`Holds.ts`, `control/Stands.ts`).
 *
 * Pure.
 */
import { cross, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';
import { SURFACES } from './skins';

export interface Hung {
  readonly at: Vec3;
  readonly up: Vec3;
  readonly forward: Vec3;
}
export const newHung = (): Hung => ({ at: v3(), up: v3(0, 1, 0), forward: v3(0, 0, 1) });

const { drops: DROPS } = SURFACES.dangles;
/** She swings to and fro by so much, rad, and so many times a second. Off the ground she keeps so much of her length. */
const SWINGS = [0.07, 0.8] as const, CLEAR = 0.12;
const DOWN: Vec3 = Object.freeze(v3(0, -1, 0));
const t = v3(), s = v3(), d = v3();

/** `spot`: where her jaws are. `n`: straight out of the skin there. `face`: the way she faced when her feet slipped. `floor`: how high the ground is under it, cm. `clock`: s. */
export function hang(spot: Vec3, n: Vec3, face: Vec3, long: number, floor: number, clock: number, out: Hung): Hung {
  // Down along the skin. Under it, straight down.
  const into = Math.min(0, dot(DOWN, n));
  set(t, DOWN.x - n.x * into, DOWN.y - n.y * into, DOWN.z - n.z * into);
  const steep = Math.hypot(t.x, t.y, t.z);
  // On top of a back it gives way to the way behind her, and softly, or she would jump when it rolls.
  tangent(s, face, n);
  normalize(s, v3(1, 0, 0));
  const k = Math.max(0, 1 - steep / 0.5);
  normalize(set(t, t.x - s.x * k, t.y - s.y * k, t.z - s.z * k), v3(-s.x, -s.y, -s.z));
  normalize(set(d, t.x * DROPS + n.x * (1 - DROPS), t.y * DROPS + n.y * (1 - DROPS), t.z * DROPS + n.z * (1 - DROPS)));
  cross(s, d, n);
  if (Math.hypot(s.x, s.y, s.z) < 1e-3) cross(s, d, Math.abs(d.y) < 0.9 ? v3(0, 1, 0) : v3(1, 0, 0));
  normalize(s);
  const by = SWINGS[0] * Math.sin(clock * SWINGS[1] * Math.PI * 2);
  normalize(set(d, d.x + s.x * by, d.y + s.y * by, d.z + s.z * by));
  // The ground is nearer than she is long: then she lies along over it.
  const least = (floor + CLEAR * long - spot.y) / long;
  if (d.y < least) {
    const y = Math.min(0.9, least), flat = Math.hypot(d.x, d.z), w = Math.sqrt(1 - y * y);
    if (flat > 1e-3) set(d, (d.x / flat) * w, y, (d.z / flat) * w);
    else set(d, s.x * w, y, s.z * w);
  }
  set(out.forward, -d.x, -d.y, -d.z);
  tangent(out.up, n, out.forward);
  if (Math.hypot(out.up.x, out.up.y, out.up.z) < 1e-2) cross(out.up, s, out.forward);
  normalize(out.up);
  set(out.at, spot.x + d.x * long * 0.5, spot.y + d.y * long * 0.5, spot.z + d.z * long * 0.5);
  return out;
}
