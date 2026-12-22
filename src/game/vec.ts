/** Three numbers, and the little maths the game does with them. Pure. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const length = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);

export function set(out: Vec3, x: number, y: number, z: number): Vec3 {
  out.x = x;
  out.y = y;
  out.z = z;
  return out;
}

export const copy = (out: Vec3, a: Vec3): Vec3 => set(out, a.x, a.y, a.z);

export function cross(out: Vec3, a: Vec3, b: Vec3): Vec3 {
  return set(out, a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
}

/** Unit length, or `fallback` when there is no direction to speak of. */
export function normalize(out: Vec3, fallback: Vec3 = { x: 0, y: 1, z: 0 }): Vec3 {
  const l = Math.hypot(out.x, out.y, out.z);
  return l > 1e-9 && Number.isFinite(l) ? set(out, out.x / l, out.y / l, out.z / l) : copy(out, fallback);
}

/** `v` with the part along the unit normal `n` removed. Not normalised. */
export function tangent(out: Vec3, v: Vec3, n: Vec3): Vec3 {
  const d = dot(v, n);
  return set(out, v.x - n.x * d, v.y - n.y * d, v.z - n.z * d);
}
