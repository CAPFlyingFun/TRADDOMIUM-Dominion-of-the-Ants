/**
 * HAZE: far things fade into the sky's colour from the eye on, and less the
 * higher they stand. Joshua's guide: "add height fog ... Far things have to
 * fade into the colour of the sky."
 *
 * It is not a second fog. The sky sets the scene's one fog (`engine/sky/SkyView.ts`):
 * a colour, the dome's rim, and two distances worked out from the weather's
 * visibility so that a twentieth of a thing is left at that distance. Between the
 * eye and the first of the two, which is a quarter of the way, nothing fades at
 * all: on a clear day a ridge six kilometres off is as crisp as a blade of grass.
 * Air doesn't do that. It takes the same share of what is left with every metre,
 * so with haze a thing has `1 − e^(−3·d/visibility)` of the sky's colour in it at
 * `d`, which is the same twentieth left at the visibility, and whichever of the
 * two is more counts. Nothing is ever fogged twice, and where the old fog is
 * whole, at the edge of what is drawn, it still is.
 *
 * Higher up there is less air: a third of it every `HAZE.high`. A line of sight is
 * taken to run through the air halfway between the eye's height and the thing's.
 *
 * How it is switched: every shader that fogs does it with three's own pieces of
 * text, and these are rewritten here, once, before any is built. Whether there is
 * haze is then a matter of one number and no shader is built anew: the fog's first
 * distance is handed over below zero. `hazy` sets that, each frame after the sky
 * has set the fog. A shader that fogs with words of its own asks `HAZED_GLSL`.
 *
 * It costs nothing to draw: a few sums more for each dot while it is on.
 */
import * as THREE from 'three';
import { SMOOTHSTEP_AT_95 } from '../../engine/sky/SkyView';
import { HAZE } from '../settings';

/** −ln of the twentieth that is left at the visibility. */
const LEFT = Math.log(20);

/**
 * How much of the sky's colour a thing has in it: `depth` cm ahead of the eye, the eye `eye` cm over the sea and the thing
 * `high` cm over the eye. `near` and `far` are the fog's two distances, as the sky set them. Pure.
 */
export function hazeShare(depth: number, eye: number, high: number, near: number, far: number, hazy = true): number {
  const t = Math.min(1, Math.max(0, (depth - near) / (far - near))), fog = t * t * (3 - 2 * t);
  if (!hazy) return fog;
  const sight = near + (far - near) * SMOOTHSTEP_AT_95, thin = Math.exp(-Math.max(eye + 0.5 * high, 0) / HAZE.high);
  return Math.max(fog, 1 - Math.exp(((-LEFT * HAZE.share * depth) / sight) * thin));
}

/** With haze or without, from now on. Call it each frame after the sky has set the fog's distances. */
export function hazy(fog: THREE.Fog, on: boolean): void {
  const near = Math.max(Math.abs(fog.near), 1e-3);
  fog.near = on ? -near : near;
}

/** The fog's share for a dot, in a shader that has three's fog pieces in it. */
export const HAZED_GLSL = 'hazed( vFogDepth, vFogHigh )';

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));

// Three's own four pieces, with the height of a dot over the eye handed on and the share worked out in one place.
THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
	varying float vFogDepth;
	varying float vFogHigh;
#endif
`;
THREE.ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	// The way up, as the camera sees it, is the second column of what turns the world to the camera.
	vFogHigh = dot( mvPosition.xyz, viewMatrix[ 1 ].xyz );
#endif
`;
THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying float vFogHigh;
	#ifdef FOG_EXP2
		uniform float fogDensity;
		float hazed( float depth, float high ) {
			return 1.0 - exp( - fogDensity * fogDensity * depth * depth );
		}
	#else
		uniform float fogNear;
		uniform float fogFar;
		/** A first distance under zero says: with haze (world/haze.ts). */
		float hazed( float depth, float high ) {
			float near = abs( fogNear );
			float fog = smoothstep( near, fogFar, depth );
			if ( fogNear < 0.0 ) {
				float thin = exp( - max( cameraPosition.y + 0.5 * high, 0.0 ) / ${f(HAZE.high)} );
				fog = max( fog, 1.0 - exp( - ${f(LEFT * HAZE.share)} * depth / mix( near, fogFar, ${f(SMOOTHSTEP_AT_95)} ) * thin ) );
			}
			return fog;
		}
	#endif
#endif
`;
THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, ${HAZED_GLSL} );
#endif
`;
