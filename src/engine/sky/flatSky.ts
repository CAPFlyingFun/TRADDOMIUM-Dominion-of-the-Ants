/**
 * THE SKY LAID OUT FLAT, for water to look up into. The half of the sky over the
 * horizon is one round picture: straight up is its middle, the horizon a circle
 * near its edge, and a way to look is a place in it. Whoever draws the sky
 * paints that picture (`SkyMirror.ts`), and the water finds in it what it mirrors
 * (`sea/waterLook.ts`), with one look for each dot.
 *
 * It is the mirror ball's own way of laying it out (a paraboloid), picked
 * because it is two lines either way, has no seam anywhere in the half that is
 * used, and gives the most room to the sky low over the horizon, which is what
 * water seen from the side mirrors. Pure.
 */

/** The horizon lies at this share of the way from the middle to the picture's edge. What is beyond is a little under it, so that nothing is read from an edge. */
export const FLAT_SKY_FILL = 0.94;

/** Sides of the picture, dots. A dot is a degree or less, which is finer than clouds are. */
export const FLAT_SKY_SIZE = 256;

/** Where in the picture a way to look is, 0..1 both ways. The way is a unit vector, y up, and not below the horizon by much. */
export function toFlatSky(x: number, y: number, z: number): [number, number] {
  const k = (0.5 * FLAT_SKY_FILL) / (1 + y);
  return [x * k + 0.5, z * k + 0.5];
}

/** The way to look that a place in the picture stands for, a unit vector. */
export function fromFlatSky(u: number, v: number): [number, number, number] {
  const px = (u - 0.5) / (0.5 * FLAT_SKY_FILL), pz = (v - 0.5) / (0.5 * FLAT_SKY_FILL), q = px * px + pz * pz;
  return [(2 * px) / (1 + q), (1 - q) / (1 + q), (2 * pz) / (1 + q)];
}

/** The same two in a shader's words. */
export const TO_FLAT_SKY_GLSL = `vec2 toFlatSky(vec3 d) { return d.xz * (${(0.5 * FLAT_SKY_FILL).toFixed(3)} / (1.0 + d.y)) + 0.5; }`;
export const FROM_FLAT_SKY_GLSL = `vec3 fromFlatSky(vec2 uv) { vec2 p = (uv - 0.5) / ${(0.5 * FLAT_SKY_FILL).toFixed(3)}; float q = dot(p, p); return vec3(2.0 * p.x, 1.0 - q, 2.0 * p.y) / (1.0 + q); }`;

/** A picture that is painted anew every so many frames: whether this is one of them. Clouds drift slowly and the sun slower, so the sky need not be painted for every frame. */
export function isDue(frame: number, every: number): boolean {
  return every <= 1 || frame % Math.round(every) === 0;
}
