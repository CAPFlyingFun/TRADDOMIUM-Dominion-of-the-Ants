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
 * It only works while the real sun casts.
 */
import * as THREE from 'three';
import { throwShade } from '../../engine/view/InSight';
import type { NearShadowSize } from './nearShadowSizes';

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
    // Too faint to see: at night and under cloud the map stays as it is, and nobody looks at it.
    if (light.shadow.intensity === 0 && light.shadow.map !== null) return;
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
    this.light.target.removeFromParent();
    this.light.removeFromParent();
    this.light.dispose();
  }
}

/** Every near map's camera, so a mesh can tell which map it is being drawn into. */
const nearCameras = new WeakSet<THREE.Camera>();

/**
 * Big things cast into the island's map and small ones into the near map, never
 * both: a tree in the near map is thousands of triangles for a shade the other
 * map already has, and a pebble in the island's is less than a dot. `shape` is
 * what throws the shade, as simple as may be: a shade is flat, and a dot of the
 * near map is a tenth of a millimetre.
 */
export function castInto(map: 'near' | 'island', mesh: THREE.InstancedMesh, shape: THREE.BufferGeometry = mesh.geometry, depth?: THREE.Material): void {
  throwShade(mesh, map, shape, (camera) => nearCameras.has(camera) === (map === 'near'), depth);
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
/**
 * The same with fewer looks: three round the spot in place of five in a ring turned anew for every dot, or one where `one`
 * holds. A look is already the average of four dots of the map.
 */
const quickShade = (i: number, into: string, one: string): string => `{
        vec3 at = vDirectionalShadowCoord[ ${i} ].xyz / vDirectionalShadowCoord[ ${i} ].w;
        at.z += directionalLightShadows[ ${i} ].shadowBias;
        float shade = 1.0;
        if ( min( at.x, at.y ) >= 0.0 && max( at.x, max( at.y, at.z ) ) <= 1.0 ) {
          vec2 r = 0.7 * directionalLightShadows[ ${i} ].shadowRadius / directionalLightShadows[ ${i} ].shadowMapSize;
          if ( ${one} ) shade = texture( directionalShadowMap[ ${i} ], at );
          else shade = ( texture( directionalShadowMap[ ${i} ], at + vec3( 0.0, r.y, 0.0 ) ) + texture( directionalShadowMap[ ${i} ], at + vec3( -0.866 * r.x, -0.5 * r.y, 0.0 ) )
            + texture( directionalShadowMap[ ${i} ], at + vec3( 0.866 * r.x, -0.5 * r.y, 0.0 ) ) ) / 3.0;
        }
        ${into} = mix( 1.0, shade, directionalLightShadows[ ${i} ].shadowIntensity );
      }`;
/** The line in three's loop that shades each light; ours is worked out beforehand. */
const TAKE = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]* : 1\.0;/;

/**
 * three's light loop for the ground's own materials. The first light is the
 * sun: the island's map shades it everywhere, and inside the patch the near map
 * as well, whichever is darker. The near one fades at its rim and as the eye
 * draws back. `sunlit` is the material's own share of sun, 0..1. `one` is GLSL that
 * says where a single look at a map will do, for a material that looks fewer times.
 */
export const nearSunLoop = (sunlit: string, one?: string): string => {
  if (!TAKE.test(LOOP)) throw new Error('ground: three changed its shadow code; NearShadow.ts needs another look');
  return `
    bool looks = true;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      // At night and under cloud no shadow is to be seen, and no map is looked at.
      looks = looks && directionalLightShadows[ 0 ].shadowIntensity > 0.0;
    #endif
    float sunShade = 1.0;
    float wideShade = 1.0;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
      vec2 nearOff = abs( vDirectionalShadowCoord[ 1 ].xy - 0.5 ) * 2.0;
      float nearRim = max( smoothstep( 0.7, 0.97, max( nearOff.x, nearOff.y ) ), smoothstep( 13.0, 24.0, length( vViewPosition ) ) );
      if ( looks && nearRim < 1.0 ) ${one === undefined ? `sunShade = mix( ${shadeOf(1)}, 1.0, nearRim );` : `{
        ${quickShade(1, 'sunShade', one)}
        sunShade = mix( sunShade, 1.0, nearRim );
      }`}
      if ( looks && receiveShadow ) ${one === undefined ? `wideShade = ${shadeOf(0)};` : quickShade(0, 'wideShade', one)}
      sunShade = min( sunShade, wideShade );
    #elif defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      if ( looks && receiveShadow ) ${one === undefined ? `sunShade = wideShade = ${shadeOf(0)};` : `{
        ${quickShade(0, 'wideShade', one)}
        sunShade = wideShade;
      }`}
    #endif
    ${LOOP.replace(TAKE, '').replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color *= sunShade * ${sunlit};
      #endif`)}
    reflectedLight.directDiffuse *= 1.7;`;
};
