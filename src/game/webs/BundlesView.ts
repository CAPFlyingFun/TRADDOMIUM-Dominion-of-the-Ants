/**
 * SILK ROUND SOMEBODY, DRAWN. One draw for all of them, with whatever they are drawn with otherwise left as it is.
 *
 *   WOUND     whoever has silk thrown round her still pulls at it: strands go round her, a few at first and then more and more, and between them she is to be seen. Her legs stick out
 *   SHUT IN   what hangs in a web for later is all silk, a little lumpy where legs and wings are tied down, dark where it is thin
 *
 * The strands lie in layers, each wound round her another way and in another way for everybody. Near by they have edges and fibres, farther off they are one white thing.
 */
import * as THREE from 'three';
import { toLocal } from '../../engine/world/origin';
import { world } from '../../engine/world/coords';
import { cross, normalize, v3 } from '../vec';
import type { Lies } from './bodies';
import type { WebFrame } from './WebView';

export interface Bundle extends Lies {
  /** A number of its own, 0..1. */
  readonly lot: number;
  /** How much of her the silk covers, 0..1. */
  readonly much: number;
  /** She is shut in, and nothing else of her is drawn any more. */
  readonly isShut: boolean;
}

/** So many of them are drawn at the most, the nearest first, and none that would be smaller than so many dots. */
const MOST = 24, LEAST = 1.6;
/** How far the silk goes round her from the middle of her, aside, up and ahead, body lengths: over her body while she lives, and with her legs tied down after that. */
const HALF = { wound: [0.25, 0.19, 0.5], shut: [0.185, 0.175, 0.43] } as const;
const LAYERS = 6;

const vertexShader = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
#include <shadowmap_pars_vertex>
/** How much of her is covered, a number of its own, and 1: she is shut in. */
attribute vec3 aHow;
uniform vec4 uFelt;
uniform float uFeltHow;
varying vec3 vOn, vEye;
varying float vFelt;
flat varying vec3 vHow, vHalf;
/** Her own axes as the eye sees them. */
flat varying vec3 vAside, vUpward, vAhead;

void main() {
  mat3 turn = mat3( instanceMatrix );
  vHow = aHow;
  vHalf = vec3( length( turn[ 0 ] ), length( turn[ 1 ] ), length( turn[ 2 ] ) );
  vAside = mat3( modelViewMatrix ) * turn[ 0 ] / vHalf.x;
  vUpward = mat3( modelViewMatrix ) * turn[ 1 ] / vHalf.y;
  vAhead = mat3( modelViewMatrix ) * turn[ 2 ] / vHalf.z;
  vOn = position;
  // Tied down she is no egg: thick at one end, and with a lump here and there.
  float own = aHow.y * 40.0, lumps = 0.09 * sin( 4.3 * position.z + own ) * sin( 2.0 * atan( position.y, position.x + 1e-3 ) + 1.7 * own ) + 0.07 * position.z * sin( own * 2.3 );
  vec3 at = ( instanceMatrix * vec4( position * ( 1.0 + aHow.z * lumps * ( 1.0 - 0.6 * position.z * position.z ) ), 1.0 ) ).xyz;
  vFelt = uFeltHow * ( 1.0 - smoothstep( 0.72 * uFelt.w, uFelt.w, distance( at, uFelt.xyz ) ) );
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
uniform vec3 uAir, uFeltTint;
varying vec3 vOn, vEye;
varying float vFelt;
flat varying vec3 vHow, vHalf;
flat varying vec3 vAside, vUpward, vAhead;

float own( float n, float salt ) { return fract( sin( n * 127.1 + salt * 311.7 + vHow.y * 74.7 ) * 43758.5453 ); }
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
  mat3 turned = mat3( vAside, vUpward, vAhead );
  vec3 ray = normalize( vEye ), on = normalize( vOn ), out_ = normalize( turned * ( on / vHalf ) ), up = viewMatrix[ 1 ].xyz;
  float isShut = vHow.z, rim = pow( 1.0 - clamp( -dot( ray, out_ ), 0.0, 1.0 ), 3.0 );
  // From the outermost layer inward, as much as is still to be seen past the ones before.
  vec3 light = vec3( 0.0 );
  float left = 1.0;
  for ( int i = 0; i < ${LAYERS}; i ++ ) {
    float k = float( i ), lean = mix( 0.06, 0.66, own( k, 5.0 ) ) * ( 1.0 + 0.75 * isShut ), turn = 2.4 * k + 6.2832 * vHow.y, many = mix( 7.0, 11.0, own( k, 6.0 ) ) * ( 1.0 + 0.7 * isShut );
    // What it is wound round: nearly the long way of her, and not quite. What is put by has been turned over and over while it was wound, and the threads go every which way.
    vec3 axis = vec3( sin( lean ) * cos( turn ), sin( lean ) * sin( turn ), cos( lean ) ), axisSeen = turned * axis, along = cross( axisSeen, out_ ), across = axisSeen - out_ * dot( axisSeen, out_ );
    float t = ( dot( on, axis ) + 0.05 * sin( 4.0 * on.x + 3.0 * on.y + 2.0 * k ) ) * many + 3.7 * k, n = floor( t ) + 31.0 * k, s = fract( t ) - 0.5, soft = max( fwidth( t ), 1e-4 );
    float half_ = mix( 0.2, 0.5, own( n, 2.0 ) ) * ( 1.0 - 0.3 * isShut ), sharp = clamp( ( half_ - abs( s ) ) / soft + 0.5, 0.0, 1.0 ), cover = mix( sharp, 2.0 * half_, smoothstep( 0.5, 1.4, soft ) ) * step( own( n, 1.0 ), vHow.x * ( 1.0 - 0.3 * isShut ) ) * 0.94;
    float x = s / half_, near_ = 1.0 - smoothstep( 0.02, 0.07, soft ), fibres = 1.0 - 0.2 * near_ * ( 0.5 + 0.5 * sin( s * 70.0 + 2.0 * sin( 9.0 * ( on.x - on.y ) + k ) ) );
    vec3 way = along / max( length( along ), 1e-3 ), n_ = normalize( out_ + across / max( length( across ), 1e-3 ) * clamp( x, -1.0, 1.0 ) * 0.5 * ( 1.0 - smoothstep( 0.2, 0.8, soft ) ) );
    // White from every side, more where the light falls on it, and with a sheen across its fibres as the threads have.
    float falls = max( 0.0, ( dot( n_, toSun ) + 0.25 ) / 1.25 ), off = dot( way, toSun ) - dot( way, ray ), sheen = exp( -off * off * 14.0 ) * step( 0.0, dot( out_, toSun ) );
    // And light comes through it: from below as well it is no stone.
    vec3 air = mix( low, high, 0.68 + 0.32 * dot( n_, up ) );
    vec3 lit = ( air * ( 0.62 + 0.5 * rim ) + 0.06 * uAir + sun * ( 0.05 + 0.27 * falls + 0.07 * sheen + 0.05 * rim ) ) * fibres * ( 0.8 + 0.2 * own( n, 4.0 ) ) * ( 1.0 - 0.09 * k );
    light += left * cover * lit;
    left *= 1.0 - cover;
  }
  if ( isShut > 0.5 ) {
    // Under all of that it is wound just as densely, but in the shade of it, and she shines through as something dark.
    float thin = smoothstep( 0.25, 0.8, 0.5 + 0.5 * sin( 5.0 * on.z + 40.0 * vHow.y ) * sin( 3.0 * on.x + 4.0 * on.y + 17.0 * vHow.y ) );
    vec3 within = ( mix( low, high, 0.62 + 0.38 * dot( out_, up ) ) * 0.42 + sun * 0.13 * max( 0.0, dot( out_, toSun ) + 0.2 ) ) * mix( vec3( 0.8, 0.75, 0.68 ), vec3( 0.2, 0.12, 0.08 ), thin );
    light += left * within;
    left = 0.0;
  }
  float there = 1.0 - left;
  if ( there < 0.3 ) discard;
  gl_FragColor = vec4( shown( light / there ) * there + uFeltTint * vFelt * there * 0.35, there );
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float misty = 1.0 - exp( -fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float misty = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    gl_FragColor.rgb = mix( gl_FragColor.rgb, shown( fogColor ) * gl_FragColor.a, misty );
  #endif
}`;

const m = new THREE.Matrix4(), x_ = new THREE.Vector3(), y_ = new THREE.Vector3(), z_ = new THREE.Vector3();

export class BundlesView {
  readonly mesh: THREE.InstancedMesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly how = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);

  constructor() {
    const shape = new THREE.SphereGeometry(1, 20, 14).rotateX(Math.PI / 2);
    // Which way is out follows from where on it one is.
    shape.deleteAttribute('normal').deleteAttribute('uv').setAttribute('aHow', this.how);
    this.mesh = new THREE.InstancedMesh(shape, new THREE.ShaderMaterial({
      name: 'bundle', vertexShader, fragmentShader, lights: true, fog: true, transparent: true,
      uniforms: {
        ...THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog]),
        uAir: { value: new THREE.Color(0.5, 0.55, 0.6) }, uFelt: { value: new THREE.Vector4() }, uFeltHow: { value: 0 }, uFeltTint: { value: new THREE.Color(0.7, 0.9, 1) },
      },
      // The colours come with their share already in them.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }), MOST);
    this.mesh.name = 'bundles';
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  /** Before the picture: these, the nearest first, or as many of them as there is room for. */
  draw(all: readonly Bundle[], { eye, dot, air, felt = null }: Pick<WebFrame, 'eye' | 'dot' | 'air' | 'felt'>): void {
    const { mesh, how } = this, { uniforms: u } = mesh.material, { lx, lz } = toLocal(world(eye.x, eye.z)), far = ({ at }: Lies): number => Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z);
    let n = 0;
    // Everything is counted from the eye, or the numbers would be too big for what is so small.
    mesh.position.set(lx, eye.y, lz);
    for (const b of all.length > MOST ? [...all].sort((a, c) => far(a) - far(c)) : all) {
      const { at, up, ahead, long, lot, much, isShut } = b, [aside, high, half] = isShut ? HALF.shut : HALF.wound;
      if (n >= MOST || much <= 0 || long < LEAST * dot * far(b)) continue;
      const side = normalize(cross(v3(), up, ahead), v3(1, 0, 0)), top = cross(v3(), ahead, side);
      m.makeBasis(x_.set(side.x, side.y, side.z).multiplyScalar(aside * long), y_.set(top.x, top.y, top.z).multiplyScalar(high * long), z_.set(ahead.x, ahead.y, ahead.z).multiplyScalar(half * long)).setPosition(at.x - eye.x, at.y - eye.y, at.z - eye.z);
      mesh.setMatrixAt(n, m);
      how.setXYZ(n, much, lot, isShut ? 1 : 0);
      n += 1;
    }
    mesh.count = n;
    mesh.visible = n > 0;
    if (n === 0) return;
    mesh.instanceMatrix.needsUpdate = how.needsUpdate = true;
    (u.uAir.value as THREE.Color).copy(air);
    u.uFeltHow.value = felt?.much ?? 0;
    if (felt === null) return;
    (u.uFelt.value as THREE.Vector4).set(felt.at.x - eye.x, felt.at.y - eye.y, felt.at.z - eye.z, Math.max(0.01, felt.reach));
    (u.uFeltTint.value as THREE.Color).copy(felt.tint);
  }

  get triangles(): number {
    return this.mesh.visible ? (this.mesh.count * (this.mesh.geometry.index?.count ?? 0)) / 3 : 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
