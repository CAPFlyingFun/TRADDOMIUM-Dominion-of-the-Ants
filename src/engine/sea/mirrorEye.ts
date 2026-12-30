/**
 * THE EYE'S TWIN UNDER THE WATER. What still water shows of the land is what an
 * eye would see that stood as far under the water's level as the real one
 * stands over it, looking up where the real one looks down. So the land is
 * drawn once more from there, small, and the water looks its picture up
 * (`LandMirror.ts`, `waterLook.ts`).
 *
 * Here is the arithmetic of it, and the two decisions that go with it: how big
 * that picture is, and whether it is drawn at all. Pure.
 */

export type Vec3 = readonly [number, number, number];

/** A point, as far on the other side of the water's level. */
export const mirroredPoint = ([x, y, z]: Vec3, level: number): [number, number, number] => [x, 2 * level - y, z];

/** A way to look, or which way is up, turned over. */
export const mirroredWay = ([x, y, z]: Vec3): [number, number, number] => [x, -y, z];

/**
 * Where the twin stands. Right at the water it may not stand as near to it as the eye does: everything it sees is told
 * apart by how far under the level it is (see `cutAtLevel`), and from a millimetre under hills a kilometre apart are
 * one. So it keeps `least` under, which moves what near water shows a little and what far water shows not at all.
 */
export function twinOf(eye: Vec3, level: number, least: number): [number, number, number] {
  const over = Math.max(least, eye[1] - level);
  return [eye[0], level - over, eye[2]];
}

/**
 * Have a camera's picture begin at a plane of its own choosing in place of its nearest distance (Eric Lengyel's oblique
 * near plane), by rewriting its projection, 16 numbers by columns as three keeps them. `plane` is given as the camera
 * sees it: x, y, z of its normal, which points away from the camera, and how far the plane is along it, less than
 * nothing with the camera behind it. A point is on the kept side when `x·px + y·py + z·pz + w` is above nothing.
 *
 * Whatever is under the water must stay out of what the water mirrors, and the twin looks up through the sea's bed. A
 * plane every material would have to be told about would be another shader for each; this costs none.
 */
export function cutAtLevel(projection: number[], plane: readonly [number, number, number, number]): void {
  const [cx, cy, cz, cw] = plane, e = projection;
  // The corner of the picture farthest along the plane, as the camera sees it before it is projected.
  const qx = (Math.sign(cx) + e[8]) / e[0], qy = (Math.sign(cy) + e[9]) / e[5], qz = -1, qw = (1 + e[10]) / e[14];
  const k = 2 / (cx * qx + cy * qy + cz * qz + cw * qw);
  e[2] = cx * k;
  e[6] = cy * k;
  e[10] = cz * k + 1;
  e[14] = cw * k;
}

/** How many dots the land's picture has: as wide as `wide` at the most, shaped like the screen, and even. */
export function mirrorSize(width: number, height: number, wide: number): [number, number] {
  const w = Math.max(2, Math.min(Math.round(wide), Math.round(width))), even = (n: number): number => Math.max(2, Math.round(n / 2) * 2);
  return [even(w), even((w * height) / Math.max(1, width))];
}

export interface MirrorAsked {
  /** Is anything mirrored at all, and the land as well? */
  readonly sky: boolean;
  readonly land: boolean;
  /** Is the island in the picture (not from down in a nest), and any of the sea? */
  readonly shown: boolean;
  readonly seaInSight: boolean;
  /** The eye over the water's level, world units. Under it nothing is mirrored: from below the sea is a window. */
  readonly over: number;
}

/** What is drawn for the mirror in this frame. Nothing where no sea is seen: far inland, down in a nest, with her back to it, under water. */
export function mirrorDrawn({ sky, land, shown, seaInSight, over }: MirrorAsked): { readonly sky: boolean; readonly land: boolean } {
  const any = sky && shown && seaInSight && over > 0;
  return { sky: any, land: any && land };
}

export interface SeaAsked {
  /** The eye: where it is in the world, and how high over the sea's level, world units. */
  readonly wx: number;
  readonly wz: number;
  readonly over: number;
  /** Where it looks: the way along the ground (need not be of length one), and how far up, radians, down being less than nothing. */
  readonly aheadX: number;
  readonly aheadZ: number;
  readonly pitch: number;
  /** Half of what the picture takes in from top to bottom, radians, and how much wider it is than high. */
  readonly halfHigh: number;
  readonly aspect: number;
  /** How far anything is drawn. */
  readonly far: number;
  /** The ground's height over the sea's level, anywhere. */
  readonly groundAt: (wx: number, wz: number) => number;
}

/** Soundings across the picture and along each line of them, each this many times as far as the one before, from so near. */
const FAN = 13, STEP = 1.5, NEAREST = 20;
/** Room to every side, radians: the picture may have turned a little since it was asked. */
const ROOM = 0.09;
/** The sea runs this high up a beach with a wave, world units. */
const RUN_UP = 8;
/** What a hill has to hide of the sea: its waves too, world units. And how much lower than the survey the ground may be drawn: only what is higher than that hides anything. */
const WAVES = 60, SLACK = 6;

/**
 * Whether any sea may be in the picture: the ground is sounded along a fan of lines out from the eye, and there may be
 * where it lies under the sea's level, within the picture's top and bottom, and no ground sounded before it on that line
 * stands in the way. Without that last one the answer was yes from everywhere: an island has a far coast behind its hills.
 *
 * Only ground that was sounded hides anything, so a ridge between two soundings leaves it a yes too many. A gap in the
 * hills narrower than the lines are apart can be missed: then the sea in it shows the sky as it was last painted.
 *
 * The sea's own sheets can't say: the far one's pieces are kilometres wide and lie under the whole island.
 */
export function seaInSight({ wx, wz, over, aheadX, aheadZ, pitch, halfHigh, aspect, far, groundAt }: SeaAsked): boolean {
  if (over <= 0) return false;
  const low = pitch - halfHigh - ROOM, high = pitch + halfHigh + ROOM;
  // Level water is never over the horizon.
  if (low >= 0) return false;
  const flat = Math.hypot(aheadX, aheadZ);
  // Looking steeply down, or straight up or down, the picture takes in the ground all round.
  const round = flat < 1e-6 || Math.abs(pitch) + halfHigh > 1.2;
  const wide = round ? Math.PI : Math.min(Math.PI, Math.atan(Math.tan(halfHigh) * aspect) / Math.max(0.3, Math.cos(pitch)) + ROOM);
  const toward = round ? 0 : Math.atan2(aheadZ, aheadX), lines = round ? FAN * 2 : FAN;
  if (groundAt(wx, wz) < RUN_UP && low < -1.2) return true;
  for (let i = 0; i < lines; i += 1) {
    const a = toward + wide * (round ? (2 * i) / lines - 1 : (2 * i) / (lines - 1) - 1), x = Math.cos(a), z = Math.sin(a);
    // How high the highest ground so far stands before the eye, as a slope.
    let skyline = -Infinity;
    for (let d = NEAREST; d <= far; d *= STEP) {
      const up = Math.atan2(-over, d);
      if (up > high) break;
      const ground = groundAt(wx + x * d, wz + z * d);
      if (ground < RUN_UP && up >= low && (WAVES - over) / d > skyline) return true;
      skyline = Math.max(skyline, (ground - SLACK - over) / d);
      // Nothing at the sea's level can stand over the horizon.
      if (skyline > WAVES / d) break;
    }
  }
  return false;
}
