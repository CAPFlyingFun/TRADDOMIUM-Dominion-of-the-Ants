/**
 * SOMEBODY STANDS ON AN ANIMAL THAT MOVES, and isn't taken along by anybody's wish: she has climbed onto it and walks about there. Drawn from her own places she trembled on every other phone, for those come a few times a second and a little late, and the animal under her is somewhere else
 * by then. So her phone says where on it she is (`Perch`) and which way she faces, as the part has it that she is on, and the others draw her there.
 *
 * AND HOW SHE IS ON IT (`fight/attach.ts`): on her feet, which needs no word, on her feet with her jaws shut on it, or dangling by her jaws. A dangling one is hung up here by the same file as on her own phone (`fight/dangle.ts`), so what goes over the wire is the spot her jaws are at, and
 * nothing of her legs.
 *
 * IT IS SAID SELDOM: when she has gone a little farther on it, and no more than some times a second. Standing still she says it again every few seconds, for whoever has come near meanwhile. The host keeps no list of it, and nobody needs to ask.
 *
 * Pure. The server runs this file.
 */
import type { PartsKey } from '../hunters/contract';
import type { Jointed } from '../hunters/bodies';
import { intoPart, isPerch, outOf, partsOf, perchIn, perchOn, pointed, type Perch } from '../hunters/perches';
import { copy, dot, normalize, set, tangent, v3, type Vec3 } from '../vec';
import { hang, newHung } from '../fight/dangle';
import type { Aboard } from './Passenger';
import { RIDE } from './ride';

/** `face`: which way she faces, as the part has it. */
export interface Stands {
  readonly on: string;
  readonly at: Perch;
  readonly face: readonly [number, number, number];
  /** Left out: on her feet. `jaws`: she dangles by them, and `at` is where they are. `both`: her feet are set and her jaws are shut on it, as she stings. */
  readonly how?: 'jaws' | 'both';
}

const { stands: S, rides: R } = RIDE;
const round = (n: number): number => Math.round(n * 100) / 100;

/** `on` has been looked at already. */
export function readStands(on: string, raw: unknown): Stands | null {
  const { at, face, how } = (raw ?? {}) as { readonly at?: unknown; readonly face?: unknown; readonly how?: unknown };
  if (how !== undefined && how !== 'jaws' && how !== 'both') return null;
  return isPerch(at) && Array.isArray(face) && face.length === 3 && face.every((n) => typeof n === 'number' && Math.abs(n) <= 1.01) ? { on, at: { part: at.part, at: at.at }, face: face as unknown as Stands['face'], ...(how === undefined ? {} : { how }) } : null;
}
export const canStand = (key: PartsKey, { at: { part } }: Stands): boolean => part < partsOf(key);

const p = v3(), n = v3(), to = v3(), w = v3(), f = v3(), hung = newHung();

/** Her own phone: what there is to say about it. */
export class SaysStands {
  private said: Stands | null = null;
  private at = -Infinity;

  /** Once a frame. `nowMs`: by the world's clock, for the others forget by that as well: on a slow phone the frames count for less. `moves`: the animal she has had her feet on for a while, or null. `how`: and how she is on it. Dangling, `body` is where her jaws are, and the way she faced when her feet slipped. Returns what is to be said, null: she is off it, undefined: nothing. */
  step(on: string | null, moves: Jointed | null, body: { readonly at: { readonly wx: number; readonly wz: number }; readonly height: number; readonly forward: Vec3 }, nowMs: number, how?: Stands['how']): Stands | null | undefined {
    const { said } = this, since = (nowMs - this.at) / 1000;
    if (on === null || moves === null) {
      if (said === null) return undefined;
      this.said = null;
      this.at = -Infinity;
      return null;
    }
    // How she is on it is told at once.
    if (said?.on === on && said.how === how && since < S.every) return undefined;
    const at = perchOn(moves, set(p, body.at.wx, body.height, body.at.wz), R.reach);
    if (at === null) return undefined;
    intoPart(moves, at.part, body.forward, n);
    const face = [round(n.x), round(n.y), round(n.z)] as const, { size } = moves.frame;
    if (said?.on === on && said.how === how && said.at.part === at.part && since < S.again && Math.hypot(...at.at.map((v, i) => v - said.at.at[i])) * size < S.goes && Math.hypot(...face.map((v, i) => v - said.face[i])) < S.turns) return undefined;
    this.at = nowMs;
    return this.said = { on, at, face, ...(how === undefined ? {} : { how }) };
  }
}

/** Everybody else's: her, as she is to be drawn on it. One of these for one ant. */
export class Stander {
  private now: Stands | null = null;
  /** What is left between where she was seen and where she is, and which way is up and ahead for her: as the animal's own frame has it, so that it goes along with that. */
  private readonly off = v3();
  private readonly up = v3(0, 1, 0);
  private readonly faces = v3(0, 0, 1);
  private readonly is = v3();
  private fresh = true;

  /** When the animal has moved. `lies`: she has lain down there. `as`: for somebody who dangles, how long she is, cm, how high the ground is there and the world's clock, s. */
  step(moves: Jointed, stands: Stands, lies: boolean, dt: number, out: Aboard, as: { readonly long: number; readonly floor: number; readonly clock: number } | null = null): void {
    const { off, up, faces, is } = this, { x, y, z, at: mid } = moves.frame, { part } = stands.at, dangles = stands.how === 'jaws' && as !== null;
    // The place, its way out and the way she faces: in the animal's own three ways, cm.
    let spot = perchIn(moves, stands.at, to);
    outOf(moves.kind.key, stands.at, n);
    pointed(moves, part, n.x, n.y, n.z, n);
    pointed(moves, part, ...stands.face, f);
    if (dangles) {
      // She hangs in the world, for down is the same for everybody.
      set(w, x.x * f.x + y.x * f.y + z.x * f.z, x.y * f.x + y.y * f.y + z.y * f.z, x.z * f.x + y.z * f.y + z.z * f.z);
      set(f, x.x * n.x + y.x * n.y + z.x * n.z, x.y * n.x + y.y * n.y + z.y * n.z, x.z * n.x + y.z * n.y + z.z * n.z);
      const { at, up: u, forward: h } = hang(spot, f, w, as.long, as.floor, as.clock, hung);
      spot = at;
      set(n, dot(u, x), dot(u, y), dot(u, z));
      set(f, dot(h, x), dot(h, y), dot(h, z));
    }
    const a = spot.x - mid.x, b = spot.y - mid.y, c = spot.z - mid.z;
    set(p, a * x.x + b * x.y + c * x.z, a * y.x + b * y.y + c * y.z, a * z.x + b * z.y + c * z.z);
    if (this.now !== stands) {
      if (this.now !== null) set(off, is.x - p.x, is.y - p.y, is.z - p.z);
      if (Math.hypot(off.x, off.y, off.z) > S.far) set(off, 0, 0, 0);
      this.now = stands;
    }
    const rest = Math.exp(-dt / S.settles), k = this.fresh ? 1 : 1 - rest, was = Math.hypot(off.x, off.y, off.z);
    this.fresh = false;
    set(off, off.x * rest, off.y * rest, off.z * rest);
    set(is, p.x + off.x, p.y + off.y, p.z + off.z);
    normalize(set(up, up.x + (n.x - up.x) * k, up.y + (n.y - up.y) * k, up.z + (n.z - up.z) * k));
    set(faces, faces.x + (f.x - faces.x) * k, faces.y + (f.y - faces.y) * k, faces.z + (f.z - faces.z) * k);
    tangent(n, faces, up);
    normalize(n);
    copy(faces, n);
    set(out.at, mid.x + x.x * is.x + y.x * is.y + z.x * is.z, mid.y + x.y * is.x + y.y * is.y + z.y * is.z, mid.z + x.z * is.x + y.z * is.y + z.z * is.z);
    set(out.up, x.x * up.x + y.x * up.y + z.x * up.z, x.y * up.x + y.y * up.y + z.y * up.z, x.z * up.x + y.z * up.y + z.z * up.z);
    set(out.forward, x.x * faces.x + y.x * faces.y + z.x * faces.z, x.y * faces.x + y.y * faces.y + z.y * faces.z, x.z * faces.x + y.z * faces.y + z.z * faces.z);
    out.speed = dt > 0 ? (was * (1 - rest)) / dt : 0;
    // Nobody walks who dangles.
    if (out.speed < S.still || dangles) out.speed = 0;
    out.isThere = lies;
  }
}
