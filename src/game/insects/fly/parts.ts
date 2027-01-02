/**
 * THE PARTS OF A HOUSEFLY TO HOLD ON TO (Joshua, 2027-01-01: “procedural anatomical IDs … reuse existing geometry, movement and animation information”). It is drawn by the engine, with a model and bones of its own. Here stands what of that somebody small can have under her feet: its head, its
 * thorax and its abdomen as eggs, six legs in three pieces each, and two wings as flat plates. Read off `public/models/housefly.glb` once; `tests/game/flyParts.test.ts` holds the two together.
 *
 * WHERE THEY ARE JUST NOW is read from the fly as it is drawn (`drawn.ts`). One that isn't drawn stands as in its model.
 *
 * ANOTHER ONE THAT FLIES (Joshua wants a dragonfly and a butterfly) is a table like `FLY` with the names of its bones, a line in `hunters/bodies.ts`, and one where its seat is, in `data/ride.json`.
 *
 * Pure.
 */
import type { Act } from '../../hunters/contract';
import type { Built, Jointed, Pad } from '../../hunters/bodies';
import { facing, placed, type Frame } from '../../hunters/feet';
import type { Egg } from '../../hunters/moves';
import { layPiece, Rig, type JointPlan, type LegPlan } from '../../hunters/rig';
import { aheadOn } from '../../../engine/creatures/surface';
import { copy, cross, normalize, v3, type Vec3 } from '../../vec';

type Spot = readonly [number, number, number];

/** cm a unit of the model is, for a fly of 6.5 mm. */
export const UNIT = 0.65 / 3.7633;
const cm = ([x, y, z]: Spot): Spot => [x * UNIT, y * UNIT, z * UNIT];

/** One leg, by its bones from its hip down: where each begins, and the end of the last. The right one is the left one in a mirror, but for a hair. */
interface LegRead {
  readonly bones: { readonly left: readonly [string, string, string, string]; readonly right: readonly [string, string, string, string] };
  readonly at: readonly [Spot, Spot, Spot, Spot];
  readonly set: 0 | 1;
}
/** Everything below is in units of the model, its own frame: +X its left, +Y up, +Z ahead, its feet at 0. */
const LEGS: readonly LegRead[] = [
  { bones: { left: ['Bone_035', 'Bone_034', 'Bone_033', 'Bone_031'], right: ['Bone_029', 'Bone_028', 'Bone_027', 'Bone_025'] }, at: [[0.388, 0.427, 0.921], [0.95, 0.854, 1.562], [1.047, 0.253, 1.814], [1.494, 0.059, 2.386]], set: 1 },
  { bones: { left: ['Bone_019', 'Bone_018', 'Bone_017', 'Bone_015'], right: ['Bone_013', 'Bone_012', 'Bone_011', 'Bone_009'] }, at: [[0.446, 0.427, 0.436], [1.135, 0.893, 0.204], [1.339, 0.214, 0.533], [2.144, 0.059, 0.708]], set: 0 },
  { bones: { left: ['Bone_041', 'Bone_040', 'Bone_039', 'Bone_037'], right: ['Bone_047', 'Bone_046', 'Bone_045', 'Bone_043'] }, at: [[0.349, 0.389, 0.126], [1.087, 0.932, -0.533], [1.164, 0.253, -0.902], [1.678, 0.059, -1.572]], set: 1 },
];
/** Which bones turn its head, its abdomen and its wings. The left wing first. And the one all of them hang on, which nobody ever turns. */
export const TURNING = { body: 'Bone_001', head: 'Bone_004', abdomen: 'Bone_007', wings: ['Bone_022', 'Bone_024'] } as const;
const NECK: Spot = [0.01, 1.068, 1.174], WAIST: Spot = [0.01, 0.951, -0.669];
/** A wing: its hinge, and the plate it is, from there on: how far back its middle is, and how much farther out, half as wide, as thick and as long as it is. Folded it lies level over the abdomen. */
const WING = { hinge: [0.62, 1.415, 0.417] as Spot, tip: [1.11, 1.415, -2.33] as Spot, wide: 0.6, thick: 0.035 };

/** How thick each piece of a leg is at its two ends, cm. */
export const FLY_BARS: readonly (readonly [number, number])[] = ([[0.115, 0.095], [0.085, 0.092], [0.095, 0.055]] as const).map(([a, b]) => [a * UNIT, b * UNIT]);

const mirrored = ([x, y, z]: Spot, side: 1 | -1): Spot => [side === 1 ? x : 0.02 - x, y, z];
const far = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const HEAD = 1, ABDOMEN = 2, FIRST = 3;
/** The joints of its legs, left and right in turn, from the front, and the places each of them begins at. */
const limbs = LEGS.flatMap(({ bones, at, set }, i) => ([1, -1] as const).map((side, k) => ({ side, joint: FIRST + (i * 2 + k) * 3, bones: side === 1 ? bones.left : bones.right, at: at.map((p) => cm(mirrored(p, side))), set: (side === 1 ? set : 1 - set) as 0 | 1 })));
/** Its bones by joint, for `drawn.ts`. */
export const LIMB_BONES: readonly (readonly string[])[] = limbs.map(({ bones }) => bones);
export const WINGS_AT = FIRST + limbs.length * 3;

const joints: readonly JointPlan[] = [
  { name: 'body', on: -1, at: cm([0.01, 1.029, 0.475]) },
  { name: 'head', on: 0, at: cm(NECK) },
  { name: 'abdomen', on: 0, at: cm(WAIST) },
  ...limbs.flatMap(({ at }, i) => [0, 1, 2].map((q): JointPlan => ({ name: `leg ${i} ${q}`, on: q === 0 ? 0 : FIRST + i * 3 + q - 1, at: at[q] }))),
  ...([1, -1] as const).map((side): JointPlan => ({ name: side === 1 ? 'left wing' : 'right wing', on: 0, at: cm(mirrored(WING.hinge, side)) })),
];
const legs: readonly LegPlan[] = limbs.map(({ side, joint, at, set }) => ({ joint, on: 0, hip: at[0], long: [far(at[0], at[1]), far(at[1], at[2]), far(at[2], at[3])], foot: [at[3][0], at[3][2]], steep: 0, side, set, late: 0 }));
const eggs: readonly Egg[] = [
  { on: HEAD, at: cm([0.01, 0.965, 1.554]), r: cm([0.57, 0.426, 0.4]), along: [0, 0.2] },
  { on: 0, at: cm([0.01, 1.059, 0.46]), r: cm([0.66, 0.575, 0.998]), along: [0.2, 0.6] },
  { on: ABDOMEN, at: cm([0.01, 0.625, -1.04]), r: cm([0.571, 0.579, 0.76]), along: [0.6, 1] },
];
const LONG = far(WING.hinge, WING.tip), pads: readonly Pad[] = [0, 1].map((i) => ({ joint: WINGS_AT + i, at: [0, 0, (LONG / 2) * UNIT], r: [WING.wide * UNIT, WING.thick * UNIT, (LONG / 2) * UNIT] }));

/** The three ways of a wing that is folded: across, out of it, and from its hinge to its tip. */
export function foldedWing(side: 1 | -1): readonly [Vec3, Vec3, Vec3] {
  const a = mirrored(WING.hinge, side), b = mirrored(WING.tip, side), z = normalize(v3(b[0] - a[0], b[1] - a[1], b[2] - a[2])), y = v3(0, 1, 0);
  return [normalize(cross(v3(), y, z)), y, z];
}

/** A piece of a leg from one spot to the next, both in the frame, with the plane its three pieces bend in. */
export function layLeg({ p, r }: Rig, joint: number, at: ArrayLike<number>): void {
  const hx = at[0], hy = at[1], hz = at[2], kx = at[3], ky = at[4], kz = at[5], ex = at[6], ey = at[7], ez = at[8], tx = at[9], ty = at[10], tz = at[11], ax = kx - hx, ay = ky - hy, az = kz - hz, bx = ex - hx, by = ey - hy, bz = ez - hz, nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
  for (let i = 0; i < 9; i += 1) p[joint * 3 + i] = at[i];
  layPiece(r, joint, ax, ay, az, nx, ny, nz);
  layPiece(r, joint + 1, ex - kx, ey - ky, ez - kz, nx, ny, nz);
  layPiece(r, joint + 2, tx - ex, ty - ey, tz - ez, nx, ny, nz);
}

/** As it sits, its wings folded. */
function atRest(): Rig {
  const rig = new Rig(joints);
  for (const { joint, at } of limbs) layLeg(rig, joint, at.flat());
  for (const [i, side] of ([1, -1] as const).entries()) foldedWing(side).forEach(({ x, y, z }, k) => rig.r.set([x, y, z], (WINGS_AT + i) * 9 + k * 3));
  return rig;
}

export const FLY: Built = { key: 'housefly', long: 0.65, joints, legs, eggs, pads, rest: atRest };
const REST = atRest();
/** cm of the plan: nothing of it gets farther from its middle than that, its wings spread. */
const REACH = 3 * UNIT;

/** One fly, as somebody who holds on to it knows it: the same as `Moves` is for those that are moved by it. */
export class FlyParts implements Jointed {
  readonly kind = FLY;
  readonly rig = atRest();
  readonly frame: Frame = { at: v3(), x: v3(1, 0, 0), y: v3(0, 1, 0), z: v3(0, 0, 1), size: 1 };
  readonly reach = REACH;
  readonly act: Act | null = null;
  /** Its wings beat, or are about to: nobody has a foot on them. */
  isUp = false;

  constructor(readonly name: string) {}

  /** It stands there with all its parts as in its model. `heading` as the engine has it, `size`: how many times as long as the mean of its kind. */
  stands(at: Vec3, up: Vec3, heading: number, size: number): void {
    const { frame: f, rig } = this, way = { x: 0, y: 0, z: 0 };
    aheadOn(up, heading, way);
    copy(f.at, at);
    copy(f.y, up);
    copy(f.z, way);
    normalize(cross(f.x, f.y, f.z));
    f.size = size;
    rig.copy(REST);
  }

  world(p: ArrayLike<number>, o: number, out: Vec3): Vec3 {
    return placed(this.frame, p, o, out);
  }

  way(r: ArrayLike<number>, o: number, out: Vec3): Vec3 {
    return facing(this.frame, r, o, out);
  }
}
