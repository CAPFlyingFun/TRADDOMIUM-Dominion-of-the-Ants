/**
 * THE CLOTH OF A CLOSE SHEET, DRAWN: what lies between the threads of a web that is more cloth than threads (`Web.cloth`). It is made of threads too fine and too many to be told apart, woven every which way, white from both sides, thin at its
 * rim and close round the mouth of its tube. Down in there it gets dark.
 *
 * It hangs on the same knots as the threads, in the same picture of them, and so moves with them.
 *
 * TWO DRAWS: first the tube, which hides what is behind it, or its dark inside would be seen past its own wall; and then the sheet, which hides nothing.
 */
import * as THREE from 'three';
import type { Web } from './contract';
import { KNOTS } from './swaying';

const vertexShader = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
${KNOTS}
/** How deep down in the tube it is, and how close it is woven there. */
attribute vec2 aHow;
/** Out of it on the side she walks on. */
attribute vec3 aOut;
uniform vec4 uFelt;
uniform float uFeltHow;
varying vec3 vAt, vOut, vEye;
varying vec3 vHow;
void main() {
  vec3 at = blown( knotOf( position.x ) );
  // What it is woven like goes by where it was made, or the pattern would swim over it in the wind.
  vAt = knotOf( position.x ).xyz;
  vOut = ( modelViewMatrix * vec4( aOut, 0.0 ) ).xyz;
  vHow = vec3( aHow, uFeltHow * ( 1.0 - smoothstep( 0.72 * uFelt.w, uFelt.w, distance( at, uFelt.xyz ) ) ) );
  vec4 mvPosition = modelViewMatrix * vec4( at, 1.0 ), worldPosition = modelMatrix * vec4( at, 1.0 );
  vEye = mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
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
uniform float uDew, uThere;
uniform vec3 uAir, uFeltTint;
varying vec3 vAt, vOut, vEye;
varying vec3 vHow;
float own( float n, float salt ) { return fract( sin( n * 127.1 + salt * 311.7 ) * 43758.5453 ); }
vec3 shown( vec3 light ) { return linearToOutputTexel( vec4( light, 1.0 ) ).rgb; }

void main() {
  #if NUM_DIR_LIGHTS > 0
    vec3 toSun = directionalLights[ 0 ].direction, sun = directionalLights[ 0 ].color * getShadowMask();
  #else
    vec3 toSun = viewMatrix[ 1 ].xyz, sun = vec3( 0.0 );
  #endif
  #if NUM_HEMI_LIGHTS > 0
    vec3 high = hemisphereLights[ 0 ].skyColor, low = hemisphereLights[ 0 ].groundColor;
  #else
    vec3 high = vec3( 0.4 ), low = vec3( 0.05 );
  #endif
  float deep = clamp( vHow.x, 0.0, 1.0 ), woven = clamp( vHow.y, 0.0, 1.0 );
  // Threads every which way, a few at a time, and what they leave open. Too far off to be told apart they are a veil.
  float open = 1.0, bright = 0.0;
  for ( int i = 0; i < 7; i ++ ) {
    float k = float( i ), a = 0.4488 * k + 0.6 * own( k, 1.0 ), many = mix( 5.0, 12.0, own( k, 2.0 ) );
    vec3 way = vec3( cos( a ), 0.5 * sin( 2.0 * a ), sin( a ) );
    float t = ( dot( vAt, way ) + 0.09 * sin( dot( vAt, way.zxy ) * 0.9 + 5.0 * k ) ) * many, n = floor( t ), s = abs( fract( t ) - 0.5 ), soft = max( fwidth( t ), 1e-4 ), half_ = mix( 0.02, 0.07, pow( own( n, k + 3.0 ), 3.0 ) );
    float line = mix( clamp( ( half_ - s ) / soft + 0.5, 0.0, 1.0 ) * min( 1.0, 2.0 * half_ / soft + 0.25 ), 2.0 * half_, smoothstep( 0.35, 1.1, soft ) ) * step( own( n, k + 9.0 ), 0.35 + 0.6 * woven );
    open *= 1.0 - 0.62 * line;
  }
  // Closer and thinner patches, as she has gone over them.
  float patch_ = 0.5 + 0.5 * sin( 0.62 * vAt.x + 1.3 * sin( 0.41 * vAt.z ) ) * sin( 0.55 * vAt.z + 1.1 * sin( 0.47 * vAt.x + 2.0 ) );
  open *= 1.0 - woven * mix( 0.62, 0.9, patch_ ) * ( 1.0 + 0.1 * uDew );
  float covers = 1.0 - clamp( open, 0.0, 1.0 );
  vec3 out_ = normalize( vOut ) * ( gl_FrontFacing ? 1.0 : -1.0 );
  float falls = 0.5 + 0.5 * abs( dot( out_, toSun ) );
  // In the shade as well it is white rather than blue: it takes light from all sides, and throws it to and fro between its threads.
  vec3 air = mix( low, high, 0.62 + 0.25 * out_.y ) * 1.1 + 0.12 * uAir;
  vec3 light = mix( vec3( dot( air, vec3( 0.3, 0.55, 0.15 ) ) ), air, 0.35 ) * mix( 0.9, 1.08, patch_ ) + sun * 0.27 * falls;
  // The way in: white at its lip, and dark a little farther down. From outside it is a sleeve.
  if ( gl_FrontFacing ) {
    float dark = smoothstep( 0.03, 0.42, deep );
    light *= mix( 1.0, 0.035, dark );
    covers = mix( covers, 0.985, smoothstep( 0.02, 0.2, deep ) );
  } else covers = mix( covers, 0.94, 0.7 * smoothstep( 0.0, 0.1, deep ) );
  gl_FragColor = vec4( ( shown( light ) + uFeltTint * vHow.z * 0.3 ) * covers, covers ) * uThere;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float misty = 1.0 - exp( -fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float misty = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, shown( fogColor ) * gl_FragColor.a, misty );
  #endif
}`;

/** Out of it at every knot, on its upper side: of all triangles that meet there. */
function outOf({ knots }: Web, of: Uint16Array): Float32Array {
  const out = new Float32Array(knots.length);
  for (let i = 0; i < of.length; i += 3) {
    const [a, b, c] = [of[i] * 3, of[i + 1] * 3, of[i + 2] * 3], ux = knots[b] - knots[a], uy = knots[b + 1] - knots[a + 1], uz = knots[b + 2] - knots[a + 2], vx = knots[c] - knots[a], vy = knots[c + 1] - knots[a + 1], vz = knots[c + 2] - knots[a + 2];
    for (const k of [a, b, c]) {
      out[k] += uy * vz - uz * vy;
      out[k + 1] += uz * vx - ux * vz;
      out[k + 2] += ux * vy - uy * vx;
    }
  }
  return out;
}

export class ClothView {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial[]>;

  /** `shares`: what the threads are drawn with, so that both are told only once (`WebView.ts`). */
  constructor(web: Web, { of, how }: NonNullable<Web['cloth']>, shares: THREE.ShaderMaterial['uniforms'], room: THREE.Sphere) {
    const shape = new THREE.BufferGeometry(), many = web.held.length, numbers = new Float32Array(many * 3);
    for (let k = 0; k < many; k += 1) numbers[k * 3] = k;
    shape.setAttribute('position', new THREE.BufferAttribute(numbers, 3));
    shape.setAttribute('aHow', new THREE.BufferAttribute(how, 2));
    shape.setAttribute('aOut', new THREE.BufferAttribute(outOf(web, of), 3));
    shape.setIndex(new THREE.BufferAttribute(of, 1));
    shape.boundingSphere = room;
    // What lies deepest comes first: so far goes the tube.
    let tube = 0;
    while (tube < of.length && [0, 1, 2].some((c) => how[of[tube + c] * 2] > 0)) tube += 3;
    shape.addGroup(0, tube, 0);
    shape.addGroup(tube, of.length - tube, 1);
    const uniforms = { ...THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]), ...shares };
    this.mesh = new THREE.Mesh(shape, [true, false].map((isTube) => new THREE.ShaderMaterial({
      name: 'cloth', vertexShader, fragmentShader, uniforms, lights: true, fog: true, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // A little behind where it is, for the threads that lie in it to be before it.
      depthWrite: isTube, polygonOffset: isTube, polygonOffsetFactor: 1, polygonOffsetUnits: 2,
    })));
    this.mesh.name = 'cloth';
    this.mesh.receiveShadow = true;
    // Under its threads.
    this.mesh.renderOrder = 0.5;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    for (const material of this.mesh.material) material.dispose();
  }
}
