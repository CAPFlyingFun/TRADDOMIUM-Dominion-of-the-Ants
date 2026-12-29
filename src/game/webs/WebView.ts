/**
 * A WEB, DRAWN: one mesh and one draw for all of it, however many threads it has, and two more where it is cloth as well (`ClothView.ts`). It goes by the graph (`contract.ts`) and by nothing else.
 *
 * A THREAD IS FAR THINNER THAN A DOT of the screen, a hundredth of an ant's leg. So it is never drawn thinner than a dot and a bit, with soft edges, but fainter instead, and that is why nothing flickers and nothing is jagged
 * on a sharp screen or a coarse one.
 *
 * WHAT ONE SEES OF SILK IS LIGHT. A round thread throws the sun back only as a cone about itself, so of a whole web it is always just a band or a patch that shines, another one as she walks on: of a wheel's spiral what lies
 * on the line from the hub to the sun. At the edges of that it goes through the colours. Everywhere else there is hardly more of it than a breath. The threads that carry the web are the exception: one can follow them from
 * end to end, and the light runs on evenly along them, over every knot, or they would look cut where the next piece lies a little differently.
 *
 * DEW (`dew`, 0..1) sits on it as beads in a row, the most on what is sticky. Each is a small lens: the sky stands in it upside down. Too far off to be told apart they make the thread thicker and brighter.
 *
 * It hangs through a little, gives in the wind as the graph says it does, and what is torn swings down from where it still holds and hangs there. Far off threads that lie side by side become fewer and stronger, and at last all of it goes.
 *
 * WHERE ITS KNOTS ARE lies in a small picture (`uKnots`), a dot for each, and the threads only say between which two they run. So a web that moves costs some kilobytes in a frame, however many threads it has. What shakes it (`jolt`) runs
 * through it as a wave, and that is worked out where it is drawn (`swaying.ts`).
 */
import * as THREE from 'three';
import { stableHash } from '../../engine/world/random';
import { toLocal } from '../../engine/world/origin';
import { world } from '../../engine/world/coords';
import { dot, set, v3, type Vec3 } from '../vec';
import { ClothView } from './ClothView';
import { GLUE, SILK, SORTS, threadsIn, type Web } from './contract';
import { JOLTS, KNOTS, swayed, WAVE, WIDE } from './swaying';

/** Numbers to a thread: from which knot to which, what it is, where it is sticky and how near the next one is, what is its own and how much hangs on it, and how much the way it runs is another one at either end, for the light. */
const NUMBERS = { aEnds: 2, aHow: 4, aGlue: 4, aOwn: 4, aTurnFrom: 3, aTurnTo: 3 } as const, STRIDE = 20;
/** So many threads beside those of the web can be drawn along with it (`spare`): the one its spider lets herself down on, and those that what is wrapped up hangs by. */
export const SPARES = 14;
/** How much of the next piece's way counts where a thread goes on over a knot: a frame bends smoothly, a spiral has a glint of its own on every piece. */
const RUNS_ON = { frame: 1, spiral: 0.55 } as const;
/** A thread is two halves, each hanging on one of its knots, of so many straight pieces. Where a dot is wider than this, cm, nobody sees how it bends, and each half is one. */
const PIECES = 2, STRAIGHT = 0.12;
/** Threads nearer to one another than so many dots become fewer: every second one goes, then every second one of the others, and so on so many times. */
const CLOSE = 2.3, LEVELS = 6;
/** At the edge of the widest picture there is something is no more than so much nearer ahead than it is far off. */
const EDGE = 0.55;
/** Far off it thins out and is gone, in times how wide it is. */
const GOES = [8, 14] as const;
/** Dew at its most: a bead every so many cm at the middle of its place, and the radius of a big one, cm. On what is dry there are so many as a share, and so big. */
const DEW = { every: 0.082, round: 0.029, dry: 0.42, small: 0.72 } as const;

const vertexShader = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
${KNOTS}
attribute vec2 aEnds;
attribute vec4 aHow, aGlue, aOwn;
attribute vec3 aTurnFrom, aTurnTo;
/** The last number: 0: it is whole, and the second says how far it is worn through. Less than 1: torn, so far along, and since the time that the first says. From 2 on somebody holds it at this place, and from 4 on its lower end is off the ground and at her: what is more than that is where on it she does, in steps, and how far it is worn through within each. */
attribute vec4 aBent;
uniform float uDew, uDot, uLeast, uFeltHow;
/** Her feelers, and how far they reach by now. */
uniform vec4 uFelt;
/** How far along its line and across it, cm and dots; and how big a dot is there, cm. */
varying vec3 vRun;
varying vec3 vWay, vAlong, vEye;
/** How strong it is, half as wide as it is, dots, how much of it is glue or dew that can't be told apart, and how much of that can. */
varying vec4 vHow;
/** From where to where along its line it is, what is its own, and what it is. */
flat varying vec4 vIs;
flat varying vec2 vSticky;
/** How much of the web hangs on it there, 0..1, and how much of it her feelers light up. */
varying vec2 vBears;

/** Where it is, half by half: 'u' is 0 at the knot and 1 in its middle, or at its loose end. */
vec3 along( vec3 a, vec3 b, float half_, float u, float sags, float torn ) {
  float own = aOwn.y, windy = min( 1.0, length( uWind ) );
  // Pulled tight to whoever holds it.
  if ( aBent.w > 1.5 ) return mix( half_ < 0.5 || aBent.w > 3.5 ? a : b, aBent.xyz, u );
  if ( torn > 0.0 ) {
    // It runs together, swings down from where it still holds, past that and back, and hangs there, turning a little.
    bool first = half_ < 0.5;
    float since = max( 0.0, uTime - aBent.x ), falls = 1.0 - exp( -7.0 * since ), swings = exp( -1.7 * since ) * cos( 8.5 * since ) * ( 0.6 + 0.4 * own );
    float far = distance( a, b ) * ( first ? torn : 1.0 - torn ) * mix( 1.0, vSticky.y > vSticky.x ? 0.5 : 0.86, falls ) * u, turn = 6.2832 * fract( own * 7.3 + half_ * 0.37 );
    vec3 curl = vec3( cos( turn ), 0.25, sin( turn ) ), hangs = normalize( vec3( 0.0, -1.0, 0.0 ) + uWind * ( 0.22 + 0.08 * sin( uTime * 2.1 + own * 30.0 ) ) );
    hangs = normalize( hangs + normalize( first ? b - a : a - b ) * ( 4.0 * ( 1.0 - falls ) + 0.8 * swings ) + curl * 0.12 * ( 1.0 - falls ) );
    return ( first ? a : b ) + hangs * far + curl * far * u * falls * ( 0.16 + 0.05 * windy * sin( uTime * 1.7 + own * 50.0 ) );
  }
  float s = half_ < 0.5 ? 0.5 * u : 1.0 - 0.5 * u, bow = 4.0 * s * ( 1.0 - s ), long_ = distance( a, b );
  vec3 aside = vec3( sin( own * 6.2832 ), 0.3, cos( own * 6.2832 ) );
  return mix( a, b, s ) + ( vec3( 0.0, -sags, 0.0 ) + aside * ( 0.008 * windy * sin( uTime * ( 3.0 + 2.5 * own ) + own * 40.0 ) + 0.02 * aBent.y * sin( uTime * 31.0 + own * 40.0 ) ) ) * bow * long_;
}

void main() {
  vec4 from = knotOf( aEnds.x ), to = knotOf( aEnds.y );
  // Bitten or strained it has fewer and fewer strands.
  float held = 32.0 * fract( aBent.w ), worn = aBent.w == 0.0 ? aBent.y : aBent.w > 1.5 ? fract( held ) / 0.9 : 0.0;
  float torn = aBent.w < 1.0 ? aBent.w : 0.0, sort = aHow.x, thick = aHow.y * ( 1.0 - 0.75 * worn ), half_ = position.z, u = position.x, long_ = distance( from.xyz, to.xyz );
  bool isHeld = aBent.w > 1.5, isThere = from.w >= 0.0 && to.w >= 0.0;
  bool isBand = sort > 3.5 && sort < 4.5;
  vSticky = aGlue.xy;
  float glued = aGlue.y - aGlue.x;
  vec3 a = blown( from ), b = blown( to );
  // Wet it is heavier, and what is sticky gives.
  float sags = aHow.z + uDew * ( 0.01 + 0.055 * glued * step( sort, 3.5 ) );
  vec3 at = along( a, b, half_, u, sags, torn ), next = along( a, b, half_, u < 0.99 ? u + 0.02 : u - 0.02, sags, torn ), way = normalize( u < 0.99 ? next - at : at - next );

  vec3 toEye = ( modelViewMatrix * vec4( at, 1.0 ) ).xyz;
  float cm = uDot * max( -toEye.z, 0.02 );
  // Its beads, and how many dots a big one is wide: under one and a half they are only told by how much wider it is for them.
  float wet = pow( uDew, 0.4 ), dew = isBand ? 0.0 : ${DEW.round.toFixed(4)} * wet * mix( ${DEW.small.toFixed(2)}, 1.0, glued ), share = mix( ${DEW.dry.toFixed(2)}, 1.0, glued ) * step( 0.001, uDew );
  float bead = max( dew, glued * ${GLUE.round.toFixed(4)} * ( 1.0 - smoothstep( 0.03, 0.25, uDew ) ) ), apart_ = dew > ${GLUE.round.toFixed(4)} ? ${DEW.every.toFixed(4)} : ${GLUE.every.toFixed(4)};
  float seen = smoothstep( 0.75, 1.5, bead / cm ), beads = 0.6 * PI * bead * bead / apart_ * ( dew > ${GLUE.round.toFixed(4)} ? share : glued );

  // Far off, what lies side by side: the first of every two go, and the others are twice as strong.
  float middle = isHeld ? floor( held ) / 31.0 : 0.5, s = half_ < 0.5 ? middle * u : 1.0 - ( 1.0 - middle ) * u, level = clamp( log2( ${CLOSE.toFixed(1)} * cm * uLeast / max( mix( aGlue.z, aGlue.w, s ), 1e-3 ) ), 0.0, ${LEVELS.toFixed(1)} ), stays = clamp( aOwn.x - level + 1.0, 0.0, 1.0 );
  // A thread by itself is hardly less to see for being far off, or there would be nothing of it. Drops that can't be told apart count by how much of a dot they fill.
  float drops = ( 1.0 - seen ) * beads, silk = thick + drops, wet_ = smoothstep( 0.0, 0.2, uDew ), fine = ( thick + drops * ( 1.0 - wet_ ) ) / ( cm * uLeast );
  float strong = isBand ? 1.0 : min( 1.0, 1.12 * pow( fine, 0.34 ) + 0.85 * drops * wet_ / ( cm * uLeast ) );
  strong *= stays * mix( 1.0, pow( 2.0, min( level, 3.0 ) ), 0.55 );

  float line = 0.5 * thick / cm, wide = max( line, 0.5 * uLeast ) + 1.3;
  if ( seen > 0.0 ) wide = max( wide, bead / cm + 1.0 );
  // Room for a bead that sits right at the end of it, and for the round end of a band.
  vec3 out_ = u < 0.01 ? ( half_ < 0.5 ? -1.0 : 1.0 ) * ( half_ < 0.5 ? way : -way ) * ( isBand ? 0.5 * thick : bead * seen ) : vec3( 0.0 );
  vec3 seenWay = normalize( ( modelViewMatrix * vec4( half_ < 0.5 ? way : -way, 0.0 ) ).xyz ), eye = ( modelViewMatrix * vec4( at + out_, 1.0 ) ).xyz, ray = normalize( eye );
  vec3 side = cross( seenWay, ray );
  side /= max( length( side ), 1e-4 );
  vRun = vec3( aHow.w + long_ * s + dot( out_, half_ < 0.5 ? way : -way ), position.y * wide, cm );
  // The light goes by how it runs over its knots, and not by each piece for itself.
  vWay = torn > 0.0 || isHeld ? seenWay : normalize( ( modelViewMatrix * vec4( ( to.xyz - from.xyz ) / max( long_, 1e-4 ) + mix( aTurnFrom, aTurnTo, s ), 0.0 ) ).xyz );
  vAlong = seenWay;
  vEye = eye;
  vHow = vec4( strong, line, beads * ( 1.0 - seen ) / max( silk, 1e-6 ), seen );
  vIs = vec4( aHow.w, aHow.w + long_, aOwn.y, sort );
  vBears = vec2( mix( aOwn.z, aOwn.w, s ), uFeltHow * ( 1.0 - smoothstep( 0.72 * uFelt.w, uFelt.w, distance( at, uFelt.xyz ) ) ) );
  vec4 mvPosition = vec4( eye + side * position.y * wide * cm, 1.0 ), worldPosition = modelMatrix * vec4( at, 1.0 );
  gl_Position = isThere && strong > 0.002 && !( aBent.w > 3.5 && half_ > 0.5 ) ? projectionMatrix * mvPosition : vec4( 2.0, 2.0, 2.0, 1.0 );
  #include <shadowmap_vertex>
  #include <fog_vertex>
}`;

const fragmentShader = /* glsl */ `
#include <common>
#include <packing>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform float uDew, uLeast, uThere;
uniform vec3 uAir;
varying vec4 vHow;
varying vec3 vRun;
varying vec3 vWay, vAlong, vEye;
flat varying vec4 vIs;
flat varying vec2 vSticky;
varying vec2 vBears;
uniform vec3 uFeltTint;

float own( float n, float salt ) { return fract( sin( n * 127.1 + salt * 311.7 + vIs.z * 74.7 ) * 43758.5453 ); }
vec3 shown( vec3 light ) { return linearToOutputTexel( vec4( light, 1.0 ) ).rgb; }

void main() {
  vec3 ray = normalize( vEye ), way = normalize( vWay ), up = viewMatrix[ 1 ].xyz;
  float cm = vRun.z, d = abs( vRun.y ), sort = vIs.w;
  #if NUM_DIR_LIGHTS > 0
    vec3 toSun = directionalLights[ 0 ].direction, sun = directionalLights[ 0 ].color * getShadowMask();
  #else
    vec3 toSun = up, sun = vec3( 0.0 );
  #endif
  #if NUM_HEMI_LIGHTS > 0
    vec3 high = hemisphereLights[ 0 ].skyColor, low = hemisphereLights[ 0 ].groundColor;
  #else
    vec3 high = vec3( 0.4 ), low = vec3( 0.05 );
  #endif

  // ---- The thread ------------------------------------------------------------------------
  // Round as it is it throws the light back as a cone about itself: where the way to the eye leans on it as much as the way to the sun does, the other way round.
  float leansSun = dot( way, toSun ), leansEye = -dot( way, ray ), off = leansSun + leansEye;
  vec3 across = normalize( toSun - way * leansSun + 1e-4 ), acrossEye = normalize( -ray - way * leansEye + 1e-4 );
  float facing = dot( across, acrossEye ), through = pow( 0.5 - 0.5 * facing, 6.0 ), back = sqrt( max( 0.0, 0.5 + 0.5 * facing ) );
  float along = vRun.x, isIn = step( vIs.x - 1e-4, along ) * step( along, vIs.y + 1e-4 ), s = ( along - vIs.x ) / max( vIs.y - vIs.x, 1e-4 ), sticky = step( vSticky.x, s ) * step( s, vSticky.y ) * step( 1e-3, vSticky.y );
  // What is sticky has round drops of glue on it, and what is wet has dew: those glitter from all sides a little, and all of them right round the sun. A bare thread shines in a narrow band only, and one that carries the web, many
  // strands laid together, in a wide one: that one fades evenly along all of its length.
  float round_ = max( sticky, vHow.z ), wet = vHow.z * smoothstep( 0.0, 0.2, uDew ), smooth_ = mix( 0.085 + 0.11 * wet, 0.32, vBears.x ), cone = exp( -off * off / ( 2.0 * smooth_ * smooth_ ) ), glare = pow( max( 0.0, dot( ray, toSun ) ), 140.0 );
  float shines = cone * ( 0.12 + 0.45 * back + 1.55 * through ) * mix( 0.65 + 0.7 * vIs.z, 0.8, vBears.x ) + round_ * 0.3 * glare;
  // Silk splits the light: white in the middle of the cone, and through the colours to its edges, the finest and sticky ones the most.
  float edge = min( 1.0, abs( off ) / ( 1.25 * smooth_ ) );
  vec3 hue = 1.0 + ( 0.1 + 0.95 * edge ) * mix( mix( 0.55, 1.0, sticky ) * ( 1.0 - 0.6 * wet ), 0.25, vBears.x ) * cos( 6.2832 * ( off / ( 3.4 * smooth_ ) + 0.13 * vIs.z ) + vec3( 0.0, 2.1, 4.2 ) );
  bool isBand = sort > 3.5 && sort < 4.5;
  float half_ = vHow.y, profile = half_ > 0.5 * uLeast ? clamp( half_ + 0.5 - d, 0.0, 1.0 ) : exp( -2.77 * d * d / ( uLeast * uLeast ) );
  vec3 air = mix( low, high, 0.62 ) * 1.25 + 0.16 * uAir, body = air * 0.52 + sun * ( 0.07 + 0.08 * sqrt( max( 0.0, 1.0 - leansSun * leansSun ) ) );
  // What there is of it however the sun stands: of the threads that carry the web enough to follow them from end to end, of the others a breath. Wet, much more.
  float hides = vHow.x * profile * isIn, bears = mix( 0.28, 0.5, vBears.x ), least = mix( 0.14 + 0.3 * wet, 0.42, vBears.x );
  vec3 lit = shown( body ) * hides * bears + shown( air * 0.75 + sun * 0.55 ) * hides * least;
  vec3 glow = shown( sun * hue ) * min( 1.8, shines ) * hides * 1.1;
  // Under her feelers it stands out by itself, by day and by night, and most of all where there is glue on it.
  vec3 felt = uFeltTint * vBears.y * hides * ( 0.55 + 0.75 * sticky );
  if ( isBand ) {
    // Hundreds of fine threads side by side, white from every side and with the sun behind it as well. At its ends and edges they lie looser.
    float past = max( 0.0, max( vIs.x - along, along - vIs.y ) ) / cm, wide_ = max( half_, 0.6 ), at = vRun.y / wide_, r_ = length( vec2( past, vRun.y ) ) / wide_, few = smoothstep( 7.0, 2.0, half_ ), wave = sin( along * 23.0 + vIs.z * 50.0 );
    float fibres = 0.5 + 0.5 * sin( at * 17.0 + 2.6 * wave ) * sin( at * 41.0 - 3.0 * wave + vIs.z * 20.0 );
    hides = ( 1.0 - smoothstep( 0.35, 1.0 + 0.6 / wide_, r_ ) ) * mix( mix( 0.3, 1.0, fibres ), 0.72, few ) * 0.86;
    lit = shown( ( air * 1.15 + sun * ( 0.34 + 0.3 * through + 0.22 * cone ) ) * 1.05 ) * hides;
    glow = vec3( 0.0 );
  }
  vec4 all = vec4( lit + glow + felt, min( 1.0, hides * ( isBand ? 0.9 : bears + 0.6 * least + 0.5 * vBears.y ) + 0.6 * max( glow.r, max( glow.g, glow.b ) ) ) );

  // ---- What sits on it -------------------------------------------------------------------
  if ( vHow.w > 0.0 && !isBand ) {
    float dew = ${DEW.round.toFixed(4)} * pow( uDew, 0.4 ), isDew = step( ${GLUE.round.toFixed(4)}, dew ), every = mix( ${GLUE.every.toFixed(4)}, ${DEW.every.toFixed(4)}, isDew ), n = floor( along / every ), beside = sign( fract( along / every ) - 0.5 );
    // How far apart two spots of it are on the screen, in cm there: it may be drawn out, or come right at the eye.
    float drawn = cm / max( length( vec2( dFdx( along ), dFdy( along ) ) ), 1e-6 );
    float best = 1e9, big = 0.0, x = 0.0;
    // The bead of this place and the one of the next: they are not all in the middle of theirs.
    for ( int i = 0; i < 2; i ++ ) {
      float k = n + float( i ) * beside, at = ( k + 0.5 + 0.5 * ( own( k, 1.0 ) - 0.5 ) ) * every, where = ( at - vIs.x ) / max( vIs.y - vIs.x, 1e-4 ), glued = step( vSticky.x, where ) * step( where, vSticky.y ) * step( 1e-3, vSticky.y );
      float r = isDew > 0.5 ? dew * ( 0.42 + 0.58 * own( k, 2.0 ) ) * mix( ${DEW.small.toFixed(2)}, 1.0, glued ) * step( own( k, 3.0 ), mix( ${DEW.dry.toFixed(2)}, 0.94, glued ) ) : ${GLUE.round.toFixed(4)} * ( 0.8 + 0.3 * own( k, 2.0 ) ) * glued;
      r *= step( vIs.x, at ) * step( at, vIs.y );
      float dx = ( along - at ) * drawn, dy = vRun.y * cm, far = r > 0.0 ? ( dx * dx + dy * dy ) / ( r * r ) : 1e9;
      if ( far < best ) { best = far; big = r; x = dx / max( r, 1e-6 ); }
    }
    float there = big > 0.0 ? clamp( ( 1.0 - sqrt( best ) ) * big / cm + 0.5, 0.0, 1.0 ) * vHow.w : 0.0;
    if ( there > 0.0 ) {
      vec3 lies = normalize( vAlong ), e1 = normalize( lies - ray * dot( lies, ray ) ), e2 = normalize( cross( lies, ray ) );
      float y = vRun.y * cm / max( big, 1e-6 ), r2 = min( 1.0, x * x + y * y ), z = sqrt( 1.0 - r2 );
      vec3 n_ = e1 * x + e2 * y - ray * z;
      // Through it one looks the other way: what is over it stands at its bottom.
      vec3 in_ = normalize( ray - ( e1 * x + e2 * y ) * ( 1.5 + 1.6 * r2 ) ), out_ = reflect( ray, n_ );
      float seesUp = dot( in_, up ), glassy = 0.03 + 0.97 * pow( 1.0 - z, 5.0 );
      vec3 sky_ = mix( uAir * 1.05, high * 1.7, smoothstep( 0.05, 0.75, seesUp ) ), soil = mix( uAir * 0.5, low * 2.2 + sun * 0.06, smoothstep( -0.02, -0.4, seesUp ) ), inside = mix( soil, sky_, smoothstep( -0.12, 0.12, seesUp ) );
      inside *= 1.0 - 0.55 * smoothstep( 0.62, 1.0, r2 );
      inside += glassy * 0.6 * mix( low, high * 1.6, smoothstep( -0.2, 0.5, dot( out_, up ) ) );
      vec3 half1 = normalize( toSun - ray );
      float glint = pow( max( 0.0, dot( n_, half1 ) ), 260.0 ) * 2.2 + pow( max( 0.0, dot( in_, toSun ) ), 26.0 ) * 1.1;
      vec4 drop = vec4( shown( min( inside + sun * glint, 1.6 ) ) * 0.93, 0.93 );
      drop.rgb = min( drop.rgb, 1.0 );
      all = mix( all, drop, there );
    }
  }
  gl_FragColor = all * uThere;
  if ( gl_FragColor.a < 0.003 ) discard;
  #ifdef USE_FOG
    // The colours have their share in them already, so what the air takes of them it gives back in the same measure.
    #ifdef FOG_EXP2
      float misty = 1.0 - exp( -fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float misty = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, shown( fogColor ) * gl_FragColor.a, misty );
  #endif
}`;

/** Of the threads of a tangle and of a loose web those carry it that go to something, and the farther from there the less: so many cm on none does. It fades evenly over the knots, and nobody sees one end in the open air. */
const FRAME = SORTS.indexOf('frame'), LEADS: ReadonlySet<number> = new Set([SORTS.indexOf('tangle'), SORTS.indexOf('sheet')]), LEAD = 9;
function bearing({ from, to, sort, held, stays, knots }: Web): Float32Array {
  const far = Float32Array.from(held, (h, k) => (h >= 0 && stays[k] === 0 ? 0 : Infinity));
  for (let more = true, round = 0; more && round < 40; round += 1) {
    more = false;
    for (let i = 0; i < from.length; i += 1) {
      const a = from[i], b = to[i];
      if (!LEADS.has(sort[i]) || stays[a] > 0 || stays[b] > 0) continue;
      const long = Math.hypot(knots[a * 3] - knots[b * 3], knots[a * 3 + 1] - knots[b * 3 + 1], knots[a * 3 + 2] - knots[b * 3 + 2]);
      if (far[a] + long < far[b] - 1e-4) {
        far[b] = far[a] + long;
        more = true;
      } else if (far[b] + long < far[a] - 1e-4) {
        far[a] = far[b] + long;
        more = true;
      }
    }
  }
  return far.map((d) => 0.6 * Math.max(0, 1 - d / LEAD));
}

/** How much the way each thread runs at its two ends is another one than its own, for the light, six numbers to each: at a knot on the way it goes over into the piece of its sort that goes on straightest. */
function turnsOf({ from, to, sort, held, knots }: Web): Float32Array {
  const near: number[][] = Array.from({ length: held.length }, () => []), out = new Float32Array(from.length * 6), ways = Array.from(from, (_, i): readonly [number, number, number] => {
    const [x, y, z] = [0, 1, 2].map((c) => knots[to[i] * 3 + c] - knots[from[i] * 3 + c]), l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  });
  from.forEach((a, i) => {
    near[a].push(i);
    near[to[i]].push(i);
  });
  for (let i = 0; i < from.length; i += 1) {
    const own = ways[i], much = RUNS_ON[SORTS[sort[i]] as keyof typeof RUNS_ON] ?? 0;
    if (much > 0) [from[i], to[i]].forEach((knot, end) => {
      let best: readonly number[] = own, most = 0.35;
      for (const k of near[knot]) {
        if (k === i || sort[k] !== sort[i]) continue;
        // As it would be drawn on from here: the other one may have been drawn toward this knot or away from it.
        const sign = (to[k] === knot) === (end === 0) ? 1 : -1, d = sign * (own[0] * ways[k][0] + own[1] * ways[k][1] + own[2] * ways[k][2]);
        if (d <= most) continue;
        most = d;
        best = ways[k].map((c) => c * sign);
      }
      for (let c = 0; c < 3; c += 1) out[i * 6 + end * 3 + c] = (best[c] - own[c]) * 0.5 * much;
    });
  }
  return out;
}

/** What every web is drawn with. Each has its own numbers, and all of them one shader. */
function skinOf(knots: THREE.DataTexture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'web', vertexShader, fragmentShader, transparent: true, depthWrite: false, lights: true, fog: true, side: THREE.DoubleSide,
    uniforms: {
      ...THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]),
      uKnots: { value: knots }, uTime: { value: 0 }, uDew: { value: 0 }, uDot: { value: 0.0013 }, uLeast: { value: 1.2 }, uThere: { value: 1 }, uWind: { value: new THREE.Vector3() }, uAir: { value: new THREE.Color(0.5, 0.55, 0.6) },
      uAcross: { value: new THREE.Vector3(0, 1, 0) }, uShakes: { value: 0 }, uJolts: { value: Array.from({ length: JOLTS }, () => new THREE.Vector4()) }, uJoltAt: { value: Array.from({ length: JOLTS }, () => 0) },
      uFelt: { value: new THREE.Vector4() }, uFeltHow: { value: 0 }, uFeltTint: { value: new THREE.Color(0.7, 0.9, 1) },
    },
    // The colours come with their share already in them.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}

/** What her feelers light up of it: where they are, x = wx, y = height, z = wz, how far they reach by now, cm, how much, 0..1, and in what colour. */
export interface Felt {
  readonly at: Vec3;
  readonly reach: number;
  readonly much: number;
  readonly tint: THREE.Color;
}

export interface WebFrame {
  /** Where the picture is taken from: x = wx, y = height, z = wz. */
  readonly eye: Vec3;
  /** How many cm a dot of the screen is wide for every cm that something is away, and how many dots there are to a point. */
  readonly dot: number;
  readonly sharp: number;
  /** The way the picture is taken, unit. Left out: nobody says, and then a web may be anywhere in it. */
  readonly ahead?: Vec3;
  /** The wind there, cm/s, and the colour of the air at the horizon. */
  readonly wind: Vec3;
  readonly air: THREE.Color;
  readonly felt?: Felt | null;
  readonly dt: number;
}

const gone = v3();

export class WebView {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** How much dew there is on it, 0..1. And how much of all of it is there: one that is hung while somebody looks on comes by and by. */
  dew = 0;
  shown = 1;
  /** Where in the mesh each thread is, by its number: those that go first when it is far off come last. And in that order how big a dot times `CLOSE` is, cm, from which on it is nowhere to be seen. */
  private readonly place: Uint16Array;
  private readonly goes: Float32Array;
  /** So many corners has a thread in full. */
  private readonly fine: number;
  private readonly bent: THREE.InstancedBufferAttribute;
  /** Where each knot is and how far it gives, four numbers to each, and after them the ends of the spare threads. */
  private readonly knots: THREE.DataTexture;
  private readonly shakes: { at: number }[] = [];
  private readonly cloth: ClothView | null;
  private time = 0;

  constructor(readonly web: Web) {
    const many = threadsIn(web), goes = Array.from(web.rank, (rank, i) => (rank >= LEVELS ? Infinity : Math.max(web.apart[i * 2], web.apart[i * 2 + 1]) * 2 ** (rank + 1))), order = goes.map((_, i) => i).sort((a, b) => (goes[a] === goes[b] ? a - b : goes[b] - goes[a])), geometry = new THREE.InstancedBufferGeometry(), knots = web.held.length;
    // The spare ones first: they are never left out.
    this.place = new Uint16Array(many + SPARES);
    order.forEach((i, at) => { this.place[i] = at + SPARES; });
    for (let i = 0; i < SPARES; i += 1) this.place[many + i] = i;
    this.goes = Float32Array.from(order, (i) => goes[i]);
    const corners: number[] = [], index: number[] = [], simple: number[] = [], joins = (into: number[], a: number, b: number): void => void into.push(a, a + 1, b, b, a + 1, b + 1);
    for (const half of [0, 1]) for (let i = 0; i <= PIECES; i += 1) {
      const o = corners.length / 3;
      corners.push(i / PIECES, -1, half, i / PIECES, 1, half);
      if (i > 0) joins(index, o - 2, o);
      if (i === PIECES) joins(simple, o - 2 * PIECES, o);
    }
    // The simple shape comes after the other one, and which of them is drawn goes by how far off all of it is.
    this.fine = index.length;
    index.push(...simple);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    geometry.setIndex(index);
    const numbers = new THREE.InstancedInterleavedBuffer(this.numbersOf(web), STRIDE, 1);
    let from = 0;
    for (const [name, size] of Object.entries(NUMBERS)) {
      geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(numbers, size, from));
      from += size;
    }
    this.bent = new THREE.InstancedBufferAttribute(new Float32Array((many + SPARES) * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    geometry.setAttribute('aBent', this.bent);
    geometry.instanceCount = many + SPARES;
    const high = Math.ceil((knots + 2 * SPARES) / WIDE), dots = new Float32Array(WIDE * high * 4);
    this.knots = new THREE.DataTexture(dots, WIDE, high, THREE.RGBAFormat, THREE.FloatType);
    for (let k = 0; k < knots; k += 1) dots[k * 4 + 3] = web.give[k];
    for (let k = knots; k < WIDE * high; k += 1) dots[k * 4 + 3] = -1;
    this.mesh = new THREE.Mesh(geometry, skinOf(this.knots));
    this.mesh.name = `web ${web.pattern}`;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
    // A wheel swings across itself, anything else mostly up and down.
    const { uAcross } = this.mesh.material.uniforms, { x, y, z } = web.pattern === 'wheel' ? web.faces : v3(0.22, 0.96, 0.17);
    (uAcross.value as THREE.Vector3).set(x, y, z);
    this.hang(web.knots);
    // Room for what the wind does with it, for whoever pulls at it, and for what hangs down.
    const box = new THREE.Box3().setFromArray(web.knots);
    geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    geometry.boundingSphere.radius += 4;
    // What both of them go by is told once. The lights and the mist three gives to each by itself.
    const { uKnots, uTime, uDew, uThere, uWind, uAir, uAcross: across, uShakes, uJolts, uJoltAt, uFelt, uFeltHow, uFeltTint } = this.mesh.material.uniforms;
    this.cloth = web.cloth === undefined ? null : new ClothView(web, web.cloth, { uKnots, uTime, uDew, uThere, uWind, uAir, uAcross: across, uShakes, uJolts, uJoltAt, uFelt, uFeltHow, uFeltTint }, geometry.boundingSphere);
    if (this.cloth !== null) this.mesh.add(this.cloth.mesh);
  }

  /** What stays as it is of every thread, wherever its knots are. */
  private numbersOf(web: Web): Float32Array {
    const { from, to, sort, glue, slack, along, apart, rank, held } = web, many = from.length, data = new Float32Array((many + SPARES) * STRIDE), bears = bearing(web), turns = turnsOf(web);
    for (let i = 0; i < many; i += 1) {
      const o = this.place[i] * STRIDE, a = from[i], b = to[i], isFrame = sort[i] === FRAME, leads = LEADS.has(sort[i]) ? 1 : 0;
      data.set([
        a, b, sort[i], SILK[SORTS[sort[i]]].thick, slack[i], along[i], glue[i * 2], glue[i * 2 + 1], apart[i * 2], apart[i * 2 + 1], rank[i], stableHash(web.seed, i, 5), isFrame ? 1 : bears[a] * leads, isFrame ? 1 : bears[b] * leads,
      ], o);
      data.set(turns.subarray(i * 6, i * 6 + 6), o + 14);
    }
    // Silk she draws out of herself: as thick as what she lets herself down on, dry, and seen from end to end.
    for (let i = 0; i < SPARES; i += 1) data.set([held.length + 2 * i, held.length + 2 * i + 1, SORTS.indexOf('tangle'), SILK.frame.thick, 0, 0, 0, 0, 1e3, 1e3, 7, stableHash(web.seed, many + i, 5), 1, 1], i * STRIDE);
    return data;
  }

  /** Its knots are there: where they were built, or where they are with somebody in it (`Yielding.ts`, `tight.ts`). */
  hang(knots: Float32Array): void {
    const dots = this.knots.image.data as Float32Array;
    for (let k = 0, o = 0; k < knots.length; k += 3, o += 4) {
      dots[o] = knots[k];
      dots[o + 1] = knots[k + 1];
      dots[o + 2] = knots[k + 2];
    }
    this.knots.needsUpdate = true;
  }

  /** One of the threads that aren't its own goes from there to there, cm from the middle of the web. Null: that one isn't there. */
  spare(n: number, from: Vec3 | null, to: Vec3 | null = null): void {
    const dots = this.knots.image.data as Float32Array, o = (this.web.held.length + 2 * n) * 4, is = from !== null && to !== null;
    if (!is && dots[o + 3] < 0) return;
    if (is) {
      dots.set([from.x, from.y, from.z], o);
      dots.set([to.x, to.y, to.z], o + 4);
    }
    dots[o + 3] = dots[o + 7] = is ? 0 : -1;
    this.knots.needsUpdate = true;
  }

  /** `at`: how far along it is torn, 0..1, from its first knot. 0: it is whole. `isNew`: just now, and it swings down. */
  tear(thread: number, at: number, isNew = false): void {
    this.bent.setXYZW(this.place[thread], isNew ? this.time : -1e3, 0, 0, at <= 0 ? 0 : Math.min(0.98, Math.max(0.02, at)));
    this.bent.needsUpdate = true;
  }

  /** So much of a whole one is bitten or strained through, 0..1. */
  wears(thread: number, much: number): void {
    this.bent.setXYZW(this.place[thread], 0, much, 0, 0);
    this.bent.needsUpdate = true;
  }

  /** Somebody holds it there, cm from the middle of the web, so far along it, and so much of it is worn through. `loose`: its lower end is off the ground and at her. Null: nobody does any more, and it is whole. */
  hold(thread: number, at: Vec3 | null, along = 0.5, loose = false, worn = 0): void {
    const i = this.place[thread];
    if (at === null) this.bent.setXYZW(i, 0, 0, 0, 0);
    else this.bent.setXYZW(i, at.x, at.y, at.z, (loose ? 4 : 2) + (Math.round(31 * (loose ? 1 : Math.min(0.96, Math.max(0.04, along)))) + 0.9 * Math.min(0.99, worn)) / 32);
    this.bent.needsUpdate = true;
  }

  /** Something has shaken it there, cm from the middle of the web, so hard, 0..1: that runs through all of it as a wave. */
  jolt({ x, y, z }: Vec3, hard: number): void {
    const { shakes, time, mesh: { material: { uniforms: { uShakes, uJolts, uJoltAt } } } } = this;
    // Into the place of the oldest.
    const n = shakes.length < JOLTS ? shakes.length : shakes.reduce((old, { at }, i) => (at < shakes[old].at ? i : old), 0);
    shakes[n] = { at: time };
    (uJolts.value as THREE.Vector4[])[n].set(x, y, z, Math.min(1, hard));
    (uJoltAt.value as number[])[n] = time;
    uShakes.value = shakes.length;
  }

  /** How far a knot is from where it was made, cm, in this picture: whoever pulls at the web, the wind, and what shakes it. `given` false: for somebody it gives to. That isn't counted then. */
  private gone(knot: number, given: boolean, out: Vec3): Vec3 {
    const { web: { knots: made, give }, shakes, time, mesh: { material: { uniforms: { uWind, uAcross, uJolts, uJoltAt } } } } = this, now = this.knots.image.data as Float32Array, x = now[knot * 4], y = now[knot * 4 + 1], z = now[knot * 4 + 2];
    swayed(x, y, z, give[knot], { time, wind: uWind.value as THREE.Vector3, across: uAcross.value as THREE.Vector3, jolts: uJolts.value as THREE.Vector4[], began: uJoltAt.value as number[], many: shakes.length }, !given, out);
    return given ? set(out, out.x + x - made[knot * 3], out.y + y - made[knot * 3 + 1], out.z + z - made[knot * 3 + 2]) : out;
  }

  /** How far the web has moved from where it was made at that place on it, cm, in this picture. `given`: with as much as it gives to whoever is in it. */
  moved({ thread, along }: { readonly thread: number; readonly along: number }, given: boolean, out: Vec3): Vec3 {
    const { from, to } = this.web, { x, y, z } = this.gone(from[thread], given, gone), b = this.gone(to[thread], given, out);
    return set(out, x + (b.x - x) * along, y + (b.y - y) * along, z + (b.z - z) * along);
  }

  /** Before each picture. */
  update({ eye, dot: size, sharp, ahead, wind, air, felt = null, dt }: WebFrame): void {
    const { web: { at, across, faces, pattern }, mesh, shakes } = this, { uniforms: u } = mesh.material, { lx, lz } = toLocal(world(at.x, at.z)), ball = mesh.geometry.boundingSphere as THREE.Sphere;
    this.time += dt;
    mesh.position.set(lx, at.y, lz);
    const far = Math.hypot(eye.x - at.x - ball.center.x, eye.y - at.y - ball.center.y, eye.z - at.z - ball.center.z), near = Math.max(0, far - ball.radius);
    const there = this.shown * (1 - THREE.MathUtils.smoothstep(near / across, GOES[0], GOES[1]));
    mesh.visible = there > 0;
    if (!mesh.visible) return;
    const least = Math.min(1.7, Math.max(1.05, 0.55 * sharp));
    u.uTime.value = this.time;
    u.uDew.value = this.dew;
    u.uDot.value = size;
    u.uLeast.value = least;
    u.uThere.value = there;
    (u.uAir.value as THREE.Color).copy(air);
    if (shakes.length > 0 && shakes.every(({ at: began }) => this.time - began > WAVE.lasts)) u.uShakes.value = shakes.length = 0;
    u.uFeltHow.value = felt?.much ?? 0;
    if (felt !== null) {
      (u.uFelt.value as THREE.Vector4).set(felt.at.x - at.x, felt.at.y - at.y, felt.at.z - at.z, Math.max(0.01, felt.reach));
      (u.uFeltTint.value as THREE.Color).copy(felt.tint);
    }
    // It is tight in its own plane, and like a sail across it.
    const into = pattern === 'wheel' ? dot(wind, faces) : 0, soft = pattern === 'wheel' ? 0.12 : 0.55, strong = Math.min(1, 260 / Math.max(1, Math.hypot(wind.x, wind.y, wind.z))) * 0.0052 * Math.min(1, across / 30);
    const blows = v3((wind.x * soft + faces.x * into * (1 - soft)) * strong, (wind.y * soft + faces.y * into * (1 - soft)) * strong, (wind.z * soft + faces.z * into * (1 - soft)) * strong);
    (u.uWind.value as THREE.Vector3).set(blows.x, blows.y, blows.z);
    // Those that have gone needn't be asked for. How big a dot is goes by how far ahead something is, and not by how far off: at the edge of the picture that is much less.
    const deep = Math.max(0, ahead === undefined ? EDGE * near : (at.x + ball.center.x - eye.x) * ahead.x + (at.y + ball.center.y - eye.y) * ahead.y + (at.z + ball.center.z - eye.z) * ahead.z - ball.radius);
    mesh.geometry.instanceCount = SPARES + this.stillThere(CLOSE * size * least * deep);
    if (size * deep > STRAIGHT) mesh.geometry.setDrawRange(this.fine, this.fine / PIECES);
    else mesh.geometry.setDrawRange(0, this.fine);
  }

  /** How many threads are to be seen anywhere yet when `CLOSE` dots are so wide, cm. */
  private stillThere(wide: number): number {
    const { goes } = this;
    let from = 0, to = goes.length;
    while (from < to) {
      const mid = (from + to) >> 1;
      if (goes[mid] > wide) from = mid + 1;
      else to = mid;
    }
    return from;
  }

  get triangles(): number {
    const { mesh: { visible, geometry: { instanceCount, drawRange } }, web: { cloth } } = this;
    return visible ? (instanceCount * drawRange.count) / 3 + (cloth?.of.length ?? 0) / 3 : 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.cloth?.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.knots.dispose();
  }
}
