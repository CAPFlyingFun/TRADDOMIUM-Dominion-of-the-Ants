/**
 * SHADOWS AN ANT CAN SEE.
 *
 * The island's one shadow map spreads its dots over five to eight metres, a
 * centimetre a dot: a tree's shade, but only a smudge for a pebble and nothing
 * for an ant. This keeps a second map over a patch a hand wide, a third of a
 * millimetre a dot, so pebbles, twigs, stems and her own legs draw real shadows.
 *
 * It is a second sun that gives no light. three makes the map for it, and the
 * ground's own materials use that map to shade the real sun (`NEAR_SUN` below).
 * It only works while the real sun casts, so the low quality, which has no
 * shadow maps, has none here either.
 */
import * as THREE from 'three';

export interface NearShadowSize {
  /** Dots a side. */
  readonly map: number;
  /** Half the patch, cm. */
  readonly reach: number;
  /** Drawn afresh every this many frames. */
  readonly every: number;
}

export const NEAR_SHADOW: Readonly<Record<'low' | 'medium' | 'high', NearShadowSize | null>> = Object.freeze({
  low: null,
  medium: { map: 768, reach: 13, every: 2 },
  high: { map: 1024, reach: 15, every: 1 },
});

const right = new THREE.Vector3(), up = new THREE.Vector3(), back = new THREE.Vector3(), eye = new THREE.Vector3();
const basis = new THREE.Matrix4();
const ORIGIN = new THREE.Vector3();

export class NearShadow {
  readonly light = new THREE.DirectionalLight(0x000000, 0);
  private frame = 0;

  constructor(private readonly size: NearShadowSize) {
    const { light } = this;
    light.name = 'ground-near-shadow';
    light.castShadow = true;
    light.visible = false;
    const s = light.shadow;
    s.mapSize.set(size.map, size.map);
    s.camera.left = s.camera.bottom = -size.reach;
    s.camera.right = s.camera.top = size.reach;
    s.camera.near = 1;
    s.camera.far = 2100;
    s.camera.updateProjectionMatrix();
    s.normalBias = ((2 * size.reach) / size.map) * 1.2;
    s.bias = -0.00001;
    s.radius = 1.6;
    s.autoUpdate = false;
  }

  /** `toSun` points at the sun; `at` is where she is, in the drawing frame. */
  update(sun: THREE.DirectionalLight | null, toSun: THREE.Vector3, at: THREE.Vector3, above: number): void {
    const { light, size } = this;
    light.visible = sun !== null && sun.castShadow;
    if (!light.visible || sun === null) return;
    light.shadow.intensity = sun.shadow.intensity;
    this.frame += 1;
    if (this.frame % size.every !== 0 && this.frame > 2) return;
    // From high up nothing this small shows; an empty patch shades nothing.
    if (above > size.reach * 4) return;
    // Move in whole dots, so edges hold still as she walks.
    const dot = (2 * size.reach) / size.map;
    basis.lookAt(toSun, ORIGIN, light.shadow.camera.up).extractBasis(right, up, back);
    eye.copy(at);
    const x = eye.dot(right), y = eye.dot(up);
    eye.addScaledVector(right, Math.round(x / dot) * dot - x).addScaledVector(up, Math.round(y / dot) * dot - y);
    light.position.copy(eye).addScaledVector(toSun, 1000);
    light.target.position.copy(eye);
    light.target.updateMatrixWorld();
    light.shadow.needsUpdate = true;
  }

  dispose(): void {
    this.light.dispose();
  }
}

const LOOP = THREE.ShaderChunk.lights_fragment_begin;
const TAKE = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \][^;]*) : 1\.0;/;

/**
 * three's light loop for the ground's own materials. The first light is the
 * sun: inside the patch it is shaded by the near map, outside by the island's,
 * blended at the rim. `sunlit` is the material's own share of sun, 0..1.
 */
export const nearSunLoop = (sunlit: string): string => {
  if (!TAKE.test(LOOP)) throw new Error('ground: three changed its shadow code; NearShadow.ts needs another look');
  return `
    float nearShade = 1.0, nearRim = 1.0;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
      vec2 nearOff = abs( vDirectionalShadowCoord[ 1 ].xy - 0.5 ) * 2.0;
      nearRim = smoothstep( 0.7, 0.97, max( nearOff.x, nearOff.y ) );
      if ( nearRim < 1.0 ) nearShade = getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
    #endif
    ${LOOP.replace(TAKE, `
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color *= mix( nearShade, ( directLight.visible && receiveShadow ) ? $1 : 1.0, nearRim );
      #endif`).replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color *= ${sunlit};
      #endif`)}`;
};
