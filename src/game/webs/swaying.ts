/**
 * HOW A WEB MOVES IN THE PICTURE: the wind goes over it in slow waves, and every jolt runs through it as a quick one, from where it was outward. Once for the chip that draws it (`KNOTS`) and once for whoever is on it and goes along (`swayed`),
 * and both come to the same.
 *
 * Pure.
 */
import { set, type Vec3 } from '../vec';

/** Its knots lie in a small picture, a dot for each: so many side by side. */
export const WIDE = 64;
/** So many shakes at once run through it. */
export const JOLTS = 3;
/** A jolt runs through it so fast, cm/s, it swings so fast, rad/s, dies away so soon, 1/s, and over so much of the way, 1/cm. And one as hard as can be throws the knot that gives most so far, cm. After so long, s, there is nothing left of it. */
export const WAVE = { fast: 150, swings: 46, fades: 5.5, over: 0.045, far: 0.34, lasts: 1.4 } as const;
/** Somebody who hangs there is thrown about by a jolt this much of what a bare thread is. */
const HEAVY = 0.4;

/** For a vertex shader. `knotOf`: where a knot is, and how far it gives. `blown`: where that is just now. */
export const KNOTS = /* glsl */ `
uniform highp sampler2D uKnots;
uniform float uTime;
uniform vec3 uWind, uAcross;
/** Where it was shaken, and how hard. When, and how many of them there are. */
uniform vec4 uJolts[ ${JOLTS} ];
uniform float uJoltAt[ ${JOLTS} ];
uniform int uShakes;

/** Less than 0 for how far it gives: that one isn't there just now. */
vec4 knotOf( float n ) {
  int i = int( n + 0.5 );
  return texelFetch( uKnots, ivec2( i % ${WIDE}, i / ${WIDE} ), 0 );
}
vec3 blown( vec4 knot ) {
  float a = dot( knot.xyz, vec3( 0.031, 0.043, 0.027 ) );
  vec3 at = knot.xyz + uWind * knot.w * ( 0.62 + 0.26 * sin( uTime * 1.3 - a ) + 0.12 * sin( uTime * 3.1 - 2.3 * a + 1.7 ) );
  for ( int i = 0; i < ${JOLTS}; i ++ ) {
    if ( i >= uShakes ) break;
    float far = distance( knot.xyz, uJolts[ i ].xyz ), since = uTime - uJoltAt[ i ] - far / ${WAVE.fast.toFixed(1)};
    if ( since > 0.0 ) at += uAcross * ( ${WAVE.far.toFixed(2)} * knot.w * uJolts[ i ].w * exp( -${WAVE.fades.toFixed(1)} * since - ${WAVE.over.toFixed(3)} * far ) * sin( ${WAVE.swings.toFixed(1)} * since ) );
  }
  return at;
}`;

/** The same numbers as the chip gets. */
export interface Swaying {
  readonly time: number;
  readonly wind: Vec3;
  readonly across: Vec3;
  readonly jolts: readonly { readonly x: number; readonly y: number; readonly z: number; readonly w: number }[];
  readonly began: readonly number[];
  readonly many: number;
}

/** How far that has a knot off where it is, cm, or, `isHeavy`, somebody who hangs by it. */
export function swayed(x: number, y: number, z: number, give: number, { time, wind, across, jolts, began, many }: Swaying, isHeavy: boolean, out: Vec3): Vec3 {
  const a = x * 0.031 + y * 0.043 + z * 0.027, blows = give * (0.62 + 0.26 * Math.sin(time * 1.3 - a) + 0.12 * Math.sin(time * 3.1 - 2.3 * a + 1.7));
  let swings = 0;
  for (let i = 0; i < many; i += 1) {
    const at = jolts[i], far = Math.hypot(x - at.x, y - at.y, z - at.z), since = time - began[i] - far / WAVE.fast;
    if (since > 0) swings += WAVE.far * give * at.w * Math.exp(-WAVE.fades * since - WAVE.over * far) * Math.sin(WAVE.swings * since);
  }
  if (isHeavy) swings *= HEAVY;
  return set(out, wind.x * blows + across.x * swings, wind.y * blows + across.y * swings, wind.z * blows + across.z * swings);
}
