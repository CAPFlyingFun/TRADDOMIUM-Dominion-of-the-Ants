/**
 * WHAT STANDS ON THE GROUND, from straight above and as simple as can be: trunks, crowns, bushes, rocks, and close by leaves,
 * twigs, stones, flowers and blades of grass. Each is where it stands in the game and as big as it is there.
 *
 * Only what is there for everybody is shown (`closeBy.ts`), however much of it this phone draws.
 */
import { world, type WorldPoint } from '../../engine/world/coords';
import { CELL_SPAN } from '../../engine/world/objects/cells';
import { shareCloseBy } from '../../engine/world/objects/closeBy';
import type { ObjectFamily } from '../../engine/world/objects/families';
import type { FamilyBatch } from '../../engine/world/objects/populate';
import { TREE_PALM } from '../../engine/world/objects/populate';
import type { Piece } from './ground';

type Ink = CanvasRenderingContext2D;

/** What there is in one square: of the families that were asked for, at least. */
export interface Square {
  readonly batches: Readonly<Record<ObjectFamily, FamilyBatch>>;
}

/** These are somebody: they can be worked out anywhere on the island. The rest is known only where it has grown for the picture of the world. */
export const MAJORS: readonly ObjectFamily[] = ['rock', 'shrub', 'tree'];
/** From the ground up. */
export const MINORS: readonly ObjectFamily[] = ['leaf', 'stone', 'twig', 'coastal', 'grass', 'flower', 'fern', 'broadleaf', 'reed'];

/** How far one reaches from where it stands, over its size: enough to find it from the next piece. */
const REACH: Readonly<Record<ObjectFamily, number>> = { leaf: 0.6, stone: 0.6, twig: 0.6, coastal: 0.7, grass: 0.5, flower: 0.3, fern: 1, broadleaf: 1, reed: 0.4, rock: 0.6, shrub: 0.7, tree: 0.45 };
/** The biggest of each, cm. */
const LARGEST: Readonly<Record<ObjectFamily, number>> = { leaf: 12, stone: 20, twig: 60, coastal: 60, grass: 100, flower: 40, fern: 60, broadleaf: 50, reed: 180, rock: 250, shrub: 150, tree: 2600 };
/** The farthest any of these reaches, cm. */
export const farthest = (families: readonly ObjectFamily[]): number => Math.max(...families.map((f) => REACH[f] * LARGEST[f]));
/** Smaller than this, dots, a thing isn't worth drawing. */
const SMALLEST = 0.7;
/** From so many cm to a dot of ground on, a tree is its crown. */
export const CROWNS = 10;
const PETALS = ['#f6f1e4', '#f3cf4e', '#d8573f', '#a77bd0'] as const;
const TAU = Math.PI * 2;

const limits = new WeakMap<FamilyBatch, number>();
const limitOf = (b: FamilyBatch): number => {
  let limit = limits.get(b);
  if (limit === undefined) limits.set(b, limit = shareCloseBy(b.family, b.count));
  return limit;
};

/** The squares a piece takes in, with all whose things may reach into it. */
export function cellsOf({ wx, wz, side, dot }: Piece, reach: number): { readonly cx: number; readonly cz: number }[] {
  const out: { cx: number; cz: number }[] = [], long = side * dot;
  for (let cz = Math.floor((wz - reach) / CELL_SPAN); cz <= Math.floor((wz + long + reach) / CELL_SPAN); cz += 1) {
    for (let cx = Math.floor((wx - reach) / CELL_SPAN); cx <= Math.floor((wx + long + reach) / CELL_SPAN); cx += 1) out.push({ cx, cz });
  }
  return out;
}

/** One sort of thing out of one square, onto the canvas of a piece that has `dots` dots to a cm. `crowns`: a tree is its crown. */
export function drawFamily(ink: Ink, { batches }: Square, family: ObjectFamily, piece: Piece, dots: number, crowns: boolean): void {
  const batch = batches[family], { count, wx, wz, size, rank } = batch, long = piece.side * piece.dot;
  if (count === 0 || LARGEST[family] * REACH[family] * dots < SMALLEST) return;
  const limit = limitOf(batch), put = PUT[family], begin = BEGIN[family];
  begin?.(ink, dots);
  for (let i = 0; i < count; i += 1) {
    if (rank[i] >= limit) continue;
    const x = wx[i] - piece.wx, z = wz[i] - piece.wz, out = size[i] * REACH[family];
    if (x < -out || z < -out || x > long + out || z > long + out || out * dots < SMALLEST) continue;
    put(ink, x * dots, z * dots, size[i] * dots, batch, i, !crowns);
  }
  if (begin !== undefined) ink.stroke();
}

/** `near`: what is under a crown matters more than the crown. */
type Put = (ink: Ink, x: number, y: number, size: number, batch: FamilyBatch, i: number, near: boolean) => void;

/** Where one that lies or leans, and is a line on the map, ends, seen from where it stands: how far each way, over its size. */
function lineOf(b: FamilyBatch, i: number): readonly [x0: number, z0: number, x1: number, z1: number] | null {
  switch (b.family) {
    case 'twig': {
      const x = Math.cos(b.spin[i]) * 0.5, z = Math.sin(b.spin[i]) * 0.5;
      return [-x, z, x, -z];
    }
    case 'grass': case 'reed': {
      // It leans over, and that is what is seen of it from up here.
      const long = b.family === 'reed' ? 0.12 : Math.min(0.42, 0.1 + Math.abs(Math.sin(b.lean[i])) * 0.6);
      return [0, 0, Math.cos(b.leanDir[i]) * long, Math.sin(b.leanDir[i]) * long];
    }
    default: return null;
  }
}

/** The middle of one, as it is on the map: of a tree, a bush or a stone just that, and of a stick or a blade the nearest place along it. */
export function middleOf(b: FamilyBatch, i: number, near: WorldPoint): WorldPoint {
  const wx = b.wx[i], wz = b.wz[i], line = lineOf(b, i);
  if (line === null) return world(wx, wz);
  const [x0, z0, x1, z1] = line.map((v) => v * b.size[i]), dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((near.wx - wx - x0) * dx + (near.wz - wz - z0) * dz) / Math.max(1e-6, dx * dx + dz * dz)));
  return world(wx + x0 + dx * t, wz + z0 + dz * t);
}

/** What is only a line is one long path for all of them, which is a great deal quicker than a thousand. */
const BEGIN: Partial<Record<ObjectFamily, (ink: Ink, dots: number) => void>> = {
  grass: (ink, dots) => line(ink, 'rgba(158, 182, 84, 0.72)', Math.max(0.8, 0.7 * dots)),
  reed: (ink, dots) => line(ink, 'rgba(150, 152, 78, 0.85)', Math.max(1, 1.4 * dots)),
  twig: (ink, dots) => line(ink, 'rgba(74, 48, 27, 0.85)', Math.max(1, 1.3 * dots)),
};

function line(ink: Ink, colour: string, wide: number): void {
  ink.strokeStyle = colour;
  ink.lineWidth = wide;
  ink.lineCap = 'round';
  ink.beginPath();
}

function stroke(ink: Ink, x: number, y: number, size: number, b: FamilyBatch, i: number): void {
  const [x0, y0, x1, y1] = lineOf(b, i) as readonly number[];
  ink.moveTo(x + x0 * size, y + y0 * size);
  ink.lineTo(x + x1 * size, y + y1 * size);
}

/** A round thing with the light on its north-western side. */
function ball(ink: Ink, x: number, y: number, wide: number, high: number, turn: number, dark: string, light: string): void {
  ink.fillStyle = dark;
  ink.beginPath();
  ink.ellipse(x, y, wide, high, turn, 0, TAU);
  ink.fill();
  if (wide < 2) return;
  ink.fillStyle = light;
  ink.beginPath();
  ink.ellipse(x - wide * 0.18, y - high * 0.2, wide * 0.68, high * 0.64, turn, 0, TAU);
  ink.fill();
}

/** Leaves that go out from the middle. */
function star(ink: Ink, x: number, y: number, long: number, wide: number, leaves: number, turn: number, colour: string): void {
  ink.fillStyle = colour;
  ink.beginPath();
  for (let k = 0; k < leaves; k += 1) {
    const a = turn + (k / leaves) * TAU, cx = Math.cos(a), cy = Math.sin(a);
    ink.moveTo(x, y);
    ink.quadraticCurveTo(x + cx * long * 0.5 - cy * wide, y + cy * long * 0.5 + cx * wide, x + cx * long, y + cy * long);
    ink.quadraticCurveTo(x + cx * long * 0.5 + cy * wide, y + cy * long * 0.5 - cx * wide, x, y);
  }
  ink.fill();
}

/** A heap of leaves: a few round ones on one another. */
function heap(ink: Ink, x: number, y: number, r: number, turn: number, dark: string, light: string): void {
  ink.fillStyle = dark;
  ink.beginPath();
  for (let k = 0; k < 7; k += 1) {
    const a = turn + k * 2.4, far = k === 0 ? 0 : r * 0.5, wide = r * (0.52 - 0.02 * k);
    ink.moveTo(x + Math.cos(a) * far + wide, y + Math.sin(a) * far);
    ink.arc(x + Math.cos(a) * far, y + Math.sin(a) * far, wide, 0, TAU);
  }
  ink.fill();
  if (r < 3) return;
  ink.fillStyle = light;
  ink.beginPath();
  for (let k = 0; k < 4; k += 1) {
    const a = turn + 1 + k * 1.7, far = r * 0.36, wide = r * 0.24;
    ink.moveTo(x - r * 0.12 + Math.cos(a) * far + wide, y - r * 0.14 + Math.sin(a) * far);
    ink.arc(x - r * 0.12 + Math.cos(a) * far, y - r * 0.14 + Math.sin(a) * far, wide, 0, TAU);
  }
  ink.fill();
}

const PUT: Readonly<Record<ObjectFamily, Put>> = {
  grass: stroke,
  reed: stroke,
  twig: stroke,
  leaf: (ink, x, y, size, b, i) => {
    ink.fillStyle = b.tint[i] < 0.5 ? 'rgba(158, 104, 54, 0.85)' : 'rgba(126, 78, 40, 0.85)';
    ink.beginPath();
    ink.ellipse(x, y, size * 0.5, size * 0.19, -b.spin[i], 0, TAU);
    ink.fill();
  },
  stone: (ink, x, y, size, b, i) => ball(ink, x, y, size * 0.5, size * 0.38, -b.spin[i], '#5d554d', '#968c80'),
  rock: (ink, x, y, size, b, i) => {
    // Sheer enough to throw a shade.
    ink.fillStyle = 'rgba(16, 10, 5, 0.34)';
    ink.beginPath();
    ink.ellipse(x + size * 0.07, y + size * 0.08, size * 0.5, size * 0.4, -b.spin[i], 0, TAU);
    ink.fill();
    ball(ink, x, y, size * 0.48, size * 0.38, -b.spin[i], '#514a44', '#8d8378');
  },
  flower: (ink, x, y, size, b, i) => {
    ink.fillStyle = PETALS[b.variant[i] % PETALS.length];
    ink.beginPath();
    ink.arc(x, y, Math.max(1.1, size * 0.11), 0, TAU);
    ink.fill();
  },
  fern: (ink, x, y, size, b, i) => star(ink, x, y, size * Math.min(1, b.girth[i] * 1.05), size * 0.09, 7, b.spin[i], 'rgba(58, 104, 42, 0.9)'),
  broadleaf: (ink, x, y, size, b, i) => star(ink, x, y, size * Math.min(1, b.girth[i] * 1.5), size * 0.3, 3, b.spin[i] + 0.5, 'rgba(76, 134, 54, 0.92)'),
  coastal: (ink, x, y, size, b, i) => heap(ink, x, y, size * Math.min(0.7, b.girth[i] * 0.55), b.spin[i], 'rgba(112, 144, 62, 0.85)', 'rgba(150, 180, 92, 0.85)'),
  shrub: (ink, x, y, size, b, i) => heap(ink, x, y, size * Math.min(0.7, b.girth[i] * 0.55), b.spin[i], 'rgba(48, 84, 36, 0.78)', 'rgba(92, 132, 60, 0.7)'),
  tree: (ink, x, y, size, b, i, near) => {
    const trunk = Math.max(1, size * b.girth[i] * 0.5), palm = b.variant[i] === TREE_PALM, crown = size * (palm ? 0.26 : 0.36);
    // From afar a crown is what there is of a tree. Close by it would hide all that is under it, so there it is hardly more than its shade.
    if (!near) {
      if (palm) star(ink, x, y, crown, crown * 0.16, 9, b.spin[i], 'rgba(62, 104, 44, 0.95)');
      else heap(ink, x, y, crown, b.spin[i], 'rgba(38, 68, 30, 0.95)', 'rgba(78, 116, 50, 0.9)');
      return;
    }
    ink.fillStyle = 'rgba(22, 40, 14, 0.16)';
    ink.beginPath();
    ink.arc(x, y, crown, 0, TAU);
    ink.fill();
    ink.fillStyle = 'rgba(16, 10, 5, 0.4)';
    ink.beginPath();
    ink.arc(x + trunk * 0.3, y + trunk * 0.34, trunk * 1.25, 0, TAU);
    ink.fill();
    ball(ink, x, y, trunk, trunk, b.spin[i], '#4b3220', '#8a6544');
  },
};
