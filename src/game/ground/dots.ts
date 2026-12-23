/**
 * FADING BY LEAVING DOTS OUT. Nothing has to be sorted, drawn twice or mixed with
 * what is behind it, and since every dot has its own fixed place in the order
 * nothing crawls. For shaders: `if (dotPlace() > share still drawn) discard;`
 */
export const DOTS_GLSL = /* glsl */ `
/** This dot's place in the order dots go in, 0..1. Sixty-four steps in a square of eight by eight: with sixteen there were rings in a soft edge. */
float dotPlace() {
  ivec2 at = ivec2(gl_FragCoord.xy) & 7;
  int x = at.x ^ at.y, y = at.y;
  return (float(((x & 1) << 5) | ((y & 1) << 4) | ((x & 2) << 2) | ((y & 2) << 1) | ((x & 4) >> 1) | ((y & 4) >> 2)) + 0.5) / 64.0;
}`;
