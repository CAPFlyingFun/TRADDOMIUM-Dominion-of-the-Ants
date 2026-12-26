/**
 * THE WORM'S SKIN CLOSE UP, drawn by the game: one small picture of its colours and one of how it leans, laid over and over
 * round it. On each are four rings and a quarter of the way round, about half a centimetre, so that an ant standing on it
 * sees fine creases going round, pores, and the row of tiny bristles in the middle of every ring that it holds on with.
 * Which colour it is where along its body is in the points (`body.ts`); this only makes it lighter or darker. Pure but for
 * the textures.
 */
import * as THREE from 'three';
import { hash01 } from '../../../engine/fauna/motion';
import { lightLikeGround } from '../../ants/antModel';
import { WORM } from '../../settings';
import { RINGS, ROUND } from './body';

const SIDE = 512;
/** Bristles in the row of one ring, on the quarter that is drawn. */
const BRISTLES = 13;
/** How high the skin's own bumps are, cm: a groove, the creases between two, the pores. */
const GROOVE = 0.006, CREASE = 0.0022, PORE = 0.0009, BRISTLE = 0.0022;

const ease = (t: number): number => t * t * (3 - 2 * t);
/** Soft noise 0..1, the same again after `nx` by `ny` steps. */
function noise(x: number, y: number, nx: number, ny: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = ease(x - ix), fy = ease(y - iy);
  const at = (i: number, j: number): number => hash01(((i % nx) + nx) % nx, (((j % ny) + ny) % ny) * 977 + seed * 131);
  const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx, b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
  return a + (b - a) * fy;
}

export interface SkinDots {
  readonly side: number;
  readonly colours: Uint8Array;
  readonly leans: Uint8Array;
}

/** Both pictures as numbers. Across is round the body, down is along it. */
export function skinDots(side = SIDE): SkinDots {
  const high = new Float32Array(side * side), colours = new Uint8Array(side * side * 4), leans = new Uint8Array(side * side * 4);
  for (let j = 0; j < side; j += 1) {
    const v = j / side, ring = v * RINGS, u = ring - Math.floor(ring), k = Math.floor(ring), toGroove = Math.min(u, 1 - u), toMiddle = Math.abs(u - 0.5);
    const line = Math.exp(-((toGroove / 0.045) ** 2));
    for (let i = 0; i < side; i += 1) {
      const x = i / side;
      // Creases go round it, bending a little, and run into one another.
      const bend = 0.35 * noise(x * 6, v * 8, 6, 8, 3) + 0.12 * noise(x * 24, v * 24, 24, 24, 4);
      const crease = noise(x * 5, (v * RINGS + bend) * 9, 5, RINGS * 9, 1) * 0.65 + noise(x * 14, (v * RINGS + bend) * 21, 14, RINGS * 21, 2) * 0.35;
      const pore = noise(x * 96, v * 110, 96, 110, 5), patch = noise(x * 4, v * 5, 4, 5, 6);
      const cell = x * BRISTLES + hash01(k, 41) * 0.6, off = cell - Math.floor(cell) - 0.5 + (hash01(Math.floor(cell) % BRISTLES, k + 9) - 0.5) * 0.3;
      const bristle = Math.exp(-(((off / BRISTLES) * 60) ** 2) - ((toMiddle * 26) ** 2));
      const o = j * side + i;
      high[o] = -GROOVE * line + CREASE * (crease - 0.5) * 2 * (1 - line) + PORE * pore + BRISTLE * bristle;
      const light = 0.8 + 0.17 * crease + 0.07 * patch - 0.05 * (1 - pore) - 0.3 * line;
      const [r, g, b] = [light, light * (1 - 0.03 * line), light * (1 - 0.02 * line)].map((c) => c + (1 - c) * 0.55 * bristle);
      colours.set([Math.round(255 * Math.min(1, r)), Math.round(255 * Math.min(1, g)), Math.round(255 * Math.min(1, b)), 255], o * 4);
    }
  }
  // Cm from one dot to the next, each way.
  const across = (Math.PI * 2 * WORM.thick) / ROUND / side, down = (WORM.long * RINGS) / WORM.segments / side;
  for (let j = 0; j < side; j += 1) {
    for (let i = 0; i < side; i += 1) {
      const at = (a: number, b: number): number => high[((b + side) % side) * side + ((a + side) % side)];
      const x = -(at(i + 1, j) - at(i - 1, j)) / (2 * across), y = -(at(i, j + 1) - at(i, j - 1)) / (2 * down), l = Math.hypot(x, y, 1);
      leans.set([Math.round(127.5 + (127.5 * x) / l), Math.round(127.5 + (127.5 * y) / l), Math.round(127.5 + 127.5 / l), 255], (j * side + i) * 4);
    }
  }
  return { side, colours, leans };
}

export function wormSkin(): THREE.MeshStandardMaterial {
  const { side, colours, leans } = skinDots();
  const picture = (dots: Uint8Array, space: THREE.ColorSpace): THREE.DataTexture => {
    const t = new THREE.DataTexture(dots, side, side, THREE.RGBAFormat);
    t.colorSpace = space;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  const skin = new THREE.MeshStandardMaterial({ map: picture(colours, THREE.SRGBColorSpace), normalMap: picture(leans, THREE.NoColorSpace), vertexColors: true, roughness: 0.34, metalness: 0 });
  // Its back throws the shadow and not, as is usual, its belly: that lies a little in the ground, and light came through under it.
  skin.shadowSide = THREE.FrontSide;
  lightLikeGround(skin);
  const light = skin.onBeforeCompile;
  skin.customProgramCacheKey = () => 'dominion:worm:2';
  skin.onBeforeCompile = (shader, gl) => {
    light.call(skin, shader, gl);
    shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `${WET}\n#include <aomap_fragment>`);
  };
  return skin;
}

/** It is wet all over: the sky lies on it, most where it is seen aslant. The sun's own shine comes with its light. */
const WET = `
    #if NUM_HEMI_LIGHTS > 0
      float aslant = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 4.0 );
      reflectedLight.indirectSpecular += getHemisphereLightIrradiance( hemisphereLights[ 0 ], reflect( - geometryViewDir, geometryNormal ) ) * RECIPROCAL_PI * ( 0.05 + 0.4 * aslant ) * nest.y;
    #endif`;
