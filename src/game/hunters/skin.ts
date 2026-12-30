/**
 * THE SKIN OF THOSE THAT FIGHT BACK. Its colours are in its points (`make.ts`). On that lie two small pictures of the game's own, over and over: how the skin leans (two reliefs in one picture, pits and grooves for the
 * beetle, fur and bare skin for a spider), and what goes with that: how deep in a groove a dot is, which hair or fleck it belongs to, and a fine grain. It takes the sun, the shade and the dark of a nest as the ground does, and
 * besides that the sky lies on it as on anything smooth.
 *
 * THE TWO PICTURES ARE THE CLOTH, and all spiders wear the same (`Cloth`). What sets one kind apart from another is a handful of numbers (`SkinLook`) and what its points know. All kinds share one shader.
 *
 * ONE THAT IS DEAD AND BEING EATEN wears the same with `LEFT` set. It lies on its back and is eaten from above: its belly is open, and the more of it is gone the lower is the ragged rim of the shell one looks into, until that lies on the
 * ground like a dish. `uLeft` is how high each of the sixteen parts (`harvest/parts.ts`) still reaches and `uSinks` how far it has sunk (`remains.ts`). Its shadow goes by the same (`shade`).
 */
import * as THREE from 'three';
import { lightLikeGround } from '../ants/antModel';
import { skyFor } from '../ground/shine';
import { PARTS } from '../harvest/parts';
import type { SkinDots } from './dots';

/** Of a dead one: how high each of its parts still reaches, and how far it has sunk, cm in its own frame. */
export interface Rest {
  readonly left: Float32Array;
  readonly sinks: Float32Array;
}

/** What sets one species' skin apart from the others'. */
export interface SkinLook {
  /** The second colour: linear. How soft the edge of a fleck of it is; and how much its flecks differ from place to place, or the same few would be seen again and again: 0 is for hair, where a fleck is one of them. */
  readonly second: readonly [number, number, number];
  readonly edge: number;
  readonly broad: number;
  /** 1: the second colour lies on the skin in flecks, of hair or of dust, and is dull. 0: it is in the skin itself and shines like that, and it begins with a clean edge where there is half of it. */
  readonly flecks: 0 | 1;
  /** How dark it is deep down, how strong its reliefs are, and what it throws back when it shines, by colour. */
  readonly dips: number;
  readonly deep: number;
  readonly shine: readonly [number, number, number];
  /** How rough it is where it is dull and where it is wettest. How much of the sky lies on it, and how much light its hair catches along its outline. */
  readonly rough: readonly [number, number];
  readonly mirror: number;
  readonly velvet: number;
  /** What it looks like inside, linear. */
  readonly flesh: readonly [number, number, number];
}

/** What one animal's own skin differs in: how light it is, and how much of the second colour it has. */
export interface OwnSkin {
  readonly light: number;
  readonly second: number;
}

const picture = (dots: Uint8Array, side: number): THREE.DataTexture => {
  const t = new THREE.DataTexture(dots, side, side, THREE.RGBAFormat);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};

/** The two pictures a skin is cut from. */
export class Cloth {
  readonly leans: THREE.DataTexture;
  readonly tones: THREE.DataTexture;

  constructor({ leans, tones, side }: SkinDots) {
    this.leans = picture(leans, side);
    this.tones = picture(tones, side);
  }

  dispose(): void {
    this.leans.dispose();
    this.tones.dispose();
  }
}

/** The skins of one species: a material for each animal, since each differs a little. */
export class Skins {
  constructor(private readonly cloth: Cloth, private readonly look: SkinLook) {}

  /** `rest`: for a dead one, what is left of it. */
  make({ light, second }: OwnSkin, rest: Rest | null = null): THREE.MeshStandardMaterial {
    const { look, cloth: { leans, tones } } = this, skin = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide });
    // The sun shines into one that is open, and what throws a shadow then is the inside of its shell.
    skin.shadowSide = rest === null ? THREE.FrontSide : THREE.DoubleSide;
    skin.defines = { ...skin.defines, USE_UV: '', ...(rest === null ? {} : { LEFT: '' }) };
    const vec = (c: readonly number[]): THREE.Vector3 => new THREE.Vector3(c[0], c[1], c[2]);
    const uniforms: Record<string, THREE.IUniform> = {
      uLeans: { value: leans }, uTones: { value: tones }, uSecond: { value: new THREE.Vector4(...look.second, look.flecks) }, uShine: { value: vec(look.shine) }, uFlesh: { value: vec(look.flesh) },
      uHow: { value: new THREE.Vector4(look.edge, look.dips, look.deep, look.mirror) }, uRough: { value: new THREE.Vector4(look.rough[0], look.rough[1], look.velvet, look.broad) }, uOwn: { value: new THREE.Vector2(light, second) },
      ...(rest === null ? {} : whatIsLeft(rest)),
    };
    lightLikeGround(skin);
    const lit = skin.onBeforeCompile;
    skin.customProgramCacheKey = () => 'dominion:hunter:7';
    skin.onBeforeCompile = (shader, gl) => {
      lit.call(skin, shader, gl);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = where(shader.vertexShader);
      let code = swap(shader.fragmentShader, '#include <common>', `#include <common>\n${PLACE}\n${HEAD}`);
      code = swap(code, '#include <color_fragment>', `#include <color_fragment>\n${COLOUR}`);
      code = swap(code, '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${ROUGH}`);
      code = swap(code, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${LEAN}`);
      code = swap(code, '#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${SHINE}`);
      shader.fragmentShader = swap(code, '#include <aomap_fragment>', `${SKY}\n#include <aomap_fragment>`);
      skyFor(shader);
    };
    return skin;
  }

  /** What the shadow of a dead one is drawn with: nothing but where something of it still is. */
  shade(rest: Rest): THREE.MeshDepthMaterial {
    const shade = new THREE.MeshDepthMaterial();
    shade.defines = { LEFT: '' };
    shade.customProgramCacheKey = () => 'dominion:hunter:shade:4';
    shade.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, whatIsLeft(rest));
      shader.vertexShader = swap(where(shader.vertexShader), '#include <project_vertex>', `#include <project_vertex>\n  gl_Position.z -= ${BEHIND.toFixed(3)} * projectionMatrix[ 2 ][ 2 ];`);
      shader.fragmentShader = swap(swap(shader.fragmentShader, '#include <common>', `#include <common>\n${PLACE}`), '#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ( vLook.w > 0.002 && overLeft( vLook.w ) > 0.0 ) discard;');
    };
    return shade;
  }
}

const whatIsLeft = ({ left, sinks }: Rest): Record<string, THREE.IUniform> => ({ uLeft: { value: left }, uSinks: { value: sinks } });

/** From the middle of one part of it to the middle of the next: `s` says between which two, and how far. */
const BETWEEN = /* glsl */ `float s = clamp( along * ${PARTS.toFixed(1)} - 0.5, 0.0, ${(PARTS - 1).toFixed(1)} );
    int i = int( s ), j = min( i + 1, ${PARTS - 1} );`;
/** The corners tell the dots what they know (`make.ts`), and of a dead one where they were on it and how high they lie now. */
const CORNERS = /* glsl */ `
attribute vec4 aLook;
varying vec4 vLook;
#ifdef USE_UV
  attribute vec4 aTint;
  varying vec3 vTint;
#endif
#ifdef LEFT
  uniform float uSinks[ ${PARTS} ];
  varying vec3 vRest;
  varying float vHigh;
  float sunk( float along ) {
    ${BETWEEN}
    return along > 0.002 ? mix( uSinks[ i ], uSinks[ j ], s - float( i ) ) : 0.0;
  }
#endif`;
const where = (code: string): string => swap(swap(swap(code, '#include <common>', `#include <common>\n${CORNERS}`), '#include <begin_vertex>', '#include <begin_vertex>\nvLook = aLook;\n#ifdef USE_UV\n  vTint = aTint.rgb;\n#endif'),
  '#include <skinning_vertex>', '#include <skinning_vertex>\n#ifdef LEFT\n  transformed.y -= sunk( aLook.w );\n  vRest = position;\n  vHigh = transformed.y;\n#endif');

function swap(code: string, from: string, to: string): string {
  if (!code.includes(from)) throw new Error(`hunters: the skin has nothing to go by any more: ${from}`);
  return code.replace(from, () => to);
}

/** So far behind itself a dead one throws its shadow, cm. The sun shines into its shell, which has no thickness, and the shape that throws the shadow is a coarser one: its flat sides stand before the round wall that is seen, and there were dark spots all over that. */
const BEHIND = 0.05;
/** So broad is the torn edge of what is left, cm. */
const RIM = 0.016;
/** Where a dot is, and of a dead one whether there is anything left there. Of the trunk alone: a leg is there or it isn't. */
const PLACE = /* glsl */ `
varying vec4 vLook;
#ifdef LEFT
  varying vec3 vRest;
  varying float vHigh;
  uniform float uLeft[ ${PARTS} ];
  /** How far it is over what is left there, cm. The edge of that is ragged. */
  float overLeft( float along ) {
    ${BETWEEN}
    float rag = 0.6 * sin( vRest.x * 47.0 + 2.0 * sin( vRest.z * 29.0 ) ) + 0.4 * sin( vRest.z * 83.0 + vRest.y * 61.0 );
    return vHigh - mix( uLeft[ i ], uLeft[ j ], s - float( i ) ) - 0.018 * rag;
  }
#endif`;

const HEAD = /* glsl */ `
varying vec3 vTint;
uniform sampler2D uLeans;
uniform sampler2D uTones;
/** The second colour, and whether it lies on the skin in flecks (1) or is in the skin itself (0). */
uniform vec4 uSecond;
uniform vec3 uShine;
uniform vec3 uFlesh;
/** How soft a fleck's edge is, how dark it is deep down, how strong the reliefs are, how much of the sky lies on it. */
uniform vec4 uHow;
/** How rough it is dull and wet, how much light its hair catches at the rim, and how much its flecks differ from place to place. */
uniform vec4 uRough;
uniform vec2 uOwn;`;

/** On wet things there is no relief, and where the second colour lies there is less. */
const COLOUR = /* glsl */ `
    vec4 tone = texture2D( uTones, vUv );
    float wet = smoothstep( 0.72, 0.92, vLook.y );
    float dip = mix( mix( tone.r, tone.g, vLook.x ), 1.0, wet );
    float fleck = mix( 0.5, mix( tone.b, texture2D( uTones, vUv * vec2( 0.31, 0.23 ) + 0.17 ).b, uRough.w ), uSecond.a );
    float other = smoothstep( fleck - uHow.x, fleck + uHow.x, vLook.z * uOwn.y + ( 1.0 - dip ) * uRough.w * 0.25 ) * step( 0.004, vLook.z ), dull = other * uSecond.a;
    diffuseColor.rgb *= vTint * uOwn.x * mix( uHow.y, 1.0, dip ) * mix( 0.72 + 0.56 * tone.a, 1.0, wet );
    diffuseColor.rgb = mix( diffuseColor.rgb, uSecond.rgb * ( 0.6 + 0.4 * dip ) * ( 0.8 + 0.4 * tone.a ), other );
    #ifdef LEFT
      // Into the shell one sees the flesh, and a little of it along the rim.
      float torn = 0.0;
      if ( vLook.w > 0.002 ) {
        float over = overLeft( vLook.w );
        if ( over > 0.0 ) discard;
        torn = gl_FrontFacing ? smoothstep( - ${RIM.toFixed(3)}, - ${(RIM * 0.4).toFixed(3)}, over ) : 1.0;
      }
      diffuseColor.rgb = mix( diffuseColor.rgb, uFlesh * ( 0.5 + 0.7 * tone.a ), torn );
    #endif`;

const ROUGH = /* glsl */ `
    roughnessFactor = mix( mix( uRough.x, uRough.y, vLook.y ), 0.95, dull * 0.7 );`;

/** A hair is lit like the skin it grows on, whichever side of it is seen. */
const LEAN = /* glsl */ `
    normal = normalize( vNormal );
    #ifdef LEFT
      if ( torn > 0.99 ) normal *= faceDirection;
    #endif
    nonPerturbedNormal = normal;
    {
      vec4 leans = texture2D( uLeans, vUv ) * 2.0 - 1.0;
      vec2 lean = mix( leans.xy, leans.zw, vLook.x ) * uHow.z * ( 1.0 - wet ) * ( 1.0 - 0.5 * dull );
      vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition );
      vec2 st0 = dFdx( vUv ), st1 = dFdy( vUv );
      vec3 q1p = cross( q1, normal ), q0p = cross( normal, q0 ), across = q1p * st0.x + q0p * st1.x, along = q1p * st0.y + q0p * st1.y;
      float most = max( dot( across, across ), dot( along, along ) );
      if ( most > 0.0 ) normal = normalize( ( across * lean.x + along * lean.y ) * inversesqrt( most ) + normal * sqrt( max( 0.04, 1.0 - dot( lean, lean ) ) ) );
    }`;

const SHINE = /* glsl */ `
    material.specularColor = uShine * ( 1.0 - 0.8 * dull );
    material.specularColorBlended = material.specularColor;`;

/** The sky on its back and the ground on its flanks, most where it is seen aslant; in an eye the bright sky over the dark horizon; and the light its hair catches along its outline. */
const SKY = /* glsl */ `
    #if NUM_HEMI_LIGHTS > 0
      float slant = 1.0 - saturate( abs( dot( geometryNormal, geometryViewDir ) ) ), polish = 1.0 - material.roughness;
      vec3 mirrored = reflect( - geometryViewDir, geometryNormal );
      // The light under trees is not as blue as the open sky, for this as for the ground (NearShadow.ts).
      vec3 above = getHemisphereLightIrradiance( hemisphereLights[ 0 ], mirrored ) * vec3( 1.14, 1.0, 0.76 );
      // With "Wet and shiny" it is the sky itself that lies on its back, brighter toward the sun and under a cloud, and not only its one colour (ground/shine.ts).
      if ( uWetShine.z > 0.0 ) {
        vec3 skyward = ( vec4( mirrored, 0.0 ) * viewMatrix ).xyz;
        above *= mix( vec3( 1.0 ), clamp( skyAt( skyward, max( material.roughness, 0.35 ) ) / max( skyAt( vec3( 0.0, 1.0, 0.0 ), 1.0 ), vec3( 0.004 ) ), 0.75, 1.8 ), smoothstep( -0.05, 0.25, skyward.y ) );
      }
      reflectedLight.indirectSpecular += above * ( uShine + max( vec3( polish ) - uShine, vec3( 0.0 ) ) * pow( slant, 5.0 ) ) * uHow.w * polish * mix( 0.5, 1.0, dip ) * nest.y;
      reflectedLight.indirectSpecular += hemisphereLights[ 0 ].skyColor * wet * smoothstep( 0.2, 0.8, dot( mirrored, hemisphereLights[ 0 ].direction ) ) * ( 0.075 + 0.6 * pow( slant, 3.0 ) ) * nest.y;
      reflectedLight.indirectDiffuse += above * uRough.z * pow( slant, 2.5 ) * ( 1.0 - wet ) * ( diffuseColor.rgb + 0.01 ) * nest.y;
    #endif`;
