/**
 * THE LEG OF A SPIDER, told by how thick it is from place to place: the short piece between her body and the hip, and the three that bend. Each kind says how thick, what colour and how hairy (`LegLook`), and gets all eight.
 *
 * Pure but for three's geometry.
 */
import { set } from '../../vec';
import { limbAt, type Hairs, type Loft, type Make, type Painter } from '../make';
import type { LegPlan } from '../rig';
import { BODY } from './frame';

/** So much hair of one sort on a piece. Of what is told in cm a thicker leg has more. */
export type Tuft = Omit<Hairs, 'seed' | 'keeps'>;

export interface LegPiece {
  /** How far along it that is, a share of the piece, 0 its joint .. 1 the next; and half as wide and half as thick as it is there, cm. */
  readonly thick: readonly (readonly [number, number, number])[];
  /** Over so much of its length each end is rounded off, cm. How much it is bowed up in its middle, cm. */
  readonly round: readonly [number, number];
  readonly bow?: number;
  readonly paint: Painter;
  readonly tufts: readonly Tuft[];
}

export interface LegLook {
  /** How big a picture of the cloth is on it, cm. */
  readonly tile: number;
  /** Its first piece, which never bends: half as thick as it is, how far from the middle it begins, and how much higher and farther ahead than the hip that is, cm. */
  readonly hip: { readonly thick: number; readonly from: number; readonly up: number; readonly ahead: number; readonly paint: Painter };
  /** From hip to knee, from knee to ankle, and from ankle to the tip. */
  readonly pieces: readonly [LegPiece, LegPiece, LegPiece];
  /** So many times as thick the pairs are, from front to hind. */
  readonly thick: readonly [number, number, number, number];
  /** Points round it, close by. */
  readonly sides?: readonly [number, number, number];
  /** Its pieces are pipes (`OPEN`) as soon as she is so far off that no hair is seen on them any more. Left out: not before she is much farther off, and until then they are as pointed at both ends as they come out. */
  readonly pipes?: boolean;
}

const ROWS = [8, 8, 8] as const, SIDES = [7, 7, 6] as const;
/** The rows of points along a piece: most of them where it is rounded off, for that is where one sees how it is made. */
const spaced = (t: number): number => t - (0.95 * Math.sin(t * Math.PI * 2)) / (Math.PI * 2);
/** Far off a piece is a pipe that is open at both ends: rounded off with so few points it would be a leaf, and so would its shadow. There it is as thick as it is so far in from them, a share of it. */
const OPEN = [1e-9, 1e-9] as const, IN = 0.13;
/** Where a point of a piece is that is so long, cm, for `Loft.at`: as it is close by, or as such a `pipe`. */
export function pieceAt(rows: Parameters<typeof limbAt>[0], round: readonly [number, number], bow: number, long: number, pipe: boolean): Loft['at'] {
  const at = limbAt(rows, pipe ? OPEN : round, bow);
  return !pipe ? at : (out, v, q) => {
    at(out, IN + (1 - 2 * IN) * v, q);
    out.z += (v - 0.5) * 2 * IN * long;
  };
}

/** One leg. `pair`: 0 the first. `near`: with its hair. `small`: with what is small on it. */
export function limb(m: Make, { joint, long, hip: [hx, hy, hz], side }: LegPlan, pair: number, { tile, hip, pieces, thick, sides = SIDES, pipes = false }: LegLook, near: boolean, small: boolean): void {
  const k = thick[pair], far = Math.abs(hx), pipe = !small || (pipes && !near);
  if (small) m.loft({
    on: BODY, trunk: true, rows: near ? 3 : 2, sides: near ? sides[0] : 5, tile, paint: hip.paint,
    at: (out, v, q) => {
      const r = hip.thick * k * Math.sqrt(Math.max(0, 1 - Math.abs(2 * v - 1) ** 5));
      set(out, (hip.from + (far + hip.thick * 0.35 - hip.from) * v) * side, hy + hip.up * (1 - v) + r * Math.sin(q), hz + hip.ahead * (1 - v) + r * Math.cos(q));
    },
  });
  pieces.forEach((piece, i) => {
    const l: Loft = {
      on: joint + i, own: true, rows: near ? ROWS[i] : small ? 3 : 2, sides: near ? sides[i] : small ? 5 : 4, spaced, tile, paint: piece.paint, pipe,
      at: pieceAt(piece.thick.map(([along, wide, high]) => [along * long[i], wide * k, high * k] as const), piece.round, piece.bow ?? 0, long[i], pipe),
    };
    m.loft(l);
    if (near) piece.tufts.forEach((tuft, n) => m.hairs(l, { ...tuft, seed: 400 + joint * 16 + i * 4 + n }));
  });
}
