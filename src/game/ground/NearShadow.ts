/**
 * SHADOWS AN ANT CAN SEE.
 *
 * The island's one shadow map spreads its dots over five to eight metres, a
 * centimetre a dot: a tree's shade, but only a smudge for a pebble and nothing
 * for an ant. This keeps a second map over a patch a palm wide, a tenth of a
 * millimetre a dot, so pebbles, twigs, stems and her own legs draw real shadows.
 *
 * It is a second sun that gives no light. three makes the map for it, and the
 * ground's own materials use that map to shade the real sun (`NEAR_SUN` below).
 * It only works while the real sun casts, so the low quality, which has no
 * shadow maps, has none here either.
 */
import * as THREE from 'three';
import { shadeCount } from '../../engine/view/InSight';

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
  medium: { map: 1024, reach: 6.5, every: 2 },
  high: { map: 1536, reach: 8, every: 1 },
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
    s.normalBias = ((2 * size.reach) / size.map) * 1.3;
    s.bias = -0.00001;
    s.radius = 0.9;
    s.autoUpdate = false;
    nearCameras.add(s.camera);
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
    if (above > size.reach * 6) return;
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

/** Every near map's camera, so a mesh can tell which map it is being drawn into. */
const nearCameras = new WeakSet<THREE.Camera>();

/**
 * Big things cast into the island's map and small ones into the near map, never
 * both: a tree in the near map is thousands of triangles for a shade the other
 * map already has, and a pebble in the island's is less than a dot.
 */
export function castInto(map: 'near' | 'island', mesh: THREE.InstancedMesh): void {
  let count = 0;
  mesh.castShadow = true;
  mesh.userData.casts = map;
  mesh.onBeforeShadow = (_gl, _mesh, _camera, shadowCamera) => {
    count = mesh.count;
    // What is out of the picture may still throw its shade into it.
    mesh.count = nearCameras.has(shadowCamera) === (map === 'near') ? shadeCount(mesh) : 0;
  };
  mesh.onAfterShadow = () => {
    mesh.count = count;
  };
}

const LOOP = THREE.ShaderChunk.lights_fragment_begin;
/**
 * How much of the sky's light the ground and what stands on it take, where the
 * sun reaches and where it doesn't. The scene's sky is nearly as strong as its
 * sun; taking less of it in the sun keeps small shadows crisp, and taking more
 * of it in the shade keeps her easy to see there on a phone held outdoors. Only
 * wide shade counts, from the island's map: a pebble's own shadow stays dark.
 */
const SKY_IN_SUN = 0.6;
const SKY_IN_SHADE = 1.6;
/** Sun thrown back up by the ground, onto walls and undersides that see no sun themselves. */
const BOUNCE = 0.55;
/** Goes after `lights_fragment_end`, once the sky's light is in. */
export const SKY_SHARE = `
    float sunny = 0.0;
    #if NUM_DIR_LIGHTS > 0
      sunny = wideShade * saturate( dot( geometryNormal, directionalLights[ 0 ].direction ) * 3.0 ) * smoothstep( 0.15, 0.8, directionalLights[ 0 ].color.g );
    #endif
    // Shade under trees isn't as blue as the open sky: a good part of it has been round the leaves and the ground.
    reflectedLight.indirectDiffuse *= mix( vec3( 1.14, 1.0, 0.76 ) * ${SKY_IN_SHADE.toFixed(2)}, vec3( ${SKY_IN_SUN.toFixed(2)} ), sunny );
    #if NUM_DIR_LIGHTS > 0
      reflectedLight.indirectDiffuse += BRDF_Lambert( diffuseColor.rgb ) * directionalLights[ 0 ].color * vec3( 1.0, 0.92, 0.78 )
        * ( ${BOUNCE.toFixed(2)} * ( 1.0 - sunny ) * ( 0.5 - 0.5 * dot( geometryNormal, viewMatrix[ 1 ].xyz ) ) );
    #endif`;
const shadeOf = (i: number): string => `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )`;
/** The line in three's loop that shades each light; ours is worked out beforehand. */
const TAKE = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]* : 1\.0;/;

/**
 * three's light loop for the ground's own materials. The first light is the
 * sun: the island's map shades it everywhere, and inside the patch the near map
 * as well, whichever is darker. The near one fades at its rim and as the eye
 * draws back. `sunlit` is the material's own share of sun, 0..1.
 */
export const nearSunLoop = (sunlit: string): string => {
  if (!TAKE.test(LOOP)) throw new Error('ground: three changed its shadow code; NearShadow.ts needs another look');
  return `
    float sunShade = 1.0;
    float wideShade = 1.0;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
      vec2 nearOff = abs( vDirectionalShadowCoord[ 1 ].xy - 0.5 ) * 2.0;
      float nearRim = max( smoothstep( 0.7, 0.97, max( nearOff.x, nearOff.y ) ), smoothstep( 13.0, 24.0, length( vViewPosition ) ) );
      if ( nearRim < 1.0 ) sunShade = mix( ${shadeOf(1)}, 1.0, nearRim );
      if ( receiveShadow ) wideShade = ${shadeOf(0)};
      sunShade = min( sunShade, wideShade );
    #elif defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      if ( receiveShadow ) sunShade = wideShade = ${shadeOf(0)};
    #endif
    ${LOOP.replace(TAKE, '').replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color *= sunShade * ${sunlit};
      #endif`)}
    reflectedLight.directDiffuse *= 1.7;`;
};
