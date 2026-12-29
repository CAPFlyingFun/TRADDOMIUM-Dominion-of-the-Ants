/**
 * GOING PAST EACH OTHER, in the open and in a tunnel, on its floor, its walls and its ceiling. Whoever walks looks a moment ahead: where will the two of them be when they are nearest to each other, if both go on as they do? If that
 * is too near she bends her way, to the side she would pass on anyhow, and to her right where that is neither: so two who come toward each other both make room, and in a tunnel one of them goes up its wall for it. Where there is no
 * room left she slows down.
 *
 * And nobody stands in anybody. An ant is a rod with round ends to this (`apart`), and whoever has got into another is moved out of her again along what she is on, a little in each tick.
 *
 * Everything in body lengths, so a big one and a small one go round each other alike. Pure.
 */
import type { WorldPoint } from '../../engine/world/coords';
import { cross, dot, length as lengthOf, set, tangent, v3, type Vec3 } from '../vec';

/** Somebody, or something, that may be in her way. */
export interface Body {
  readonly at: WorldPoint;
  readonly height: number;
  /** Which way she lies, and how fast she goes that way, cm/s. Left out: it is round, and stays where it is. */
  readonly forward?: Vec3;
  readonly speed?: number;
}

export interface Neighbour {
  readonly body: Body;
  /** How long she is, cm. */
  readonly length: number;
  /** So many times as much room as usual is left beside her. Left out: just as much. */
  readonly wide?: number;
}

/** s: so far ahead she looks. */
const SEES = 0.8;
/** Body lengths from middle to middle: so much room there is to be as they pass, and nearer than this she keeps off. */
const CLEAR = 0.75, NEAR = 0.8;
/** How much she bends her way for that, against going on. */
const BENDS = 1.5, KEEPS_OFF = 0.7;
/** Passing nearer to the other's middle than this, body lengths, is neither side: to her right. */
const NEITHER = 0.18;
/** The least of her speed that is left to her where there is no room, and s: only for whom she would run into in less than this. */
const LEAST = 0.35, SOON = 0.3;
/** Body lengths: whoever goes the same way so far before her, and no farther to the side than this, she stays behind. And so much more than off from whoever is behind or before her she keeps off from whoever is at her side. */
const BEHIND = 1.15, SAME_LANE = 0.45, BESIDE = 1.8;
/** An ant as a rod: so far from her middle to either end of it, and so thick, half, body lengths. */
const HALF = 0.4, THICK = 0.18;

const a = v3(), miss = v3(), side = v3(), gap = v3();

const from = (out: Vec3, me: Body, o: Body): Vec3 => set(out, me.at.wx - o.at.wx, me.height - o.height, me.at.wz - o.at.wz);

/** `along`: where she wants to go, one long; it comes back bent. `up`: the way up from what she is on. `fast`: how fast she means to go, cm/s. Returns the share of that which is left to her. */
export function bendsRound(along: Vec3, me: Body, up: Vec3, fast: number, length: number, others: readonly Neighbour[]): number {
  let share = 1;
  for (const { body: o, length: theirs, wide = 1 } of others) {
    const mean = 0.5 * (length + theirs) * wide, far = lengthOf(from(a, me, o));
    if (far < 1e-6 || far > 6 * mean) continue;
    const ahead = -dot(a, along), v = o.speed ?? 0, f = o.forward;
    // Who is behind her sees to it herself.
    if (ahead > 0) {
      const vx = along.x * fast - (f?.x ?? 0) * v, vy = along.y * fast - (f?.y ?? 0) * v, vz = along.z * fast - (f?.z ?? 0) * v, closing = vx * vx + vy * vy + vz * vz;
      const t = closing > 1e-4 ? Math.min(SEES, Math.max(0, -(a.x * vx + a.y * vy + a.z * vz) / closing)) : 0;
      tangent(miss, set(miss, a.x + vx * t, a.y + vy * t, a.z + vz * t), up);
      const on = dot(miss, along), clear = CLEAR * mean;
      set(side, miss.x - along.x * on, miss.y - along.y * on, miss.z - along.z * on);
      const by = Math.hypot(side.x, side.y, side.z), close = Math.hypot(by, on);
      if (t < SEES && close < clear) {
        if (by < NEITHER * mean) cross(side, along, up);
        else set(side, side.x / by, side.y / by, side.z / by);
        const k = (1 - close / clear) * (1 - (0.6 * t) / SEES) * BENDS;
        set(along, along.x + side.x * k, along.y + side.y * k, along.z + side.z * k);
        if (t < SOON && ahead > 0.4 * mean) share = Math.min(share, LEAST + (1 - LEAST) * (close / clear));
      }
      if (f !== undefined && v > 0 && fast > v * 0.5 && ahead > 0.3 * mean && ahead < BEHIND * mean && dot(f, along) > 0.5 && Math.sqrt(Math.max(0, far * far - ahead * ahead)) < SAME_LANE * mean) {
        share = Math.min(share, Math.max(LEAST, (v / fast) * Math.min(1, ahead / (BEHIND * 0.85 * mean))));
      }
    }
    const near = 1 - far / (NEAR * mean);
    if (near > 0) {
      // Off from her, and more to the side than back.
      const k = (near * KEEPS_OFF) / far, back = -ahead * k * (1 - BESIDE);
      set(along, along.x + a.x * k * BESIDE + along.x * back, along.y + a.y * k * BESIDE + along.y * back, along.z + a.z * k * BESIDE + along.z * back);
    }
    const l = Math.hypot(along.x, along.y, along.z);
    if (l > 1e-3) set(along, along.x / l, along.y / l, along.z / l);
  }
  return share;
}

const clamp = (v: number, most: number): number => (v > most ? most : v < -most ? -most : v);

/** How far two bodies are apart, cm, as rods. Less than nothing: they are in each other. The way out of the other one goes into `out`. `mine`, `theirs`: how long they are. */
export function apart(me: Body, mine: number, o: Body, theirs: number, out: Vec3): number {
  const u = me.forward, v = o.forward, la = u === undefined ? 0 : mine * HALF, lb = v === undefined ? 0 : theirs * HALF;
  from(a, me, o);
  const uv = u === undefined || v === undefined ? 0 : dot(u, v), pu = u === undefined ? 0 : dot(a, u), pv = v === undefined ? 0 : dot(a, v), den = 1 - uv * uv;
  let s = den > 1e-6 ? clamp((uv * pv - pu) / den, la) : 0, t = clamp(pv + s * uv, lb);
  s = clamp(t * uv - pu, la);
  t = clamp(pv + s * uv, lb);
  set(out, a.x + (u?.x ?? 0) * s - (v?.x ?? 0) * t, a.y + (u?.y ?? 0) * s - (v?.y ?? 0) * t, a.z + (u?.z ?? 0) * s - (v?.z ?? 0) * t);
  const d = Math.hypot(out.x, out.y, out.z);
  if (d > 1e-6) set(out, out.x / d, out.y / d, out.z / d);
  // Something round is as thick as it is long.
  return d - THICK * mine - (v === undefined ? theirs / 2 : THICK * theirs);
}

/** How she has to be moved, cm, so that she stands in nobody, along what she is on: `out`. False: she needn't be. */
export function partsFrom(me: Body, up: Vec3, length: number, others: readonly Neighbour[], out: Vec3): boolean {
  let is = false;
  set(out, 0, 0, 0);
  for (const { body: o, length: theirs } of others) {
    const d = apart(me, length, o, theirs, gap);
    if (d >= 0) continue;
    tangent(side, gap, up);
    // Right on top of the other, or exactly in her: to her own right.
    if (dot(side, side) < 0.04) cross(side, me.forward ?? { x: 1, y: 0, z: 0 }, up);
    const l = Math.hypot(side.x, side.y, side.z);
    if (l < 1e-6) continue;
    set(out, out.x - (side.x / l) * d, out.y - (side.y / l) * d, out.z - (side.z / l) * d);
    is = true;
  }
  return is;
}
