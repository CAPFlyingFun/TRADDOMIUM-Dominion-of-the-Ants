/**
 * WHAT IS WET OR POLISHED THROWS LIGHT BACK: the sun as a glint, where the sun gets to, and a little of the sky, most where
 * it is seen aslant. Dry soil, bark and dead leaves throw nothing back; a wet pebble, a wet leaf, the film behind the water's
 * edge, a drop of dew and an insect's shell do (Settings → Graphics → Wet and shiny).
 *
 * It is a few lines at the end of the light of the materials that are there, not another picture of the world: the sky that
 * is mirrored is the drawn sky itself, kept small and blurred all round (`world/shineSky.ts`) and painted anew every few
 * seconds. Nothing that stands on the ground is mirrored in anything.
 *
 * Off, the lines are still in the shaders and one number says to skip them, so turning it on and off builds no shader, and
 * what it costs then is one comparison a dot. How wet anything is: `wet.ts`.
 */
import * as THREE from 'three';
import { RAIN_DARKEN, WET_SHINE, WET_SPEC } from '../../engine/terrain/TerrainView';
import { WET } from '../settings';
import { dampGlsl } from './wet';

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(Number(n.toFixed(4))));
/** The blurred copies of the sky's picture there are below the first: a face of 64 dots has six. */
const BLURS = Math.log2(WET.side) - 1;
/** What the picture has under the horizon is haze. The ground that is really there is darker than that. */
const UNDER = 0.3;
/** However smooth, a glint is never brighter than so many suns: beyond that it is one white dot that flickers. */
const GLINT_MOST = 24;
/** How much of what falls straight onto water it throws back; and onto a leaf's wax or a shell. */
const WATER = 0.02, WAX = 0.04;
/** Less of the sky than this share of it is not worth looking it up: a hundredth of full brightness can't be told on a phone outdoors. */
const LEAST = 0.012;
/** Under a tree there are leaves where the sky would be: so much of it is left in a mirror there. */
const SHADED = 0.55;

/** One set for everything that shines: whoever draws the world keeps it up (`scene/World.ts`). */
export const shineUniforms = {
  /** The sky all round, small and blurred. */
  uShineSky: { value: null as THREE.CubeTexture | null },
  /** Is it on (0 or 1), how wet the rain has made things (0..1), how much of the mirrored sky is taken, and how much dew lies (0..1). */
  uWetShine: { value: new THREE.Vector4(0, 0, 0, 0) },
};

/** Tell the shaders how things are. `on`: the player's setting. `rain` and `dew`: 0..1. */
export function setShine(on: boolean, rain: number, dew: number): void {
  shineUniforms.uWetShine.value.set(on ? 1 : 0, on ? rain : 0, on ? WET.sky : 0, on ? dew : 0);
}

const HEAD = /* glsl */ `
uniform samplerCube uShineSky;
uniform vec4 uWetShine;
/** The sky's picture as it is. way: a direction of the scene's. rough: 0 sharp, 1 all of it blurred into one. */
vec3 skyAt( vec3 way, float rough ) {
  return textureLod( uShineSky, way, rough * ${f(BLURS)} ).rgb * uWetShine.z;
}
/** The sky as a mirror shows it: where the mirrored line goes under the horizon, the ground is in it and not the haze. */
vec3 skyIn( vec3 way, float rough ) {
  return skyAt( way, rough ) * mix( ${f(UNDER)}, 1.0, smoothstep( -0.3, 0.04, way.y ) );
}
/** How much of what falls on it a thing throws back: f0 seen straight on, and seen aslant nearly all of it if it is smooth, and little if it is dull. */
float thrownBack( float seen, float rough, float f0 ) {
  return f0 + ( max( ( 1.0 - rough ) * ( 1.0 - rough ), f0 ) - f0 ) * pow( 1.0 - seen, 5.0 );
}
/**
 * The light a wet or polished dot throws at the eye. n points out of it and v at the eye, as the eye sees them. sun: the
 * sun's light as it gets there, and toSun the way to it. sky: how much of the sky it sees, 0..1. much: how much of all
 * this the dot has, 0..1. Where that comes to less than can be seen, the sky is not looked up.
 */
vec3 shineOf( vec3 n, vec3 v, float rough, float f0, vec3 sun, vec3 toSun, float sky, float much ) {
  vec3 light = vec3( 0.0 );
  float back = thrownBack( saturate( dot( n, v ) ), rough, f0 ) * sky * much;
  if ( back > ${f(LEAST)} ) light = skyIn( ( vec4( reflect( - v, n ), 0.0 ) * viewMatrix ).xyz, rough ) * back;
  float toIt = saturate( dot( n, toSun ) );
  if ( toIt > 0.0 && sun.g > 0.0 ) {
    // The smoother, the smaller and brighter the sun's own picture in it.
    float a = max( rough * rough, 0.006 ), power = 2.0 / ( a * a ) - 2.0;
    vec3 half_ = normalize( toSun + v );
    light += sun * ( ${f(WET.sun)} * much * toIt * min( thrownBack( saturate( dot( half_, v ) ), rough, f0 ) * ( power + 2.0 ) * 0.125 * pow( saturate( dot( n, half_ ) ), power ), ${f(GLINT_MOST)} ) );
  }
  return light;
}`;

type Shader = { uniforms: Record<string, THREE.IUniform>; fragmentShader: string };

/** The two uniforms and what is asked of the sky and the sun, once for a shader however many ask. */
function head(shader: Shader): string {
  Object.assign(shader.uniforms, shineUniforms);
  const code = shader.fragmentShader;
  return code.includes('vec3 skyAt(') ? code : code.replace('void main() {', `${HEAD}\nvoid main() {`);
}

/** How one kind of thing takes water and light. What is GLSL is worked out for each dot, where `normal`, `diffuseColor` and whatever the material itself knows are to be had. */
export interface Shines {
  /** GLSL, 0..1: how much of a shine the water that is on it gives it: all of it on a pebble or a leaf, hardly any on bark. Left out: none. */
  readonly takes?: string;
  /** How much of the dew lies on it, 0..1. Rain lies on everything under the sky. */
  readonly dew?: number;
  /** GLSL, 0..1: water on it that is neither: the sea's, where it lies low enough. Left out: none. `byTheSea` is that for anything that knows only where it is. */
  readonly soaked?: string;
  /** How dull it is wet, 0 a mirror to 1 chalk; GLSL may say it for each dot. */
  readonly rough: number | string;
  /** How much darker water makes it, against what it makes the ground: sand drinks it, a leaf doesn't. GLSL may say it for each dot. */
  readonly darkens?: number | string;
  /** GLSL, 0..1: what it throws back when it is dry, and how dull that is. Left out: nothing. */
  readonly own?: string;
  readonly ownRough?: number;
  /** GLSL, 0..1: how much of the mirrored sky this dot may have, and of the sun's glint. Left out: all of it. */
  readonly sky?: string;
  readonly sun?: string;
  /** GLSL that goes before all of it, inside its braces. */
  readonly first?: string;
}

/** How wet the sea keeps whatever stands so near its level, for a material that knows nothing but where a dot is. */
export const byTheSea = dampGlsl('( cameraPosition.y - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).y )');

const put = (v: number | string): string => (typeof v === 'number' ? f(v) : v);
/** Where three's own light ends in every material that is lit. */
const END = '#include <aomap_fragment>';
const dark = `vec3( ${f(RAIN_DARKEN.r)}, ${f(RAIN_DARKEN.g)}, ${f(RAIN_DARKEN.b)} )`;

/**
 * Give a material that takes the light as the ground does (`nearSunLoop` and `SKY_SHARE` in `NearShadow.ts`) its wet look
 * and its shine: called on its shader when all else is in, the nest's light too, which says how much sun and sky get to a dot.
 */
export function shines(shader: Shader, how: Shines): void {
  const code = head(shader);
  if (!code.includes(END) || !code.includes('float sunShade')) throw new Error('shine: this material has no light of the ground’s to go by');
  const nest = code.includes('vec3 nest = vec3('), sunHere = nest ? 'nest.x * sunShade' : 'sunShade', skyHere = nest ? 'nest.y' : '1.0';
  // A Lambert has nowhere else to put it; its light is summed up from these two and nothing more.
  const into = code.includes('#define LAMBERT') ? 'reflectedLight.indirectDiffuse' : 'reflectedLight.indirectSpecular';
  const { takes = '0.0', dew = 0, soaked = '0.0', darkens = 0, own = '0.0', ownRough = 1, sky = '1.0', sun = '1.0', first = '' } = how;
  const lines = /* glsl */ `
    if ( uWetShine.x > 0.0 ) {
      ${first}
      // Neither rain nor dew gets down into a nest.
      float shineSky = ${skyHere}, wetOn = max( uWetShine.y * ${f(WET.rainMost)} * shineSky, ${soaked} );
      float wetAll = max( wetOn * ( ${takes} ), uWetShine.w * ${f(dew)} * shineSky ), shineOwn = ${own}, shineAll = max( wetAll, shineOwn );
      ${darkens === 0 ? '' : `{
        vec3 darker = mix( vec3( 1.0 ), ${dark}, wetOn * ( ${put(darkens)} ) );
        reflectedLight.directDiffuse *= darker;
        reflectedLight.indirectDiffuse *= darker;
      }`}
      #if NUM_DIR_LIGHTS > 0
        if ( shineAll > 0.004 ) {
          float shineRough = mix( ${f(ownRough)}, ${put(how.rough)}, wetAll / shineAll );
          ${into} += shineOf( normal, normalize( vViewPosition ), shineRough, mix( ${f(WAX)}, ${f(WATER)}, wetAll / shineAll ), directionalLights[ 0 ].color * ( ${sunHere} ) * ( ${sun} ), directionalLights[ 0 ].direction, shineSky * ( ${sky} ) * mix( ${f(SHADED)}, 1.0, wideShade ), shineAll );
        }
      #endif
    }`;
  shader.fragmentShader = code.replace(END, `${lines}\n${END}`);
}

/**
 * The same for a skin that is lit as real things are (three's standard material): the sun's glint it has already, by how
 * rough it is, so this adds the sky. `polish`: how rough it is against what its model says, for a shell; 1 leaves it.
 */
export function shinesAsSkin(shader: Shader, polish = 1): void {
  if (!shader.fragmentShader.includes('#define STANDARD')) return;
  const code = head(shader);
  if (!code.includes(END)) throw new Error('shine: this skin has no light to go by');
  const skyHere = code.includes('vec3 nest = vec3(') ? 'nest.y' : '1.0';
  const lines = /* glsl */ `
    if ( uWetShine.z > 0.0 ) {
      float shineSeen = saturate( dot( geometryNormal, geometryViewDir ) );
      vec3 shineBack = material.specularColor + ( max( vec3( ( 1.0 - material.roughness ) * ( 1.0 - material.roughness ) ), material.specularColor ) - material.specularColor ) * pow( 1.0 - shineSeen, 5.0 );
      vec3 shineFrom = skyIn( ( vec4( reflect( - geometryViewDir, geometryNormal ), 0.0 ) * viewMatrix ).xyz, material.roughness );
      // How bright the sky is, in the shell's own colour: its blue on a red shell is purple, and her colour says whose she is.
      vec3 shineHue = mix( vec3( 1.0 ), diffuseColor.rgb / max( max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ), 0.001 ), ${f(WET.shell.own)} );
      reflectedLight.indirectSpecular += shineHue * dot( shineFrom, vec3( 0.2126, 0.7152, 0.0722 ) ) * shineBack * ( ${f(WET.shell.sky)} * ${skyHere} );
    }`;
  let next = code.replace(END, `${lines}\n${END}`);
  if (polish !== 1) next = next.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n    roughnessFactor *= mix( 1.0, ${f(polish)}, uWetShine.x );`);
  shader.fragmentShader = next;
}

/** Only the two uniforms and what is asked of the sky, for a material that has a shine of its own to put it into. */
export function skyFor(shader: Shader): void {
  shader.fragmentShader = head(shader);
}

/** The sun's glint on wet ground, as the island's big sheet has it (`WET_HIGHLIGHT` in the engine): the same on the fine ground, or a ring would show where the two meet. */
export const GROUND_GLINT = { spec: WET_SPEC, shine: WET_SHINE, dark } as const;
