/**
 * AN ANT'S POSE AS 20 BYTES. This is what is sent 15 times a second, so it is
 * the one thing worth packing; everything else on the wire is plain JSON.
 *
 *   x, z, height   whole steps of 1/512 cm (a fiftieth of a millimetre)
 *   turn           up and forward together as one rotation in 32 bits
 *   speed          whole steps of 1/64 cm/s
 *   mode           a byte: the mode, and above it whether she lies down or sleeps
 *   growth         a byte
 *
 * Packing the directions as a rotation means they can't arrive bent: whatever
 * the 32 bits say, they unpack to two unit vectors at right angles.
 *
 * Pure.
 */
import { world } from '../../engine/world/coords';
import type { AntPose, MoveMode } from '../ants/body';
import { REPOSES } from '../ants/repose';
import { cross, normalize, set, tangent, v3, type Vec3 } from '../vec';

/** Steps in a centimetre. The whole island still fits in 32 bits. */
export const STEPS_PER_CM = 512;
export const SPEED_STEPS = 64;
export const POSE_BYTES = 20;

export const MODES: readonly MoveMode[] = Object.freeze(['surface', 'air', 'water']);
export const SURFACE = 0;
export const AIR = 1;
export const WATER = 2;
/** In a view only: she has gone too far away to be shown. */
export const OUT_OF_SIGHT = 3;

/** A pose in wire steps. `mode` is an index into `MODES`, and `repose` into `REPOSES`. */
export interface WirePose {
  x: number;
  z: number;
  height: number;
  turn: number;
  speed: number;
  mode: number;
  repose: number;
  growth: number;
}

export const newWirePose = (): WirePose => ({ x: 0, z: 0, height: 0, turn: packTurn(UP, AHEAD), speed: 0, mode: 0, repose: 0, growth: 255 });

export function copyWirePose(out: WirePose, a: WirePose): WirePose {
  out.x = a.x;
  out.z = a.z;
  out.height = a.height;
  out.turn = a.turn;
  out.speed = a.speed;
  out.mode = a.mode;
  out.repose = a.repose;
  out.growth = a.growth;
  return out;
}

export const sameWirePose = (a: WirePose, b: WirePose): boolean =>
  a.x === b.x && a.z === b.z && a.height === b.height && a.turn === b.turn && a.speed === b.speed && a.mode === b.mode && a.repose === b.repose && a.growth === b.growth;

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

const UP: Vec3 = v3(0, 1, 0);
const AHEAD: Vec3 = v3(0, 0, 1);
const u = v3();
const f = v3();
const s = v3();
const parts = [0, 0, 0, 0];

/** Each of the three small parts gets 10 bits, laid out so that zero is exact. */
const HALF_RANGE = 511;
const PART = HALF_RANGE * Math.SQRT2;

/** `up` and `forward` as one rotation: the three smallest parts of a quaternion, and which one was left out. */
export function packTurn(up: Vec3, forward: Vec3): number {
  normalize(set(u, up.x, up.y, up.z), UP);
  // A forward that points along `up` says nothing; any level direction will do.
  normalize(tangent(f, forward, u), Math.abs(u.y) < 0.9 ? normalize(tangent(s, UP, u)) : normalize(tangent(s, AHEAD, u)));
  cross(s, u, f);
  // The rotation whose columns are side, up and forward.
  const trace = s.x + u.y + f.z;
  if (trace > 0) {
    const r = Math.sqrt(trace + 1) * 2;
    fill((u.z - f.y) / r, (f.x - s.z) / r, (s.y - u.x) / r, r / 4);
  } else if (s.x > u.y && s.x > f.z) {
    const r = Math.sqrt(1 + s.x - u.y - f.z) * 2;
    fill(r / 4, (u.x + s.y) / r, (f.x + s.z) / r, (u.z - f.y) / r);
  } else if (u.y > f.z) {
    const r = Math.sqrt(1 + u.y - s.x - f.z) * 2;
    fill((u.x + s.y) / r, r / 4, (f.y + u.z) / r, (f.x - s.z) / r);
  } else {
    const r = Math.sqrt(1 + f.z - s.x - u.y) * 2;
    fill((f.x + s.z) / r, (f.y + u.z) / r, r / 4, (s.y - u.x) / r);
  }
  let big = 0;
  for (let i = 1; i < 4; i += 1) if (Math.abs(parts[i]) > Math.abs(parts[big])) big = i;
  const sign = parts[big] < 0 ? -1 : 1;
  let bits = big;
  for (let i = 0; i < 4; i += 1) {
    if (i === big) continue;
    const n = Math.round(parts[i] * sign * PART) + HALF_RANGE;
    bits = bits * 1024 + Math.min(2 * HALF_RANGE, Math.max(0, n));
  }
  return bits;
}

function fill(x: number, y: number, z: number, w: number): void {
  parts[0] = x;
  parts[1] = y;
  parts[2] = z;
  parts[3] = w;
}

/** Any 32 bits at all come out as a proper rotation. */
export function unpackTurn(bits: number, out: Quat): Quat {
  const big = Math.floor(bits / 0x40000000) & 3;
  let at = 0;
  let sum = 0;
  for (let i = 0; i < 4; i += 1) {
    if (i === big) continue;
    const n = (bits >>> (20 - at * 10)) & 1023;
    parts[i] = (n - HALF_RANGE) / PART;
    sum += parts[i] * parts[i];
    at += 1;
  }
  parts[big] = Math.sqrt(Math.max(0, 1 - sum));
  const l = Math.sqrt(sum + parts[big] * parts[big]);
  out.x = parts[0] / l;
  out.y = parts[1] / l;
  out.z = parts[2] / l;
  out.w = parts[3] / l;
  return out;
}

/** The two directions a rotation stands for. `q` must be unit length. */
export function directionsOf(q: Quat, up: Vec3, forward: Vec3): void {
  set(up, 2 * (q.x * q.y - q.z * q.w), 1 - 2 * (q.x * q.x + q.z * q.z), 2 * (q.y * q.z + q.x * q.w));
  set(forward, 2 * (q.x * q.z + q.y * q.w), 2 * (q.y * q.z - q.x * q.w), 1 - 2 * (q.x * q.x + q.y * q.y));
}

const byte = (v: number): number => Math.min(255, Math.max(0, Math.round(v)));

/** False when the pose holds a number that isn't one. Such a pose is never sent. */
export function toWire(pose: AntPose, growth: number, out: WirePose): boolean {
  const { at, up, forward } = pose;
  const sum = at.wx + at.wz + pose.height + pose.speed + growth + up.x + up.y + up.z + forward.x + forward.y + forward.z;
  if (!Number.isFinite(sum)) return false;
  out.x = Math.round(at.wx * STEPS_PER_CM);
  out.z = Math.round(at.wz * STEPS_PER_CM);
  out.height = Math.round(pose.height * STEPS_PER_CM);
  out.turn = packTurn(up, forward);
  out.speed = Math.min(65535, Math.max(0, Math.round(pose.speed * SPEED_STEPS)));
  out.mode = Math.max(0, MODES.indexOf(pose.mode));
  out.repose = Math.max(0, REPOSES.indexOf(pose.repose ?? 'up'));
  out.growth = byte(growth * 255);
  return true;
}

const q: Quat = { x: 0, y: 0, z: 0, w: 1 };

export function fromWire(p: WirePose): AntPose {
  const up = v3();
  const forward = v3();
  directionsOf(unpackTurn(p.turn, q), up, forward);
  return {
    at: world(p.x / STEPS_PER_CM, p.z / STEPS_PER_CM), height: p.height / STEPS_PER_CM, up, forward,
    mode: MODES[p.mode] ?? 'surface', speed: p.speed / SPEED_STEPS,
    ...(p.repose === 0 ? {} : { repose: REPOSES[p.repose] ?? 'up' }),
  };
}

export function writePose(view: DataView, at: number, p: WirePose): void {
  view.setInt32(at, p.x, true);
  view.setInt32(at + 4, p.z, true);
  view.setInt32(at + 8, p.height, true);
  view.setUint32(at + 12, p.turn, true);
  view.setUint16(at + 16, p.speed, true);
  view.setUint8(at + 18, p.mode | (p.repose << 4));
  view.setUint8(at + 19, p.growth);
}

export function readPose(view: DataView, at: number, out: WirePose): WirePose {
  out.x = view.getInt32(at, true);
  out.z = view.getInt32(at + 4, true);
  out.height = view.getInt32(at + 8, true);
  out.turn = view.getUint32(at + 12, true);
  out.speed = view.getUint16(at + 16, true);
  const mode = view.getUint8(at + 18);
  out.mode = mode & 15;
  out.repose = mode >> 4;
  out.growth = view.getUint8(at + 19);
  return out;
}
